import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

export function isRecoveryUrl(hash: string, search: string): boolean {
  return hash.includes('type=recovery') || new URLSearchParams(search).get('type') === 'recovery';
}

// Reads an error that Supabase appended to a recovery redirect
// (e.g. an expired or already-used link). Returns a human-readable message
// or null when the URL carries no error.
export function getRecoveryError(hash: string, search: string): string | null {
  const hashParams = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
  const searchParams = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);

  const read = (key: string): string | null => {
    const value = hashParams.get(key) ?? searchParams.get(key);
    if (!value) return null;
    try {
      return decodeURIComponent(value.replace(/\+/g, ' '));
    } catch {
      return value;
    }
  };

  const code = read('error_code');
  const description = read('error_description');
  const error = read('error');

  if (!code && !description && !error) return null;
  if (code === 'otp_expired') {
    return 'That reset link has expired or was already used. Request a new one.';
  }
  if (description) return description;
  if (error) return error;
  return 'That reset link is no longer valid. Request a new one.';
}

function detectRecoveryRedirect(): boolean {
  if (typeof window === 'undefined') return false;
  return isRecoveryUrl(window.location.hash, window.location.search);
}

// Captured before createClient runs, because detectSessionInUrl may clear the URL hash.
export const isRecoveryRedirect = detectRecoveryRedirect();

export const initialRecoveryError = typeof window === 'undefined'
  ? null
  : getRecoveryError(window.location.hash, window.location.search);

export const supabase = supabaseUrl && supabaseAnonKey
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export const isCloudConfigured = supabase !== null;
