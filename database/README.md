# MAZE PostgreSQL Foundation

This folder contains the first PostgreSQL schema foundation for the future MAZE data platform.
It is intentionally separate from the current SQLite runtime so that applying the schema does not
silently switch production traffic or create a partial cutover.

## What the first migration creates

- `identity`: global user IDs, wallets, SIWS challenges and sessions.
- `social`: follows, blocks, posts, co-authors, likes, comments and saves.
- `media`: metadata for objects stored outside SQL.
- `games`: durable game metadata, participants, results, replay manifests and checkpoints.
- `treasury`: funds, 1–168 hour campaigns, positions, ledger transactions, immutable posted entries and deposit/withdrawal operation state and audit events.
- `chain`: observed transactions and indexer cursors.
- `market`: a small latest-snapshot relational read model; high-volume market ticks belong in an analytical store such as ClickHouse.
- `platform`: schema migrations, transactional outbox and idempotency keys. A small parameterized outbox repository helper is provided for callers that already hold a PostgreSQL transaction client. Enqueue the outbox row in the same transaction as the domain write; publishers must use idempotent consumers and a stable aggregate partition key.

The migration does **not** install Redis, Kafka, ClickHouse, S3-compatible storage, a blockchain contract, or a PostgreSQL application adapter. It does not migrate SQLite rows. Those steps require provisioned infrastructure and a separately reviewed cutover.

## Apply to a dedicated PostgreSQL database

Use a staging database first. Install PostgreSQL client tools (`psql`) in the operator environment, then set `DATABASE_URL` in a secure shell/secret manager (never commit it):

```bash
DB_MIGRATION_DRY_RUN=true npm run db:migrate
npm run db:migrate
```

On Windows, use PowerShell with `psql.exe` on `PATH`, or set `PSQL_BIN` to its full executable path. The script stops on the first SQL error, records a SHA-256 checksum and skips already-applied migrations. If an applied migration file changes, it stops and requires a new migration instead. Each migration manages its own transaction.

Do not run this automatically from `npm start` or the Railway build step. Schema migrations must be an explicit deployment operation with backup and approval.

## Current runtime versus target runtime

The current application still uses SQLite for Identity, PCLQCH and Jupiter Market. This migration creates the target PostgreSQL schemas but does not activate them. The current Maze multiplayer process still keeps live rooms/connections in process memory. It is therefore **single-instance stateful** and is not safe to scale horizontally as multiple independent replicas.

For interim Railway persistence, a Volume must be mounted at a path and every SQLite/JSON runtime path must be explicitly pointed into that Volume. Recommended example mount: `/data`. Set the environment variables shown in `.env.example`. A single local SQLite file must not be concurrently shared by several app replicas or placed on an object-storage mount.

## Treasury warning

The schema provides a starting data model and a deferred balance check for posted ledger transactions. It is not a production custody system or audited financial implementation. Before accepting real funds, implement reviewed transaction services, signing/custody controls, chain finality rules, reconciliation, operational controls, security review and legal/compliance review. Never treat a database row alone as proof of on-chain settlement.

## Scaling policy

The logical schemas are domain boundaries, not a promise that one SQL cluster can support a billion live connections. Start with a small number of managed clusters and add shards/replicas based on measured load. WebSocket connection scale is handled by regional gateways and cells, not by the SQL database.
