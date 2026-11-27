import { describe, expect, it } from 'vitest';
import { hasLoadFailedForUser } from './loadState';

describe('hasLoadFailedForUser', () => {
  it('does not report a failure before any load attempt', () => {
    expect(hasLoadFailedForUser(undefined, null)).toBe(false);
    expect(hasLoadFailedForUser(undefined, 'user-1')).toBe(false);
  });

  it('reports a guest load failure', () => {
    expect(hasLoadFailedForUser(null, null)).toBe(true);
  });

  it('reports a failure only for the matching account', () => {
    expect(hasLoadFailedForUser('user-1', 'user-1')).toBe(true);
    expect(hasLoadFailedForUser('user-1', 'user-2')).toBe(false);
    expect(hasLoadFailedForUser('user-1', null)).toBe(false);
  });
});
