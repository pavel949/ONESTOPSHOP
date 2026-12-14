import categories from "../src/data/layantara.json";
export const codes = categories.flatMap((c) => c.units);
const day = 86400000;
export function iso(n: number) {
  if (!Number.isInteger(n) || n < 30000 || n > 90000)
    throw Error("invalid sheet date");
  return new Date((n - 25569) * day).toISOString().slice(0, 10);
}
export function serial(s: string) {
  const n = Date.parse(s + "T00:00:00Z") / day + 25569;
  if (iso(n) !== s) throw Error("invalid date");
  return n;
}
export function today() {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Bangkok" }).format(
    new Date(),
  );
}
export const canonical = (code: string) =>
  code.trim().toUpperCase() === "AA" ? "A13" : code.trim().toUpperCase();
type Grid = unknown[][];
export type Sheet = {
  dates: Grid;
  rooms: Grid;
  status: Grid;
  ids: Grid;
  active: Grid;
  closures: Grid;
  days: Grid;
  headers: Grid;
};
export function parseInventory(s: Sheet) {
  const header = s.headers[0];
  for (const [i, key] of [
    [0, "Booking ID"],
    [5, "Check-in"],
    [6, "Check-out"],
    [8, "Rooms"],
    [12, "Booking status"],
    [16, "Contact"],
  ] as const)
    if (!String(header?.[i]).startsWith(key)) throw Error("changed columns");
  const active = new Set(
    s.active.filter((r) => r[1] === "Yes").map((r) => canonical(String(r[0]))),
  );
  if (!active.size || [...active].some((c) => !codes.includes(c)))
    throw Error("invalid roster");
  const days = s.days[0] as number[];
  if (days?.length !== 60 || !days.every((n, i) => n === days[0] + i))
    throw Error("calendar coverage");
  const start = serial(iso(days[0])),
    end = start + 60;
  const blocked = new Map<string, Set<number>>(
    codes.map((c) => [c, new Set()]),
  );
  function block(code: string, a: number, b: number) {
    if (!blocked.has(code) || !iso(a) || !iso(b) || b <= a)
      throw Error("invalid restriction");
    for (let n = Math.max(a, start); n < Math.min(end, b); n++)
      blocked.get(code)!.add(n);
  }
  for (const [c, a, b] of s.closures) {
    if (!c && !a && !b) continue;
    block(canonical(String(c)), a as number, b as number);
  }
  const seen = new Set<string>();
  const bookings = [];
  const last = Math.max(
    s.ids.length,
    s.status.length,
    s.rooms.length,
    s.dates.length,
  );
  if (!last || last >= 1998 || s.closures.length >= 99)
    throw Error("review range");
  for (let i = 0; i < last; i++) {
    const id = String(s.ids[i]?.[0] ?? "").trim();
    const status = String(s.status[i]?.[0] ?? "").trim();
    const [a, b] = (s.dates[i] ?? []) as number[];
    const rooms = String(s.rooms[i]?.[0] ?? "");
    if (!id && !status && !a && !b && !rooms) continue;
    if (
      !/^RES-\d+$/.test(id) ||
      seen.has(id) ||
      ![
        "Confirmed",
        "Checked-in",
        "Checked-out",
        "Pending",
        "Cancelled",
      ].includes(status)
    )
      throw Error("review reservation");
    seen.add(id);
    const units = [...new Set(rooms.split(",").map(canonical))];
    if (!units.every((c) => codes.includes(c)) || b <= a)
      throw Error("review codes");
    if (status !== "Cancelled") units.forEach((c) => block(c, a, b));
    bookings.push({ i, id, status, units, arrival: iso(a), departure: iso(b) });
  }
  if (!bookings.length) throw Error("empty register");
  return { bookings, start, end, active, blocked };
}
export type Inventory = ReturnType<typeof parseInventory>;
// Monetary inputs and results are integer satang. Round once per whole villa stay.
export type Rate = {
  target: string;
  from: string;
  until: string;
  net: number;
  min: number;
  max: number;
};
export function parseRates(csv: string): Rate[] {
  if (typeof csv !== "string" || !csv.trim() || csv.length > 100000)
    throw Error("invalid input");
  const result: Rate[] = [];
  for (const row of csv.trim().split(/\r?\n/)) {
    const fields = row.split(",").map((v) => v.trim());
    const [target, from, until, amount, lo, hi] = fields;
    const min = Number(lo),
      max = Number(hi);
    if (
      fields.length !== 6 ||
      !(codes.includes(target) || categories.some((c) => c.id === target)) ||
      serial(from) >= serial(until) ||
      !/^\d{1,8}(\.\d{1,2})?$/.test(amount) ||
      !Number(amount) ||
      !Number.isInteger(min) ||
      !Number.isInteger(max) ||
      min < 1 ||
      max < min
    )
      throw Error("invalid row");
    if (
      result.some(
        (r) =>
          r.target === target &&
          r.from < until &&
          from < r.until &&
          r.min <= max &&
          r.max >= min,
      )
    )
      throw Error("overlap");
    result.push({
      target,
      from,
      until,
      net: Math.round(Number(amount) * 100),
      min,
      max,
    });
  }
  return result;
}
export function season(md: string) {
  if (md >= "05-01" && md < "10-01") return "green";
  if (md >= "04-01" && md < "11-01") return "shoulder";
  if (md >= "12-17" && md <= "12-21") return "festive";
  if (md >= "12-22" || md <= "01-10") return "peak";
  return "high";
}
export function availability(
  inv: Inventory,
  rates: Rate[],
  from: string,
  until: string,
) {
  const a = serial(from),
    b = serial(until),
    length = b - a;
  if (a < inv.start || b > inv.end || length < 1)
    throw Error("outside calendar");
  const nights = Array.from({ length }, (_, i) => a + i);
  const minimum =
    length >= 30
      ? 30
      : Math.max(
          ...nights.map((n) => {
            const md = iso(n).slice(5);
            return md >= "04-01" && md < "11-01"
              ? 1
              : md >= "12-17" && md <= "12-21"
                ? 3
                : 5;
          }),
        );
  const options = categories.flatMap((cat) =>
    cat.units
      .filter(
        (c) =>
          inv.active.has(c) && !nights.some((n) => inv.blocked.get(c)!.has(n)),
      )
      .map((code) => {
        let net = 0;
        for (const n of nights) {
          const d = iso(n);
          const applies = (r: Rate) =>
            r.from <= d && d < r.until && r.min <= length && length <= r.max;
          const rate =
            rates.find((r) => r.target === code && applies(r)) ??
            rates.find((r) => r.target === cat.id && applies(r));
          if (!rate || length >= 30 || d < "2026-01-01" || d >= "2028-01-01")
            return { code, total: null };
          const floor = cat.publicNightly[season(d.slice(5))] * 100;
          if (rate.net * 120 < floor * 100) return { code, total: null };
          net += rate.net;
        }
        return { code, total: Math.round((net * 120) / 100) };
      }),
  );
  return { minimum, options: length < minimum ? [] : options };
}

export function matchesSelection(
  selected: { code: string; total: number | null }[],
  options: { code: string; total: number | null }[],
) {
  return (
    selected.length > 0 &&
    new Set(selected.map((s) => s.code)).size === selected.length &&
    selected.every((s) =>
      options.some((o) => o.code === s.code && o.total === s.total),
    )
  );
}
