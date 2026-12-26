import assert from 'node:assert/strict';
import test from 'node:test';
import { validLifestyleContent } from '../server/lifestyleContent';
import { validateEditorialSource, validateEventSubmission } from '../server/lifestyleEditorialOps';
import {
  buildDailyCollections,
  collectionCatalog,
  matchOfferingToExperienceShowcase,
} from '../src/domain/dailyCollections';
import { isUpcomingEvent, storyItem, withinPeriod } from '../src/domain/edition';
import {
  computeEditorialQuality,
  createStory,
  findEventDuplicates,
  isBatchPublishReady,
  type Story,
} from '../src/domain/editorialWorkflow';
import type { LifestyleArticle } from '../src/domain/lifestyle';
import { marketRoute, niches } from '../src/domain/marketHubs';
import {
  buildPersonalRecommendations,
  defaultDailyPreferences,
  sanitizeDailyPreferences,
} from '../src/domain/personalization';
import { parseSearchIntent } from '../src/domain/searchIntent';
import type { CatalogOffering, CharterListing } from '../src/types';
import { federatedSearch, type SearchSources } from '../src/utils/federatedSearch';

const SAMPLE_EVENT: LifestyleArticle = {
  id: 'ev-1',
  destination: 'phuket',
  kind: 'event',
  locale: 'ru',
  title: 'Джазовый вечер на пляже Бангтао',
  slug: 'jazz-evening-bangtao',
  summary: 'Живая музыка на закате с бесплатным входом для семей и жителей района.',
  body: 'Открытый концерт джазового коллектива на набережной Бангтао.',
  topic: 'weekend',
  area: 'Bangtao',
  venue: 'Laguna Grove',
  organizer: 'Phuket Jazz Collective',
  eventCategory: 'music',
  ageRange: '0+',
  coordinates: { lat: 8.0005, lng: 98.2945 },
  isFree: true,
  registrationRequired: false,
  eventStatus: 'scheduled',
  author: 'Редакция myUNO',
  checkedAt: '2026-04-10',
  audience: ['visitor', 'resident', 'family'],
  tags: ['free', 'family'],
  relatedCategories: [],
  sources: [{ title: 'Laguna Phuket Events', url: 'https://www.lagunaphuket.com/events' }],
  media: [],
  event: { startsAt: '2026-04-12T18:00:00+07:00', endsAt: '2026-04-12T21:30:00+07:00' },
  status: 'published',
  revision: 2,
  updatedAt: Date.parse('2026-04-10T10:00:00Z'),
  publishedAt: Date.parse('2026-04-10T10:00:00Z'),
};

const SAMPLE_PAST_EVENT: LifestyleArticle = {
  ...SAMPLE_EVENT,
  id: 'ev-past',
  slug: 'past-jazz-night',
  event: { startsAt: '2026-04-01T18:00:00+07:00', endsAt: '2026-04-01T21:00:00+07:00' },
};

const SAMPLE_CANCELLED_EVENT: LifestyleArticle = {
  ...SAMPLE_EVENT,
  id: 'ev-cancelled',
  slug: 'cancelled-night',
  eventStatus: 'cancelled',
};

const SAMPLE_OFFERING: CatalogOffering = {
  id: 'off-dining-1',
  destinationId: 'phuket',
  verticalId: 'restaurants',
  subcategory: 'Fine Dining',
  title: 'Beachfront Dinner in Bangtao',
  titleRu: 'Ужин у моря в Бангтао',
  area: 'Bangtao',
  pricingUnit: 'per_person',
  priceAmount: 95,
  durationLabel: '2h',
  capacity: 6,
  highlights: ['Sunset view', 'Family friendly'],
  highlightsRu: ['Вид на закат', 'Подходит с детьми'],
  customAttributes: {},
  managedByInHouseTeam: false,
  image: '',
  description: 'Romantic dinner on Bangtao beach',
  descriptionRu: 'Романтический ужин на пляже Бангтао',
  ownerId: 'partner-1',
  approvalStatus: 'approved',
};

