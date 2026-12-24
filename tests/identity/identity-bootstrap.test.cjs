'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {
    BOOTSTRAP_ELEMENT_ID,
    createSnapshot,
    injectIdentityBootstrap,
    serializeForInlineJson,
} = require('../../shared/identity/identity-bootstrap');

const html = '<!doctype html><html><head><title>x</title></head><body></body></html>';

function extract(document) {
    const match = document.match(new RegExp(`<script id="${BOOTSTRAP_ELEMENT_ID}" type="application/json">([\\s\\S]*?)</script>`));
    return match ? JSON.parse(match[1]) : null;
}

test('anonymous and authenticated snapshots round-trip through the document', () => {
    const user = { id: 'u1', username: 'neo', walletAddress: 'Wallet1111' };
    assert.deepEqual(extract(injectIdentityBootstrap(html, createSnapshot(user))), { v: 1, authenticated: true, user });
    assert.deepEqual(extract(injectIdentityBootstrap(html, createSnapshot(null))), { v: 1, authenticated: false, user: null });
});

test('the snapshot is placed inside <head> before the closing tag', () => {
    const out = injectIdentityBootstrap(html, createSnapshot(null));
    assert.ok(out.indexOf(BOOTSTRAP_ELEMENT_ID) < out.indexOf('</head>'));
});

test('user-controlled text cannot break out of the script element', () => {
    const hostile = '</script><script>alert(1)</script> $& $1 \u2028';
    const out = injectIdentityBootstrap(html, createSnapshot({ id: 'u', username: hostile, walletAddress: 'W' }));
    assert.equal((out.match(/<\/script>/g) || []).length, 1);
    assert.equal(extract(out).user.username, hostile);
    assert.ok(!serializeForInlineJson({ a: '<' }).includes('<'));
});

test('bootstrap snapshots preserve the server-managed avatar key and social profile fields', () => {
    const user = {
        id: 'u2',
        username: 'hollld_user',
        walletAddress: 'Wallet2222',
        avatarUrl: '/api/profile-avatar/u2/u2-1765123456789-123e4567-e89b-12d3-a456-426614174000.jpg',
        socialLinks: {
            telegram: 'https://t.me/hollld_user',
            x: 'https://x.com/hollld_user',
            instagram: null,
            discord: null,
            linkedin: null,
        },
    };
    const accepted = extract(injectIdentityBootstrap(html, createSnapshot(user)));
    assert.equal(accepted.user.avatarUrl, user.avatarUrl);
    assert.deepEqual(accepted.user.socialLinks, user.socialLinks);

});
