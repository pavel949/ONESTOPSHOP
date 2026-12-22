import type { DealStage, PhysicalUnit, SaleOffer, Tenure, UnitOffer } from '../types';
import { bulkUnitId } from './bulkUnits';
import { canonicalUnitCode } from './unitRegistry';
import { dealHoldsUnit } from './deals';

/**
 * Unit availability import: a developer sends a sheet (xlsx / csv / Google Sheet), the admin maps its
 * columns once, sees exactly what would change, and applies it. Pure functions, no Firebase.
 *
 * Safety rules, enforced here and not in the UI:
 *  - nothing is ever deleted: units missing from the sheet are only reported;
 *  - a unit held by a live deal is never freed or sold to someone else by a sheet;
 *  - a new unit needs a code, and never overwrites a different one.
 */

export const IMPORT_MAX_ROWS = 2000;
export const IMPORT_FILE_MAX_ROWS = 10000;
/** Price moves above this share are flagged: usually a wrong column or a currency mix-up. */
const PRICE_JUMP_WARN = 0.25;

export type ImportField = 'code' | 'status' | 'price' | 'floor' | 'bedrooms' | 'bathrooms' | 'area' | 'view' | 'building';
export type ImportStatus = PhysicalUnit['status'];

export const IMPORT_FIELDS: ImportField[] = ['code', 'status', 'price', 'floor', 'bedrooms', 'bathrooms', 'area', 'view', 'building'];

export const IMPORT_FIELD_LABEL: Record<ImportField, string> = {
  code: 'Номер юнита',
  status: 'Статус',
  price: 'Цена',
  floor: 'Этаж',
  bedrooms: 'Спальни',
  bathrooms: 'Санузлы',
  area: 'Площадь, м²',
  view: 'Вид',
  building: 'Корпус',
};

/** field -> column index in the sheet (absent = not mapped). */
export type ColumnMapping = Partial<Record<ImportField, number>>;

const norm = (s: string): string => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

const HEADER_HINTS: Record<ImportField, string[]> = {
  code: ['code', 'unit', 'unit no', 'unit number', 'unit code', 'no', 'номер', 'юнит', 'квартира', 'кв', 'апартамент', 'лот', 'lot', 'room', 'villa', 'plot'],
  status: ['status', 'availability', 'available', 'sale status', 'статус', 'наличие', 'состояние'],
  price: ['price', 'sale price', 'selling price', 'list price', 'total price', 'usd', 'цена', 'стоимость', 'thb', 'price thb', 'price usd'],
  floor: ['floor', 'level', 'этаж', 'уровень'],
  bedrooms: ['bedrooms', 'bedroom', 'beds', 'br', 'bed', 'спальни', 'спален', 'комнат'],
  bathrooms: ['bathrooms', 'bathroom', 'baths', 'bath', 'санузлы', 'санузел', 'ванные'],
  area: ['area', 'size', 'sqm', 'sq m', 'm2', 'total area', 'площадь', 'метраж', 'кв м'],
  view: ['view', 'вид'],
  building: ['building', 'block', 'tower', 'корпус', 'здание', 'башня', 'блок'],
};

/** Guesses the mapping from header names. Exact header match beats partial; each column is used once. */
export function autoMapColumns(headers: string[]): ColumnMapping {
  const cleaned = headers.map(norm);
  const mapping: ColumnMapping = {};
  const used = new Set<number>();
  const assign = (field: ImportField, test: (h: string, hint: string) => boolean) => {
    if (mapping[field] !== undefined) return;
    for (const hint of HEADER_HINTS[field]) {
      const idx = cleaned.findIndex((h, i) => !used.has(i) && h !== '' && test(h, hint));
      if (idx >= 0) {
        mapping[field] = idx;
        used.add(idx);
        return;
      }
    }
  };
  for (const f of IMPORT_FIELDS) assign(f, (h, hint) => h === hint);
  for (const f of IMPORT_FIELDS) assign(f, (h, hint) => hint.length >= 4 && h.includes(hint));
  return mapping;
}

