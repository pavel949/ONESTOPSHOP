import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bell,
  Bookmark,
  Calendar,
  Check,
  Compass,
  SlidersHorizontal,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import type { CatalogOffering, CharterListing } from '../types';
import { useLanguage } from '../i18n';
import { useCurrency } from '../currency';
import { areaLabel, phuketDistricts } from '../domain/areaNames';
import {
  buildDailyCollections,
  collectionCatalog,
  type CollectionItemRef,
  type DynamicCollectionId,
} from '../domain/dailyCollections';
import {
  editionDay,
  isUpcomingEvent,
  readableDate,
  storyItem,
  withinPeriod,
  type Destination,
  type Language,
} from '../domain/edition';
import { lifestyleGuides } from '../domain/lifestyleGuides';
import { niches, type Hub, type Niche } from '../domain/marketHubs';
import {
  buildPersonalRecommendations,
  hasCustomPreferences,
  interestIds,
  interestLabels,
  useDailyPreferences,
  type InterestId,
} from '../domain/personalization';
import { useGuides } from '../services/guidesLive';
import { usePublishedArticles } from './LifestyleSuggestions';
import DestinationWeatherStrip from './DestinationWeatherStrip';

type PulseTab = 'today' | 'weekend' | 'kids' | 'nearby' | 'for-you';

interface DailyDestinationHomeProps {
  destinationId: string;
  destinationName: string;
  offerings: CatalogOffering[];
  charters: CharterListing[];
  onOpenMarket: (entry: Hub | Niche) => void;
  onOpenEventsWithParams: (params: Record<string, string>) => void;
  onOpenTripPlan: () => void;
  onOpenSituations: () => void;
}

const POPULAR_PHUKET_DISTRICTS = [
  'Bangtao',
  'Kamala',
  'Surin',
  'Layan',
  'Rawai',
  'Kata',
  'Karon',
  'Patong',
  'Chalong',
  'Phuket Town',
];

