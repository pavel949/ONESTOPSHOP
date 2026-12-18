type Row = { resourceId: string; slot: string; supplierBlock?: boolean; source?: string };
type Result = { rows: Row[]; next?: string };
type Window = { resource: string; from: string; until: string };
type Query = { kind: 'date'; date: string } |
  { kind: 'range'; resource: string; from: string; through: string; after?: string } |
  { kind: 'windows'; windows: Window[] };

async function availability(query: Query, signal?: AbortSignal): Promise<Result> {
  const response = await fetch('/api/inventory/availability', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(query), signal: signal ?? AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error('Availability could not be verified');
  const value = await response.json() as Result;
  if (!Array.isArray(value.rows)) throw new Error('Availability could not be verified');
  return value;
}

export async function rangeAvailability(resource: string, from: string, through: string, signal?: AbortSignal): Promise<Row[]> {
  const rows: Row[] = [];
  let after: string | undefined;
  do {
    const result = await availability({ kind: 'range', resource, from, through, after }, signal);
    rows.push(...result.rows);
    if (result.next && result.next <= (after ?? '')) throw new Error('Invalid availability page');
    after = result.next;
  } while (after);
  return rows;
}

export const dateAvailability = (date: string, signal?: AbortSignal) =>
  availability({ kind: 'date', date }, signal).then(({ rows }) => rows);

export const windowAvailability = (windows: Window[], signal?: AbortSignal) =>
  availability({ kind: 'windows', windows }, signal).then(({ rows }) => rows);

/** The private ledger remains authoritative at booking. Refresh visible hints without overlapping reads. */
export function watchInventory<T>(
  load: (signal: AbortSignal) => Promise<T>,
  receive: (value: T | null) => void,
  interval = 15_000,
): () => void {
  const stop = new AbortController();
  let timer: ReturnType<typeof setTimeout>;
  async function tick() {
    try {
      const value = await load(AbortSignal.any([stop.signal, AbortSignal.timeout(10000)]));
      if (!stop.signal.aborted) receive(value);
    } catch {
      if (!stop.signal.aborted) receive(null);
    }
    if (!stop.signal.aborted) timer = setTimeout(tick, interval);
  }
  void tick();
  return () => { stop.abort(); clearTimeout(timer); };
}
