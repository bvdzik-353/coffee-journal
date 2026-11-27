import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import type { Grinder } from '../domain/types';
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
});
