/** Case- and diacritic-insensitive normalization for search matching (handles Polish diacritics). */
export function normalizeForSearch(value: string): string {
  // NFD splits letters from combining marks; strip the marks, lowercase.
  // Polish 'ł'/'Ł' does not decompose in Unicode, so map it explicitly.
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/ł/g, 'l');
}

/**
 * In-place list filter. Empty query matches everything. Whitespace-separated
 * tokens must each appear somewhere in the given fields (AND across tokens).
 */
export function matchesQuery(
  query: string,
  ...fields: Array<string | number | undefined | null>
): boolean {
  const tokens = normalizeForSearch(query.trim()).split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;
  const haystack = normalizeForSearch(
    fields
      .filter((field) => field !== undefined && field !== null)
      .map((field) => String(field))
      .join(' ')
  );
  return tokens.every((token) => haystack.includes(token));
}
