import type { BrewLogEntry, BrewRecipe, CoffeeBean, Grinder } from '../domain/types';

export interface BrewRepository {
  getAll(): Promise<BrewLogEntry[]>;
  getById(id: string): Promise<BrewLogEntry | undefined>;
  save(entry: BrewLogEntry): Promise<void>;
  delete(id: string): Promise<void>;
}

export interface CoffeeRepository {
  getAll(): Promise<CoffeeBean[]>;
  getById(id: string): Promise<CoffeeBean | undefined>;
  save(bean: CoffeeBean): Promise<void>;
  delete(id: string): Promise<void>;
}

export interface GrinderRepository {
  getAll(): Promise<Grinder[]>;
  getById(id: string): Promise<Grinder | undefined>;
  save(grinder: Grinder): Promise<void>;
  delete(id: string): Promise<void>;
}

export interface RecipeRepository {
  getAll(): Promise<BrewRecipe[]>;
  getById(id: string): Promise<BrewRecipe | undefined>;
  save(recipe: BrewRecipe): Promise<void>;
  delete(id: string): Promise<void>;
}

export interface AppRepositories {
  brews: BrewRepository;
  coffees: CoffeeRepository;
  grinders: GrinderRepository;
  recipes: RecipeRepository;
}