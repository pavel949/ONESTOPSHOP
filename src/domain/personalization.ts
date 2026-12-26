import { useCallback, useEffect, useState } from 'react';
import type { CatalogOffering } from '../types';
import { areaKey, canonicalArea, inDistricts } from './areaNames';
import type { CollectionItemRef, DynamicCollection, DynamicCollectionId } from './dailyCollections';
import { isUpcomingEvent, type Destination, type Language } from './edition';
import { editionAction, savedItems, savedKey } from './editionActions';
import { lifestyleArticleUrl, safeLifestyleUrl, type LifestyleArticle } from './lifestyle';
import type { LifestyleGuide } from './lifestyleGuides';

export type VisitorMode = 'tourist' | 'resident';

export const interestIds = [
  'sports',
  'music',
  'dining',
  'culture',
  'family',
  'wellness',
  'markets',
  'outdoors',
] as const;
export type InterestId = (typeof interestIds)[number];

export const interestLabels: Record<InterestId, [ru: string, en: string]> = {
  sports: ['Спорт и активность', 'Sports & active'],
  music: ['Музыка и концерты', 'Music & live'],
  dining: ['Гастрономия', 'Dining & food'],
  culture: ['Культура и искусство', 'Culture & art'],
  family: ['С детьми', 'Family & kids'],
  wellness: ['Спа и велнес', 'Spa & wellness'],
  markets: ['Ярмарки и маркеты', 'Markets & fairs'],
  outdoors: ['Море и природа', 'Sea & outdoors'],
};

export interface PersonalReminder {
  id: string;
  itemKey: string;
  title: string;
  date: string;
  href: string;
  kind: 'event' | 'collection' | 'offer' | 'place';
}

export interface DailyPreferences {
  visitorMode: VisitorMode;
  familyMode: boolean;
  /** Strictly optional and voluntary. Never requested or required. */
  kidsAges: string;
  preferredDistricts: string[];
  interests: InterestId[];
  followedCategories: string[];
  followedOrganizers: string[];
  savedCollections: DynamicCollectionId[];
  /** Opt-in only. Defaults to false until explicitly enabled by the user. */
  remindersOptIn: boolean;
  reminders: PersonalReminder[];
}

export const defaultDailyPreferences: DailyPreferences = {
  visitorMode: 'tourist',
  familyMode: false,
  kidsAges: '',
  preferredDistricts: [],
  interests: [],
  followedCategories: [],
  followedOrganizers: [],
  savedCollections: [],
  remindersOptIn: false,
  reminders: [],
};

const PREFS_EVENT = 'myuno:daily-prefs-updated';
const prefsKey = (destination: string) => `myuno:daily:prefs:${destination}`;

export function sanitizeDailyPreferences(raw: unknown): DailyPreferences {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ...defaultDailyPreferences };
  const r = raw as Record<string, unknown>;
  const strList = (v: unknown, max = 20): string[] =>
    Array.isArray(v)
      ? Array.from(new Set(v.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).map((x) => x.trim().slice(0, 80)))).slice(0, max)
      : [];
  const validInterests = strList(r.interests, 12).filter((i): i is InterestId =>
    (interestIds as readonly string[]).includes(i),
  );
  const validCollections = strList(r.savedCollections, 12) as DynamicCollectionId[];
  const reminders: PersonalReminder[] = Array.isArray(r.reminders)
    ? r.reminders
        .filter(
          (item): item is PersonalReminder =>
            Boolean(item) &&
            typeof item === 'object' &&
            typeof (item as PersonalReminder).id === 'string' &&
            typeof (item as PersonalReminder).title === 'string' &&
            typeof (item as PersonalReminder).date === 'string',
        )
        .slice(0, 50)
    : [];
  return {
    visitorMode: r.visitorMode === 'resident' ? 'resident' : 'tourist',
    familyMode: r.familyMode === true,
    kidsAges: typeof r.kidsAges === 'string' ? r.kidsAges.slice(0, 40) : '',
    preferredDistricts: strList(r.preferredDistricts, 10).map(canonicalArea),
    interests: validInterests,
    followedCategories: strList(r.followedCategories, 12),
    followedOrganizers: strList(r.followedOrganizers, 24),
    savedCollections: validCollections,
    remindersOptIn: r.remindersOptIn === true,
    reminders,
  };
}

