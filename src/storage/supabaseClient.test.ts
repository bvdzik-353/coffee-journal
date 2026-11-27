import { describe, expect, it } from 'vitest';
import { getRecoveryError, isRecoveryUrl } from './supabaseClient';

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

describe('getRecoveryError', () => {
  it('returns null for a URL without an error', () => {
    expect(getRecoveryError('#access_token=abc&type=recovery', '')).toBeNull();
    expect(getRecoveryError('', '')).toBeNull();
  });

  it('returns a friendly message for an expired link', () => {
    expect(
      getRecoveryError(
        '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired&type=recovery',
        ''
      )
    ).toBe('That reset link has expired or was already used. Request a new one.');
  });

  it('returns the decoded description for other errors', () => {
    expect(getRecoveryError('#error=access_denied&error_description=Something+went+wrong', '')).toBe(
      'Something went wrong'
    );
  });

  it('reads from the query string too', () => {
    expect(getRecoveryError('', '?error_code=otp_expired')).toBe(
      'That reset link has expired or was already used. Request a new one.'
    );
  });
});
