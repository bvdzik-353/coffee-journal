/**
 * @vitest-environment jsdom
 */
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { User } from '@supabase/supabase-js';
import { DEFAULT_RECIPES } from '../../domain/defaultRecipes';
import { CommunityCatalogView } from './CommunityCatalogView';

vi.mock('../../storage/supabaseClient', () => ({ supabase: {} }));
vi.mock('../../storage/communityCatalogRepository', () => ({
  getCommunityCatalog: vi.fn().mockResolvedValue([]),
  getCommunityCoffeeRatings: vi.fn().mockResolvedValue([]),
  getMyCatalogSubmissions: vi.fn().mockResolvedValue([]),
  submitCommunityCatalogItem: vi.fn().mockResolvedValue(undefined),
  submitCommunityCoffeeRating: vi.fn().mockResolvedValue(undefined),
}));

afterEach(cleanup);

describe('CommunityCatalogView sections', () => {
  it('starts groups collapsed and disables submission for a built-in duplicate', async () => {
    const user = userEvent.setup();
    const builtIn = DEFAULT_RECIPES[0];
    if (!builtIn) throw new Error('Expected at least one built-in recipe.');
    const customRecipe = { ...builtIn, id: 'my-copy', name: 'My recipe', isBuiltIn: false };

    render(
      <CommunityCatalogView
        user={{ id: 'user-1' } as User}
        recipes={[customRecipe]}
        coffees={[]}
        canSubmitRecipes
        onSubmitRecipeToCommunity={vi.fn().mockResolvedValue(undefined)}
        onSaveCoffee={vi.fn().mockResolvedValue(undefined)}
        onSaveRecipe={vi.fn().mockResolvedValue(undefined)}
      />
    );

    await waitFor(() => expect(screen.getByRole('heading', { name: /Community beans/ })).toBeInTheDocument());
    const beansSection = screen.getByRole('heading', { name: /Community beans/ }).closest('details');
    expect(beansSection).not.toHaveAttribute('open');
    expect(screen.getByRole('heading', { name: /My submissions/ }).closest('details')).not.toHaveAttribute('open');

    await user.click(screen.getByRole('button', { name: 'Recipes' }));
    const submitSection = screen.getByRole('heading', { name: /Submit your recipes/ });
    expect(submitSection.closest('details')).not.toHaveAttribute('open');
    await user.click(submitSection);

    expect(screen.getByRole('button', { name: 'Submit My recipe to community' })).toBeDisabled();
  });
});
