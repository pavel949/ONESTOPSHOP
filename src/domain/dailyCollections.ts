import type { CatalogOffering, CharterListing } from '../types';
import { areaKey, canonicalArea, inDistricts } from './areaNames';
import {
  isEventFree,
  isUpcomingEvent,
  storyItem,
  withinPeriod,
  type Destination,
  type Language,
} from './edition';
import { lifestyleArticleUrl, safeLifestyleUrl, type LifestyleArticle } from './lifestyle';
import type { LifestyleGuide } from './lifestyleGuides';
import { privateYacht } from './marketTree';

export type DynamicCollectionId =
  | 'today'
  | 'weekend-kids'
  | 'rainy-day'
  | 'free'
  | 'romantic'
  | 'sports-active'
  | 'nearby'
  | 'week-plan';

export type CollectionItemKind = 'event' | 'activity' | 'offer' | 'place';

export interface CollectionItemRef {
  refId: string;
  kind: CollectionItemKind;
  title: string;
  subtitle: string;
  area: string;
  href: string;
  image?: string;
  alt?: string;
  startsAt?: string;
  endsAt?: string;
  isFree?: boolean;
  cost?: string;
  priceAmount?: number;
  priceUnit?: string;
  organizer?: string;
  offeringId?: string;
  charterId?: string;
  articleId?: string;
  guideId?: string;
  bookable?: boolean;
  /** Optional distance in km when user and item coordinates are both known. */
  distanceKm?: number;
}

export interface DynamicCollection {
  id: DynamicCollectionId;
  titleRu: string;
  titleEn: string;
  summaryRu: string;
  summaryEn: string;
  items: CollectionItemRef[];
  eventCount: number;
  offerCount: number;
  placeCount: number;
}

export const collectionCatalog: Record<
  DynamicCollectionId,
  { titleRu: string; titleEn: string; summaryRu: string; summaryEn: string }
> = {
  today: {
    titleRu: 'Куда пойти сегодня',
    titleEn: 'Where to go today',
    summaryRu: 'Актуальные события на сегодня, проверенные места и открытые активности.',
    summaryEn: 'Verified events happening today, places to visit and open activities.',
  },
  'weekend-kids': {
    titleRu: 'Выходные с детьми',
    titleEn: 'Weekend with kids',
    summaryRu: 'Семейные мероприятия, маршруты и безопасный досуг с детьми.',
    summaryEn: 'Family-friendly events, outings and relaxed activities with children.',
  },
  'rainy-day': {
    titleRu: 'Что делать в дождливый день',
    titleEn: 'Rainy day ideas',
    summaryRu: 'События в помещении, спа, велнес, рестораны и крытые площадки.',
    summaryEn: 'Indoor events, spa and wellness, dining and sheltered venues.',
  },
  free: {
    titleRu: 'Бесплатные развлечения',
    titleEn: 'Free things to do',
    summaryRu: 'Открытые городские события, пляжные прогулки и бесплатные маршруты.',
    summaryEn: 'Free public events, coastal walks and open island routes.',
  },
  romantic: {
    titleRu: 'Романтический вечер',
    titleEn: 'Romantic evening',
    summaryRu: 'Рестораны на закате, вечерние концерты, яхты и спокойные локации.',
    summaryEn: 'Sunset dining, evening music, private yachts and scenic spots.',
  },
  'sports-active': {
    titleRu: 'Спорт и активный отдых',
    titleEn: 'Sports & active leisure',
    summaryRu: 'Дайвинг, гольф, морские маршруты, активные туры и спортивные события.',
    summaryEn: 'Diving, golf, sea outings, active tours and sports events.',
  },
  nearby: {
    titleRu: 'Мероприятия рядом',
    titleEn: 'Happening nearby',
    summaryRu: 'События, места и активности в выбранных вами районах острова.',
    summaryEn: 'Events, places and activities in your chosen island districts.',
  },
  'week-plan': {
    titleRu: 'Планы на неделю',
    titleEn: 'Plans for the week',
    summaryRu: 'Календарь ближайших семи дней и проверенные идеи на всю неделю.',
    summaryEn: 'The next seven days of verified events and island ideas.',
  },
};

