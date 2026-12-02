/**
 * @vitest-environment jsdom
 */
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_RECIPES } from '../../domain/defaultRecipes';
import { BrewTimerView } from './BrewTimerView';

afterEach(cleanup);

const recipe = DEFAULT_RECIPES[0];

function renderBrewView(recipes = [recipe]) {
  const onSaveBrew = vi.fn().mockResolvedValue(undefined);
  render(
    <BrewTimerView
      recipes={recipes}
      coffees={[]}
      grinders={[]}
      onSaveBrew={onSaveBrew}
    />
  );
  return { onSaveBrew };
}

describe('BrewTimerView flow', () => {
  it('lists built-in recipes in the canonical order and preselects the first one', async () => {
    // Recipe picker is a searchable combobox (not a <select>): options render
    // when opened; a selected option shows a "✓" marker.
    const user = userEvent.setup();
    renderBrewView([...DEFAULT_RECIPES].reverse());

    const input = screen.getByLabelText('Recipe') as HTMLInputElement;
    const first = DEFAULT_RECIPES[0];
    expect(input.value).toBe(first.author ? `${first.name} (${first.author})` : first.name);

    await user.click(input);
    const options = screen.getAllByRole('option');
    expect(options.map((option) => (option.textContent ?? '').replace(/\s*✓$/, ''))).toEqual(
      DEFAULT_RECIPES.map((item) =>
        item.author ? `${item.name} (${item.author})` : item.name
      )
    );
  });
  it('starts on the setup screen and moves to the timer with Next', async () => {
    const user = userEvent.setup();
    renderBrewView();

    expect(screen.getByText('Brew Setup')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Next: Brew/i }));

    expect(screen.getByText('Start Brew')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Edit setup/i })).toBeInTheDocument();
  });

  it('shows the recommended temperature range in setup', () => {
    const twoAndThrough = DEFAULT_RECIPES.find((item) => item.id === 'builtin-hendrick-two-and-through')!;
    renderBrewView([twoAndThrough]);

    expect(screen.getByText('Temp: 86°C (recommended 85–88°C)')).toBeInTheDocument();
  });

  it('goes straight to the timer with Skip', async () => {
    const user = userEvent.setup();
    renderBrewView();

    await user.click(screen.getByRole('button', { name: /Skip/i }));

    expect(screen.getByText('Start Brew')).toBeInTheDocument();
    expect(
      screen.getByText(new RegExp(`${recipe.baseCoffeeGrams} g / ${recipe.baseWaterGrams} g`))
    ).toBeInTheDocument();
  });

  it('reveals the recipe steps under the timer without starting it', async () => {
    const user = userEvent.setup();
    renderBrewView();

    await user.click(screen.getByRole('button', { name: /Skip/i }));
    expect(screen.queryByText('Recipe Steps')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Steps$/i }));

    expect(screen.getByText('Recipe Steps')).toBeInTheDocument();
    expect(screen.getByText('1. Bloom')).toBeInTheDocument();
    expect(screen.getByText('Start Brew')).toBeInTheDocument();
  });

  it('returns to setup and resets the timer with Edit setup', async () => {
    const user = userEvent.setup();
    renderBrewView();

    await user.click(screen.getByRole('button', { name: /Skip/i }));
    await user.click(screen.getByRole('button', { name: /Edit setup/i }));

    expect(screen.getByText('Brew Setup')).toBeInTheDocument();
  });

  it('splits the recipe dropdown into Built-in and Your recipes sections', async () => {
    const user = userEvent.setup();
    const custom = { ...recipe, id: 'custom-1', name: 'My custom recipe', isBuiltIn: false, communityEntryId: 'entry-9' };
    renderBrewView([...DEFAULT_RECIPES, custom]);

    await user.click(screen.getByLabelText('Recipe'));

    const groups = screen.getAllByRole('group');
    const labels = groups.map((g) => g.getAttribute('aria-label'));
    expect(labels).toContain('Built-in');
    expect(labels).toContain('Your recipes');

    const builtInGroup = screen.getByRole('group', { name: 'Built-in' });
    const yourGroup = screen.getByRole('group', { name: 'Your recipes' });
    expect(builtInGroup.textContent).not.toContain('My custom recipe');
    expect(yourGroup.textContent).toContain('My custom recipe');
    // Community provenance does not create a separate community section in Brew.
    expect(labels.some((l) => (l ?? '').toLowerCase().includes('community'))).toBe(false);
  });

  it('does not render community recipes that were not added to your recipes', async () => {
    const user = userEvent.setup();
    // Only local recipes are passed in; a community-only recipe is absent.
    renderBrewView([recipe]);

    await user.click(screen.getByLabelText('Recipe'));
    const options = screen.getAllByRole('option');
    expect(options).toHaveLength(1);
    expect(screen.queryByRole('group', { name: 'Your recipes' })).not.toBeInTheDocument();
  });

  it('shows time adjustments only after the brew stops and saves corrected totalTimeSec', async () => {
    const user = userEvent.setup();
    const { onSaveBrew } = renderBrewView();

    await user.click(screen.getByRole('button', { name: /Skip/i }));

    expect(screen.queryByRole('button', { name: /Increase time/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Decrease time/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Start Brew/i }));
    expect(screen.queryByRole('button', { name: /Increase time/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Decrease time/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Pause/i }));
    expect(screen.getByRole('button', { name: /Increase time/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Decrease time/i })).toBeInTheDocument();

    // +1s / -1s nudges
    await user.click(screen.getByRole('button', { name: /Increase time/i }));
    await user.click(screen.getByRole('button', { name: /Increase time/i }));
    await user.click(screen.getByRole('button', { name: /Decrease time/i }));
    expect(screen.getByText('0:01')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Save to Journal/i }));
    expect(onSaveBrew).toHaveBeenCalledTimes(1);
    const entry = onSaveBrew.mock.calls[0][0];
    expect(entry.totalTimeSec).toBe(1);

    await user.click(screen.getByRole('button', { name: /Reset/i }));
    expect(screen.queryByRole('button', { name: /Increase time/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Decrease time/i })).not.toBeInTheDocument();
  });

  it('shows recipe water temperature, allows 0.5°C adjustments, saves waterTempC', async () => {
    const user = userEvent.setup();
    const recipeWithAdjustableDefault = DEFAULT_RECIPES.find(
      (item) => item.id === 'builtin-hendrick-one-and-done'
    )!;
    const { onSaveBrew } = renderBrewView([recipeWithAdjustableDefault]);

    await user.click(screen.getByRole('button', { name: /Skip/i }));

    // default from recipe
    expect(screen.getAllByText(`${recipeWithAdjustableDefault.waterTempC} °C`).length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: /Increase water temperature/i }));
    expect(screen.getByText(`${(recipeWithAdjustableDefault.waterTempC ?? 0) + 0.5} °C`)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Decrease water temperature/i }));
    await user.click(screen.getByRole('button', { name: /Decrease water temperature/i }));
    expect(screen.getByText(`${(recipeWithAdjustableDefault.waterTempC ?? 0) - 0.5} °C`)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Save to Journal/i }));
    const entry = onSaveBrew.mock.calls[0][0];
    expect(entry.waterTempC).toBe((recipeWithAdjustableDefault.waterTempC ?? 0) - 0.5);
  });

  it('uses 96°C when a recipe has no water temperature and saves the chosen value', async () => {
    const user = userEvent.setup();
    const noTemp = { ...recipe, waterTempC: undefined };
    const { onSaveBrew } = renderBrewView([noTemp]);

    await user.click(screen.getByRole('button', { name: /Skip/i }));
    expect(screen.getAllByText('96 °C').length).toBeGreaterThan(0);

    await user.click(screen.getByRole('button', { name: /Save to Journal/i }));
    expect(onSaveBrew.mock.calls[0][0].waterTempC).toBe(96);
  });
});
