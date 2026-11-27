import { createClient } from '@supabase/supabase-js';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

export function isRecoveryUrl(hash: string, search: string): boolean {
  return hash.includes('type=recovery') || new URLSearchParams(search).get('type') === 'recovery';
}

function detectRecoveryRedirect(): boolean {
  if (typeof window === 'undefined') return false;
  return isRecoveryUrl(window.location.hash, window.location.search);
}

// Captured before createClient runs, because detectSessionInUrl may clear the URL hash.
export const isRecoveryRedirect = detectRecoveryRedirect();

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
