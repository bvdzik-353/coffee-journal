/**
 * @vitest-environment jsdom
 */
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../storage/supabaseClient', () => ({
  supabase: null,
  isCloudConfigured: false,
  isRecoveryRedirect: false,
  initialRecoveryError: null,
}));

import { AccountPanel } from './AccountPanel';

describe('AccountPanel (local mode)', () => {
  it('shows the local-only message when cloud is not configured', () => {
    render(
      <AccountPanel
        user={null}
        isPasswordRecovery={false}
        recoveryError={null}
        onRecoveryComplete={() => {}}
        onClearRecoveryError={() => {}}
      />
    );
    expect(screen.getByText(/Cloud accounts are not configured yet/i)).toBeInTheDocument();
  });
});
