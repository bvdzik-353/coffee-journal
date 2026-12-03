import { isBrewPhase, type BrewLogEntry, type BrewRecipe, type BrewStep, type CoffeeBean, type Grinder } from '../domain/types';
import { normalizeCoffeeBean } from '../domain/coffeeBean';
import { parseGrindSetting } from '../domain/grinders';
import type { AppRepositories } from './repositories';

export interface BackupPayload {
  version: 1;
  exportedAt: string;
  brews: BrewLogEntry[];
  coffees: CoffeeBean[];
  grinders: Grinder[];
  recipes: BrewRecipe[];
}

export async function exportBackupJson(repos: AppRepositories): Promise<string> {
  const [brews, coffees, grinders, recipes] = await Promise.all([
    repos.brews.getAll(),
    repos.coffees.getAll(),
    repos.grinders.getAll(),
    repos.recipes.getAll(),
  ]);

  const payload: BackupPayload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    brews,
    coffees,
    grinders,
    recipes: recipes.filter((r) => !r.isBuiltIn),
  };

  return JSON.stringify(payload, null, 2);
}

type LegacyBrewLogEntry = Omit<BrewLogEntry, 'grindSetting'> & {
  grindSetting?: number | string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isOptionalString(value: unknown): boolean {
  return value === undefined || typeof value === 'string';
}

function isOptionalStringList(value: unknown): boolean {
  return value === undefined ||
    typeof value === 'string' ||
    (Array.isArray(value) && value.every((item) => typeof item === 'string'));
}

function isOptionalFiniteNumber(value: unknown): boolean {
  return value === undefined || (typeof value === 'number' && Number.isFinite(value));
}

function isOptionalWaterTempRange(value: unknown): boolean {
  if (value === undefined) return true;
  if (!isRecord(value)) return false;
  const { min, max } = value;
  return (
    typeof min === 'number' &&
    Number.isFinite(min) &&
    typeof max === 'number' &&
    Number.isFinite(max) &&
    min >= 0 &&
    min <= max &&
    max <= 100
  );
}

function isBrewLogEntry(value: unknown): value is LegacyBrewLogEntry {
  if (!isRecord(value)) return false;
  const rating = value.rating;
  const validRating =
    rating === undefined ||
    (isRecord(rating) &&
      isOptionalFiniteNumber(rating.overall) &&
      isOptionalFiniteNumber(rating.body) &&
      isOptionalFiniteNumber(rating.acidity) &&
      (rating.notesMatched === undefined ||
        (Array.isArray(rating.notesMatched) && rating.notesMatched.every((note) => typeof note === 'string'))) &&
      isOptionalString(rating.comment));

  const validGrindSetting =
    value.grindSetting === undefined ||
    (typeof value.grindSetting === 'number' &&
      parseGrindSetting(String(value.grindSetting)) !== undefined) ||
    typeof value.grindSetting === 'string';

  return (
    typeof value.id === 'string' &&
    typeof value.createdAt === 'string' &&
    isOptionalString(value.coffeeId) &&
    isOptionalString(value.communityBeanId) &&
    isOptionalString(value.grinderId) &&
    isOptionalString(value.grinderPresetId) &&
    isOptionalString(value.grinderName) &&
    isOptionalString(value.grindSettingNote) &&
    validGrindSetting &&
    isOptionalString(value.recipeId) &&
    typeof value.coffeeGrams === 'number' &&
    Number.isFinite(value.coffeeGrams) &&
    typeof value.waterGrams === 'number' &&
    Number.isFinite(value.waterGrams) &&
    isOptionalFiniteNumber(value.totalTimeSec) &&
    isOptionalFiniteNumber(value.waterTempC) &&
    validRating
  );
}

function normalizeBrewLogEntry(entry: LegacyBrewLogEntry): BrewLogEntry {
  const { grindSetting, ...rest } = entry;
  if (typeof grindSetting === 'string') {
    return { ...rest, grindSettingNote: rest.grindSettingNote ?? grindSetting };
  }
  return { ...rest, grindSetting };
}

function isCoffeeBean(value: unknown): value is CoffeeBean {
  if (!isRecord(value)) return false;
  const roastLevels = ['light', 'medium-light', 'medium', 'medium-dark', 'dark'];
  const species = ['Arabica', 'Robusta', 'Liberica', 'Blend'];
  return (
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    isOptionalString(value.roaster) &&
    (value.roastLevel === undefined || roastLevels.includes(String(value.roastLevel))) &&
    isOptionalString(value.process) &&
    isOptionalStringList(value.variety) &&
    Array.isArray(value.tastingNotes) &&
    value.tastingNotes.every((note) => typeof note === 'string') &&
    (value.species === undefined || species.includes(String(value.species))) &&
    isOptionalString(value.country) &&
    isOptionalStringList(value.region) &&
    isOptionalString(value.sourceUrl) &&
    isOptionalString(value.personalNotes) &&
    isOptionalString(value.communityEntryId) &&
    typeof value.createdAt === 'string'
  );
}

function isGrinder(value: unknown): value is Grinder {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    isOptionalString(value.brand) &&
    isOptionalString(value.model) &&
    (value.type === 'hand' || value.type === 'electric') &&
    typeof value.createdAt === 'string'
  );
}