/** Minimal RFC-4180 parser; picks the delimiter (comma, semicolon, tab) from the header line. */
export function parseDelimited(text: string): string[][] {
  const src = text.replace(/^﻿/, '');
  const firstLine = src.split(/\r?\n/, 1)[0] ?? '';
  const count = (c: string) => firstLine.split(c).length - 1;
  const delim = [',', ';', '\t'].reduce((best, c) => (count(c) > count(best) ? c : best), ',');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delim) {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell.trim());
      cell = '';
      if (row.some((c) => c !== '')) rows.push(row);
      row = [];
    } else cell += ch;
  }
  if (quoted) throw new Error('unterminated_quote');
  row.push(cell.trim());
  if (row.some((c) => c !== '')) rows.push(row);
  return rows;
}

/** Finds the header row: the first of the top rows that maps a unit code column. */
export function detectHeaderRow(table: string[][]): number {
  for (let i = 0; i < Math.min(table.length, 10); i++) {
    const m = autoMapColumns(table[i]);
    if (m.code !== undefined && Object.keys(m).length >= 2) return i;
  }
  return 0;
}

/** Clipboard tables from email/Telegram/WhatsApp use the same explicit column mapping as files. */
export const IMPORT_PASTE_MAX_CHARS = 500_000;
export function parsePastedUnitTable(text: string): string[][] {
  if (text.length > IMPORT_PASTE_MAX_CHARS) throw new Error('paste_too_large');
  const table = parseDelimited(text);
  const header = detectHeaderRow(table);
  const mapping = autoMapColumns(table[header] ?? []);
  if (mapping.code === undefined || Object.keys(mapping).length < 2 || table.length <= header + 1) {
    throw new Error('paste_table_required');
  }
  if (table.length - header - 1 > IMPORT_FILE_MAX_ROWS) throw new Error('file_row_limit');
  return table;
}

const STATUS_WORDS: Array<[ImportStatus, string[]]> = [
  ['sold', ['sold', 'sold out', 'продан', 'продана', 'продано', 'проданa', 'продан а']],
  ['reserved', ['reserved', 'booked', 'hold', 'on hold', 'reservation', 'бронь', 'забронирован', 'забронирована', 'зарезервирован', 'зарезервирована', 'резерв']],
  ['rented', ['rented', 'leased', 'в аренде', 'сдан', 'сдана']],
  ['available', ['available', 'free', 'vacant', 'for sale', 'on sale', 'open', 'свободно', 'свободна', 'свободен', 'в продаже', 'доступно', 'доступна', 'есть']],
];

export function normalizeStatus(raw: string | undefined): ImportStatus | undefined {
  if (!raw) return undefined;
  const v = norm(raw);
  if (!v) return undefined;
  for (const [status, words] of STATUS_WORDS) if (words.includes(v)) return status;
  return undefined;
}

/** "USD 1,250,000", "1 250 000", "฿12.5M", "1.2m" -> number; undefined if not a plain price. */
export function parsePrice(raw: string | undefined): number | undefined {
  if (!raw) return undefined;
  // Validate the whole cell. Stripping unknown characters turns ranges and negative prices into valid prices.
  const amount = raw.trim().replace(/^(?:USD|THB|EUR|GBP|RUB|CNY|JPY|AED|IDR|SGD|AUD|CAD|[$€£฿₽¥])\s*|\s*(?:USD|THB|EUR|GBP|RUB|CNY|JPY|AED|IDR|SGD|AUD|CAD|[$€£฿₽¥])$/i, '');
  const match = amount.match(/^(\d[\d.,\s]*?)\s*([mk]?)$/i);
  if (!match) return undefined;
  const [, digits, suffix] = match;
  let value: string;
  if (/^\d+(?:[.,]\d{1,2})?$/.test(digits)) value = digits.replace(',', '.');
  else if (/^\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?$/.test(digits)) value = digits.replace(/,/g, '');
  else if (/^\d{1,3}(?:\.\d{3})+,\d{1,2}$/.test(digits)) value = digits.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(?:\s\d{3})+(?:[.,]\d{1,2})?$/.test(digits)) value = digits.replace(/\s/g, '').replace(',', '.');
  else return undefined;
  const scale = suffix.toLowerCase() === 'm' ? 1_000_000 : suffix ? 1000 : 1;
  const price = Math.round(Number(value) * scale);
  return Number.isSafeInteger(price) && price > 0 ? price : undefined;
}

