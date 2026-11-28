import type { CSSProperties } from 'react';

const labelStyle: CSSProperties = { display: 'block', fontWeight: 600, marginBottom: '0.65rem' };

interface PasswordFieldsProps {
  password: string;
  confirmation: string;
  onPasswordChange: (value: string) => void;
  onConfirmationChange: (value: string) => void;
}

export function PasswordFields({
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
