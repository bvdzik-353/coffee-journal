import { useEffect, useState, type CSSProperties, type FormEvent } from 'react';
import type { User } from '@supabase/supabase-js';
import { LogIn, LogOut } from 'lucide-react';
import { authRedirectUrl } from '../../domain/authRedirect';
import {
  isExistingAccount,
  isRateLimitError,
  mapAuthError,
  parseRetryAfterSeconds,
  validateNewPassword,
} from '../../domain/password';
import { isCloudConfigured, supabase } from '../../storage/supabaseClient';

interface AccountPanelProps {
  user: User | null;
  isPasswordRecovery: boolean;
  recoveryError: string | null;
  onRecoveryComplete: () => void;
  onClearRecoveryError: () => void;
}

type SignedOutMode = 'password' | 'signup' | 'signup-verify' | 'otp' | 'otp-verify' | 'forgot';

const labelStyle: CSSProperties = { display: 'block', fontWeight: 600, marginBottom: '0.65rem' };
const hintStyle: CSSProperties = { margin: '0 0 0.6rem', color: 'var(--text-muted)' };
const actionsStyle: CSSProperties = { display: 'flex', gap: '0.5rem', flexWrap: 'wrap' };

interface PasswordFieldsProps {
  password: string;
  confirmation: string;
  onPasswordChange: (value: string) => void;
  onConfirmationChange: (value: string) => void;
}

function PasswordFields({
  password,
  confirmation,
  onPasswordChange,
  onConfirmationChange,
}: PasswordFieldsProps) {
  return (
    <>
      <label style={labelStyle}>
        Password
        <input
          className="input-field"
          type="password"
          autoComplete="new-password"
          required
          value={password}
          onChange={(event) => onPasswordChange(event.target.value)}
        />
      </label>
      <label style={labelStyle}>
        Confirm password
        <input
          className="input-field"
          type="password"
          autoComplete="new-password"
          required
          value={confirmation}
          onChange={(event) => onConfirmationChange(event.target.value)}
        />
      </label>
    </>
  );
}

