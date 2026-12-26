import {canonicalArea} from '../domain/areaNames';
import {saleProject} from '../domain/market';
import {resortId,resortMatch} from '../domain/resortSearch';
import {publishedPrice} from '../domain/catalogPresentation';
import type {CatalogVertical} from '../types';
import {catalogServicePath,catalogTourRoot,matchesStorefront,matchesVesselType} from '../domain/storefrontSearch';
import {privateYacht,servicePath,carPath,yachtPath,pathText,branch,experienceFormat,type Path} from '../domain/marketTree';
import type {
  CatalogOffering,
  CharterListing,
  InvestmentProperty,
  PropertyComplex,
  ServiceProvider,
  StayListing,
} from '../types';
import { matchesBuyCriteria, type BuyCriteria } from '../domain/buySearch';
import { editionDay, isUpcomingEvent, type Destination } from '../domain/edition';
import { lifestyleArticleUrl, safeLifestyleUrl, type LifestyleArticle } from '../domain/lifestyle';
import type { LifestyleGuide } from '../domain/lifestyleGuides';
import { parseSearchIntent, type ParsedSearchIntent } from '../domain/searchIntent';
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
  vertical?: string;
}

export interface DailySearchHit {
  kind: 'event' | 'place';
  id: string;
  title: string;
  subtitle: string;
  href: string;
  image?: string;
  startsAt?: string;
  isFree?: boolean;
  score: number;
}

export interface SearchSources {
  verticals?: CatalogVertical[];
  shelfText?: (scope:'services'|'experiences',path:Path)=>string;
  complexes: PropertyComplex[];
  saleIds?: Set<string>;
  serviceIds?: Set<string>;
  stays: StayListing[];
  offerings: CatalogOffering[];
  charters: CharterListing[];
  providers: ServiceProvider[];
  investments: InvestmentProperty[];
  situations: Array<{ id: string; titleRu: string; titleEn: string; problemRu: string; problemEn: string; category: string }>;
  events?: LifestyleArticle[];
  places?: LifestyleGuide[];
}

export const GROUP_ORDER: MarketGroup[] = ['rentals', 'experiences', 'services', 'situations', 'buy'];

function score(query: string, rawTitle: string, rest: string): number {
  const title = rawTitle || '';
  const q = query.trim().toLowerCase();
  const tl = canonicalArea(title).toLowerCase();
  if (tl === q) return 4;
  if (tl.startsWith(q)) return 3;
  if (tl.includes(q) || matchesBilingualQuery(title, q)) return 2;
  if (matchesBilingualQuery(canonicalArea(`${title} ${rest}`), q)) return 1;
  return 0;
}

export function publishedSalePrice(c: PropertyComplex): number {
  if (!saleProject(c)) return 0;
  if (!c.unitSummaries?.length && Number.isFinite(c.minSalePrice) && c.minSalePrice > 0) return c.minSalePrice;
  const prices = (c.unitSummaries || []).filter(u=>u.availableCount===undefined||u.availableCount>0).map(u => u.salePrice).filter(v => Number.isFinite(v) && v > 0);
  return prices.length ? Math.min(...prices) : 0;
}

export function matchesSaleSearch(c: PropertyComplex, criteria: BuyCriteria): boolean {
  const price = publishedSalePrice(c);
  return saleProject(c) && (!criteria.priceBands.length || price > 0) && matchesBuyCriteria(c, criteria, price);
}

export function rentalIntent(start: string, end: string, hits: SearchHit[]) {
  const longStay = Date.parse(end) - Date.parse(start) >= 30 * 86400000;
  return longStay || (hits.length > 0 && hits.every(h => h.priceUnit === 'month')) ? 'rent_long' : 'rent_short';
}

