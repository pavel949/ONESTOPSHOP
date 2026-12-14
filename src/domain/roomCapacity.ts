// A lock key includes a 12-character date suffix. Only a maximum-length
// base plus a four-digit room would exceed the rules limit of 128. Keep all
// existing decimal IDs. Encode that new overflow case as _uA00 .. _uD34.
function roomKey(base: string, room: number) {
  if (base.length === 111 && room >= 1000) {
    const code = (10 * 36 ** 2 + room - 1000).toString(36).toUpperCase();
    return base + '_u' + code;
  }
  return base + '_u' + room;
}

export function roomBase(resource: string) {
  return resource.length === 116
    ? resource.replace(/_u(?:[A-D][0-9A-Z]{2}|\d+)$/, '')
    : resource.replace(/_u\d+$/, '');
}

// Firestore's property schema permits at most 5,000 units per category.
// Match the original identifiers. Grow probes only when earlier rooms are busy.
export function* roomPages(base: string, capacity: number) {
  if (!Number.isSafeInteger(capacity) || capacity < 1 || capacity > 5000)
    throw new RangeError('Invalid room capacity');
  if (capacity === 1) {
    yield [base];
    return;
  }
  for (
    let offset = 0, size = 1;
    offset < capacity;
    offset += size, size = Math.min(12, size * 2)
  ) {
    yield Array.from(
      { length: Math.min(size, capacity - offset) },
      (_, i) => roomKey(base, offset + i + 1),
    );
  }
}

export type Occupancy = Map<string, Set<string>>;

// observed[date] initially contains legacy reservations. Booking IDs deduplicate
// those also represented in the lock ledger. A room must be free for every night.
export async function allocateRoom(
  base: string,
  capacity: number,
  read: (resource: string) => Promise<Occupancy>,
  observed: Occupancy = new Map(),
) {
  let highest = 0;
  for (const ids of observed.values()) highest = Math.max(highest, ids.size);
  let inspected = 0;
  let candidate: string | undefined;
  for (const page of roomPages(base, capacity)) {
    if (highest >= capacity) return;
    const rows = await Promise.all(page.map(read));
    for (const [i, occupied] of rows.entries()) {
      if (!occupied.size) candidate ??= page[i];
      for (const [date, ids] of occupied) {
        const used = observed.get(date) ?? new Set<string>();
        for (const id of ids) used.add(id);
        observed.set(date, used);
        highest = Math.max(highest, used.size);
      }
    }
    inspected += page.length;
    // Even if every unseen room has an orphan lock there is a free unit.
    if (candidate && highest < inspected) return candidate;
  }
}
