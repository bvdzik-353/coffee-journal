/**
 * @vitest-environment jsdom
 */
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { User } from '@supabase/supabase-js';
import type { CommunityCatalogEntry, CommunityCoffeeRating } from '../../domain/communityCatalog';
import { DEFAULT_RECIPES } from '../../domain/defaultRecipes';
import { getCommunityCatalog, getCommunityCoffeeRatings } from '../../storage/communityCatalogRepository';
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
  it('shows the average beside coffee details and places the personal rating note below the score picker', async () => {
    const user = userEvent.setup();
    const communityBean: CommunityCatalogEntry = {
      id: 'community-bean-1',
      kind: 'coffee_bean',
      payload: {
        name: 'Ethiopia Guji',
        roaster: 'Example Roaster',
        roast_level: 'light',
        tasting_notes: ['Jasmine', 'Peach'],
      },
      created_at: '2026-01-01T00:00:00.000Z',
      updated_at: '2026-01-01T00:00:00.000Z',
    };
    const ratings: CommunityCoffeeRating[] = [
      { id: 'rating-1', user_id: 'other-user-1', rating: 8, note: null, created_at: '2026-01-01T00:00:00.000Z' },
      { id: 'rating-2', user_id: 'other-user-2', rating: 9, note: null, created_at: '2026-01-02T00:00:00.000Z' },
    ];
    vi.mocked(getCommunityCatalog).mockResolvedValueOnce([communityBean]);
    vi.mocked(getCommunityCoffeeRatings).mockResolvedValueOnce(ratings);

    render(
      <CommunityCatalogView
        user={{ id: 'user-1' } as User}
        recipes={[]}
        coffees={[{
          id: 'local-bean-1',
          name: 'Ethiopia Guji',
          roaster: 'Example Roaster',
          tastingNotes: [],
          communityEntryId: communityBean.id,
          createdAt: '2026-01-01T00:00:00.000Z',
        }]}
        canSubmitRecipes={false}
        onSubmitRecipeToCommunity={vi.fn().mockResolvedValue(undefined)}
        onSaveCoffee={vi.fn().mockResolvedValue(undefined)}
        onSaveRecipe={vi.fn().mockResolvedValue(undefined)}
      />
    );

    await waitFor(() => expect(screen.getByRole('heading', { name: /Community beans/ })).toBeInTheDocument());
    await user.click(screen.getByRole('heading', { name: /Community beans/ }));

    const article = await screen.findByRole('article');
    const average = within(article).getByText('8.5/10');
    const header = article.querySelector('.community-bean-header');
    const tastingNote = within(article).getByText('Jasmine');
    const ratingPicker = within(article).getByRole('radiogroup', { name: /Rating for Ethiopia Guji/ });
    const personalNote = within(article).getByRole('textbox', { name: 'Rating note for Ethiopia Guji' });

    expect(average.style.fontSize).toBe('1.2rem');
    expect(average.style.fontWeight).toBe('700');
    expect(header).toContainElement(average);
    expect(tastingNote.compareDocumentPosition(ratingPicker) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(ratingPicker.compareDocumentPosition(personalNote) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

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