export const dynamicCollectionIds = Object.keys(collectionCatalog) as DynamicCollectionId[];

const FAMILY_RE = /family|kids|child|семья|семейн|дет|малыш|аквапарк|парк|зоопарк|слон|elephant|sanctuary|waterpark|aquarium|ката/i;
const SPORTS_RE = /sport|golf|div(e|ing)|snorkel|surf|kayak|canoe|hike|trek|cycling|yoga|fitness|muay|thai|tennis|padel|run|спорт|гольф|дайвинг|снорклинг|серф|каяк|каноэ|йога|фитнес|бег|теннис|трек/i;
const ATTRACTIONS_RE = /attraction|landmark|temple|old town|viewpoint|park|aquarium|museum|show|zipline|sanctuary|big buddha|достоприм|храм|старый город|смотров|парк|аквариум|музей|шоу|слон|водопад|waterfall|market|рынок/i;
const ROMANTIC_RE = /sunset|romantic|dinner|wine|fine dining|rooftop|jazz|acoustic|yacht|catamaran|candle|закат|романт|ужин|вино|джаз|акустик|яхт|катамаран|ресторан/i;
const INDOOR_RE = /indoor|spa|massage|wellness|museum|cinema|aquarium|workshop|cooking|gallery|restaurant|cafe|помещен|спа|массаж|велнес|музей|кино|аквариум|мастер-класс|галере|ресторан|кафе|крыт/i;

function offeringText(o: CatalogOffering): string {
  return [
    o.title,
    o.titleRu,
    o.subcategory,
    o.description,
    o.descriptionRu,
    ...(Array.isArray(o.highlights) ? o.highlights : []),
    ...(Array.isArray(o.highlightsRu) ? o.highlightsRu : []),
  ]
    .filter(Boolean)
    .join(' ');
}

/** Shared classifier for Experiences showcases so UI filters and dynamic collections stay consistent. */
export function matchOfferingToExperienceShowcase(
  o: CatalogOffering,
  showcase: string,
): boolean {
  if (showcase === 'all') return true;
  if (showcase === 'events') return false;
  if (showcase === 'hub:yachts') return o.verticalId === 'sea_programs' && privateYacht(o.subcategory);
  if (showcase === 'hub:tours') {
    return (
      o.verticalId === 'tours_excursions' ||
      (o.verticalId === 'sea_programs' && !privateYacht(o.subcategory))
    );
  }
  if (showcase === 'restaurants') return o.verticalId === 'restaurants' || o.verticalId === 'food_culture';
  if (showcase === 'shows_events') return o.verticalId === 'shows_events';
  if (showcase === 'wellness_nature') return o.verticalId === 'wellness_nature';
  const text = offeringText(o);
  if (showcase === 'hub:family') {
    return FAMILY_RE.test(text) || ['Eco & Elephants', 'Ethical Sanctuaries', 'Family'].includes(o.subcategory);
  }
  if (showcase === 'hub:sports') {
    return (
      SPORTS_RE.test(text) ||
      ['Diving & Snorkeling', 'Golf', 'Golf Tee Times', 'Jungle & Adventure', 'Sea Canoeing'].includes(o.subcategory)
    );
  }
  if (showcase === 'hub:attractions') {
    return (
      o.verticalId === 'shows_events' ||
      o.verticalId === 'tours_excursions' ||
      ATTRACTIONS_RE.test(text)
    );
  }
  return o.verticalId === showcase;
}

export function haversineKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const lat1 = a.lat * rad;
  const lat2 = b.lat * rad;
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h = sinLat * sinLat + Math.cos(lat1) * Math.cos(lat2) * sinLng * sinLng;
  return Math.round(6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h))) * 10) / 10;
}

