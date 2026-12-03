import 'fake-indexeddb/auto';
import { openDB } from 'idb';
import { describe, expect, it } from 'vitest';
import { DEFAULT_RECIPES } from '../domain/defaultRecipes';
import type { BrewRecipe, CoffeeBean, Grinder } from '../domain/types';
import {
  applySyncedRecord,
  createLocalRepositories,
  getSyncQueue,
} from './indexedDbRepository';

function grinder(id: string, model = 'Test Model'): Grinder {
  return {
    id,
    brand: 'Test Brand',
    model,
    name: `Test Brand ${model}`,
    type: 'hand',
    createdAt: '2026-01-01T00:00:00.000Z',
  };
}

describe('account-scoped IndexedDB repositories', () => {
  it('normalizes legacy scalar bean values when reading IndexedDB', async () => {
    const userId = crypto.randomUUID();
    const dbName = `coffee-journal-db-user-${userId}`;
    const repositories = createLocalRepositories(userId);
    await repositories.coffees.getAll();

    const raw = await openDB(dbName, 2);
    const legacyBean = {
      id: 'legacy-bean',
      name: 'Ethiopia',
      variety: '74110',
      region: 'Guji',
      tastingNotes: [],
      createdAt: '2026-01-01T00:00:00.000Z',
    };
    await raw.put('coffees', legacyBean);
    raw.close();

    expect(await repositories.coffees.getById(legacyBean.id)).toMatchObject({
      variety: ['74110'],
      region: ['Guji'],
    } satisfies Partial<CoffeeBean>);
  });

  it('isolates each account and queues local changes for sync', async () => {
    const userId = crypto.randomUUID();
    const otherUserId = crypto.randomUUID();
    const account = createLocalRepositories(userId);
    const otherAccount = createLocalRepositories(otherUserId);
    const record = grinder(crypto.randomUUID());

    await account.grinders.save(record);

    expect(await account.grinders.getById(record.id)).toMatchObject(record);
    expect(await otherAccount.grinders.getById(record.id)).toBeUndefined();
    expect(await getSyncQueue(userId)).toMatchObject([
      { recordType: 'grinders', recordId: record.id, operation: 'upsert', userId },
    ]);

    await account.grinders.delete(record.id);
    expect(await account.grinders.getById(record.id)).toBeUndefined();
    expect((await getSyncQueue(userId)).map((item) => item.operation)).toEqual(['upsert', 'delete']);
  });

  it('does not queue guest edits or remote-applied records', async () => {
    const userId = crypto.randomUUID();
    const guest = createLocalRepositories();
    const account = createLocalRepositories(userId);
    const guestRecord = grinder(crypto.randomUUID(), 'Guest Grinder');
    const remoteRecord = grinder(crypto.randomUUID(), 'Remote Grinder');

    await guest.grinders.save(guestRecord);
    await applySyncedRecord(userId, 'grinders', remoteRecord.id, remoteRecord, false);

    expect(await getSyncQueue(userId)).toEqual([]);
    expect(await account.grinders.getById(remoteRecord.id)).toMatchObject(remoteRecord);
  });

  it('replaces stale built-in recipes while keeping user recipes', async () => {
    const userId = crypto.randomUUID();
    const dbName = `coffee-journal-db-user-${userId}`;
    const staleRecipe: BrewRecipe = {
      id: 'builtin-stale-v60',
      name: 'Stale built-in',
      method: 'v60',
      isBuiltIn: true,
      baseCoffeeGrams: 15,
      baseWaterGrams: 250,
      steps: [{ id: 'step', label: 'Old step', durationSec: 30, targetWaterGrams: 250 }],
    };
    const customRecipe: BrewRecipe = {
      id: crypto.randomUUID(),
      name: 'My recipe',
      method: 'v60',
      isBuiltIn: false,
      baseCoffeeGrams: 15,
      baseWaterGrams: 250,
      steps: [{ id: 'step', label: 'Custom step', durationSec: 30, targetWaterGrams: 250 }],
    };

    const raw = await openDB(dbName, 1, {
      upgrade(db) {
        db.createObjectStore('recipes', { keyPath: 'id' });
      },
    });
    await raw.put('recipes', staleRecipe);
    await raw.put('recipes', customRecipe);
    raw.close();

    const repositories = createLocalRepositories(userId);
    const ids = (await repositories.recipes.getAll()).map((recipe) => recipe.id);

    expect(ids).not.toContain(staleRecipe.id);
    expect(ids).toContain(customRecipe.id);
    expect(ids).toEqual(expect.arrayContaining(DEFAULT_RECIPES.map((recipe) => recipe.id)));
  });
});
