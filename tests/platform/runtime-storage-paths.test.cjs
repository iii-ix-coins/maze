'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs');

function freshRequire(modulePath) {
    const resolved = require.resolve(modulePath);
    delete require.cache[resolved];
    return require(resolved);
}

test('price-state file can be placed on a mounted persistent volume', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hollld-price-state-'));
    const filePath = path.join(directory, 'price-state.json');
    const previous = process.env.PRICE_STATE_PATH;
    process.env.PRICE_STATE_PATH = filePath;
    try {
        const state = freshRequire('../../shared/state/priceState');
        state.setPriceState({ priceUsd: 1.25, provider: 'test' });
        assert.equal(fs.existsSync(filePath), true);
        assert.equal(state.getPriceState().priceUsd, 1.25);
    } finally {
        if (previous === undefined) delete process.env.PRICE_STATE_PATH;
        else process.env.PRICE_STATE_PATH = previous;
        fs.rmSync(directory, { recursive: true, force: true });
    }
});

test('Jupiter market DB and state paths accept deployment volume overrides', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'hollld-jupiter-paths-'));
    const previousDb = process.env.JUPITER_MARKET_DB_PATH;
    const previousState = process.env.JUPITER_MARKET_STATE_PATH;
    const dbPath = path.join(directory, 'jupiter-market.db');
    const statePath = path.join(directory, 'jupiter-market-state.json');
    process.env.JUPITER_MARKET_DB_PATH = dbPath;
    process.env.JUPITER_MARKET_STATE_PATH = statePath;
    try {
        const { config } = freshRequire('../../engines/pclqch-engine/lib/jupiter-market/config');
        assert.equal(config.dbPath, dbPath);
        assert.equal(config.statePath, statePath);
    } finally {
        if (previousDb === undefined) delete process.env.JUPITER_MARKET_DB_PATH;
        else process.env.JUPITER_MARKET_DB_PATH = previousDb;
        if (previousState === undefined) delete process.env.JUPITER_MARKET_STATE_PATH;
        else process.env.JUPITER_MARKET_STATE_PATH = previousState;
        fs.rmSync(directory, { recursive: true, force: true });
    }
});
