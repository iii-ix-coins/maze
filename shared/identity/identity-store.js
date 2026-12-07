'use strict';

const fs = require('node:fs');
const path = require('node:path');
const Database = require('better-sqlite3');
const { randomUUID } = require('node:crypto');

const DEFAULT_DB_PATH = path.join(__dirname, '..', 'data', 'identity.sqlite3');

function normalizeUser(row) {
    if (!row) return null;
    return {
        id: row.id,
        username: row.username,
        walletAddress: row.wallet_address,
        bio: row.bio ?? null,
        websiteUrl: row.website_url ?? null,
        socialLinks: {
            telegram: row.telegram_url ?? null,
            x: row.x_url ?? null,
            instagram: row.instagram_url ?? null,
            discord: row.discord_url ?? null,
            linkedin: row.linkedin_url ?? null
        },
        avatarUrl: row.avatar_file_key
            ? `/api/profile-avatar/${encodeURIComponent(row.id)}/${encodeURIComponent(row.avatar_file_key)}`
            : null
    };
}

class IdentityStore {
    constructor({ dbPath } = {}) {
        const configuredPath = dbPath || process.env.IDENTITY_DB_PATH;
        this.dbPath = configuredPath ? path.resolve(configuredPath) : DEFAULT_DB_PATH;
        this.db = null;
        this.statements = null;
        this.lastCleanupAt = 0;
    }

