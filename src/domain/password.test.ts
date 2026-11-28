import { describe, expect, it } from 'vitest';
import {
  isExistingAccount,
  isRateLimitError,
  mapAuthError,
  MIN_PASSWORD_LENGTH,
  parseRetryAfterSeconds,
  validateNewPassword,
} from './password';

describe('validateNewPassword', () => {
  it('rejects passwords shorter than the minimum', () => {
    expect(validateNewPassword('1234567', '1234567')).toBe(
      `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`
    );
  });

  it('accepts a password at the minimum length', () => {
    expect(validateNewPassword('12345678', '12345678')).toBeNull();
  });

  it('rejects an empty password', () => {
    expect(validateNewPassword('', '')).toBe('Enter a password.');
  });

  it('rejects a mismatched confirmation', () => {
    expect(validateNewPassword('correct-horse', 'correct-house')).toBe('Passwords do not match.');
  });
});

describe('mapAuthError', () => {
  it('maps invalid credentials', () => {
    expect(mapAuthError('Invalid login credentials')).toBe('Email or password is incorrect.');
  });

  it('maps an unconfirmed email', () => {
    expect(mapAuthError('Email not confirmed')).toBe('Confirm your email address before signing in.');
  });

  it('maps an existing account', () => {
    expect(mapAuthError('User already registered')).toBe(
      'An account with this email already exists. Sign in instead.'
    );
  });

  it('maps server-side password length errors', () => {
    expect(mapAuthError('Password should be at least 8 characters.')).toBe(
      `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`
    );
  });

  it('keeps unknown messages unchanged', () => {
    expect(mapAuthError('Something unexpected happened')).toBe('Something unexpected happened');
  });
});

describe('isExistingAccount', () => {
  it('detects the obfuscated user returned for an existing email', () => {
    expect(isExistingAccount({ identities: [] })).toBe(true);
  });

  it('does not flag a real new user', () => {
    expect(isExistingAccount({ identities: [{ id: 'identity-1' }] })).toBe(false);
  });

  it('handles missing users and identities', () => {
    expect(isExistingAccount(null)).toBe(false);
    expect(isExistingAccount(undefined)).toBe(false);
    expect(isExistingAccount({ identities: null })).toBe(false);
  });
});

describe('parseRetryAfterSeconds', () => {
  it('reads the remaining wait from a Supabase rate-limit error', () => {
    expect(
      parseRetryAfterSeconds(
        'For security purposes, you can only request this after 34 seconds.'
      )
    ).toBe(34);
  });

  it('supports the singular form', () => {
    expect(parseRetryAfterSeconds('You can only request this after 1 second.')).toBe(1);
  });

  it('returns null when there is no wait to read', () => {
    expect(parseRetryAfterSeconds('Email rate limit exceeded')).toBeNull();
    expect(parseRetryAfterSeconds('')).toBeNull();
  });
});

describe('isRateLimitError', () => {
  it('detects the Supabase rate-limit messages', () => {
    expect(isRateLimitError('Email rate limit exceeded')).toBe(true);
    expect(
      isRateLimitError('For security purposes, you can only request this after 23 seconds.')
    ).toBe(true);
  });

  it('ignores other errors', () => {
    expect(isRateLimitError('Invalid login credentials')).toBe(false);
    expect(isRateLimitError('')).toBe(false);
  });
});
