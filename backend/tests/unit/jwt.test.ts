import { describe, expect, it } from 'vitest';
import {
  TOKEN_TTL_SECONDS,
  extractBearerToken,
  signAuthToken,
  verifyAuthToken,
  type TokenSubject,
} from '../../src/lib/jwt';
import { ApiError } from '../../src/lib/errors';

const SECRET = 'unit-test-secret-key-0123456789abcdef';
const USER: TokenSubject = { id: 7, email: 'alice@example.com', name: 'Alice', role: 'student', token_version: 2 };

describe('JWT authentication helpers', () => {
  it('signs and verifies a token carrying the expected claims', async () => {
    const token = await signAuthToken(USER, SECRET);
    expect(token.split('.')).toHaveLength(3);
    const payload = await verifyAuthToken(token, SECRET);
    expect(payload.sub).toBe('7');
    expect(payload.email).toBe('alice@example.com');
    expect(payload.role).toBe('student');
    expect(payload.ver).toBe(2);
    expect(payload.exp - payload.iat).toBe(TOKEN_TTL_SECONDS);
  });

  it('rejects a token signed with a different secret', async () => {
    const token = await signAuthToken(USER, SECRET);
    await expect(verifyAuthToken(token, 'another-secret-key-0123456789abcdef')).rejects.toMatchObject({
      status: 401,
      code: 40101,
    });
  });

  it('rejects a token whose payload has been tampered with', async () => {
    const token = await signAuthToken(USER, SECRET);
    const [header, payload, signature] = token.split('.');
    const forgedPayload = Buffer.from(JSON.stringify({ sub: '7', email: 'alice@example.com', role: 'admin', name: 'Alice', ver: 2 }))
      .toString('base64url');
    await expect(verifyAuthToken(`${header}.${forgedPayload}.${signature}`, SECRET)).rejects.toBeInstanceOf(ApiError);
  });

  it('rejects an expired token', async () => {
    const expired = await signAuthToken(USER, SECRET, -30);
    await expect(verifyAuthToken(expired, SECRET)).rejects.toMatchObject({ status: 401, code: 40101 });
  });

  it('rejects structurally invalid tokens', async () => {
    for (const candidate of ['', 'abc', 'a.b', 'a.b.c']) {
      await expect(verifyAuthToken(candidate, SECRET)).rejects.toMatchObject({ status: 401, code: 40101 });
    }
  });

  it('extracts bearer tokens from Authorization headers regardless of case', () => {
    expect(extractBearerToken('Bearer abc.def.ghi')).toBe('abc.def.ghi');
    expect(extractBearerToken('bearer   abc.def.ghi  ')).toBe('abc.def.ghi');
    expect(extractBearerToken('Basic dXNlcjpwYXNz')).toBeNull();
    expect(extractBearerToken('Bearer ')).toBeNull();
    expect(extractBearerToken(undefined)).toBeNull();
    expect(extractBearerToken('')).toBeNull();
  });
});
