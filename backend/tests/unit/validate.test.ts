import { describe, expect, it } from 'vitest';
import {
  assertOneOf,
  buildMeta,
  calculateProgress,
  detectImageMime,
  escapeLike,
  isValidDateOnly,
  normalizeTags,
  optionalDateOnly,
  optionalHttpUrl,
  optionalText,
  parseIdParam,
  parsePagination,
  requireEmail,
  requireHexColor,
  requireInt,
  requireString,
  slugify,
  toCsv,
  validatePassword,
} from '../../src/lib/validate';
import { ApiError } from '../../src/lib/errors';

describe('string, email and password validation', () => {
  it('trims required strings and enforces length bounds', () => {
    expect(requireString('  LaunchPad  ', 'Title', { min: 3, max: 20 })).toBe('LaunchPad');
    expect(() => requireString('   ', 'Title')).toThrow('Title is required.');
    expect(() => requireString('ab', 'Title', { min: 3 })).toThrow('Title must be at least 3 characters.');
    expect(() => requireString('x'.repeat(21), 'Title', { max: 20 })).toThrow('Title must be at most 20 characters.');
    expect(() => requireString(42, 'Title')).toThrow(ApiError);
  });

  it('handles optional text updates: undefined keeps, null clears', () => {
    expect(optionalText(undefined, 'Bio')).toBeUndefined();
    expect(optionalText(null, 'Bio')).toBe('');
    expect(optionalText('  hello  ', 'Bio')).toBe('hello');
    expect(() => optionalText('x'.repeat(401), 'Bio', { max: 400 })).toThrow(ApiError);
  });

  it('normalises valid emails and rejects invalid ones', () => {
    expect(requireEmail('  Alice@Example.COM ')).toBe('alice@example.com');
    for (const bad of ['', 'plainaddress', 'a@b', 'a b@c.com', 'a@b..com', null]) {
      expect(() => requireEmail(bad)).toThrow(ApiError);
    }
  });

  it('enforces the password policy (8+ chars, letter and number)', () => {
    expect(validatePassword('GoodPass1')).toBe('GoodPass1');
    expect(() => validatePassword('short1')).toThrow('at least 8');
    expect(() => validatePassword('allletters')).toThrow('at least one letter and one number');
    expect(() => validatePassword('12345678')).toThrow('at least one letter and one number');
    expect(() => validatePassword(12345678)).toThrow(ApiError);
  });
});

describe('numbers, enums, URLs and dates', () => {
  it('validates bounded integers and whitelisted enums', () => {
    expect(requireInt(5, 'rating', { min: 1, max: 5 })).toBe(5);
    expect(() => requireInt(6, 'rating', { min: 1, max: 5 })).toThrow('Rating must be at most 5.');
    expect(() => requireInt(2.5, 'rating')).toThrow('Rating must be an integer.');
    expect(assertOneOf('idea', ['idea', 'building'] as const, 'status')).toBe('idea');
    expect(() => assertOneOf('archived', ['idea', 'building'] as const, 'status')).toThrow(ApiError);
  });

  it('accepts only http(s) URLs and treats empty values as null', () => {
    expect(optionalHttpUrl('https://github.com/org/repo', 'Repo URL')).toBe('https://github.com/org/repo');
    expect(optionalHttpUrl('', 'Repo URL')).toBeNull();
    expect(optionalHttpUrl(undefined, 'Repo URL')).toBeUndefined();
    for (const bad of ['ftp://example.com', 'javascript:alert(1)', 'not-a-url', 'https://', 123]) {
      expect(() => optionalHttpUrl(bad, 'Repo URL')).toThrow(ApiError);
    }
  });

  it('validates real calendar dates in YYYY-MM-DD format', () => {
    expect(isValidDateOnly('2028-02-29')).toBe(true);
    expect(isValidDateOnly('2027-02-29')).toBe(false);
    expect(isValidDateOnly('2026-13-01')).toBe(false);
    expect(isValidDateOnly('2026-1-1')).toBe(false);
    expect(optionalDateOnly(null, 'Due date')).toBeNull();
    expect(() => optionalDateOnly('2026-04-31', 'Due date')).toThrow(ApiError);
  });

  it('validates hex colours', () => {
    expect(requireHexColor('#4f46e5')).toBe('#4F46E5');
    expect(() => requireHexColor('blue')).toThrow(ApiError);
    expect(() => requireHexColor('#FFF')).toThrow(ApiError);
  });
});

