import { matchesSelection, season } from "../server/layantaraModel";
import test from "node:test";
import assert from "node:assert/strict";
import {
  parseInventory,
  availability,
  parseRates,
  codes,
  iso,
} from "../server/layantaraModel";
import { guestRecord } from "../server/layantaraSync";
const headers = [
  "Booking ID",
  "",
  "",
  "",
  "",
  "Check-in",
  "Check-out",
  "",
  "Rooms",
  "",
  "",
  "",
  "Booking status",
  "",
  "",
  "",
  "Contact",
];
const source = {
  headers: [headers],
  ids: [["RES-1"], ["RES-2"], ["RES-3"]],
  dates: [
    [46370, 46372],
    [46373, 46377],
    [46370, 46373],
  ],
  rooms: [["aa, V1"], ["G8"], ["V2"]],
  status: [["Confirmed"], ["Pending"], ["Cancelled"]],
  active: codes.map((c) => [c, "Yes"]),
  days: [Array.from({ length: 60 }, (_, i) => 46370 + i)],
  closures: [["B21", 46376, 46380]],
};
test("Layantara: same villa across nights, multiple rooms, aliases, holds, closure, checkout and cancellation", () => {
  const inv = parseInventory(source);
  assert.equal(new Set(codes).size, 39);
  const open = (n: number) =>
    availability(inv, [], iso(n), iso(n + 5), 20).options.map((o) => o.code);
  assert(!open(46370).includes("A13"));
  assert(!open(46370).includes("V1"));
  assert(!open(46370).includes("G8"));
  assert(open(46370).includes("V2"));
  assert(open(46372).includes("V1"));
  assert(!open(46372).includes("B21"));
  assert.equal(availability(inv, [], iso(46370), iso(46371), 20).options.length, 0);
  assert.throws(() => availability(inv, [], iso(46423), iso(46431), 20));
  assert.throws(() =>
    parseInventory({ ...source, status: [["Undetermined"]] }),
  );
  assert.throws(() => parseInventory({ ...source, rooms: [["BAD"]] }));
});
test("Net price plus 20 percent, whole stay, dated override, no net exposed or missing nights guessed", () => {
  const inv = parseInventory(source);
  const rate = "gr2,2026-12-14,2026-12-22,20000,1,29";
  const quote = (s: string) =>
    availability(inv, parseRates(s), iso(46370), iso(46375), 20).options.find(
      (o) => o.code === "V7",
    );
  assert.deepEqual(quote(rate), { code: "V7", total: 12000000 });
  assert.deepEqual(quote(rate + "\nV7,2026-12-14,2026-12-15,30000,1,29"), {
    code: "V7",
    total: 13200000,
  });
  assert.equal(quote(rate.replace("12-22", "12-16"))?.total, null);
  assert.equal(quote(rate.replace("20000", "5000"))?.total, 3000000);
  assert.throws(() => parseRates(rate + "\n" + rate));
  assert.throws(() => parseRates(rate.replace("20000", "-1")));
});
test("CRM allowlist retains service requests without passport, dietary or internal notes", () => {
  const data = {
    names: [["web", "Test Guest"]],
    contact: [["guest@example.test"]],
    party: [[2, 1, "nightly", "yes"]],
    country: [],
    payment: [],
    services: [],
    notes: [["private"]],
    passport: [["private"]],
    dietary: [["private"]],
  };
  const row = guestRecord(parseInventory(source).bookings[0], data);
  assert.equal(row.email, "guest@example.test");
  assert(!JSON.stringify(row).includes("private"));
});

