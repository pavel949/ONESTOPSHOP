import { stageUnitKeys } from './unitKeys';
import { unitAddressKey } from '../domain/unitRegistry';
import { fingerprint, operation } from '../domain/intent';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getDocsFromServer,
  where,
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
  IMPORT_MAX_ROWS,
  heldUnitIdsFrom,
  journalLines,
  parseDelimited,
  withSalePrice,
  type ImportDiff,
  type UnitChange,
} from '../domain/unitImport';
import type { Deal, ImportJournalEntry, ImportSource, PhysicalUnit } from '../types';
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

// A dashboard's first page of deals cannot establish availability. Never substitute an empty set on failure.
export async function fetchImportHolds(projectId: string): Promise<Set<string>> {
  const deals = await getDocsFromServer(query(collection(db, 'deals'), where('projectId', '==', projectId)));
  return heldUnitIdsFrom(deals.docs.map(d => d.data() as Deal));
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
  /** Hash of the normalized source rows and import options before comparing with existing units. */
  sourceHash?: string;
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
  if (input.diff.changes.length > IMPORT_MAX_ROWS) throw new Error('too_many_rows');
  const pid = cleanId(input.propertyId);
  const today = todayIso();
  const toWrite = applicableChanges(input.diff, input.skipPriceJumps);
  const byId = new Map(input.existing.map((u) => [u.id, u]));
  const touched = new Set(toWrite.map((c) => c.unitId).filter(Boolean) as string[]);
  const unchanged = new Set(input.diff.changes.filter(c => c.kind === 'unchanged').map(c => c.unitId));
  const stampOnly = [...new Set(input.confirmedUnitIds)].filter((id) => unchanged.has(id) && !touched.has(id) && byId.has(id));
  const total = toWrite.length + stampOnly.length;
  if (total > IMPORT_MAX_ROWS) throw new Error('too_many_rows');
  if (toWrite.some(c => c.unitId && c.patch?.status && c.patch.status !== 'sold')) {
    const held = await fetchImportHolds(pid);
    if (toWrite.some(c => c.unitId && held.has(c.unitId) && c.patch?.status && c.patch.status !== 'sold')) {
      throw new Error('holds_changed');
    }
  }
  let done = 0;
  try {
    const appliedBy = auth.currentUser?.uid ?? '';
    const key = await fingerprint([pid, appliedBy, input.ownerId, input.sourceLabel,
      input.buildingId, input.phaseId, toWrite, stampOnly]);
    const job = operation('import:' + key);
    // A restarted client sees previously committed rows as unchanged. Keep rows
    // in sheet order so these stamps remain in their original receipt's range.
    const updates = new Set(toWrite);
    const stamps = new Set(stampOnly);
    const ops = input.diff.changes.filter(c => updates.has(c) ||
      (c.kind === 'unchanged' && c.unitId && stamps.has(c.unitId)));
    if (ops.length !== total) throw new Error('invalid_import_plan');
    const targets = ops.map(c => c.unitId || bulkUnitId(c.buildingId || input.buildingId || 'main', c.code));
    const resumeKey = input.sourceHash ? await fingerprint([pid, appliedBy, input.ownerId,
      input.sourceLabel, input.buildingId, input.phaseId, input.skipPriceJumps, input.sourceHash, targets]) : key;
    const occupied = new Set(input.existing.map(unitAddressKey));
    const additions = new Map<UnitChange,{id:string;buildingId?:string;unitCode:string}>();
    for (const c of ops) {
      if (c.kind !== 'new' || !c.draft) continue;
      const buildingId = c.buildingId || input.buildingId;
      const entry = {id:bulkUnitId(buildingId || 'main',c.draft.code),buildingId:buildingId && cleanId(buildingId),unitCode:c.draft.code};
      const address = unitAddressKey({...entry,propertyId:pid});
      if (occupied.has(address)) throw Error('duplicate_unit_address');
      occupied.add(address);
      additions.set(c,entry);
    }
    let jobId = job.id;
    if (total > CHUNK) {
      // Only reuse an unfinished batch for this exact source, operator and target sequence.
      // No spreadsheet contents or identifiers need to be retained in browser storage.
      const previous = await getDocsFromServer(query(collection(db, 'properties', pid, 'imports'),
        where('counts.resumeKey', '==', resumeKey)));
      const progress = new Map<string, number>();
      for (const row of previous.docs) {
        const match = /^imp_([a-f0-9-]+)_\d+$/.exec(row.id);
        if (!match || row.get('appliedBy') !== appliedBy || row.get('counts.total') !== total) continue;
        progress.set(match[1], Math.max(progress.get(match[1]) ?? 0, row.get('counts.done')));
      }
      const pending = [...progress].filter(([, n]) => n > 0 && n < total);
      if (pending.length > 1) throw new Error('ambiguous_import');
      if (pending.length) jobId = pending[0][0];
    }
    let journalId = '';
    // Each immutable receipt is committed atomically with its rows. A retry
    // can resume after a lost acknowledgement without reapplying old prices.
    for (let i = 0; i < ops.length; i += CHUNK) {
      const end = Math.min(i + CHUNK, total);
      journalId = `imp_${jobId}_${i}`;
      const receipt = doc(db, 'properties', pid, 'imports', journalId);
      if (!(await getDocFromServer(receipt)).exists()) {
        const batch = writeBatch(db);
        const chunk = ops.slice(i, end);
        stageUnitKeys(batch,pid,chunk.flatMap(c=> additions.has(c) ? [additions.get(c)!] : []));
        for (const c of chunk) {
          if (c.kind === 'unchanged' && c.unitId) {
            batch.update(doc(db, 'properties', pid, 'units', c.unitId), { syncedAt: today, updatedAt: serverTimestamp() });
          } else writeChange(batch, pid, c, byId, input, today);
        }
        const changes = chunk.filter(c => c.kind !== 'unchanged');
        const count = (kind: UnitChange['kind']) => changes.filter(c => c.kind === kind).length;
        batch.set(receipt, {
          id: journalId, propertyId: pid, ownerId: input.ownerId, appliedBy,
          sourceLabel: input.sourceLabel.slice(0, 200),
          counts: {
            new: count('new'), status: count('status'), price: count('price'), details: count('details'),
            blocked: i === 0 ? input.diff.counts.blocked : 0,
            missing: i === 0 ? input.diff.counts.missing : 0,
            done: end, total, resumeKey,
          },
          lines: journalLines(input.diff, changes),
          appliedAt: serverTimestamp(),
        });
        await batch.commit();
      }
      done = end;
      input.onProgress?.(done, total);
    }
    job.complete();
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
    const buildingId = c.buildingId || input.buildingId;
    const id = bulkUnitId(buildingId || 'main', d.code);
    batch.set(doc(db, 'properties', pid, 'units', id), {
      id,
      propertyId: pid,
      ownerId: input.ownerId,
      ...(buildingId ? { buildingId: cleanId(buildingId) } : {}),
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
