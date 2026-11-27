import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { DEFAULT_RECIPES } from '../domain/defaultRecipes';
import type { BrewLogEntry, BrewRecipe, CoffeeBean, Grinder } from '../domain/types';
import type {
  AppRepositories,
  BrewRepository,
  CoffeeRepository,
  GrinderRepository,
  RecipeRepository,
} from './repositories';

interface CoffeeJournalDB extends DBSchema {
  brews: { key: string; value: StoredBrewLogEntry };
  coffees: { key: string; value: CoffeeBean };
  grinders: { key: string; value: Grinder };
  recipes: { key: string; value: BrewRecipe };
}

type StoredBrewLogEntry = Omit<BrewLogEntry, 'grindSetting'> & {
  grindSetting?: number | string;
};

const DB_NAME = 'coffee-journal-db';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<CoffeeJournalDB>> | null = null;

function getDb(): Promise<IDBPDatabase<CoffeeJournalDB>> {
  if (!dbPromise) {
    const opening = openDB<CoffeeJournalDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('brews')) {
          db.createObjectStore('brews', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('coffees')) {
          db.createObjectStore('coffees', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('grinders')) {
          db.createObjectStore('grinders', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('recipes')) {
          const store = db.createObjectStore('recipes', { keyPath: 'id' });
          for (const recipe of DEFAULT_RECIPES) {
            store.put(recipe);
          }
        }
      },
    });
    dbPromise = opening.catch((error: unknown) => {
      dbPromise = null;
      throw error;
    });
  }
  return dbPromise;
}

function normalizeBrewEntry(entry: StoredBrewLogEntry): BrewLogEntry {
  const { grindSetting, ...rest } = entry;
  if (typeof grindSetting !== 'string') return { ...rest, grindSetting };
  return {
    ...rest,
    grindSettingNote: rest.grindSettingNote ?? grindSetting,
  };
}

class IndexedDbBrewRepository implements BrewRepository {
  async getAll(): Promise<BrewLogEntry[]> {
    const db = await getDb();
    const items = (await db.getAll('brews')).map(normalizeBrewEntry);
    return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  async getById(id: string): Promise<BrewLogEntry | undefined> {
    const item = await (await getDb()).get('brews', id);
    return item ? normalizeBrewEntry(item) : undefined;
  }
  async save(entry: BrewLogEntry): Promise<void> {
    await (await getDb()).put('brews', entry);
  }
  async delete(id: string): Promise<void> {
    await (await getDb()).delete('brews', id);
  }
}

class IndexedDbCoffeeRepository implements CoffeeRepository {
  async getAll(): Promise<CoffeeBean[]> {
    const db = await getDb();
    const items = await db.getAll('coffees');
    return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  async getById(id: string): Promise<CoffeeBean | undefined> {
    return (await getDb()).get('coffees', id);
  }
  async save(bean: CoffeeBean): Promise<void> {
    await (await getDb()).put('coffees', bean);
  }
  async delete(id: string): Promise<void> {
    await (await getDb()).delete('coffees', id);
  }
}

class IndexedDbGrinderRepository implements GrinderRepository {
  async getAll(): Promise<Grinder[]> {
    const db = await getDb();
    const items = await db.getAll('grinders');
    return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  async getById(id: string): Promise<Grinder | undefined> {
    return (await getDb()).get('grinders', id);
  }
  async save(grinder: Grinder): Promise<void> {
    await (await getDb()).put('grinders', grinder);
  }
  async delete(id: string): Promise<void> {
    await (await getDb()).delete('grinders', id);
  }
}

class IndexedDbRecipeRepository implements RecipeRepository {
  async getAll(): Promise<BrewRecipe[]> {
    const db = await getDb();
    const items = await db.getAll('recipes');
    if (items.length === 0) {
      for (const recipe of DEFAULT_RECIPES) {
        await db.put('recipes', recipe);
      }
      return DEFAULT_RECIPES;
    }
    return items;
  }
  async getById(id: string): Promise<BrewRecipe | undefined> {
    return (await getDb()).get('recipes', id);
  }
  async save(recipe: BrewRecipe): Promise<void> {
    await (await getDb()).put('recipes', recipe);
  }
  async delete(id: string): Promise<void> {
    await (await getDb()).delete('recipes', id);
  }
}

export function createLocalRepositories(): AppRepositories {
  return {
    brews: new IndexedDbBrewRepository(),
    coffees: new IndexedDbCoffeeRepository(),
    grinders: new IndexedDbGrinderRepository(),
    recipes: new IndexedDbRecipeRepository(),
  };
}