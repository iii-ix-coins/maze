'use strict';

const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const Database = require('better-sqlite3');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

// Set these before loading the module because the exact-origin allowlist is
// intentionally parsed once at process start, rather than on each request.
process.env.IDENTITY_ALLOWED_ORIGINS = 'https://hollld.example,https://other.example';
process.env.IDENTITY_CHALLENGE_TTL_SECONDS = '300';
process.env.IDENTITY_SESSION_TTL_DAYS = '30';

const { IdentityStore } = require('../../shared/identity/identity-store');
const { createIdentityHandlers } = require('../../shared/identity/identity-routes');

const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';

function encodeBase58(bytes) {
  let leadingZeroes = 0;
  while (leadingZeroes < bytes.length && bytes[leadingZeroes] === 0) leadingZeroes += 1;

  let value = BigInt(`0x${Buffer.from(bytes).toString('hex') || '0'}`);
  let encoded = '';
  while (value > 0n) {
    const remainder = Number(value % 58n);
    encoded = BASE58_ALPHABET[remainder] + encoded;
    value /= 58n;
  }
  return `${'1'.repeat(leadingZeroes)}${encoded}` || '1';
}

function createWallet() {
  const pair = crypto.generateKeyPairSync('ed25519');
  const publicKeyDer = pair.publicKey.export({ format: 'der', type: 'spki' });
  const address = encodeBase58(publicKeyDer.subarray(-32));
  return { ...pair, address };
}

function createRequest({ body = {}, origin = 'https://hollld.example', cookie = '', ip = '127.0.0.1' } = {}) {
  const headers = {
    origin,
    cookie,
  };
  return {
    body,
    headers,
    ip,
    get(name) {
      return headers[String(name).toLowerCase()];
    },
  };
}

