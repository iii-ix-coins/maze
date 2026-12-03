'use strict';

const { eventPartitionKey } = require('../event-envelope');

/**
 * Persist an event using the caller's existing SQL transaction client.
 * The caller must commit the domain write and this insert in the same transaction.
 * `sqlClient` intentionally follows the small `pg` client.query interface without
 * importing a database driver into the current SQLite application runtime.
 */
async function enqueueOutboxEvent(sqlClient, event) {
    if (!sqlClient || typeof sqlClient.query !== 'function') {
        throw new TypeError('A PostgreSQL transaction client with query() is required.');
    }
    if (!event || typeof event !== 'object') throw new TypeError('A normalized event is required.');

    const values = [
        event.eventId,
        event.eventType,
        event.schemaVersion,
        event.aggregateType,
        event.aggregateId,
        eventPartitionKey(event),
        event.regionId,
        event.cellId || null,
        JSON.stringify(event.payload),
        event.occurredAt
    ];

    await sqlClient.query(
        `INSERT INTO platform.outbox_events (
            event_id, event_type, schema_version, aggregate_type, aggregate_id,
            partition_key, region_id, cell_id, payload, occurred_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10)
        ON CONFLICT (event_id) DO NOTHING`,
        values
    );
}

async function claimOutboxBatch(sqlClient, limit = 100) {
    if (!sqlClient || typeof sqlClient.query !== 'function') {
        throw new TypeError('A PostgreSQL transaction client with query() is required.');
    }
    const normalizedLimit = Math.max(1, Math.min(1000, Math.floor(Number(limit) || 100)));
    const result = await sqlClient.query(
        `SELECT event_id, event_type, schema_version, aggregate_type, aggregate_id,
                partition_key, region_id, cell_id, payload, occurred_at, created_at, publish_attempts
         FROM platform.outbox_events
         WHERE published_at IS NULL
         ORDER BY created_at, event_id
         FOR UPDATE SKIP LOCKED
         LIMIT $1`,
        [normalizedLimit]
    );
    return Array.isArray(result?.rows) ? result.rows : [];
}

async function markOutboxEventPublished(sqlClient, eventId) {
    if (!sqlClient || typeof sqlClient.query !== 'function') {
        throw new TypeError('A PostgreSQL transaction client with query() is required.');
    }
    await sqlClient.query(
        `UPDATE platform.outbox_events
         SET published_at = now(), publish_attempts = publish_attempts + 1, last_error = NULL
         WHERE event_id = $1 AND published_at IS NULL`,
        [eventId]
    );
}

async function markOutboxEventFailed(sqlClient, eventId, error) {
    if (!sqlClient || typeof sqlClient.query !== 'function') {
        throw new TypeError('A PostgreSQL transaction client with query() is required.');
    }
    const message = String(error?.message || error || 'Unknown event publication error').slice(0, 4000);
    await sqlClient.query(
        `UPDATE platform.outbox_events
         SET publish_attempts = publish_attempts + 1, last_error = $2
         WHERE event_id = $1 AND published_at IS NULL`,
        [eventId, message]
    );
}

module.exports = {
    enqueueOutboxEvent,
    claimOutboxBatch,
    markOutboxEventPublished,
    markOutboxEventFailed
};
