import { useEffect, useState, type CSSProperties, type FormEvent } from 'react';
import type { User } from '@supabase/supabase-js';
import { authRedirectUrl } from '../../domain/authRedirect';
import {
  isExistingAccount,
  isRateLimitError,
  mapAuthError,
  parseRetryAfterSeconds,
  validateNewPassword,
} from '../../domain/password';
import { supabase } from '../../storage/supabaseClient';

export type SignedOutMode = 'password' | 'signup' | 'signup-verify' | 'otp' | 'otp-verify' | 'forgot';

export const labelStyle: CSSProperties = { display: 'block', fontWeight: 600, marginBottom: '0.65rem' };
export const hintStyle: CSSProperties = { margin: '0 0 0.6rem', color: 'var(--text-muted)' };
export const actionsStyle: CSSProperties = { display: 'flex', gap: '0.5rem', flexWrap: 'wrap' };

export interface AccountAuth {
  user: User | null;
  isPasswordRecovery: boolean;
  onRecoveryComplete: () => void;
  onClearRecoveryError: () => void;
  // state
  mode: SignedOutMode;
  email: string;
  password: string;
  confirmation: string;
  code: string;
  isBusy: boolean;
  message: string;
  isError: boolean;
  showPasswordForm: boolean;
  resendCooldown: number;
  resetCooldown: number;
  // setters
  setMode: (mode: SignedOutMode) => void;
  setEmail: (value: string) => void;
  setPassword: (value: string) => void;
  setConfirmation: (value: string) => void;
  setCode: (value: string) => void;
  setShowPasswordForm: (value: boolean) => void;
  // actions
  changeMode: (next: SignedOutMode) => void;
  handlePasswordSignIn: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  handleSendCode: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  handleVerifyCode: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  handleSignUp: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  handleVerifySignUp: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  handleResendSignUpCode: () => Promise<void>;
  handleForgotPassword: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  handleUpdatePassword: (event: FormEvent<HTMLFormElement>) => Promise<void>;
  handleSignOut: () => Promise<void>;
}