export function AccountPanel({
  user,
  isPasswordRecovery,
  recoveryError,
  onRecoveryComplete,
  onClearRecoveryError,
}: AccountPanelProps) {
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
    const retryAfter =
      error instanceof Error ? parseRetryAfterSeconds(error.message) : null;
    setResendCooldown(retryAfter ?? 60);
  };

  const startResetCooldown = (error?: unknown) => {
    const retryAfter =
      error instanceof Error ? parseRetryAfterSeconds(error.message) : null;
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
      const retryAfter =
        error instanceof Error ? parseRetryAfterSeconds(error.message) : null;
      const isRateLimit = error instanceof Error && isRateLimitError(error.message);
      if (retryAfter || isRateLimit) {
        setIsError(false);
        setMessage('');
        setResetCooldown(retryAfter ?? 60);
      } else {
        setIsError(true);
        setMessage(
          error instanceof Error
            ? mapAuthError(error.message)
            : 'Could not send the reset email right now. Try again later.'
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

  const passwordFields = (
    <PasswordFields
      password={password}
      confirmation={confirmation}
      onPasswordChange={setPassword}
      onConfirmationChange={setConfirmation}
    />
  );

  return (
    <section className="card account-panel" aria-labelledby="account-title">
      <div style={{ fontWeight: 700, marginBottom: '0.5rem' }} id="account-title">
        Account and sync
      </div>
      {recoveryError && !user && (
        <p
          role="alert"
          style={{ marginBottom: '0.75rem', color: 'var(--primary)' }}
        >
          {recoveryError}
          <button
            type="button"
            className="btn-secondary"
            style={{ marginLeft: '0.5rem' }}
            onClick={onClearRecoveryError}
          >
            Dismiss
          </button>
        </p>
      )}
      {!isCloudConfigured ? (
        <p style={{ margin: 0, color: 'var(--text-muted)' }}>
          You can use the app locally. Cloud accounts are not configured yet.
        </p>
      ) : user ? (
        <>
          <p style={{ margin: '0 0 0.75rem', color: 'var(--text-muted)' }}>
            Signed in as <strong>{user.email}</strong>
          </p>
          {isPasswordRecovery ? (
            <form onSubmit={(event) => void handleUpdatePassword(event)}>
              <p style={hintStyle}>Choose a new password for your account.</p>
              {passwordFields}
              <div style={actionsStyle}>
                <button type="submit" className="btn-primary" disabled={isBusy}>
                  {isBusy ? 'Saving…' : 'Save new password'}
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={isBusy}
                  onClick={() => {
                    setPassword('');
                    setConfirmation('');
                    setMessage('');
                    setIsError(false);
                    onRecoveryComplete();
                  }}
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : showPasswordForm ? (
            <form onSubmit={(event) => void handleUpdatePassword(event)}>
              <p style={hintStyle}>Set a password, or replace your current one.</p>
              {passwordFields}
              <div style={actionsStyle}>
                <button type="submit" className="btn-primary" disabled={isBusy}>
                  {isBusy ? 'Saving…' : 'Save password'}
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={isBusy}
                  onClick={() => {
                    setShowPasswordForm(false);
                    setPassword('');
                    setConfirmation('');
                    setMessage('');
                    setIsError(false);
                  }}
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <div style={actionsStyle}>
              <button
                type="button"
                className="btn-secondary"
                disabled={isBusy}
                onClick={() => {
                  setShowPasswordForm(true);
                  setMessage('');
                  setIsError(false);
                }}
              >
                Set or change password
              </button>
              <button
                type="button"
                className="btn-secondary"
                disabled={isBusy}
                onClick={() => void handleSignOut()}
              >
                <LogOut size={16} />
                <span>{isBusy ? 'Signing out…' : 'Sign out'}</span>
              </button>
            </div>
          )}
        </>
      ) : mode === 'password' ? (
        <form onSubmit={(event) => void handlePasswordSignIn(event)}>
          <p style={hintStyle}>Sign in with your email and password.</p>
          <label style={labelStyle}>
            Email
            <input
              className="input-field"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          <label style={labelStyle}>
            Password
            <input
              className="input-field"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
          <button type="submit" className="btn-primary" disabled={isBusy}>
            <LogIn size={16} />
            <span>{isBusy ? 'Signing in…' : 'Sign in'}</span>
          </button>
          <div style={{ ...actionsStyle, marginTop: '0.65rem' }}>
            <button
              type="button"
              className="btn-secondary"
              disabled={isBusy}
              onClick={() => changeMode('otp')}
            >
              Use email code instead
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={isBusy}
              onClick={() => changeMode('signup')}
            >
              Create account
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={isBusy}
              onClick={() => changeMode('forgot')}
            >
              Forgot password?
            </button>
          </div>
        </form>
      ) : mode === 'otp' ? (
        <form onSubmit={(event) => void handleSendCode(event)}>
          <p style={hintStyle}>Sign in with a one-time code emailed to you.</p>
          <label style={labelStyle}>
            Email
            <input
              className="input-field"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          <div style={actionsStyle}>
            <button type="submit" className="btn-primary" disabled={isBusy}>
              <LogIn size={16} />
              <span>{isBusy ? 'Sending…' : 'Send sign-in code'}</span>
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={isBusy}
              onClick={() => changeMode('password')}
            >
              Back to password sign-in
            </button>
          </div>
        </form>
      ) : mode === 'otp-verify' ? (
        <form onSubmit={(event) => void handleVerifyCode(event)}>
          <p style={hintStyle}>Enter the one-time code sent to {email}.</p>
          <label style={labelStyle}>
            Verification code
            <input
              className="input-field"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              value={code}
              onChange={(event) => setCode(event.target.value)}
            />
          </label>
          <div style={actionsStyle}>
            <button type="submit" className="btn-primary" disabled={isBusy}>
              <LogIn size={16} />
              <span>{isBusy ? 'Verifying…' : 'Verify code'}</span>
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={isBusy}
              onClick={() => changeMode('otp')}
            >
              Use another email
            </button>
          </div>
        </form>
      ) : mode === 'signup' ? (
        <form onSubmit={(event) => void handleSignUp(event)}>
          <p style={hintStyle}>
            Create an account with your email and a password of at least 8 characters.
          </p>
          <label style={labelStyle}>
            Email
            <input
              className="input-field"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          {passwordFields}
          <div style={actionsStyle}>
            <button type="submit" className="btn-primary" disabled={isBusy}>
              {isBusy ? 'Creating…' : 'Create account'}
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={isBusy}
              onClick={() => changeMode('password')}
            >
              Back to sign in
            </button>
          </div>
        </form>
      ) : mode === 'signup-verify' ? (
        <form onSubmit={(event) => void handleVerifySignUp(event)}>
          <p style={hintStyle}>Enter the confirmation code sent to {email}.</p>
          <label style={labelStyle}>
            Confirmation code
            <input
              className="input-field"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              value={code}
              onChange={(event) => setCode(event.target.value)}
            />
          </label>
          <div style={actionsStyle}>
            <button type="submit" className="btn-primary" disabled={isBusy}>
              {isBusy ? 'Confirming…' : 'Confirm account'}
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={isBusy || resendCooldown > 0}
              onClick={() => void handleResendSignUpCode()}
            >
              {resendCooldown > 0 ? `Resend code (${resendCooldown}s)` : 'Resend code'}
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={isBusy}
              onClick={() => changeMode('signup')}
            >
              Use another email
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={(event) => void handleForgotPassword(event)}>
          <p style={hintStyle}>
            Enter your email and we will send a password reset link if an account exists.
          </p>
          <label style={labelStyle}>
            Email
            <input
              className="input-field"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </label>
          <div style={actionsStyle}>
            <button
              type="submit"
              className="btn-primary"
              disabled={isBusy || resetCooldown > 0}
            >
              {isBusy ? 'Sending…' : 'Send reset link'}
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={isBusy}
              onClick={() => changeMode('password')}
            >
              Back to sign in
            </button>
          </div>
        </form>
      )}
      {(message || (mode === 'forgot' && resetCooldown > 0)) && (
        <p
          role={isError ? 'alert' : 'status'}
          style={{ marginBottom: 0, color: isError ? 'var(--primary)' : 'var(--accent)' }}
        >
          {message}
          {mode === 'forgot' && resetCooldown > 0 && (
            <span style={{ display: 'block', color: 'var(--text-muted)' }}>
              You can request another reset link in {resetCooldown}s.
            </span>
          )}
        </p>
      )}
    </section>
  );
}
