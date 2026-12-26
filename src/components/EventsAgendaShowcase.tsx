import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  Calendar,
  Check,
  Clock,
  MapPin,
  Plus,
  Search,
  Ticket,
  UserCheck,
  X,
} from 'lucide-react';
import type { CatalogOffering, CharterListing } from '../types';
import { useLanguage, matchesBilingualQuery } from '../i18n';
import { useCurrency } from '../currency';
import { areaLabel, areaKey } from '../domain/areaNames';
import {
  editionDay,
  eventNeedsRegistration,
  isEventFree,
  isUpcomingEvent,
  readableDate,
  storyItem,
  withinPeriod,
  type Destination,
  type Language,
} from '../domain/edition';
import {
  eventCategories,
  eventCategoryLabels,
  lifestyleArticleUrl,
  safeLifestyleUrl,
  type EventCategory,
  type LifestyleArticle,
} from '../domain/lifestyle';
import { lifestyleGuides } from '../domain/lifestyleGuides';
import {
  buildDailyCollections,
  type DynamicCollectionId,
} from '../domain/dailyCollections';
import { useDailyPreferences } from '../domain/personalization';
import { publishedPrice } from '../domain/catalogPresentation';
import { pickText } from '../domain/localize';
import { useGuides } from '../services/guidesLive';
import { usePublishedArticles } from './LifestyleSuggestions';

type AgendaPeriod = 'upcoming' | 'today' | 'tomorrow' | 'weekend' | 'week' | 'date';
type QuickAttribute = 'family' | 'free' | 'indoor' | 'reservation';

interface EventsAgendaShowcaseProps {
  destinationId: string;
  destinationName: string;
  today: string;
  catalogShows: CatalogOffering[];
  allOfferings?: CatalogOffering[];
  charters?: CharterListing[];
  isAdmin?: boolean;
  onOpenOffering: (off: CatalogOffering) => void;
  onOpenShows: () => void;
}

