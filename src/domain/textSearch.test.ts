import { describe, expect, it } from 'vitest';
import { matchesQuery, normalizeForSearch } from './textSearch';

describe('normalizeForSearch', () => {
  it('lowercases and strips diacritics', () => {
    expect(normalizeForSearch('Żółć ĄĘ')).toBe('zolc ae');
    expect(normalizeForSearch('Ethiopia Guji')).toBe('ethiopia guji');
  });
});

describe('matchesQuery', () => {
  it('matches everything on empty query', () => {
    expect(matchesQuery('', 'anything')).toBe(true);
    expect(matchesQuery('   ', 'anything')).toBe(true);
  });

  it('is case- and diacritic-insensitive', () => {
    expect(matchesQuery('zolc', 'Żółć')).toBe(true);
    expect(matchesQuery('ETHIOPIA', 'ethiopia')).toBe(true);
  });

  it('matches across multiple fields', () => {
    expect(matchesQuery('sey ethiopia', 'Ethiopia Guji', 'Sey Coffee')).toBe(true);
  });

  it('requires every token to appear', () => {
    expect(matchesQuery('sey kenya', 'Ethiopia Guji', 'Sey Coffee')).toBe(false);
  });

  it('ignores missing fields', () => {
    expect(matchesQuery('guji', 'Ethiopia Guji', undefined, null)).toBe(true);
    expect(matchesQuery('x', undefined, null)).toBe(false);
  });

  it('matches numbers', () => {
    expect(matchesQuery('250', 250, '15')).toBe(true);
  });
});
