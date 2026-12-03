import { describe, expect, it, vi } from 'vitest';
import type { AppRepositories } from './repositories';
import { importBackupJson } from './backupJson';

function createRepositories() {
  const brews = { save: vi.fn(async () => {}) };
  const coffees = { save: vi.fn(async () => {}) };
  const grinders = { save: vi.fn(async () => {}) };
  const recipes = { save: vi.fn(async () => {}) };

  const repositories = {
    brews: { ...brews, getAll: async () => [], getById: async () => undefined, delete: async () => {} },
    coffees: { ...coffees, getAll: async () => [], getById: async () => undefined, delete: async () => {} },
    grinders: { ...grinders, getAll: async () => [], getById: async () => undefined, delete: async () => {} },
    recipes: { ...recipes, getAll: async () => [], getById: async () => undefined, delete: async () => {} },
  } satisfies AppRepositories;

  return { repositories, brews, coffees, grinders, recipes };
}

describe('importBackupJson', () => {
  it('validates the entire backup before saving and preserves old text grind settings', async () => {
    const { repositories, brews } = createRepositories();
    const backup = {
      version: 1,
      exportedAt: '2026-11-27T00:00:00.000Z',
      brews: [
        {
          id: 'brew-1',
          createdAt: '2026-11-27T00:00:00.000Z',
          coffeeGrams: 15,
          waterGrams: 250,
          grindSetting: '22 clicks',
        },
      ],
      coffees: [{ id: 'invalid' }],
      grinders: [],
      recipes: [],
    };

    await expect(importBackupJson(repositories, JSON.stringify(backup))).rejects.toThrow(
      'Backup file contains invalid records.'
    );
    expect(brews.save).not.toHaveBeenCalled();
  });

  it('imports valid legacy entries without losing their recorded setting', async () => {
    const { repositories, brews } = createRepositories();
    const backup = {
      version: 1,
      exportedAt: '2026-11-27T00:00:00.000Z',
      brews: [
        {
          id: 'brew-1',
          createdAt: '2026-11-27T00:00:00.000Z',
          coffeeGrams: 15,
          waterGrams: 250,
          grindSetting: '22 clicks',
        },
      ],
      coffees: [],
      grinders: [],
      recipes: [],
    };

    const result = await importBackupJson(repositories, JSON.stringify(backup));

    expect(result.importedBrews).toBe(1);
    expect(brews.save).toHaveBeenCalledWith(
      expect.objectContaining({ grindSettingNote: '22 clicks' })
    );
  });

  it('normalizes legacy scalar and list bean varieties and regions when importing', async () => {
    const { repositories, coffees } = createRepositories();
    const backup = {
      version: 1,
      exportedAt: '2026-11-27T00:00:00.000Z',
      brews: [],
      coffees: [
        {
          id: 'coffee-1',
          name: 'Ethiopia',
          variety: '74110',
          region: 'Guji',
          tastingNotes: [],
          createdAt: '2026-11-27T00:00:00.000Z',
        },
        {
          id: 'coffee-2',
          name: 'Kenya',
          variety: ['  SL28 ', '', 'SL34'],
          region: ['Nyeri', 'Kirinyaga'],
          tastingNotes: [],
          createdAt: '2026-11-27T00:00:00.000Z',
        },
      ],
      grinders: [],
      recipes: [],
    };

    await importBackupJson(repositories, JSON.stringify(backup));

    expect(coffees.save).toHaveBeenCalledWith(expect.objectContaining({
      variety: ['74110'],
      region: ['Guji'],
    }));
    expect(coffees.save).toHaveBeenCalledWith(expect.objectContaining({
      variety: ['SL28', 'SL34'],
      region: ['Nyeri', 'Kirinyaga'],
    }));
  });

  it('imports a recipe with a valid recommended water temperature range', async () => {
    const { repositories, recipes } = createRepositories();
    const backup = {
      version: 1,
      exportedAt: '2026-11-27T00:00:00.000Z',
      brews: [],
      coffees: [],
      grinders: [],
      recipes: [
        {
          id: 'recipe-1',
          name: 'Two and Through',
          method: 'v60',
          isBuiltIn: false,
          baseCoffeeGrams: 30,
          baseWaterGrams: 450,
          waterTempC: 86,
          waterTempRangeC: { min: 85, max: 88 },
          steps: [{ id: 'pour', label: 'Pour', phase: 'Pour', durationSec: 30, targetWaterGrams: 450 }],
        },
      ],
    };

    const result = await importBackupJson(repositories, JSON.stringify(backup));

    expect(result.importedRecipes).toBe(1);
    expect(recipes.save).toHaveBeenCalledWith(
      expect.objectContaining({
        waterTempRangeC: { min: 85, max: 88 },
        steps: [expect.objectContaining({ phase: 'Pour' })],
      })
    );
  });

  it('rejects recipes with invalid recommended water temperature ranges', async () => {
    const { repositories, recipes } = createRepositories();
    const backup = {
      version: 1,
      exportedAt: '2026-11-27T00:00:00.000Z',
      brews: [],
      coffees: [],
      grinders: [],
      recipes: [
        {
          id: 'recipe-1',
          name: 'Invalid range',
          method: 'v60',
          isBuiltIn: false,
          baseCoffeeGrams: 30,
          baseWaterGrams: 450,
          waterTempRangeC: { min: 101, max: 105 },
          steps: [{ id: 'pour', label: 'Pour', durationSec: 30, targetWaterGrams: 450 }],
        },
      ],
    };

    await expect(importBackupJson(repositories, JSON.stringify(backup))).rejects.toThrow(
      'Backup file contains invalid records.'
    );
    expect(recipes.save).not.toHaveBeenCalled();
  });

  it('rejects a phase-based backup where a wait phase adds water', async () => {
    const { repositories, recipes } = createRepositories();
    const backup = {
      version: 1,
      exportedAt: '2026-11-27T00:00:00.000Z',
      brews: [],
      coffees: [],
      grinders: [],
      recipes: [
        {
          id: 'recipe-1',
          name: 'Invalid Wait',
          method: 'v60',
          isBuiltIn: false,
          baseCoffeeGrams: 30,
          baseWaterGrams: 450,
          steps: [{ id: 'wait', label: 'Wait', phase: 'Wait', durationSec: 30, targetWaterGrams: 450 }],
        },
      ],
    };

    await expect(importBackupJson(repositories, JSON.stringify(backup))).rejects.toThrow(
      'Backup file contains invalid records.'
    );
    expect(recipes.save).not.toHaveBeenCalled();
  });
});
