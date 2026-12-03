import type { SupabaseClient } from '@supabase/supabase-js';
import type { BrewLogEntry, BrewRecipe, CoffeeBean, Grinder } from '../domain/types';
import { normalizeCoffeeBean } from '../domain/coffeeBean';
import type { AppRepositories } from './repositories';
import {
  applySyncedRecord,
  clearSyncQueue,
  getSyncBaselines,
  getSyncQueue,
  saveSyncBaselines,
  type SyncBaseline,
  type SyncQueueItem,
  type SyncRecordType,
} from './indexedDbRepository';

interface RemoteRecord {
  record_type: SyncRecordType;
  record_id: string;
  record: SyncQueueItem['record'] | null;
  deleted: boolean;
  updated_at: string;
}

export interface SyncConflict {
  key: string;
  recordType: SyncRecordType;
  recordId: string;
}

export interface SyncResult {
  conflicts: SyncConflict[];
  uploaded: number;
  downloaded: number;
  deleted: number;
}

type SyncResolution = 'local' | 'remote';

type LocalRecord = BrewLogEntry | CoffeeBean | Grinder | BrewRecipe;
type LocalRecordEntry =
  | { type: 'brews'; record: BrewLogEntry }
  | { type: 'coffees'; record: CoffeeBean }
  | { type: 'grinders'; record: Grinder }
  | { type: 'recipes'; record: BrewRecipe };

function makeKey(recordType: SyncRecordType, recordId: string): string {
  return `${recordType}:${recordId}`;
}

function updatedAt(record: LocalRecord | undefined): string | undefined {
  if (!record) return undefined;
  return record.updatedAt ?? ('createdAt' in record ? record.createdAt : '');
}

function canonicalize(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalize).join(',')}]`;
  if (typeof value !== 'object' || value === null) return JSON.stringify(value);
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record).filter((key) => key !== 'updatedAt').sort()
    .map((key) => `${JSON.stringify(key)}:${canonicalize(record[key])}`).join(',')}}`;
}

function recordsEqual(left: LocalRecord | undefined, right: LocalRecord | null | undefined): boolean {
  if (!left || !right) return left === right;
  return canonicalize(left) === canonicalize(right);
}

async function getLocalRecords(repos: AppRepositories): Promise<Map<string, LocalRecordEntry>> {
  const [brews, coffees, grinders, recipes] = await Promise.all([
    repos.brews.getAll(),
    repos.coffees.getAll(),
    repos.grinders.getAll(),
    repos.recipes.getAll(),
  ]);
  const result = new Map<string, LocalRecordEntry>();
  for (const record of brews) result.set(makeKey('brews', record.id), { type: 'brews', record });
  for (const record of coffees) result.set(makeKey('coffees', record.id), { type: 'coffees', record });
  for (const record of grinders) result.set(makeKey('grinders', record.id), { type: 'grinders', record });
  for (const record of recipes.filter((recipe) => !recipe.isBuiltIn)) {
    result.set(makeKey('recipes', record.id), { type: 'recipes', record });
  }
  return result;
}

async function upsertRemote(
  client: SupabaseClient,
  userId: string,
  type: SyncRecordType,
  recordId: string,
  record: LocalRecord | undefined,
  deleted: boolean
): Promise<RemoteRecord> {
  const { data, error } = await client
    .from('user_records')
    .upsert(
      {
        user_id: userId,
        record_type: type,
        record_id: recordId,
        record: deleted ? null : record,
        deleted,
      },
      { onConflict: 'user_id,record_type,record_id' }
    )
    .select('record_type,record_id,record,deleted,updated_at')
    .single();
  if (error) throw error;
  return data as RemoteRecord;
}

