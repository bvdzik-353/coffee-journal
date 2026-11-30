import type { CoffeeBean, RoastLevel } from './types';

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
  if (!hasValue(bean.variety)) missing.push('Variety');
  if (!hasValue(bean.country)) missing.push('Country');
  if (!hasValue(bean.region)) missing.push('Region');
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
    variety: bean.variety?.trim() || undefined,
    country: bean.country?.trim() || undefined,
    region: bean.region?.trim() || undefined,
    tasting_notes: bean.tastingNotes.map((note) => note.trim()).filter(Boolean),
    source_url: bean.sourceUrl?.trim() || undefined,
  };
}