export default function DailyDestinationHome({
  destinationId,
  destinationName,
  offerings,
  charters,
  onOpenMarket,
  onOpenEventsWithParams,
  onOpenTripPlan,
  onOpenSituations,
}: DailyDestinationHomeProps) {
  const { t, lang } = useLanguage();
  const { formatPrice } = useCurrency();
  const editionDest: Destination = destinationId === 'bali' ? 'bali' : 'phuket';
  const editionLang: Language = lang === 'ru' ? 'ru' : 'en';
  const supportsEditorial = destinationId === 'phuket' || destinationId === 'bali';

  const feed = usePublishedArticles(editionDest, 120);
  const { rows: guideRows } = useGuides();
  const {
    prefs,
    savedStoryKeys,
    updatePrefs,
    toggleSavedStory,
    toggleCollection,
    toggleFollowOrganizer,
    toggleReminder,
  } = useDailyPreferences(editionDest);

  const [pulseTab, setPulseTab] = useState<PulseTab>('today');
  const [selectedCollectionId, setSelectedCollectionId] = useState<DynamicCollectionId>('today');
  const [prefsOpen, setPrefsOpen] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  const collectionsRef = useRef<HTMLDivElement>(null);

  const localDay = useMemo(() => editionDay(editionDest), [editionDest]);
  const readableToday = useMemo(
    () => readableDate(localDay, editionLang, editionDest, true),
    [localDay, editionLang, editionDest],
  );

  const upcomingEvents = useMemo(() => {
    if (!supportsEditorial) return [];
    return feed.articles
      .filter((a) => isUpcomingEvent(a, localDay, editionDest))
      .sort((a, b) => (a.event?.startsAt || '').localeCompare(b.event?.startsAt || ''));
  }, [feed.articles, supportsEditorial, localDay, editionDest]);

  const guides = useMemo(
    () => (editionDest === 'phuket' ? lifestyleGuides(editionLang, guideRows) : []),
    [editionDest, editionLang, guideRows],
  );

  const collections = useMemo(
    () =>
      buildDailyCollections({
        destination: editionDest,
        locale: editionLang,
        day: localDay,
        events: upcomingEvents,
        offerings,
        charters,
        guides,
        preferredDistricts: prefs.preferredDistricts,
      }),
    [editionDest, editionLang, localDay, upcomingEvents, offerings, charters, guides, prefs.preferredDistricts],
  );

  const collectionMap = useMemo(
    () => new Map(collections.map((c) => [c.id, c])),
    [collections],
  );

  const personalRecs = useMemo(
    () =>
      buildPersonalRecommendations({
        prefs,
        events: upcomingEvents,
        offerings,
        guides,
        collections,
        day: localDay,
        destination: editionDest,
        locale: editionLang,
        limit: 6,
      }),
    [prefs, upcomingEvents, offerings, guides, collections, localDay, editionDest, editionLang],
  );

  const weekendEvents = useMemo(
    () =>
      upcomingEvents.filter((a) => {
        const item = storyItem(a);
        return (
          withinPeriod(item, 'tomorrow', localDay, editionDest) ||
          withinPeriod(item, 'weekend', localDay, editionDest)
        );
      }),
    [upcomingEvents, localDay, editionDest],
  );

  const pulseItems: Array<{ item: CollectionItemRef; reason?: string }> = useMemo(() => {
    if (pulseTab === 'for-you') {
      return personalRecs.map((rec) => ({
        item: rec.item,
        reason: t(rec.reasonRu, rec.reasonEn),
      }));
    }
    if (pulseTab === 'weekend') {
      const fromEvents: CollectionItemRef[] = weekendEvents.map((a) => ({
        refId: 'article-' + a.id,
        kind: 'event',
        title: a.title,
        subtitle: a.venue || a.summary,
        area: a.area,
        href: `/lifestyle/${a.destination}/articles/${a.slug}?lang=${a.locale}`,
        image: a.media.find((m) => m.kind === 'image')?.url,
        startsAt: a.event?.startsAt,
        endsAt: a.event?.endsAt,
        isFree: a.isFree || a.tags?.includes('free'),
        cost: a.cost,
        organizer: a.organizer,
        articleId: a.id,
        bookable: Boolean(a.bookableOfferingId),
      }));
      const weekCol = collectionMap.get('week-plan')?.items || [];
      const merged = [...fromEvents, ...weekCol].filter(
        (x, i, arr) => arr.findIndex((y) => y.refId === x.refId) === i,
      );
      return merged.slice(0, 6).map((item) => ({ item }));
    }
    const id: DynamicCollectionId =
      pulseTab === 'today' ? 'today' : pulseTab === 'kids' ? 'weekend-kids' : 'nearby';
    return (collectionMap.get(id)?.items || []).slice(0, 6).map((item) => ({ item }));
  }, [pulseTab, personalRecs, weekendEvents, collectionMap, t]);

  const activeCollection = collectionMap.get(selectedCollectionId) || collections[0];
  const savedTotal =
    savedStoryKeys.length + prefs.savedCollections.length + prefs.reminders.length;
  const customized = hasCustomPreferences(prefs);

  const districtOptions =
    destinationId === 'phuket' ? POPULAR_PHUKET_DISTRICTS : phuketDistricts.slice(0, 6);

  const toggleDistrict = (area: string) => {
    updatePrefs((prev) => ({
      ...prev,
      preferredDistricts: prev.preferredDistricts.includes(area)
        ? prev.preferredDistricts.filter((d) => d !== area)
        : [...prev.preferredDistricts, area],
    }));
  };

  const toggleInterest = (id: InterestId) => {
    updatePrefs((prev) => ({
      ...prev,
      interests: prev.interests.includes(id)
        ? prev.interests.filter((x) => x !== id)
        : [...prev.interests, id],
    }));
  };

  const experienceShowcases = useMemo(
    () => niches.filter((n) => n[0] === 'experiences'),
    [],
  );

  const kindCopy = (kind: CollectionItemRef['kind']) =>
    kind === 'event'
      ? t('Событие', 'Event')
      : kind === 'activity'
        ? t('Регулярная активность', 'Regular activity')
        : kind === 'offer'
          ? t('Предложение', 'Supplier offer')
          : t('Место и маршрут', 'Place & guide');

  const tabs: Array<{ id: PulseTab; label: string }> = [
    { id: 'today', label: t(`Сегодня · ${destinationName}`, `Today in ${destinationName}`) },
    { id: 'kids', label: t('С детьми', 'With kids') },
    { id: 'nearby', label: t('Рядом', 'Nearby') },
    { id: 'weekend', label: t('Завтра и выходные', 'Tomorrow & weekend') },
    { id: 'for-you', label: t('Для вас', 'For you') },
  ];

  const renderCard = (item: CollectionItemRef, reason?: string) => {
    const isSaved = savedStoryKeys.includes(item.refId);
    const inCalendar = prefs.reminders.some((r) => r.itemKey === item.refId);
    const dateText = item.startsAt
      ? readableDate(item.startsAt, editionLang, editionDest, false)
      : '';
    const meta = [kindCopy(item.kind), dateText, item.area ? areaLabel(item.area, t) : '']
      .filter(Boolean)
      .join(' · ');

    return (
      <article
        key={item.refId}
        className="flex flex-col overflow-hidden rounded-card border border-line bg-field hover:border-ocean transition-colors"
      >
        <div className="flex flex-1 flex-col gap-2 p-4">
          <p className="text-xs font-medium text-muted">{meta}</p>
          <a
            href={item.href}
            className="text-base font-semibold text-ink leading-snug hover:text-brand line-clamp-2"
          >
            {item.title}
          </a>
          <p className="text-sm text-muted leading-relaxed line-clamp-2">{item.subtitle}</p>
          {reason && <p className="text-xs text-ocean font-medium">{reason}</p>}
          <div className="mt-auto pt-3 border-t border-line-soft flex items-center justify-between gap-2 text-xs font-semibold">
            <span className={item.isFree ? 'text-confirmed' : 'text-ink tabular-nums'}>
              {item.isFree
                ? t('Бесплатно', 'Free')
                : item.priceAmount
                  ? `${t('От ', 'From ')}${formatPrice(item.priceAmount)}`
                  : item.cost || t('Подробности', 'Details')}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-pressed={isSaved || inCalendar}
                aria-label={t('Сохранить в мой план', 'Save to my plan')}
                onClick={() => {
                  toggleSavedStory(item.refId);
                  toggleReminder({
                    itemKey: item.refId,
                    title: item.title,
                    date: (item.startsAt || localDay).slice(0, 10),
                    href: item.href,
                    kind: item.kind === 'event' ? 'event' : item.kind === 'place' ? 'place' : 'offer',
                  });
                }}
                className={`min-h-9 px-2.5 rounded-ctl border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                  isSaved || inCalendar
                    ? 'border-brand bg-brand-50 text-brand'
                    : 'border-line bg-mist text-ink hover:border-ocean'
                }`}
              >
                <Bookmark
                  className="size-3.5"
                  fill={isSaved || inCalendar ? 'currentColor' : 'none'}
                  aria-hidden="true"
                />
                <span>{isSaved || inCalendar ? t('В плане', 'Saved') : t('В план', 'Save')}</span>
              </button>
              <a
                href={item.href}
                className="min-h-9 px-2 inline-flex items-center gap-0.5 text-ocean hover:text-brand whitespace-nowrap"
              >
                <span>{t('Открыть', 'Open')}</span>
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
      </article>
    );
  };

  return (
    <section
      data-daily-home=""
      aria-label={t(`Сегодня на острове ${destinationName}`, `Daily guide for ${destinationName}`)}
      className="space-y-6"
    >
      {/* Mobile-first daily pulse header & instant actions */}
      <div className="rounded-card border border-line bg-field p-4 sm:p-6 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div className="space-y-1">
            <p className="text-eyebrow text-ocean">
              {destinationName} · {readableToday}
            </p>
            <h2 className="text-section text-ink">
              {t(`Сегодня на острове`, `Today on the island`)}
            </h2>
            <p className="text-sm text-muted max-w-2xl">
              {t(
                'Актуальные события, идеи с детьми, места рядом и личный план — обновляется каждый день.',
                'Verified events, family ideas, nearby places and your personal plan — updated daily.',
              )}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              aria-expanded={prefsOpen}
              onClick={() => {
                setPrefsOpen((v) => !v);
                setPlanOpen(false);
              }}
              className={`min-h-11 px-3.5 rounded-ctl border text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                prefsOpen || customized
                  ? 'border-ocean bg-ocean-50 text-ocean'
                  : 'border-line bg-mist text-ink hover:border-ocean'
              }`}
            >
              <SlidersHorizontal className="size-4" aria-hidden="true" />
              <span>{customized ? t('Мои интересы', 'My interests') : t('Настроить интересы', 'Personalize')}</span>
            </button>
            <button
              type="button"
              aria-expanded={planOpen}
              onClick={() => {
                setPlanOpen((v) => !v);
                setPrefsOpen(false);
              }}
              className={`min-h-11 px-3.5 rounded-ctl border text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                planOpen || savedTotal > 0
                  ? 'border-brand bg-brand-50 text-brand'
                  : 'border-line bg-mist text-ink hover:border-brand'
              }`}
            >
              <Bookmark className="size-4" aria-hidden="true" />
              <span>
                {t('Мой план', 'My plan')}
                {savedTotal > 0 ? ` · ${savedTotal}` : ''}
              </span>
            </button>
          </div>
        </div>

        {/* Live current weather + 5-day forecast for the destination */}
        <DestinationWeatherStrip
          destinationId={destinationId}
          destinationName={destinationName}
          onOpenRainyDay={() => {
            setSelectedCollectionId('rainy-day');
            collectionsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}
        />

        {/* Instant mobile-accessible daily actions */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
          <button
            type="button"
            onClick={() => onOpenEventsWithParams({ when: 'today' })}
            className="min-h-10 px-3.5 rounded-ctl border border-line bg-cream text-xs sm:text-sm font-semibold text-ink hover:border-brand hover:text-brand whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Calendar className="size-3.5 text-brand" aria-hidden="true" />
            <span>{t('Афиша сегодня', 'Events today')}</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenEventsWithParams({ family: '1' })}
            className="min-h-10 px-3.5 rounded-ctl border border-line bg-cream text-xs sm:text-sm font-semibold text-ink hover:border-brand hover:text-brand whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Users className="size-3.5 text-ocean" aria-hidden="true" />
            <span>{t('С детьми', 'With kids')}</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenEventsWithParams({ when: 'weekend' })}
            className="min-h-10 px-3.5 rounded-ctl border border-line bg-cream text-xs sm:text-sm font-semibold text-ink hover:border-brand hover:text-brand whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t('На выходные', 'This weekend')}
          </button>
          <button
            type="button"
            onClick={() => onOpenEventsWithParams({ free: '1' })}
            className="min-h-10 px-3.5 rounded-ctl border border-line bg-cream text-xs sm:text-sm font-semibold text-ink hover:border-brand hover:text-brand whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t('Бесплатно', 'Free today')}
          </button>
          <button
            type="button"
            onClick={() => onOpenEventsWithParams({ indoor: '1', col: 'rainy-day' })}
            className="min-h-10 px-3.5 rounded-ctl border border-line bg-cream text-xs sm:text-sm font-semibold text-ink hover:border-brand hover:text-brand whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t('В дождливый день', 'Rainy day')}
          </button>
          <button
            type="button"
            onClick={onOpenSituations}
            className="min-h-10 px-3.5 rounded-ctl border border-line bg-cream text-xs sm:text-sm font-semibold text-ink hover:border-brand hover:text-brand whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Compass className="size-3.5 text-ocean" aria-hidden="true" />
            <span>{t('Жизнь на острове', 'Island life')}</span>
          </button>
        </div>

        {/* Lightweight Personalization Panel (works without sign-in) */}
        {prefsOpen && (
          <div
            data-personalization-panel=""
            className="rounded-card border border-line bg-cream p-4 sm:p-5 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-ink">
                  {t('Настройте ленту под себя', 'Tailor your daily island feed')}
                </h3>
                <p className="text-xs text-muted">
                  {t(
                    'Регистрация не требуется — настройки хранятся на этом устройстве и сразу обновляют рекомендации.',
                    'No sign-in required — preferences stay on this device and refine recommendations immediately.',
                  )}
                </p>
              </div>
              <button
                type="button"
                aria-label={t('Закрыть настройки', 'Close preferences')}
                onClick={() => setPrefsOpen(false)}
                className="min-h-10 min-w-10 grid place-items-center rounded-ctl text-muted hover:text-ink cursor-pointer"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <p className="text-xs font-semibold text-ink">{t('Ваш формат пребывания', 'How you are on the island')}</p>
                <div className="flex flex-wrap gap-2">
                  {(['tourist', 'resident'] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      aria-pressed={prefs.visitorMode === mode}
                      onClick={() => updatePrefs({ visitorMode: mode })}
                      className={`min-h-10 px-3.5 rounded-ctl border text-xs font-semibold cursor-pointer ${
                        prefs.visitorMode === mode
                          ? 'border-brand bg-brand text-white'
                          : 'border-line bg-field text-ink hover:border-ocean'
                      }`}
                    >
                      {mode === 'tourist' ? t('Турист / в отпуске', 'Visitor / on holiday') : t('Резидент / живу здесь', 'Resident / living here')}
                    </button>
                  ))}
                  <button
                    type="button"
                    aria-pressed={prefs.familyMode}
                    onClick={() => updatePrefs({ familyMode: !prefs.familyMode })}
                    className={`min-h-10 px-3.5 rounded-ctl border text-xs font-semibold cursor-pointer ${
                      prefs.familyMode
                        ? 'border-ocean bg-ocean text-white'
                        : 'border-line bg-field text-ink hover:border-ocean'
                    }`}
                  >
                    {t('Семейный отдых', 'Family with kids')}
                  </button>
                </div>

                {prefs.familyMode && (
                  <label className="block pt-1 space-y-1">
                    <span className="text-xs text-muted">
                      {t('Возраст детей (необязательно, по желанию)', 'Kids ages (optional)')}
                    </span>
                    <input
                      type="text"
                      maxLength={40}
                      value={prefs.kidsAges}
                      onChange={(e) => updatePrefs({ kidsAges: e.target.value })}
                      placeholder={t('Например, 4 и 9 лет', 'For example, 4 and 9')}
                      className="w-full max-w-xs min-h-11 rounded-ctl border border-line bg-field px-3.5 text-base text-ink"
                    />
                  </label>
                )}
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-ink">{t('Интересующие районы', 'Preferred districts')}</p>
                <div className="flex flex-wrap gap-1.5">
                  {districtOptions.map((area) => {
                    const active = prefs.preferredDistricts.includes(area);
                    return (
                      <button
                        key={area}
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleDistrict(area)}
                        className={`min-h-9 px-3 rounded-ctl border text-xs font-semibold cursor-pointer ${
                          active
                            ? 'border-brand bg-brand-50 text-brand'
                            : 'border-line bg-field text-ink hover:border-ocean'
                        }`}
                      >
                        {areaLabel(area, t)}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-semibold text-ink">{t('Интересы и категории', 'Interests & categories')}</p>
              <div className="flex flex-wrap gap-1.5">
                {interestIds.map((id) => {
                  const active = prefs.interests.includes(id);
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleInterest(id)}
                      className={`min-h-9 px-3 rounded-ctl border text-xs font-semibold cursor-pointer ${
                        active
                          ? 'border-ocean bg-ocean-50 text-ocean'
                          : 'border-line bg-field text-ink hover:border-ocean'
                      }`}
                    >
                      {t(interestLabels[id][0], interestLabels[id][1])}
                    </button>
                  );
                })}
              </div>
            </div>

            {prefs.followedOrganizers.length > 0 && (
              <div className="space-y-1.5">
                <p className="text-xs font-semibold text-ink">{t('Подписки на организаторов', 'Followed organizers')}</p>
                <div className="flex flex-wrap gap-1.5">
                  {prefs.followedOrganizers.map((org) => (
                    <button
                      key={org}
                      type="button"
                      onClick={() => toggleFollowOrganizer(org)}
                      className="min-h-9 px-3 rounded-ctl border border-ocean bg-field text-xs font-semibold text-ocean inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>{org}</span>
                      <X className="size-3" aria-hidden="true" />
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-line-soft">
              <label className="inline-flex items-center gap-2.5 text-xs text-ink cursor-pointer min-h-10">
                <input
                  type="checkbox"
                  checked={prefs.remindersOptIn}
                  onChange={(e) => updatePrefs({ remindersOptIn: e.target.checked })}
                  className="size-4 accent-ocean"
                />
                <span>
                  {t(
                    'Включить напоминания о сохранённых событиях (только с вашего согласия)',
                    'Enable reminders for saved events (opt-in only)',
                  )}
                </span>
              </label>
              <button
                type="button"
                onClick={() => {
                  setPulseTab('for-you');
                  setPrefsOpen(false);
                }}
                className="min-h-10 px-4 rounded-ctl bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer"
              >
                {t('Показать рекомендации', 'Show recommendations')}
              </button>
            </div>
          </div>
        )}

        {/* Saved Events & Personal Plan Drawer */}
        {planOpen && (
          <div
            data-personal-plan=""
            className="rounded-card border border-line bg-cream p-4 sm:p-5 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-ink">
                  {t('Сохранённые события и мой план', 'Saved events & my plan')}
                </h3>
                <p className="text-xs text-muted">
                  {t(
                    'Ваш персональный календарь на острове: отмеченные события, подборки и напоминания.',
                    'Your personal island calendar: saved events, collections and opt-in reminders.',
                  )}
                </p>
              </div>
              <button
                type="button"
                aria-label={t('Закрыть план', 'Close plan')}
                onClick={() => setPlanOpen(false)}
                className="min-h-10 min-w-10 grid place-items-center rounded-ctl text-muted hover:text-ink cursor-pointer"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>

            {prefs.reminders.length > 0 ? (
              <ul className="divide-y divide-line-soft">
                {prefs.reminders.map((entry) => (
                  <li key={entry.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                    <div className="min-w-0">
                      <a href={entry.href} className="font-semibold text-ink hover:text-brand line-clamp-1">
                        {entry.title}
                      </a>
                      <p className="text-xs text-muted">
                        {readableDate(entry.date, editionLang, editionDest, false)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleReminder(entry)}
                      className="min-h-9 px-2.5 rounded-ctl text-xs font-semibold text-muted hover:text-danger cursor-pointer"
                    >
                      {t('Убрать', 'Remove')}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted">
                {t(
                  'Отмечайте интересные события и подборки кнопкой «В план», чтобы собрать персональное расписание.',
                  'Tap Save on any event or collection to build your personal schedule.',
                )}
              </p>
            )}

            {prefs.savedCollections.length > 0 && (
              <div className="space-y-1.5 pt-2 border-t border-line-soft">
                <p className="text-xs font-semibold text-ink">{t('Сохранённые подборки', 'Saved collections')}</p>
                <div className="flex flex-wrap gap-1.5">
                  {prefs.savedCollections.map((cid) => {
                    const meta = collectionCatalog[cid];
                    if (!meta) return null;
                    return (
                      <button
                        key={cid}
                        type="button"
                        onClick={() => {
                          setSelectedCollectionId(cid);
                          setPlanOpen(false);
                        }}
                        className="min-h-9 px-3 rounded-ctl border border-line bg-field text-xs font-semibold text-ink hover:border-brand cursor-pointer"
                      >
                        {t(meta.titleRu, meta.titleEn)}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-line-soft">
              <span className="inline-flex items-center gap-1.5 text-xs text-muted">
                <Bell className="size-3.5 text-ocean" aria-hidden="true" />
                {prefs.remindersOptIn
                  ? t('Напоминания включены', 'Reminders enabled')
                  : t('Напоминания отключены', 'Reminders off')}
              </span>
              <button
                type="button"
                onClick={onOpenTripPlan}
                className="min-h-10 px-4 rounded-ctl border border-brand bg-field text-brand text-xs font-semibold hover:bg-brand-50 cursor-pointer"
              >
                {t('Открыть полный план поездки', 'Open full trip plan')} →
              </button>
            </div>
          </div>
        )}

        {/* Daily Pulse Segmented Tabs */}
        <div
          role="tablist"
          aria-label={t('Ежедневная лента острова', 'Daily island highlights')}
          className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-line-soft"
        >
          {tabs.map((tab) => {
            const active = pulseTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setPulseTab(tab.id)}
                className={`min-h-11 px-3.5 rounded-ctl text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'bg-brand text-white'
                    : 'text-muted hover:text-ink hover:bg-mist'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Active Daily Pulse Cards */}
        {pulseItems.length > 0 ? (
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 lg:grid-cols-3">
            {pulseItems.map(({ item, reason }) => renderCard(item, reason))}
          </div>
        ) : (
          <div className="rounded-card border border-line bg-mist p-5 text-sm text-muted flex flex-wrap items-center justify-between gap-3">
            <span>
              {t(
                'Редакция ежедневно проверяет и публикует новые события. Откройте афишу или выберите подборку ниже.',
                'Editors verify and publish new events daily. Open the agenda or explore a collection below.',
              )}
            </span>
            <button
              type="button"
              onClick={() => onOpenEventsWithParams({})}
              className="min-h-10 px-4 rounded-ctl bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer"
            >
              {t('Открыть афишу', 'Open events')}
            </button>
          </div>
        )}
      </div>

      {/* Dynamic Collections Showcase */}
      <div ref={collectionsRef} className="rounded-card border border-line bg-field p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-panel text-ink">
              {t('Динамические подборки', 'Curated daily collections')}
            </h2>
            <p className="text-sm text-muted">
              {t(
                'Ссылаются на проверенные события, места и предложения без дублей. Любую подборку можно сохранить в свой план.',
                'References verified events, places and offers without duplicates. Save any collection to your plan.',
              )}
            </p>
          </div>
          {activeCollection && (
            <button
              type="button"
              aria-pressed={prefs.savedCollections.includes(activeCollection.id)}
              onClick={() => toggleCollection(activeCollection.id)}
              className="min-h-10 px-3.5 rounded-ctl border border-line bg-mist text-xs font-semibold text-ink hover:border-brand hover:text-brand inline-flex items-center gap-1.5 cursor-pointer"
            >
              {prefs.savedCollections.includes(activeCollection.id) ? (
                <Check className="size-3.5 text-brand" aria-hidden="true" />
              ) : (
                <Bookmark className="size-3.5" aria-hidden="true" />
              )}
              <span>
                {prefs.savedCollections.includes(activeCollection.id)
                  ? t('Подборка сохранена', 'Collection saved')
                  : t('Сохранить подборку', 'Save collection')}
              </span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {collections.map((col) => {
            const active = col.id === selectedCollectionId;
            return (
              <button
                key={col.id}
                type="button"
                aria-pressed={active}
                onClick={() => setSelectedCollectionId(col.id)}
                className={`min-h-10 px-3.5 rounded-ctl border text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'border-ocean bg-ocean text-white'
                    : 'border-line bg-mist text-ink hover:border-ocean'
                }`}
              >
                {t(col.titleRu, col.titleEn)} · {col.items.length}
              </button>
            );
          })}
        </div>

        {activeCollection && (
          <div className="space-y-3">
            <p className="text-sm text-body">
              {t(activeCollection.summaryRu, activeCollection.summaryEn)}
            </p>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
              {activeCollection.items.slice(0, 3).map((item) => renderCard(item))}
            </div>
          </div>
        )}
      </div>

      {/* Experiences Marketplace Hierarchy Quick Strip (all 9 showcases) */}
      <div className="rounded-card border border-line bg-cream p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="size-4 text-brand shrink-0" aria-hidden="true" />
            <h2 className="text-base font-semibold text-ink">
              {t('Впечатления и досуг', 'Experiences & leisure')}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onOpenMarket('experiences')}
            className="min-h-10 text-xs sm:text-sm font-semibold text-ocean hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <span>{t('Весь раздел', 'All experiences')}</span>
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          {experienceShowcases.map((niche) => (
            <button
              key={niche[1]}
              type="button"
              onClick={() => onOpenMarket(niche)}
              className="min-h-10 px-3.5 rounded-ctl border border-line bg-field text-xs sm:text-sm font-semibold text-ink hover:border-brand hover:text-brand transition-colors cursor-pointer"
            >
              {t(niche[2], niche[3])}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
