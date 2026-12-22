import { partnerRates,today } from "./layantaraModel";
import type { RateWindow } from "../src/domain/layantaraTerms";
import { GoogleAuth, Impersonated } from "google-auth-library";
import { createHash } from "node:crypto";
import { FieldValue, type Firestore } from "firebase-admin/firestore";
import { parseInventory, type Sheet } from "./layantaraModel";

const spreadsheet = "1bxxwjKAhcqel1i0AHsTk4cpXO9lhHU1wj5nehQ-w9Tg";
async function sheetsAuth() {
  const reader = process.env.LAYANTARA_READER;
  if (reader) {
    const source = new GoogleAuth({
      scopes: ["https://www.googleapis.com/auth/cloud-platform"],
    });
    return new Impersonated({
      sourceClient: await source.getClient(),
      targetPrincipal: reader,
      targetScopes: ["https://www.googleapis.com/auth/spreadsheets.readonly"],
      lifetime: 600,
    });
  }
  const credentials = process.env.LAYANTARA_SHEETS_CREDENTIALS;
  return new GoogleAuth({
    ...(credentials ? { credentials: JSON.parse(credentials) } : {}),
    scopes: ["https://www.googleapis.com/auth/spreadsheets.readonly"],
  });
}
export const enabled = () => process.env.LAYANTARA_ENABLED === "true";
const ranges = {
  headers: "'Reservations'!A2:AD2",
  ids: "'Reservations'!A3:A2000",
  dates: "'Reservations'!F3:G2000",
  rooms: "'Reservations'!I3:I2000",
  status: "'Reservations'!M3:M2000",
  active: "'Settings'!D4:E55",
  days: "'Availability 39 Villas'!C6:BJ6",
  closures: "'Availability 39 Villas'!A52:C150",
};
const guestRanges = {
  names: "'Reservations'!B3:C2000",
  country: "'Reservations'!E3:E2000",
  contact: "'Reservations'!Q3:Q2000",
  party: "'Reservations'!X3:AA2000",
  services: "'Reservations'!AC3:AD2000",
  payment: "'Reservations'!N3:N2000",
};
type Grid = unknown[][];
export type GuestFields = Record<keyof typeof guestRanges, Grid>;
export async function readSource(guests = false) {
  if (!enabled()) throw Error("inactive");
  const url = new URL(
    "https://sheets.googleapis.com/v4/spreadsheets/" +
      spreadsheet +
      "/values:batchGet",
  );
  const entries = Object.entries(
    guests ? { ...ranges, ...guestRanges } : ranges,
  );
  entries.forEach(([, range]) => url.searchParams.append("ranges", range));
  url.searchParams.set("valueRenderOption", "UNFORMATTED_VALUE");
  const { data } = await (
    await sheetsAuth()
  ).request<{
    valueRanges: { values?: Grid }[];
  }>({ url: url.toString(), timeout: 15000, retry: false });
  if (data.valueRanges?.length !== entries.length) throw Error("incomplete");
  const values = Object.fromEntries(
    entries.map(([key], i) => [key, data.valueRanges[i].values ?? []]),
  ) as unknown as Sheet & GuestFields;
  if (guests)
    for (const [i, label] of [
      [1, "Channel"],
      [2, "Guest name"],
      [4, "Nationality"],
      [13, "Payment status"],
      [23, "Adults"],
      [24, "Children"],
      [25, "Rate Type"],
      [26, "Breakfast"],
      [28, "Services included"],
      [29, "Services excluded"],
    ] as const) {
      if (!String(values.headers[0]?.[i]).startsWith(label))
        throw Error("changed CRM columns");
    }
  return { inventory: parseInventory(values), values };
}
type Booking = ReturnType<typeof parseInventory>["bookings"][number];
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const clean = (s: unknown, max = 140) =>
  String(s ?? "")
    .trim()
    .slice(0, max);
export function guestRecord({ i, ...stay }: Booking, data: GuestFields) {
  const contact = clean(data.contact[i]?.[0], 200);
  const email =
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact) && contact.length <= 160
      ? contact.toLowerCase()
      : "";
  const phone =
    /^\+[\d ()-]+$/.test(contact) &&
    /^\d{8,15}$/.test(contact.replace(/\D/g, ""))
      ? "+" + contact.replace(/\D/g, "")
      : "";
  const [adults, children, rate, breakfast] = data.party[i] ?? [];
  return {
    ...stay,
    name: clean(data.names[i]?.[1]),
    channel: clean(data.names[i]?.[0]),
    nationality: clean(data.country[i]?.[0]),
    contact,
    email,
    phone,
    adults: clean(adults),
    children: clean(children),
    rateType: clean(rate),
    breakfast: clean(breakfast),
    paymentStatus: clean(data.payment[i]?.[0]),
    included: clean(data.services[i]?.[0], 600),
    excluded: clean(data.services[i]?.[1], 600),
  };
}
// Server-only CRM activity. No marketing consent, identity documents, medical or free-text notes.
// Keep concurrent retries of one reservation in arrival order within a worker.
// The Firestore transaction and sync lease remain authoritative across workers.
const pendingImports = new WeakMap<Firestore, Map<string, Promise<void>>>();
export async function importGuest(db: Firestore, r: ReturnType<typeof guestRecord>, token?: string) {
  let pending = pendingImports.get(db);
  if (!pending) pendingImports.set(db, pending = new Map());
  const prior = pending.get(r.id);
  const job = (prior || Promise.resolve()).then(
    () => writeGuest(db, r, token),
    () => writeGuest(db, r, token),
  );
  pending.set(r.id, job);
  try { await job; }
  finally { if (pending.get(r.id) === job) pending.delete(r.id); }
}