function eventToRef(
  article: LifestyleArticle,
  userCoords?: { lat: number; lng: number },
): CollectionItemRef {
  const media = Array.isArray(article.media) ? article.media : [];
  const photo = media.find((m) => m?.kind === 'image' && safeLifestyleUrl(m.url));
  const distanceKm =
    userCoords && article.coordinates ? haversineKm(userCoords, article.coordinates) : undefined;
  return {
    refId: 'article-' + article.id,
    kind: 'event',
    title: article.title,
    subtitle: article.venue || article.summary,
    area: article.area,
    href: lifestyleArticleUrl(article),
    image: photo?.url,
    alt: photo?.alt || article.title,
    startsAt: article.event?.startsAt,
    endsAt: article.event?.endsAt,
    isFree: isEventFree(article),
    cost: article.cost,
    organizer: article.organizer,
    articleId: article.id,
    offeringId: article.bookableOfferingId,
    bookable: Boolean(article.bookableOfferingId),
    distanceKm,
  };
}

function offeringToRef(
  o: CatalogOffering,
  destination: string,
  locale: Language,
): CollectionItemRef {
  const isRu = locale === 'ru';
  const title = (isRu && o.titleRu) || o.title;
  const subtitle = (isRu && o.descriptionRu) || o.description || o.subcategory;
  const isActivity = o.verticalId === 'wellness_nature' || o.offerType === 'lesson';
  const params = new URLSearchParams({
    tab: 'experiences',
    dest: destination,
    lang: locale,
    exp: o.verticalId,
    q: title,
  });
  return {
    refId: 'offer-' + o.id,
    kind: isActivity ? 'activity' : 'offer',
    title,
    subtitle,
    area: o.area || (isRu ? 'Пхукет' : 'Phuket'),
    href: `/${destination}/experiences?${params.toString()}`,
    image: o.image || undefined,
    alt: title,
    priceAmount: o.priceAmount > 0 ? o.priceAmount : undefined,
    priceUnit: o.pricingUnit,
    offeringId: o.id,
    bookable: true,
  };
}

function charterToRef(
  c: CharterListing,
  destination: string,
  locale: Language,
): CollectionItemRef {
  const isRu = locale === 'ru';
  const params = new URLSearchParams({
    tab: 'experiences',
    dest: destination,
    lang: locale,
    exp: 'hub:yachts',
    q: c.title,
  });
  return {
    refId: 'charter-' + c.id,
    kind: 'offer',
    title: (isRu && c.titleRu) || c.title,
    subtitle: (isRu && c.specsRu) || c.specs || (isRu ? 'Частный чартер' : 'Private charter'),
    area: c.area || (isRu ? 'Пхукет' : 'Phuket'),
    href: `/${destination}/experiences/yachts?${params.toString()}`,
    image: c.image || undefined,
    alt: (isRu && c.titleRu) || c.title,
    priceAmount: c.pricePerDay > 0 ? c.pricePerDay : undefined,
    priceUnit: isRu ? 'день' : 'day',
    charterId: c.id,
    bookable: true,
  };
}

function guideToRef(g: LifestyleGuide): CollectionItemRef {
  return {
    refId: 'guide-' + g.id,
    kind: 'place',
    title: g.title,
    subtitle: g.summary,
    area: g.area,
    href: g.href,
    image: g.image || undefined,
    alt: g.alt || g.title,
    isFree: true,
    guideId: g.id,
    bookable: false,
  };
}

function dedupe(refs: CollectionItemRef[], limit = 12): CollectionItemRef[] {
  const seen = new Set<string>();
  const out: CollectionItemRef[] = [];
  for (const r of refs) {
    if (seen.has(r.refId)) continue;
    seen.add(r.refId);
    out.push(r);
    if (out.length >= limit) break;
  }
  return out;
}

export interface BuildCollectionsInput {
  destination: Destination;
  locale: Language;
  day: string;
  events: LifestyleArticle[];
  offerings: CatalogOffering[];
  charters?: CharterListing[];
  guides?: LifestyleGuide[];
  preferredDistricts?: string[];
  userCoords?: { lat: number; lng: number };
}

