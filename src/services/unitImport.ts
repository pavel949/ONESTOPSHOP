import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, OperationType, handleFirestoreError } from '../firebase';
import { bulkUnitId } from '../domain/bulkUnits';
import { todayIso } from '../domain/projectContent';
import {
  applicableChanges,
  journalLines,
  parseDelimited,
  withSalePrice,
  type ImportDiff,
  type UnitChange,
} from '../domain/unitImport';
import type { ImportJournalEntry, ImportSource, PhysicalUnit } from '../types';
import { authHeaders } from './ledgerClient';

const cleanId = (raw: string): string => raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
const CHUNK = 350;

// ------------------------------------------------------------ reading a sheet

type Cell = string | number | boolean | Date | null | undefined;

const cellText = (c: Cell): string => {
  if (c === null || c === undefined) return '';
  if (c instanceof Date) return c.toISOString().slice(0, 10);
  return String(c).trim();
};

/** xlsx files are zip archives: "PK" magic. */
const isXlsx = (bytes: Uint8Array): boolean => bytes.length > 3 && bytes[0] === 0x50 && bytes[1] === 0x4b;

/** Parses xlsx or csv bytes into a table of strings. The xlsx reader is loaded only when needed. */
export async function tableFromBytes(bytes: ArrayBuffer): Promise<string[][]> {
  const view = new Uint8Array(bytes);
  if (isXlsx(view)) {
    const { readSheet } = await import('read-excel-file/universal-single-thread');
    const rows = (await readSheet(bytes)) as Cell[][];
    return rows.map((r) => r.map(cellText)).filter((r) => r.some((c) => c !== ''));
  }
  return parseDelimited(new TextDecoder('utf-8').decode(bytes));
}

export async function tableFromFile(file: File): Promise<string[][]> {
  if (file.size > 5 * 1024 * 1024) throw new Error('too_large');
  return tableFromBytes(await file.arrayBuffer());
}

/** Fetches a Google Sheet / Drive link through the server (admin only) and parses it. */
export async function tableFromLink(url: string): Promise<string[][]> {
  const res = await fetch('/api/import/fetch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
    body: JSON.stringify({ url }),
  });
  const json = (await res.json().catch(() => ({}))) as { base64?: string; code?: string };
  if (!res.ok || !json.base64) throw new Error(json.code || 'upstream');
  const bin = atob(json.base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return tableFromBytes(bytes.buffer);
}

// ------------------------------------------------------------ saved source and journal

export async function fetchImportSource(propertyId: string): Promise<ImportSource | null> {
  const pid = cleanId(propertyId);
  try {
    const snap = await getDoc(doc(db, 'properties', pid, 'importSources', 'main'));
    return snap.exists() ? (snap.data() as ImportSource) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `properties/${pid}/importSources/main`);
  }
}

export async function saveImportSource(
  propertyId: string,
  ownerId: string,
  input: { url: string; mapping: Record<string, number>; buildingId?: string; priceToUsd: number }
): Promise<void> {
  const pid = cleanId(propertyId);
  const ref = doc(db, 'properties', pid, 'importSources', 'main');
  try {
    const existing = await getDoc(ref);
    const body = {
      id: 'main',
      propertyId: pid,
      ownerId: existing.exists() ? (existing.data() as ImportSource).ownerId : ownerId,
      ...(input.url ? { url: input.url.slice(0, 500) } : {}),
      mapping: input.mapping,
      ...(input.buildingId ? { buildingId: cleanId(input.buildingId) } : {}),
      priceToUsd: input.priceToUsd > 0 ? input.priceToUsd : 1,
      createdAt: existing.exists() ? (existing.data() as { createdAt: unknown }).createdAt : serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, body);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `properties/${pid}/importSources/main`);
  }
}

export async function fetchImportJournal(propertyId: string): Promise<ImportJournalEntry[]> {
  const pid = cleanId(propertyId);
  try {
    const snap = await getDocs(query(collection(db, 'properties', pid, 'imports'), orderBy('appliedAt', 'desc'), limit(20)));
    return snap.docs.map((d) => d.data() as ImportJournalEntry);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `properties/${pid}/imports`);
  }
}

// ------------------------------------------------------------ applying