    _open() {
        if (this.db?.open) return;

        fs.mkdirSync(path.dirname(this.dbPath), { recursive: true, mode: 0o700 });
        this.db = new Database(this.dbPath);
        try { fs.chmodSync(this.dbPath, 0o600); } catch { /* Filesystem ACLs may not expose POSIX modes. */ }
        this.db.pragma('journal_mode = WAL');
        // Authentication writes are low-volume; FULL keeps nonce consumption and revocation durable.
        this.db.pragma('synchronous = FULL');
        this.db.pragma('foreign_keys = ON');
        this.db.pragma('busy_timeout = 5000');

        this.db.exec(`
            CREATE TABLE IF NOT EXISTS identity_users (
                id TEXT PRIMARY KEY,
                username TEXT COLLATE NOCASE UNIQUE,
                bio TEXT,
                website_url TEXT,
                telegram_url TEXT,
                x_url TEXT,
                instagram_url TEXT,
                discord_url TEXT,
                linkedin_url TEXT,
                avatar_file_key TEXT,
                created_at INTEGER NOT NULL,
                updated_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS identity_wallets (
                address TEXT PRIMARY KEY NOT NULL CHECK (length(trim(address)) > 0),
                user_id TEXT NOT NULL REFERENCES identity_users(id) ON DELETE CASCADE,
                chain TEXT NOT NULL DEFAULT 'solana:mainnet',
                verified_at INTEGER NOT NULL
            );

            CREATE TABLE IF NOT EXISTS identity_challenges (
                nonce TEXT PRIMARY KEY,
                wallet_address TEXT NOT NULL,
                origin TEXT NOT NULL,
                message TEXT NOT NULL,
                issued_at INTEGER NOT NULL,
                expires_at INTEGER NOT NULL,
                consumed_at INTEGER
            );

            CREATE INDEX IF NOT EXISTS idx_identity_challenges_expiry
                ON identity_challenges(expires_at);

            CREATE TABLE IF NOT EXISTS identity_sessions (
                token_hash TEXT PRIMARY KEY,
                user_id TEXT NOT NULL REFERENCES identity_users(id) ON DELETE CASCADE,
                wallet_address TEXT NOT NULL,
                created_at INTEGER NOT NULL,
                expires_at INTEGER NOT NULL,
                revoked_at INTEGER
            );

            CREATE INDEX IF NOT EXISTS idx_identity_sessions_user
                ON identity_sessions(user_id, expires_at);
            CREATE INDEX IF NOT EXISTS idx_identity_sessions_expiry
                ON identity_sessions(expires_at);
            CREATE INDEX IF NOT EXISTS idx_identity_sessions_revoked
                ON identity_sessions(revoked_at);
        `);

        // Add profile metadata columns to existing databases without rebuilding the identity table.
        const userColumns = new Set(this.db.pragma('table_info(identity_users)').map((column) => column.name));
        if (!userColumns.has('bio')) this.db.exec('ALTER TABLE identity_users ADD COLUMN bio TEXT');
        if (!userColumns.has('website_url')) this.db.exec('ALTER TABLE identity_users ADD COLUMN website_url TEXT');
        for (const column of ['telegram_url', 'x_url', 'instagram_url', 'discord_url', 'linkedin_url', 'avatar_file_key']) {
            if (!userColumns.has(column)) this.db.exec(`ALTER TABLE identity_users ADD COLUMN ${column} TEXT`);
        }

        this.db.exec(`
            CREATE TABLE IF NOT EXISTS identity_follows (
                follower_id TEXT NOT NULL REFERENCES identity_users(id) ON DELETE CASCADE,
                following_id TEXT NOT NULL REFERENCES identity_users(id) ON DELETE CASCADE,
                created_at INTEGER NOT NULL,
                PRIMARY KEY (follower_id, following_id),
                CHECK (follower_id <> following_id)
            );
            CREATE INDEX IF NOT EXISTS idx_identity_follows_following
                ON identity_follows(following_id, created_at DESC);
            CREATE INDEX IF NOT EXISTS idx_identity_follows_follower
                ON identity_follows(follower_id, created_at DESC);
        `);

        // Enforce the product invariant atomically: one verified wallet address
        // belongs to one Maze account, and one Maze account owns exactly one wallet.
        // A session must always authenticate that exact wallet for that exact user.
        // Never silently merge or delete existing identities if legacy data violates it.
        const enforceSingleWalletPolicy = this.db.transaction(() => {
            const multiWalletAccounts = this.db.prepare(`
                SELECT user_id, COUNT(*) AS wallet_count
                FROM identity_wallets
                GROUP BY user_id
                HAVING COUNT(*) > 1
            `).all();
            const invalidWalletRows = this.db.prepare(`
                SELECT rowid AS row_id, user_id
                FROM identity_wallets
                WHERE address IS NULL OR length(trim(address)) = 0
            `).all();
            const orphanAccounts = this.db.prepare(`
                SELECT users.id
                FROM identity_users AS users
                LEFT JOIN identity_wallets AS wallets ON wallets.user_id = users.id
                WHERE wallets.address IS NULL
            `).all();
            const orphanWallets = this.db.prepare(`
                SELECT wallets.address, wallets.user_id
                FROM identity_wallets AS wallets
                LEFT JOIN identity_users AS users ON users.id = wallets.user_id
                WHERE users.id IS NULL
            `).all();
            const mismatchedSessions = this.db.prepare(`
                SELECT sessions.token_hash, sessions.user_id
                FROM identity_sessions AS sessions
                LEFT JOIN identity_wallets AS wallets
                  ON wallets.user_id = sessions.user_id
                 AND wallets.address = sessions.wallet_address
                WHERE wallets.address IS NULL
            `).all();

            if (multiWalletAccounts.length || invalidWalletRows.length || orphanAccounts.length || orphanWallets.length || mismatchedSessions.length) {
                const problems = [];
                if (multiWalletAccounts.length) {
                    const summary = multiWalletAccounts
                        .map((row) => `${row.user_id} (${row.wallet_count} wallets)`)
                        .join(', ');
                    problems.push(`${multiWalletAccounts.length} account(s) with multiple wallets: ${summary}`);
                }
                if (invalidWalletRows.length) problems.push(`${invalidWalletRows.length} wallet row(s) with an empty address`);
                if (orphanAccounts.length) problems.push(`${orphanAccounts.length} account(s) without a wallet: ${orphanAccounts.map((row) => row.id).join(', ')}`);
                if (orphanWallets.length) problems.push(`${orphanWallets.length} wallet row(s) without a valid account`);
                if (mismatchedSessions.length) problems.push(`${mismatchedSessions.length} session(s) whose wallet does not belong to the recorded account`);
                throw new Error(
                    `Identity database violates the one-wallet-per-account policy: ${problems.join('; ')}. ` +
                    'Resolve the affected records explicitly before starting the server; no wallet, account or session data was deleted.'
                );
            }

            this.db.exec(`
                DROP INDEX IF EXISTS idx_identity_wallets_user;
                CREATE UNIQUE INDEX IF NOT EXISTS idx_identity_wallets_one_wallet_per_user
                    ON identity_wallets(user_id);

                CREATE TRIGGER IF NOT EXISTS identity_wallets_reject_empty_address_insert
                BEFORE INSERT ON identity_wallets
                WHEN NEW.address IS NULL OR length(trim(NEW.address)) = 0
                BEGIN
                    SELECT RAISE(ABORT, 'wallet address is required');
                END;

                CREATE TRIGGER IF NOT EXISTS identity_wallets_reject_empty_address_update
                BEFORE UPDATE OF address ON identity_wallets
                WHEN NEW.address IS NULL OR length(trim(NEW.address)) = 0
                BEGIN
                    SELECT RAISE(ABORT, 'wallet address is required');
                END;

                CREATE TRIGGER IF NOT EXISTS identity_wallets_identity_is_immutable
                BEFORE UPDATE OF address, user_id ON identity_wallets
                WHEN NEW.address IS NOT OLD.address OR NEW.user_id IS NOT OLD.user_id
                BEGIN
                    SELECT RAISE(ABORT, 'wallet identity is immutable; use a separate Maze account for a different wallet');
                END;

                CREATE TRIGGER IF NOT EXISTS identity_sessions_wallet_match_insert
                BEFORE INSERT ON identity_sessions
                WHEN NOT EXISTS (
                    SELECT 1 FROM identity_wallets
                    WHERE user_id = NEW.user_id AND address = NEW.wallet_address
                )
                BEGIN
                    SELECT RAISE(ABORT, 'session wallet must belong to the same Maze account');
                END;

                CREATE TRIGGER IF NOT EXISTS identity_sessions_wallet_match_update
                BEFORE UPDATE OF user_id, wallet_address ON identity_sessions
                WHEN NOT EXISTS (
                    SELECT 1 FROM identity_wallets
                    WHERE user_id = NEW.user_id AND address = NEW.wallet_address
                )
                BEGIN
                    SELECT RAISE(ABORT, 'session wallet must belong to the same Maze account');
                END;
            `);
        });
        try {
            enforceSingleWalletPolicy();
        } catch (error) {
            this.db.close();
            this.db = null;
            throw error;
        }

        this.statements = {
            insertChallenge: this.db.prepare(`
                INSERT INTO identity_challenges
                    (nonce, wallet_address, origin, message, issued_at, expires_at)
                VALUES (?, ?, ?, ?, ?, ?)
            `),
            getChallenge: this.db.prepare(`
                SELECT nonce, wallet_address, origin, message, issued_at, expires_at, consumed_at
                FROM identity_challenges
                WHERE nonce = ?
            `),
            consumeChallenge: this.db.prepare(`
                UPDATE identity_challenges
                SET consumed_at = ?
                WHERE nonce = ?
                  AND wallet_address = ?
                  AND consumed_at IS NULL
                  AND expires_at > ?
            `),
            getWallet: this.db.prepare(`
                SELECT user_id FROM identity_wallets WHERE address = ?
            `),
            insertUser: this.db.prepare(`
                INSERT INTO identity_users (id, created_at, updated_at)
                VALUES (?, ?, ?)
            `),
            insertWallet: this.db.prepare(`
                INSERT INTO identity_wallets (address, user_id, verified_at)
                VALUES (?, ?, ?)
            `),
            getUser: this.db.prepare(`
                SELECT
                    users.id,
                    users.username,
                    users.bio,
                    users.website_url,
                    users.telegram_url,
                    users.x_url,
                    users.instagram_url,
                    users.discord_url,
                    users.linkedin_url,
                    users.avatar_file_key,
                    wallets.address AS wallet_address
                FROM identity_users AS users
                JOIN identity_wallets AS wallets ON wallets.user_id = users.id
                WHERE users.id = ? AND wallets.address = ?
            `),
            insertSession: this.db.prepare(`
                INSERT INTO identity_sessions
                    (token_hash, user_id, wallet_address, created_at, expires_at)
                VALUES (?, ?, ?, ?, ?)
            `),
            getSession: this.db.prepare(`
                SELECT
                    users.id,
                    sessions.wallet_address,
                    sessions.expires_at,
                    users.username,
                    users.bio,
                    users.website_url,
                    users.telegram_url,
                    users.x_url,
                    users.instagram_url,
                    users.discord_url,
                    users.linkedin_url,
                    users.avatar_file_key
                FROM identity_sessions AS sessions
                JOIN identity_users AS users ON users.id = sessions.user_id
                JOIN identity_wallets AS wallets
                  ON wallets.user_id = sessions.user_id
                 AND wallets.address = sessions.wallet_address
                WHERE sessions.token_hash = ?
                  AND sessions.revoked_at IS NULL
                  AND sessions.expires_at > ?
                LIMIT 1
            `),
            revokeSession: this.db.prepare(`
                UPDATE identity_sessions
                SET revoked_at = ?
                WHERE token_hash = ? AND revoked_at IS NULL
            `),
            updateProfile: this.db.prepare(`
                UPDATE identity_users
                SET username = ?, bio = ?, website_url = ?,
                    telegram_url = ?, x_url = ?, instagram_url = ?, discord_url = ?, linkedin_url = ?,
                    updated_at = ?
                WHERE id = ?
            `),
            updateAvatarFileKey: this.db.prepare(`
                UPDATE identity_users SET avatar_file_key = ?, updated_at = ? WHERE id = ?
            `),
            getAvatarFileKey: this.db.prepare(`
                SELECT avatar_file_key FROM identity_users WHERE id = ? LIMIT 1
            `),
            cleanupChallenges: this.db.prepare(`
                DELETE FROM identity_challenges WHERE expires_at <= ?
            `),
            cleanupSessions: this.db.prepare(`
                DELETE FROM identity_sessions
                WHERE expires_at <= ? OR revoked_at IS NOT NULL AND revoked_at <= ?
            `)
        };

        this.createSessionTransaction = this.db.transaction((input) => {
            const consumed = this.statements.consumeChallenge.run(
                input.now,
                input.nonce,
                input.walletAddress,
                input.now
            );
            if (consumed.changes !== 1) return null;

            let identity = this.statements.getWallet.get(input.walletAddress);
            let userId = identity?.user_id;
            if (!userId) {
                userId = randomUUID();
                this.statements.insertUser.run(userId, input.now, input.now);
                this.statements.insertWallet.run(input.walletAddress, userId, input.now);
            }

            this.statements.insertSession.run(
                input.tokenHash,
                userId,
                input.walletAddress,
                input.now,
                input.expiresAt
            );

            return normalizeUser(this.statements.getUser.get(userId, input.walletAddress));
        });
    }

