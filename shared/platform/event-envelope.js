'use strict';

const { randomUUID } = require('node:crypto');

const EVENT_TYPE_PATTERN = /^[a-z][a-z0-9]*(?:[._][a-z0-9]+)+$/;

function requiredString(value, name, maxLength = 160) {
    if (typeof value !== 'string' || !value.trim() || value.length > maxLength) {
        throw new TypeError(`${name} must be a non-empty string (max ${maxLength}).`);
    }
    return value.trim();
}

/**
 * Build the common event envelope used by Game, Social, Media and Treasury.
 * Domain-specific payload validation remains the responsibility of each schema.
 */
function createEventEnvelope(input) {
    if (!input || typeof input !== 'object') throw new TypeError('Event input is required.');
    const eventType = requiredString(input.eventType, 'eventType', 160);
    if (!EVENT_TYPE_PATTERN.test(eventType)) throw new TypeError('eventType must use a stable dotted event name.');
    const aggregateType = requiredString(input.aggregateType, 'aggregateType', 80);
    const aggregateId = requiredString(String(input.aggregateId ?? ''), 'aggregateId', 160);
    const regionId = requiredString(input.regionId || process.env.PLATFORM_REGION_ID || 'local', 'regionId', 80);
    const cellId = requiredString(input.cellId || process.env.PLATFORM_CELL_ID || 'local-01', 'cellId', 80);
    const sequence = Number(input.sequence);
    const eventId = input.eventId || randomUUID();
    if (typeof eventId !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(eventId)) {
        throw new TypeError('eventId must be a UUID.');
    }
    const idempotencyKey = input.idempotencyKey == null ? null : requiredString(input.idempotencyKey, 'idempotencyKey', 200);
    if (aggregateType === 'treasury_operation' && !idempotencyKey) {
        throw new TypeError('Treasury events require an idempotencyKey.');
    }
    if (!Number.isSafeInteger(sequence) || sequence < 1) throw new TypeError('sequence must be a positive safe integer.');
    const occurredAt = input.occurredAt ? new Date(input.occurredAt) : new Date();
    if (Number.isNaN(occurredAt.getTime())) throw new TypeError('occurredAt must be a valid date.');
    if (!input.payload || typeof input.payload !== 'object' || Array.isArray(input.payload)) {
        throw new TypeError('payload must be an object.');
    }

    const envelope = {
        eventId,
        eventType,
        schemaVersion: Number.isSafeInteger(input.schemaVersion) && input.schemaVersion > 0 ? input.schemaVersion : 1,
        aggregateType,
        aggregateId,
        sequence,
        occurredAt: occurredAt.toISOString(),
        regionId,
        cellId,
        actorId: input.actorId == null ? null : requiredString(String(input.actorId), 'actorId', 160),
        payload: input.payload
    };
    if (idempotencyKey) envelope.idempotencyKey = idempotencyKey;
    return Object.freeze(envelope);
}

function eventPartitionKey(event) {
    if (!event || typeof event.aggregateType !== 'string' || typeof event.aggregateId !== 'string') {
        throw new TypeError('A valid event is required to create a partition key.');
    }
    return `${event.aggregateType}:${event.aggregateId}`;
}

module.exports = { createEventEnvelope, eventPartitionKey };
