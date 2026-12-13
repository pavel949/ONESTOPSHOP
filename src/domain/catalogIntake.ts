import { localRentalDraft, rentalDraft } from './rentalIntake';
export type Excerpt = NonNullable<ReturnType<typeof rentalDraft>>;
export const maxCatalog = 12000;
export function publicCatalog(source: string) {
  return (
    source.trim() &&
    source.length <= maxCatalog &&
    !/(?:@|https?:\/\/|(?:\d[ .()-]*){9}|паспорт\s*[:№]|passport\s*(?:no\.?|number|:))/i.test(
      source,
    )
  );
}
export function catalogDrafts(source: string, values?: unknown): Excerpt[] {
  if (!publicCatalog(source)) return [];
  const blocks = source.split(/^[ \t]*---[ \t]*\r?$/m);
  const rows =
    values === undefined
      ? blocks.map((block) => {
          // Reject a missing separator instead of silently dropping a second offer.
          if ((block.match(/^(?:Название|Title):/gim) || []).length !== 1)
            return null;
          return localRentalDraft(block);
        })
      : values;
  if (!Array.isArray(rows) || !rows.length || rows.length > 12) return [];
  const result: Excerpt[] = [];
  const titles = new Set<string>();
  // Explicit separators define record boundaries even when Gemini reorders offers.
  const unused = new Set(blocks);
  if (blocks.length > 12) return [];

  for (const value of rows) {
    const d = rentalDraft(source, value, maxCatalog);
    if (
      !d?.title ||
      d.title.length < 2 ||
      Object.values(d).some((v) => /^[=+@-]/.test(v))
    )
      return [];
    const key = d.title.normalize('NFKC').toLowerCase().replace(/\s+/gu, ' ');
    if (titles.has(key)) return [];
    titles.add(key);
    if (values !== undefined && blocks.length > 1) {
      const matches = [...unused].filter((block) =>
        Object.values(d).every((field) => block.includes(field)),
      );
      if (matches.length !== 1) return [];
      unused.delete(matches[0]);
    }
    result.push(d);
  }
  return result;
}
export function catalogHandoff(
  source: string,
  entries: unknown,
  service: boolean,
) {
  const rows = catalogDrafts(source, entries);
  const count = source.split(/^[ \t]*---[ \t]*\r?$/m).length;
  if (count > 1 && rows.length !== count) return [];
  return rows.some(
    (d) => (d.description?.length || 0) > (service ? 1500 : 2000),
  )
    ? []
    : rows;
}
export function catalogCsv(
  mode: 'service' | 'experience',
  rows: Excerpt[],
  includeArea = false,
) {
  const quote = (s = '') => '"' + s.replaceAll('"', '""') + '"';
  return rows
    .map((d) =>
      (mode === 'service'
        ? [d.title, '', '', '', d.description, ...(includeArea ? [d.area] : [])]
        : [d.title, '', '', d.area, '', '', '', '', d.description]
      )
        .map(quote)
        .join(','),
    )
    .join('\n');
}