function parseNum(raw: string | undefined): number | undefined {
  if (raw === undefined || raw.trim() === '') return undefined;
  const n = Number(raw.replace(/\s/g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : undefined;
}

export interface ImportRow {
  line: number;
  code: string;
  status?: ImportStatus;
  priceUsd?: number;
  floor?: number;
  bedrooms?: number;
  bathrooms?: number;
  areaSqm?: number;
  viewType?: string;
  building?: string;
}

export interface ParsedImport {
  rows: ImportRow[];
  errors: string[];
}

export interface ParseOptions {
  /** Multiply prices by this to get USD (1 for a USD sheet, 1/35 for baht). */
  priceToUsd?: number;
}

/** Turns table rows (header already removed) into typed rows; bad rows become errors, never silent guesses. */
export function rowsFromTable(table: string[][], mapping: ColumnMapping, opts: ParseOptions = {}): ParsedImport {
  return parsePart(table, mapping, opts, new Map(), 0);
}

/** Preflight the whole file before exposing even the first batch. Keep original data row numbers. */
export function prepareImportRows(table: string[][], mapping: ColumnMapping, opts: ParseOptions = {}): ParsedImport {
  if (table.length > IMPORT_FILE_MAX_ROWS) return { rows: [], errors: ['file_row_limit'] };
  const seen = new Map<string,number>();
  const rows: ImportRow[] = [];
  const errors: string[] = [];
  for (let start = 0; start < table.length; start += IMPORT_MAX_ROWS) {
    const part = parsePart(table.slice(start, start + IMPORT_MAX_ROWS), mapping, opts, seen, start);
    rows.push(...part.rows);
    errors.push(...part.errors);
    if (part.errors.includes('duplicate_mapping') || part.errors.includes('invalid_exchange_rate') || part.errors.includes('no_code_column')) break;
  }
  return { rows: errors.length ? [] : rows, errors };
}

function parsePart(table: string[][], mapping: ColumnMapping, opts: ParseOptions, seen: Map<string,number>, offset: number): ParsedImport {
  const rows: ImportRow[] = [];
  const errors: string[] = [];
  const columns = Object.values(mapping).filter(c => c !== undefined);
  if (new Set(columns).size !== columns.length) return {rows, errors:['duplicate_mapping']};
  if (mapping.code === undefined) return { rows, errors: ['no_code_column'] };
  if (table.length > IMPORT_MAX_ROWS) return { rows, errors: ['too_many_rows'] };
  const rate = opts.priceToUsd ?? 1;
  if (!Number.isFinite(rate) || rate <= 0) return { rows, errors: ['invalid_exchange_rate'] };
  const get = (r: string[], f: ImportField) => (mapping[f] === undefined ? undefined : r[mapping[f]!]);
  table.forEach((r, i) => {
    const line = offset + i + 1;
    const code = (get(r, 'code') ?? '').trim();
    if (!code && r.every((c) => !c)) return;
    if (!code || code.length > 32) return void errors.push(`row ${line}: code`);
    const key = JSON.stringify([(get(r, 'building') ?? '').trim().toLowerCase(), canonicalUnitCode(code)]);
    if (seen.has(key)) return void errors.push(`row ${line}: duplicate ${code} (row ${seen.get(key)})`);
    seen.set(key,line);

    const statusRaw = get(r, 'status');
    const status = normalizeStatus(statusRaw);
    if (statusRaw && statusRaw.trim() && !status) return void errors.push(`row ${line}: status "${statusRaw}"`);

    const priceRaw = get(r, 'price');
    let priceUsd: number | undefined;
    if (priceRaw && priceRaw.trim()) {
      const p = parsePrice(priceRaw);
      if (p === undefined) return void errors.push(`row ${line}: price "${priceRaw}"`);
      priceUsd = Math.round(p * rate);
      if (!Number.isSafeInteger(priceUsd) || priceUsd < 1) return void errors.push(`row ${line}: price`);
    }
    const num = (f: ImportField, min: number, max: number): number | undefined | 'bad' => {
      const raw = get(r, f);
      if (raw === undefined || raw.trim() === '') return undefined;
      const n = parseNum(raw);
      return n === undefined || n < min || n > max ? 'bad' : n;
    };
    const floor = num('floor', 0, 200);
    const bedrooms = num('bedrooms', 0, 50);
    const bathrooms = num('bathrooms', 0, 50);
    const area = num('area', 1, 100000);
    for (const [name, v] of [['floor', floor], ['bedrooms', bedrooms], ['bathrooms', bathrooms], ['area', area]] as const) {
      if (v === 'bad') return void errors.push(`row ${line}: ${name}`);
    }
    const view = (get(r, 'view') ?? '').trim().slice(0, 60);
    const building = (get(r, 'building') ?? '').trim();
    rows.push({
      line,
      code,
      ...(status ? { status } : {}),
      ...(priceUsd ? { priceUsd } : {}),
      ...(typeof floor === 'number' ? { floor: Math.round(floor) } : {}),
      ...(typeof bedrooms === 'number' ? { bedrooms } : {}),
      ...(typeof bathrooms === 'number' ? { bathrooms } : {}),
      ...(typeof area === 'number' ? { areaSqm: area } : {}),
      ...(view ? { viewType: view } : {}),
      ...(building ? { building } : {}),
    });
  });
  return { rows, errors };
}

// ---------------------------------------------------------------- diff

type ChangeKind = 'new' | 'status' | 'price' | 'details' | 'blocked' | 'unchanged';

export interface UnitChange {
  kind: ChangeKind;
  code: string;
  /** Existing unit id; absent for `new`. */
  unitId?: string;
  line: number;
  statusFrom?: ImportStatus;
  statusTo?: ImportStatus;
  priceFrom?: number;
  priceTo?: number;
  /** Why a change was held back or flagged. */
  note?: 'held_by_deal' | 'price_jump' | 'ambiguous' | 'no_building' | 'missing_status';
  /** A status cell explicitly confirmed availability, even when the value did not change. */
  availabilityObserved?: boolean;
  /** Field patch to write for status / price / details. */
  patch?: Partial<Pick<PhysicalUnit, 'status' | 'floor' | 'bedrooms' | 'bathrooms' | 'areaSqm' | 'viewType'>>;
  newPriceUsd?: number;
  /** Draft for `new`. */
  buildingId?: string;
  draft?: ImportRow;
}

export interface ImportDiff {
  changes: UnitChange[];
  /** Existing units in scope that the sheet did not mention: reported, never touched. */
  missing: string[];
  counts: Record<ChangeKind, number> & { missing: number };
}

export interface DiffContext {
  existing: PhysicalUnit[];
  /** Units with a live deal (dealHoldsUnit); a sheet cannot free or re-sell these. */
  heldUnitIds: ReadonlySet<string>;
  /** When set, only units of this building are matched and new ones are created in it. */
  buildingId?: string;
  /** Building label -> id, used when the sheet has its own building column. */
  buildingByLabel?: Record<string, string>;
  allowNew: boolean;
  /** Overwrite floor/bedrooms/... from the sheet; off by default so hand edits survive. */
  updateDetails: boolean;
}

function salePriceOf(unit: Pick<PhysicalUnit, 'offers'>): number | undefined {
  const o = unit.offers.find((x): x is SaleOffer => x.mode === 'sale');
  return o?.price;
}

/** Replaces (or adds) the sale price while keeping every other offer and the sale kind/tenures. */
export function withSalePrice(offers: UnitOffer[], priceUsd: number, fallbackTenures: Tenure[] = ['freehold']): UnitOffer[] {
  let found = false;
  const next = offers.map((o) => {
    if (o.mode === 'sale' && !found) {
      found = true;
      return { ...o, price: priceUsd };
    }
    return o;
  });
  if (!found) next.push({ mode: 'sale', kind: 'new', price: priceUsd, tenures: fallbackTenures });
  return next;
}

const lc = (s: string | undefined) => (s ?? '').trim().toLowerCase();

export function diffUnits(rows: ImportRow[], ctx: DiffContext): ImportDiff {
  const changes: UnitChange[] = [];
  const touched = new Set<string>();
  const occupied = new Set(ctx.existing.map(u => u.id));
  const pending = new Map<string, UnitChange>();
  const pendingCodes = new Map<string, UnitChange>();

  // Resolve both unscoped and building-specific codes once, even for repeated codes in many towers.
  const lookup = new Map<string, PhysicalUnit | null>();
  const keyFor = (code: string, building?: string) => JSON.stringify([canonicalUnitCode(code), building || null]);
  for (const unit of ctx.existing) {
    for (const building of unit.buildingId ? [undefined, unit.buildingId] : [undefined]) {
      const key = keyFor(unit.unitCode, building);
      lookup.set(key, lookup.has(key) ? null : unit);
    }
  }
  const firstMatch = new Map<string, UnitChange>();

  for (const row of rows) {
    const label = lc(row.building);
    const mapped = Object.prototype.hasOwnProperty.call(ctx.buildingByLabel ?? {}, label)
      ? ctx.buildingByLabel?.[label] : undefined;
    const buildingId = label ? mapped : ctx.buildingId;
    if (label && (!buildingId || (ctx.buildingId && buildingId !== ctx.buildingId))) {
      changes.push({ kind: 'blocked', code: row.code, line: row.line, note: 'no_building' });
      continue;
    }
    const unit = lookup.get(keyFor(row.code, buildingId));
    if (unit === null) {
      changes.push({ kind: 'blocked', code: row.code, line: row.line, note: 'ambiguous' });
      continue;
    }
    if (!unit) {
      if (ctx.allowNew) {
        const id = bulkUnitId(buildingId || 'main', row.code);
        const scope = keyFor(row.code, buildingId);
        const byId = pending.get(id);
        const byCode = pendingCodes.get(scope);
        if (occupied.has(id) || byId || byCode) {
          const blocked: UnitChange = { kind: 'blocked', code: row.code, line: row.line, note: 'ambiguous' };
          for (const prior of [byId, byCode]) {
            if (prior) {
              prior.kind = 'blocked';
              prior.note = 'ambiguous';
            }
          }
          pending.set(id, blocked);
          pendingCodes.set(scope, blocked);
          changes.push(blocked);
          continue;
        }
        const change: UnitChange = row.status
          ? { kind: 'new', buildingId, code: row.code, line: row.line, draft: row, statusTo: row.status, newPriceUsd: row.priceUsd, availabilityObserved: true }
          : { kind: 'blocked', code: row.code, line: row.line, note: 'missing_status' };
        pending.set(id, change);
        pendingCodes.set(scope, change);
        changes.push(change);
      } else {
        changes.push({ kind: 'blocked', code: row.code, line: row.line });
      }
      continue;
    }
    // A building alias or a blank building can resolve to an already referenced unit.
    const prior = firstMatch.get(unit.id);
    if (prior) {
      prior.kind = 'blocked';
      prior.note = 'ambiguous';
      changes.push({ kind: 'blocked', code: unit.unitCode, line: row.line, note: 'ambiguous' });
      continue;
    }
    touched.add(unit.id);
    const held = ctx.heldUnitIds.has(unit.id);
    const patch: UnitChange['patch'] = {};
    let kind: ChangeKind = 'unchanged';
    let note: UnitChange['note'];
    const change: UnitChange = { kind, code: unit.unitCode, unitId: unit.id, line: row.line, availabilityObserved: row.status !== undefined };

    firstMatch.set(unit.id, change);
    // status: a held unit keeps its status unless the sheet moves it forward to sold
    if (row.status && row.status !== unit.status) {
      if (held && row.status !== 'sold') {
        changes.push({ ...change, kind: 'blocked', note: 'held_by_deal' });
        continue;
      } else {
        patch.status = row.status;
        change.statusFrom = unit.status;
        change.statusTo = row.status;
        kind = 'status';
      }
    }
    // price
    const before = salePriceOf(unit);
    if (row.priceUsd && row.priceUsd !== before) {
      change.priceFrom = before;
      change.priceTo = row.priceUsd;
      change.newPriceUsd = row.priceUsd;
      if (kind === 'unchanged') kind = 'price';
      if (before && Math.abs(row.priceUsd - before) / before > PRICE_JUMP_WARN) note = note ?? 'price_jump';
    }
    // details (opt-in)
    if (ctx.updateDetails) {
      const d: Array<[keyof NonNullable<UnitChange['patch']>, unknown, unknown]> = [
        ['floor', row.floor, unit.floor],
        ['bedrooms', row.bedrooms, unit.bedrooms],
        ['bathrooms', row.bathrooms, unit.bathrooms],
        ['areaSqm', row.areaSqm, unit.areaSqm],
        ['viewType', row.viewType, unit.viewType],
      ];
      for (const [k, next, prev] of d) {
        if (next !== undefined && next !== prev) (patch as Record<string, unknown>)[k] = next;
      }
      if (kind === 'unchanged' && Object.keys(patch).length) kind = 'details';
    }
    change.kind = kind;
    if (note) change.note = note;
    if (Object.keys(patch).length) change.patch = patch;
    changes.push(change);
  }

  const missing = ctx.existing
    .filter((u) => !touched.has(u.id) && (!ctx.buildingId || u.buildingId === ctx.buildingId))
    .map((u) => u.unitCode);

  return summarize(changes, missing);
}

/** Separate operator approvals, after global identity/hold checks. Missing is a file-level statistic. */
export function importBatches(diff: ImportDiff): ImportDiff[] {
  if (diff.changes.length > IMPORT_FILE_MAX_ROWS) throw new Error('file_row_limit');
  if (diff.changes.length <= IMPORT_MAX_ROWS) return [diff];
  const batches: ImportDiff[] = [];
  for (let start = 0; start < diff.changes.length; start += IMPORT_MAX_ROWS) {
    batches.push(summarize(diff.changes.slice(start, start + IMPORT_MAX_ROWS), start === 0 ? diff.missing : []));
  }
  return batches;
}

function summarize(changes: UnitChange[], missing: string[]): ImportDiff {
  const counts = { new: 0, status: 0, price: 0, details: 0, blocked: 0, unchanged: 0, missing: missing.length };
  for (const c of changes) counts[c.kind]++;
  return { changes, missing, counts };
}

/** Changes that would actually write something. */
export function applicableChanges(diff: ImportDiff, skipJumps: boolean): UnitChange[] {
  return diff.changes.filter(
    (c) => (c.kind === 'new' || c.kind === 'status' || c.kind === 'price' || c.kind === 'details') && !(skipJumps && c.note === 'price_jump')
  );
}

/** Price/detail-only imports must never renew an availability verification date. */
export function availabilityStamp(change: UnitChange, today: string): {syncedAt?: string} {
  return change.kind !== 'blocked' && change.availabilityObserved ? {syncedAt: today} : {};
}

/** ISO date (yyyy-mm-dd) of the freshest sync across units; the "data as of" marker on the page. */
export function dataAsOf(units: Array<{ syncedAt?: string }>): string | undefined {
  let best: string | undefined;
  for (const u of units) if (u.syncedAt && (!best || u.syncedAt > best)) best = u.syncedAt;
  return best;
}

/** Whole days between an ISO date and `now`; used to show "updated 3 days ago" / stale warnings. */
export function daysSince(iso: string | undefined, now: Date = new Date()): number | undefined {
  if (!iso) return undefined;
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return undefined;
  return Math.max(0, Math.floor((now.getTime() - t) / 86_400_000));
}

/** Units a live deal holds; the diff refuses to free these. */
export function heldUnitIdsFrom(deals: Array<{ unitId?: string; stage: DealStage }>): Set<string> {
  const held = new Set<string>();
  for (const d of deals) if (d.unitId && dealHoldsUnit(d.stage)) held.add(d.unitId);
  return held;
}

const JOURNAL_MAX_LINES = 60;

/** Short human lines for the import journal, most important first, capped. */
export function journalLines(diff: ImportDiff, applied: UnitChange[]): string[] {
  const lines: string[] = [];
  const rank: Record<ChangeKind, number> = { status: 0, price: 1, new: 2, details: 3, blocked: 4, unchanged: 5 };
  const sorted = [...applied, ...diff.changes.filter((c) => c.kind === 'blocked')].sort((a, b) => rank[a.kind] - rank[b.kind]);
  for (const c of sorted) {
    if (c.kind === 'status') lines.push(`${c.code}: ${c.statusFrom} -> ${c.statusTo}`);
    else if (c.kind === 'price') lines.push(`${c.code}: $${c.priceFrom ?? '—'} -> $${c.priceTo}`);
    else if (c.kind === 'new') lines.push(`${c.code}: new (${c.statusTo ?? 'unknown'})`);
    else if (c.kind === 'details') lines.push(`${c.code}: details`);
    else if (c.kind === 'blocked') lines.push(`${c.code}: skipped (${c.note ?? 'not matched'})`);
    if (lines.length >= JOURNAL_MAX_LINES) break;
  }
  return lines.map((l) => l.slice(0, 160));
}


// Editable preview uses 1-based data row numbers, independent of title/header rows.
export function editImportCell(table:string[][],header:number,line:number,column:number,value:string){
 const index=header+line
 if(!Number.isInteger(header)||header<0||!Number.isInteger(line)||line<1||!table[index]||
   !Number.isInteger(column)||column<0||column>=table[header].length)throw Error('invalid_import_cell')
 const copy=table.slice()
 copy[index]=Array.from({length:Math.max(column+1,table[index].length)},(_,i)=>i===column?value:(table[index][i]??''))
 return copy
}