export interface ApplyInput {
  propertyId: string;
  /** The property's owner; new units belong to them. */
  ownerId: string;
  diff: ImportDiff;
  existing: PhysicalUnit[];
  /** Unit ids the sheet mentioned and that exist; they get today's "confirmed" stamp even if unchanged. */
  confirmedUnitIds: string[];
  buildingId?: string;
  phaseId?: string;
  skipPriceJumps: boolean;
  sourceLabel: string;
  onProgress?: (done: number, total: number) => void;
}

export interface ApplyResult {
  written: number;
  journalId: string;
}

/**
 * Writes an approved diff in chunks. Nothing is deleted, units held by deals were already filtered by
 * the diff, and every touched unit is stamped with today's date so the page can say "data as of".
 */
export async function applyUnitImport(input: ApplyInput): Promise<ApplyResult> {
  const pid = cleanId(input.propertyId);
  const today = todayIso();
  const toWrite = applicableChanges(input.diff, input.skipPriceJumps);
  const byId = new Map(input.existing.map((u) => [u.id, u]));
  const touched = new Set(toWrite.map((c) => c.unitId).filter(Boolean) as string[]);
  const stampOnly = input.confirmedUnitIds.filter((id) => !touched.has(id) && byId.has(id));
  const total = toWrite.length + stampOnly.length;
  let done = 0;
  try {
    const ops: Array<(b: ReturnType<typeof writeBatch>) => void> = [];
    for (const c of toWrite) ops.push((b) => writeChange(b, pid, c, byId, input, today));
    for (const id of stampOnly) {
      ops.push((b) => b.update(doc(db, 'properties', pid, 'units', id), { syncedAt: today, updatedAt: serverTimestamp() }));
    }
    for (let i = 0; i < ops.length; i += CHUNK) {
      const batch = writeBatch(db);
      for (const op of ops.slice(i, i + CHUNK)) op(batch);
      await batch.commit();
      done += Math.min(CHUNK, ops.length - i);
      input.onProgress?.(done, total);
    }
    const journalId = `imp_${Date.now()}`;
    const c = input.diff.counts;
    await setDoc(doc(db, 'properties', pid, 'imports', journalId), {
      id: journalId,
      propertyId: pid,
      ownerId: input.ownerId,
      appliedBy: auth.currentUser?.uid ?? '',
      sourceLabel: input.sourceLabel.slice(0, 200),
      counts: { new: c.new, status: c.status, price: c.price, details: c.details, blocked: c.blocked, missing: c.missing },
      lines: journalLines(input.diff, toWrite),
      appliedAt: serverTimestamp(),
    });
    return { written: total, journalId };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `properties/${pid}/units`);
  }
}

function writeChange(
  batch: ReturnType<typeof writeBatch>,
  pid: string,
  c: UnitChange,
  byId: Map<string, PhysicalUnit>,
  input: ApplyInput,
  today: string
): void {
  if (c.kind === 'new' && c.draft) {
    const d = c.draft;
    const id = bulkUnitId(input.buildingId || 'main', d.code);
    batch.set(doc(db, 'properties', pid, 'units', id), {
      id,
      propertyId: pid,
      ownerId: input.ownerId,
      ...(input.buildingId ? { buildingId: cleanId(input.buildingId) } : {}),
      ...(input.phaseId ? { phaseId: cleanId(input.phaseId) } : {}),
      unitCode: d.code,
      ...(d.floor !== undefined ? { floor: d.floor } : {}),
      name: d.code.slice(0, 120),
      ...(d.bedrooms !== undefined ? { bedrooms: d.bedrooms } : {}),
      ...(d.bathrooms !== undefined ? { bathrooms: d.bathrooms } : {}),
      ...(d.areaSqm !== undefined ? { areaSqm: d.areaSqm } : {}),
      ...(d.viewType ? { viewType: d.viewType } : {}),
      status: d.status ?? 'available',
      offers: d.priceUsd ? withSalePrice([], d.priceUsd) : [],
      syncedAt: today,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return;
  }
  const unit = c.unitId ? byId.get(c.unitId) : undefined;
  if (!unit || !c.unitId) return;
  batch.update(doc(db, 'properties', pid, 'units', c.unitId), {
    ...(c.patch ?? {}),
    ...(c.newPriceUsd ? { offers: withSalePrice(unit.offers, c.newPriceUsd) } : {}),
    syncedAt: today,
    updatedAt: serverTimestamp(),
  });
}
