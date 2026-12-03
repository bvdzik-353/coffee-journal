import type { CoffeeBean, RoastLevel } from './types';
import type { CommunityCatalogEntry } from './communityCatalog';

export const ROAST_LEVEL_OPTIONS: ReadonlyArray<{ value: RoastLevel; label: string }> = [
  { value: 'light', label: 'Light' },
  { value: 'medium-light', label: 'Medium-Light' },
  { value: 'medium', label: 'Medium' },
  { value: 'medium-dark', label: 'Medium-Dark' },
  { value: 'dark', label: 'Dark' },
];

export function formatRoastLevel(level?: RoastLevel): string | undefined {
  return ROAST_LEVEL_OPTIONS.find((option) => option.value === level)?.label;
}

function hasValue(value: string | undefined): boolean {
  return typeof value === 'string' && value.trim().length > 0;
}

export function normalizeStringList(value: unknown): string[] {
  const values = typeof value === 'string' ? [value] : Array.isArray(value) ? value : [];
  return values
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter(Boolean);
}

export function normalizeCoffeeBean(bean: CoffeeBean): CoffeeBean {
  const variety = normalizeStringList(bean.variety);
  const region = normalizeStringList(bean.region);
  return {
    ...bean,
    variety: variety.length > 0 ? variety : undefined,
    region: region.length > 0 ? region : undefined,
  };
}

/**
 * Fields that must be filled before a coffee bean can be submitted to the
 * public community catalog. A literal "-" is accepted for values that are
 * not known, so it counts as filled.
 */
export function getCoffeeBeanCommunityMissingFields(bean: CoffeeBean): string[] {
  const missing: string[] = [];
  if (!hasValue(bean.name)) missing.push('Coffee Name');
  if (!hasValue(bean.roaster)) missing.push('Roaster');
  if (!bean.roastLevel) missing.push('Roast Level');
  if (!hasValue(bean.process)) missing.push('Process');
  if (!bean.variety?.some(hasValue)) missing.push('Variety');
  if (!hasValue(bean.country)) missing.push('Country');
  if (!bean.region?.some(hasValue)) missing.push('Region');
  if (!bean.tastingNotes.some((note) => hasValue(note))) missing.push('Tasting Notes');
  return missing;
}

/**
 * Builds the public community payload. Personal notes are intentionally
 * excluded, and unknown values are kept as the literal "-".
 */
export function toCommunityCoffeeBeanPayload(bean: CoffeeBean): Record<string, unknown> {
  return {
    name: bean.name.trim(),
    roaster: bean.roaster?.trim() || undefined,
    roast_level: bean.roastLevel,
    process: bean.process?.trim() || undefined,
    variety: normalizeStringList(bean.variety),
    country: bean.country?.trim() || undefined,
    region: normalizeStringList(bean.region),
    tasting_notes: bean.tastingNotes.map((note) => note.trim()).filter(Boolean),
    source_url: bean.sourceUrl?.trim() || undefined,
  };
}

function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

function toRoastLevel(value: unknown): RoastLevel | undefined {
  return ROAST_LEVEL_OPTIONS.some((option) => option.value === value) ? (value as RoastLevel) : undefined;
}

/**
 * Builds a local CoffeeBean copy from an approved community `coffee_bean`
 * catalog entry. A fresh id is supplied by the caller; personal notes are
 * never carried over; `communityEntryId` records where the copy came from.
 */
export function toLocalCoffeeBeanFromCommunity(
  entry: CommunityCatalogEntry,
  id: string,
  createdAt: string
): CoffeeBean {
  const payload = entry.payload;
  const name = optionalString(payload.name) ?? '';
  const rawTastingNotes = Array.isArray(payload.tasting_notes) ? payload.tasting_notes : [];
  const tastingNotes = rawTastingNotes
    .filter((note): note is string => typeof note === 'string')
    .map((note) => note.trim())
    .filter(Boolean);

  return {
    id,
    name,
    roaster: optionalString(payload.roaster),
    roastLevel: toRoastLevel(payload.roast_level),
    process: optionalString(payload.process),
    variety: normalizeStringList(payload.variety),
    country: optionalString(payload.country),
    region: normalizeStringList(payload.region),
    sourceUrl: optionalString(payload.source_url),
    tastingNotes,
    communityEntryId: entry.id,
    createdAt,
  };
}

function normalized(value: string | undefined): string {
  return (value ?? '').trim().toLowerCase();
}

/** True when a local bean and a community bean entry look like the same coffee (name + roaster). */
export function communityEntryMatchesBean(entry: CommunityCatalogEntry, bean: CoffeeBean): boolean {
  const name = typeof entry.payload.name === 'string' ? normalized(entry.payload.name) : '';
  if (!name) return false;
  if (normalized(bean.name) !== name) return false;
  const entryRoaster = typeof entry.payload.roaster === 'string' ? normalized(entry.payload.roaster) : '';
  return normalized(bean.roaster) === entryRoaster;
}

/**
 * True when the user has this community coffee in their own beans: either an
 * explicit copy (`communityEntryId`) or a matching locally saved bean.
 */
export function isCommunityBeanAdded(entry: CommunityCatalogEntry, coffees: CoffeeBean[]): boolean {
  return coffees.some((bean) => bean.communityEntryId === entry.id || communityEntryMatchesBean(entry, bean));
}
