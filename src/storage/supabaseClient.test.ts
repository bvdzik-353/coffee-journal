import { describe, expect, it } from 'vitest';
import { isRecoveryUrl } from './supabaseClient';

describe('isRecoveryUrl', () => {
  it('detects a recovery token in the URL hash', () => {
    expect(isRecoveryUrl('#access_token=abc&type=recovery', '')).toBe(true);
  });

  it('detects a recovery token in the query string', () => {
    expect(isRecoveryUrl('', '?type=recovery')).toBe(true);
  });

  it('ignores other auth redirects', () => {
    expect(isRecoveryUrl('#access_token=abc&type=signup', '?type=signup')).toBe(false);
  });

  it('returns false for a plain URL', () => {
    expect(isRecoveryUrl('', '')).toBe(false);
  });
});