const SAMPLE_OFFERING_SPORT: CatalogOffering = {
  ...SAMPLE_OFFERING,
  id: 'off-sport-1',
  verticalId: 'tours_excursions',
  subcategory: 'Jungle & Adventure',
  title: 'Surf lesson at Kata',
  titleRu: 'Урок серфинга на Кате',
  description: 'Surfing and active sports',
  descriptionRu: 'Спорт, серфинг и активный отдых',
  area: 'Kata',
  priceAmount: 65,
};

const SAMPLE_CHARTER: CharterListing = {
  id: 'ch-1',
  destinationId: 'phuket',
  category: 'yacht',
  title: 'Lagoon 450 Catamaran',
  titleRu: 'Катамаран Lagoon 450',
  area: 'Chalong',
  pricePerDay: 1400,
  pricePerWeek: 8400,
  capacity: 12,
  specs: 'Private island charter',
  specsRu: 'Частный выход к островам',
  image: '',
  description: 'Private catamaran charter in Phuket',
  ownerId: 'partner-1',
  approvalStatus: 'approved',
};

test('validLifestyleContent accepts canonical verified event fields and rejects invalid values', () => {
  const { id: _id, destination: _d, status: _s, revision: _r, updatedAt: _u, publishedAt: _p, ...content } = SAMPLE_EVENT;
  assert.equal(validLifestyleContent(content), true);

  assert.equal(validLifestyleContent({ ...content, coordinates: { lat: 120, lng: 98 } }), false);
  assert.equal(validLifestyleContent({ ...content, eventCategory: 'unknown_cat' }), false);
  assert.equal(validLifestyleContent({ ...content, sources: [] }), false);
});

test('validateEditorialSource and validateEventSubmission enforce HTTPS and reject unsafe payloads', () => {
  assert.ok(
    validateEditorialSource({
      name: 'Laguna Phuket Official',
      url: 'https://www.lagunaphuket.com/events',
      category: 'events',
      checkFrequency: 'daily',
      status: 'active',
      lastCheckedAt: '2026-04-10',
    }),
  );
  assert.equal(
    validateEditorialSource({
      name: 'Localhost trap',
      url: 'https://127.0.0.1/admin',
      category: 'events',
      checkFrequency: 'daily',
      status: 'active',
    }),
    null,
  );
  assert.equal(
    validateEditorialSource({
      name: 'HTTP insecure',
      url: 'http://example.com/events',
      category: 'events',
      checkFrequency: 'daily',
      status: 'active',
    }),
    null,
  );

  assert.ok(
    validateEventSubmission({
      locale: 'ru',
      title: 'Семейная ярмарка выходного дня',
      sourceUrl: 'https://phuketevents.example.org/fair',
      startsAt: '2026-04-18',
      endsAt: '2026-04-19',
      organizer: 'Boat Avenue',
      area: 'Bangtao',
      isFree: true,
    }),
  );
  assert.equal(
    validateEventSubmission({
      title: '<script>alert(1)</script>',
      sourceUrl: 'https://phuketevents.example.org/fair',
      startsAt: '2026-04-18',
    }),
    null,
  );
  assert.equal(
    validateEventSubmission({
      title: 'Inverted dates',
      sourceUrl: 'https://phuketevents.example.org/fair',
      startsAt: '2026-04-20',
      endsAt: '2026-04-18',
    }),
    null,
  );
});

test('past and cancelled events are automatically excluded from upcoming agendas and period filters', () => {
  const today = '2026-04-12'; // Sunday
  assert.equal(isUpcomingEvent(SAMPLE_EVENT, today, 'phuket'), true);
  assert.equal(isUpcomingEvent(SAMPLE_PAST_EVENT, today, 'phuket'), false);
  assert.equal(isUpcomingEvent(SAMPLE_CANCELLED_EVENT, today, 'phuket'), false);

  assert.equal(withinPeriod(storyItem(SAMPLE_EVENT), 'today', today, 'phuket'), true);
  assert.equal(withinPeriod(storyItem(SAMPLE_EVENT), 'weekend', today, 'phuket'), true);
  assert.equal(withinPeriod(storyItem(SAMPLE_EVENT), 'week', today, 'phuket'), true);
  assert.equal(withinPeriod(storyItem(SAMPLE_PAST_EVENT), 'week', today, 'phuket'), false);
  assert.equal(withinPeriod(storyItem(SAMPLE_CANCELLED_EVENT), 'today', today, 'phuket'), false);
});

