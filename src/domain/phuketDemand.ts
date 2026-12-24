import { federatedSearch, type MarketGroup, type SearchSources } from '../utils/federatedSearch';

/**
 * Phuket Demand Intelligence snapshot, 2026-12-24.
 * Source: Semrush Free Keyword Search Volume Checker, worldwide monthly estimates,
 * EN representative phrases. These are NOT category totals, conversions, or AI prompt counts.
 * Do not mix in UK-only volumes, Wordstat, autocomplete positions, AI scenarios or AI Overview.
 * Unmeasured categories remain in their original relative order.
 */
export const phuketDemandEvidence = [
  { key:'rentals', query:'phuket hotels', monthlyEstimate:36900 },
  { key:'rentals', query:'phuket villa rental', monthlyEstimate:3000 },
  { key:'car-rental', query:'phuket car rental', monthlyEstimate:8200 },
  { key:'tours', query:'phuket tours', monthlyEstimate:4500 },
  { key:'sale', query:'phuket property for sale', monthlyEstimate:2300 },
] as const;
export const demandEvidenceDate = '2026-12-24';
export const demandEvidenceSource = 'https://www.semrush.com/free-tools/keyword-search-volume-checker/';

const anchors = new Map<string, number>();
for (const row of phuketDemandEvidence) {
  anchors.set(row.key, Math.max(anchors.get(row.key) ?? 0, row.monthlyEstimate));
}
const score = (key: string): number | undefined => {
  // A rail with several niches uses its strongest measured representative,
  // not an estimated aggregate of all the niches.
  if (key === 'services') return anchors.get('car-rental');
  if (key === 'experiences') return anchors.get('tours');
  if (key === 'suggestions') return Math.max(score('services') ?? 0, score('experiences') ?? 0);
  return anchors.get(key);
};
export function prioritizePhuketDemand<T>(enabled: boolean, rows: readonly T[], key: (row: T) => string): T[] {
  if (!enabled) return [...rows];
  return rows.map((row,index)=>({row,index,score:score(key(row))}))
    .sort((a,b)=>(b.score??-1)-(a.score??-1)||a.index-b.index)
    .map(x=>x.row);
}
export function demandNicheForVertical(vertical: string): string {
  if (vertical === 'auto_rental') return 'car-rental';
  if (vertical === 'tours_excursions') return 'tours';
  return vertical;
}

// Exact, generic intent aliases (observed autocomplete plus curated translations).
// Never strip location, price, dates, driver, children or other qualifiers.
const phrases: readonly {group:MarketGroup; alias:string; values:readonly string[]}[] = [
  {group:'rentals',alias:'hotel',values:['phuket hotels','пхукет отели','普吉岛酒店','普吉酒店','โรงแรมภูเก็ต']},
  {group:'rentals',alias:'villa',values:['phuket villa rental','phuket villa rentals','пхукет аренда виллы','普吉岛别墅出租','เช่าวิลล่าภูเก็ต']},
  {group:'services',alias:'car rental',values:['phuket car rental','car rental phuket','пхукет аренда авто','普吉岛租车','普吉租车','เช่ารถภูเก็ต']},
  {group:'services',alias:'transfer',values:['phuket airport transfer','пхукет трансфер','пхукет трансфер из аэропорта','普吉岛机场接送','รถรับส่งสนามบินภูเก็ต']},
  {group:'experiences',alias:'tour',values:['phuket tours','пхукет экскурсии','普吉岛旅游团','ทัวร์ภูเก็ต']},
];
const normalize = (value:string) => value.normalize('NFKC').trim().toLowerCase().replace(/ё/g,'е')
  .replace(/\s+/g,' ').replace(/\s+(?=[\p{Script=Han}])/gu,'').replace(/(?<=[\p{Script=Han}])\s+/gu,'');
export function demandAlias(query:string,destination:string) {
  if(destination!=='phuket') return undefined;
  const q=normalize(query);
  return phrases.find(row=>row.values.some(v=>normalize(v)===q));
}
export function searchPhuketDemand(query:string, src:SearchSources,
  opts:Parameters<typeof federatedSearch>[2], enabled:boolean) {
  const result=federatedSearch(query,src,opts);
  const route=enabled?demandAlias(query,opts.destinationId??''):undefined;
  if (!route || result.totals[route.group]) return result;
  const extra=federatedSearch(route.alias,src,opts);
  return {groups:{...result.groups,[route.group]:extra.groups[route.group]},
    totals:{...result.totals,[route.group]:extra.totals[route.group]}};
}
