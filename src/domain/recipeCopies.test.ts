import { describe, expect, it } from 'vitest';
import type { BrewRecipe } from './types';
import {
  communityEntryIdOf,
  copyRecipeToMine,
  hasCommunityCopy,
  hasMatchingRecipeDetails,
  hasRecipeWithName,
  isRecipeCopyDuplicate,
  uniqueCopyName,
} from './recipeCopies';

const baseRecipe: BrewRecipe = {
  id: 'source-1',
  name: 'Source recipe',
  method: 'v60',
  isBuiltIn: false,
  baseCoffeeGrams: 15,
  baseWaterGrams: 250,
  waterTempC: 95,
  steps: [{ id: 's1', label: 'Bloom', durationSec: 45, targetWaterGrams: 50 }],
};

describe('copyRecipeToMine', () => {
  it('creates a custom copy with new id, isBuiltIn=false, cleared updatedAt', () => {
    const copy = copyRecipeToMine(
      { ...baseRecipe, isBuiltIn: true, updatedAt: '2026-01-01T00:00:00.000Z' },
      { id: 'new-id' }
    );
    expect(copy.id).toBe('new-id');
    expect(copy.isBuiltIn).toBe(false);
    expect(copy.updatedAt).toBeUndefined();
    expect(copy.name).toBe('Source recipe');
    expect(copy.steps).toEqual(baseRecipe.steps);
  });

  it('remembers built-in source', () => {
    const copy = copyRecipeToMine({ ...baseRecipe, isBuiltIn: true }, { id: 'new-id', name: 'Mine' });
    expect(copy.copiedFromRecipeId).toBe('source-1');
    expect(copy.communityEntryId).toBeUndefined();
    expect(copy.name).toBe('Mine');
  });

  it('remembers community source', () => {
    const copy = copyRecipeToMine(
      { ...baseRecipe, communityEntryId: 'entry-9' },
      { id: 'new-id', communityEntryId: 'entry-9' }
    );
    expect(copy.communityEntryId).toBe('entry-9');
    expect(copy.copiedFromRecipeId).toBeUndefined();
  });
});

describe('duplicate blocking', () => {
  it('hasRecipeWithName is case-insensitive and trims', () => {
    expect(hasRecipeWithName('  source RECIPE ', [baseRecipe])).toBe(true);
    expect(hasRecipeWithName('other', [baseRecipe])).toBe(false);
  });

  it('matches full brewing details while ignoring recipe identity and name', () => {
    const sameDetails = { ...baseRecipe, id: 'other-id', name: 'Another name', author: 'Someone else' };
    expect(hasMatchingRecipeDetails(baseRecipe, [sameDetails])).toBe(true);
    expect(hasMatchingRecipeDetails(baseRecipe, [{ ...sameDetails, waterTempC: 94 }])).toBe(false);
    expect(hasMatchingRecipeDetails(baseRecipe, [{ ...sameDetails, steps: [{ ...baseRecipe.steps[0], durationSec: 60 }] }])).toBe(false);
  });

  it('hasCommunityCopy detects existing copy from same community entry', () => {
    const existing: BrewRecipe = { ...baseRecipe, id: 'local-1', communityEntryId: 'entry-9' };
    expect(hasCommunityCopy('entry-9', [existing])).toBe(true);
    expect(hasCommunityCopy('entry-9', [baseRecipe])).toBe(false);
  });

  it('communityEntryIdOf prefers explicit communityEntryId', () => {
    expect(communityEntryIdOf({ ...baseRecipe, communityEntryId: 'entry-9' }, true)).toBe('entry-9');
    expect(communityEntryIdOf(baseRecipe, true)).toBe('source-1');
    expect(communityEntryIdOf(baseRecipe)).toBeUndefined();
  });

  it('isRecipeCopyDuplicate blocks name collisions', () => {
    expect(isRecipeCopyDuplicate({ source: baseRecipe, name: 'source recipe', recipes: [baseRecipe] })).toBe(true);
  });

  it('isRecipeCopyDuplicate blocks built-in copy named same as built-in', () => {
    expect(
      isRecipeCopyDuplicate({ source: { ...baseRecipe, isBuiltIn: true }, name: 'Source recipe', recipes: [] })
    ).toBe(true);
    expect(
      isRecipeCopyDuplicate({ source: { ...baseRecipe, isBuiltIn: true }, name: 'My copy', recipes: [] })
    ).toBe(false);
  });

  it('isRecipeCopyDuplicate blocks adding same community recipe twice', () => {
    const shared: BrewRecipe = { ...baseRecipe, id: 'entry-9', communityEntryId: 'entry-9', name: 'Community one' };
    const existing: BrewRecipe = { ...baseRecipe, id: 'local-1', communityEntryId: 'entry-9', name: 'Community one' };
    expect(
      isRecipeCopyDuplicate({ source: shared, name: 'Community one', recipes: [existing], communityEntryId: 'entry-9' })
    ).toBe(true);
    expect(isRecipeCopyDuplicate({ source: shared, name: 'Community one', recipes: [], communityEntryId: 'entry-9' })).toBe(false);
  });
});

describe('uniqueCopyName', () => {
  it('generates a unique differently-named copy', () => {
    expect(uniqueCopyName('A', [])).toBe('A (copy)');
    expect(uniqueCopyName('A', [{ ...baseRecipe, name: 'A (copy)' }])).toBe('A (copy 2)');
    expect(uniqueCopyName('A', [{ ...baseRecipe, name: 'a (COPY)' }])).toBe('A (copy 2)');
  });
});