export function EventsAgendaShowcase({
  destinationId,
  destinationName,
  today,
  catalogShows,
  allOfferings = [],
  charters = [],
  isAdmin = false,
  onOpenOffering,
  onOpenShows,
}: EventsAgendaShowcaseProps) {
  const { t, lang } = useLanguage();
  const { formatPrice } = useCurrency();
  const editionDest: Destination = destinationId === 'bali' ? 'bali' : 'phuket';
  const editionLang: Language = lang === 'ru' ? 'ru' : 'en';
  const supportsEditorial = destinationId === 'phuket' || destinationId === 'bali';
  const feed = usePublishedArticles(editionDest, 200);
  const { rows: guideRows } = useGuides();
  const {
    prefs,
    savedStoryKeys,
    toggleSavedStory,
    toggleCollection,
    toggleFollowOrganizer,
    toggleReminder,
  } = useDailyPreferences(editionDest);

  const initialParams = useMemo(() => {
    try {
      return new URLSearchParams(typeof window !== 'undefined' ? window.location.search : '');
    } catch {
      return new URLSearchParams();
    }
  }, []);

  const [period, setPeriod] = useState<AgendaPeriod>(() => {
    const w = initialParams.get('when');
    if (w === 'today' || w === 'tomorrow' || w === 'weekend' || w === 'week') return w;
    if (w && /^\d{4}-\d{2}-\d{2}$/.test(w)) return 'date';
    return 'upcoming';
  });
  const [selectedDate, setSelectedDate] = useState(() => {
    const w = initialParams.get('when') || '';
    return /^\d{4}-\d{2}-\d{2}$/.test(w) ? w : '';
  });
  const [selectedArea, setSelectedArea] = useState(() => {
    const a = initialParams.get('area') || '';
    return a ? areaKey(a) : '';
  });
  const [selectedCategory, setSelectedCategory] = useState<EventCategory | ''>(() => {
    const c = initialParams.get('cat') || '';
    return (eventCategories as readonly string[]).includes(c) ? (c as EventCategory) : '';
  });
  const [attributes, setAttributes] = useState<QuickAttribute[]>(() => {
    const next: QuickAttribute[] = [];
    if (initialParams.get('family') === '1') next.push('family');
    if (initialParams.get('free') === '1') next.push('free');
    if (initialParams.get('indoor') === '1') next.push('indoor');
    return next;
  });
  const [query, setQuery] = useState(() => (initialParams.get('q') || '').slice(0, 100));
  const [activeCollection, setActiveCollection] = useState<DynamicCollectionId | ''>(() => {
    const c = initialParams.get('col') || '';
    return c as DynamicCollectionId | '';
  });

  // Organizer event submission form (always enters editorial intake queue — never auto-published).
  const [showSubmitForm, setShowSubmitForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitState, setSubmitState] = useState<'idle' | 'ok' | 'error'>('idle');
  const [submission, setSubmission] = useState({
    title: '',
    organizer: '',
    startsAt: today,
    venue: '',
    area: '',
    sourceUrl: '',
    cost: '',
    summary: '',
    contact: '',
  });

  useEffect(() => {
    setSubmission((prev) => ({ ...prev, startsAt: prev.startsAt || today }));
  }, [today]);

  const localDay = useMemo(() => editionDay(editionDest), [editionDest]);

  const editorialEvents = useMemo(() => {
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
        events: editorialEvents,
        offerings: allOfferings.length ? allOfferings : catalogShows,
        charters,
        guides,
        preferredDistricts: prefs.preferredDistricts,
      }),
    [editionDest, editionLang, localDay, editorialEvents, allOfferings, catalogShows, charters, guides, prefs.preferredDistricts],
  );

  const areaChoices = useMemo(() => {
    const map = new Map<string, string>();
    const addArea = (raw?: string) => {
      if (!raw?.trim()) return;
      const key = areaKey(raw);
      if (key && !map.has(key)) map.set(key, areaLabel(raw, t));
    };
    for (const a of editorialEvents) addArea(a.area);
    for (const col of collections) {
      for (const item of col.items) addArea(item.area);
    }
    for (const show of catalogShows) addArea(show.area);
    return [...map.entries()].slice(0, 10);
  }, [editorialEvents, collections, catalogShows, t]);

  const activeWhen = period === 'date' ? selectedDate : period === 'upcoming' ? '' : period;

  const visibleEvents = useMemo(() => {
    const q = query.trim();
    return editorialEvents.filter((a) => {
      if (selectedArea && areaKey(a.area || '') !== selectedArea) return false;
      if (selectedCategory && a.eventCategory !== selectedCategory) return false;
      const item = storyItem(a);
      if (activeWhen && !withinPeriod(item, activeWhen, localDay, editionDest)) return false;
      for (const attr of attributes) {
        if (!withinPeriod(item, attr, localDay, editionDest)) return false;
      }
      if (q) {
        const hay = [a.title, a.summary, a.venue, a.area, a.organizer, a.topic, ...(a.tags || [])]
          .filter(Boolean)
          .join(' ');
        if (!matchesBilingualQuery(hay, q)) return false;
      }
      return true;
    });
  }, [editorialEvents, selectedArea, selectedCategory, activeWhen, attributes, query, localDay, editionDest]);

  const offeringById = useMemo(
    () => new Map((allOfferings.length ? allOfferings : catalogShows).map((o) => [o.id, o])),
    [allOfferings, catalogShows],
  );

  const highlightedShows = useMemo(() => {
    const q = query.trim();
    const filtered = catalogShows.filter((off) => {
      if (selectedArea && areaKey(off.area || '') !== selectedArea) return false;
      if (attributes.includes('free')) return false;
      if (q) {
        const hay = [off.title, off.titleRu, off.description, off.descriptionRu, off.area, off.subcategory]
          .filter(Boolean)
          .join(' ');
        if (!matchesBilingualQuery(hay, q)) return false;
      }
      return true;
    });
    return filtered.slice(0, 3);
  }, [catalogShows, query, selectedArea, attributes]);

  // When no one-off calendar events are published yet, automatically surface the best matching
  // daily collection so the showcase is immediately useful without fabricating fake events.
  const defaultCollectionId = useMemo<DynamicCollectionId | ''>(() => {
    if (editorialEvents.length > 0) return '';
    const populated = collections.find((c) => c.items.length > 0);
    return populated ? populated.id : '';
  }, [editorialEvents.length, collections]);

  const effectiveCollectionId: DynamicCollectionId | '' =
    activeCollection || (editorialEvents.length === 0 ? defaultCollectionId : '');

  const selectedCollectionData = useMemo(() => {
    const base = collections.find((c) => c.id === effectiveCollectionId);
    if (!base) return undefined;
    const q = query.trim();
    const onlyFree = attributes.includes('free');
    if (!q && !selectedArea && !onlyFree) return base;
    return {
      ...base,
      items: base.items.filter((item) => {
        if (selectedArea && areaKey(item.area || '') !== selectedArea) return false;
        if (onlyFree && !item.isFree) return false;
        if (q) {
          const hay = [item.title, item.subtitle, item.area, item.cost].filter(Boolean).join(' ');
          if (!matchesBilingualQuery(hay, q)) return false;
        }
        return true;
      }),
    };
  }, [collections, effectiveCollectionId, query, selectedArea, attributes]);

  const presets: Array<{ id: Exclude<AgendaPeriod, 'date'>; label: string }> = [
    { id: 'upcoming', label: t('Ближайшие', 'Upcoming') },
    { id: 'today', label: t('Сегодня', 'Today') },
    { id: 'tomorrow', label: t('Завтра', 'Tomorrow') },
    { id: 'weekend', label: t('Выходные', 'Weekend') },
    { id: 'week', label: t('7 дней', 'Next 7 days') },
  ];

  const quickAttrs: Array<{ id: QuickAttribute; label: string }> = [
    { id: 'family', label: t('С детьми', 'With kids') },
    { id: 'free', label: t('Бесплатно', 'Free') },
    { id: 'indoor', label: t('В помещении', 'Indoors') },
    { id: 'reservation', label: t('По записи', 'Registration required') },
  ];

  const syncCollectionForPreset = (nextPeriod: AgendaPeriod, nextAttrs: QuickAttribute[]) => {
    if (editorialEvents.length > 0) return;
    if (nextAttrs.includes('indoor')) return setActiveCollection('rainy-day');
    if (nextAttrs.includes('free')) return setActiveCollection('free-things');
    if (nextAttrs.includes('family')) return setActiveCollection('family-weekend');
    if (nextPeriod === 'weekend') return setActiveCollection('family-weekend');
    if (nextPeriod === 'week') return setActiveCollection('week-plan');
    if (nextPeriod === 'today' || nextPeriod === 'tomorrow' || nextPeriod === 'upcoming') {
      return setActiveCollection('today');
    }
  };

  const toggleAttribute = (id: QuickAttribute) => {
    const next = attributes.includes(id) ? attributes.filter((x) => x !== id) : [...attributes, id];
    setAttributes(next);
    syncCollectionForPreset(period, next);
  };

  const handleDateChange = (value: string) => {
    setSelectedDate(value);
    setPeriod(value ? 'date' : 'upcoming');
  };

  const resetFilters = () => {
    setPeriod('upcoming');
    setSelectedDate('');
    setSelectedArea('');
    setSelectedCategory('');
    setAttributes([]);
    setQuery('');
  };

  const handleOrganizerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!submission.title.trim() || !submission.sourceUrl.trim() || submitting) return;
    setSubmitting(true);
    setSubmitState('idle');
    try {
      const res = await fetch(`/api/lifestyle/${editionDest}/event-submissions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          locale: editionLang,
          title: submission.title.trim(),
          organizer: submission.organizer.trim(),
          startsAt: submission.startsAt.trim(),
          venue: submission.venue.trim(),
          area: submission.area.trim(),
          sourceUrl: submission.sourceUrl.trim(),
          cost: submission.cost.trim(),
          summary: submission.summary.trim(),
          contact: submission.contact.trim(),
        }),
      });
      if (!res.ok) throw new Error();
      setSubmitState('ok');
      setSubmission({
        title: '',
        organizer: '',
        startsAt: today,
        venue: '',
        area: '',
        sourceUrl: '',
        cost: '',
        summary: '',
        contact: '',
      });
    } catch {
      setSubmitState('error');
    } finally {
      setSubmitting(false);
    }
  };

  const hasActiveFilters = Boolean(activeWhen || selectedArea || selectedCategory || attributes.length || query.trim());

  const renderEventCard = (article: LifestyleArticle) => {
    const photo = article.media.find((m) => m.kind === 'image' && safeLifestyleUrl(m.url));
    const starts = article.event?.startsAt
      ? readableDate(article.event.startsAt, editionLang, editionDest, false)
      : '';
    const ends =
      article.event?.endsAt && article.event.endsAt !== article.event.startsAt
        ? readableDate(article.event.endsAt, editionLang, editionDest, false)
        : '';
    const free = isEventFree(article);
    const needsReg = eventNeedsRegistration(article);
    const categoryText = article.eventCategory
      ? t(eventCategoryLabels[article.eventCategory][0], eventCategoryLabels[article.eventCategory][1])
      : '';
    const metaLine = [
      starts ? (ends ? `${starts} — ${ends}` : starts) : '',
      article.area ? areaLabel(article.area, t) : '',
      categoryText,
    ]
      .filter(Boolean)
      .join(' · ');
    const factsLine = [
      article.venue,
      article.organizer ? `${t('Организатор', 'Organizer')}: ${article.organizer}` : '',
      article.ageRange ? `${t('Возраст', 'Age')} ${article.ageRange}` : '',
      needsReg ? t('Нужна регистрация', 'Registration required') : '',
    ]
      .filter(Boolean)
      .join(' · ');
    const storyKey = 'article-' + article.id;
    const isSaved = savedStoryKeys.includes(storyKey);
    const inReminders = prefs.reminders.some((r) => r.itemKey === storyKey);
    const followedOrg = Boolean(article.organizer && prefs.followedOrganizers.includes(article.organizer));
    const officialSource = article.sources.find((s) => safeLifestyleUrl(s.url));
    const bookableOffer = article.bookableOfferingId
      ? offeringById.get(article.bookableOfferingId)
      : undefined;

    return (
      <article
        key={article.id}
        data-event-card={article.id}
        className="flex flex-col overflow-hidden rounded-card border border-line bg-field transition-colors hover:border-ocean"
      >
        <a href={lifestyleArticleUrl(article)} className="block group focus-visible:outline-2 focus-visible:outline-brand">
          {photo?.url ? (
            <img
              src={photo.url}
              alt={photo.alt || article.title}
              referrerPolicy="no-referrer"
              loading="lazy"
              className="aspect-[16/10] w-full object-cover bg-wash"
            />
          ) : (
            <div className="aspect-[16/10] w-full bg-mist flex items-center justify-center text-ocean">
              <Calendar className="size-8 opacity-60" aria-hidden="true" />
            </div>
          )}
        </a>
        <div className="flex flex-1 flex-col gap-2 p-4">
          {metaLine && <p className="text-xs font-medium text-muted">{metaLine}</p>}
          <a href={lifestyleArticleUrl(article)} className="group focus-visible:outline-2 focus-visible:outline-brand">
            <h2 className="text-base font-semibold text-ink leading-snug group-hover:text-brand line-clamp-2">
              {article.title}
            </h2>
          </a>
          <p className="text-sm text-muted leading-relaxed line-clamp-2">{article.summary}</p>
          {factsLine && <p className="text-xs text-body leading-snug">{factsLine}</p>}
          {article.checkedAt && (
            <p className="text-xs text-subtle inline-flex items-center gap-1">
              <Clock className="size-3.5 shrink-0" aria-hidden="true" />
              <span>
                {t('Проверено редакцией', 'Editorially verified')} ·{' '}
                {readableDate(article.checkedAt, editionLang, editionDest, false)}
              </span>
            </p>
          )}

          <div className="mt-auto pt-3 border-t border-line-soft space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs font-semibold">
              <span className={free ? 'text-confirmed' : 'text-ink tabular-nums'}>
                {free
                  ? t('Бесплатно', 'Free entry')
                  : article.cost || t('Условия уточняйте у организатора', 'See official details')}
              </span>
              <a
                href={lifestyleArticleUrl(article)}
                className="inline-flex items-center gap-1 text-ocean hover:text-brand whitespace-nowrap"
              >
                <span>{t('Подробнее', 'Details')}</span>
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </a>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                aria-pressed={isSaved}
                onClick={() => toggleSavedStory(storyKey, article)}
                className={`min-h-9 px-2.5 rounded-ctl border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                  isSaved
                    ? 'border-brand bg-brand-50 text-brand'
                    : 'border-line bg-mist text-ink hover:border-ocean'
                }`}
              >
                <Bookmark className="size-3.5" fill={isSaved ? 'currentColor' : 'none'} aria-hidden="true" />
                <span>{isSaved ? t('В плане', 'Saved') : t('В мой план', 'Save')}</span>
              </button>

              {article.event?.startsAt && (
                <button
                  type="button"
                  aria-pressed={inReminders}
                  onClick={() =>
                    toggleReminder({
                      itemKey: storyKey,
                      title: article.title,
                      date: article.event!.startsAt.slice(0, 10),
                      href: lifestyleArticleUrl(article),
                      kind: 'event',
                    })
                  }
                  className={`min-h-9 px-2.5 rounded-ctl border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                    inReminders
                      ? 'border-ocean bg-ocean-50 text-ocean'
                      : 'border-line bg-field text-muted hover:text-ink'
                  }`}
                >
                  {inReminders ? <Check className="size-3.5" aria-hidden="true" /> : <Calendar className="size-3.5" aria-hidden="true" />}
                  <span>{inReminders ? t('В календаре', 'In calendar') : t('В календарь', 'Add date')}</span>
                </button>
              )}

              {article.organizer && (
                <button
                  type="button"
                  aria-pressed={followedOrg}
                  onClick={() => toggleFollowOrganizer(article.organizer!)}
                  className={`min-h-9 px-2.5 rounded-ctl border text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                    followedOrg
                      ? 'border-ocean bg-ocean-50 text-ocean'
                      : 'border-line bg-field text-muted hover:text-ink'
                  }`}
                >
                  <UserCheck className="size-3.5" aria-hidden="true" />
                  <span>{followedOrg ? t('Вы подписаны', 'Following') : t('Подписаться', 'Follow')}</span>
                </button>
              )}

              {officialSource && (
                <a
                  href={officialSource.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-9 px-2.5 rounded-ctl border border-line bg-field text-xs font-semibold text-ocean hover:underline inline-flex items-center gap-1"
                >
                  <span>{t('Источник', 'Source')}</span>
                  <ArrowUpRight className="size-3.5" aria-hidden="true" />
                </a>
              )}

              {bookableOffer && (
                <button
                  type="button"
                  onClick={() => onOpenOffering(bookableOffer)}
                  className="min-h-9 px-3 rounded-ctl bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer"
                >
                  {t('Забронировать', 'Book')}
                </button>
              )}
            </div>
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="space-y-6" data-events-agenda="">
      {/* Search, timeframe & attribute filters */}
      <div className="rounded-card border border-line bg-field p-4 sm:p-5 space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div
            role="group"
            aria-label={t('Выбор периода афиши', 'Choose event timeframe')}
            className="flex flex-wrap items-center gap-1.5"
          >
            {presets.map((preset) => {
              const active = period === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setPeriod(preset.id);
                    setSelectedDate('');
                    syncCollectionForPreset(preset.id, attributes);
                  }}
                  className={`min-h-11 px-3.5 rounded-ctl text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
                    active
                      ? 'bg-brand text-white'
                      : 'bg-mist text-ink hover:bg-brand-50 hover:text-brand'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1 lg:max-w-xl">
            <div className="flex min-h-12 flex-1 items-center gap-2.5 rounded-ctl border border-line bg-mist px-3.5 text-ink transition-colors focus-within:border-brand focus-within:bg-field">
              <Search className="size-4.5 shrink-0 text-ocean" aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape' && query) {
                    e.preventDefault();
                    setQuery('');
                  }
                }}
                placeholder={t('Поиск по событиям, местам, районам', 'Search events, places or areas')}
                aria-label={t('Поиск по афише', 'Search events')}
                className="w-full min-w-0 bg-transparent text-base font-medium text-ink placeholder:text-subtle outline-none focus-visible:outline-none [&::-webkit-search-cancel-button]:hidden"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label={t('Очистить поиск', 'Clear search')}
                  className="grid size-9 shrink-0 place-items-center rounded-full text-muted hover:bg-wash hover:text-ink cursor-pointer transition-colors"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              )}
            </div>
            <div className="inline-flex min-h-12 items-center gap-2 rounded-ctl border border-line bg-mist px-3.5 text-ink transition-colors focus-within:border-brand focus-within:bg-field shrink-0">
              <Calendar className="size-4 shrink-0 text-ocean" aria-hidden="true" />
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <span className="text-xs font-semibold text-muted whitespace-nowrap">
                  {t('Дата', 'Date')}
                </span>
                <input
                  type="date"
                  min={today}
                  value={selectedDate}
                  onChange={(e) => handleDateChange(e.target.value)}
                  aria-label={t('Выбрать дату в афише', 'Choose agenda date')}
                  className="bg-transparent text-base font-medium text-ink tabular-nums outline-none focus-visible:outline-none cursor-pointer"
                />
              </label>
              {selectedDate && (
                <button
                  type="button"
                  onClick={() => handleDateChange('')}
                  aria-label={t('Сбросить дату', 'Clear date')}
                  className="grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-wash hover:text-ink cursor-pointer transition-colors"
                >
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Quick attributes, event categories & direct reset */}
        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-line-soft">
          {quickAttrs.map((attr) => {
            const active = attributes.includes(attr.id);
            return (
              <button
                key={attr.id}
                type="button"
                aria-pressed={active}
                onClick={() => toggleAttribute(attr.id)}
                className={`min-h-11 px-3.5 rounded-ctl border text-sm font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-brand ${
                  active
                    ? 'border-ocean bg-ocean-50 text-ocean-ink'
                    : 'border-line bg-field text-ink hover:border-ocean'
                }`}
              >
                {attr.label}
              </button>
            );
          })}

          <div className="flex flex-wrap items-center gap-2.5 ml-auto">
            <label className="inline-flex items-center gap-2 text-sm font-medium text-muted">
              <span>{t('Категория:', 'Category:')}</span>
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value as EventCategory | '')}
                aria-label={t('Категория события', 'Event category')}
                className="min-h-11 rounded-ctl border border-line bg-field px-3 text-base font-medium text-ink cursor-pointer"
              >
                <option value="">{t('Все категории', 'All categories')}</option>
                {eventCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {t(eventCategoryLabels[cat][0], eventCategoryLabels[cat][1])}
                  </option>
                ))}
              </select>
            </label>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="min-h-11 px-3 rounded-ctl text-sm font-semibold text-brand underline underline-offset-4 hover:text-ocean cursor-pointer"
              >
                {t('Сбросить', 'Clear')}
              </button>
            )}
          </div>
        </div>

        {areaChoices.length >= 2 && (
          <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-line-soft">
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted">
              <MapPin className="size-4 text-ocean" aria-hidden="true" />
              {t('Район:', 'Area:')}
            </span>
            <button
              type="button"
              aria-pressed={!selectedArea}
              onClick={() => setSelectedArea('')}
              className={`min-h-11 px-3.5 rounded-ctl text-sm font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-brand ${
                !selectedArea ? 'bg-brand text-white' : 'text-ink bg-mist hover:bg-wash'
              }`}
            >
              {t('Все районы', 'All areas')}
            </button>
            {areaChoices.map(([key, label]) => {
              const active = selectedArea === key;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedArea(active ? '' : key)}
                  className={`min-h-11 px-3.5 rounded-ctl text-sm font-semibold transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-brand ${
                    active ? 'bg-brand text-white' : 'text-ink bg-mist hover:bg-wash'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Calendar events list */}
      <section className="space-y-3" aria-label={t('Календарные мероприятия', 'Calendar events')}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-panel text-ink">
              {t('Календарные события', 'Calendar events')}
            </h2>
            <p className="text-xs text-muted">
              {t(
                'Проверенные редакцией мероприятия с подтверждёнными датами. Завершившиеся события скрываются автоматически.',
                'Editorially verified events with confirmed dates. Past events are automatically excluded.',
              )}
            </p>
          </div>
          {supportsEditorial && (
            <button
              type="button"
              onClick={() => {
                setShowSubmitForm((v) => !v);
                setSubmitState('idle');
              }}
              className="min-h-10 px-3.5 rounded-ctl border border-line bg-field text-xs font-semibold text-ink hover:border-brand hover:text-brand inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              <span>{t('Предложить событие', 'Submit an event')}</span>
            </button>
          )}
        </div>

        {showSubmitForm && (
          <form
            onSubmit={handleOrganizerSubmit}
            className="rounded-card border border-line bg-cream p-4 sm:p-5 space-y-3"
          >
            <div className="space-y-1">
              <h3 className="text-sm font-semibold text-ink">
                {t('Заявка от организатора в редакцию', 'Submit an event for editorial review')}
              </h3>
              <p className="text-xs text-muted">
                {t(
                  'Укажите официальный источник. Редакция проверит дату, площадку и условия до публикации.',
                  'Include an official source URL. Editors verify dates, venue and entry terms before publishing.',
                )}
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-base">
              <label className="space-y-1">
                <span className="text-xs font-semibold text-ink">{t('Название события *', 'Event title *')}</span>
                <input
                  required
                  maxLength={160}
                  value={submission.title}
                  onChange={(e) => setSubmission((p) => ({ ...p, title: e.target.value }))}
                  className="w-full min-h-11 rounded-ctl border border-line bg-field px-3.5 text-base"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs font-semibold text-ink">{t('Организатор', 'Organizer')}</span>
                <input
                  maxLength={160}
                  value={submission.organizer}
                  onChange={(e) => setSubmission((p) => ({ ...p, organizer: e.target.value }))}
                  className="w-full min-h-11 rounded-ctl border border-line bg-field px-3.5 text-base"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs font-semibold text-ink">{t('Дата начала *', 'Start date *')}</span>
                <input
                  type="date"
                  required
                  min={today}
                  value={submission.startsAt}
                  onChange={(e) => setSubmission((p) => ({ ...p, startsAt: e.target.value }))}
                  className="w-full min-h-11 rounded-ctl border border-line bg-field px-3.5 text-base"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs font-semibold text-ink">{t('Площадка', 'Venue')}</span>
                <input
                  maxLength={200}
                  value={submission.venue}
                  onChange={(e) => setSubmission((p) => ({ ...p, venue: e.target.value }))}
                  className="w-full min-h-11 rounded-ctl border border-line bg-field px-3.5 text-base"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs font-semibold text-ink">{t('Район', 'District')}</span>
                <input
                  maxLength={100}
                  value={submission.area}
                  onChange={(e) => setSubmission((p) => ({ ...p, area: e.target.value }))}
                  className="w-full min-h-11 rounded-ctl border border-line bg-field px-3.5 text-base"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs font-semibold text-ink">{t('Официальный источник (https://) *', 'Official source (https://) *')}</span>
                <input
                  type="url"
                  required
                  placeholder="https://..."
                  value={submission.sourceUrl}
                  onChange={(e) => setSubmission((p) => ({ ...p, sourceUrl: e.target.value }))}
                  className="w-full min-h-11 rounded-ctl border border-line bg-field px-3.5 text-base"
                />
              </label>
              <label className="space-y-1">
                <span className="text-xs font-semibold text-ink">{t('Стоимость или вход', 'Cost or entry terms')}</span>
                <input
                  maxLength={160}
                  placeholder={t('Бесплатно / от 500 THB', 'Free / from 500 THB')}
                  value={submission.cost}
                  onChange={(e) => setSubmission((p) => ({ ...p, cost: e.target.value }))}
                  className="w-full min-h-11 rounded-ctl border border-line bg-field px-3.5 text-base"
                />
              </label>
              <label className="space-y-1 sm:col-span-2">
                <span className="text-xs font-semibold text-ink">{t('Краткое описание', 'Short description')}</span>
                <input
                  maxLength={400}
                  value={submission.summary}
                  onChange={(e) => setSubmission((p) => ({ ...p, summary: e.target.value }))}
                  className="w-full min-h-11 rounded-ctl border border-line bg-field px-3.5 text-base"
                />
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={submitting}
                className="min-h-10 px-4 rounded-ctl bg-brand text-white text-sm font-semibold hover:bg-brand-hover disabled:opacity-50 cursor-pointer"
              >
                {submitting ? t('Отправляем…', 'Sending…') : t('Отправить на проверку', 'Submit for review')}
              </button>
              {submitState === 'ok' && (
                <span role="status" className="text-xs font-semibold text-confirmed">
                  {t('Заявка принята в очередь редакции.', 'Submitted to the editorial review queue.')}
                </span>
              )}
              {submitState === 'error' && (
                <span role="alert" className="text-xs font-semibold text-danger">
                  {t('Не удалось отправить заявку. Проверьте ссылку и попробуйте снова.', 'Could not submit. Check the source link and try again.')}
                </span>
              )}
            </div>
          </form>
        )}

        {supportsEditorial && feed.state === 'loading' ? (
          <div role="status" className="rounded-card border border-line bg-field p-6 text-sm text-muted">
            {t('Загружаем афишу событий…', 'Loading events agenda…')}
          </div>
        ) : visibleEvents.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {visibleEvents.map(renderEventCard)}
          </div>
        ) : (
          <div className="rounded-card border border-line bg-mist/60 px-4 py-4 sm:px-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="space-y-1 min-w-0">
              <p className="text-sm font-semibold text-ink">
                {hasActiveFilters
                  ? t(
                      'По выбранным параметрам календарных событий пока нет.',
                      'No dated calendar events match these filters yet.',
                    )
                  : t(
                      `Редакционная афиша «${destinationName}» обновляется — смотрите актуальные подборки на сегодня и регулярные программы ниже.`,
                      `The ${destinationName} dated calendar is being updated — browse today’s live picks and regular programmes below.`,
                    )}
              </p>
              <p className="text-xs text-muted">
                {t(
                  'Организаторы могут отправить анонс на проверку редакции — после подтверждения события появятся в календаре.',
                  'Organizers can submit an announcement for editorial verification to appear in the calendar.',
                )}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="min-h-10 px-3.5 rounded-ctl bg-brand text-white text-xs font-semibold hover:bg-brand-hover cursor-pointer"
                >
                  {t('Сбросить фильтры', 'Clear filters')}
                </button>
              )}
              {isAdmin && (
                <a
                  href={`/?tab=admin&dest=${editionDest}&lang=${editionLang}`}
                  className="min-h-10 px-3.5 rounded-ctl bg-brand text-white text-xs font-semibold hover:bg-brand-hover inline-flex items-center gap-1.5"
                >
                  <span>{t('Опубликовать в редакции', 'Publish in CMS')}</span>
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </a>
              )}
              <button
                type="button"
                onClick={onOpenShows}
                className="min-h-10 px-3.5 rounded-ctl border border-line bg-field text-ink hover:border-ocean hover:text-ocean text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Ticket className="size-3.5" aria-hidden="true" />
                <span>{t('Шоу и билеты', 'Shows & tickets')}</span>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Dynamic Collections referencing real events, places and offers */}
      <section className="space-y-3 pt-2" aria-label={t('Подборки на каждый день', 'Daily collections')}>
        <div>
          <h2 className="text-panel text-ink">{t('Подборки на сегодня и выходные', 'Collections for today & the week')}</h2>
          <p className="text-sm text-muted">
            {t(
              'Собираются автоматически из актуальных событий, проверенных мест и открытых активностей.',
              'Assembled automatically from verified events, island guides and active offerings.',
            )}
          </p>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {collections.map((col) => {
            const active = effectiveCollectionId === col.id;
            return (
              <button
                key={col.id}
                type="button"
                aria-pressed={active}
                onClick={() => setActiveCollection(col.id)}
                className={`min-h-10 px-3.5 rounded-ctl border text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'border-brand bg-brand text-white'
                    : 'border-line bg-field text-ink hover:border-ocean'
                }`}
              >
                {t(col.titleRu, col.titleEn)} · {col.items.length}
              </button>
            );
          })}
        </div>

        {selectedCollectionData && (
          <div className="rounded-card border border-line bg-cream p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-ink">
                  {t(selectedCollectionData.titleRu, selectedCollectionData.titleEn)}
                </h3>
                <p className="text-sm text-muted">
                  {t(selectedCollectionData.summaryRu, selectedCollectionData.summaryEn)}
                </p>
              </div>
              <button
                type="button"
                aria-pressed={prefs.savedCollections.includes(selectedCollectionData.id)}
                onClick={() => toggleCollection(selectedCollectionData.id)}
                className="min-h-10 px-3 rounded-ctl border border-line bg-field text-xs font-semibold text-ink hover:border-brand hover:text-brand inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Bookmark
                  className="size-3.5"
                  fill={prefs.savedCollections.includes(selectedCollectionData.id) ? 'currentColor' : 'none'}
                  aria-hidden="true"
                />
                <span>
                  {prefs.savedCollections.includes(selectedCollectionData.id)
                    ? t('Подборка сохранена', 'Collection saved')
                    : t('Сохранить подборку', 'Save collection')}
                </span>
              </button>
            </div>
            {selectedCollectionData.items.length > 0 ? (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                {selectedCollectionData.items.slice(0, 6).map((item) => {
                  const kindLabel =
                    item.kind === 'event'
                      ? t('Событие', 'Event')
                      : item.kind === 'activity'
                        ? t('Регулярная активность', 'Regular activity')
                        : item.kind === 'offer'
                          ? t('Предложение поставщика', 'Supplier offer')
                          : t('Место и маршрут', 'Place & guide');
                  const offer = item.offeringId ? offeringById.get(item.offeringId) : undefined;
                  return (
                    <div
                      key={item.refId}
                      className="rounded-card border border-line bg-field p-3.5 flex flex-col gap-1.5"
                    >
                      <span className="text-xs font-medium text-muted">
                        {kindLabel}
                        {item.area ? ` · ${areaLabel(item.area, t)}` : ''}
                      </span>
                      <a
                        href={item.href}
                        className="text-sm font-semibold text-ink hover:text-brand line-clamp-2"
                      >
                        {item.title}
                      </a>
                      <p className="text-xs text-muted line-clamp-2">{item.subtitle}</p>
                      <div className="mt-auto pt-2 flex items-center justify-between gap-2 text-xs font-semibold">
                        <span className={item.isFree ? 'text-confirmed' : 'text-ink tabular-nums'}>
                          {item.isFree
                            ? t('Бесплатно', 'Free')
                            : item.priceAmount
                              ? `${t('От ', 'From ')}${formatPrice(item.priceAmount)}`
                              : item.cost || t('Открыть', 'Open')}
                        </span>
                        {offer ? (
                          <button
                            type="button"
                            onClick={() => onOpenOffering(offer)}
                            className="text-brand hover:underline cursor-pointer"
                          >
                            {t('Выбрать дату', 'Choose date')} →
                          </button>
                        ) : (
                          <a href={item.href} className="text-ocean hover:underline">
                            {t('Открыть', 'View')} →
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-muted">
                {t(
                  'Подборка пополняется по мере проверки новых событий и мест редакцией.',
                  'This collection fills automatically as editors verify new events and places.',
                )}
              </p>
            )}
          </div>
        )}
      </section>

      {/* Distinct commercial supplier offers: scheduled shows & tickets */}
      {highlightedShows.length > 0 && (
        <section className="space-y-3 pt-2" aria-label={t('Коммерческие шоу и билеты', 'Scheduled commercial shows and tickets')}>
          <div className="flex items-end justify-between gap-3">
            <div>
              <h2 className="text-panel text-ink">
                {t('Регулярные шоу и билеты поставщиков', 'Regular shows & supplier tickets')}
              </h2>
              <p className="text-sm text-muted">
                {t(
                  'Коммерческие программы по расписанию с бронированием мест.',
                  'Scheduled commercial shows and evening programmes with seat booking.',
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenShows}
              className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-ocean hover:text-brand shrink-0 cursor-pointer"
            >
              <span>{t('Все шоу и билеты', 'All shows & tickets')}</span>
              <ArrowRight className="size-4" aria-hidden="true" />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {highlightedShows.map((off) => (
              <button
                key={off.id}
                type="button"
                onClick={() => onOpenOffering(off)}
                className="group text-left flex flex-col overflow-hidden rounded-card border border-line bg-field hover:border-ocean transition-colors cursor-pointer"
              >
                {off.image && (
                  <img
                    src={off.image}
                    alt={pickText(lang, off.title, off.titleRu)}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    className="aspect-[16/10] w-full object-cover bg-wash"
                  />
                )}
                <div className="flex flex-1 flex-col gap-1.5 p-4">
                  <span className="text-xs text-muted">
                    {t('Предложение поставщика', 'Supplier offer')} · {areaLabel(off.area, t)}
                  </span>
                  <strong className="text-base font-semibold text-ink leading-snug line-clamp-2 group-hover:text-brand">
                    {pickText(lang, off.title, off.titleRu)}
                  </strong>
                  <div className="mt-auto pt-3 border-t border-line-soft flex items-baseline justify-between gap-2 text-sm tabular-nums">
                    <span className="font-bold text-brand">
                      {publishedPrice(off.priceAmount)
                        ? `${t('От ', 'From ')}${formatPrice(off.priceAmount)}`
                        : t('По запросу', 'On request')}
                    </span>
                    <span className="text-xs font-semibold text-ocean whitespace-nowrap">
                      {t('Выбрать дату', 'Choose date')} →
                    </span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