function requireLease(state: FirebaseFirestore.DocumentSnapshot, token: string) {
  if (state.get("token") !== token || !(state.get("until") > Date.now())) throw Error("sync lease lost");
}

async function writeGuest(
  db: Firestore,
  r: ReturnType<typeof guestRecord>,
  token?: string,
) {
  const ref = db.collection("layantaraStays").doc(r.id);
  const identifier = r.email
    ? "0:" + r.email
    : r.phone
      ? "1:" + r.phone.slice(1)
      : "";
  const digest = hash(JSON.stringify(r));
  return db.runTransaction(async (tx) => {
    if (token !== undefined) requireLease(await tx.get(db.doc("layantaraConfig/sync")), token);
    const previous = await tx.get(ref);
    if (previous.get("digest") === digest) return;
    let clientId = "";
    if (identifier && r.name) {
      const key = db.collection("crmContactKeys").doc(hash(identifier));
      const lock = await tx.get(key);
      if (lock.exists) {
        const existing = await tx.get(
          db.collection("crmClients").doc(lock.get("contact")),
        );
        if (
          existing.get("kind") === "person" &&
          clean(existing.get("name")).toLowerCase() === r.name.toLowerCase()
        )
          clientId = existing.id;
      } else if (!previous.get("clientId")) {
        const clients = db.collection("crmClients");
        const candidates = await tx.get(
          clients
            .where(r.email ? "email" : "phone", "==", r.email || r.phone)
            .limit(2),
        );
        if (candidates.empty) {
          clientId = "m_" + clients.doc().id;
          tx.create(clients.doc(clientId), {
            rev: 1,
            editor: "layantara",
            updated: FieldValue.serverTimestamp(),
            uid: "",
            kind: "person",
            name: r.name,
            phone: r.phone,
            email: r.email,
            roles: ["Гость"],
            company: "",
            tags: "Layantara",
            preferences: "",
            contact: "",
          });
          tx.create(key, { contact: clientId });
        } else if (
          candidates.size === 1 &&
          candidates.docs[0].get("kind") === "person" &&
          clean(candidates.docs[0].get("name")).toLowerCase() ===
            r.name.toLowerCase()
        ) {
          clientId = candidates.docs[0].id;
          tx.create(key, { contact: clientId });
        }
      }
    }
    tx.set(ref, {
      ...r,
      clientId,
      digest,
      updated: FieldValue.serverTimestamp(),
    });
  });
}
export async function syncGuests(db: Firestore) {
  const lock = db.doc("layantaraConfig/sync");
  const token = crypto.randomUUID();
  await db.runTransaction(async (tx) => {
    const state = await tx.get(lock);
    if (state.get("until") > Date.now()) throw Error("sync active");
    tx.set(lock, { token, until: Date.now() + 600000 }, { merge: true });
  });
  try {
    const { inventory, values } = await readSource(true);
    const prior = await db.collection("layantaraStays").select("digest").get();
    const known = new Map(prior.docs.map((d) => [d.id, d.get("digest")]));
    const rows = inventory.bookings.map((b) => guestRecord(b, values));
    if (!rows.some((r) => r.name)) throw Error("guest fields unavailable");
    const changed = rows.filter(
      (r) => known.get(r.id) !== hash(JSON.stringify(r)),
    );
    for (let i = 0; i < changed.length; i += 6)
      await Promise.all(changed.slice(i, i + 6).map((r) => importGuest(db, r, token)));
    const stats = {
      at: Date.now(),
      count: rows.length,
      changed: changed.length,
      missing: prior.docs.filter((d) => !rows.some((r) => r.id === d.id))
        .length,
    };
    await db.runTransaction(async tx => {
      requireLease(await tx.get(lock), token);
      const daily=db.collection('inventoryDays').doc(today())
      if(!(await tx.get(daily)).exists)tx.create(daily,{at:stats.at,rows:inventory.bookings.map(({id,arrival,departure,units,status})=>({id,arrival,departure,units,status}))})
      tx.set(lock, stats, { merge: true });
    });
    return stats;
  } finally {
    await db.runTransaction(async (tx) => {
      if ((await tx.get(lock)).get("token") === token)
        tx.update(lock, { until: 0 });
    });
  }
}

// Rate windows are operator data in commercialTerms/layantara; the server passes them in.
export async function loadPartnerRates(periods?: RateWindow[] | null) {
  if (!enabled()) throw Error("inactive");
  const url =
    "https://sheets.googleapis.com/v4/spreadsheets/1at2VvZHe5NLYL8JEM-QH5kknqOiVGPX6A4Mlvp5Ck4Y/values/" +
    encodeURIComponent("'Daily Net Rates'!B5:I13") +
    "?valueRenderOption=UNFORMATTED_VALUE";
  const { data } = await (
    await sheetsAuth()
  ).request<{ values: Grid }>({
    url,
    timeout: 15000,
    retry: false,
  });
  return partnerRates(data.values, periods);
}
