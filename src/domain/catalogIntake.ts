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
  const rows =
    values === undefined
      ? source.split(/^---\s*$/m).map(localRentalDraft)
      : values;
  if (!Array.isArray(rows) || !rows.length || rows.length > 12) return [];
  const result: Excerpt[] = [];
  for (const value of rows) {
    const d = rentalDraft(source, value, maxCatalog);
    if (
      !d?.title ||
      result.some((r) => r.title === d.title) ||
      Object.values(d).some((v) => /^[=+@-]/.test(v))
    )
      return [];
    result.push(d);
  }
  return result;
}
export function catalogCsv(mode: 'service' | 'experience', rows: Excerpt[]) {
  const quote = (s = '') => '"' + s.replaceAll('"', '""') + '"';
  return rows
    .map((d) =>
      (mode === 'service'
        ? [d.title, '', '', '', d.description]
        : [d.title, '', '', d.area, '', '', '', '', d.description]
      )
        .map(quote)
        .join(','),
    )
    .join('\n');
}