function isBrewStep(value: unknown): value is BrewStep {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.label === 'string' &&
    (value.phase === undefined || isBrewPhase(value.phase)) &&
    typeof value.durationSec === 'number' &&
    Number.isFinite(value.durationSec) &&
    value.durationSec >= 0 &&
    isOptionalFiniteNumber(value.pourDurationSec) &&
    typeof value.targetWaterGrams === 'number' &&
    Number.isFinite(value.targetWaterGrams) &&
    value.targetWaterGrams >= 0 &&
    isOptionalString(value.tip)
  );
}

function isBrewRecipe(value: unknown): value is BrewRecipe {
  if (!isRecord(value)) return false;
  const steps = value.steps;
  if (!Array.isArray(steps) || !steps.every(isBrewStep)) return false;
  let previousTarget = 0;
  for (const step of steps) {
    if (step.phase !== undefined) {
      const isRestPhase = step.phase === 'Wait' || step.phase === 'Drawdown';
      if (isRestPhase
        ? step.targetWaterGrams !== previousTarget
        : step.targetWaterGrams <= previousTarget) {
        return false;
      }
    }
    previousTarget = step.targetWaterGrams;
  }
  return (
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    isOptionalString(value.author) &&
    typeof value.method === 'string' &&
    value.method.length > 0 &&
    typeof value.isBuiltIn === 'boolean' &&
    typeof value.baseCoffeeGrams === 'number' &&
    Number.isFinite(value.baseCoffeeGrams) &&
    typeof value.baseWaterGrams === 'number' &&
    Number.isFinite(value.baseWaterGrams) &&
    isOptionalFiniteNumber(value.waterTempC) &&
    isOptionalWaterTempRange(value.waterTempRangeC) &&
    isOptionalString(value.communityEntryId) &&
    isOptionalString(value.copiedFromRecipeId)
  );
}

export async function importBackupJson(
  repos: AppRepositories,
  rawJson: string
): Promise<{ importedBrews: number; importedCoffees: number; importedGrinders: number; importedRecipes: number }> {
  const parsed: unknown = JSON.parse(rawJson);
  if (!isRecord(parsed) || parsed.version !== 1) {
    throw new Error('Unsupported backup file version.');
  }

  if (
    typeof parsed.exportedAt !== 'string' ||
    !Array.isArray(parsed.brews) ||
    !Array.isArray(parsed.coffees) ||
    !Array.isArray(parsed.grinders) ||
    !Array.isArray(parsed.recipes)
  ) {
    throw new Error('Backup file is missing required data.');
  }

  const brews = parsed.brews.filter(isBrewLogEntry);
  const coffees = parsed.coffees.filter(isCoffeeBean).map(normalizeCoffeeBean);
  const grinders = parsed.grinders.filter(isGrinder);
  const recipes = parsed.recipes.filter(isBrewRecipe);
  if (
    brews.length !== parsed.brews.length ||
    coffees.length !== parsed.coffees.length ||
    grinders.length !== parsed.grinders.length ||
    recipes.length !== parsed.recipes.length
  ) {
    throw new Error('Backup file contains invalid records.');
  }

  const normalizedBrews = brews.map(normalizeBrewLogEntry);
  const customRecipes = recipes.filter((recipe) => !recipe.isBuiltIn);

  await Promise.all([
    ...normalizedBrews.map((item) => repos.brews.save(item)),
    ...coffees.map((item) => repos.coffees.save(item)),
    ...grinders.map((item) => repos.grinders.save(item)),
    ...customRecipes.map((item) => repos.recipes.save(item)),
  ]);

  return {
    importedBrews: normalizedBrews.length,
    importedCoffees: coffees.length,
    importedGrinders: grinders.length,
    importedRecipes: customRecipes.length,
  };
}