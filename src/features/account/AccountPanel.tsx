import { LogIn, LogOut } from 'lucide-react';
import { PasswordFields } from './PasswordFields';
import { useAccountAuth, labelStyle, hintStyle, actionsStyle } from './useAccountAuth';
import { isCloudConfigured } from '../../storage/supabaseClient';

interface AccountPanelProps {
  user: import('@supabase/supabase-js').User | null;
  isPasswordRecovery: boolean;
  recoveryError: string | null;
  onRecoveryComplete: () => void;
  onClearRecoveryError: () => void;
}

export function AccountPanel({
  user,
  isPasswordRecovery,
  recoveryError,
  onRecoveryComplete,
  onClearRecoveryError,
}: AccountPanelProps) {
  const auth = useAccountAuth(user, isPasswordRecovery, onRecoveryComplete, onClearRecoveryError);

  return (
    <section className="card account-panel" aria-labelledby="account-title">
      <div style={{ fontWeight: 700, marginBottom: '0.5rem' }} id="account-title">
        Account and sync
      </div>
      {recoveryError && !user && (
        <p role="alert" style={{ marginBottom: '0.75rem', color: 'var(--primary)' }}>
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
            <form onSubmit={(event) => void auth.handleUpdatePassword(event)}>
              <p style={hintStyle}>Choose a new password for your account.</p>
              <PasswordFields
                password={auth.password}
                confirmation={auth.confirmation}
                onPasswordChange={auth.setPassword}
                onConfirmationChange={auth.setConfirmation}
              />
              <div style={actionsStyle}>
                <button type="submit" className="btn-primary" disabled={auth.isBusy}>
                  {auth.isBusy ? 'Saving…' : 'Save new password'}
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={auth.isBusy}
                  onClick={() => {
                    auth.changeMode('password');
                    onRecoveryComplete();
                  }}
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : auth.showPasswordForm ? (
            <form onSubmit={(event) => void auth.handleUpdatePassword(event)}>
              <p style={hintStyle}>Set a password, or replace your current one.</p>
              <PasswordFields
                password={auth.password}
                confirmation={auth.confirmation}
                onPasswordChange={auth.setPassword}
                onConfirmationChange={auth.setConfirmation}
              />
              <div style={actionsStyle}>
                <button type="submit" className="btn-primary" disabled={auth.isBusy}>
                  {auth.isBusy ? 'Saving…' : 'Save password'}
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={auth.isBusy}
                  onClick={() => {
                    auth.setShowPasswordForm(false);
                    auth.setPassword('');
                    auth.setConfirmation('');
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
                disabled={auth.isBusy}
                onClick={() => {
                  auth.setShowPasswordForm(true);
                }}
              >
                Set or change password
              </button>
              <button
                type="button"
                className="btn-secondary"
                disabled={auth.isBusy}
                onClick={() => void auth.handleSignOut()}
              >
                <LogOut size={16} />
                <span>{auth.isBusy ? 'Signing out…' : 'Sign out'}</span>
              </button>
            </div>
          )}
        </>
      ) : auth.mode === 'password' ? (
        <form onSubmit={(event) => void auth.handlePasswordSignIn(event)}>
          <p style={hintStyle}>Sign in with your email and password.</p>
          <label style={labelStyle}>
            Email
            <input
              className="input-field"
              type="email"
              autoComplete="email"
              required
              value={auth.email}
              onChange={(event) => auth.setEmail(event.target.value)}
            />
          </label>
          <label style={labelStyle}>
            Password
            <input
              className="input-field"
              type="password"
              autoComplete="current-password"
              required
              value={auth.password}
              onChange={(event) => auth.setPassword(event.target.value)}
            />
          </label>
          <button type="submit" className="btn-primary" disabled={auth.isBusy}>
            <LogIn size={16} />
            <span>{auth.isBusy ? 'Signing in…' : 'Sign in'}</span>
          </button>
          <div style={{ ...actionsStyle, marginTop: '0.65rem' }}>
            <button
              type="button"
              className="btn-secondary"
              disabled={auth.isBusy}
              onClick={() => auth.changeMode('otp')}
            >
              Use email code instead
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={auth.isBusy}
              onClick={() => auth.changeMode('signup')}
            >
              Create account
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={auth.isBusy}
              onClick={() => auth.changeMode('forgot')}
            >
              Forgot password?
            </button>
          </div>
        </form>
      ) : auth.mode === 'otp' ? (
        <form onSubmit={(event) => void auth.handleSendCode(event)}>
          <p style={hintStyle}>Sign in with a one-time code emailed to you.</p>
          <label style={labelStyle}>
            Email
            <input
              className="input-field"
              type="email"
              autoComplete="email"
              required
              value={auth.email}
              onChange={(event) => auth.setEmail(event.target.value)}
            />
          </label>
          <div style={actionsStyle}>
            <button type="submit" className="btn-primary" disabled={auth.isBusy}>
              <LogIn size={16} />
              <span>{auth.isBusy ? 'Sending…' : 'Send sign-in code'}</span>
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={auth.isBusy}
              onClick={() => auth.changeMode('password')}
            >
              Back to password sign-in
            </button>
          </div>
        </form>
      ) : auth.mode === 'otp-verify' ? (
        <form onSubmit={(event) => void auth.handleVerifyCode(event)}>
          <p style={hintStyle}>Enter the one-time code sent to {auth.email}.</p>
          <label style={labelStyle}>
            Verification code
            <input
              className="input-field"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              value={auth.code}
              onChange={(event) => auth.setCode(event.target.value)}
            />
          </label>
          <div style={actionsStyle}>
            <button type="submit" className="btn-primary" disabled={auth.isBusy}>
              <LogIn size={16} />
              <span>{auth.isBusy ? 'Verifying…' : 'Verify code'}</span>
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={auth.isBusy}
              onClick={() => auth.changeMode('otp')}
            >
              Use another email
            </button>
          </div>
        </form>
      ) : auth.mode === 'signup' ? (
        <form onSubmit={(event) => void auth.handleSignUp(event)}>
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
              value={auth.email}
              onChange={(event) => auth.setEmail(event.target.value)}
            />
          </label>
          <PasswordFields
            password={auth.password}
            confirmation={auth.confirmation}
            onPasswordChange={auth.setPassword}
            onConfirmationChange={auth.setConfirmation}
          />
          <div style={actionsStyle}>
            <button type="submit" className="btn-primary" disabled={auth.isBusy}>
              {auth.isBusy ? 'Creating…' : 'Create account'}
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={auth.isBusy}
              onClick={() => auth.changeMode('password')}
            >
              Back to sign in
            </button>
          </div>
        </form>
      ) : auth.mode === 'signup-verify' ? (
        <form onSubmit={(event) => void auth.handleVerifySignUp(event)}>
          <p style={hintStyle}>Enter the confirmation code sent to {auth.email}.</p>
          <label style={labelStyle}>
            Confirmation code
            <input
              className="input-field"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              required
              value={auth.code}
              onChange={(event) => auth.setCode(event.target.value)}
            />
          </label>
          <div style={actionsStyle}>
            <button type="submit" className="btn-primary" disabled={auth.isBusy}>
              {auth.isBusy ? 'Confirming…' : 'Confirm account'}
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={auth.isBusy || auth.resendCooldown > 0}
              onClick={() => void auth.handleResendSignUpCode()}
            >
              {auth.resendCooldown > 0 ? `Resend code (${auth.resendCooldown}s)` : 'Resend code'}
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={auth.isBusy}
              onClick={() => auth.changeMode('signup')}
            >
              Use another email
            </button>
          </div>
        </form>
      ) : (
        <form onSubmit={(event) => void auth.handleForgotPassword(event)}>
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
              value={auth.email}
              onChange={(event) => auth.setEmail(event.target.value)}
            />
          </label>
          <div style={actionsStyle}>
            <button
              type="submit"
              className="btn-primary"
              disabled={auth.isBusy || auth.resetCooldown > 0}
            >
              {auth.isBusy ? 'Sending…' : 'Send reset link'}
            </button>
            <button
              type="button"
              className="btn-secondary"
              disabled={auth.isBusy}
              onClick={() => auth.changeMode('password')}
            >
              Back to sign in
            </button>
          </div>
        </form>
      )}
      {(auth.message || (auth.mode === 'forgot' && auth.resetCooldown > 0)) && (
        <p
          role={auth.isError ? 'alert' : 'status'}
          style={{ marginBottom: 0, color: auth.isError ? 'var(--primary)' : 'var(--accent)' }}
        >
          {auth.message}
          {auth.mode === 'forgot' && auth.resetCooldown > 0 && (
            <span style={{ display: 'block', color: 'var(--text-muted)' }}>
              You can request another reset link in {auth.resetCooldown}s.
            </span>
          )}
        </p>
      )}
    </section>
  );
}
