/**
 * @vitest-environment jsdom
 */
import { render } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { describe, expect, it } from 'vitest';
import { PasswordFields } from './PasswordFields';

describe('PasswordFields', () => {
  it('renders two password inputs', () => {
    const { container } = render(
      <PasswordFields
        password=""
        confirmation=""
        onPasswordChange={() => {}}
        onConfirmationChange={() => {}}
      />
    );
    const inputs = container.querySelectorAll('input.input-field');
    expect(inputs).toHaveLength(2);
    expect(inputs[0]).toHaveAttribute('type', 'password');
    expect(inputs[1]).toHaveAttribute('type', 'password');
  });
});
