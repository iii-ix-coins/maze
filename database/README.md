# Hollld PostgreSQL Foundation

This folder contains the initial PostgreSQL schema foundation for the Hollld platform. The migration keeps account, social, media, treasury, chain and market data boundaries separate. The retired Maze multiplayer game schema and replay persistence have been removed.

## Schemas

- `platform`: schema migration tracking, transactional outbox and idempotency keys.
- `identity`: users, verified wallets, authentication challenges and sessions.
- `social`: follows, blocks, posts, post authors, likes, comments and saves.
- `media`: metadata for user-uploaded media stored in object storage.
- `treasury`: ledger accounts, transactions, entries, funds and audit records.
- `chain`: observed on-chain transactions and processing state.
- `market`: market data and asset metadata.

The migration creates the target schema but does not automatically switch existing services to PostgreSQL. Run it only after configuring the target database and reviewing the deployment plan.