describe('pagination, ids and search helpers', () => {
  it('parses pagination with defaults and clamps the page size', () => {
    expect(parsePagination({})).toEqual({ page: 1, limit: 10, offset: 0 });
    expect(parsePagination({ page: '3', limit: '20' }, { defaultLimit: 9, maxLimit: 50 })).toEqual({ page: 3, limit: 20, offset: 40 });
    expect(parsePagination({ limit: '999' }, { maxLimit: 50 }).limit).toBe(50);
    expect(() => parsePagination({ page: '0' })).toThrow(ApiError);
    expect(() => parsePagination({ page: 'abc' })).toThrow(ApiError);
    expect(buildMeta(2, 9, 10)).toEqual({ page: 2, limit: 9, total: 10, totalPages: 2 });
    expect(buildMeta(1, 9, 0).totalPages).toBe(0);
  });

  it('parses positive integer ids and rejects anything else', () => {
    expect(parseIdParam('42')).toBe(42);
    for (const bad of ['0', '-1', '1.5', 'abc', undefined]) {
      expect(() => parseIdParam(bad)).toThrow(ApiError);
    }
  });

  it('escapes LIKE wildcards so search input is matched literally', () => {
    expect(escapeLike('100%_done\\')).toBe('100\\%\\_done\\\\');
    expect(escapeLike('textbook')).toBe('textbook');
  });

  it('creates URL-safe slugs with unicode fallback', () => {
    expect(slugify('Web & Mobile')).toBe('web-mobile');
    expect(slugify('  Crème Brûlée!  ')).toBe('creme-brulee');
    expect(slugify('***')).toBe('item');
    expect(slugify('a'.repeat(80))).toHaveLength(60);
  });
});

describe('tags, progress, images and CSV', () => {
  it('normalises tag lists: trims, de-duplicates case-insensitively and enforces limits', () => {
    expect(normalizeTags([' React ', 'react', 'TypeScript', '', 'UI   UX'])).toEqual(['React', 'TypeScript', 'UI UX']);
    expect(normalizeTags(undefined)).toEqual([]);
    expect(() => normalizeTags('React')).toThrow(ApiError);
    expect(() => normalizeTags(Array.from({ length: 9 }, (_, i) => `tag${i}`))).toThrow('at most 8 tags');
    expect(() => normalizeTags(['x'.repeat(25)])).toThrow(ApiError);
  });

  it('calculates milestone progress as a rounded percentage', () => {
    expect(calculateProgress(1, 4)).toBe(25);
    expect(calculateProgress(2, 3)).toBe(67);
    expect(calculateProgress(5, 4)).toBe(100);
    expect(calculateProgress(0, 0)).toBe(0);
    expect(calculateProgress(-1, 4)).toBe(0);
  });

  it('detects PNG, JPEG and WebP images from magic bytes', () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]);
    const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
    expect(detectImageMime(png)).toBe('image/png');
    expect(detectImageMime(jpeg)).toBe('image/jpeg');
    expect(detectImageMime(webp)).toBe('image/webp');
    expect(detectImageMime(new TextEncoder().encode('<svg></svg>'))).toBeNull();
    expect(detectImageMime(new Uint8Array([0xff, 0xd8]))).toBeNull();
  });

  it('serialises CSV with quoting for commas, quotes and newlines', () => {
    const csv = toCsv(
      [
        { id: 1, title: 'CampusLoop, "Textbook" Edition', note: 'line1\nline2' },
        { id: 2, title: 'Plain', note: null },
      ],
      ['id', 'title', 'note'],
    );
    expect(csv).toBe('id,title,note\r\n1,"CampusLoop, ""Textbook"" Edition","line1\nline2"\r\n2,Plain,');
  });
});
