import { useCallback, useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { CommunityCatalogEntry } from '../domain/communityCatalog';
import { getCommunityCoffeeAverage } from '../storage/communityCatalogRepository';

export interface UseCommunityCatalogResult {
  entries: CommunityCatalogEntry[];
  error: string;
  refresh: () => void;
  coffeeAverages: Record<string, number>;
}

export function useCommunityCatalog(client: SupabaseClient | null): UseCommunityCatalogResult {
  const [entries, setEntries] = useState<CommunityCatalogEntry[]>([]);
  const [error, setError] = useState('');
  const [coffeeAverages, setCoffeeAverages] = useState<Record<string, number>>({});

  const refresh = useCallback(() => {
    if (!client) return;
    void client
      .from('community_catalog_entries')
      .select('id,kind,payload,created_at,updated_at')
      .order('kind')
      .order('created_at')
      .then(async ({ data, error: err }) => {
        if (err) {
          setError(err.message);
          return;
        }
        const nextEntries = (data ?? []) as CommunityCatalogEntry[];
        setEntries(nextEntries);
        setError('');
        const averages: Record<string, number> = {};
        const coffeeEntries = nextEntries.filter((entry) => entry.kind === 'coffee_bean');
        await Promise.all(
          coffeeEntries.map(async (entry) => {
            averages[entry.id] = (await getCommunityCoffeeAverage(client, entry.id)) ?? 0;
          })
        );
        setCoffeeAverages(averages);
      });
  }, [client]);

  useEffect(() => {
    if (!client) return;
    refresh();
    const handleCatalogUpdate = () => refresh();
    window.addEventListener('coffee-journal-community-updated', handleCatalogUpdate);
    return () => {
      window.removeEventListener('coffee-journal-community-updated', handleCatalogUpdate);
    };
  }, [client, refresh]);

  return { entries, error, refresh, coffeeAverages };
}
