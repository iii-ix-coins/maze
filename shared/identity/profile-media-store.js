'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

const DEFAULT_PROFILE_MEDIA_DIR = path.join(__dirname, '..', 'data', 'profile-media');

function isValidAvatarFileKey(userId, fileKey) {
    if (typeof userId !== 'string' || typeof fileKey !== 'string') return false;
    if (path.basename(fileKey) !== fileKey || fileKey.includes('..')) return false;
    return new RegExp(`^${userId.replace(/[.*+?^${}()|[\\]\\]/g, '\\$&')}-[0-9]{10,16}-[a-f0-9-]{36}\\.jpg$`, 'i').test(fileKey);
}

class ProfileMediaStore {
    constructor({ directory } = {}) {
        this.directory = path.resolve(directory || process.env.PROFILE_MEDIA_DIR || DEFAULT_PROFILE_MEDIA_DIR);
        if (!directory && process.env.NODE_ENV === 'production' && !process.env.PROFILE_MEDIA_DIR) {
            console.warn('[ProfileMedia] PROFILE_MEDIA_DIR is not set. Uploaded avatars will use local runtime storage and may not survive a redeploy.');
        }
    }

    pathFor(fileKey) {
        if (typeof fileKey !== 'string' || path.basename(fileKey) !== fileKey || !/^[a-f0-9-]+-[0-9]{10,16}-[a-f0-9-]{36}\.jpg$/i.test(fileKey)) {
            throw new Error('Invalid profile image key.');
        }
        return path.join(this.directory, fileKey);
    }

    async writeAvatar(userId, buffer) {
        const fileKey = `${userId}-${Date.now()}-${randomUUID()}.jpg`;
        const destination = this.pathFor(fileKey);
        const temporary = `${destination}.${randomUUID()}.tmp`;
        await fs.mkdir(this.directory, { recursive: true, mode: 0o700 });
        try {
            await fs.writeFile(temporary, buffer, { flag: 'wx', mode: 0o600 });
            await fs.rename(temporary, destination);
            return fileKey;
        } catch (error) {
            await fs.rm(temporary, { force: true }).catch(() => undefined);
            throw error;
        }
    }

    async removeAvatar(fileKey) {
        if (!fileKey) return;
        await fs.rm(this.pathFor(fileKey), { force: true });
    }

    async statAvatar(fileKey) {
        return fs.stat(this.pathFor(fileKey));
    }

    createReadStream(fileKey) {
        return require('node:fs').createReadStream(this.pathFor(fileKey));
    }
}

module.exports = { ProfileMediaStore, isValidAvatarFileKey, DEFAULT_PROFILE_MEDIA_DIR };
