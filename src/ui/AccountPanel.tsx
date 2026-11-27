import { useState, type FormEvent } from 'react';
import type { User } from '@supabase/supabase-js';
import { LogIn, LogOut } from 'lucide-react';
import { isCloudConfigured, supabase } from '../storage/supabaseClient';

interface AccountPanelProps {
  user: User | null;
}

export function AccountPanel({ user }: AccountPanelProps) {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [codeSent, setCodeSent] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [isError, setIsError] = useState(false);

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
      setCodeSent(true);
      setMessage('Check your email for the sign-in code.');
    } catch (error) {
      setIsError(true);
      setMessage(error instanceof Error ? error.message : 'Could not send the sign-in code.');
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
      setCodeSent(false);
    } catch (error) {
      setIsError(true);
      setMessage(error instanceof Error ? error.message : 'That sign-in code could not be verified.');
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
      setCodeSent(false);
    } catch (error) {
      setIsError(true);
      setMessage(error instanceof Error ? error.message : 'Could not sign out.');
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <section className="card account-panel" aria-labelledby="account-title">
      <div style={{ fontWeight: 700, marginBottom: '0.5rem' }} id="account-title">Account and sync</div>
      {!isCloudConfigured ? (
        <p style={{ margin: 0, color: 'var(--text-muted)' }}>
          You can use the app locally. Cloud accounts are not configured yet.
        </p>
      ) : user ? (
        <>
          <p style={{ margin: '0 0 0.75rem', color: 'var(--text-muted)' }}>
            Signed in as <strong>{user.email}</strong>
          </p>
          <button type="button" className="btn-secondary" disabled={isBusy} onClick={() => void handleSignOut()}>
            <LogOut size={16} />
            <span>{isBusy ? 'Signing out…' : 'Sign out'}</span>
          </button>
        </>
      ) : codeSent ? (
        <form onSubmit={(event) => void handleVerifyCode(event)}>
          <p style={{ margin: '0 0 0.6rem', color: 'var(--text-muted)' }}>
            Enter the one-time code sent to {email}.
          </p>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.65rem' }}>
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
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button type="submit" className="btn-primary" disabled={isBusy}>
              <LogIn size={16} />
              <span>{isBusy ? 'Verifying…' : 'Verify code'}</span>
            </button>
            <button type="button" className="btn-secondary" disabled={isBusy} onClick={() => setCodeSent(false)}>
              Use another email
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={(event) => void handleSendCode(event)}>
          <p style={{ margin: '0 0 0.6rem', color: 'var(--text-muted)' }}>
            Sign in with an emailed code to connect this device's data to your account.
          </p>
          <label style={{ display: 'block', fontWeight: 600, marginBottom: '0.65rem' }}>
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
          <button type="submit" className="btn-primary" disabled={isBusy}>
            <LogIn size={16} />
            <span>{isBusy ? 'Sending…' : 'Send sign-in code'}</span>
          </button>
        </form>
      )}
      {message && (
        <p role={isError ? 'alert' : 'status'} style={{ marginBottom: 0, color: isError ? 'var(--primary)' : 'var(--accent)' }}>
          {message}
        </p>
      )}
    </section>
  );
}
