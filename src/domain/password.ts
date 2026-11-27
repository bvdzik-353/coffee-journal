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
