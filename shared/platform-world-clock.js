'use strict';

const config = require('./platform-world-clock.json');
const epochMs = Date.parse(config.epochUtc);
const startMinuteOfDay = Number(config.gameStartMinuteOfDay);
const realMillisecondsPerGameMinute = Number(config.realMillisecondsPerGameMinute);

if (!Number.isFinite(epochMs)) {
    throw new Error('shared/platform-world-clock.json must contain a valid UTC epochUtc value.');
}
if (!Number.isInteger(startMinuteOfDay) || startMinuteOfDay < 0 || startMinuteOfDay >= 1440) {
    throw new Error('Platform world clock gameStartMinuteOfDay must be an integer from 0 to 1439.');
}
if (!Number.isSafeInteger(realMillisecondsPerGameMinute) || realMillisecondsPerGameMinute <= 0) {
    throw new Error('Platform world clock realMillisecondsPerGameMinute must be a positive integer.');
}

const immutableConfig = Object.freeze({
    epochMs,
    gameStartMinuteOfDay: startMinuteOfDay,
    realMillisecondsPerGameMinute,
});

/**
 * The epoch is immutable across sessions and server restarts. Only serverNowMs
 * changes between requests, allowing every visitor to derive the same clock.
 */
function getPlatformWorldClockSnapshot(serverNowMs = Date.now()) {
    if (!Number.isFinite(serverNowMs)) {
        throw new TypeError('serverNowMs must be a finite Unix timestamp in milliseconds.');
    }

    return {
        ok: true,
        serverNowMs,
        epochMs: immutableConfig.epochMs,
        gameStartMinuteOfDay: immutableConfig.gameStartMinuteOfDay,
        realMillisecondsPerGameMinute: immutableConfig.realMillisecondsPerGameMinute,
    };
}

module.exports = {
    PLATFORM_WORLD_CLOCK_CONFIG: immutableConfig,
    getPlatformWorldClockSnapshot,
};
