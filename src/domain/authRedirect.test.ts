import { describe, expect, it } from 'vitest';
import { authRedirectUrl } from './authRedirect';

describe('authRedirectUrl', () => {
  it('joins the origin and base path', () => {
    expect(authRedirectUrl('https://example.com', '/coffee-journal/')).toBe(
      'https://example.com/coffee-journal/'
    );
  });

  it('works for localhost development', () => {
    expect(authRedirectUrl('http://localhost:5173', '/coffee-journal/')).toBe(
      'http://localhost:5173/coffee-journal/'
    );
  });
});
