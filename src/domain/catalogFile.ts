import { maxCatalog, catalogHandoff } from './catalogIntake';
import { tableFromBytes } from './sheetBytes';
export const catalogFileLimit = 2 * 1024 * 1024;
const labels = [
  ['title', 'название', 'name', 'наименование'],
  ['area', 'район', 'district', 'марина', 'marina'],
  ['description', 'описание', 'details'],
];
export async function catalogSheet(bytes: ArrayBuffer, service: boolean) {
  if (!bytes.byteLength || bytes.byteLength > catalogFileLimit)
    throw Error('size');
  const [header, ...rows] = await tableFromBytes(bytes);
  if (!header || !rows.length || rows.length > 12) throw Error('rows');
  const columns = labels.map((names) => {
    const matches = header
      .map((c, i) => (names.includes(c.trim().toLowerCase()) ? i : -1))
      .filter((i) => i >= 0);
    if (matches.length > 1) throw Error('duplicate column');
    return matches[0] ?? -1;
  });
  if (columns[0] < 0) throw Error('title');
  const text = rows
    .map((row) => {
      if (row.length > header.length) throw Error('extra cell');
      return columns
        .map((i, n) => {
          const cell = (row[i] || '').replace(/[\r\n]+/g, ' ').trim();
          return cell ? ['Title', 'Area', 'Description'][n] + ': ' + cell : '';
        })
        .filter(Boolean)
        .join('\n');
    })
    .join('\n---\n');
  if (
    text.length > maxCatalog ||
    catalogHandoff(text, undefined, service).length !== rows.length
  )
    throw Error('invalid');
  return text;
}