test("Revalidate every selected villa, reject changed prices, holds and duplicate unit codes", () => {
  const selection = [
    { code: "V1", total: null },
    { code: "V7", total: 10000000 },
  ];
  assert(matchesSelection(selection, selection));
  assert(!matchesSelection(selection, selection.slice(1)));
  assert(
    !matchesSelection(selection, [
      selection[0],
      { code: "V7", total: 10000001 },
    ]),
  );
  assert(!matchesSelection([selection[0], selection[0]], selection));
  assert.equal(season("12-16"), "high");
  assert.equal(season("12-17"), "festive");
  assert.equal(season("12-22"), "peak");
  assert.equal(season("01-10"), "peak");
  assert.equal(season("01-11"), "high");
});
import { calendar, partnerRates, settlement } from "../server/layantaraModel";
import cats from "../src/data/layantara.json";
test("39 calendar rows, December switch, fractional net and non-public commission", () => {
  const grid = [
    [
      "Villa type",
      "November / March",
      "High Base",
      "February",
      "EDC",
      "Peak",
      "Shoulder",
      "Green",
    ],
    ...cats.map((c) => [
      c.name.split(" · ")[0],
      10,
      100.5,
      20,
      200,
      300,
      40,
      50,
    ]),
  ];
  const rates = partnerRates(grid);
  const board = calendar(parseInventory(source), rates, iso(46370), 20);
  assert.equal(board.units.length, 39);
  assert.equal(board.units[0].nights[0], -1);
  assert.equal(board.units[0].nights[2], 12060);
  assert.equal(board.units[0].nights[3], 24000);
  assert.equal(board.units[0].nights[8], 36000);
  assert.equal(JSON.stringify(board).includes("net"), false);
  assert.deepEqual(settlement(rates, ["V7"], iso(46370), iso(46375), 20), {
    netSatang: 70150,
    commissionSatang: 14030,
    grossSatang: 84180,
    currency: "THB",
    markupPercent: 20,
  });
  assert.throws(() => partnerRates(grid.slice(1)));
});

import {nearestStay} from '../server/resortAlternatives'
import {parseCapacity} from '../src/domain/resortCapacity'
test('nearby Layantara dates preserve duration, policy, beds, calendar and complete rate',()=>{
 const inv=parseInventory(source)
 const policy=parseCapacity('V1,2026-12-14,2026-12-23,4,4,2,fixture')
 const rates=parseRates('gr2,2026-12-14,2026-12-23,20000,1,29')
 const find=(a=2,beds=2,pol=policy,price=rates,start=46370)=>
   nearestStay(inv,price,pol,iso(start),iso(start+5),a,0,beds,iso(46370),availability(inv,price,iso(start),iso(start+5),20),20)
 assert.deepEqual(find(),{from:iso(46372),until:iso(46377),code:'V1',total:12000000})
 assert.equal(find(5),null)
 assert.equal(find(2,3),null)
 assert.equal(find(2,2,[]),null)
 assert.equal(find(2,2,policy,[]),null)
 assert.equal(find(2,2,policy,rates,46372),null)
 inv.blocked.get('V1')!.add(46375)
 assert.equal(find(),null)
})

const seasonalGrid = [
  ["Villa type", "November / March", "High Base", "February", "EDC", "Peak", "Shoulder", "Green"],
  ...cats.map(c => [c.name.split(" · ")[0], 10, 20, 30, 40, 50, 60, 70]),
];

test("explicit partner periods replace defaults and preserve unpriced gaps", () => {
  const rates = partnerRates(seasonalGrid, [
    {from: "2028-01-02", until: "2028-01-04", column: "Green"},
    {from: "2027-12-30", until: "2028-01-02", column: "Peak"},
    {from: "2028-01-05", until: "2028-01-06", column: "Green"},
  ]);
  const quote = (from: string, until: string) => settlement(rates, ["V7"], from, until, 20);
  assert.equal(quote("2028-01-01", "2028-01-03")?.netSatang, 12000);
  assert.equal(quote("2028-01-03", "2028-01-06"), null);
  assert.equal(quote("2026-12-01", "2026-12-02"), null);
  assert.equal(settlement(partnerRates(seasonalGrid), ["V7"], "2027-10-31", "2027-11-02", 20), null);
});

test("malformed or ambiguous partner periods fail closed", () => {
  const valid = {from: "2028-01-01", until: "2028-02-01", column: "Peak"};
  for (const periods of [
    [], [valid, valid], [{...valid, from: "2028-02-30"}],
    [{...valid, until: "2028-01-01"}], [{...valid, column: "Villa type"}],
    [{...valid, column: "Unknown"}], [{...valid, extra: 1}],
  ]) assert.throws(() => partnerRates(seasonalGrid, periods as never));
  assert.throws(() => partnerRates(seasonalGrid, {} as never));
});

