BEGIN;

CREATE SCHEMA IF NOT EXISTS platform;
CREATE SCHEMA IF NOT EXISTS identity;
CREATE SCHEMA IF NOT EXISTS social;
CREATE SCHEMA IF NOT EXISTS media;
CREATE SCHEMA IF NOT EXISTS games;
CREATE SCHEMA IF NOT EXISTS treasury;
CREATE SCHEMA IF NOT EXISTS chain;
CREATE SCHEMA IF NOT EXISTS market;

CREATE TABLE IF NOT EXISTS platform.schema_migrations (
    version         varchar(160) PRIMARY KEY,
    checksum        char(64) NOT NULL,
    applied_at      timestamptz NOT NULL DEFAULT now(),
    execution_ms    integer
);

CREATE TABLE IF NOT EXISTS platform.outbox_events (
    event_id        uuid PRIMARY KEY,
    event_type      varchar(160) NOT NULL,
    schema_version  integer NOT NULL CHECK (schema_version > 0),
    aggregate_type  varchar(80) NOT NULL,
    aggregate_id    varchar(160) NOT NULL,
    partition_key   varchar(160) NOT NULL,
    region_id       varchar(80) NOT NULL,
    cell_id         varchar(80),
    payload         jsonb NOT NULL,
    occurred_at     timestamptz NOT NULL,
    created_at      timestamptz NOT NULL DEFAULT now(),
    published_at    timestamptz,
    publish_attempts integer NOT NULL DEFAULT 0 CHECK (publish_attempts >= 0),
    last_error      text
);
CREATE INDEX IF NOT EXISTS idx_outbox_unpublished
    ON platform.outbox_events (created_at, event_id)
    WHERE published_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_outbox_aggregate
    ON platform.outbox_events (aggregate_type, aggregate_id, occurred_at);

CREATE TABLE IF NOT EXISTS platform.idempotency_keys (
    scope           varchar(120) NOT NULL,
    idempotency_key varchar(200) NOT NULL,
    request_hash    char(64) NOT NULL,
    response_status integer,
    response_body   jsonb,
    created_at      timestamptz NOT NULL DEFAULT now(),
    expires_at      timestamptz NOT NULL,
    PRIMARY KEY (scope, idempotency_key),
    CHECK (expires_at > created_at)
);
CREATE INDEX IF NOT EXISTS idx_idempotency_expiry ON platform.idempotency_keys (expires_at);

-- Identity is the global account namespace. Wallets are identities linked to a user,
-- never used as the primary user identifier.
CREATE TABLE IF NOT EXISTS identity.users (
    user_id         uuid PRIMARY KEY,
    username        varchar(20),
    avatar_asset_id uuid,
    status          varchar(24) NOT NULL DEFAULT 'active'
                    CHECK (status IN ('active', 'suspended', 'deleted', 'pending')),
    home_region     varchar(80) NOT NULL DEFAULT 'unassigned',
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now(),
    deleted_at      timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_identity_username_lower
    ON identity.users (lower(username)) WHERE username IS NOT NULL AND deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_identity_users_region_created
    ON identity.users (home_region, created_at, user_id);

CREATE TABLE IF NOT EXISTS identity.wallets (
    wallet_id       uuid PRIMARY KEY,
    user_id         uuid NOT NULL REFERENCES identity.users(user_id),
    chain_namespace varchar(80) NOT NULL,
    address         varchar(160) NOT NULL,
    verified_at     timestamptz NOT NULL,
    created_at      timestamptz NOT NULL DEFAULT now(),
    UNIQUE (chain_namespace, address),
    UNIQUE (user_id, chain_namespace, address)
);
CREATE INDEX IF NOT EXISTS idx_identity_wallet_user ON identity.wallets (user_id);

CREATE TABLE IF NOT EXISTS identity.auth_challenges (
    nonce           varchar(128) PRIMARY KEY,
    wallet_address  varchar(160) NOT NULL,
    origin          text NOT NULL,
    message         text NOT NULL,
    issued_at       timestamptz NOT NULL,
    expires_at      timestamptz NOT NULL,
    consumed_at     timestamptz,
    CHECK (expires_at > issued_at)
);
CREATE INDEX IF NOT EXISTS idx_identity_challenges_expiry ON identity.auth_challenges (expires_at);

CREATE TABLE IF NOT EXISTS identity.sessions (
    session_id      uuid PRIMARY KEY,
    token_hash      char(64) NOT NULL UNIQUE,
    user_id         uuid NOT NULL REFERENCES identity.users(user_id),
    wallet_id       uuid REFERENCES identity.wallets(wallet_id),
    created_at      timestamptz NOT NULL DEFAULT now(),
    expires_at      timestamptz NOT NULL,
    revoked_at      timestamptz,
    last_seen_at    timestamptz,
    CHECK (expires_at > created_at)
);
CREATE INDEX IF NOT EXISTS idx_identity_sessions_user_expiry
    ON identity.sessions (user_id, expires_at DESC);
CREATE INDEX IF NOT EXISTS idx_identity_sessions_active
    ON identity.sessions (expires_at) WHERE revoked_at IS NULL;

-- Social graph and content. High-volume counters are intentionally not stored as
-- authoritative mutable counters here; they are derived asynchronously from events.
CREATE TABLE IF NOT EXISTS social.follows (
    follower_id     uuid NOT NULL REFERENCES identity.users(user_id),
    followee_id     uuid NOT NULL REFERENCES identity.users(user_id),
    status          varchar(16) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'pending')),
    created_at      timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (follower_id, followee_id),
    CHECK (follower_id <> followee_id)
);
CREATE INDEX IF NOT EXISTS idx_social_follows_followee
    ON social.follows (followee_id, created_at DESC, follower_id);

