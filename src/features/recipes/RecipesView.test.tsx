/**
 * @vitest-environment jsdom
 */
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BrewRecipe } from '../../domain/types';
import { RecipesView } from './RecipesView';

afterEach(cleanup);

const customRecipe: BrewRecipe = {
  id: 'custom-1',
  name: 'My V60',
  author: 'Me',
  method: 'v60',
  isBuiltIn: false,
  baseCoffeeGrams: 15,
  baseWaterGrams: 250,
  waterTempC: 94,
  steps: [
    { id: 'bloom', label: 'Bloom', durationSec: 45, pourDurationSec: 10, targetWaterGrams: 50, tip: 'Swirl' },
    { id: 'pour', label: 'Pour', durationSec: 60, pourDurationSec: 25, targetWaterGrams: 250 },
  ],
};

function renderView(opts: {
  recipes?: BrewRecipe[];
  communityRecipes?: BrewRecipe[];
  onDeleteRecipe?: (id: string) => Promise<void>;
  canSubmitToCommunity?: boolean;
  onSubmitToCommunity?: (recipe: BrewRecipe) => Promise<void>;
} = {}) {
  const onSaveRecipe = vi.fn().mockResolvedValue(undefined);
  const onDeleteRecipe = opts.onDeleteRecipe ?? vi.fn().mockResolvedValue(undefined);
  render(
    <RecipesView
      recipes={opts.recipes ?? [customRecipe]}
      communityRecipes={opts.communityRecipes ?? []}
      onSaveRecipe={onSaveRecipe}
      onDeleteRecipe={onDeleteRecipe}
      canSubmitToCommunity={opts.canSubmitToCommunity}
      onSubmitToCommunity={opts.onSubmitToCommunity}
    />
  );
  return { onSaveRecipe, onDeleteRecipe };
}

async function openSection(user: ReturnType<typeof userEvent.setup>, name: RegExp) {
  const heading = screen.getByRole('heading', { name });
  const section = heading.closest('details');
  if (section && !section.open) await user.click(heading);
}

function follows(node: HTMLElement, other: HTMLElement): boolean {
  return Boolean(node.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING);
}

describe('RecipesView layout', () => {
  it('shows the recipe sections collapsed by default with a toggle arrow', async () => {
    const user = userEvent.setup();
    const communityRecipe: BrewRecipe = { ...customRecipe, id: 'community-1', name: 'Community Recipe' };
    const builtInRecipe: BrewRecipe = { ...customRecipe, id: 'builtin-1', name: 'Built In Recipe', isBuiltIn: true };
    renderView({
      recipes: [builtInRecipe],
      communityRecipes: [communityRecipe],
    });

    const community = screen.getByRole('heading', { name: /Community Recipes/ });
    const builtIn = screen.getByRole('heading', { name: /Built-in Recipes/ });
    const yourRecipes = screen.getByRole('heading', { name: /Your Recipes/ });
    const addRecipe = screen.getByText(/Add Recipe/);

    expect(follows(community, builtIn)).toBe(true);
    expect(follows(builtIn, yourRecipes)).toBe(true);
    expect(follows(yourRecipes, addRecipe)).toBe(true);
    expect(community.closest('details')).not.toHaveAttribute('open');
    expect(builtIn.closest('details')).not.toHaveAttribute('open');
    expect(yourRecipes.closest('details')).not.toHaveAttribute('open');
    expect(addRecipe.closest('details')).not.toHaveAttribute('open');

    await user.click(community);
    expect(community.closest('details')).toHaveAttribute('open');
  });
});

describe('RecipesView recipe preview', () => {
  it('shows full recipe details for a custom recipe', async () => {
    const user = userEvent.setup();
    renderView({
      recipes: [{ ...customRecipe, waterTempRangeC: { min: 93, max: 96 } }],
    });

    await openSection(user, /Your Recipes/);
    const article = screen.getByText('My V60').closest('article')!;
    await user.click(within(article).getByRole('button', { name: /Recipe details/i }));

    const details = within(article);
    expect(details.getByText('94 °C (recommended 93–96 °C)')).toBeInTheDocument();
    expect(details.getByText('Bloom', { exact: false })).toBeInTheDocument();
    expect(details.getByText(/Swirl/)).toBeInTheDocument();
    expect(details.getByText('Pour', { exact: true })).toBeInTheDocument();
    expect(details.getByText(/pour 10 s/)).toBeInTheDocument();
  });
});

