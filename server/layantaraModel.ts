import {guestNight,type Markup,type RateWindow} from "../src/domain/layantaraTerms";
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
export type Inventory = ReturnType<typeof parseInventory> & {arrivalMinimum?: (code:string,date:string)=>number};
// Monetary inputs and results are integer satang. Round each nightly price to satang, then sum.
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
export function minimumStay(nights:number[]){
  return nights.length >= 30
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
}
export function availability(
  inv: Inventory,
  rates: Rate[],
  from: string,
  until: string,
  markup: Markup,
) {
  const a = serial(from),
    b = serial(until),
    length = b - a;
  if (a < inv.start || b > inv.end || length < 1)
    throw Error("outside calendar");
  const nights = Array.from({ length }, (_, i) => a + i);
  const minimum = minimumStay(nights);
  const options = categories.flatMap((cat) =>
    cat.units
      .filter(
        (c) =>
          length >= (inv.arrivalMinimum?.(c,from)??1) && inv.active.has(c) && !nights.some((n) => inv.blocked.get(c)!.has(n)),
      )
      .map((code) => {
        let total = 0;
        for (const n of nights) {
          const price = nightly(rates, cat.id, code, iso(n), length, markup);
          if (price === null) return { code, total: null };
          total += price;
        }
        return { code, total };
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

// Daily Net Rates!B5:I13. Validate labels as well as numbers to catch shifted columns.
export function partnerRates(grid: unknown[][], periods?: RateWindow[] | null): Rate[] {
  const [header, ...rows] = grid;
  const labels = [
    "Villa type",
    "November / March",
    "High Base",
    "February",
    "EDC",
    "Peak",
    "Shoulder",
    "Green",
  ];
  if (
    !header ||
    labels.some((v, i) => String(header[i]).split("\n")[0].trim() !== v) ||
    rows.length !== categories.length
  )
    throw Error("invalid net header");
  const verified = [
    ["2026-11-01", "2026-12-01", 1],
    ["2026-12-01", "2026-12-17", 2],
    ["2026-12-17", "2026-12-22", 4],
    ["2026-12-22", "2027-01-11", 5],
    ["2027-01-11", "2027-02-01", 2],
    ["2027-02-01", "2027-03-01", 3],
    ["2027-03-01", "2027-04-01", 1],
    ["2027-04-01", "2027-05-01", 6],
    ["2027-05-01", "2027-10-01", 7],
    ["2027-10-01", "2027-11-01", 6],
  ] as const;
  // Explicit dates replace the entire schedule. Never fill gaps from another year.
  const windows = periods == null
    ? verified
    : configuredPeriods(periods, labels);
  return categories.flatMap((cat, i) => {
    const row = rows[i];
    if (row[0] !== cat.name.split(" · ")[0]) throw Error("unmatched category");
    return windows.map(([from, until, k]) => {
      const value = row[k];
      if (
        typeof value !== "number" ||
        !Number.isFinite(value) ||
        value <= 0 ||
        value > 99999999 ||
        Math.abs(Math.round(value * 100) - value * 100) > 0.00001
      )
        throw Error("invalid net");
      return {
        target: cat.id,
        from,
        until,
        min: 1,
        max: 29,
        net: Math.round(value * 100),
      };
    });
  });
}
function configuredPeriods(periods: RateWindow[], labels: string[]) {
  if (!Array.isArray(periods) || !periods.length)
    throw Error("invalid rate periods");
  const windows = periods.map((period): [string, string, number] => {
    if (!period || typeof period !== "object" || Array.isArray(period) ||
        Object.keys(period).sort().join() !== "column,from,until")
      throw Error("invalid rate period");
    const { from, until, column: label } = period;
    const column = typeof label === "string" ? labels.indexOf(label) : -1;
    if (column < 1 || typeof from !== "string" || typeof until !== "string" ||
        serial(from) >= serial(until))
      throw Error("invalid rate period");
    return [from, until, column];
  });
  windows.sort(([a], [b]) => a.localeCompare(b));
  if (windows.some(([from], i) => i > 0 && windows[i - 1][1] > from))
    throw Error("overlapping rate periods");
  return windows;
}

function netNight(
  rates: Rate[],
  category: string,
  code: string,
  d: string,
  length: number,
) {
  const fits = (r: Rate) =>
    // Legacy broad nightly tariffs must not silently become monthly quotes.
    (length < 30 || r.min >= 30) &&
    r.from <= d && d < r.until && r.min <= length && length <= r.max;
  const r =
    rates.find((r) => r.target === code && fits(r)) ??
    rates.find((r) => r.target === category && fits(r));
  return r?.net ?? null;
}
function nightly(
  rates: Rate[],
  category: string,
  code: string,
  d: string,
  length: number,
  markup: Markup,
) {
  const net = netNight(rates, category, code, d, length);
  return net === null ? null : guestNight(markup, net);
}
export function settlement(
  rates: Rate[],
  units: string[],
  from: string,
  until: string,
  markup: Markup,
) {
  if (markup === null) return null;
  const a = serial(from),
    b = serial(until);
  let net = 0,
    gross = 0;
  for (const code of units) {
    const cat = categories.find((c) => c.units.includes(code));
    if (!cat) throw Error("unknown villa");
    for (let d = a; d < b; d++) {
      const price = netNight(rates, cat.id, code, iso(d), b - a);
      if (price === null) return null;
      net += price;
      gross += guestNight(markup, price)!;
    }
  }
  return {
    netSatang: net,
    commissionSatang: gross - net,
    grossSatang: gross,
    currency: "THB",
    markupPercent: markup,
  };
}
export function calendar(inv: Inventory, rates: Rate[], current: string, markup: Markup) {
  const start = Math.max(inv.start, serial(current));
  if (start >= inv.end) throw Error("expired calendar");
  const dates = Array.from({ length: inv.end - start }, (_, i) =>
    iso(start + i),
  );
  return {
    dates,
    units: categories.flatMap((cat) =>
      cat.units.map((code) => ({
        code,
        nights: dates.map((date, i) =>
          !inv.active.has(code) || inv.blocked.get(code)!.has(start + i)
            ? -1
            : nightly(rates, cat.id, code, date, 1, markup),
        ),
      })),
    ),
  };
}
