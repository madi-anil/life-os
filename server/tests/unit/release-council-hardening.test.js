import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { clearUserOfflineData } from '../../../client/src/lib/offlineDb.js';
import { clearUserWardrobePhotos } from '../../../client/src/lib/wardrobeMediaDb.js';
import {
  decryptJsonWithPassphrase,
  encryptJsonWithPassphrase,
} from '../../../shared/crypto.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '../../..');

describe('Release Council Hardening', () => {
  const originalIndexedDb = globalThis.indexedDB;

  afterEach(() => {
    if (originalIndexedDb === undefined) {
      delete globalThis.indexedDB;
    } else {
      globalThis.indexedDB = originalIndexedDb;
    }
  });

  it('.gitignore ignores artifacts/ snapshots', () => {
    const gitignore = fs.readFileSync(path.join(repoRoot, '.gitignore'), 'utf8');
    expect(gitignore).toMatch(/(^|\r?\n)artifacts\/(\r?\n|$)/);
  });

  it('clearUserOfflineData and clearUserWardrobePhotos no-op cleanly when indexedDB is undefined', async () => {
    delete globalThis.indexedDB;

    await expect(clearUserOfflineData()).resolves.toBe(false);
    await expect(clearUserWardrobePhotos('user-123')).resolves.toBe(false);
    await expect(clearUserWardrobePhotos()).resolves.toBe(false);
  });

  it('useAuth.js purges offline data, wardrobe photos, and lifeos_vibe_prefs on logout', () => {
    const source = fs.readFileSync(
      path.join(repoRoot, 'client/src/hooks/useAuth.js'),
      'utf8',
    );
    expect(source).toContain('const prevUserId = qc.getQueryData(AUTH_KEY)?.id;');
    expect(source).toContain('clearUserOfflineData()');
    expect(source).toContain('clearUserWardrobePhotos(prevUserId)');
    expect(source).toContain("localStorage.removeItem('lifeos_vibe_prefs')");
    expect(source).toContain('Promise.allSettled');
    expect(source).not.toContain("removeItem('life-os-theme')");
    expect(source).not.toContain("removeItem('lifeos_ui_variant')");
    expect(source).not.toContain("removeItem('life-os-nav-collapsed')");
  });

  it('shared/crypto.js generates unique random 12-byte IVs across repeated encryptions', async () => {
    const payload = { diary: 'private note', mood: 'calm' };
    const passphrase = 'correct-horse-battery-staple';
    const salt = 'user-salt-1';

    const envelopes = await Promise.all([
      encryptJsonWithPassphrase(payload, passphrase, salt),
      encryptJsonWithPassphrase(payload, passphrase, salt),
      encryptJsonWithPassphrase(payload, passphrase, salt),
    ]);

    const ivSet = new Set(envelopes.map((env) => env.iv));
    expect(ivSet.size).toBe(3);

    for (const env of envelopes) {
      expect(Buffer.from(env.iv, 'base64').byteLength).toBe(12);
      const decrypted = await decryptJsonWithPassphrase(env, passphrase, salt);
      expect(decrypted).toEqual(payload);
    }
  });
});