test("30+ nights require a dedicated tariff covering every night", () => {
  const partner = partnerRates(seasonalGrid);
  const quote = (csv: string) => settlement([...parseRates(csv), ...partner], ["V7"], "2026-11-01", "2026-12-01", 20);
  assert.equal(quote("gr2,2026-11-01,2026-12-01,5000,1,60"), null);
  assert.equal(quote("gr2,2026-11-01,2026-11-30,5000,30,60"), null);
  assert.equal(quote("gr2,2026-11-01,2026-12-01,5000,30,60")?.grossSatang, 18000000);
  assert.equal(settlement(partner, ["V7"], "2026-11-01", "2026-11-30", 20)?.netSatang, 29000);
  assert.equal(settlement(partner, ["V7"], "2026-11-01", "2026-12-01", 20), null);
});

import {validLookup,freshLookup,lookupLifetime} from '../src/domain/resortLookup'
test('calendar errors and stale data are not confirmed vacancies',()=>{
 const row={code:'V1',total:null,fit:'review'}
 const ok={minimum:1,options:[row]}
 assert.ok(validLookup(ok))
 assert.ok(validLookup({...ok,options:[]}))
 for(const v of [null,{},[],{...ok,minimum:0},...[[row,row],[{...row,total:0}],[{...row,code:'unknown'}],[{...row,fit:'yes'}]].map(options=>({...ok,options}))])assert.equal(validLookup(v),false)
 assert.ok(freshLookup(100,100+lookupLifetime-1))
 assert.equal(freshLookup(100,100+lookupLifetime),false)
 assert.equal(freshLookup(100,99),false)
})

import {reviewPrice,sameQuote,nextRequest,offerDeposit} from '../server/layantaraGuard'
import {serial,type Inventory} from '../server/layantaraModel'

test('reviewed price must still match at offer, even when the resort has placed a hold',()=>{
 const from='2030-05-01',until='2030-05-03'
 const start=serial(from)
 const inv:Inventory={start,end:start+60,active:new Set(['V1']),bookings:[],blocked:new Map([['V1',new Set([start,start+1])]])}
 const rates=parseRates('V1,2030-05-01,2030-06-01,5000,1,29')
 const price=reviewPrice(inv,rates,['V1'],from,until,20)
 assert.equal(price?.grossSatang,1200000)
 assert.equal(sameQuote(price,reviewPrice(inv,rates,['V1'],from,until,20)),true)
 assert.equal(sameQuote(price,reviewPrice(inv,[{...rates[0],net:600000}],['V1'],from,until,20)),false)
 assert.equal(sameQuote(price,reviewPrice(inv,[],['V1'],from,until,20)),false)
 assert.equal(sameQuote(null,null),true)
 assert.throws(()=>reviewPrice({...inv,arrivalMinimum:()=>3},rates,['V1'],from,until,20))
 assert.throws(()=>reviewPrice({...inv,active:new Set()},rates,['V1'],from,until,20))
 assert.throws(()=>reviewPrice({...inv,end:start+1},rates,['V1'],from,until,20))
})
test('repeat requires explicit closed request acknowledgment and retry reuses one successor',()=>{
 const id='enq_'+'a'.repeat(40)
 assert.deepEqual(nextRequest(id,'requested',false,undefined),{kind:'existing',id})
 for(const state of ['declined','cancelled']){
   assert.equal(nextRequest(id,state,true,undefined).kind,'closed')
   const again=nextRequest(id,state,true,id)
   assert.equal(again.kind,'create')
   assert.notEqual(again.id,id)
   assert.deepEqual(nextRequest(id,state,true,id),again)
   assert.deepEqual(nextRequest(again.id,'working',false,id),{kind:'existing',id:again.id})
   assert.equal(nextRequest(again.id,'cancelled',true,id).kind,'closed')
 }
 assert.throws(()=>nextRequest(id,'requested',true,undefined))
})
test('public departure-exclusive schedule and deposit amounts stay consistent with the offer',()=>{
 assert.equal(offerDeposit('2030-12-12','2030-12-17',10001),5001)
 assert.equal(offerDeposit('2030-12-12','2030-12-18',10001),10001)
 assert.equal(offerDeposit('2031-01-10','2031-01-16',10001),10001)
 assert.equal(offerDeposit('2031-01-11','2031-01-16',10000),5000)
 assert.throws(()=>offerDeposit('2030-12-12','2031-01-14',10000))
 assert.throws(()=>offerDeposit('2030-12-12','2031-01-14',10000,10001))
 assert.equal(offerDeposit('2030-12-12','2031-01-14',10000,3000),3000)
})
