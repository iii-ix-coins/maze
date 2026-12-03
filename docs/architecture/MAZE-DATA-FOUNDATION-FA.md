# MAZE Data Foundation — implementation status

## Implemented in this change

1. Added a PostgreSQL foundation migration with logical schemas for `identity`, `social`, `media`, `games`, `treasury`, `chain`, `market`, and `platform`.
2. Added durable core entities for users/wallets/sessions, follows/posts/co-authors/interactions, media metadata, game sessions/participants/results, replay manifests/checkpoints, Treasury campaigns/positions/ledger/operations, chain observations, an outbox, and idempotency keys.
3. Added a deferred balance validation for posted double-entry ledger transactions and a trigger preventing mutation of posted ledger entries.
4. Added versioned JSON event contracts for Game and Treasury and a shared event-envelope builder with per-aggregate sequence and region/cell metadata.
5. Added an explicit `psql`-based migration command. Migrations are never automatically executed by `npm start` or the Railway build.
6. Made the current SQLite/JSON runtime paths configurable so a single Railway Persistent Volume mounted at `/data` can be used during the transition:
   - `IDENTITY_DB_PATH`
   - `PCLQCH_DB_PATH`
   - `PRICE_STATE_PATH`
   - `JUPITER_MARKET_DB_PATH`
   - `JUPITER_MARKET_STATE_PATH`
7. Made PCLQCH price-history retention configurable through `PRICE_HISTORY_RETENTION_DAYS` (defaults to the existing 15-day behavior).
8. Added Maze Server region/cell/instance labels to its health payload and startup log.
9. The Maze health payload explicitly reports that the state backend is `process-memory` and `multiInstanceReady=false`. An environment label cannot falsely enable horizontal-scaling readiness.
10. Added tests for the event envelope and configurable persistent-volume paths.

## Not activated / not claimed

- The application does not yet use PostgreSQL at runtime. Current Identity, PCLQCH and Jupiter Market writers still use SQLite. The SQL migration creates the target model only; it does not perform a data cutover.
- No Redis, Kafka/Redpanda, ClickHouse, S3/R2 SDK or distributed WebSocket state adapter has been installed or connected.
- The current Maze Server is still a single-process in-memory room authority. It must not be scaled to multiple independent replicas. The new health metadata makes that limitation visible; it does not remove it.
- No real Treasury deposit/withdrawal endpoint or smart contract is implemented by this foundation. The schema is not financial production approval.
- No one-billion-connection capacity is asserted. That requires a dedicated regional/cell design, load generation, network capacity modelling, chaos tests and measured SLOs.

## Current deployment safety

For the current SQLite runtime, if using Railway, mount one Persistent Volume at `/data` and set all current database/state paths to files below `/data`. Keep the current stateful Maze Server at one replica. Do not mount SQLite on an object store or share one SQLite database file concurrently among horizontally scaled application instances.

## PostgreSQL migration workflow

1. Create a dedicated staging PostgreSQL database.
2. Back it up and set `DATABASE_URL` only in a secure operator environment.
3. Run `DB_MIGRATION_DRY_RUN=true npm run db:migrate`.
4. Run `npm run db:migrate` using a host with `psql` installed.
5. Verify schemas, constraints and indexes.
6. Build and test a proper repository adapter and data migration before changing application reads/writes.

Never put `DATABASE_URL` into a `VITE_*` variable or commit it.

## Design principles

- PostgreSQL schemas express domain ownership; they do not force one physical cluster per schema.
- Treasury gets a separate database/role boundary before handling real funds.
- Replay event streams and media binaries belong in event/object storage; SQL stores ownership and manifests.
- A Game Session is independent from its Social Post.
- Region/cell identifiers are metadata until a real coordinator and shared-state adapter are deployed.