CREATE TABLE IF NOT EXISTS social.user_blocks (
    blocker_id      uuid NOT NULL REFERENCES identity.users(user_id),
    blocked_id      uuid NOT NULL REFERENCES identity.users(user_id),
    created_at      timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (blocker_id, blocked_id),
    CHECK (blocker_id <> blocked_id)
);

CREATE TABLE IF NOT EXISTS social.posts (
    post_id         uuid PRIMARY KEY,
    post_type       varchar(24) NOT NULL CHECK (post_type IN ('game', 'treasury_fund', 'media', 'announcement')),
    source_game_id  uuid,
    source_fund_id  uuid,
    caption         text,
    visibility      varchar(16) NOT NULL DEFAULT 'public'
                    CHECK (visibility IN ('public', 'followers', 'unlisted', 'private')),
    status          varchar(16) NOT NULL DEFAULT 'draft'
                    CHECK (status IN ('draft', 'published', 'archived', 'removed')),
    region_id       varchar(80) NOT NULL DEFAULT 'unassigned',
    created_at      timestamptz NOT NULL DEFAULT now(),
    published_at    timestamptz,
    updated_at      timestamptz NOT NULL DEFAULT now(),
    CHECK ((post_type <> 'game') OR source_game_id IS NOT NULL),
    CHECK ((post_type <> 'treasury_fund') OR source_fund_id IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_social_posts_published
    ON social.posts (published_at DESC, post_id) WHERE status = 'published';
CREATE INDEX IF NOT EXISTS idx_social_posts_author_feed
    ON social.posts (created_at DESC, post_id);

CREATE TABLE IF NOT EXISTS social.post_authors (
    post_id         uuid NOT NULL REFERENCES social.posts(post_id),
    user_id         uuid NOT NULL REFERENCES identity.users(user_id),
    author_role     varchar(20) NOT NULL DEFAULT 'publisher'
                    CHECK (author_role IN ('owner', 'co_author', 'publisher')),
    created_at      timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (post_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_social_post_authors_user
    ON social.post_authors (user_id, created_at DESC, post_id);

CREATE TABLE IF NOT EXISTS social.post_likes (
    post_id         uuid NOT NULL REFERENCES social.posts(post_id),
    user_id         uuid NOT NULL REFERENCES identity.users(user_id),
    created_at      timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (post_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_social_likes_user ON social.post_likes (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS social.post_comments (
    comment_id      uuid PRIMARY KEY,
    post_id         uuid NOT NULL REFERENCES social.posts(post_id),
    user_id         uuid NOT NULL REFERENCES identity.users(user_id),
    parent_comment_id uuid REFERENCES social.post_comments(comment_id),
    body            text NOT NULL CHECK (length(body) BETWEEN 1 AND 10000),
    status          varchar(16) NOT NULL DEFAULT 'visible'
                    CHECK (status IN ('visible', 'hidden', 'removed')),
    created_at      timestamptz NOT NULL DEFAULT now(),
    edited_at       timestamptz
);
CREATE INDEX IF NOT EXISTS idx_social_comments_post
    ON social.post_comments (post_id, created_at, comment_id);

CREATE TABLE IF NOT EXISTS social.post_saves (
    post_id         uuid NOT NULL REFERENCES social.posts(post_id),
    user_id         uuid NOT NULL REFERENCES identity.users(user_id),
    created_at      timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (post_id, user_id)
);

-- Media metadata only. Binary files belong in S3-compatible Object Storage.
CREATE TABLE IF NOT EXISTS media.assets (
    asset_id        uuid PRIMARY KEY,
    owner_user_id   uuid REFERENCES identity.users(user_id),
    object_key      text NOT NULL UNIQUE,
    bucket_name     varchar(120) NOT NULL,
    media_type      varchar(24) NOT NULL CHECK (media_type IN ('image', 'video', 'thumbnail', 'replay', 'checkpoint', 'other')),
    mime_type       varchar(160) NOT NULL,
    byte_size       bigint NOT NULL CHECK (byte_size >= 0),
    checksum_sha256 char(64),
    visibility      varchar(16) NOT NULL DEFAULT 'private' CHECK (visibility IN ('public', 'private', 'unlisted')),
    processing_status varchar(24) NOT NULL DEFAULT 'pending'
                    CHECK (processing_status IN ('pending', 'processing', 'ready', 'failed', 'quarantined')),
    metadata        jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at      timestamptz NOT NULL DEFAULT now(),
    deleted_at      timestamptz
);
CREATE INDEX IF NOT EXISTS idx_media_assets_owner_created
    ON media.assets (owner_user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS social.post_assets (
    post_id         uuid NOT NULL REFERENCES social.posts(post_id),
    asset_id        uuid NOT NULL REFERENCES media.assets(asset_id),
    sort_order      integer NOT NULL DEFAULT 0,
    created_at      timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (post_id, asset_id)
);

-- Game records are durable metadata. High-volume ordered events and binary
-- checkpoints live in event/object storage, not in a hot OLTP table.
CREATE TABLE IF NOT EXISTS games.sessions (
    game_id         uuid PRIMARY KEY,
    public_code     varchar(24),
    game_mode       varchar(24) NOT NULL CHECK (game_mode IN ('friendly', 'competitive', 'solo')),
    status          varchar(20) NOT NULL DEFAULT 'created'
                    CHECK (status IN ('created', 'waiting', 'preparing', 'playing', 'finished', 'aborted')),
    host_user_id    uuid REFERENCES identity.users(user_id),
    region_id       varchar(80) NOT NULL,
    cell_id         varchar(80) NOT NULL,
    engine_version  varchar(80) NOT NULL,
    protocol_version integer NOT NULL,
    maze_seed       text,
    maze_config     jsonb NOT NULL DEFAULT '{}'::jsonb,
    started_at      timestamptz,
    finished_at     timestamptz,
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_games_sessions_region_status
    ON games.sessions (region_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_games_sessions_host
    ON games.sessions (host_user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS games.participants (
    game_id         uuid NOT NULL REFERENCES games.sessions(game_id),
    user_id         uuid NOT NULL REFERENCES identity.users(user_id),
    role            varchar(16) NOT NULL DEFAULT 'player' CHECK (role = 'player'),
    joined_at       timestamptz NOT NULL,
    left_at         timestamptz,
    seat_number     integer,
    final_rank      integer,
    score           numeric(30, 8),
    PRIMARY KEY (game_id, user_id, role)
);
CREATE INDEX IF NOT EXISTS idx_games_participants_user
    ON games.participants (user_id, joined_at DESC);

CREATE TABLE IF NOT EXISTS games.results (
    game_id         uuid PRIMARY KEY REFERENCES games.sessions(game_id),
    winner_user_id  uuid REFERENCES identity.users(user_id),
    result_payload  jsonb NOT NULL,
    finalized_at    timestamptz NOT NULL,
    integrity_hash  char(64)
);

CREATE TABLE IF NOT EXISTS games.replay_archives (
    replay_id       uuid PRIMARY KEY,
    game_id         uuid NOT NULL UNIQUE REFERENCES games.sessions(game_id),
    schema_version  integer NOT NULL,
    engine_version  varchar(80) NOT NULL,
    event_count     bigint NOT NULL DEFAULT 0 CHECK (event_count >= 0),
    object_key      text NOT NULL UNIQUE,
    checksum_sha256 char(64),
    byte_size       bigint NOT NULL DEFAULT 0 CHECK (byte_size >= 0),
    status          varchar(20) NOT NULL DEFAULT 'recording'
                    CHECK (status IN ('recording', 'finalizing', 'ready', 'failed', 'quarantined')),
    started_at      timestamptz NOT NULL,
    completed_at    timestamptz,
    created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_games_replays_status ON games.replay_archives (status, created_at);

CREATE TABLE IF NOT EXISTS games.replay_checkpoints (
    checkpoint_id  uuid PRIMARY KEY,
    game_id        uuid NOT NULL REFERENCES games.sessions(game_id),
    sequence_number bigint NOT NULL CHECK (sequence_number >= 0),
    event_sequence  bigint NOT NULL CHECK (event_sequence >= 0),
    object_key      text NOT NULL UNIQUE,
    checksum_sha256 char(64),
    created_at      timestamptz NOT NULL DEFAULT now(),
    UNIQUE (game_id, sequence_number)
);

-- Treasury is a separate schema and intended to be deployed on a separately
-- permissioned database/cluster before real funds are accepted.
CREATE TABLE IF NOT EXISTS treasury.accounts (
    account_id      uuid PRIMARY KEY,
    user_id         uuid REFERENCES identity.users(user_id),
    account_type    varchar(24) NOT NULL CHECK (account_type IN ('user', 'fund', 'treasury', 'fee', 'escrow', 'external_custody')),
    asset_namespace varchar(80) NOT NULL,
    asset_id        varchar(160) NOT NULL,
    status          varchar(16) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'frozen', 'closed')),
    created_at      timestamptz NOT NULL DEFAULT now(),
    UNIQUE (user_id, account_type, asset_namespace, asset_id)
);

CREATE TABLE IF NOT EXISTS treasury.funds (
    fund_id         uuid PRIMARY KEY,
    public_slug     varchar(100) UNIQUE,
    owner_user_id   uuid REFERENCES identity.users(user_id),
    title           varchar(160) NOT NULL,
    description     text,
    status          varchar(20) NOT NULL DEFAULT 'draft'
                    CHECK (status IN ('draft', 'published', 'funding', 'active', 'matured', 'settled', 'paused', 'cancelled')),
    asset_namespace varchar(80) NOT NULL,
    asset_id        varchar(160) NOT NULL,
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS treasury.campaigns (
    campaign_id     uuid PRIMARY KEY,
    fund_id         uuid NOT NULL REFERENCES treasury.funds(fund_id),
    duration_hours integer NOT NULL CHECK (duration_hours BETWEEN 1 AND 168),
    terms_version   integer NOT NULL,
    terms_snapshot  jsonb NOT NULL,
    opens_at        timestamptz NOT NULL,
    closes_at       timestamptz NOT NULL,
    status          varchar(20) NOT NULL DEFAULT 'scheduled'
                    CHECK (status IN ('scheduled', 'open', 'locked', 'active', 'matured', 'settled', 'cancelled')),
    created_at      timestamptz NOT NULL DEFAULT now(),
    CHECK (closes_at > opens_at),
    UNIQUE (fund_id, terms_version)
);
CREATE INDEX IF NOT EXISTS idx_treasury_campaigns_fund_status
    ON treasury.campaigns (fund_id, status, opens_at);

CREATE TABLE IF NOT EXISTS treasury.positions (
    position_id     uuid PRIMARY KEY,
    campaign_id     uuid NOT NULL REFERENCES treasury.campaigns(campaign_id),
    user_id         uuid NOT NULL REFERENCES identity.users(user_id),
    account_id      uuid NOT NULL REFERENCES treasury.accounts(account_id),
    principal       numeric(38, 18) NOT NULL CHECK (principal >= 0),
    status          varchar(20) NOT NULL DEFAULT 'pending'
                    CHECK (status IN ('pending', 'active', 'matured', 'withdrawn', 'cancelled')),
    opened_at       timestamptz,
    closed_at       timestamptz,
    created_at      timestamptz NOT NULL DEFAULT now(),
    UNIQUE (campaign_id, user_id, account_id)
);
CREATE INDEX IF NOT EXISTS idx_treasury_positions_user ON treasury.positions (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS treasury.ledger_transactions (
    ledger_transaction_id uuid PRIMARY KEY,
    idempotency_key varchar(200) NOT NULL UNIQUE,
    operation_type  varchar(32) NOT NULL
                    CHECK (operation_type IN ('deposit', 'withdrawal', 'allocation', 'payout', 'fee', 'reversal', 'adjustment')),
    status          varchar(16) NOT NULL DEFAULT 'draft'
                    CHECK (status IN ('draft', 'pending', 'posted', 'reversed', 'failed')),
    external_reference varchar(200),
    metadata        jsonb NOT NULL DEFAULT '{}'::jsonb,
    created_at      timestamptz NOT NULL DEFAULT now(),
    posted_at       timestamptz,
    reversed_by     uuid REFERENCES treasury.ledger_transactions(ledger_transaction_id)
);
CREATE INDEX IF NOT EXISTS idx_treasury_ledger_status_created
    ON treasury.ledger_transactions (status, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS uq_treasury_ledger_external_reference
    ON treasury.ledger_transactions (external_reference) WHERE external_reference IS NOT NULL;

CREATE TABLE IF NOT EXISTS treasury.ledger_entries (
    ledger_entry_id uuid PRIMARY KEY,
    ledger_transaction_id uuid NOT NULL REFERENCES treasury.ledger_transactions(ledger_transaction_id),
    account_id      uuid NOT NULL REFERENCES treasury.accounts(account_id),
    side            varchar(6) NOT NULL CHECK (side IN ('debit', 'credit')),
    amount          numeric(38, 18) NOT NULL CHECK (amount > 0),
    asset_namespace varchar(80) NOT NULL,
    asset_id        varchar(160) NOT NULL,
    created_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_treasury_entries_transaction
    ON treasury.ledger_entries (ledger_transaction_id);
CREATE INDEX IF NOT EXISTS idx_treasury_entries_account
    ON treasury.ledger_entries (account_id, created_at DESC);

CREATE OR REPLACE FUNCTION treasury.assert_posted_ledger_balanced()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    v_invalid_asset_count integer;
    v_current_status varchar(16);
BEGIN
    SELECT status INTO v_current_status
    FROM treasury.ledger_transactions
    WHERE ledger_transaction_id = NEW.ledger_transaction_id;
    IF v_current_status <> 'posted' THEN RETURN NEW; END IF;

    SELECT COUNT(*) INTO v_invalid_asset_count
    FROM (
        SELECT asset_namespace, asset_id
        FROM treasury.ledger_entries
        WHERE ledger_transaction_id = NEW.ledger_transaction_id
        GROUP BY asset_namespace, asset_id
        HAVING COUNT(*) FILTER (WHERE side = 'debit') = 0
            OR COUNT(*) FILTER (WHERE side = 'credit') = 0
            OR COALESCE(SUM(amount) FILTER (WHERE side = 'debit'), 0)
               <> COALESCE(SUM(amount) FILTER (WHERE side = 'credit'), 0)
    ) AS invalid_asset_groups;

    IF v_invalid_asset_count > 0 OR NOT EXISTS (
        SELECT 1 FROM treasury.ledger_entries
        WHERE ledger_transaction_id = NEW.ledger_transaction_id
    ) THEN
        RAISE EXCEPTION 'Ledger transaction % is not balanced per asset.', NEW.ledger_transaction_id
            USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_ledger_balanced_on_post ON treasury.ledger_transactions;
CREATE CONSTRAINT TRIGGER trg_ledger_balanced_on_post
AFTER UPDATE OF status ON treasury.ledger_transactions
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW WHEN (NEW.status = 'posted')
EXECUTE FUNCTION treasury.assert_posted_ledger_balanced();

CREATE OR REPLACE FUNCTION treasury.prevent_posted_transaction_reopen()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF OLD.status = 'posted' AND NEW.status <> 'posted' THEN
        RAISE EXCEPTION 'Posted ledger transactions are immutable; create a reversal transaction instead.'
            USING ERRCODE = '55000';
    END IF;
    RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_ledger_transaction_immutable ON treasury.ledger_transactions;
CREATE TRIGGER trg_ledger_transaction_immutable
BEFORE UPDATE OF status ON treasury.ledger_transactions
FOR EACH ROW EXECUTE FUNCTION treasury.prevent_posted_transaction_reopen();

CREATE OR REPLACE FUNCTION treasury.prevent_posted_entry_mutation()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    v_status varchar(16);
    v_transaction_id uuid;
BEGIN
    v_transaction_id := COALESCE(NEW.ledger_transaction_id, OLD.ledger_transaction_id);
    SELECT status INTO v_status FROM treasury.ledger_transactions
    WHERE ledger_transaction_id = v_transaction_id;
    IF v_status = 'posted' THEN
        RAISE EXCEPTION 'Posted ledger entries are immutable; create a reversal instead.'
            USING ERRCODE = '55000';
    END IF;
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_ledger_entries_immutable ON treasury.ledger_entries;
CREATE TRIGGER trg_ledger_entries_immutable
BEFORE INSERT OR UPDATE OR DELETE ON treasury.ledger_entries
FOR EACH ROW EXECUTE FUNCTION treasury.prevent_posted_entry_mutation();

CREATE TABLE IF NOT EXISTS treasury.operations (
    operation_id    uuid PRIMARY KEY,
    ledger_transaction_id uuid REFERENCES treasury.ledger_transactions(ledger_transaction_id),
    user_id         uuid NOT NULL REFERENCES identity.users(user_id),
    campaign_id     uuid REFERENCES treasury.campaigns(campaign_id),
    operation_type  varchar(16) NOT NULL CHECK (operation_type IN ('deposit', 'withdrawal', 'payout')),
    status          varchar(24) NOT NULL DEFAULT 'created'
                    CHECK (status IN ('created', 'pending', 'submitted', 'confirmed', 'finalized', 'reconciled', 'failed', 'expired', 'rejected', 'reversed')),
    asset_namespace varchar(80) NOT NULL,
    asset_id        varchar(160) NOT NULL,
    amount          numeric(38,18) NOT NULL CHECK (amount > 0),
    chain_signature varchar(200),
    idempotency_key varchar(200) NOT NULL UNIQUE,
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_treasury_operations_signature
    ON treasury.operations (asset_namespace, chain_signature) WHERE chain_signature IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_treasury_operations_user
    ON treasury.operations (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS treasury.audit_events (
    audit_event_id  uuid PRIMARY KEY,
    actor_user_id   uuid REFERENCES identity.users(user_id),
    operation_id    uuid REFERENCES treasury.operations(operation_id),
    event_type      varchar(120) NOT NULL,
    correlation_id  varchar(160),
    metadata        jsonb NOT NULL DEFAULT '{}'::jsonb,
    occurred_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_treasury_audit_operation
    ON treasury.audit_events (operation_id, occurred_at DESC);

-- Chain observations are idempotent. Never infer financial finality from mere submission.
CREATE TABLE IF NOT EXISTS chain.observed_transactions (
    chain_namespace varchar(80) NOT NULL,
    signature       varchar(200) NOT NULL,
    slot_number     bigint,
    block_time      timestamptz,
    confirmation_status varchar(24) NOT NULL DEFAULT 'observed'
                    CHECK (confirmation_status IN ('observed', 'confirmed', 'finalized', 'failed', 'orphaned')),
    transaction_kind varchar(40),
    account_reference varchar(200),
    parsed_payload  jsonb NOT NULL DEFAULT '{}'::jsonb,
    first_seen_at   timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (chain_namespace, signature)
);
CREATE INDEX IF NOT EXISTS idx_chain_transactions_status_slot
    ON chain.observed_transactions (confirmation_status, slot_number DESC);

CREATE TABLE IF NOT EXISTS chain.indexer_cursors (
    chain_namespace varchar(80) NOT NULL,
    source_name     varchar(100) NOT NULL,
    cursor_value    text,
    updated_at      timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (chain_namespace, source_name)
);

-- Transitional relational market snapshots. High-volume ticks should move to ClickHouse.
CREATE TABLE IF NOT EXISTS market.latest_snapshots (
    asset_id        varchar(160) PRIMARY KEY,
    provider        varchar(80) NOT NULL,
    price_usd       numeric(38,18),
    liquidity_usd   numeric(38,18),
    market_cap_usd  numeric(38,18),
    observed_at     timestamptz NOT NULL,
    payload         jsonb NOT NULL DEFAULT '{}'::jsonb,
    updated_at      timestamptz NOT NULL DEFAULT now()
);

COMMIT;
