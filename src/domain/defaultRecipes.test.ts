import { describe, expect, it } from 'vitest';
import { computeBrewSchedule } from './brewCalculator';
import { DEFAULT_RECIPES } from './defaultRecipes';

describe('built-in recipes', () => {
  it('ships exactly the four V60 recipes with unique ids', () => {
    expect(DEFAULT_RECIPES).toHaveLength(4);
    expect(new Set(DEFAULT_RECIPES.map((recipe) => recipe.id)).size).toBe(4);

    for (const recipe of DEFAULT_RECIPES) {
      expect(recipe.isBuiltIn).toBe(true);
      expect(recipe.method).toBe('v60');
      expect(recipe.name).not.toMatch(/\([^)]*\)$/);
      expect(recipe.author).toBeTruthy();
    }
  });

  it('stores recipe names separately from authors', () => {
    const recipesById = new Map(DEFAULT_RECIPES.map((recipe) => [recipe.id, recipe]));

    expect(recipesById.get('builtin-hoffmann-1cup-15g')).toMatchObject({
      name: 'A Better 1 Cup V60',
      author: 'James Hoffmann',
    });
    expect(recipesById.get('builtin-hoffmann-30g')).toMatchObject({
      name: 'The Ultimate V60 Technique',
      author: 'James Hoffmann',
    });
    expect(recipesById.get('builtin-hendrick-one-and-done')).toMatchObject({
      name: 'One and Done',
      author: 'Lance Hendrick',
    });
    expect(recipesById.get('builtin-hendrick-two-and-through')).toMatchObject({
      name: '2 and Through',
      author: 'Lance Hendrick',
    });
  });

  it('uses the requested default temperatures and recommendation ranges', () => {
    const recipesById = new Map(DEFAULT_RECIPES.map((recipe) => [recipe.id, recipe]));

    expect(recipesById.get('builtin-hoffmann-1cup-15g')).toMatchObject({ waterTempC: 100 });
    expect(recipesById.get('builtin-hoffmann-30g')).toMatchObject({ waterTempC: 100 });
    expect(recipesById.get('builtin-hendrick-one-and-done')).toMatchObject({
      waterTempC: 95,
      waterTempRangeC: { min: 93, max: 96 },
    });
    expect(recipesById.get('builtin-hendrick-two-and-through')).toMatchObject({
      waterTempC: 86,
      waterTempRangeC: { min: 85, max: 88 },
    });
  });

  it('has a valid timeline for every recipe', () => {
    for (const recipe of DEFAULT_RECIPES) {
      expect(recipe.baseCoffeeGrams).toBeGreaterThan(0);
      expect(recipe.baseWaterGrams).toBeGreaterThan(0);
      expect(recipe.steps.length).toBeGreaterThan(0);

      let previousTarget = 0;
      for (const step of recipe.steps) {
        expect(step.durationSec).toBeGreaterThan(0);
        expect(step.targetWaterGrams).toBeGreaterThanOrEqual(previousTarget);
        expect(step.targetWaterGrams).toBeLessThanOrEqual(recipe.baseWaterGrams);
        if (step.pourDurationSec !== undefined) {
          expect(step.pourDurationSec).toBeGreaterThanOrEqual(0);
          expect(step.pourDurationSec).toBeLessThanOrEqual(step.durationSec);
        }
        previousTarget = step.targetWaterGrams;
      }

      expect(recipe.steps[recipe.steps.length - 1].targetWaterGrams).toBe(recipe.baseWaterGrams);

      const schedule = computeBrewSchedule(recipe, recipe.baseCoffeeGrams);
      expect(schedule.totalSec).toBeGreaterThan(0);
      expect(schedule.totalWaterGrams).toBe(recipe.baseWaterGrams);
    }
  });
});
