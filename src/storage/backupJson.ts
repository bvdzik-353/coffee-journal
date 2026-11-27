import type { BrewLogEntry, BrewRecipe, CoffeeBean, Grinder } from '../domain/types';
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

export async function importBackupJson(
  repos: AppRepositories,
  rawJson: string
): Promise<{ importedBrews: number; importedCoffees: number; importedGrinders: number; importedRecipes: number }> {
  const parsed = JSON.parse(rawJson) as Partial<BackupPayload>;
  if (parsed.version !== 1) {
    throw new Error('Unsupported backup file version.');
  }

  const brews = Array.isArray(parsed.brews) ? parsed.brews : [];
  const coffees = Array.isArray(parsed.coffees) ? parsed.coffees : [];
  const grinders = Array.isArray(parsed.grinders) ? parsed.grinders : [];
  const recipes = Array.isArray(parsed.recipes) ? parsed.recipes : [];

  await Promise.all([
    ...brews.map((item) => repos.brews.save(item)),
    ...coffees.map((item) => repos.coffees.save(item)),
    ...grinders.map((item) => repos.grinders.save(item)),
    ...recipes.map((item) => repos.recipes.save(item)),
  ]);

  return {
    importedBrews: brews.length,
    importedCoffees: coffees.length,
    importedGrinders: grinders.length,
    importedRecipes: recipes.length,
  };
}