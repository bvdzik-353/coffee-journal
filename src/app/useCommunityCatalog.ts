import { useCallback, useEffect, useState } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { CommunityCatalogEntry } from '../domain/communityCatalog';

export interface UseCommunityCatalogResult {
  entries: CommunityCatalogEntry[];
  error: string;
  refresh: () => void;
}

export function useCommunityCatalog(client: SupabaseClient | null): UseCommunityCatalogResult {
  const [entries, setEntries] = useState<CommunityCatalogEntry[]>([]);
  const [error, setError] = useState('');

  const refresh = useCallback(() => {
    if (!client) return;
    void client
      .from('community_catalog_entries')
      .select('id,kind,payload,created_at,updated_at')
      .order('kind')
      .order('created_at')
      .then(({ data, error: err }) => {
        if (err) {
          setError(err.message);
          return;
        }
        setEntries((data ?? []) as CommunityCatalogEntry[]);
        setError('');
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

  return { entries, error, refresh };
}
