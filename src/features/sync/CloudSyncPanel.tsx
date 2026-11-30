import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import type { AppRepositories } from '../../storage/repositories';
import {
  getRecordCounts,
  getRemoteRecordCount,
  mergeLocalRecords,
  syncUserRecords,
  type SyncConflict,
} from '../../storage/cloudSync';
import { getMigrationComplete, setMigrationComplete } from '../../storage/indexedDbRepository';
import { supabase } from '../../storage/supabaseClient';
import { SearchFilter } from '../../ui/SearchFilter';
import { matchesQuery } from '../../domain/textSearch';

interface CloudSyncPanelProps {
  user: User | null;
  guestRepositories: AppRepositories;
  accountRepositories: AppRepositories;
  onAfterSync: () => Promise<void>;
}

function countRecords(counts: Record<string, number>): number {
  return Object.values(counts).reduce((total, count) => total + count, 0);
}

export function CloudSyncPanel({
  user,
  guestRepositories,
  accountRepositories,
  onAfterSync,
}: CloudSyncPanelProps) {
  const [needsMigration, setNeedsMigration] = useState(false);
  const [localCount, setLocalCount] = useState(0);
  const [accountCount, setAccountCount] = useState(0);
  const [remoteCount, setRemoteCount] = useState(0);
  const [conflicts, setConflicts] = useState<SyncConflict[]>([]);
  const [isBusy, setIsBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [conflictQuery, setConflictQuery] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [checkedUserId, setCheckedUserId] = useState<string | null>(null);

  const filteredConflicts = conflicts.filter((conflict) =>
    matchesQuery(conflictQuery, conflict.key, conflict.recordType, conflict.recordId)
  );
  const syncInProgressRef = useRef(false);

  const runSync = useCallback(async (resolution?: 'local' | 'remote') => {
    if (!user || !supabase || syncInProgressRef.current) return;
    syncInProgressRef.current = true;
    setIsBusy(true);
    setErrorMessage('');
    try {
      const result = await syncUserRecords(supabase, user.id, accountRepositories, resolution);
      setConflicts(result.conflicts);
      if (result.conflicts.length === 0) {
        setStatusMessage(
          `Synced: ${result.uploaded} uploaded, ${result.downloaded} downloaded, ${result.deleted} deletions.`
        );
        await onAfterSync();
      } else {
        setStatusMessage('');
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Cloud sync failed.');
    } finally {
      syncInProgressRef.current = false;
      setIsBusy(false);
    }
  }, [accountRepositories, onAfterSync, user]);

  useEffect(() => {
    if (!user || !supabase) return;

    let cancelled = false;
    void (async () => {
      try {
        const complete = await getMigrationComplete(user.id);
        if (cancelled) return;
        if (complete) {
          setNeedsMigration(false);
          await runSync();
          return;
        }

        const [guestCounts, accountCounts, cloudCount] = await Promise.all([
          getRecordCounts(guestRepositories),
          getRecordCounts(accountRepositories),
          getRemoteRecordCount(supabase, user.id),
        ]);
        if (cancelled) return;
        setLocalCount(countRecords(guestCounts));
        setAccountCount(countRecords(accountCounts));
        setRemoteCount(cloudCount);
        setNeedsMigration(true);
      } catch (error) {
        if (!cancelled) {
          setErrorMessage(error instanceof Error ? error.message : 'Could not prepare account sync.');
        }
      } finally {
        if (!cancelled) setCheckedUserId(user.id);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [accountRepositories, guestRepositories, runSync, user]);

  useEffect(() => {
    if (!user || !supabase || needsMigration) return;

    const handleOnline = () => void runSync();
    const handleLocalChange = () => void runSync();
    window.addEventListener('online', handleOnline);
    window.addEventListener('coffee-journal-local-change', handleLocalChange);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('coffee-journal-local-change', handleLocalChange);
    };
  }, [needsMigration, runSync, user]);

  const handleMergeLocal = async () => {
    if (!user) return;
    setIsBusy(true);
    setErrorMessage('');
    try {
      const result = await mergeLocalRecords(guestRepositories, accountRepositories);
      await setMigrationComplete(user.id);
      setNeedsMigration(false);
      setStatusMessage(`Copied ${result.copied} records. Skipped ${result.skipped} IDs already on this account.`);
      await runSync();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not merge local data.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleKeepLocal = async () => {
    if (!user) return;
    setIsBusy(true);
    setErrorMessage('');
    try {
      await setMigrationComplete(user.id);
      setNeedsMigration(false);
      setStatusMessage('Local device data was kept separate from the account.');
      await runSync();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Could not initialize account sync.');
    } finally {
      setIsBusy(false);
    }
  };

  if (!user || !supabase) return null;
  if (checkedUserId !== user.id) {
    return <section className="card" role="status">Checking cloud sync state…</section>;
  }

  return (
    <section className="card" aria-labelledby="sync-title">
      <div id="sync-title" style={{ fontWeight: 700, marginBottom: '0.5rem' }}>Cloud sync</div>
      {needsMigration ? (
        <>
          <p style={{ margin: '0 0 0.65rem', color: 'var(--text-muted)' }}>
            Before sync starts, choose whether to merge this device's {localCount} local records with
            {` ${accountCount} `}cached and {remoteCount} cloud records. Existing device data is not deleted.
          </p>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button type="button" className="btn-primary" disabled={isBusy} onClick={() => void handleMergeLocal()}>
              {isBusy ? 'Preparing…' : 'Merge unique local records'}
            </button>
            <button type="button" className="btn-secondary" disabled={isBusy} onClick={() => void handleKeepLocal()}>
              Keep local data separate
            </button>
          </div>
          <p style={{ marginBottom: 0, fontSize: '0.85rem', color: 'var(--text-muted)' }}>
            Records with IDs already in the account are skipped, so this merge never overwrites account data. The original device data remains intact.
          </p>
        </>
      ) : (
        <>
          <p style={{ margin: '0 0 0.65rem', color: 'var(--text-muted)' }}>
            Offline changes stay on this device and will sync when a connection is available.
          </p>
          <button type="button" className="btn-secondary" disabled={isBusy} onClick={() => void runSync()}>
            {isBusy ? 'Syncing…' : 'Sync now'}
          </button>
        </>
      )}
      {conflicts.length > 0 && (
        <div role="alert" style={{ marginTop: '0.75rem' }}>
          <p style={{ margin: '0 0 0.5rem' }}>
            {conflicts.length} record(s) changed both here and in the account. Choose which version to keep for all listed conflicts.
          </p>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button type="button" className="btn-secondary" disabled={isBusy} onClick={() => void runSync('local')}>
              Keep this device's versions
            </button>
            <button type="button" className="btn-secondary" disabled={isBusy} onClick={() => void runSync('remote')}>
              Keep account versions
            </button>
          </div>
          <SearchFilter
            label="Search conflicts"
            placeholder="Search conflicts..."
            value={conflictQuery}
            onChange={setConflictQuery}
            resultCount={filteredConflicts.length}
            totalCount={conflicts.length}
          />
          <ul>
            {filteredConflicts.length === 0 ? (
              <li style={{ color: 'var(--text-muted)' }}>No matching conflicts.</li>
            ) : filteredConflicts.map((conflict) => (
              <li key={conflict.key}>{conflict.recordType}: {conflict.recordId}</li>
            ))}
          </ul>
        </div>
      )}
      {errorMessage && <p role="alert" style={{ color: 'var(--primary)' }}>{errorMessage}</p>}
      {statusMessage && !conflicts.length && <p role="status" style={{ color: 'var(--accent)' }}>{statusMessage}</p>}
    </section>
  );
}
