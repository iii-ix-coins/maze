'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
    PLATFORM_WORLD_CLOCK_CONFIG,
    getPlatformWorldClockSnapshot,
} = require('../../shared/platform-world-clock');

test('platform world clock keeps one immutable UTC epoch and the 4:20 AM baseline', () => {
    assert.equal(PLATFORM_WORLD_CLOCK_CONFIG.gameStartMinuteOfDay, 260);
    assert.equal(PLATFORM_WORLD_CLOCK_CONFIG.realMillisecondsPerGameMinute, 1_500);
    assert.equal(Number.isFinite(PLATFORM_WORLD_CLOCK_CONFIG.epochMs), true);

    const first = getPlatformWorldClockSnapshot(1_800_000_000_000);
    const afterReload = getPlatformWorldClockSnapshot(1_800_000_005_000);
    assert.equal(first.epochMs, afterReload.epochMs);
    assert.equal(first.epochMs, PLATFORM_WORLD_CLOCK_CONFIG.epochMs);
});

test('all visitors at the same server instant receive the same world-clock snapshot', () => {
    const firstVisitor = getPlatformWorldClockSnapshot(1_800_000_000_000);
    const secondVisitor = getPlatformWorldClockSnapshot(1_800_000_000_000);
    assert.deepEqual(firstVisitor, secondVisitor);
});

test('server snapshots preserve real UTC time and the fixed accelerated rate', () => {
    const now = 1_800_000_000_000;
    const snapshot = getPlatformWorldClockSnapshot(now);
    assert.equal(snapshot.serverNowMs, now);
    assert.equal(snapshot.realMillisecondsPerGameMinute, 1_500);
    assert.equal(snapshot.epochMs, PLATFORM_WORLD_CLOCK_CONFIG.epochMs);
});
