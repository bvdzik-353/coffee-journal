import type { BrewMethodId } from './types';

export type CommunityCatalogKind = 'grinder' | 'brew_method' | 'coffee_bean';

export interface CommunityCatalogEntry {
  id: string;
  kind: CommunityCatalogKind;
  payload: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface CommunityCatalogSubmission {
  id: string;
  submitted_by: string;
  kind: CommunityCatalogKind;
  target_entry_id: string | null;
  payload: Record<string, unknown>;
  status: 'pending' | 'approved' | 'rejected';
  review_note: string | null;
  created_at: string;
  reviewed_at: string | null;
}

export interface SharedBrewMethod {
  id: BrewMethodId;
  name: string;
}

export interface SharedGrinder {
  id: string;
  brand: string;
  model: string;
  type: 'hand' | 'electric';
}

export interface SharedCoffeeBean {
  id: string;
  name: string;
  roaster?: string;
}

export function getCatalogEntryLabel(entry: CommunityCatalogEntry): string {
  if (entry.kind === 'grinder') {
    return [entry.payload.brand, entry.payload.model].filter((value) => typeof value === 'string').join(' ') || 'Unnamed grinder';
  }
  return typeof entry.payload.name === 'string' ? entry.payload.name : 'Unnamed catalog entry';
}
