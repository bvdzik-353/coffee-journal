import type { BrewRecipe } from './types';

/** Normalize a recipe name for duplicate comparison. */
export function normalizeRecipeName(name: string): string {
  return name.trim().toLowerCase();
}

/** Whether any recipe (built-in or custom) already uses this name. */
export function hasRecipeWithName(name: string, recipes: BrewRecipe[]): boolean {
  const normalized = normalizeRecipeName(name);
  if (!normalized) return false;
  return recipes.some((recipe) => normalizeRecipeName(recipe.name) === normalized);
}

function normalizeRecipeText(value: string | undefined): string {
  return value?.trim().toLowerCase() ?? '';
}

/** Whether any recipe has the same brewing instructions, regardless of its name or source. */
export function hasMatchingRecipeDetails(recipe: BrewRecipe, candidates: BrewRecipe[]): boolean {
  return candidates.some((candidate) =>
    candidate.method === recipe.method &&
    candidate.baseCoffeeGrams === recipe.baseCoffeeGrams &&
    candidate.baseWaterGrams === recipe.baseWaterGrams &&
    candidate.waterTempC === recipe.waterTempC &&
    candidate.waterTempRangeC?.min === recipe.waterTempRangeC?.min &&
    candidate.waterTempRangeC?.max === recipe.waterTempRangeC?.max &&
    candidate.steps.length === recipe.steps.length &&
    candidate.steps.every((step, index) => {
      const comparedStep = recipe.steps[index];
      return comparedStep !== undefined &&
        normalizeRecipeText(step.phase ?? step.label) === normalizeRecipeText(comparedStep.phase ?? comparedStep.label) &&
        normalizeRecipeText(step.label) === normalizeRecipeText(comparedStep.label) &&
        step.durationSec === comparedStep.durationSec &&
        step.pourDurationSec === comparedStep.pourDurationSec &&
        step.targetWaterGrams === comparedStep.targetWaterGrams &&
        normalizeRecipeText(step.tip) === normalizeRecipeText(comparedStep.tip);
    })
  );
}

/** Whether a custom (non-built-in) recipe already exists that is a copy of this community entry. */
export function hasCommunityCopy(communityEntryId: string, recipes: BrewRecipe[]): boolean {
  return recipes.some((recipe) => !recipe.isBuiltIn && recipe.communityEntryId === communityEntryId);
}

/** Source community entry id for a recipe, if any (shared community recipes use id === community entry id). */
export function communityEntryIdOf(recipe: BrewRecipe, isCommunitySource = false): string | undefined {
  if (recipe.communityEntryId) return recipe.communityEntryId;
  if (isCommunitySource) return recipe.id;
  return undefined;
}

export interface CopyRecipeOptions {
  /** New UUID for the copy. */
  id: string;
  /** Override name; defaults to source name. Trimmed. */
  name?: string;
  /** Community entry id to record provenance (and block duplicates). */
  communityEntryId?: string;
}

/**
 * Build a custom ("Your recipes") copy of any recipe.
 * - new id, isBuiltIn=false, updatedAt cleared
 * - provenance remembered: communityEntryId for community sources, copiedFromRecipeId for built-in sources
 */
export function copyRecipeToMine(source: BrewRecipe, options: CopyRecipeOptions): BrewRecipe {
  const name = (options.name ?? source.name).trim() || source.name;
  const copy: BrewRecipe = {
    ...source,
    id: options.id,
    name,
    isBuiltIn: false,
    updatedAt: undefined,
    communityEntryId: undefined,
    copiedFromRecipeId: undefined,
  };

  if (options.communityEntryId) {
    copy.communityEntryId = options.communityEntryId;
  } else if (source.isBuiltIn) {
    copy.copiedFromRecipeId = source.id;
  } else if (source.communityEntryId) {
    copy.communityEntryId = source.communityEntryId;
  } else if (source.copiedFromRecipeId) {
    copy.copiedFromRecipeId = source.copiedFromRecipeId;
  }

  return copy;
}

/** Generate a unique custom name for a copy, e.g. "Name (copy)", "Name (copy 2)". */
export function uniqueCopyName(sourceName: string, recipes: BrewRecipe[], suffix = 'copy'): string {
  const base = sourceName.trim();
  let candidate = `${base} (${suffix})`;
  let counter = 2;
  while (hasRecipeWithName(candidate, recipes)) {
    candidate = `${base} (${suffix} ${counter})`;
    counter += 1;
  }
  return candidate;
}

/**
 * Whether adding a copy would create a duplicate.
 * - community sources: blocked if a custom copy from the same community entry already exists, or name collides
 * - built-in sources: name must differ from the built-in name and not collide with any existing recipe
 */
export function isRecipeCopyDuplicate(params: {
  source: BrewRecipe;
  name: string;
  recipes: BrewRecipe[];
  communityEntryId?: string;
}): boolean {
  const { source, name, recipes, communityEntryId } = params;
  if (hasRecipeWithName(name, recipes)) return true;
  if (source.isBuiltIn && normalizeRecipeName(name) === normalizeRecipeName(source.name)) return true;
  if (communityEntryId && hasCommunityCopy(communityEntryId, recipes)) return true;
  return false;
}
