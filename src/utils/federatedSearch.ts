import type {
  CatalogOffering,
  CharterListing,
  InvestmentProperty,
  PropertyComplex,
  ServiceProvider,
  StayListing,
} from '../types';
import { matchesBilingualQuery } from '../i18n';

/**
 * One query across all five marketplaces. Pure and synchronous: it searches
 * the catalogue the app already holds, so results appear as the user types.
 */

export type MarketGroup = 'rentals' | 'experiences' | 'services' | 'situations' | 'buy';

export interface SearchHit {
  group: MarketGroup;
  id: string;
  title: string;
  subtitle: string;
  image?: string;
  /** Lowest price in USD, with the unit it applies to. */
  priceUsd?: number;
  priceUnit?: 'night' | 'month' | 'day' | 'item' | 'total';
  score: number;
}

export interface SearchSources {
  complexes: PropertyComplex[];
  saleIds?: Set<string>;
  serviceIds?: Set<string>;
  stays: StayListing[];
  offerings: CatalogOffering[];
  charters: CharterListing[];
  providers: ServiceProvider[];
  investments: InvestmentProperty[];
  situations: Array<{ id: string; titleRu: string; titleEn: string; problemRu: string; problemEn: string; category: string }>;
}

export const GROUP_ORDER: MarketGroup[] = ['rentals', 'experiences', 'services', 'situations', 'buy'];

function score(query: string, title: string, rest: string): number {
  const q = query.trim().toLowerCase();
  const tl = title.toLowerCase();
  if (tl.startsWith(q)) return 3;
  if (tl.includes(q) || matchesBilingualQuery(title, q)) return 2;
  if (matchesBilingualQuery(`${title} ${rest}`, q)) return 1;
  return 0;
}

export function federatedSearch(
  query: string,
  src: SearchSources,
  opts: { destinationId?: string; isRu: boolean; perGroup?: number }
): { groups: Record<MarketGroup, SearchHit[]>; totals: Record<MarketGroup, number> } {
  const q = query.trim();
  const groups: Record<MarketGroup, SearchHit[]> = { rentals: [], experiences: [], services: [], situations: [], buy: [] };
  if (q.length < 2) return { groups, totals: { rentals: 0, experiences: 0, services: 0, situations: 0, buy: 0 } };
  const inDest = (d?: string) => !opts.destinationId || !d || d === opts.destinationId;
  const push = (hit: Omit<SearchHit, 'score'>, rest: string) => {
    const s = score(q, hit.title, rest);
    if (s > 0) groups[hit.group].push({ ...hit, score: s });
  };

  for (const c of src.complexes) {
    if (!inDest(c.destinationId)) continue;
    if (src.saleIds?.has(c.id)) push(
      {group: 'buy', id: c.id, title: c.title, subtitle: c.area, priceUsd: c.minSalePrice || undefined, priceUnit: 'total'},
      `${c.area} ${c.developerOrBrand || ''}`
    );
    push(
      { group: 'rentals', id: c.id, title: c.title, subtitle: String(c.area), image: c.galleryImages?.[0], priceUsd: c.minPricePerNight || undefined, priceUnit: 'night' },
      `${c.area} ${c.developerOrBrand || ''}`
    );
  }
  for (const s of src.stays) {
    if (!inDest(s.destinationId)) continue;
    push(
      { group: 'rentals', id: s.id, title: s.title, subtitle: `${s.area} · ${s.type}`, image: s.image, priceUsd: s.pricePerMonth || undefined, priceUnit: 'month' },
      `${s.area} ${s.type} ${s.description}`
    );
  }
  for (const o of src.offerings) {
    if (!inDest(o.destinationId)) continue;
    push(
      { group: src.serviceIds?.has(o.id) ? 'services' : 'experiences', id: o.id, title: opts.isRu && o.titleRu || o.title, subtitle: String(o.area), image: o.image, priceUsd: o.priceAmount || undefined, priceUnit: 'item' },
      `${o.area} ${o.verticalId} ${o.title} ${o.titleRu || ''} ${o.descriptionRu || ''} ${o.description}`
    );
  }
  for (const ch of src.charters) {
    if (!inDest(ch.destinationId)) continue;
    push(
      { group: ch.category === 'car' ? 'services' : 'experiences', id: ch.id, title: opts.isRu && ch.titleRu || ch.title, subtitle: `${ch.area} · ${ch.category}`, image: ch.image, priceUsd: ch.pricePerDay || undefined, priceUnit: 'day' },
      `${ch.area} ${ch.category} ${ch.title} ${ch.titleRu || ''} ${ch.descriptionRu || ''} ${ch.description}`
    );
  }
  for (const p of src.providers) {
    if (!inDest(p.destinationId)) continue;
    push(
      { group: 'services', id: p.id, title: opts.isRu && p.nameRu || p.name, subtitle: p.category, priceUsd: p.priceAmount || undefined, priceUnit: 'item' },
      `${p.category} ${p.name} ${p.nameRu || ''} ${p.descriptionRu || ''} ${p.description}`
    );
  }
  for (const s of src.situations) {
    const title = opts.isRu ? s.titleRu : s.titleEn;
    push(
      { group: 'situations', id: s.id, title, subtitle: (opts.isRu ? s.problemRu : s.problemEn).slice(0, 90) },
      `${s.titleRu} ${s.titleEn} ${s.problemRu} ${s.problemEn} ${s.category}`
    );
  }
  for (const i of src.investments) {
    if (!inDest(i.destinationId)) continue;
    push(
      { group: 'buy', id: i.id, title: i.title, subtitle: String(i.area), image: i.image, priceUsd: i.purchasePrice || undefined, priceUnit: 'total' },
      `${i.area} ${i.description}`
    );
  }

  const per = opts.perGroup ?? 3;
  const totals = {} as Record<MarketGroup, number>;
  for (const g of GROUP_ORDER) {
    totals[g] = groups[g].length;
    groups[g] = groups[g].sort((a, b) => b.score - a.score).slice(0, per);
  }
  return { groups, totals };
}