    createChallenge(input) {
        this._open();
        // Opportunistic cleanup runs at most once per minute, with no timer or background worker.
        if (input.now - this.lastCleanupAt >= 60_000) {
            this.statements.cleanupChallenges.run(input.now);
            this.statements.cleanupSessions.run(input.now, input.now - 7 * 24 * 60 * 60 * 1000);
            this.lastCleanupAt = input.now;
        }
        this.statements.insertChallenge.run(
            input.nonce,
            input.walletAddress,
            input.origin,
            input.message,
            input.now,
            input.expiresAt
        );
    }

    getChallenge(nonce) {
        this._open();
        return this.statements.getChallenge.get(nonce) || null;
    }

    consumeChallengeAndCreateSession(input) {
        this._open();
        return this.createSessionTransaction(input);
    }

    getSession(tokenHash, now) {
        this._open();
        const row = this.statements.getSession.get(tokenHash, now);
        return row ? normalizeUser(row) : null;
    }

    revokeSession(tokenHash, now) {
        this._open();
        this.statements.revokeSession.run(now, tokenHash);
    }

    updateProfile(userId, input) {
        this._open();
        this.statements.updateProfile.run(
            input.username,
            input.bio ?? null,
            input.websiteUrl ?? null,
            input.socialLinks?.telegram ?? null,
            input.socialLinks?.x ?? null,
            input.socialLinks?.instagram ?? null,
            input.socialLinks?.discord ?? null,
            input.socialLinks?.linkedin ?? null,
            input.now,
            userId
        );
        const row = this.db.prepare(`
            SELECT
                users.id,
                users.username,
                users.bio,
                users.website_url,
                users.telegram_url,
                users.x_url,
                users.instagram_url,
                users.discord_url,
                users.linkedin_url,
                users.avatar_file_key,
                wallets.address AS wallet_address
            FROM identity_users AS users
            JOIN identity_wallets AS wallets ON wallets.user_id = users.id
            WHERE users.id = ? AND wallets.address = ?
            LIMIT 1
        `).get(userId, input.walletAddress);
        return normalizeUser(row);
    }

