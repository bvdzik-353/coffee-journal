import { describe, expect, it } from 'vitest';
import { computeBrewState, scaleWaterGrams } from './brewCalculator';
import { DEFAULT_RECIPES } from './defaultRecipes';

describe('brew calculations', () => {
  it('scales the recipe water to the selected coffee dose', () => {
    expect(scaleWaterGrams(250, 15, 30)).toBe(500);
  });

  it('interpolates the water target while pouring', () => {
    const state = computeBrewState(DEFAULT_RECIPES[0], 15, 2.5);
    expect(state.currentStep?.label).toBe('Bloom');
    expect(state.isPouringPhase).toBe(true);
    expect(state.suggestedCurrentWaterGrams).toBe(25);
  });
});
