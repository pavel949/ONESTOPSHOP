import { parseDelimited } from './unitImport';
type Cell = string | number | boolean | Date | null | undefined;

const cellText = (c: Cell): string => {
  if (c === null || c === undefined) return '';
  if (c instanceof Date) return c.toISOString().slice(0, 10);
  return String(c).trim();
};

/** xlsx files are zip archives: "PK" magic. */
const isXlsx = (bytes: Uint8Array): boolean =>
  bytes.length > 3 && bytes[0] === 0x50 && bytes[1] === 0x4b;

/** Parses xlsx or csv bytes into a table of strings. The xlsx reader is loaded only when needed. */
export async function tableFromBytes(bytes: ArrayBuffer): Promise<string[][]> {
  const view = new Uint8Array(bytes);
  if (isXlsx(view)) {
    const { readSheet } =
      await import('read-excel-file/universal-single-thread');
    const rows = (await readSheet(bytes)) as Cell[][];
    return rows
      .map((r) => r.map(cellText))
      .filter((r) => r.some((c) => c !== ''));
  }
  return parseDelimited(new TextDecoder('utf-8').decode(bytes));
}
