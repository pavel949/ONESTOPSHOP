import { catalogIdentity, privateCatalogText } from './catalogValidation';
import { localRentalDraft, rentalDraft } from './rentalIntake';
export type Excerpt = NonNullable<ReturnType<typeof rentalDraft>>;
export const maxCatalog = 12000;
export function publicCatalog(source: string) {
  return (
    source.trim() &&
    source.length <= maxCatalog &&
    !privateCatalogText(source)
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
  // A structured source must have one unambiguous value per labelled field.
  for (const block of blocks) {
    for (const label of [/^(?:Название|Title):/gim, /^(?:Район|Area):/gim, /^(?:Описание|Description):/gim]) {
      if ((block.match(label) || []).length > 1) return [];
    }
  }

  for (const value of rows) {
    const d = rentalDraft(source, value, maxCatalog);
    if (
      !d?.title ||
      d.title.length < 2 ||
      Object.values(d).some((v) => /^[=+@-]/.test(v))
    )
      return [];
    const key = catalogIdentity(d.title);
    if (key.length < 2) return [];
    if (titles.has(key)) return [];
    titles.add(key);
    if (values !== undefined && (blocks.length > 1 || /^(?:Название|Title):/im.test(source))) {
      const matches = [...unused].filter((block) => {
        if (!Object.values(d).every((field) => block.includes(field))) return false;
        const original = localRentalDraft(block);
        if (!/^(?:Название|Title):/im.test(block)) return true;
        return original?.title === d.title && original.area === d.area && original.description === d.description;
      });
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
