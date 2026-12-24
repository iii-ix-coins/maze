'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createEventEnvelope, eventPartitionKey } = require('../../shared/platform/event-envelope');

test('creates a versioned platform event envelope with a stable aggregate partition key', () => {
    const event = createEventEnvelope({
        eventType: 'game.player_moved',
        aggregateType: 'game',
        aggregateId: 'game-123',
        sequence: 7,
        regionId: 'eu-west',
        cellId: 'eu-west-04',
        payload: { from: 10, to: 11, direction: 1 }
    });

    assert.equal(event.schemaVersion, 1);
    assert.equal(event.aggregateId, 'game-123');
    assert.equal(event.sequence, 7);
    assert.equal(event.regionId, 'eu-west');
    assert.equal(event.cellId, 'eu-west-04');
    assert.equal(eventPartitionKey(event), 'game:game-123');
    assert.ok(Number.isFinite(Date.parse(event.occurredAt)));
});

test('rejects incomplete or unordered events', () => {
    assert.throws(() => createEventEnvelope({}), /eventType/);
    assert.throws(() => createEventEnvelope({
        eventType: 'game.player_moved', aggregateType: 'game', aggregateId: 'g', sequence: 0, payload: {}
    }), /sequence/);
    assert.throws(() => createEventEnvelope({
        eventType: 'game.player_moved', aggregateType: 'game', aggregateId: 'g', sequence: 1, payload: []
    }), /payload/);
});

test('treasury envelopes require an idempotency key', () => {
    assert.throws(() => createEventEnvelope({
        eventType: 'treasury.deposit.created', aggregateType: 'treasury_operation',
        aggregateId: 'op-1', sequence: 1, payload: {}
    }), /idempotencyKey/);
    const event = createEventEnvelope({
        eventType: 'treasury.deposit.created', aggregateType: 'treasury_operation',
        aggregateId: 'op-1', sequence: 1, idempotencyKey: 'deposit-request-0001', payload: { amount: '1.0' }
    });
    assert.equal(event.idempotencyKey, 'deposit-request-0001');
});
