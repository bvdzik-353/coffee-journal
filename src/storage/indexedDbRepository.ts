import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { DEFAULT_RECIPES } from '../domain/v60Recipes';
import { normalizeCoffeeBean } from '../domain/coffeeBean';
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
  syncQueue: { key: string; value: SyncQueueItem; indexes: { 'by-user': string } };
  syncMetadata: { key: string; value: SyncMetadata; indexes: { 'by-user': string } };
}

type StoredBrewLogEntry = Omit<BrewLogEntry, 'grindSetting'> & {
  grindSetting?: number | string;
};

const DB_NAME = 'coffee-journal-db';
const DB_VERSION = 2;

export type SyncRecordType = 'brews' | 'coffees' | 'grinders' | 'recipes';

export interface SyncQueueItem {
  id: string;
  userId: string;
  recordType: SyncRecordType;
  recordId: string;
  operation: 'upsert' | 'delete';
  record?: BrewLogEntry | CoffeeBean | Grinder | BrewRecipe;
  queuedAt: string;
}

export interface SyncBaseline {
  key: string;
  userId: string;
  recordType: SyncRecordType;
  recordId: string;
  localUpdatedAt: string;
  remoteUpdatedAt: string;
}

interface MigrationState {
  key: string;
  userId: string;
  migrationComplete: boolean;
}

type SyncMetadata = SyncBaseline | MigrationState;

const dbPromises = new Map<string, Promise<IDBPDatabase<CoffeeJournalDB>>>();

function getDb(dbName = DB_NAME): Promise<IDBPDatabase<CoffeeJournalDB>> {
  let dbPromise = dbPromises.get(dbName);
  if (!dbPromise) {
    const opening = openDB<CoffeeJournalDB>(dbName, DB_VERSION, {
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
          db.createObjectStore('recipes', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('syncQueue')) {
          const store = db.createObjectStore('syncQueue', { keyPath: 'id' });
          store.createIndex('by-user', 'userId');
        }
        if (!db.objectStoreNames.contains('syncMetadata')) {
          const store = db.createObjectStore('syncMetadata', { keyPath: 'key' });
          store.createIndex('by-user', 'userId');
        }
      },
    });
    dbPromise = opening
      .then(async (db) => {
        // Built-in recipes are read-only and never synced, so reconcile them
        // on every open: upsert the current set and drop any built-in that is
        // no longer part of it. User-created recipes are never touched.
        const tx = db.transaction('recipes', 'readwrite');
        const store = tx.objectStore('recipes');
        const builtInIds = new Set(DEFAULT_RECIPES.map((recipe) => recipe.id));
        for (const recipe of DEFAULT_RECIPES) {
          await store.put(recipe);
        }
        const stored = await store.getAll();
        for (const recipe of stored) {
          if (recipe.isBuiltIn && !builtInIds.has(recipe.id)) {
            await store.delete(recipe.id);
          }
        }
        await tx.done;
        return db;
      })
      .catch((error: unknown) => {
        dbPromises.delete(dbName);
        throw error;
      });
    dbPromises.set(dbName, dbPromise);
  }
  return dbPromise;
}

function userDatabaseName(userId?: string): string {
  return userId ? `${DB_NAME}-user-${userId}` : DB_NAME;
}

