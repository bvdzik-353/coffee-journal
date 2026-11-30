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
});
