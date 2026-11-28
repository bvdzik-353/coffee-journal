import { describe, expect, it } from 'vitest';
import type { CommunityCatalogEntry } from './communityCatalog';
import { toSharedRecipes } from './communityCatalog';

describe('toSharedRecipes', () => {
  it('maps a valid approved recipe entry', () => {
    const entry: CommunityCatalogEntry = {
      id: 'entry-1',
      kind: 'recipe',
      payload: {
        name: 'Community V60',
        author: 'Alice',
        method: 'v60',
        baseCoffeeGrams: 15,
        baseWaterGrams: 250,
        waterTempC: 96,
        steps: [
          { id: 'bloom', label: 'Bloom', durationSec: 45, pourDurationSec: 5, targetWaterGrams: 50, tip: 'Bloom tip' },
          { id: 'pour', label: 'Pour', durationSec: 30, targetWaterGrams: 250 },
        ],
      },
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-02T00:00:00Z',
    };

    const recipes = toSharedRecipes([entry]);
    expect(recipes).toHaveLength(1);
    expect(recipes[0].id).toBe('entry-1');
    expect(recipes[0].name).toBe('Community V60');
    expect(recipes[0].author).toBe('Alice');
    expect(recipes[0].method).toBe('v60');
    expect(recipes[0].isBuiltIn).toBe(false);
    expect(recipes[0].baseCoffeeGrams).toBe(15);
    expect(recipes[0].baseWaterGrams).toBe(250);
    expect(recipes[0].waterTempC).toBe(96);
    expect(recipes[0].updatedAt).toBe('2026-01-02T00:00:00Z');
    expect(recipes[0].steps).toHaveLength(2);
    expect(recipes[0].steps[1].pourDurationSec).toBeUndefined();
  });

  it('ignores non-recipe entries', () => {
    const entry: CommunityCatalogEntry = {
      id: 'entry-2',
      kind: 'coffee_bean',
      payload: { name: 'Bean' },
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    };
    expect(toSharedRecipes([entry])).toHaveLength(0);
  });

  it('rejects entries with invalid proportions or steps', () => {
    const entry: CommunityCatalogEntry = {
      id: 'entry-3',
      kind: 'recipe',
      payload: {
        name: 'Bad Recipe',
        method: 'v60',
        baseCoffeeGrams: 0,
        baseWaterGrams: 250,
        steps: [{ id: 's1', label: 'Step', durationSec: 10, targetWaterGrams: 250 }],
      },
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    };
    expect(toSharedRecipes([entry])).toHaveLength(0);
  });

  it('rejects entries whose final step does not match water amount', () => {
    const entry: CommunityCatalogEntry = {
      id: 'entry-4',
      kind: 'recipe',
      payload: {
        name: 'Mismatch',
        method: 'v60',
        baseCoffeeGrams: 15,
        baseWaterGrams: 250,
        steps: [{ id: 's1', label: 'Step', durationSec: 10, targetWaterGrams: 200 }],
      },
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    };
    expect(toSharedRecipes([entry])).toHaveLength(0);
  });
});