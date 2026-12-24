'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { ProfileMediaStore, isValidAvatarFileKey } = require('../../shared/identity/profile-media-store');
const { createIdentityHandlers, normalizeSocialLinks, readJpegDimensions } = require('../../shared/identity/identity-routes');

test('profile media store writes one private versioned avatar and rejects unsafe keys', async (t) => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'hollld-profile-media-'));
    const store = new ProfileMediaStore({ directory });
    const userId = '123e4567-e89b-12d3-a456-426614174000';
    const bytes = Buffer.from('cropped-avatar-test');
    t.after(() => fs.rm(directory, { recursive: true, force: true }));

    const key = await store.writeAvatar(userId, bytes);
    assert.equal(isValidAvatarFileKey(userId, key), true);
    assert.deepEqual(await fs.readFile(store.pathFor(key)), bytes);
    assert.throws(() => store.pathFor('../outside.jpg'));
    await store.removeAvatar(key);
    await assert.rejects(fs.stat(store.pathFor(key)), { code: 'ENOENT' });
});

test('social links accept only HTTPS URLs belonging to their matching platforms', () => {
    const links = normalizeSocialLinks({
        telegram: 'https://t.me/hollld_user',
        x: 'https://x.com/hollld_user',
        instagram: 'https://www.instagram.com/hollld_user',
        discord: 'https://discord.gg/hollld',
        linkedin: 'https://www.linkedin.com/in/hollld-user'
    });
    assert.equal(links.telegram, 'https://t.me/hollld_user');
    assert.equal(links.instagram, 'https://www.instagram.com/hollld_user');
    assert.equal(links.linkedin, 'https://www.linkedin.com/in/hollld-user');
    assert.equal(normalizeSocialLinks({ ...links, telegram: 'https://evil.example/hollld' }), undefined);
    assert.equal(normalizeSocialLinks({ ...links, x: 'http://x.com/hollld_user' }), undefined);
});

test('JPEG dimension parser detects a 512 by 512 crop and rejects non-JPEG data', () => {
    const jpegHeader = Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x07, 0x08, 0x02, 0x00, 0x02, 0x00, 0xff, 0xd9]);
    assert.deepEqual(readJpegDimensions(jpegHeader), { height: 512, width: 512 });
    assert.equal(readJpegDimensions(Buffer.from('not-an-image')), null);
});


test('avatar replacement stores the new image before removing the previous file', async (t) => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'hollld-avatar-replace-'));
    const mediaStore = new ProfileMediaStore({ directory });
    const userId = '123e4567-e89b-12d3-a456-426614174000';
    let activeFileKey = null;
    const store = {
        updateAvatarFileKey(id, nextKey) {
            assert.equal(id, userId);
            const previousFileKey = activeFileKey;
            activeFileKey = nextKey;
            return {
                previousFileKey,
                user: {
                    id,
                    username: 'hollld_user',
                    walletAddress: 'Wallet111111111111111111111111111111111',
                    avatarUrl: nextKey ? `/api/profile-avatar/${id}/${nextKey}` : null,
                },
            };
        },
        getAvatarFileKey() { return activeFileKey; },
    };
    const handlers = createIdentityHandlers({ store, mediaStore });
    t.after(() => fs.rm(directory, { recursive: true, force: true }));

    function jpeg512(seed) {
        return Buffer.concat([
            Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0x00, 0x07, 0x08, 0x02, 0x00, 0x02, 0x00]),
            Buffer.from(String(seed)),
            Buffer.from([0xff, 0xd9]),
        ]);
    }

    async function invokeUpload(seed) {
        let resolveResponse;
        const responseReady = new Promise((resolve) => { resolveResponse = resolve; });
        const headers = new Map();
        const res = {
            statusCode: 200,
            setHeader(name, value) { headers.set(name.toLowerCase(), value); },
            getHeader(name) { return headers.get(String(name).toLowerCase()); },
            status(code) { this.statusCode = code; return this; },
            json(payload) { this.payload = payload; resolveResponse(this); return this; },
        };
        await handlers.uploadAvatar({
            body: jpeg512(seed),
            identityUser: { id: userId },
            ip: `test-${seed}`,
        }, res);
        return responseReady;
    }

    const first = await invokeUpload('first');
    assert.equal(first.statusCode, 200);
    const firstKey = activeFileKey;
    assert.ok(firstKey);
    assert.equal(await fs.readFile(mediaStore.pathFor(firstKey)).then((value) => value.length > 0), true);

    const second = await invokeUpload('second');
    assert.equal(second.statusCode, 200);
    const secondKey = activeFileKey;
    assert.ok(secondKey);
    assert.notEqual(secondKey, firstKey);
    await assert.rejects(fs.stat(mediaStore.pathFor(firstKey)), { code: 'ENOENT' });
    assert.equal((await fs.readFile(mediaStore.pathFor(secondKey))).toString().includes('second'), true);
});