export function useAccountAuth(
  user: User | null,
  isPasswordRecovery: boolean,
  onRecoveryComplete: () => void,
  onClearRecoveryError: () => void
): AccountAuth {
  const [mode, setMode] = useState<SignedOutMode>('password');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [code, setCode] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [isError, setIsError] = useState(false);
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [resetCooldown, setResetCooldown] = useState(0);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldown((seconds) => (seconds <= 1 ? 0 : seconds - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  useEffect(() => {
    if (resetCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResetCooldown((seconds) => (seconds <= 1 ? 0 : seconds - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resetCooldown]);

  const startResendCooldown = (error?: unknown) => {
    const retryAfter = error instanceof Error ? parseRetryAfterSeconds(error.message) : null;
    setResendCooldown(retryAfter ?? 60);
  };

  const startResetCooldown = (error?: unknown) => {
    const retryAfter = error instanceof Error ? parseRetryAfterSeconds(error.message) : null;
    setResetCooldown(retryAfter ?? 60);
  };

  const showFailure = (error: unknown, fallback: string) => {
    setIsError(true);
    setMessage(error instanceof Error ? mapAuthError(error.message) : fallback);
  };

  const changeMode = (next: SignedOutMode) => {
    setMode(next);
    setPassword('');
    setConfirmation('');
    setCode('');
    setMessage('');
    setIsError(false);
    setResendCooldown(0);
    setResetCooldown(0);
    onClearRecoveryError();
  };

  const handlePasswordSignIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase) return;
    setIsBusy(true);
    setMessage('');
    setIsError(false);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) throw error;
      setPassword('');
      if (isPasswordRecovery) {
        onRecoveryComplete();
        onClearRecoveryError();
      }
    } catch (error) {
      showFailure(error, 'Could not sign in.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleSendCode = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase) return;
    setIsBusy(true);
    setMessage('');
    setIsError(false);
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: { shouldCreateUser: true },
      });
      if (error) throw error;
      changeMode('otp-verify');
      setMessage('Check your email for the sign-in code.');
    } catch (error) {
      showFailure(error, 'Could not send the sign-in code.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleVerifyCode = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase) return;
    setIsBusy(true);
    setMessage('');
    setIsError(false);
    try {
      const { error } = await supabase.auth.verifyOtp({
        email: email.trim(),
        token: code.trim(),
        type: 'email',
      });
      if (error) throw error;
      setCode('');
      if (isPasswordRecovery) {
        onRecoveryComplete();
        onClearRecoveryError();
      }
    } catch (error) {
      showFailure(error, 'That sign-in code could not be verified.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleSignUp = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase) return;
    const validation = validateNewPassword(password, confirmation);
    if (validation) {
      setIsError(true);
      setMessage(validation);
      return;
    }
    setIsBusy(true);
    setMessage('');
    setIsError(false);
    try {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { emailRedirectTo: authRedirectUrl(window.location.origin, import.meta.env.BASE_URL) },
      });
      if (error) throw error;
      if (isExistingAccount(data.user)) {
        setIsError(true);
        setMessage('An account with this email already exists. Sign in instead.');
        return;
      }
      setPassword('');
      setConfirmation('');
      if (data.session) {
        setMessage('Account created. You are signed in.');
        if (isPasswordRecovery) {
          onRecoveryComplete();
          onClearRecoveryError();
        }
      } else {
        changeMode('signup-verify');
        setMessage('Check your email for the confirmation code.');
        startResendCooldown();
      }
    } catch (error) {
      showFailure(error, 'Could not create the account.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleVerifySignUp = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase) return;
    setIsBusy(true);
    setMessage('');
    setIsError(false);
    try {
      const { error } = await supabase.auth.verifyOtp({
        email: email.trim(),
        token: code.trim(),
        type: 'signup',
      });
      if (error) throw error;
      setCode('');
    } catch (error) {
      showFailure(error, 'That confirmation code could not be verified.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleResendSignUpCode = async () => {
    if (!supabase) return;
    setIsBusy(true);
    setMessage('');
    setIsError(false);
    try {
      const { error } = await supabase.auth.resend({ type: 'signup', email: email.trim() });
      if (error) throw error;
      setMessage('A new confirmation code was sent.');
      startResendCooldown();
    } catch (error) {
      showFailure(error, 'Could not resend the confirmation code.');
      startResendCooldown(error);
    } finally {
      setIsBusy(false);
    }
  };

  const handleForgotPassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase) return;
    setIsBusy(true);
    setMessage('');
    setIsError(false);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: authRedirectUrl(window.location.origin, import.meta.env.BASE_URL),
      });
      if (error) throw error;
      setMessage('If an account exists for that email, a password reset link is on its way.');
      startResetCooldown();
    } catch (error) {
      const retryAfter = error instanceof Error ? parseRetryAfterSeconds(error.message) : null;
      const isRateLimit = error instanceof Error && isRateLimitError(error.message);
      if (retryAfter || isRateLimit) {
        setIsError(false);
        setMessage('');
        setResetCooldown(retryAfter ?? 60);
      } else {
        setIsError(true);
        setMessage(
          error instanceof Error ? mapAuthError(error.message) : 'Could not send the reset email right now. Try again later.'
        );
      }
    } finally {
      setIsBusy(false);
    }
  };

  const handleUpdatePassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!supabase) return;
    const validation = validateNewPassword(password, confirmation);
    if (validation) {
      setIsError(true);
      setMessage(validation);
      return;
    }
    setIsBusy(true);
    setMessage('');
    setIsError(false);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      setPassword('');
      setConfirmation('');
      setShowPasswordForm(false);
      setMessage('Password updated. Use it the next time you sign in.');
      if (isPasswordRecovery) {
        onRecoveryComplete();
        onClearRecoveryError();
      }
    } catch (error) {
      showFailure(error, 'Could not update the password.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleSignOut = async () => {
    if (!supabase) return;
    setIsBusy(true);
    setMessage('');
    setIsError(false);
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
      setShowPasswordForm(false);
      changeMode('password');
    } catch (error) {
      showFailure(error, 'Could not sign out.');
    } finally {
      setIsBusy(false);
    }
  };

  return {
    user,
    isPasswordRecovery,
    onRecoveryComplete,
    onClearRecoveryError,
    mode,
    email,
    password,
    confirmation,
    code,
    isBusy,
    message,
    isError,
    showPasswordForm,
    resendCooldown,
    resetCooldown,
    setMode,
    setEmail,
    setPassword,
    setConfirmation,
    setCode,
    setShowPasswordForm,
    changeMode,
    handlePasswordSignIn,
    handleSendCode,
    handleVerifyCode,
    handleSignUp,
    handleVerifySignUp,
    handleResendSignUpCode,
    handleForgotPassword,
    handleUpdatePassword,
    handleSignOut,
  };
}