export async function syncUserRecords(
  client: SupabaseClient,
  userId: string,
  repos: AppRepositories,
  resolution?: SyncResolution
): Promise<SyncResult> {
  const [{ data, error }, queue, baselines, localRecords] = await Promise.all([
    client
      .from('user_records')
      .select('record_type,record_id,record,deleted,updated_at')
      .eq('user_id', userId)
      .returns<RemoteRecord[]>(),
    getSyncQueue(userId),
    getSyncBaselines(userId),
    getLocalRecords(repos),
  ]);
  if (error) throw error;

  const remoteRecords = (data ?? []).map((record) => {
    if (record.record_type !== 'coffees' || !record.record || !('tastingNotes' in record.record)) return record;
    return { ...record, record: normalizeCoffeeBean(record.record) };
  });
  const remoteByKey = new Map(remoteRecords.map((record) => [makeKey(record.record_type, record.record_id), record]));
  const baselineByKey = new Map(baselines.map((baseline) => [makeKey(baseline.recordType, baseline.recordId), baseline]));
  const queuedByKey = new Map<string, SyncQueueItem[]>();
  for (const item of queue) {
    const key = makeKey(item.recordType, item.recordId);
    queuedByKey.set(key, [...(queuedByKey.get(key) ?? []), item]);
  }

  const keys = new Set([...localRecords.keys(), ...remoteByKey.keys(), ...queuedByKey.keys()]);
  const conflicts: SyncConflict[] = [];
  const newBaselines: SyncBaseline[] = [];
  const completedQueueIds: string[] = [];
  let uploaded = 0;
  let downloaded = 0;
  let deleted = 0;

  for (const key of keys) {
    const local = localRecords.get(key);
    const remote = remoteByKey.get(key);
    const baseline = baselineByKey.get(key);
    const pending = queuedByKey.get(key) ?? [];
    const latestChange = pending[pending.length - 1];
    const localRecord = latestChange?.operation === 'upsert'
      ? latestChange.record
      : local?.record;
    const localIsDeleted = latestChange?.operation === 'delete';
    const localVersion = localIsDeleted ? latestChange.queuedAt : updatedAt(localRecord);
    const localChanged = Boolean(latestChange) ||
      Boolean(baseline && localRecord && localVersion !== baseline.localUpdatedAt);
    const remoteChanged = Boolean(remote && baseline && remote.updated_at !== baseline.remoteUpdatedAt);
    const isConflict = Boolean(
      remote &&
      !recordsEqual(localRecord, remote.deleted ? undefined : remote.record ?? undefined) &&
      ((baseline && localChanged && remoteChanged) || (!baseline && localRecord && !localIsDeleted))
    );

    if (isConflict && !resolution) {
      conflicts.push({ key, recordType: local?.type ?? latestChange?.recordType ?? remote!.record_type, recordId: local?.record.id ?? latestChange?.recordId ?? remote!.record_id });
      continue;
    }

    const chooseLocal = isConflict ? resolution === 'local' : localChanged;
    if (chooseLocal && (latestChange || localRecord || localIsDeleted)) {
      const saved = await upsertRemote(client, userId, latestChange?.recordType ?? local!.type, latestChange?.recordId ?? local!.record.id, localRecord, localIsDeleted);
      if (localIsDeleted) deleted++;
      else uploaded++;
      if (!localIsDeleted && localRecord) {
        await applySyncedRecord(userId, latestChange?.recordType ?? local!.type, latestChange?.recordId ?? local!.record.id, localRecord, false);
      }
      newBaselines.push({
        key,
        userId,
        recordType: saved.record_type,
        recordId: saved.record_id,
        localUpdatedAt: localIsDeleted ? saved.updated_at : updatedAt(localRecord) ?? saved.updated_at,
        remoteUpdatedAt: saved.updated_at,
      });
      completedQueueIds.push(...pending.map((item) => item.id));
      continue;
    }

    if (remote) {
      const applyRemote = !local || isConflict || remoteChanged || !baseline;
      if (applyRemote) {
        await applySyncedRecord(userId, remote.record_type, remote.record_id, remote.record ?? undefined, remote.deleted);
        if (remote.deleted) deleted++;
        else downloaded++;
      }
      newBaselines.push({
        key,
        userId,
        recordType: remote.record_type,
        recordId: remote.record_id,
        localUpdatedAt: remote.deleted ? remote.updated_at : updatedAt(remote.record ?? undefined) ?? remote.updated_at,
        remoteUpdatedAt: remote.updated_at,
      });
      if (isConflict && resolution === 'remote') {
        completedQueueIds.push(...pending.map((item) => item.id));
      }
    } else if (local && !latestChange) {
      const saved = await upsertRemote(client, userId, local.type, local.record.id, local.record, false);
      uploaded++;
      newBaselines.push({
        key,
        userId,
        recordType: saved.record_type,
        recordId: saved.record_id,
        localUpdatedAt: updatedAt(local.record) ?? saved.updated_at,
        remoteUpdatedAt: saved.updated_at,
      });
    } else if (latestChange) {
      const saved = await upsertRemote(
        client,
        userId,
        latestChange.recordType,
        latestChange.recordId,
        latestChange.record,
        latestChange.operation === 'delete'
      );
      if (latestChange.operation === 'delete') deleted++;
      else uploaded++;
      newBaselines.push({
        key,
        userId,
        recordType: saved.record_type,
        recordId: saved.record_id,
        localUpdatedAt: latestChange.queuedAt,
        remoteUpdatedAt: saved.updated_at,
      });
      completedQueueIds.push(...pending.map((item) => item.id));
    }
  }

  if (conflicts.length === 0 || resolution) {
    await clearSyncQueue(userId, completedQueueIds);
  }
  await saveSyncBaselines(newBaselines);
  return { conflicts, uploaded, downloaded, deleted };
}

export async function getRecordCounts(repos: AppRepositories): Promise<Record<SyncRecordType, number>> {
  const [brews, coffees, grinders, recipes] = await Promise.all([
    repos.brews.getAll(),
    repos.coffees.getAll(),
    repos.grinders.getAll(),
    repos.recipes.getAll(),
  ]);
  return {
    brews: brews.length,
    coffees: coffees.length,
    grinders: grinders.length,
    recipes: recipes.filter((recipe) => !recipe.isBuiltIn).length,
  };
}

export async function getRemoteRecordCount(client: SupabaseClient, userId: string): Promise<number> {
  const { count, error } = await client
    .from('user_records')
    .select('record_id', { count: 'exact', head: true })
    .eq('user_id', userId)
    .eq('deleted', false);
  if (error) throw error;
  return count ?? 0;
}

export async function mergeLocalRecords(
  source: AppRepositories,
  destination: AppRepositories
): Promise<{ copied: number; skipped: number }> {
  const [sourceRecords, destinationRecords] = await Promise.all([
    getLocalRecords(source),
    getLocalRecords(destination),
  ]);
  let copied = 0;
  let skipped = 0;

  for (const [key, localEntry] of sourceRecords) {
    if (destinationRecords.has(key)) {
      skipped++;
      continue;
    }
    switch (localEntry.type) {
      case 'brews':
        await destination.brews.save(localEntry.record);
        break;
      case 'coffees':
        await destination.coffees.save(localEntry.record);
        break;
      case 'grinders':
        await destination.grinders.save(localEntry.record);
        break;
      case 'recipes':
        await destination.recipes.save(localEntry.record);
        break;
    }
    copied++;
  }

  return { copied, skipped };
}
