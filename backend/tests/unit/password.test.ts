import { describe, expect, it } from 'vitest';
import {
  PBKDF2_ITERATIONS,
  base64ToBytes,
  bytesToBase64,
  hashPassword,
  needsRehash,
  timingSafeEqual,
  verifyPassword,
} from '../../src/lib/password';

describe('password hashing (PBKDF2-HMAC-SHA256)', () => {
  it('produces a prefixed hash with 100,000 iterations and a 16-byte salt', async () => {
    const hash = await hashPassword('CorrectHorse1');
    const parts = hash.split('$');
    expect(parts).toHaveLength(4);
    expect(parts[0]).toBe('pbkdf2-sha256');
    expect(Number(parts[1])).toBe(PBKDF2_ITERATIONS);
    expect(base64ToBytes(parts[2] as string)).toHaveLength(16);
    expect(base64ToBytes(parts[3] as string)).toHaveLength(32);
    expect(hash).not.toContain('CorrectHorse1');
  });

  it('verifies the correct password and rejects a wrong one', async () => {
    const hash = await hashPassword('LaunchPad@2026');
    expect(await verifyPassword('LaunchPad@2026', hash)).toBe(true);
    expect(await verifyPassword('LaunchPad@2025', hash)).toBe(false);
    expect(await verifyPassword('launchpad@2026', hash)).toBe(false);
  });

  it('uses a unique random salt so identical passwords hash differently', async () => {
    const [first, second] = await Promise.all([hashPassword('SamePassword1'), hashPassword('SamePassword1')]);
    expect(first).not.toBe(second);
    expect(await verifyPassword('SamePassword1', first)).toBe(true);
    expect(await verifyPassword('SamePassword1', second)).toBe(true);
  });

  it('supports unicode and long passphrases', async () => {
    const unicode = '密码-Πρόσβαση-🚀-2026';
    const long = `${'a1'.repeat(40)}-end`;
    const unicodeHash = await hashPassword(unicode);
    const longHash = await hashPassword(long);
    expect(await verifyPassword(unicode, unicodeHash)).toBe(true);
    expect(await verifyPassword('wrong', unicodeHash)).toBe(false);
    expect(await verifyPassword(long, longHash)).toBe(true);
  });

  it('rejects malformed or tampered stored hashes without throwing', async () => {
    const valid = await hashPassword('StrongPass1');
    const parts = valid.split('$');
    const tampered = [parts[0], parts[1], parts[2], bytesToBase64(new Uint8Array(32).fill(1))].join('$');
    for (const candidate of ['', 'plain-text', 'bcrypt$10$abc$def', tampered, valid.replace('$100000$', '$9999999$')]) {
      expect(await verifyPassword('StrongPass1', candidate)).toBe(false);
    }
  });

  it('flags hashes with legacy iteration counts for transparent rehashing', async () => {
    const fresh = await hashPassword('StrongPass1');
    expect(needsRehash(fresh)).toBe(false);
    expect(needsRehash(fresh.replace('$100000$', '$5000$'))).toBe(true);
    expect(needsRehash('not-a-hash')).toBe(true);
  });

  it('compares byte arrays without early exit', () => {
    expect(timingSafeEqual(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 3]))).toBe(true);
    expect(timingSafeEqual(new Uint8Array([1, 2, 3]), new Uint8Array([1, 2, 4]))).toBe(false);
    expect(timingSafeEqual(new Uint8Array([1, 2]), new Uint8Array([1, 2, 3]))).toBe(false);
  });

  it('round-trips arbitrary bytes through base64 helpers', () => {
    const bytes = new Uint8Array(256);
    for (let i = 0; i < 256; i += 1) bytes[i] = i;
    expect(Array.from(base64ToBytes(bytesToBase64(bytes)))).toEqual(Array.from(bytes));
  });
});