test('Experiences hierarchy exposes all 9 non-duplicating showcases with stable routes', () => {
  const expNiches = niches.filter((n) => n[0] === 'experiences');
  const slugs = expNiches.map((n) => n[1]);
  assert.deepEqual(slugs, [
    'events',
    'tours',
    'yachts',
    'restaurants',
    'shows',
    'family',
    'sports',
    'wellness',
    'attractions',
  ]);
  for (const slug of slugs) {
    const resolved = marketRoute('/phuket/experiences/' + slug);
    assert.ok(resolved, `Route should resolve for /phuket/experiences/${slug}`);
    assert.equal(resolved.niche?.[1], slug);
  }
  assert.equal(matchOfferingToExperienceShowcase(SAMPLE_OFFERING_SPORT, 'hub:sports'), true);
  assert.equal(matchOfferingToExperienceShowcase(SAMPLE_OFFERING, 'hub:family'), true);
});

test('buildDailyCollections builds all 8 collections strictly from existing records without cloning', () => {
  const collections = buildDailyCollections({
    destination: 'phuket',
    locale: 'ru',
    day: '2026-04-12',
    events: [SAMPLE_EVENT, SAMPLE_PAST_EVENT, SAMPLE_CANCELLED_EVENT],
    offerings: [SAMPLE_OFFERING, SAMPLE_OFFERING_SPORT],
    charters: [SAMPLE_CHARTER],
    guides: [],
    preferredDistricts: ['Bangtao'],
  });
  assert.equal(collections.length, Object.keys(collectionCatalog).length);
  assert.equal(collections.length, 8);

  const todayCol = collections.find((c) => c.id === 'today')!;
  assert.equal(todayCol.items.some((i) => i.articleId === 'ev-1'), true);
  assert.equal(todayCol.items.some((i) => i.articleId === 'ev-past'), false);
  assert.equal(todayCol.items.some((i) => i.articleId === 'ev-cancelled'), false);

  const freeCol = collections.find((c) => c.id === 'free')!;
  assert.equal(freeCol.items.some((i) => i.articleId === 'ev-1'), true);
  assert.equal(freeCol.items.some((i) => i.offeringId === 'off-dining-1'), false);

  const nearbyCol = collections.find((c) => c.id === 'nearby')!;
  assert.equal(nearbyCol.items.some((i) => i.articleId === 'ev-1'), true);
  assert.equal(nearbyCol.items.some((i) => i.offeringId === 'off-dining-1'), true);
});

test('personalization keeps reminders opt-in by default and ranks items by district and interests', () => {
  assert.equal(defaultDailyPreferences.remindersOptIn, false);
  assert.equal(defaultDailyPreferences.kidsAges, '');

  const sanitized = sanitizeDailyPreferences({
    visitorMode: 'resident',
    familyMode: true,
    kidsAges: '5, 9',
    preferredDistricts: ['Bangtao'],
    interests: ['music', 'dining'],
    remindersOptIn: false,
  });
  assert.equal(sanitized.visitorMode, 'resident');
  assert.equal(sanitized.kidsAges, '5, 9');
  assert.equal(sanitized.remindersOptIn, false);

  const collections = buildDailyCollections({
    destination: 'phuket',
    locale: 'ru',
    day: '2026-04-12',
    events: [SAMPLE_EVENT, SAMPLE_PAST_EVENT],
    offerings: [SAMPLE_OFFERING, SAMPLE_OFFERING_SPORT],
    charters: [],
    guides: [],
    preferredDistricts: sanitized.preferredDistricts,
  });

  const recs = buildPersonalRecommendations({
    prefs: sanitized,
    destination: 'phuket',
    day: '2026-04-12',
    locale: 'ru',
    events: [SAMPLE_EVENT, SAMPLE_PAST_EVENT],
    offerings: [SAMPLE_OFFERING, SAMPLE_OFFERING_SPORT],
    guides: [],
    collections,
  });
  assert.ok(recs.length >= 2);
  assert.equal(recs[0].item.articleId, 'ev-1');
});

