'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { IdentityStore } = require('../../shared/identity/identity-store');

test('public profile stats and follow state are persisted and cannot self-follow', (t) => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'maze-profile-social-'));
    const store = new IdentityStore({ dbPath: path.join(tempDir, 'identity.sqlite3') });
    t.after(() => {
        store.close();
        fs.rmSync(tempDir, { recursive: true, force: true });
    });

    store._open();
    const now = Date.now();
    const insertUser = store.db.prepare('INSERT INTO identity_users (id, username, bio, website_url, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)');
    const insertWallet = store.db.prepare('INSERT INTO identity_wallets (address, user_id, verified_at) VALUES (?, ?, ?)');
    insertUser.run('profile-owner-00000000-0000-0000-0000-000000000001', 'maze_owner', 'Maze creator', 'https://maze.example', now, now);
    insertUser.run('profile-visitor-00000000-0000-0000-0000-000000000002', 'maze_visitor', null, null, now, now);
    insertWallet.run('owner-wallet-address', 'profile-owner-00000000-0000-0000-0000-000000000001', now);
    insertWallet.run('visitor-wallet-address', 'profile-visitor-00000000-0000-0000-0000-000000000002', now);

    const ownerId = 'profile-owner-00000000-0000-0000-0000-000000000001';
    const visitorId = 'profile-visitor-00000000-0000-0000-0000-000000000002';

    const before = store.getPublicProfile(ownerId, visitorId);
    assert.equal(before.username, 'maze_owner');
    assert.equal(before.bio, 'Maze creator');
    assert.equal(before.websiteUrl, 'https://maze.example');
    assert.equal(before.followersCount, 0);
    assert.equal(before.followingCount, 0);
    assert.equal(before.isFollowing, false);
    assert.equal(before.mazeCount, null);

    assert.equal(store.followUser(visitorId, ownerId, now + 1), true);
    assert.equal(store.followUser(visitorId, ownerId, now + 2), false, 'duplicate follow is idempotent');
    const followed = store.getPublicProfile(ownerId, visitorId);
    assert.equal(followed.followersCount, 1);
    assert.equal(followed.isFollowing, true);
    assert.equal(store.getPublicProfile(visitorId, visitorId).followingCount, 1);

    assert.equal(store.followUser(ownerId, ownerId, now + 3), false, 'self-follow is rejected');
    assert.equal(store.unfollowUser(visitorId, ownerId), true);
    assert.equal(store.unfollowUser(visitorId, ownerId), false);
    const after = store.getPublicProfile(ownerId, visitorId);
    assert.equal(after.followersCount, 0);
    assert.equal(after.isFollowing, false);

    const updated = store.updateProfile(ownerId, {
        username: 'maze_owner',
        bio: 'Updated creator',
        websiteUrl: 'https://maze.example',
        socialLinks: {
            telegram: 'https://t.me/maze_owner',
            x: 'https://x.com/maze_owner',
            instagram: null,
            discord: 'https://discord.gg/maze',
            linkedin: null,
        },
        walletAddress: 'owner-wallet-address',
        now: now + 10,
    });
    assert.equal(updated.socialLinks.telegram, 'https://t.me/maze_owner');
    assert.equal(updated.socialLinks.discord, 'https://discord.gg/maze');

    const firstAvatarKey = `${ownerId}-${now + 11}-123e4567-e89b-12d3-a456-426614174000.jpg`;
    const firstAvatar = store.updateAvatarFileKey(ownerId, firstAvatarKey, now + 11);
    assert.equal(firstAvatar.previousFileKey, null);
    assert.equal(firstAvatar.user.avatarUrl.includes(firstAvatarKey), true);
    const secondAvatarKey = `${ownerId}-${now + 12}-123e4567-e89b-12d3-a456-426614174001.jpg`;
    const secondAvatar = store.updateAvatarFileKey(ownerId, secondAvatarKey, now + 12);
    assert.equal(secondAvatar.previousFileKey, firstAvatarKey);
    assert.equal(secondAvatar.user.avatarUrl.includes(secondAvatarKey), true);
    const resetAvatar = store.updateAvatarFileKey(ownerId, null, now + 13);
    assert.equal(resetAvatar.previousFileKey, secondAvatarKey);
    assert.equal(resetAvatar.user.avatarUrl, null);
});


test('identity schema stores one avatar file key and social profile links without remote avatar URLs', (t) => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'maze-profile-default-avatar-'));
    const store = new IdentityStore({ dbPath: path.join(tempDir, 'identity.sqlite3') });
    t.after(() => {
        store.close();
        fs.rmSync(tempDir, { recursive: true, force: true });
    });

    store._open();
    const columns = store.db.pragma('table_info(identity_users)').map((column) => column.name);
    assert.equal(columns.includes('avatar_url'), false, 'new databases do not store arbitrary avatar URLs');
    assert.equal(columns.includes('avatar_file_key'), true, 'new databases store one server-generated avatar file key');
    for (const column of ['telegram_url', 'x_url', 'instagram_url', 'discord_url', 'linkedin_url']) {
        assert.equal(columns.includes(column), true);
    }
});
