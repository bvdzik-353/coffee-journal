export const MIN_PASSWORD_LENGTH = 8;

export function validateNewPassword(password: string, confirmation: string): string | null {
  if (!password) return 'Enter a password.';
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
  }
  if (password !== confirmation) return 'Passwords do not match.';
  return null;
}

const AUTH_ERROR_MAPPINGS: { match: string; message: string }[] = [
  { match: 'invalid login credentials', message: 'Email or password is incorrect.' },
  { match: 'email not confirmed', message: 'Confirm your email address before signing in.' },
  {
    match: 'user already registered',
    message: 'An account with this email already exists. Sign in instead.',
  },
  {
    match: 'password should be at least',
    message: `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`,
  },
  {
    match: 'password is too short',
    message: `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`,
  },
  {
    match: 'new password should be different',
    message: 'Choose a password different from your current one.',
  },
];

export function mapAuthError(message: string): string {
  const normalized = message.toLowerCase();
  const known = AUTH_ERROR_MAPPINGS.find(({ match }) => normalized.includes(match));
  return known ? known.message : message;
}

// Supabase returns an obfuscated user with an empty identities array when signing up
// with an email that already exists (instead of an error, to avoid enumeration).
export function isExistingAccount(
  user: { identities?: unknown[] | null } | null | undefined
): boolean {
  return Array.isArray(user?.identities) && user.identities.length === 0;
}

// Supabase rate-limit errors include the remaining wait, e.g.
// "For security purposes, you can only request this after 34 seconds."
export function parseRetryAfterSeconds(message: string): number | null {
  const match = /(\d+)\s*seconds?/i.exec(message);
  if (!match) return null;
  const seconds = Number.parseInt(match[1], 10);
  return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
}

export function isRateLimitError(message: string): boolean {
  return /rate limit|security purposes/i.test(message);
}