function createSyncQueueItem(
  userId: string,
  recordType: SyncRecordType,
  recordId: string,
  operation: SyncQueueItem['operation'],
  record?: SyncQueueItem['record']
): SyncQueueItem;
function createSyncQueueItem(
  userId: undefined,
  recordType: SyncRecordType,
  recordId: string,
  operation: SyncQueueItem['operation'],
  record?: SyncQueueItem['record']
): undefined;
function createSyncQueueItem(
  userId: string | undefined,
  recordType: SyncRecordType,
  recordId: string,
  operation: SyncQueueItem['operation'],
  record?: SyncQueueItem['record']
): SyncQueueItem | undefined {
  if (!userId) return undefined;
  return {
    id: crypto.randomUUID(),
    userId,
    recordType,
    recordId,
    operation,
    record,
    queuedAt: new Date().toISOString(),
  };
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
  private readonly dbName: string;
  private readonly userId?: string;

  constructor(dbName: string, userId?: string) {
    this.dbName = dbName;
    this.userId = userId;
  }

  async getAll(): Promise<BrewLogEntry[]> {
    const db = await getDb(this.dbName);
    const items = (await db.getAll('brews')).map(normalizeBrewEntry);
    return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  async getById(id: string): Promise<BrewLogEntry | undefined> {
    const item = await (await getDb(this.dbName)).get('brews', id);
    return item ? normalizeBrewEntry(item) : undefined;
  }
  async save(entry: BrewLogEntry): Promise<void> {
    const db = await getDb(this.dbName);
    const record = { ...entry, updatedAt: new Date().toISOString() };
    if (this.userId) {
      const tx = db.transaction(['brews', 'syncQueue'], 'readwrite');
      await tx.objectStore('brews').put(record);
      await tx.objectStore('syncQueue').put(createSyncQueueItem(this.userId, 'brews', entry.id, 'upsert', record));
      await tx.done;
      return;
    }
    await db.put('brews', record);
  }
  async delete(id: string): Promise<void> {
    const db = await getDb(this.dbName);
    if (this.userId) {
      const tx = db.transaction(['brews', 'syncQueue'], 'readwrite');
      await tx.objectStore('brews').delete(id);
      await tx.objectStore('syncQueue').put(createSyncQueueItem(this.userId, 'brews', id, 'delete'));
      await tx.done;
      return;
    }
    await db.delete('brews', id);
  }
}

class IndexedDbCoffeeRepository implements CoffeeRepository {
  private readonly dbName: string;
  private readonly userId?: string;

  constructor(dbName: string, userId?: string) {
    this.dbName = dbName;
    this.userId = userId;
  }

  async getAll(): Promise<CoffeeBean[]> {
    const db = await getDb(this.dbName);
    const items = await db.getAll('coffees');
    return items.map(normalizeCoffeeBean).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  async getById(id: string): Promise<CoffeeBean | undefined> {
    const bean = await (await getDb(this.dbName)).get('coffees', id);
    return bean ? normalizeCoffeeBean(bean) : undefined;
  }
  async save(bean: CoffeeBean): Promise<void> {
    const db = await getDb(this.dbName);
    const record = { ...normalizeCoffeeBean(bean), updatedAt: new Date().toISOString() };
    if (this.userId) {
      const tx = db.transaction(['coffees', 'syncQueue'], 'readwrite');
      await tx.objectStore('coffees').put(record);
      await tx.objectStore('syncQueue').put(createSyncQueueItem(this.userId, 'coffees', bean.id, 'upsert', record));
      await tx.done;
      return;
    }
    await db.put('coffees', record);
  }
  async delete(id: string): Promise<void> {
    const db = await getDb(this.dbName);
    if (this.userId) {
      const tx = db.transaction(['coffees', 'syncQueue'], 'readwrite');
      await tx.objectStore('coffees').delete(id);
      await tx.objectStore('syncQueue').put(createSyncQueueItem(this.userId, 'coffees', id, 'delete'));
      await tx.done;
      return;
    }
    await db.delete('coffees', id);
  }
}

class IndexedDbGrinderRepository implements GrinderRepository {
  private readonly dbName: string;
  private readonly userId?: string;

  constructor(dbName: string, userId?: string) {
    this.dbName = dbName;
    this.userId = userId;
  }

  async getAll(): Promise<Grinder[]> {
    const db = await getDb(this.dbName);
    const items = await db.getAll('grinders');
    return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  async getById(id: string): Promise<Grinder | undefined> {
    return (await getDb(this.dbName)).get('grinders', id);
  }
  async save(grinder: Grinder): Promise<void> {
    const db = await getDb(this.dbName);
    const record = { ...grinder, updatedAt: new Date().toISOString() };
    if (this.userId) {
      const tx = db.transaction(['grinders', 'syncQueue'], 'readwrite');
      await tx.objectStore('grinders').put(record);
      await tx.objectStore('syncQueue').put(createSyncQueueItem(this.userId, 'grinders', grinder.id, 'upsert', record));
      await tx.done;
      return;
    }
    await db.put('grinders', record);
  }
  async delete(id: string): Promise<void> {
    const db = await getDb(this.dbName);
    if (this.userId) {
      const tx = db.transaction(['grinders', 'syncQueue'], 'readwrite');
      await tx.objectStore('grinders').delete(id);
      await tx.objectStore('syncQueue').put(createSyncQueueItem(this.userId, 'grinders', id, 'delete'));
      await tx.done;
      return;
    }
    await db.delete('grinders', id);
  }
}

class IndexedDbRecipeRepository implements RecipeRepository {
  private readonly dbName: string;
  private readonly userId?: string;

  constructor(dbName: string, userId?: string) {
    this.dbName = dbName;
    this.userId = userId;
  }

  async getAll(): Promise<BrewRecipe[]> {
    const db = await getDb(this.dbName);
    return await db.getAll('recipes');
  }
  async getById(id: string): Promise<BrewRecipe | undefined> {
    return (await getDb(this.dbName)).get('recipes', id);
  }
  async save(recipe: BrewRecipe): Promise<void> {
    const db = await getDb(this.dbName);
    const record = { ...recipe, updatedAt: new Date().toISOString() };
    if (this.userId && !recipe.isBuiltIn) {
      const tx = db.transaction(['recipes', 'syncQueue'], 'readwrite');
      await tx.objectStore('recipes').put(record);
      await tx.objectStore('syncQueue').put(createSyncQueueItem(this.userId, 'recipes', recipe.id, 'upsert', record));
      await tx.done;
      return;
    }
    await db.put('recipes', record);
  }
  async delete(id: string): Promise<void> {
    const db = await getDb(this.dbName);
    const existing = await db.get('recipes', id);
    const isBuiltIn = Boolean(existing?.isBuiltIn);
    if (this.userId && !isBuiltIn) {
      const tx = db.transaction(['recipes', 'syncQueue'], 'readwrite');
      await tx.objectStore('recipes').delete(id);
      await tx.objectStore('syncQueue').put(createSyncQueueItem(this.userId, 'recipes', id, 'delete'));
      await tx.done;
      return;
    }
    await db.delete('recipes', id);
  }
}

export function createLocalRepositories(userId?: string): AppRepositories {
  const dbName = userDatabaseName(userId);
  return {
    brews: new IndexedDbBrewRepository(dbName, userId),
    coffees: new IndexedDbCoffeeRepository(dbName, userId),
    grinders: new IndexedDbGrinderRepository(dbName, userId),
    recipes: new IndexedDbRecipeRepository(dbName, userId),
  };
}

export async function getSyncQueue(userId: string): Promise<SyncQueueItem[]> {
  const db = await getDb(userDatabaseName(userId));
  return (await db.getAllFromIndex('syncQueue', 'by-user', userId))
    .map((item) => item.recordType === 'coffees' && item.record && 'tastingNotes' in item.record
      ? { ...item, record: normalizeCoffeeBean(item.record) }
      : item)
    .sort((a, b) => a.queuedAt.localeCompare(b.queuedAt));
}

export async function clearSyncQueue(userId: string, ids: string[]): Promise<void> {
  const db = await getDb(userDatabaseName(userId));
  const tx = db.transaction('syncQueue', 'readwrite');
  await Promise.all(ids.map((id) => tx.store.delete(id)));
  await tx.done;
}

export async function applySyncedRecord(
  userId: string,
  recordType: SyncRecordType,
  recordId: string,
  record: SyncQueueItem['record'],
  deleted: boolean
): Promise<void> {
  const db = await getDb(userDatabaseName(userId));
  if (deleted) {
    await db.delete(recordType, recordId);
  } else if (record) {
    switch (recordType) {
      case 'brews':
        if (!('coffeeGrams' in record)) throw new Error('Invalid synced brew record.');
        await db.put('brews', record);
        break;
      case 'coffees':
        if (!('tastingNotes' in record)) throw new Error('Invalid synced coffee record.');
        await db.put('coffees', normalizeCoffeeBean(record));
        break;
      case 'grinders':
        if (!('type' in record) || !('createdAt' in record)) throw new Error('Invalid synced grinder record.');
        await db.put('grinders', record);
        break;
      case 'recipes':
        if (!('steps' in record) || !('isBuiltIn' in record)) throw new Error('Invalid synced recipe record.');
        await db.put('recipes', record);
        break;
    }
  }
}

export async function getSyncBaselines(userId: string): Promise<SyncBaseline[]> {
  const db = await getDb(userDatabaseName(userId));
  const items = await db.getAllFromIndex('syncMetadata', 'by-user', userId);
  return items.filter((item): item is SyncBaseline => 'recordType' in item);
}

export async function saveSyncBaselines(baselines: SyncBaseline[]): Promise<void> {
  if (baselines.length === 0) return;
  const db = await getDb(userDatabaseName(baselines[0].userId));
  const tx = db.transaction('syncMetadata', 'readwrite');
  await Promise.all(baselines.map((baseline) => tx.store.put(baseline)));
  await tx.done;
}

export async function getMigrationComplete(userId: string): Promise<boolean> {
  const db = await getDb(userDatabaseName(userId));
  const state = await db.get('syncMetadata', `migration:${userId}`);
  return Boolean(state && 'migrationComplete' in state && state.migrationComplete);
}

export async function setMigrationComplete(userId: string): Promise<void> {
  const db = await getDb(userDatabaseName(userId));
  await db.put('syncMetadata', { key: `migration:${userId}`, userId, migrationComplete: true });
}