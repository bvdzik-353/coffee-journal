import { describe, expect, it } from 'vitest';
import { computeBrewSchedule, computeBrewState, scaleWaterGrams } from './brewCalculator';
import { DEFAULT_RECIPES } from './defaultRecipes';

function builtInRecipe(id: string) {
  const recipe = DEFAULT_RECIPES.find((item) => item.id === id);
  if (!recipe) throw new Error(`Missing built-in recipe: ${id}`);
  return recipe;
}

describe('brew calculations', () => {
  it('scales the recipe water to the selected coffee dose', () => {
    expect(scaleWaterGrams(250, 15, 30)).toBe(500);
  });

  it('interpolates the water target while pouring', () => {
    const state = computeBrewState(builtInRecipe('builtin-hoffmann-1cup-15g'), 15, 2.5);
    expect(state.currentStep?.label).toBe('Bloom');
    expect(state.isPouringPhase).toBe(true);
    expect(state.suggestedCurrentWaterGrams).toBe(12.5);
  });

  it('builds the full scaled schedule for a recipe', () => {
    const schedule = computeBrewSchedule(builtInRecipe('builtin-hoffmann-30g'), 30);

    expect(schedule.steps).toHaveLength(5);
    expect(schedule.totalSec).toBe(210);
    expect(schedule.totalWaterGrams).toBe(500);
    expect(schedule.ratio).toBe(16.7);
    expect(schedule.steps[0]).toMatchObject({
      startSec: 0,
      endSec: 45,
      targetWaterGrams: 60,
      addedWaterGrams: 60,
      pourDurationSec: 10,
    });
    expect(schedule.steps[4]).toMatchObject({
      startSec: 120,
      endSec: 210,
      targetWaterGrams: 500,
      addedWaterGrams: 0,
      pourDurationSec: 0,
    });
  });

  it('scales every schedule target with the coffee dose', () => {
    const schedule = computeBrewSchedule(builtInRecipe('builtin-hoffmann-1cup-15g'), 30);

    expect(schedule.totalWaterGrams).toBe(500);
    expect(schedule.steps.map((step) => step.targetWaterGrams)).toEqual([100, 200, 300, 400, 500, 500]);
    expect(schedule.steps[0].addedWaterGrams).toBe(100);
  });

  it('uses explicit phases as the pouring/rest timing for new recipes', () => {
    const recipe = {
      ...builtInRecipe('builtin-hoffmann-1cup-15g'),
      steps: [
        { id: 'bloom', label: 'Bloom', phase: 'Bloom' as const, durationSec: 10, targetWaterGrams: 50 },
        { id: 'wait', label: 'Wait', phase: 'Wait' as const, durationSec: 20, targetWaterGrams: 50 },
        { id: 'pour', label: 'Pour', phase: 'Pour' as const, durationSec: 20, targetWaterGrams: 250 },
        { id: 'drawdown', label: 'Drawdown', phase: 'Drawdown' as const, durationSec: 30, targetWaterGrams: 250 },
      ],
    };

    const schedule = computeBrewSchedule(recipe, recipe.baseCoffeeGrams);
    expect(schedule.steps.map((step) => step.pourDurationSec)).toEqual([10, 0, 20, 0]);
    expect(schedule.totalSec).toBe(80);
    expect(computeBrewState(recipe, recipe.baseCoffeeGrams, 15)).toMatchObject({
      currentStep: recipe.steps[1],
      isPouringPhase: false,
      suggestedCurrentWaterGrams: 50,
    });
    expect(computeBrewState(recipe, recipe.baseCoffeeGrams, 55)).toMatchObject({
      currentStep: recipe.steps[3],
      isPouringPhase: false,
      suggestedCurrentWaterGrams: 250,
    });
  });
});
