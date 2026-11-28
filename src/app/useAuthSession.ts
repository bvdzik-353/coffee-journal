import { useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase, isCloudConfigured, isRecoveryRedirect, initialRecoveryError } from '../storage/supabaseClient';

export interface UseAuthSessionResult {
  authUser: User | null;
  isAuthReady: boolean;
  isPasswordRecovery: boolean;
  recoveryError: string | null;
  isAdmin: boolean;
  adminUserId: string | null;
  onRecoveryComplete: () => void;
  clearRecoveryError: () => void;
}

export function useAuthSession(): UseAuthSessionResult {
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(!isCloudConfigured);
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(isRecoveryRedirect);
  const [recoveryError, setRecoveryError] = useState<string | null>(initialRecoveryError);
  const [adminUserId, setAdminUserId] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) return;

    let cancelled = false;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        setIsPasswordRecovery(true);
        setRecoveryError(null);
      } else if (event === 'SIGNED_OUT') {
        setIsPasswordRecovery(false);
        setRecoveryError(null);
      }
      setAuthUser(session?.user ?? null);
      setIsAuthReady(true);
    });

    void supabase.auth.getSession()
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          // Surface through a console warning; App no longer owns a global error here.
          console.warn('Could not restore the account session.', error.message);
        }
        setAuthUser(data.session?.user ?? null);
        setIsAuthReady(true);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        console.warn(
          'Could not restore the account session.',
          error instanceof Error ? error.message : error
        );
        setIsAuthReady(true);
      });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, []);

  const currentUserId = authUser?.id ?? null;

  useEffect(() => {
    const client = supabase;
    if (!client || !currentUserId) return;

    let cancelled = false;
    void client.rpc('is_app_admin').then(({ data, error }) => {
      if (cancelled) return;
      setAdminUserId(!error && data === true ? currentUserId : null);
    });
    return () => {
      cancelled = true;
    };
  }, [currentUserId]);

  const isAdmin = adminUserId !== null && adminUserId === currentUserId;

  return {
    authUser,
    isAuthReady,
    isPasswordRecovery,
    recoveryError,
    isAdmin,
    adminUserId,
    onRecoveryComplete: () => {
      setIsPasswordRecovery(false);
      setRecoveryError(null);
    },
    clearRecoveryError: () => setRecoveryError(null),
  };
}