function createResponse() {
  return {
    headers: {},
    statusCode: 200,
    body: undefined,
    setHeader(name, value) {
      this.headers[name.toLowerCase()] = value;
      return this;
    },
    getHeader(name) {
      return this.headers[String(name).toLowerCase()];
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

function invokeWithOrigin(middleware, handler, req, res) {
  let continued = false;
  middleware(req, res, () => {
    continued = true;
    if (handler) handler(req, res);
  });
  return continued;
}

function signedMessage(wallet, message) {
  return crypto.sign(null, Buffer.from(message, 'utf8'), wallet.privateKey).toString('base64');
}

function cookiePair(response) {
  const setCookie = response.getHeader('set-cookie');
  assert.ok(setCookie, 'expected the server to set a session cookie');
  const firstCookie = Array.isArray(setCookie) ? setCookie[0] : setCookie;
  return firstCookie.split(';', 1)[0];
}

test('SIWS issues a one-time challenge, creates a durable session, updates profile, and revokes logout', (t) => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hollld-identity-'));
  const dbPath = path.join(tempDir, 'identity.sqlite3');
  const store = new IdentityStore({ dbPath });
  const handlers = createIdentityHandlers({ store });
  const wallet = createWallet();
  const wrongWallet = createWallet();
  let cookie = '';

  t.after(() => {
    store.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  // A request is only allowed to create a challenge from an explicitly
  // configured browser origin.
  const challengeRequest = createRequest({ body: { address: wallet.address }, ip: '127.0.0.10' });
  const challengeResponse = createResponse();
  assert.equal(
    invokeWithOrigin(handlers.requireTrustedOrigin, handlers.issueChallenge, challengeRequest, challengeResponse),
    true,
  );
  assert.equal(challengeResponse.statusCode, 200);
  assert.match(challengeResponse.body.message, /^hollld\.example wants you to sign in with your Solana account:/);
  assert.match(challengeResponse.body.message, /Chain ID: solana:mainnet/);
  assert.match(challengeResponse.body.nonce, /^[a-f0-9]{32}$/);
  assert.deepEqual(challengeResponse.body.signInInput, {
    domain: 'hollld.example',
    address: wallet.address,
    statement: 'Sign in to Hollld. This request will not trigger a blockchain transaction or transfer assets.',
    uri: 'https://hollld.example',
    version: '1',
    chainId: 'solana:mainnet',
    nonce: challengeResponse.body.nonce,
    issuedAt: challengeResponse.body.signInInput.issuedAt,
    expirationTime: challengeResponse.body.expiresAt,
  });

  // The structured Wallet Standard proof must be bound to the original
  // challenge bytes, not to arbitrary text supplied by the browser.
  const wrongMessage = `${challengeResponse.body.message}\nattacker-controlled`;
  const wrongMessageResponse = createResponse();
  invokeWithOrigin(
    handlers.requireTrustedOrigin,
    handlers.verifyChallenge,
    createRequest({
      body: {
        nonce: challengeResponse.body.nonce,
        address: wallet.address,
        signedMessage: Buffer.from(wrongMessage, 'utf8').toString('base64'),
        signature: signedMessage(wallet, wrongMessage),
      },
      ip: '127.0.0.10',
    }),
    wrongMessageResponse,
  );
  assert.equal(wrongMessageResponse.statusCode, 401);

  const wrongAddressResponse = createResponse();
  invokeWithOrigin(
    handlers.requireTrustedOrigin,
    handlers.verifyChallenge,
    createRequest({
      body: {
        nonce: challengeResponse.body.nonce,
        address: wrongWallet.address,
        signedMessage: Buffer.from(challengeResponse.body.message, 'utf8').toString('base64'),
        signature: signedMessage(wallet, challengeResponse.body.message),
      },
      ip: '127.0.0.10',
    }),
    wrongAddressResponse,
  );
  assert.equal(wrongAddressResponse.statusCode, 401);

  // A signature from another key is rejected and does not consume the nonce.
  const wrongSignatureRequest = createRequest({
    body: {
      nonce: challengeResponse.body.nonce,
      signature: signedMessage(wrongWallet, challengeResponse.body.message),
    },
    ip: '127.0.0.10',
  });
  const wrongSignatureResponse = createResponse();
  invokeWithOrigin(handlers.requireTrustedOrigin, handlers.verifyChallenge, wrongSignatureRequest, wrongSignatureResponse);
  assert.equal(wrongSignatureResponse.statusCode, 401);

  const verifyRequest = createRequest({
    body: {
      nonce: challengeResponse.body.nonce,
      address: wallet.address,
      signedMessage: Buffer.from(challengeResponse.body.message, 'utf8').toString('base64'),
      signature: signedMessage(wallet, challengeResponse.body.message),
      signatureType: 'ed25519',
    },
    ip: '127.0.0.10',
  });
  const verifyResponse = createResponse();
  invokeWithOrigin(handlers.requireTrustedOrigin, handlers.verifyChallenge, verifyRequest, verifyResponse);
  assert.equal(verifyResponse.statusCode, 200);
  assert.equal(verifyResponse.body.authenticated, true);
  assert.equal(verifyResponse.body.user.walletAddress, wallet.address);
  cookie = cookiePair(verifyResponse);
  const firstUserId = verifyResponse.body.user.id;
  assert.match(verifyResponse.getHeader('set-cookie'), /HttpOnly/);
  assert.match(verifyResponse.getHeader('set-cookie'), /SameSite=Lax/);

  // A second wallet creates a distinct Hollld account; it is never linked to
  // the first user's identity. The database constraint also rejects manual linking.
  const secondWalletChallenge = createResponse();
  invokeWithOrigin(
    handlers.requireTrustedOrigin,
    handlers.issueChallenge,
    createRequest({ body: { address: wrongWallet.address }, ip: '127.0.0.14' }),
    secondWalletChallenge,
  );
  assert.equal(secondWalletChallenge.statusCode, 200);
  const secondWalletVerify = createResponse();
  invokeWithOrigin(
    handlers.requireTrustedOrigin,
    handlers.verifyChallenge,
    createRequest({
      body: {
        nonce: secondWalletChallenge.body.nonce,
        address: wrongWallet.address,
        signedMessage: Buffer.from(secondWalletChallenge.body.message, 'utf8').toString('base64'),
        signature: signedMessage(wrongWallet, secondWalletChallenge.body.message),
        signatureType: 'ed25519',
      },
      ip: '127.0.0.14',
    }),
    secondWalletVerify,
  );
  assert.equal(secondWalletVerify.statusCode, 200);
  assert.notEqual(secondWalletVerify.body.user.id, firstUserId);
  assert.equal(secondWalletVerify.body.user.walletAddress, wrongWallet.address);
  assert.deepEqual(
    store.db.prepare(`SELECT user_id FROM identity_wallets WHERE address = ?`).get(wallet.address),
    { user_id: firstUserId },
  );
  assert.deepEqual(
    store.db.prepare(`SELECT user_id FROM identity_wallets WHERE address = ?`).get(wrongWallet.address),
    { user_id: secondWalletVerify.body.user.id },
  );
  assert.equal(
    store.db.prepare(`SELECT COUNT(*) AS count FROM identity_wallets WHERE user_id = ?`).get(firstUserId).count,
    1,
  );
  assert.throws(() => {
    store.db.prepare(`INSERT INTO identity_wallets (address, user_id, verified_at) VALUES (?, ?, ?)`)
      .run(createWallet().address, firstUserId, Date.now());
  }, /UNIQUE constraint failed: identity_wallets.user_id/);
  assert.throws(() => {
    store.db.prepare(`INSERT INTO identity_wallets (address, user_id, verified_at) VALUES (?, ?, ?)`)
      .run(wrongWallet.address, 'another-user', Date.now());
  }, /UNIQUE constraint failed: identity_wallets.address/);
  assert.throws(() => {
    store.db.prepare(`UPDATE identity_wallets SET address = ? WHERE address = ?`)
      .run(createWallet().address, wallet.address);
  }, /wallet identity is immutable/);
  assert.throws(() => {
    store.db.prepare(`INSERT INTO identity_sessions (token_hash, user_id, wallet_address, created_at, expires_at) VALUES (?, ?, ?, ?, ?)`)
      .run('mismatched-session', firstUserId, wrongWallet.address, Date.now(), Date.now() + 60_000);
  }, /session wallet must belong to the same Hollld account/);
  assert.throws(() => {
    store.db.prepare(`INSERT INTO identity_wallets (address, user_id, verified_at) VALUES (?, ?, ?)`)
      .run('', 'empty-wallet-user', Date.now());
  }, /wallet address is required|CHECK constraint failed/);

  // Session reads are server-backed, and remain available through a second
  // SQLite connection (the same persistence behaviour after a process restart).
  const secondStore = new IdentityStore({ dbPath });
  const secondHandlers = createIdentityHandlers({ store: secondStore });
  const sessionResponse = createResponse();
  secondHandlers.readSession(createRequest({ cookie }), sessionResponse);
  assert.equal(sessionResponse.statusCode, 200);
  assert.equal(sessionResponse.body.authenticated, true);
  assert.equal(sessionResponse.body.user.walletAddress, wallet.address);
  secondStore.close();

  // Profile changes are protected by both trusted Origin and a valid session.
  const profileRequest = createRequest({
    body: { username: 'Hollld_Player', avatarUrl: 'https://cdn.example/avatar.png', bio: 'Hollld player' },
    cookie,
    ip: '127.0.0.11',
  });
  const profileResponse = createResponse();
  let profileContinued = true;
  for (const middleware of handlers.updateProfile) {
    if (!profileContinued) break;
    profileContinued = false;
    middleware(profileRequest, profileResponse, () => { profileContinued = true; });
  }
  assert.equal(profileResponse.statusCode, 200);
  assert.equal(profileResponse.body.user.username, 'hollld_player');
  assert.equal(profileResponse.body.user.avatarUrl, undefined, 'custom avatar URLs are no longer part of the identity API');
  assert.equal(profileResponse.body.user.bio, 'Hollld player');

  // The nonce is single-use: replaying the original valid proof is rejected.
  const replayResponse = createResponse();
  invokeWithOrigin(
    handlers.requireTrustedOrigin,
    handlers.verifyChallenge,
    createRequest({
      body: {
        nonce: challengeResponse.body.nonce,
        address: wallet.address,
        signedMessage: Buffer.from(challengeResponse.body.message, 'utf8').toString('base64'),
        signature: signedMessage(wallet, challengeResponse.body.message),
        signatureType: 'ed25519',
      },
      ip: '127.0.0.12',
    }),
    replayResponse,
  );
  assert.equal(replayResponse.statusCode, 400);

  // Logout revokes the server-side session, not just the client-side UI state.
  const logoutResponse = createResponse();
  invokeWithOrigin(
    handlers.requireTrustedOrigin,
    handlers.logout,
    createRequest({ cookie, ip: '127.0.0.13' }),
    logoutResponse,
  );
  assert.equal(logoutResponse.statusCode, 200);
  const afterLogoutResponse = createResponse();
  handlers.readSession(createRequest({ cookie }), afterLogoutResponse);
  assert.equal(afterLogoutResponse.body.authenticated, false);
});

test('SIWS verification rejects a different Origin and an unapproved browser origin', (t) => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hollld-identity-origin-'));
  const store = new IdentityStore({ dbPath: path.join(tempDir, 'identity.sqlite3') });
  const handlers = createIdentityHandlers({ store });
  const wallet = createWallet();

  t.after(() => {
    store.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  const challengeResponse = createResponse();
  invokeWithOrigin(
    handlers.requireTrustedOrigin,
    handlers.issueChallenge,
    createRequest({ body: { address: wallet.address }, origin: 'https://other.example', ip: '127.0.0.20' }),
    challengeResponse,
  );
  assert.equal(challengeResponse.statusCode, 200);

  const wrongOriginResponse = createResponse();
  invokeWithOrigin(
    handlers.requireTrustedOrigin,
    handlers.verifyChallenge,
    createRequest({
      body: {
        nonce: challengeResponse.body.nonce,
        signature: signedMessage(wallet, challengeResponse.body.message),
      },
      origin: 'https://hollld.example',
      ip: '127.0.0.20',
    }),
    wrongOriginResponse,
  );
  assert.equal(wrongOriginResponse.statusCode, 400);

  const unapprovedResponse = createResponse();
  let reachedHandler = false;
  handlers.requireTrustedOrigin(
    createRequest({ origin: 'https://untrusted.example', ip: '127.0.0.21' }),
    unapprovedResponse,
    () => { reachedHandler = true; },
  );
  assert.equal(reachedHandler, false);
  assert.equal(unapprovedResponse.statusCode, 403);
});


test('IdentityStore refuses legacy accounts with multiple wallets without deleting identity data', (t) => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'hollld-identity-multi-wallet-guard-'));
  const dbPath = path.join(tempDir, 'identity.sqlite3');
  const seedDb = new Database(dbPath);
  seedDb.exec(`
    CREATE TABLE identity_users (
      id TEXT PRIMARY KEY, username TEXT COLLATE NOCASE UNIQUE,
      created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
    );
    CREATE TABLE identity_wallets (
      address TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES identity_users(id) ON DELETE CASCADE,
      chain TEXT NOT NULL DEFAULT 'solana:mainnet', verified_at INTEGER NOT NULL
    );
    INSERT INTO identity_users (id, created_at, updated_at) VALUES ('legacy-user', 1, 1);
    INSERT INTO identity_wallets (address, user_id, verified_at) VALUES
      ('legacy-wallet-one', 'legacy-user', 1),
      ('legacy-wallet-two', 'legacy-user', 2);
  `);
  seedDb.close();

  const store = new IdentityStore({ dbPath });
  t.after(() => {
    store.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  assert.throws(
    () => store.getChallenge('not-present'),
    /violates the single-wallet policy.*legacy-user.*2 wallets/i,
  );

  const verificationDb = new Database(dbPath, { readonly: true });
  const retainedWallets = verificationDb.prepare(
    `SELECT address FROM identity_wallets WHERE user_id = ? ORDER BY address`,
  ).all('legacy-user');
  verificationDb.close();
  assert.deepEqual(retainedWallets, [
    { address: 'legacy-wallet-one' },
    { address: 'legacy-wallet-two' },
  ]);
});
