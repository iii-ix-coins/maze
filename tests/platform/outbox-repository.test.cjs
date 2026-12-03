'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createEventEnvelope } = require('../../shared/platform/event-envelope');
const {
    enqueueOutboxEvent,
    claimOutboxBatch,
    markOutboxEventPublished,
    markOutboxEventFailed
} = require('../../shared/platform/events/outbox-repository');

test('outbox persistence uses parameterized SQL and aggregate partition key', async () => {
    let captured;
    const client = { query: async (sql, values) => { captured = { sql, values }; return { rows: [] }; } };
    const event = createEventEnvelope({
        eventType: 'game.finished', aggregateType: 'game', aggregateId: 'g-1', sequence: 9,
        regionId: 'eu', cellId: 'eu-1', payload: { winner: 'u-1' }
    });
    await enqueueOutboxEvent(client, event);
    assert.match(captured.sql, /INSERT INTO platform\.outbox_events/);
    assert.match(captured.sql, /\$1/);
    assert.equal(captured.values[5], 'game:g-1');
    assert.equal(JSON.parse(captured.values[8]).winner, 'u-1');
});

test('outbox claim is bounded and marks events with parameterized IDs', async () => {
    const calls = [];
    const client = {
        query: async (sql, values) => {
            calls.push({ sql, values });
            return { rows: [{ event_id: 'e-1' }] };
        }
    };
    const rows = await claimOutboxBatch(client, 50000);
    assert.equal(rows.length, 1);
    assert.equal(calls[0].values[0], 1000);
    await markOutboxEventPublished(client, 'e-1');
    await markOutboxEventFailed(client, 'e-2', new Error('temporary'));
    assert.deepEqual(calls[1].values, ['e-1']);
    assert.deepEqual(calls[2].values, ['e-2', 'temporary']);
});