/**
 * Dynamically assembles the 8 daily destination collections exclusively from
 * verified published events, approved catalog offerings/charters, and real guides.
 * Never clones underlying records or invents missing items.
 */
export function buildDailyCollections(input: BuildCollectionsInput): DynamicCollection[] {
  const {
    destination,
    locale,
    day,
    events,
    offerings,
    charters = [],
    guides = [],
    preferredDistricts = [],
    userCoords,
  } = input;

  const activeEvents = events
    .filter((a) => isUpcomingEvent(a, day, destination))
    .sort((a, b) => (a.event?.startsAt || '').localeCompare(b.event?.startsAt || ''));

  const approvedOffers = offerings.filter(
    (o) => o.approvalStatus === 'approved' && o.destinationId === destination,
  );
  const approvedYachts = charters.filter(
    (c) => c.approvalStatus === 'approved' && c.destinationId === destination && c.category === 'yacht',
  );

  const eventItems = activeEvents.map((a) => ({ article: a, item: storyItem(a), ref: eventToRef(a, userCoords) }));
  const normalizedDistricts = preferredDistricts.map(canonicalArea).filter(Boolean);

  const matchesArea = (area: string) =>
    normalizedDistricts.length > 0 && inDistricts(area, normalizedDistricts);

  const build = (id: DynamicCollectionId, raw: CollectionItemRef[]): DynamicCollection => {
    const items = dedupe(raw, 12);
    const meta = collectionCatalog[id];
    return {
      id,
      ...meta,
      items,
      eventCount: items.filter((i) => i.kind === 'event').length,
      offerCount: items.filter((i) => i.kind === 'offer' || i.kind === 'activity').length,
      placeCount: items.filter((i) => i.kind === 'place').length,
    };
  };

  // 1. Today
  const todayEvents = eventItems
    .filter(({ item }) => withinPeriod(item, 'today', day, destination))
    .map((x) => x.ref);
  const todayPlaces = guides
    .filter((g) => g.section === 'today' || g.section === 'things' || g.section === 'food')
    .slice(0, 4)
    .map(guideToRef);
  const todayOffers = approvedOffers
    .filter((o) => o.verticalId === 'restaurants' || o.verticalId === 'wellness_nature' || o.verticalId === 'shows_events')
    .slice(0, 4)
    .map((o) => offeringToRef(o, destination, locale));

  // 2. Weekend with kids
  const kidsEvents = eventItems
    .filter(({ article, item }) => {
      const fam = withinPeriod(item, 'family', day, destination);
      const soon = withinPeriod(item, 'weekend', day, destination) || withinPeriod(item, 'week', day, destination);
      return fam && (soon || article.eventCategory === 'family');
    })
    .map((x) => x.ref);
  const kidsOffers = approvedOffers
    .filter((o) => matchOfferingToExperienceShowcase(o, 'hub:family'))
    .slice(0, 6)
    .map((o) => offeringToRef(o, destination, locale));
  const kidsPlaces = guides
    .filter((g) => FAMILY_RE.test(g.title + ' ' + g.summary) || g.id.includes('kata') || g.id.includes('school'))
    .slice(0, 4)
    .map(guideToRef);

  // 3. Rainy day
  const rainyEvents = eventItems
    .filter(({ article, item }) => withinPeriod(item, 'indoor', day, destination) || INDOOR_RE.test(article.title + ' ' + (article.venue || '')))
    .map((x) => x.ref);
  const rainyOffers = approvedOffers
    .filter((o) => o.verticalId === 'wellness_nature' || o.verticalId === 'restaurants' || INDOOR_RE.test(offeringText(o)))
    .slice(0, 6)
    .map((o) => offeringToRef(o, destination, locale));
  const rainyPlaces = guides
    .filter((g) => g.section === 'food' || INDOOR_RE.test(g.title + ' ' + g.summary))
    .slice(0, 4)
    .map(guideToRef);

  // 4. Free things to do
  const freeEvents = eventItems
    .filter(({ article }) => isEventFree(article))
    .map((x) => x.ref);
  const freePlaces = guides
    .filter((g) => g.section === 'areas' || g.section === 'things' || g.section === 'today')
    .slice(0, 6)
    .map(guideToRef);

  // 5. Romantic evening
  const romanticEvents = eventItems
    .filter(({ article }) =>
      article.eventCategory === 'music' ||
      article.eventCategory === 'nightlife' ||
      article.eventCategory === 'food' ||
      ROMANTIC_RE.test(article.title + ' ' + article.summary + ' ' + (article.tags || []).join(' ')),
    )
    .map((x) => x.ref);
  const romanticOffers = approvedOffers
    .filter((o) => o.verticalId === 'restaurants' || ROMANTIC_RE.test(offeringText(o)))
    .slice(0, 5)
    .map((o) => offeringToRef(o, destination, locale));
  const romanticYachts = approvedYachts.slice(0, 3).map((c) => charterToRef(c, destination, locale));
  const romanticPlaces = guides
    .filter((g) => g.section === 'food' || ROMANTIC_RE.test(g.title + ' ' + g.summary))
    .slice(0, 3)
    .map(guideToRef);

  // 6. Sports & active
  const sportEvents = eventItems
    .filter(({ article }) => article.eventCategory === 'sports' || SPORTS_RE.test(article.title + ' ' + article.summary))
    .map((x) => x.ref);
  const sportOffers = approvedOffers
    .filter((o) => matchOfferingToExperienceShowcase(o, 'hub:sports'))
    .slice(0, 6)
    .map((o) => offeringToRef(o, destination, locale));
  const sportPlaces = guides
    .filter((g) => SPORTS_RE.test(g.title + ' ' + g.summary))
    .slice(0, 3)
    .map(guideToRef);

  // 7. Nearby (by preferred districts or distance; falls back to district-tagged events & places)
  const nearbyEvents = eventItems
    .filter(({ article }) => (normalizedDistricts.length > 0 ? matchesArea(article.area) : Boolean(article.area)))
    .sort((a, b) => (a.ref.distanceKm ?? 999) - (b.ref.distanceKm ?? 999))
    .map((x) => x.ref);
  const nearbyOffers = approvedOffers
    .filter((o) => (normalizedDistricts.length > 0 ? matchesArea(o.area) : Boolean(o.area)))
    .slice(0, 5)
    .map((o) => offeringToRef(o, destination, locale));
  const nearbyPlaces = guides
    .filter((g) =>
      normalizedDistricts.length > 0
        ? normalizedDistricts.some((d) => areaKey(d) === areaKey(g.area))
        : g.section === 'areas' || g.section === 'food',
    )
    .slice(0, 4)
    .map(guideToRef);

  // 8. Week plan
  const weekEvents = eventItems
    .filter(({ item }) => withinPeriod(item, 'week', day, destination))
    .map((x) => x.ref);
  const weekFallback = weekEvents.length > 0 ? weekEvents : eventItems.slice(0, 6).map((x) => x.ref);
  const weekOffers = approvedOffers.slice(0, 4).map((o) => offeringToRef(o, destination, locale));
  const weekPlaces = guides.slice(0, 4).map(guideToRef);

  return [
    build('today', [...todayEvents, ...todayPlaces, ...todayOffers]),
    build('weekend-kids', [...kidsEvents, ...kidsOffers, ...kidsPlaces]),
    build('rainy-day', [...rainyEvents, ...rainyOffers, ...rainyPlaces]),
    build('free', [...freeEvents, ...freePlaces]),
    build('romantic', [...romanticEvents, ...romanticOffers, ...romanticYachts, ...romanticPlaces]),
    build('sports-active', [...sportEvents, ...sportOffers, ...sportPlaces]),
    build('nearby', [...nearbyEvents, ...nearbyOffers, ...nearbyPlaces]),
    build('week-plan', [...weekFallback, ...weekOffers, ...weekPlaces]),
  ];
}