    getPublicProfile(userId, viewerUserId = null) {
        this._open();
        const row = this.db.prepare(`
            SELECT
                users.id,
                users.username,
                users.bio,
                users.website_url,
                users.telegram_url,
                users.x_url,
                users.instagram_url,
                users.discord_url,
                users.linkedin_url,
                users.avatar_file_key,
                (SELECT COUNT(*) FROM identity_follows WHERE following_id = users.id) AS followers_count,
                (SELECT COUNT(*) FROM identity_follows WHERE follower_id = users.id) AS following_count,
                CASE WHEN ? IS NOT NULL AND EXISTS (
                    SELECT 1 FROM identity_follows
                    WHERE follower_id = ? AND following_id = users.id
                ) THEN 1 ELSE 0 END AS is_following
            FROM identity_users AS users
            WHERE users.id = ?
            LIMIT 1
        `).get(viewerUserId, viewerUserId, userId);
        if (!row) return null;
        return {
            id: row.id,
            username: row.username,
            bio: row.bio,
            websiteUrl: row.website_url,
            socialLinks: {
                telegram: row.telegram_url ?? null,
                x: row.x_url ?? null,
                instagram: row.instagram_url ?? null,
                discord: row.discord_url ?? null,
                linkedin: row.linkedin_url ?? null
            },
            avatarUrl: row.avatar_file_key
                ? `/api/profile-avatar/${encodeURIComponent(row.id)}/${encodeURIComponent(row.avatar_file_key)}`
                : null,
            followersCount: Number(row.followers_count || 0),
            followingCount: Number(row.following_count || 0),
            isFollowing: Boolean(row.is_following),
            // Game/Treasury archives are not persisted by this version yet.
            mazeCount: null
        };
    }


