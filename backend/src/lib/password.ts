/**
 * Password hashing with PBKDF2-HMAC-SHA256 via the Web Crypto API.
 *
 * Why not bcrypt on Cloudflare? The Workers runtime has no native bcrypt and a
 * pure-JS bcrypt exceeds the Workers CPU budget. PBKDF2-HMAC-SHA256 with
 * 100,000 iterations (the Cloudflare WebCrypto maximum) and a unique 16-byte
 * random salt is the OWASP/NIST-recommended, runtime-native equivalent: a slow,
 * salted, one-way key-derivation function.
 *
 * Stored format:  pbkdf2-sha256$<iterations>$<base64 salt>$<base64 derived key>
 */

export const PBKDF2_ITERATIONS = 100_000;
export const PBKDF2_MAX_ITERATIONS = 100_000;
export const SALT_BYTES = 16;
export const KEY_BITS = 256;
const PREFIX = 'pbkdf2-sha256';

const encoder = new TextEncoder();

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i] as number);
  return btoa(binary);
}

export function base64ToBytes(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function deriveKey(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const material = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: salt as unknown as BufferSource, iterations, hash: 'SHA-256' },
    material,
    KEY_BITS,
  );
  return new Uint8Array(bits);
}

/** Constant-time comparison to avoid leaking information through timing. */
export function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= (a[i] as number) ^ (b[i] as number);
  return diff === 0;
}

/** Hash a password with a fresh random salt. */
export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const derived = await deriveKey(password, salt, PBKDF2_ITERATIONS);
  return [PREFIX, String(PBKDF2_ITERATIONS), bytesToBase64(salt), bytesToBase64(derived)].join('$');
}

/** Verify a plaintext password against a stored hash. Never throws on malformed input. */
export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  if (typeof stored !== 'string') return false;
  const parts = stored.split('$');
  if (parts.length !== 4 || parts[0] !== PREFIX) return false;
  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations < 1000 || iterations > PBKDF2_MAX_ITERATIONS) return false;
  try {
    const salt = base64ToBytes(parts[2] as string);
    const expected = base64ToBytes(parts[3] as string);
    if (salt.length !== SALT_BYTES || expected.length !== KEY_BITS / 8) return false;
    const actual = await deriveKey(password, salt, iterations);
    return timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

/** True when the stored hash uses the current algorithm and iteration count. */
export function needsRehash(stored: string): boolean {
  const parts = stored.split('$');
  return parts.length !== 4 || parts[0] !== PREFIX || Number(parts[1]) !== PBKDF2_ITERATIONS;
}