describe('RecipesView temperature fields', () => {
  it('allows keeping the current recipe name while editing', async () => {
    const user = userEvent.setup();
    const { onSaveRecipe } = renderView();

    await openSection(user, /Your Recipes/);
    await user.click(screen.getByRole('button', { name: 'Edit My V60' }));
    await user.click(screen.getByRole('button', { name: /Save Recipe/i }));

    expect(onSaveRecipe).toHaveBeenCalledWith(expect.objectContaining({ id: customRecipe.id, name: customRecipe.name }));
  });

  it('creates a single-temperature recipe with one duration per phase', async () => {
    const user = userEvent.setup();
    const { onSaveRecipe } = renderView({ recipes: [] });

    await openSection(user, /Add Recipe/);
    await user.type(screen.getByLabelText('Recipe Name *'), 'Single Temp');
    await user.type(screen.getByLabelText('Default Water Temperature [°C] *'), '94');
    await user.click(screen.getByRole('button', { name: /Add Step/i }));
    const secondPhase = screen.getAllByLabelText('Phase *')[1];
    await user.selectOptions(secondPhase, 'Wait');
    expect(screen.getAllByLabelText('Target Water [g] *')[1]).toBeDisabled();
    expect(screen.queryByLabelText('Pour Duration [s]')).not.toBeInTheDocument();

    await user.clear(screen.getAllByLabelText('Duration [s] *')[1]);
    await user.type(screen.getAllByLabelText('Duration [s] *')[1], '20');
    await user.click(screen.getByRole('button', { name: /Create Recipe/i }));

    expect(onSaveRecipe).toHaveBeenCalledWith(
      expect.objectContaining({
        waterTempC: 94,
        waterTempRangeC: undefined,
        steps: [
          expect.objectContaining({ phase: 'Bloom', durationSec: 30, targetWaterGrams: 250 }),
          expect.objectContaining({ phase: 'Wait', durationSec: 20, targetWaterGrams: 250 }),
        ],
      })
    );
  });

  it('saves an optional recommended range with the recipe', async () => {
    const user = userEvent.setup();
    const { onSaveRecipe } = renderView({ recipes: [] });

    await openSection(user, /Add Recipe/);
    await user.type(screen.getByLabelText('Recipe Name *'), 'Range Recipe');
    await user.selectOptions(screen.getByLabelText('Phase *'), 'Bloom');
    await user.selectOptions(screen.getByLabelText('Water Temperature Type *'), 'range');
    await user.type(screen.getByLabelText('Default Water Temperature [°C] *'), '94');
    await user.type(screen.getByLabelText('Recommended Min Temperature [°C] *'), '93');
    await user.type(screen.getByLabelText('Recommended Max Temperature [°C] *'), '96');
    await user.click(screen.getByRole('button', { name: /Create Recipe/i }));

    expect(onSaveRecipe).toHaveBeenCalledWith(
      expect.objectContaining({
        waterTempC: 94,
        waterTempRangeC: { min: 93, max: 96 },
        steps: [expect.objectContaining({ phase: 'Bloom', label: 'Bloom', durationSec: 30 })],
      })
    );
  });

  it('loads the range when editing and rejects a default outside it', async () => {
    const user = userEvent.setup();
    const recipeWithRange = {
      ...customRecipe,
      waterTempRangeC: { min: 93, max: 96 },
    };
    const { onSaveRecipe } = renderView({ recipes: [recipeWithRange] });

    await openSection(user, /Your Recipes/);
    await user.click(screen.getByRole('button', { name: 'Edit My V60' }));
    expect(screen.getByLabelText('Recommended Min Temperature [°C] *')).toHaveValue(93);
    expect(screen.getByLabelText('Recommended Max Temperature [°C] *')).toHaveValue(96);

    await user.clear(screen.getByLabelText('Default Water Temperature [°C] *'));
    await user.type(screen.getByLabelText('Default Water Temperature [°C] *'), '92');
    await user.click(screen.getByRole('button', { name: /Save Recipe/i }));

    expect(screen.getByRole('alert')).toHaveTextContent(
      'The recipe temperature must be within the recommended temperature range.'
    );
    expect(onSaveRecipe).not.toHaveBeenCalled();
  });
});