test('parseSearchIntent understands all 6 natural-language RU and EN user intents', () => {
  const kidsToday = parseSearchIntent('Что делать сегодня с детьми?');
  assert.equal(kidsToday?.target, 'events');
  assert.equal(kidsToday?.when, 'today');
  assert.equal(kidsToday?.family, true);

  const saturdayEvents = parseSearchIntent('Какие мероприятия будут в субботу?');
  assert.equal(saturdayEvents?.target, 'events');
  assert.equal(saturdayEvents?.when, 'weekend');

  const liveMusic = parseSearchIntent('Где послушать живую музыку?');
  assert.equal(liveMusic?.target, 'events');
  assert.equal(liveMusic?.eventCategory, 'music');

  const dinnerBangtao = parseSearchIntent('Где поужинать в Бангтао?');
  assert.equal(dinnerBangtao?.target, 'experiences');
  assert.equal(dinnerBangtao?.expVertical, 'restaurants');
  assert.equal(dinnerBangtao?.area, 'Bangtao');

  const rentCar = parseSearchIntent('Арендовать машину на неделю');
  assert.equal(rentCar?.target, 'services');
  assert.equal(rentCar?.svcCategory, 'auto_rental');

  const rentVillaMonth = parseSearchIntent('Найти виллу на месяц');
  assert.equal(rentVillaMonth?.target, 'stays');
  assert.equal(rentVillaMonth?.rentalMode, 'rent_long');

  const enKidsToday = parseSearchIntent('What to do today with kids?');
  assert.equal(enKidsToday?.target, 'events');
  assert.equal(enKidsToday?.when, 'today');
  assert.equal(enKidsToday?.family, true);
});

test('federatedSearch returns grouped Events alongside Experiences and intent metadata', () => {
  const futureEvent: LifestyleArticle = {
    ...SAMPLE_EVENT,
    event: { startsAt: '2099-04-12T18:00:00+07:00', endsAt: '2099-04-12T21:30:00+07:00' },
  };
  const sources: SearchSources = {
    complexes: [],
    stays: [],
    offerings: [SAMPLE_OFFERING],
    charters: [],
    providers: [],
    investments: [],
    situations: [],
    events: [futureEvent, SAMPLE_PAST_EVENT],
    places: [],
  };
  const result = federatedSearch('Джаз Бангтао', sources, { destinationId: 'phuket', isRu: true });
  assert.equal(result.events.length, 1);
  assert.equal(result.events[0].id, 'ev-1');

  const dinner = federatedSearch('Где поужинать в Бангтао?', sources, { destinationId: 'phuket', isRu: true });
  assert.equal(dinner.intent?.target, 'experiences');
  assert.equal(dinner.intent?.area, 'Bangtao');
});

test('editorial workflow detects duplicates, computes quality stats, and blocks batch publishing of drafts', () => {
  const t = (ru: string) => ru;
  const readyReview: Story = {
    ...createStory('phuket', 'event', 'ru'),
    id: 'story-ready',
    title: 'Воскресный маркет в Бангтао',
    slug: 'sunday-market-bangtao',
    summary: 'Еженедельный маркет с локальной едой и ремесленниками.',
    body: 'Проходит на открытой площадке каждый выходной день.',
    area: 'Bangtao',
    venue: 'Boat Avenue',
    author: 'Editor',
    checkedAt: '2026-04-10',
    sources: [{ title: 'Boat Avenue', url: 'https://boatavenuephuket.com/events' }],
    event: { startsAt: '2026-04-19', endsAt: '2026-04-19' },
    status: 'review',
    revision: 2,
  };
  const draftDup: Story = {
    ...readyReview,
    id: 'story-dup',
    slug: 'sunday-market-bangtao-2',
    status: 'draft',
  };
  assert.equal(isBatchPublishReady(readyReview, t), true);
  assert.equal(isBatchPublishReady(draftDup, t), false);

  const dups = findEventDuplicates([readyReview, draftDup]);
  assert.equal(dups.length, 1);
  assert.equal(dups[0].stories.length, 2);

  const stats = computeEditorialQuality([readyReview, draftDup], Date.parse('2026-04-12T10:00:00Z'));
  assert.equal(stats.total, 2);
  assert.equal(stats.readyToPublish, 1);
  assert.equal(stats.duplicateGroups, 1);
  assert.equal(stats.withSourcesPct, 100);
});