export function readDailyPreferences(destination: string): DailyPreferences {
  try {
    const raw = localStorage.getItem(prefsKey(destination));
    if (!raw) return { ...defaultDailyPreferences };
    return sanitizeDailyPreferences(JSON.parse(raw));
  } catch {
    return { ...defaultDailyPreferences };
  }
}

export function writeDailyPreferences(destination: string, prefs: DailyPreferences): void {
  try {
    localStorage.setItem(prefsKey(destination), JSON.stringify(sanitizeDailyPreferences(prefs)));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(PREFS_EVENT, { detail: { destination } }));
    }
  } catch {
    // Ignore storage quota or private-mode failures cleanly.
  }
}

export function hasCustomPreferences(prefs: DailyPreferences): boolean {
  return (
    prefs.visitorMode === 'resident' ||
    prefs.familyMode ||
    prefs.preferredDistricts.length > 0 ||
    prefs.interests.length > 0 ||
    prefs.followedCategories.length > 0 ||
    prefs.followedOrganizers.length > 0
  );
}

export function useDailyPreferences(destination: Destination) {
  const [prefs, setPrefs] = useState<DailyPreferences>(() => readDailyPreferences(destination));
  const [savedStoryKeys, setSavedStoryKeys] = useState<string[]>(() => savedItems(destination));

  useEffect(() => {
    setPrefs(readDailyPreferences(destination));
    setSavedStoryKeys(savedItems(destination));
  }, [destination]);

  useEffect(() => {
    const sync = (event: Event) => {
      const detail = (event as CustomEvent<{ destination?: string }>).detail;
      if (!detail?.destination || detail.destination === destination) {
        setPrefs(readDailyPreferences(destination));
        setSavedStoryKeys(savedItems(destination));
      }
    };
    window.addEventListener(PREFS_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(PREFS_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, [destination]);

  const updatePrefs = useCallback(
    (patch: Partial<DailyPreferences> | ((prev: DailyPreferences) => DailyPreferences)) => {
      setPrefs((prev) => {
        const next = sanitizeDailyPreferences(typeof patch === 'function' ? patch(prev) : { ...prev, ...patch });
        writeDailyPreferences(destination, next);
        return next;
      });
    },
    [destination],
  );

  const toggleSavedStory = useCallback(
    (key: string, article?: LifestyleArticle) => {
      setSavedStoryKeys((prev) => {
        const exists = prev.includes(key);
        const next = exists ? prev.filter((k) => k !== key) : [key, ...prev].slice(0, 100);
        try {
          localStorage.setItem(savedKey(destination), JSON.stringify(next));
          window.dispatchEvent(new CustomEvent(PREFS_EVENT, { detail: { destination } }));
        } catch {
          return prev;
        }
        if (!exists) editionAction(destination, 'save', article);
        return next;
      });
    },
    [destination],
  );

  const toggleCollection = useCallback(
    (id: DynamicCollectionId) => {
      updatePrefs((prev) => ({
        ...prev,
        savedCollections: prev.savedCollections.includes(id)
          ? prev.savedCollections.filter((c) => c !== id)
          : [id, ...prev.savedCollections],
      }));
    },
    [updatePrefs],
  );

  const toggleFollowCategory = useCallback(
    (category: string) => {
      const norm = category.trim().toLowerCase();
      if (!norm) return;
      updatePrefs((prev) => ({
        ...prev,
        followedCategories: prev.followedCategories.includes(norm)
          ? prev.followedCategories.filter((c) => c !== norm)
          : [norm, ...prev.followedCategories],
      }));
    },
    [updatePrefs],
  );

  const toggleFollowOrganizer = useCallback(
    (organizer: string) => {
      const clean = organizer.trim();
      if (!clean) return;
      updatePrefs((prev) => ({
        ...prev,
        followedOrganizers: prev.followedOrganizers.includes(clean)
          ? prev.followedOrganizers.filter((o) => o !== clean)
          : [clean, ...prev.followedOrganizers],
      }));
    },
    [updatePrefs],
  );

  const toggleReminder = useCallback(
    (item: Omit<PersonalReminder, 'id'>) => {
      updatePrefs((prev) => {
        const existing = prev.reminders.find((r) => r.itemKey === item.itemKey);
        if (existing) {
          return { ...prev, reminders: prev.reminders.filter((r) => r.itemKey !== item.itemKey) };
        }
        const entry: PersonalReminder = { ...item, id: `${item.itemKey}:${item.date}` };
        return { ...prev, reminders: [entry, ...prev.reminders].slice(0, 50) };
      });
    },
    [updatePrefs],
  );

  return {
    prefs,
    savedStoryKeys,
    updatePrefs,
    toggleSavedStory,
    toggleCollection,
    toggleFollowCategory,
    toggleFollowOrganizer,
    toggleReminder,
  };
}

export interface PersonalRecommendation {
  item: CollectionItemRef;
  score: number;
  reasonRu: string;
  reasonEn: string;
}

const interestKeywords: Record<InterestId, RegExp> = {
  sports: /sport|golf|div|surf|yoga|run|active|спорт|гольф|дайвинг|серф|йога|актив/i,
  music: /music|concert|jazz|live|dj|музык|концерт|джаз|жив/i,
  dining: /food|restaurant|dinner|cafe|brunch|gastro|ресторан|еда|ужин|кафе|гастро/i,
  culture: /culture|art|exhibition|temple|old town|museum|культур|искусств|выставк|храм|музей|старый город/i,
  family: /family|kids|child|семья|семейн|дет/i,
  wellness: /spa|wellness|massage|retreat|спа|велнес|массаж/i,
  markets: /market|fair|craft|ярмарк|маркет|рынок/i,
  outdoors: /beach|island|sea|yacht|nature|waterfall|пляж|остров|мор|яхт|природ|водопад/i,
};

/** Ranks real published events, offerings and guides against the user's preferences. */
export function buildPersonalRecommendations(input: {
  prefs: DailyPreferences;
  events: LifestyleArticle[];
  offerings: CatalogOffering[];
  guides: LifestyleGuide[];
  collections: DynamicCollection[];
  day: string;
  destination: Destination;
  locale: Language;
  limit?: number;
}): PersonalRecommendation[] {
  const { prefs, events, offerings, guides, day, destination, locale, limit = 6 } = input;
  const isRu = locale === 'ru';
  const scored: PersonalRecommendation[] = [];

  const activeEvents = events.filter((a) => isUpcomingEvent(a, day, destination));
  for (const a of activeEvents) {
    let score = 2; // upcoming verified event base
    let reasonRu = 'Ближайшее проверенное событие';
    let reasonEn = 'Upcoming verified event';

    if (a.organizer && prefs.followedOrganizers.includes(a.organizer)) {
      score += 8;
      reasonRu = `Организатор из ваших подписок · ${a.organizer}`;
      reasonEn = `Followed organizer · ${a.organizer}`;
    }
    if (a.eventCategory && prefs.followedCategories.includes(a.eventCategory)) {
      score += 6;
      reasonRu = 'Категория из ваших подписок';
      reasonEn = 'From your followed categories';
    }
    if (prefs.preferredDistricts.length > 0 && inDistricts(a.area, prefs.preferredDistricts)) {
      score += 5;
      reasonRu = `Рядом · ${a.area}`;
      reasonEn = `Nearby · ${a.area}`;
    }
    const audience = Array.isArray(a.audience) ? a.audience : [];
    if (
      prefs.familyMode &&
      (a.eventCategory === 'family' ||
        a.tags?.includes('family') ||
        audience.includes('family'))
    ) {
      score += 5;
      reasonRu = 'Подходит для отдыха с детьми';
      reasonEn = 'Suitable for families with kids';
    }
    if (prefs.visitorMode === 'resident' && audience.includes('resident')) {
      score += 3;
    }
    const text = [a.title, a.summary, a.topic, a.eventCategory, ...(Array.isArray(a.tags) ? a.tags : [])].join(' ');
    for (const interest of prefs.interests) {
      if (interestKeywords[interest].test(text)) {
        score += 4;
        reasonRu = `По вашему интересу · ${interestLabels[interest][0]}`;
        reasonEn = `Matches your interest · ${interestLabels[interest][1]}`;
        break;
      }
    }
    const media = Array.isArray(a.media) ? a.media : [];
    const photo = media.find((m) => m?.kind === 'image' && safeLifestyleUrl(m.url));
    scored.push({
      score,
      reasonRu,
      reasonEn,
      item: {
        refId: 'article-' + a.id,
        kind: 'event',
        title: a.title,
        subtitle: a.venue || a.summary,
        area: a.area,
        href: lifestyleArticleUrl(a),
        image: photo?.url,
        alt: photo?.alt || a.title,
        startsAt: a.event?.startsAt,
        endsAt: a.event?.endsAt,
        isFree: a.isFree || a.tags?.includes('free'),
        cost: a.cost,
        organizer: a.organizer,
        articleId: a.id,
        offeringId: a.bookableOfferingId,
        bookable: Boolean(a.bookableOfferingId),
      },
    });
  }

  // Score approved offerings when they match user interests or preferred districts
  const approvedOffers = offerings.filter(
    (o) => o.approvalStatus === 'approved' && o.destinationId === destination,
  );
  for (const o of approvedOffers) {
    let score = 0;
    let reasonRu = 'Проверенное впечатление';
    let reasonEn = 'Verified experience';
    const text = [o.title, o.titleRu, o.subcategory, o.description, o.descriptionRu].filter(Boolean).join(' ');

    if (prefs.preferredDistricts.length > 0 && inDistricts(o.area, prefs.preferredDistricts)) {
      score += 4;
      reasonRu = `В вашем районе · ${o.area}`;
      reasonEn = `In your district · ${o.area}`;
    }
    if (prefs.familyMode && interestKeywords.family.test(text)) {
      score += 4;
      reasonRu = 'Семейный формат';
      reasonEn = 'Family friendly';
    }
    for (const interest of prefs.interests) {
      if (interestKeywords[interest].test(text)) {
        score += 4;
        reasonRu = `По вашему интересу · ${interestLabels[interest][0]}`;
        reasonEn = `Matches your interest · ${interestLabels[interest][1]}`;
        break;
      }
    }
    if (score > 0 || scored.length < limit) {
      const title = (isRu && o.titleRu) || o.title;
      const params = new URLSearchParams({
        tab: 'experiences',
        dest: destination,
        lang: locale,
        exp: o.verticalId,
        q: title,
      });
      scored.push({
        score: score || 1,
        reasonRu,
        reasonEn,
        item: {
          refId: 'offer-' + o.id,
          kind: 'offer',
          title,
          subtitle: (isRu && o.descriptionRu) || o.description || o.subcategory,
          area: o.area || (isRu ? 'Пхукет' : 'Phuket'),
          href: `/${destination}/experiences?${params.toString()}`,
          image: o.image || undefined,
          alt: title,
          priceAmount: o.priceAmount > 0 ? o.priceAmount : undefined,
          priceUnit: o.pricingUnit,
          offeringId: o.id,
          bookable: true,
        },
      });
    }
  }

  // Score guides (especially helpful for residents & preferred districts)
  for (const g of guides) {
    let score = 0;
    let reasonRu = 'Гид по острову';
    let reasonEn = 'Island guide';
    if (prefs.visitorMode === 'resident' && g.section === 'living') {
      score += 5;
      reasonRu = 'Для жизни на острове';
      reasonEn = 'For island residents';
    }
    if (prefs.preferredDistricts.some((d) => areaKey(d) === areaKey(g.area))) {
      score += 4;
      reasonRu = `Ваш район · ${g.area}`;
      reasonEn = `Your area · ${g.area}`;
    }
    for (const interest of prefs.interests) {
      if (interestKeywords[interest].test(g.title + ' ' + g.summary)) {
        score += 3;
        reasonRu = `По вашему интересу · ${interestLabels[interest][0]}`;
        reasonEn = `Matches your interest · ${interestLabels[interest][1]}`;
        break;
      }
    }
    if (score > 0) {
      scored.push({
        score,
        reasonRu,
        reasonEn,
        item: {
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
        },
      });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .filter((entry, idx, list) => list.findIndex((x) => x.item.refId === entry.item.refId) === idx)
    .slice(0, limit);
}
