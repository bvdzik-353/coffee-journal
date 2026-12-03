/**
 * @vitest-environment jsdom
 */
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it } from 'vitest';
import { CollapsibleSection } from './CollapsibleSection';

afterEach(cleanup);

describe('CollapsibleSection', () => {
  it('starts closed and opens from its heading with a visible directional arrow', async () => {
    const user = userEvent.setup();
    render(
      <CollapsibleSection title="Saved recipes">
        <p>Recipe content</p>
      </CollapsibleSection>
    );

    const heading = screen.getByRole('heading', { name: 'Saved recipes' });
    const section = heading.closest('details');
    expect(section).not.toHaveAttribute('open');
    expect(section?.querySelector('.collapsible-section-arrow')).toBeInTheDocument();
    expect(screen.getByText('Recipe content')).not.toBeVisible();

    await user.click(heading);

    expect(section).toHaveAttribute('open');
    expect(screen.getByText('Recipe content')).toBeVisible();
  });
});