export function federatedSearch(
  query: string,
  src: SearchSources,
  opts: { destinationId?: string; isRu: boolean; browse?: boolean; perGroup?: number; guests?: number; buy?: BuyCriteria }
): {
  groups: Record<MarketGroup, SearchHit[]>;
  totals: Record<MarketGroup, number>;
  events?: DailySearchHit[];
  places?: DailySearchHit[];
  intent?: ParsedSearchIntent | null;
} {
  const q = canonicalArea(query);
  const groups: Record<MarketGroup, SearchHit[]> = { rentals: [], experiences: [], services: [], situations: [], buy: [] };
  if (q.length < 2 && !(opts.browse&&!q)) return { groups, totals: { rentals: 0, experiences: 0, services: 0, situations: 0, buy: 0 }, events: [], places: [], intent: null };
  const intent = q.length >= 2 ? parseSearchIntent(query) : null;
  const inDest = (d?: string) => !opts.destinationId || !d || d === opts.destinationId;
  // Legacy public snapshots may omit moderation fields. Explicit restrictions always win.
  const visible = (row: object) =>
    (!('destinationId' in row) || row.destinationId === undefined || typeof row.destinationId === 'string' && inDest(row.destinationId)) &&
    (!('approvalStatus' in row) || row.approvalStatus === undefined || row.approvalStatus === 'approved') &&
    (!('isActive' in row) || row.isActive !== false) &&
    (!('status' in row) || !['draft','inactive','archived','rejected','pending','unpublished'].includes(String(row.status)));
  const codeKey = (code?: string) => code?.replace(/[\s-]/g, '').toLowerCase();
  const wanted = codeKey(q);
  const verticals=new Map(src.verticals?.map(v=>[v.id,v]));
  const labels=(scope:'services'|'experiences',path:Path)=>[pathText(path),src.shelfText?.(scope,path)].join(' ');
  const push = (hit: Omit<SearchHit, 'score'>, rest: string, exactCode = false) => {
    const s = opts.browse&&!q ? 1 : exactCode ? 5 : score(q, hit.title, rest) ||
      ((hit.group==='services'||hit.group==='experiences') && matchesStorefront(hit.title+' '+rest,q)?1:0);
    if(s>0)groups[hit.group].push({...hit,priceUsd:publishedPrice(hit.priceUsd)?hit.priceUsd:undefined,score:s});
  };

  const resortScore = opts.destinationId==='phuket' && !src.complexes.some(c=>c.id===resortId && !visible(c)) ? resortMatch(q) : 0;
  if(resortScore)groups.rentals.push({id:resortId,group:'rentals',title:'Layantara Villa Resort',
    subtitle:opts.isRu?'Лаян · Проверить свободные виллы':'Layan · Check villa availability',
    image:'/bang/layantara/2gd-1.jpg',score:resortScore,priceUnit:'night'});
  for (let c of src.complexes) {
    if (!visible(c)) continue;
    const projectMatch = !!wanted && codeKey(c.propertyCode) === wanted;
    const unitMatch = !projectMatch && !!wanted && c.unitSummaries?.some(u => codeKey(u.unitCode) === wanted);
    if (unitMatch) {
      // Exact lookup must not borrow another unit's price, capacity or availability.
      c = {...c, unitSummaries: c.unitSummaries?.filter(u => codeKey(u.unitCode) === wanted && visible(u))};
      if (!c.unitSummaries?.length) continue;
    }
    if (src.saleIds?.has(c.id) && saleProject(c)) {
      const price = publishedSalePrice(c);
      // A project without a published price cannot be promised to fit a budget.
      if ((!unitMatch || price > 0) && (!opts.buy || matchesSaleSearch(c, opts.buy))) {
        push(
          { group: 'buy', id: c.id, title: c.title, subtitle: c.area, priceUsd: price, priceUnit: 'total' },
          [c.area, c.developerOrBrand, c.propertyCode].join(' '), projectMatch || unitMatch
        );
      }
    }
    if(resortScore && c.id===resortId)continue;
    // Match price, capacity and stock on the same unit. A sale-only penthouse
    // cannot make a smaller rental appear suitable for a larger party.
    let enquire=false;
    const rentalPrice = (mode:'rent_short'|'rent_long') => {
      if(c.dealModes && !c.dealModes.includes(mode))return;
      const nightly=mode==='rent_short';
      if(!c.unitSummaries?.length){
        const capacity=c.maxGuests ?? Math.max(2,(c.bedrooms ?? 2)*2);
        if(opts.guests && capacity<opts.guests)return;
        const amount=nightly?c.minPricePerNight:c.minPricePerMonth;
        if(nightly && c.managedByTeam && c.dealModes?.includes(mode) && amount===0 && !publishedPrice(c.minSalePrice))enquire=true;
        return publishedPrice(amount)?amount:undefined;
      }
      let best:number|undefined;
      for(const unit of c.unitSummaries){
        if(unit.availableCount!==undefined && (!Number.isInteger(unit.availableCount)||unit.availableCount<1))continue;
        const capacity=unit.maxGuests??c.maxGuests??Math.max(2,(unit.bedrooms||1)*2);
        if(opts.guests && capacity<opts.guests)continue;
        const amount=nightly?unit.pricePerNight:unit.pricePerMonth;
        if(nightly && c.managedByTeam && c.dealModes?.includes(mode) && amount===0 && !publishedPrice(unit.salePrice))enquire=true;
        if(publishedPrice(amount)&&(best===undefined||amount<best))best=amount;
      }
      return best;
    };
    const nightly=rentalPrice('rent_short');
    const monthly=nightly===undefined?rentalPrice('rent_long'):undefined;
    if(!nightly&&!monthly&&!enquire)continue;
    push(
      { group: 'rentals', id: c.id, title: c.title, subtitle: String(c.area), image: c.galleryImages?.[0],
        priceUsd: nightly ?? monthly, priceUnit: monthly ? 'month' : 'night' },
      [c.area, c.developerOrBrand, c.propertyClass, c.propertyCode, c.address, c.ownershipType, c.description, c.amenities?.join(' ')].join(' '), projectMatch || unitMatch
    );
  }
  for (const s of src.stays) {
    if (!visible(s)) continue;
    push(
      { group: 'rentals', id: s.id, title: s.title, subtitle: `${s.area} · ${s.type}`, image: s.image, priceUsd: s.pricePerMonth || undefined, priceUnit: 'month' },
      `${s.area} ${s.type} ${s.description}`
    );
  }
  for (const o of src.offerings) {
    if (!visible(o)) continue;
    const v=verticals.get(o.verticalId);
    if(src.verticals && (!v?.isActive || !visible(v)))continue;
    const service = v?.group==='mobility'||(src.serviceIds?.has(o.id)??v?.group==='services');
    const caption=service?labels('services',catalogServicePath(o,v)):v?
      labels('experiences',[catalogTourRoot(o,v),branch(o.subcategory,o.subcategory,o.subcategory),experienceFormat(o)]):'';
    if (!service && !matchesVesselType(q, o)) continue;
    if (!service && opts.guests && o.capacity < opts.guests) continue;
    push(
      { group: service ? 'services' : 'experiences', id: o.id,
        vertical: !service && o.verticalId==='sea_programs' && (privateYacht(o.subcategory)||/catamaran|катамаран|yacht|яхт/i.test(o.subcategory)) ? 'hub:yachts'
          : !service && ['restaurants','shows_events'].includes(o.verticalId) ? o.verticalId : undefined,
        title: opts.isRu && o.titleRu || o.title, subtitle: String(o.area), image: o.image, priceUsd: o.priceAmount || undefined, priceUnit: 'item' },
      [caption,v?.title,v?.titleRu,o.area, o.verticalId, o.title, o.titleRu, o.descriptionRu, o.description, o.subcategory,
        o.highlights?.join(' '), o.highlightsRu?.join(' ')].join(' ')
    );
  }
  for (const ch of src.charters) {
    if (!visible(ch)) continue;
    if (ch.category === 'yacht' && !matchesVesselType(q, ch)) continue;
    if (ch.category === 'yacht' && opts.guests && ch.capacity < opts.guests) continue;
    push(
      { group: ch.category === 'car' ? 'services' : 'experiences', id: ch.id, vertical:ch.category==='yacht'?'hub:yachts':ch.category==='car'?'auto_rental':undefined, title: opts.isRu && ch.titleRu || ch.title, subtitle: `${ch.area} · ${ch.category}`, image: ch.image, priceUsd: ch.pricePerDay || undefined, priceUnit: 'day' },
      [ch.category==='car'?labels('services',carPath):labels('experiences',yachtPath),ch.area, ch.category, ch.title, ch.titleRu, ch.descriptionRu, ch.description, ch.specs, ch.specsRu].join(' ')
    );
  }
  for (const p of src.providers) {
    if (!visible(p)) continue;
    push(
      { group: 'services', id: p.id, title: opts.isRu && p.nameRu || p.name, subtitle: p.category, priceUsd: p.priceAmount || undefined, priceUnit: 'item' },
      `${labels('services',servicePath(p))} ${p.area||''} ${p.category} ${p.name} ${p.nameRu || ''} ${p.descriptionRu || ''} ${p.description}`
    );
  }
  for (const s of src.situations) {
    if (!visible(s)) continue;
    const title = opts.isRu ? s.titleRu : s.titleEn;
    push(
      { group: 'situations', id: s.id, title, subtitle: (opts.isRu ? s.problemRu : s.problemEn).slice(0, 90) },
      `${s.titleRu} ${s.titleEn} ${s.problemRu} ${s.problemEn} ${s.category}`
    );
  }
  for (const i of src.investments) {
    if (i.status !== undefined && i.status !== 'available') continue;
    if (!visible(i)) continue;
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

  // Match upcoming verified events and island places/guides when provided.
  const dest: Destination = opts.destinationId === 'bali' ? 'bali' : 'phuket';
  const today = editionDay(dest);
  const eventHits: DailySearchHit[] = [];
  if (Array.isArray(src.events) && src.events.length) {
    for (const a of src.events) {
      if (a.destination !== dest || !isUpcomingEvent(a, today, dest)) continue;
      const haystack = [a.area, a.venue, a.organizer, a.summary, a.topic, a.eventCategory, ...(a.tags || [])].filter(Boolean).join(' ');
      let s = opts.browse && !q ? 1 : score(q, a.title, haystack);
      if (!s && intent?.target === 'events') {
        if (intent.eventCategory && a.eventCategory === intent.eventCategory) s = 3;
        else if (intent.family && (a.eventCategory === 'family' || a.tags?.includes('family') || a.audience.includes('family'))) s = 3;
        else if (intent.free && (a.isFree || a.tags?.includes('free'))) s = 3;
        else if (intent.indoor && a.tags?.includes('indoor')) s = 3;
        else if (intent.area && canonicalArea(a.area) === intent.area) s = 2;
        else if (intent.when) s = 2;
      }
      if (s > 0) {
        const photo = a.media.find((m) => m.kind === 'image' && safeLifestyleUrl(m.url));
        eventHits.push({
          kind: 'event',
          id: a.id,
          title: a.title,
          subtitle: [a.area, a.venue].filter(Boolean).join(' · '),
          href: lifestyleArticleUrl(a),
          image: photo?.url,
          startsAt: a.event?.startsAt,
          isFree: a.isFree || a.tags?.includes('free'),
          score: s,
        });
      }
    }
  }
  const placeHits: DailySearchHit[] = [];
  if (Array.isArray(src.places) && src.places.length) {
    for (const p of src.places) {
      let s = opts.browse && !q ? 1 : score(q, p.title, `${p.area} ${p.summary} ${p.section}`);
      if (!s && intent?.area && canonicalArea(p.area) === intent.area) s = 2;
      if (!s && intent?.expVertical === 'restaurants' && p.section === 'food') s = 2;
      if (s > 0) {
        placeHits.push({
          kind: 'place',
          id: p.id,
          title: p.title,
          subtitle: p.area,
          href: p.href,
          image: p.image || undefined,
          score: s,
        });
      }
    }
  }

  return {
    groups,
    totals,
    events: eventHits.sort((a, b) => b.score - a.score).slice(0, per),
    places: placeHits.sort((a, b) => b.score - a.score).slice(0, per),
    intent,
  };
}