    updateAvatarFileKey(userId, fileKey, now = Date.now()) {
        this._open();
        const transaction = this.db.transaction(() => {
            const previous = this.statements.getAvatarFileKey.get(userId)?.avatar_file_key ?? null;
            this.statements.updateAvatarFileKey.run(fileKey, now, userId);
            const row = this.db.prepare(`
                SELECT users.id, users.username, users.bio, users.website_url,
                       users.telegram_url, users.x_url, users.instagram_url,
                       users.discord_url, users.linkedin_url, users.avatar_file_key,
                       wallets.address AS wallet_address
                FROM identity_users AS users
                JOIN identity_wallets AS wallets ON wallets.user_id = users.id
                WHERE users.id = ? LIMIT 1
            `).get(userId);
            if (!row) throw new Error('The identity account could not be found.');
            return { previousFileKey: previous, user: normalizeUser(row) };
        });
        return transaction();
    }

    getAvatarFileKey(userId) {
        this._open();
        return this.statements.getAvatarFileKey.get(userId)?.avatar_file_key ?? null;
    }

    followUser(followerId, followingId, now = Date.now()) {
        this._open();
        if (!followerId || !followingId || followerId === followingId) return false;
        const result = this.db.prepare(`
            INSERT OR IGNORE INTO identity_follows (follower_id, following_id, created_at)
            SELECT ?, id, ? FROM identity_users WHERE id = ?
        `).run(followerId, now, followingId);
        return result.changes > 0;
    }

    unfollowUser(followerId, followingId) {
        this._open();
        if (!followerId || !followingId || followerId === followingId) return false;
        const result = this.db.prepare(`
            DELETE FROM identity_follows
            WHERE follower_id = ? AND following_id = ?
        `).run(followerId, followingId);
        return result.changes > 0;
    }

    close() {
        if (this.db?.open) this.db.close();
        this.db = null;
        this.statements = null;
    }
}

module.exports = { IdentityStore };