describe('Add to my recipes', () => {
  it('adds a community recipe as a custom copy with provenance and blocks duplicates', async () => {
    const user = userEvent.setup();
    const community: BrewRecipe = {
      ...customRecipe,
      id: 'entry-1',
      name: 'Community V60',
      isBuiltIn: false,
      communityEntryId: 'entry-1',
    };
    const { onSaveRecipe } = renderView({ recipes: [], communityRecipes: [community] });

    await openSection(user, /Community Recipes/);
    await user.click(screen.getByRole('button', { name: /Add Community V60 to my recipes/i }));

    expect(onSaveRecipe).toHaveBeenCalledTimes(1);
    const saved = onSaveRecipe.mock.calls[0][0] as BrewRecipe;
    expect(saved.id).not.toBe('entry-1');
    expect(saved.isBuiltIn).toBe(false);
    expect(saved.communityEntryId).toBe('entry-1');
    expect(saved.name).toBe('Community V60 (copy)');
    expect(saved.updatedAt).toBeUndefined();
  });

  it('blocks adding the same community recipe twice', async () => {
    const user = userEvent.setup();
    const community: BrewRecipe = { ...customRecipe, id: 'entry-1', name: 'Community V60', communityEntryId: 'entry-1' };
    const already: BrewRecipe = { ...community, id: 'local-copy', communityEntryId: 'entry-1' };
    const { onSaveRecipe } = renderView({ recipes: [already], communityRecipes: [community] });

    await openSection(user, /Community Recipes/);
    const button = screen.getByRole('button', { name: /Add Community V60 to my recipes/i });
    expect(button).toBeDisabled();
    await user.click(button);
    expect(onSaveRecipe).not.toHaveBeenCalled();
  });

  it('copies a built-in recipe under a different auto-generated name with source remembered', async () => {
    const user = userEvent.setup();
    const builtIn: BrewRecipe = { ...customRecipe, id: 'builtin-x', name: 'Built In Recipe', isBuiltIn: true };
    const { onSaveRecipe } = renderView({ recipes: [builtIn] });

    await openSection(user, /Built-in Recipes/);
    await user.click(screen.getByRole('button', { name: /Copy Built In Recipe to my recipes/i }));

    expect(onSaveRecipe).toHaveBeenCalledTimes(1);
    const saved = onSaveRecipe.mock.calls[0][0] as BrewRecipe;
    expect(saved.name).toBe('Built In Recipe (copy)');
    expect(saved.name).not.toBe(builtIn.name);
    expect(saved.isBuiltIn).toBe(false);
    expect(saved.copiedFromRecipeId).toBe('builtin-x');
  });

  it('rejects duplicate names across local and community recipes while ignoring case and whitespace', async () => {
    const user = userEvent.setup();
    const communityRecipe = { ...customRecipe, id: 'community', name: 'Community V60' };
    const { onSaveRecipe } = renderView({ recipes: [], communityRecipes: [communityRecipe] });

    await openSection(user, /Add Recipe/);
    await user.type(screen.getByLabelText('Recipe Name *'), '  community v60  ');
    await user.type(screen.getByLabelText('Default Water Temperature [°C] *'), '94');
    await user.click(screen.getByRole('button', { name: /Create Recipe/i }));

    expect(screen.getByRole('alert')).toHaveTextContent('A recipe with this name already exists.');
    expect(onSaveRecipe).not.toHaveBeenCalled();
  });

  it('disables community submission when brewing details match a built-in or community recipe', async () => {
    const user = userEvent.setup();
    const sameDetails = { ...customRecipe, id: 'community-recipe', name: 'Different title' };
    renderView({
      recipes: [customRecipe],
      communityRecipes: [sameDetails],
      canSubmitToCommunity: true,
      onSubmitToCommunity: vi.fn().mockResolvedValue(undefined),
    });

    await openSection(user, /Your Recipes/);
    expect(screen.getByRole('button', { name: /Submit My V60 to community/i })).toBeDisabled();
  });

  it('confirms before deleting a custom recipe', async () => {
    const user = userEvent.setup();
    const onDeleteRecipe = vi.fn().mockResolvedValue(undefined);
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    renderView({ onDeleteRecipe });

    await openSection(user, /Your Recipes/);
    await user.click(screen.getByRole('button', { name: 'Delete My V60' }));

    expect(confirm).toHaveBeenCalledWith('Delete "My V60"? This cannot be undone.');
    expect(onDeleteRecipe).toHaveBeenCalledWith('custom-1');
    expect(await screen.findByRole('status')).toHaveTextContent('My V60 deleted.');
    confirm.mockRestore();
  });
});
