import { availableResales, matchesManagedResale } from '../domain/managedResales';
import { marketNames } from '../domain/marketCopy';
import { heroDestinations, heroDestinationUrl } from '../domain/heroDestinations';
import { LifestyleSuggestions } from './LifestyleSuggestions';
import { SearchCategories } from './SearchCategories';
import {
  nearName,
  rentalDistricts,
  areaKey,
  areaChoices,
  quickChip,
} from '../domain/areaNames';
import {
  ChevronDown as CategoryArrow,
  Search,
  MapPin,
  Calendar,
  Users,
  Building2,
  ArrowRight,
  AlertTriangle,
  Compass,
  House,
  Ship,
  Car,
  LifeBuoy,
  PhoneCall,
  MessageCircle,
  X,
} from 'lucide-react';
import { GuideContact } from './GuideContact';
import { useProjects } from './ProjectDirectory';
import { districtKeywords } from '../data/bangGuide';
import { niches, type Hub } from '../domain/marketHubs';
import type { LifeSituationCategoryId, PlatformRole, DestinationConfig } from '../types';
import {
  RentalFilters,
  emptyRental,
  type RentalFiltersValue,
} from './RentalFilters';
import { StayFields } from './StayFields';
import { CatalogState } from '../domain/catalogState';
import { publishedPrice } from '../domain/catalogPresentation';
import { useShelf } from './Shelf';
import { hitCriteria, nextDay, stayDefaults } from '../domain/heroNavigation';
import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { useLanguage, localizeDestinationName } from '../i18n';
import { track } from '../utils/analytics';
import { useCurrency } from '../currency';
import { SERVICE_GROUPS_META } from '../utils/platformRegistries';
import {
  EMPTY_BUY_CRITERIA,
  isForSale,
  PRICE_BANDS,
  type BuyCriteria,
  type BuyHomeType,
  type BuyKind,
} from '../domain/buySearch';
import FederatedResults from './FederatedResults';
import {
  rentalIntent,
  federatedSearch,
  type MarketGroup,
  type SearchHit,
  type SearchSources,
} from '../utils/federatedSearch';
import {
  SOS_TOPICS,
  matchSosTopics,
  sosHref,
  type SosTopicId,
} from '../domain/sosTopics';
import {
  ADMIN_WHATSAPP_DISPLAY,
  buildAdminWhatsAppUrl,
} from '../utils/contactRouting';

// The Places input pulls in the Google Maps SDK (~130 kB); the default "all" mode never needs it.
const GooglePlacesSearchInput = lazy(() => import('./GooglePlacesSearchInput'));

export type QuickActionTarget = {
  tab: 'stays' | 'experiences' | 'services' | 'relocation' | 'investments' | 'consoles';
  serviceCategory?: string;
  relatedBookingId?: string;
};

export interface HeroSearchPayload {
  query: string;
  checkInDate: string;
  checkOutDate: string;
  guests: number;
  marketMode: 'all' | 'rent' | 'buy' | 'experiences' | 'services' | 'situations';
  timestamp: number;
  /** Purchase criteria from the Buy tab. */
  buy?: BuyCriteria;
  rental?: RentalFiltersValue;
  rentalMode?: 'rent_long' | 'rent_short';
  monthlyUsd?: number;
  /** Quick-picked service group (see SERVICE_GROUPS_META). */
  serviceGroup?: string;
  topic?: LifeSituationCategoryId;
  vertical?: string;
}

interface FirstScreenConciergeProps {
  topics?: { id: LifeSituationCategoryId; labelRu: string; labelEn: string }[];
  initialSearch?: HeroSearchPayload;
  activeRole: PlatformRole;
  activeDestination: DestinationConfig | undefined;
  destinations?: DestinationConfig[];
  onDestinationSelect?: (id: string) => void;
  onSelectRole: (role: PlatformRole) => void;
  retry?: () => void;
  onNavigateAction: (target: QuickActionTarget) => void;
  planReady?: boolean;
  onOpenQuiz: () => void;
  onOpenSos: () => void;
  onOpenSosRoute?: (topic?: SosTopicId) => void;
  onOpenMarketHub?: (hub: Hub | 'situations') => void;
  onHeroSearch?: (payload: HeroSearchPayload) => void;
  /** Catalogue to search across all marketplaces as the user types. */
  regionalSources?: Map<string, SearchSources>;
  searchSources?: SearchSources;
  onOpenSearchHit?: (hit: SearchHit, criteria: HeroSearchPayload) => void;
  onSeeAllInGroup?: (group: MarketGroup, criteria: HeroSearchPayload) => void;
  /** Live size of each marketplace, shown on the tabs and in the preview strip. */
  marketStats?: Partial<
    Record<
      'rent' | 'buy' | 'experiences' | 'services',
      {
        count: number;
        priced?: number;
        fromUsd?: number;
        unit?: 'night' | 'item' | 'total';
      }
    >
  >;
}

type MarketMode = HeroSearchPayload['marketMode'];

/** Which search fields each marketplace actually uses; the rest are hidden instead of ignored. */
const MODE_UI: Record<
  MarketMode,
  { dates: boolean; guests: boolean; date?: boolean; group?: MarketGroup }
> = {
  all: { dates: false, guests: false },
  rent: { dates: true, guests: true, group: 'rentals' },
  buy: { dates: false, guests: false, group: 'buy' },
  experiences: { dates: false, guests: true, date: true, group: 'experiences' },
  situations: { dates: false, guests: false, group: 'situations' },
  services: { dates: false, guests: false, group: 'services' },
};

const QUERY_SPAN: Record<number, string> = {
  5: 'xl:col-span-5',
  7: 'xl:col-span-7',
  10: 'xl:col-span-10',
};

export default function FirstScreenConcierge({
  activeDestination,
  retry,
  planReady,
  onOpenQuiz,
  onOpenSos,
  onOpenSosRoute,
  onOpenMarketHub,
  initialSearch,
  onHeroSearch,
  topics = [],
  searchSources,
  onOpenSearchHit,
  onSeeAllInGroup,
  marketStats,
}: FirstScreenConciergeProps) {
  const { lang, locale, t } = useLanguage();
  const destId = activeDestination?.id || 'phuket';
  const destName = localizeDestinationName(
    destId,
    activeDestination?.name || 'Phuket',
    locale
  );

  const [query, setQuery] = useState(initialSearch?.query ?? '');
  const defaults = stayDefaults(
    destId,
    initialSearch?.checkInDate,
    initialSearch?.checkOutDate
  );
  const [checkInDate, setCheckInDate] = useState(() => defaults.from);
  const [checkOutDate, setCheckOutDate] = useState(() => defaults.until);
  const [guests, setGuests] = useState(initialSearch?.guests ?? 2);
  const [marketMode, setMarketMode] = useState<MarketMode>(
    initialSearch?.marketMode ?? 'all'
  );
  const [rental, setRental] = useState(initialSearch?.rental ?? emptyRental);
  const filteredRent =
    marketMode === 'rent' &&
    !!(rental.areas.length || rental.classes.length || rental.bedrooms);
  const ui = MODE_UI[marketMode];
  const { formatPrice } = useCurrency();
  const catalogState = React.useContext(CatalogState);
  const [buy, setBuy] = useState<BuyCriteria>(
    initialSearch?.buy ?? EMPTY_BUY_CRITERIA
  );
  const [menu, showMenu] = useState(false);
  const [sosTrayOpen, setSosTrayOpen] = useState(false);

  const queries = React.useRef<Partial<Record<MarketMode, string>>>({});
  const recentKey = 'recentSearch:' + destId;
  const [recentOpen, showRecent] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);

  useEffect(() => {
    try {
      const list = JSON.parse(sessionStorage.getItem(recentKey) || '[]');
      setRecent(
        Array.isArray(list)
          ? list.filter((v) => typeof v === 'string').slice(0, 5)
          : []
      );
    } catch {
      setRecent([]);
    }
  }, [recentKey]);

  function updateRecent(list: string[]) {
    setRecent(list);
    try {
      sessionStorage.setItem(recentKey, JSON.stringify(list));
    } catch {}
  }

  function chooseMode(mode: MarketMode) {
    if (mode !== marketMode) {
      queries.current[marketMode] = query;
      setQuery(queries.current[mode] || '');
      setMarketMode(mode);
    }
    if (mode !== 'situations') setSosTrayOpen(false);
    showMenu(false);
  }

  function jumpToMarketplace(mode: MarketMode) {
    if (mode === 'situations') {
      if (onOpenSosRoute) onOpenSosRoute();
      else if (onOpenMarketHub) onOpenMarketHub('situations');
      else onOpenSos();
      return;
    }
    const hubMap: Partial<Record<MarketMode, Hub>> = {
      rent: 'stays',
      experiences: 'experiences',
      services: 'services',
      buy: 'investments',
    };
    const targetHub = hubMap[mode];
    if (targetHub && onOpenMarketHub && !query.trim() && !filteredRent && buyCount === 0) {
      onOpenMarketHub(targetHub);
      return;
    }
    onHeroSearch?.({
      ...criteria(),
      marketMode: mode,
      timestamp: Date.now(),
    });
  }

  const magazine =
    '/lifestyle' +
    (['phuket', 'bali'].includes(destId) ? '/' + destId : '') +
    '?' +
    new URLSearchParams({
      lang,
      ...(marketMode === 'all' && query.trim()
        ? { q: query.trim().slice(0, 100) }
        : {}),
    });

  const [hint, setHint] = useState(false);
  const toggle = <T,>(list: T[], v: T): T[] =>
    list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
  const setBuyField = (patch: Partial<BuyCriteria>) =>
    setBuy((b) => ({ ...b, ...patch, advise: false }));

  const guide = React.useContext(GuideContact);
  const projects = useProjects(destId, guide?.projects ?? []);
  const managed = useMemo(
    () =>
      destId === 'phuket' && guide?.openBuyerProject
        ? availableResales(projects).filter(
            (s) => !projects.some((r) => r.id === s.project && !r.visible)
          )
        : [],
    [destId, guide, projects]
  );

  const resaleMatches = useMemo(() => {
    if ((marketMode !== 'all' && marketMode !== 'buy') || query.trim().length < 2)
      return [];
    return managed.filter((u) =>
      matchesManagedResale(u, query, marketMode === 'buy' ? buy : undefined)
    );
  }, [managed, query, marketMode, buy]);

  const buyAreas = useMemo(
    () =>
      Array.from(
        new Set(
          (searchSources?.complexes || [])
            .filter(
              (c) =>
                (!c.destinationId || c.destinationId === destId) &&
                isForSale(c.dealModes)
            )
            .map((c) => String(c.area))
            .concat(managed.map((s) => s.home.area || 'Bangtao'))
        )
      ).sort(),
    [searchSources, destId, managed]
  );

  const buyCount =
    buy.areas.length +
    buy.kinds.length +
    buy.homeTypes.length +
    buy.priceBands.length +
    (buy.installment ? 1 : 0);

  const shelf = useShelf();
  const federated = useMemo(
    () =>
      catalogState === 'ready' && searchSources
        ? federatedSearch(
            query,
            { ...searchSources, shelfText: shelf.text },
            {
              destinationId: destId,
              isRu: lang === 'ru',
              guests: ui.guests ? guests : 1,
              buy: marketMode === 'buy' ? buy : undefined,
            }
          )
        : null,
    [
      catalogState,
      query,
      searchSources,
      destId,
      lang,
      guests,
      marketMode,
      buy,
      shelf.text,
      ui.guests,
    ]
  );

  const profiles = useMemo(() => {
    if (
      destId !== 'phuket' ||
      marketMode !== 'all' ||
      !guide?.openProject ||
      query.trim().length < 2
    )
      return [];
    const words = query
      .toLowerCase()
      .normalize('NFKC')
      .replace(/х[еэ]рит[еэ]й?дж/g, 'heritage')
      .replace(/легендари/g, 'legendary')
      .replace(/ла[яй]нтара/g, 'layantara')
      .replace(/судара/g, 'sudara')
      .split(/[^\p{L}\p{N}]+/u)
      .filter(Boolean);
    if (!words.length) return [];
    const liveIds = new Set(
      [
        ...(federated?.groups.rentals ?? []),
        ...(federated?.groups.buy ?? []),
      ].map((hit) => hit.id)
    );
    return projects.filter((row) => {
      if (
        resaleMatches.some((s) => s.project === row.id) ||
        !row.h ||
        !row.visible ||
        liveIds.has(row.id) ||
        liveIds.has(row.key)
      )
        return false;
      const text = [
        row.id,
        row.title,
        row.developer,
        districtKeywords(row.h),
        'Phuket Пхукет',
      ]
        .join(' ')
        .toLowerCase();
      return words.every((word) => text.includes(word));
    });
  }, [destId, marketMode, guide, query, federated, projects, resaleMatches]);

  const matchedSosTopics = useMemo(() => matchSosTopics(query), [query]);

  const mode = rentalIntent(
    checkInDate,
    checkOutDate,
    federated?.groups.rentals || []
  );

  const criteria = (): HeroSearchPayload => ({
    query: query.trim(),
    checkInDate,
    checkOutDate,
    guests,
    marketMode,
    rentalMode: mode,
    ...(marketMode === 'all'
      ? { checkInDate: '', checkOutDate: '', guests: 1, rentalMode: undefined }
      : {}),
    ...(marketMode === 'buy'
      ? { buy }
      : filteredRent
        ? { rental }
        : {}),
    timestamp: Date.now(),
  });

  useEffect(() => {
    window.history.replaceState(
      { ...window.history.state, draft: criteria() },
      ''
    );
  }, [query, checkInDate, checkOutDate, guests, marketMode, buy, mode, rental]);

  useEffect(() => {
    setHint(false);
  }, [query, marketMode]);

  useEffect(() => {
    const text = query.trim();
    if (
      text.length < 2 ||
      (!federated && !resaleMatches.length && !profiles.length)
    )
      return undefined;
    const total = !federated
      ? 0
      : ui.group
        ? federated.totals[ui.group]
        : (Object.values(federated.totals) as number[]).reduce(
            (sum, n) => sum + n,
            0
          );
    const timer = window.setTimeout(
      () =>
        track('search_submit', {
          results: total + profiles.length + resaleMatches.length,
        }),
      1200
    );
    return () => window.clearTimeout(timer);
  }, [query, federated, ui.group, profiles.length, resaleMatches.length]);

  const scoped = useMemo(() => {
    if (!federated || !ui.group) return federated;
    const g = ui.group;
    const zero = {
      rentals: 0,
      experiences: 0,
      services: 0,
      situations: 0,
      buy: 0,
    };
    return {
      groups: {
        rentals: [],
        experiences: [],
        services: [],
        situations: [],
        buy: [],
        [g]: federated.groups[g],
      } as typeof federated.groups,
      totals: { ...zero, [g]: federated.totals[g] },
    };
  }, [federated, ui.group]);

  const curatedDistricts = rentalDistricts(
    destId,
    (activeDestination?.neighborhoods || []).map((n) => n.name)
  );
  const term = areaKey(query);
  const districts =
    marketMode === 'all' && term.length >= 2
      ? curatedDistricts.filter((d) => areaKey(d).includes(term)).slice(0, 4)
      : [];

  const categories =
    marketMode === 'all' && term.length >= 2 ? heroDestinations(query, t) : [];
  const correction =
    marketMode === 'all' &&
    !resaleMatches.length &&
    !profiles.length &&
    !districts.length &&
    !categories.length &&
    !matchedSosTopics.length &&
    term.length >= 4
      ? [
          ...curatedDistricts,
          ...(destId === 'phuket'
            ? projects.flatMap((p) => p.title.split(/\s+/))
            : []),
          ...niches.map((n) => t(n[2], n[3])),
        ].find((v) => nearName(term, areaKey(v)))
      : undefined;

  const handleSubmitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (marketMode === 'all' && !query.trim()) {
      showMenu(true);
      return;
    }
    const text = query.trim();
    if (
      marketMode !== 'situations' &&
      text.length >= 2 &&
      text.length <= 60 &&
      !/[0-9@]/.test(text)
    ) {
      updateRecent([text, ...recent.filter((q) => q !== text)].slice(0, 5));
    }
    if (marketMode === 'all' && query.trim().length < 2) {
      setHint(true);
      document.getElementById('hero-search-query')?.focus();
      return;
    }
    if (matchedSosTopics.length > 0 && marketMode === 'all') {
      const results = document.getElementById('all-results');
      results?.focus({ preventScroll: true });
      results?.scrollIntoView({ block: 'nearest' });
      return;
    }
    if (marketMode === 'all' || resaleMatches.length) {
      const results = document.getElementById('all-results');
      results?.focus({ preventScroll: true });
      results?.scrollIntoView({ block: 'nearest' });
      return;
    }
    onHeroSearch?.(criteria());
    if (marketMode === 'rent') {
      const catalogEl = document.getElementById('marketplace-catalog');
      if (catalogEl) {
        catalogEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  };

  const districtPlaceholders =
    areaChoices(curatedDistricts)
      .slice(0, 3)
      .map(([, label]) => label)
      .join(', ') || 'Bangtao, Layan, Laguna';

  const MODE_COPY: Record<
    MarketMode,
    { label: string; placeholder: string; cta: string }
  > = {
    all: {
      label: t('Что вы ищете?', 'What are you looking for?'),
      placeholder: t(
        'Район, комплекс, яхта, авто или вопрос…',
        'Area, project, yacht, car or question…'
      ),
      cta: t('Найти', 'Search'),
    },
    rent: {
      label: t('Район, название или адрес', 'District, hotel or address'),
      placeholder: `${districtPlaceholders}...`,
      cta: t('Найти жильё', 'Find a home'),
    },
    buy: {
      label: t('Район или проект', 'District or project'),
      placeholder: t(
        'Лагуна, Лаян, Капри, новостройки…',
        'Laguna, Layan, Capri, new builds…'
      ),
      cta: t('Найти объекты', 'Find properties'),
    },
    experiences: {
      label: t('Экскурсия, остров или яхта', 'Yacht, island or programme'),
      placeholder: t(
        'Прогулка на яхте, Пхи-Пхи, ресторан…',
        'Sunset yacht, Phi Phi, restaurant…'
      ),
      cta: t('Найти впечатления', 'Find experiences'),
    },
    situations: {
      label: t(marketNames.situations.ru, marketNames.situations.en),
      placeholder: t(
        'ДТП, врач, не пропускают на границе, виза…',
        'Accident, doctor, border issue, visa…'
      ),
      cta: t('Найти', 'Search'),
    },
    services: {
      label: t('Какая услуга вам нужна?', 'What do you need?'),
      placeholder: t(
        'Трансфер, аренда авто, уборка, помощь с визой…',
        'Transfer, car rental, cleaning, visa help…'
      ),
      cta: t('Найти услуги', 'Find services'),
    },
  };

  const copy = MODE_COPY[marketMode];
  const emptyAll =
    !managed.length &&
    marketMode === 'all' &&
    marketStats?.rent?.count === 0 &&
    marketStats.buy?.count === 0 &&
    marketStats.services?.count === 0 &&
    marketStats.experiences?.count === 0;
  const stat =
    filteredRent || marketMode === 'all' || marketMode === 'situations'
      ? undefined
      : marketStats?.[marketMode];

  const searchForm = React.useRef<HTMLFormElement>(null);
  const validFor = (group: MarketGroup) =>
    (group !== 'rentals' && group !== 'experiences') ||
    searchForm.current?.reportValidity();
  const openMarket = () => searchForm.current?.requestSubmit();
  const querySpan =
    QUERY_SPAN[
      10 - (ui.dates ? 3 : 0) - (ui.guests ? 2 : 0) - (ui.date ? 3 : 0)
    ] || 'xl:col-span-5';

  const searchModes = [
    { id: 'all' as const, label: t('Все разделы', 'All categories') },
    { id: 'rent' as const, label: t('Аренда жилья', 'Stays') },
    { id: 'experiences' as const, label: t('Впечатления', 'Experiences') },
    { id: 'services' as const, label: t('Услуги', 'Services') },
    { id: 'buy' as const, label: t('Покупка недвижимости', 'Homes for sale') },
    {
      id: 'situations' as const,
      label: t(marketNames.situations.ru, marketNames.situations.en),
    },
  ];

  const deckCards: Array<{
    id: MarketMode;
    title: string;
    hint: string;
    Icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
    isSos?: boolean;
  }> = [
    {
      id: 'all',
      title: t('Все разделы', 'All sections'),
      hint: t('Единый поиск', 'Search all'),
      Icon: Compass,
    },
    {
      id: 'rent',
      title: t('Аренда жилья', 'Stays'),
      hint: marketStats?.rent?.count
        ? `${marketStats.rent.count} · ${t('виллы и кондо', 'villas & condos')}`
        : t('Посуточно и месяц+', 'Nightly & monthly'),
      Icon: House,
    },
    {
      id: 'experiences',
      title: t('Впечатления', 'Experiences'),
      hint: marketStats?.experiences?.count
        ? `${marketStats.experiences.count} · ${t('яхты и туры', 'yachts & tours')}`
        : t('Яхты, острова, ужины', 'Yachts, tours, dining'),
      Icon: Ship,
    },
    {
      id: 'services',
      title: t('Услуги', 'Services'),
      hint: marketStats?.services?.count
        ? `${marketStats.services.count} · ${t('авто и быт', 'cars & local care')}`
        : t('Трансфер, авто, визы', 'Transfers, cars, visas'),
      Icon: Car,
    },
    {
      id: 'buy',
      title: t('Покупка жилья', 'Homes for sale'),
      hint:
        (marketStats?.buy?.count ?? 0) + managed.length > 0
          ? `${(marketStats?.buy?.count ?? 0) + managed.length} · ${t('ЖК и вторичка', 'new & resale')}`
          : t('Новостройки и вторичка', 'Off-plan & resale'),
      Icon: Building2,
    },
    {
      id: 'situations',
      title: t('Помощь и SOS', 'Help & SOS'),
      hint: t('ДТП, врач, граница', 'Crash, medical, border'),
      Icon: LifeBuoy,
      isSos: true,
    },
  ];

  const compact = marketMode === 'all';
  const emergencyTeamWhatsapp = buildAdminWhatsAppUrl(
    t(
      `SOS Пхукет · Нужна срочная связь с дежурным координатором (${destName}).`,
      `SOS Phuket · Need urgent contact with on-duty coordinator (${destName}).`
    )
  );

  return (
    <section
      aria-label={t('Главный экран и поиск', 'Hero & Search')}
      className="destination-intro pt-2 sm:pt-4"
    >
      <div className="rounded-3xl bg-gradient-to-b from-mist via-mist/55 to-white border border-line/80 px-2.5 py-4 sm:p-6 lg:p-8 space-y-4 sm:space-y-5">
        {/* Clean Light Stage Heading */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 px-1.5 sm:px-0">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-brand">
              {destName}
              <span aria-hidden="true"> · </span>
              <span className="text-muted font-medium">
                {t(
                  'жильё, впечатления, сервисы и помощь 24/7',
                  'stays, experiences, local services & 24/7 help'
                )}
              </span>
            </p>
            <h1 className="text-[24px] leading-[1.18] font-bold tracking-tight text-ink text-balance sm:text-3xl lg:text-[36px]">
              {destId === 'phuket'
                ? t(
                    'Всё для отдыха и жизни на Пхукете',
                    'Everything for your stay in Phuket'
                  )
                : t('Отдых и жизнь · ', 'Explore ') + destName}
            </h1>
          </div>
          <button
            type="button"
            onClick={onOpenQuiz}
            className="hidden sm:inline-flex min-h-11 items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-line hover:border-brand/50 text-sm font-semibold text-brand transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <span>
              {planReady
                ? t('Мой план поездки', 'My trip plan')
                : t('Помогите выбрать', 'Help me choose')}
            </span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Large Icon-Illustrated Marketplace Switcher Cards Above Search */}
        <div
          data-marketplace-deck
          role="group"
          aria-label={t('Выбор раздела платформы', 'Choose marketplace')}
          className="grid grid-cols-3 lg:grid-cols-6 gap-1.5 sm:gap-2.5"
        >
          {deckCards.map(({ id, title, hint: sub, Icon, isSos }) => {
            const active = isSos
              ? sosTrayOpen || marketMode === 'situations'
              : marketMode === id;
            return (
              <button
                key={id}
                type="button"
                data-deck-card={id}
                aria-pressed={active}
                onClick={() => {
                  if (isSos) {
                    if (sosTrayOpen && onOpenSosRoute) {
                      onOpenSosRoute();
                      return;
                    }
                    setSosTrayOpen((prev) => !prev);
                    return;
                  }
                  if (marketMode === id && id !== 'all') {
                    jumpToMarketplace(id);
                    return;
                  }
                  chooseMode(id);
                  requestAnimationFrame(() => {
                    if (window.innerWidth >= 768) {
                      document
                        .getElementById('hero-search-query')
                        ?.focus({ preventScroll: true });
                    }
                  });
                }}
                className={`group relative min-h-[68px] sm:min-h-[78px] px-2 py-2.5 sm:px-3.5 sm:py-3 rounded-2xl border text-left flex flex-col sm:flex-row items-center sm:items-center gap-1.5 sm:gap-3 transition-all cursor-pointer min-w-0 ${
                  isSos
                    ? active
                      ? 'bg-[#FDECEC] border-danger text-danger shadow-xs'
                      : 'bg-white border-danger/25 hover:border-danger/60 hover:bg-[#FDECEC]/45 text-ink'
                    : active
                      ? 'bg-white border-brand ring-2 ring-brand/15 text-brand shadow-xs'
                      : 'bg-white/90 border-line hover:border-brand/45 hover:bg-white text-ink'
                }`}
              >
                <span
                  className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl grid place-items-center shrink-0 transition-colors ${
                    isSos
                      ? active
                        ? 'bg-danger text-white'
                        : 'bg-[#FDECEC] text-danger'
                      : active
                        ? 'bg-brand text-white'
                        : 'bg-teal-50 text-brand group-hover:bg-teal-50/90'
                  }`}
                >
                  <Icon className="w-4 h-4 sm:w-5 sm:h-5" strokeWidth={1.85} />
                </span>
                <span className="min-w-0 flex-1 text-center sm:text-left">
                  <span
                    className={`block text-[12px] sm:text-sm font-semibold leading-tight break-words ${
                      isSos
                        ? 'text-danger'
                        : active
                          ? 'text-brand'
                          : 'text-ink group-hover:text-brand'
                    }`}
                  >
                    {title}
                  </span>
                  <span className="hidden sm:block text-xs text-muted mt-0.5 truncate tabular-nums">
                    {sub}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        {/* Unified Airbnb-Style Search Capsule */}
        <form
          ref={searchForm}
          onFocus={(e) => {
            if (
              e.target.id === 'hero-search-query' &&
              marketMode === 'all' &&
              !query
            )
              showRecent(true);
          }}
          onBlur={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null))
              showRecent(false);
          }}
          onSubmit={handleSubmitSearch}
          className="intro-search relative bg-white rounded-2xl p-2 sm:p-2.5 shadow-[0_8px_28px_rgba(23,35,33,0.07)] border border-line space-y-1.5"
          data-compact={compact}
        >
          {/* Compact Scope Button (preserves SearchCategories dialog & keyboard flow) */}
          <div className="intro-scope flex flex-wrap items-center justify-between gap-2 px-1 sm:px-0">
            <button
              type="button"
              data-search-mode={marketMode}
              aria-haspopup="dialog"
              aria-expanded={menu}
              aria-label={
                t('Область поиска', 'Search category') +
                ' · ' +
                searchModes.find((m) => m.id === marketMode)?.label
              }
              onClick={() => showMenu(true)}
              className="min-w-0 flex items-center justify-between text-left gap-1.5 bg-teal-50/90 hover:bg-teal-50 rounded-xl min-h-11 px-3 font-semibold text-brand text-xs sm:text-sm transition-colors cursor-pointer"
            >
              <span className="truncate">
                {searchModes.find((m) => m.id === marketMode)?.label}
              </span>
              <CategoryArrow size={15} className="shrink-0" />
            </button>

            {marketMode !== 'all' && (
              <button
                type="button"
                onClick={() => jumpToMarketplace(marketMode)}
                className="inline-flex lg:hidden min-h-11 items-center gap-1 px-2.5 text-xs font-semibold text-brand hover:underline cursor-pointer"
              >
                <span>
                  {marketMode === 'situations'
                    ? t('Открыть экран SOS', 'Open SOS hub')
                    : t('Перейти в каталог', 'Open catalog')}
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {marketMode === 'rent' && (
            <RentalFilters
              value={rental}
              change={setRental}
              areas={[
                ...curatedDistricts,
                ...(searchSources?.complexes || [])
                  .filter((p) => !p.destinationId || p.destinationId === destId)
                  .map((p) => p.area),
              ]}
            />
          )}

          <div className="intro-fields grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-2 items-center pt-1 border-t border-ink/[0.06]">
            {/* 1. Live Search Input */}
            <div
              className={`${querySpan} flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-mist/80 transition-colors`}
            >
              <Search
                className="w-4 h-4 text-brand shrink-0"
                strokeWidth={1.9}
              />
              <div className="intro-query min-w-0 flex-1">
                <div className="flex items-center gap-2 mb-0.5">
                  <label
                    htmlFor="hero-search-query"
                    className="text-xs font-semibold text-muted block"
                  >
                    {copy.label}
                  </label>
                </div>
                {hint && (
                  <p
                    id="hero-query-hint"
                    role="status"
                    className="px-3 py-2 text-sm text-brand"
                  >
                    {t(
                      'Введите хотя бы два символа. Чтобы посмотреть все предложения, выберите раздел.',
                      'Enter at least two characters or select a category to see all options.'
                    )}
                  </p>
                )}
                {marketMode === 'all' ? (
                  <input
                    type="search"
                    id="hero-search-query"
                    aria-label={copy.label}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        setQuery('');
                        setHint(false);
                      }
                      if (e.key === 'ArrowDown') {
                        const first = document.querySelector<HTMLElement>(
                          '#all-results button,#all-results a'
                        );
                        if (first) {
                          e.preventDefault();
                          first.focus();
                        }
                      }
                    }}
                    aria-describedby={hint ? 'hero-query-hint' : undefined}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={copy.placeholder}
                    className="w-full min-w-0 bg-transparent text-sm font-medium text-ink placeholder:text-muted focus-visible:ring-2 focus-visible:ring-brand rounded"
                  />
                ) : (
                  <Suspense
                    fallback={
                      <input
                        type="search"
                        id="hero-search-query"
                        aria-label={copy.label}
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder={copy.placeholder}
                        className="w-full min-w-0 bg-transparent text-sm font-medium text-ink placeholder:text-muted rounded"
                      />
                    }
                  >
                    <GooglePlacesSearchInput
                      errorId={hint ? 'hero-query-hint' : undefined}
                      id="hero-search-query"
                      ariaLabel={copy.label}
                      destinationId={destId}
                      value={query}
                      onChange={setQuery}
                      onSelectPlace={(place) =>
                        setQuery(
                          place.area || place.name || place.formattedAddress
                        )
                      }
                      curatedAreas={curatedDistricts}
                      leadingIcon="none"
                      tone="light"
                      placeholder={copy.placeholder}
                      inputClassName="w-full bg-transparent text-sm font-medium text-ink placeholder:text-muted focus-visible:ring-2 focus-visible:ring-brand rounded pr-7"
                    />
                  </Suspense>
                )}
              </div>
            </div>

            {/* 2. Airbnb-style quick Dates & Guests trigger when in "All" mode on tablet/desktop */}
            {marketMode === 'all' && (
              <div className="intro-extra hidden md:flex items-center border-l border-line pl-2">
                <button
                  type="button"
                  data-expand-stay-dates
                  onClick={() => chooseMode('rent')}
                  className="min-h-11 px-3 py-1.5 rounded-xl hover:bg-mist text-left flex items-center gap-2.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Calendar className="w-4 h-4 text-brand shrink-0" strokeWidth={1.75} />
                  <span className="leading-tight">
                    <span className="block text-[11px] font-semibold text-muted">
                      {t('Даты и гости', 'Dates & guests')}
                    </span>
                    <span className="block text-xs font-semibold text-ink tabular-nums">
                      {t('Выбрать даты · ', 'Add dates · ')}
                      {guests}{' '}
                      {t(
                        guests === 1 ? 'гость' : guests < 5 ? 'гостя' : 'гостей',
                        guests === 1 ? 'guest' : 'guests'
                      )}
                    </span>
                  </span>
                </button>
              </div>
            )}

            {/* 2b. Full inline Check-in / Check-out / Guests fields in Rent & Experiences modes */}
            <>
              {ui.dates && (
                <StayFields
                  hero
                  t={t}
                  min={defaults.today}
                  from={checkInDate}
                  until={checkOutDate}
                  guests={guests}
                  maxNights={180}
                  onArrival={(next) => {
                    setCheckInDate(next);
                    if (
                      checkOutDate <= next ||
                      checkOutDate > nextDay(next, 180)
                    )
                      setCheckOutDate(nextDay(next, 5));
                  }}
                  onDeparture={setCheckOutDate}
                  onGuests={(n) => setGuests(Number(n))}
                />
              )}
            </>

            {ui.date && (
              <div className="intro-extra xl:col-span-3 flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-mist transition-colors xl:border-l xl:border-line">
                <Calendar
                  className="w-4 h-4 text-brand shrink-0"
                  strokeWidth={1.75}
                />
                <div className="min-w-0 flex-1">
                  <label
                    htmlFor="hero-exp-date"
                    className="text-xs font-semibold text-muted block"
                  >
                    {t('Желаемая дата', 'Preferred date')}
                  </label>
                  <input
                    id="hero-exp-date"
                    type="date"
                    value={checkInDate}
                    required
                    min={defaults.today}
                    onChange={(e) => {
                      const next = e.target.value;
                      setCheckInDate(next);
                      if (next && checkOutDate <= next)
                        setCheckOutDate(nextDay(next, 5));
                    }}
                    className="w-full min-w-0 bg-transparent text-sm font-medium text-ink focus-visible:ring-2 focus-visible:ring-brand mt-0.5"
                  />
                </div>
              </div>
            )}

            {ui.guests && !ui.dates && (
              <div className="intro-extra xl:col-span-2 flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-mist transition-colors xl:border-l xl:border-line">
                <Users
                  className="w-4 h-4 text-brand shrink-0"
                  strokeWidth={1.75}
                />
                <div className="min-w-0 flex-1">
                  <label
                    htmlFor="hero-guests"
                    className="text-xs font-semibold text-muted block"
                  >
                    {t('Гости', 'Guests')}
                  </label>
                  <select
                    id="hero-guests"
                    value={guests}
                    onChange={(e) => setGuests(Number(e.target.value))}
                    className="w-full bg-transparent text-sm font-medium text-ink focus-visible:ring-2 focus-visible:ring-brand mt-0.5 cursor-pointer"
                  >
                    {Array.from({ length: 16 }, (_, i) => i + 1).map((num) => (
                      <option key={num} value={num}>
                        {num}{' '}
                        {t(
                          num === 1 ? 'гость' : num < 5 ? 'гостя' : 'гостей',
                          num === 1 ? 'guest' : 'guests'
                        )}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            {/* 4. Submit CTA */}
            <div className="intro-submit xl:col-span-2 flex items-center justify-end pl-1">
              <button
                type="submit"
                aria-label={copy.cta}
                className="w-full px-3.5 py-3.5 bg-brand hover:bg-brand-hover active:translate-y-px text-white text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap shadow-xs"
              >
                <Search className="w-4 h-4" strokeWidth={2} />
                <span>{copy.cta}</span>
              </button>
            </div>
          </div>

          {recentOpen &&
            marketMode === 'all' &&
            !query &&
            recent.length > 0 && (
              <div className="flex gap-2 overflow-x-auto px-2 items-center">
                <span className="text-sm text-muted">
                  {t('Недавние', 'Recent')}
                </span>
                {recent.map((q) => (
                  <button
                    key={q}
                    type="button"
                    className={quickChip + ' shrink-0'}
                    onClick={() => {
                      setQuery(q);
                      showRecent(false);
                    }}
                  >
                    {q}
                  </button>
                ))}
                <button
                  type="button"
                  className="text-sm text-brand underline min-h-11"
                  onClick={() => updateRecent([])}
                >
                  {t('Очистить', 'Clear')}
                </button>
              </div>
            )}

          {marketMode === 'all' && !query.trim() && (
            <div className="phone-chips flex overflow-x-auto gap-2 px-1 sm:px-2 py-0.5">
              {niches
                .filter((n) =>
                  [
                    'transfers',
                    'yachts',
                    'restaurants',
                    'tours',
                    'shows',
                    'car-rental',
                    'flowers',
                    'cleaning',
                    'fast-track',
                    'visas',
                  ].includes(n[1])
                )
                .map((n) => (
                  <button
                    key={n[1]}
                    data-shortcut={n[1]}
                    type="button"
                    className={quickChip + ' shrink-0'}
                    onClick={() =>
                      onHeroSearch?.({
                        ...criteria(),
                        query: '',
                        marketMode:
                          n[0] === 'services' ? 'services' : 'experiences',
                        vertical: n[5],
                        checkInDate: '',
                        checkOutDate: '',
                        guests: 1,
                      })
                    }
                  >
                    {t(n[2], n[3])}
                  </button>
                ))}
            </div>
          )}

          {marketMode === 'buy' && (
            <div className="border-t border-ink/[0.06] px-2 pt-3 pb-2 space-y-3">
              {(
                [
                  {
                    label: t('Район', 'Area'),
                    items: areaChoices([...buy.areas, ...buyAreas]).map(
                      ([d, label]) => ({
                        id: d,
                        label,
                        on: buy.areas.includes(d),
                        flip: () =>
                          setBuyField({ areas: toggle(buy.areas, d) }),
                      })
                    ),
                  },
                  {
                    label: t('Вариант покупки', 'Type of deal'),
                    items: (
                      [
                        ['new_build', t('Новостройка', 'New build')],
                        [
                          'assignment',
                          t('Переуступка в новостройке', 'Off-plan assignment'),
                        ],
                        ['resale', t('Вторичное жильё', 'Secondary market')],
                      ] as Array<[BuyKind, string]>
                    ).map(([id, label]) => ({
                      id,
                      label,
                      on: buy.kinds.includes(id),
                      flip: () =>
                        setBuyField({ kinds: toggle(buy.kinds, id) }),
                    })),
                  },
                  {
                    label: t('Объект', 'Property'),
                    items: (
                      [
                        ['villa', t('Вилла', 'Villa')],
                        ['condo', t('Квартира', 'Condo')],
                      ] as Array<[BuyHomeType, string]>
                    ).map(([id, label]) => ({
                      id,
                      label,
                      on: buy.homeTypes.includes(id),
                      flip: () =>
                        setBuyField({ homeTypes: toggle(buy.homeTypes, id) }),
                    })),
                  },
                  {
                    label: t('Бюджет', 'Budget'),
                    items: PRICE_BANDS.map((b) => ({
                      id: b.id,
                      label: Number.isFinite(b.maxUsd)
                        ? `${formatPrice(b.minUsd)} – ${formatPrice(b.maxUsd)}`
                        : `${formatPrice(b.minUsd)}+`,
                      on: buy.priceBands.includes(b.id),
                      flip: () =>
                        setBuyField({
                          priceBands: toggle(buy.priceBands, b.id),
                        }),
                    })),
                  },
                ]
              )
                .filter((row) => row.items.length > 0)
                .map((row) => (
                  <div
                    key={row.label}
                    className="flex flex-wrap items-center gap-1.5"
                  >
                    <span className="w-24 shrink-0 text-sm leading-snug font-semibold text-muted">
                      {row.label}
                    </span>
                    {row.items.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={item.on}
                        onClick={item.flip}
                        className={`min-h-11 px-3 py-1.5 rounded-full border text-sm leading-snug font-semibold cursor-pointer transition-colors ${
                          item.on
                            ? 'bg-brand border-brand text-white'
                            : 'bg-white border-ink/[0.14] text-ink hover:border-brand'
                        } ${buy.advise ? 'opacity-50' : ''}`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                ))}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  aria-pressed={buy.installment}
                  onClick={() =>
                    setBuyField({ installment: !buy.installment })
                  }
                  className={`min-h-11 px-3 py-1.5 rounded-full border text-sm leading-snug font-semibold cursor-pointer ${
                    buy.installment
                      ? 'bg-brand border-brand text-white'
                      : 'bg-white border-ink/[0.14] text-ink hover:border-brand'
                  }`}
                >
                  {t('Рассрочка от застройщика', 'Developer payment plan')}
                </button>
                <button
                  type="button"
                  aria-pressed={buy.advise}
                  onClick={() =>
                    setBuy(
                      buy.advise
                        ? EMPTY_BUY_CRITERIA
                        : { ...EMPTY_BUY_CRITERIA, advise: true }
                    )
                  }
                  className={`min-h-11 px-3 py-1.5 rounded-full border text-sm leading-snug font-semibold cursor-pointer ${
                    buy.advise
                      ? 'bg-[#80601B] border-[#80601B] text-white'
                      : 'bg-[#E9C978]/25 border-[#E9C978] text-[#7A5A12] hover:bg-[#E9C978]/45'
                  }`}
                >
                  {t('Помогите выбрать', 'Not sure — recommend for me')}
                </button>
                {(buyCount > 0 || buy.advise) && (
                  <button
                    type="button"
                    onClick={() => setBuy(EMPTY_BUY_CRITERIA)}
                    className="text-xs font-semibold text-muted hover:text-ink cursor-pointer ml-auto"
                  >
                    {t('Сбросить', 'Clear')}
                  </button>
                )}
              </div>
            </div>
          )}

          {(marketMode === 'experiences' || marketMode === 'situations') && (
            <div className="phone-chips flex gap-2 overflow-x-auto px-2 py-1">
              {(marketMode === 'experiences'
                ? niches
                    .filter((n) => n[0] === 'experiences')
                    .map((n) => ({
                      label: t(n[2], n[3]),
                      filter: { vertical: n[5] },
                    }))
                : topics.map((c) => ({
                    label: t(c.labelRu, c.labelEn),
                    filter: { topic: c.id },
                  }))
              ).map(({ label, filter }) => (
                <button
                  type="button"
                  key={label}
                  className={quickChip + ' shrink-0'}
                  onClick={() =>
                    onHeroSearch?.({ ...criteria(), ...filter })
                  }
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          {marketMode === 'services' && (
            <div className="border-t border-ink/[0.06] px-2 pt-3 pb-2 flex flex-wrap items-center gap-1.5">
              <span className="w-24 shrink-0 text-sm leading-snug font-semibold text-muted">
                {t('Быстрый выбор', 'Quick pick')}
              </span>
              {SERVICE_GROUPS_META.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() =>
                    onHeroSearch?.({
                      query: query.trim(),
                      checkInDate,
                      checkOutDate,
                      guests,
                      marketMode: 'services',
                      timestamp: Date.now(),
                      serviceGroup: g.id,
                    })
                  }
                  className={quickChip}
                >
                  {t(g.labelRu, g.labelEn)}
                </button>
              ))}
            </div>
          )}

          {/* Capsule Emergency Contact Bar — Always accessible directly on the search capsule */}
          <div
            data-capsule-emergency-bar
            className="flex flex-wrap items-center justify-between gap-2 pt-1.5 px-1 sm:px-2 border-t border-line/70"
          >
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-capsule-sos
                aria-expanded={sosTrayOpen}
                onClick={() => setSosTrayOpen((prev) => !prev)}
                className={`min-h-11 px-3 py-1.5 rounded-xl border text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer ${
                  sosTrayOpen
                    ? 'bg-danger border-danger text-white'
                    : 'bg-[#FDECEC]/85 border-danger/20 hover:bg-[#FDECEC] text-danger'
                }`}
              >
                <AlertTriangle className="w-4 h-4 shrink-0" strokeWidth={2} />
                <span>
                  {t('Экстренная связь с нами · SOS', 'Emergency contact · SOS')}
                </span>
              </button>
              <span className="hidden md:inline text-xs text-muted">
                {t(
                  'ДТП, медицинская помощь, не пропускают на границе — в одно нажатие',
                  'Road crash, medical help, border hold — one tap away'
                )}
              </span>
            </div>

            <div className="flex items-center gap-2 ml-auto">
              <a
                href={emergencyTeamWhatsapp}
                target="_blank"
                rel="noopener noreferrer"
                data-capsule-whatsapp
                className="min-h-11 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-confirmed hover:bg-mist inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">
                  {t('Дежурный WhatsApp', 'On-duty WhatsApp')}
                </span>
                <span className="sm:hidden">WhatsApp</span>
              </a>
              <a
                href={sosHref(undefined, locale)}
                onClick={(e) => {
                  if (onOpenSosRoute) {
                    e.preventDefault();
                    onOpenSosRoute();
                  }
                }}
                className="min-h-11 px-2.5 py-1.5 rounded-xl text-xs font-semibold text-danger hover:underline inline-flex items-center gap-1 whitespace-nowrap"
              >
                <span>{t('Маршрут SOS', 'SOS Hub')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

          {/* Inline Expandable 7-Category SOS Quick-Dispatcher inside the Search Capsule */}
          {sosTrayOpen && (
            <div
              data-capsule-sos-tray
              role="region"
              aria-label={t(
                'Быстрый выбор экстренной ситуации',
                'Quick emergency category picker'
              )}
              className="rounded-2xl bg-[#FDECEC]/55 border border-danger/25 p-3 sm:p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-0.5">
                  <p className="text-sm font-bold text-ink">
                    {t(
                      'Выберите, что случилось — откроем прямую связь и инструкцию',
                      'Select what happened for direct team contact & instructions'
                    )}
                  </p>
                  <p className="text-xs text-muted">
                    {t(
                      'При угрозе жизни звоните сразу: 1669 скорая · 191 полиция · 1155 турполиция · 1178 иммиграция.',
                      'Life-threatening emergency: call 1669 Ambulance · 191 Police · 1155 Tourist Police · 1178 Immigration.'
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSosTrayOpen(false)}
                  aria-label={t('Свернуть панель SOS', 'Collapse SOS panel')}
                  className="min-w-11 min-h-11 rounded-xl hover:bg-white/80 grid place-items-center text-muted hover:text-ink cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                {SOS_TOPICS.map((topic) => (
                  <button
                    key={topic.id}
                    type="button"
                    data-capsule-sos-topic={topic.id}
                    onClick={() => {
                      setSosTrayOpen(false);
                      if (onOpenSosRoute) onOpenSosRoute(topic.id);
                      else onOpenSos();
                    }}
                    className="min-h-12 px-3 py-2.5 rounded-xl bg-white border border-danger/20 hover:border-danger text-left flex items-start justify-between gap-2 transition-colors cursor-pointer"
                  >
                    <span className="min-w-0">
                      <span className="block text-xs sm:text-sm font-semibold text-ink leading-snug">
                        {t(topic.titleRu, topic.titleEn)}
                      </span>
                      <span className="block text-[11px] text-muted mt-0.5 leading-snug">
                        {t(topic.shortRu, topic.shortEn)}
                      </span>
                    </span>
                    <span className="text-xs font-mono font-bold tabular-nums text-danger shrink-0">
                      {topic.hotline}
                    </span>
                  </button>
                ))}

                <a
                  href={emergencyTeamWhatsapp}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-12 px-3 py-2.5 rounded-xl bg-confirmed hover:opacity-95 text-white flex items-center justify-between gap-2 transition-opacity"
                >
                  <span className="min-w-0">
                    <span className="block text-xs sm:text-sm font-bold leading-snug">
                      {t('Написать команде сразу', 'Message our team now')}
                    </span>
                    <span className="block text-[11px] text-white/90 mt-0.5 font-mono tabular-nums">
                      WhatsApp {ADMIN_WHATSAPP_DISPLAY}
                    </span>
                  </span>
                  <MessageCircle className="w-4 h-4 shrink-0" />
                </a>
              </div>
            </div>
          )}
        </form>

        {menu && (
          <SearchCategories
            destination={destId}
            modes={searchModes}
            current={marketMode}
            choose={chooseMode}
            close={() => showMenu(false)}
            magazine={magazine}
            recent={recent}
            clear={() => updateRecent([])}
            repeat={(q) => {
              chooseMode('all');
              setQuery(q);
              requestAnimationFrame(() => {
                document.getElementById('hero-search-query')?.focus();
                searchForm.current?.requestSubmit();
              });
            }}
          />
        )}

        {catalogState === 'loading' && (
          <div
            role="status"
            aria-busy="true"
            className="mt-2 h-12 rounded-xl bg-white/80 animate-pulse"
          >
            <span className="sr-only">
              {t('Обновляем каталог…', 'Updating the catalogue…')}
            </span>
          </div>
        )}

        {catalogState === 'error' && (
          <p
            role="status"
            className="mt-2 flex items-center gap-2 px-3 sm:px-4 bg-white border border-line rounded-xl text-[13px] leading-snug sm:text-sm"
          >
            <span>
              {t(
                'Данные о ценах и наличии временно недоступны.',
                'Live prices and availability are temporarily unavailable.'
              )}
            </span>{' '}
            {retry && (
              <button
                type="button"
                className="min-h-11 shrink-0 px-1 text-brand font-semibold underline"
                onClick={retry}
              >
                {t('Повторить', 'Retry')}
              </button>
            )}
          </p>
        )}

        {catalogState === 'ready' &&
          (emptyAll ||
            (stat?.count === 0 && !(managed.length && marketMode === 'buy'))) &&
          query.trim().length < 2 && (
            <p
              role="status"
              className="mt-2 p-3 bg-white border border-line rounded-xl text-sm"
            >
              {emptyAll
                ? t(
                    'Здесь пока нет опубликованных предложений. Посмотрите разделы ниже или свяжитесь с нами.',
                    'No offers published here yet. Explore the categories below or contact us.'
                  )
                : t(
                    'В этом разделе пока нет предложений.',
                    'No offers in this category yet.'
                  )}{' '}
              {marketMode !== 'all' && (
                <button
                  type="button"
                  className="underline text-brand min-h-11"
                  onClick={() => chooseMode('all')}
                >
                  {t('Все разделы', 'All categories')}
                </button>
              )}
            </p>
          )}

        {catalogState === 'ready' &&
          marketMode !== 'all' &&
          query.trim().length < 2 &&
          stat &&
          stat.count > 0 && (
            <button
              type="button"
              onClick={openMarket}
              className="w-full flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white border border-line hover:border-brand/50 px-4 sm:px-5 py-3 text-left text-sm text-ink transition-colors cursor-pointer"
            >
              <span>
                {stat.priced !== undefined
                  ? t('Объекты и комплексы', 'Properties and complexes')
                  : t('В каталоге', 'Catalog entries')}{' '}
                <strong className="font-semibold tabular-nums">
                  {stat.count}
                </strong>
                {stat.priced !== undefined && (
                  <span className="block text-xs text-muted">
                    {stat.priced
                      ? t('С указанной ценой', 'With a price') +
                        ' · ' +
                        stat.priced
                      : t(
                          'Уточните условия у менеджера',
                          'Ask us for details'
                        )}
                  </span>
                )}
                {stat.unit !== 'item' && publishedPrice(stat.fromUsd) ? (
                  <span className="text-muted tabular-nums">
                    {' · '}
                    {t('от', 'from')}{' '}
                    {formatPrice(stat.fromUsd, undefined, { exact: true })}
                    {stat.unit === 'night' ? t(' / ночь', ' / night') : ''}
                  </span>
                ) : null}
              </span>
              <span className="inline-flex items-center gap-1 font-semibold text-brand whitespace-nowrap">
                {t('Смотреть все предложения раздела', 'Browse full section')}{' '}
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>
          )}

        {/* Live Search Results Stage */}
        <div
          id="all-results"
          onKeyDown={(e) => {
            if (!['Escape', 'ArrowDown', 'ArrowUp'].includes(e.key)) return;
            const options = Array.from(
              (e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>(
                'button:not([disabled]),a[href]'
              )
            ).filter((x) => x.offsetWidth);
            const index = options.indexOf(e.target as HTMLElement);
            e.preventDefault();
            if (e.key === 'Escape' || (e.key === 'ArrowUp' && index <= 0))
              document.getElementById('hero-search-query')?.focus();
            else options[index + (e.key === 'ArrowDown' ? 1 : -1)]?.focus();
          }}
          tabIndex={-1}
          className="scroll-mt-32"
        >
          {/* Priority SOS Interception Card when typing emergency keywords */}
          {matchedSosTopics.length > 0 && (
            <section
              data-sos-search-hit
              aria-label={t('Экстренная помощь SOS', 'Emergency SOS assistance')}
              className="mt-2 rounded-2xl bg-[#FDECEC]/80 border border-danger/35 p-4 space-y-3"
            >
              {matchedSosTopics.slice(0, 2).map((sosTopic) => {
                const topicWa = buildAdminWhatsAppUrl(
                  lang === 'ru' ? sosTopic.whatsappRu : sosTopic.whatsappEn
                );
                return (
                  <div
                    key={sosTopic.id}
                    className="space-y-2.5 pb-3 border-b border-danger/15 last:border-0 last:pb-0"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-sm font-bold text-danger">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span>{t(sosTopic.titleRu, sosTopic.titleEn)}</span>
                      </span>
                      <span className="text-xs font-semibold text-muted">
                        {t(
                          'Срочная помощь без ожидания входа',
                          'Immediate help without sign-in'
                        )}
                      </span>
                    </div>
                    <p className="text-sm text-ink">
                      {lang === 'ru'
                        ? sosTopic.stepsRu[0]
                        : sosTopic.stepsEn[0]}
                    </p>
                    {sosTopic.thaiPhrase && (
                      <p
                        lang="th"
                        className="rounded-xl bg-white px-3 py-2 text-base font-semibold text-ink border border-line"
                      >
                        {sosTopic.thaiPhrase.th}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={`tel:${sosTopic.hotline}`}
                        className="min-h-11 px-3.5 py-2 rounded-xl bg-danger text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2"
                      >
                        <PhoneCall className="w-4 h-4 shrink-0" />
                        <span>
                          {t(
                            sosTopic.hotlineLabelRu,
                            sosTopic.hotlineLabelEn
                          )}{' '}
                          ·{' '}
                          <strong className="font-mono tabular-nums">
                            {sosTopic.hotline}
                          </strong>
                        </span>
                      </a>
                      <a
                        href={topicWa}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-11 px-3.5 py-2 rounded-xl bg-confirmed text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2"
                      >
                        <MessageCircle className="w-4 h-4 shrink-0" />
                        <span>
                          {t(
                            'Экстренная связь · WhatsApp',
                            'Emergency team WhatsApp'
                          )}
                        </span>
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          if (onOpenSosRoute) onOpenSosRoute(sosTopic.id);
                          else onOpenSos();
                        }}
                        className="min-h-11 px-3.5 py-2 rounded-xl bg-white border border-danger/30 text-danger text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <span>
                          {t(
                            'Инструкция и заявка с GPS',
                            'Full guide & GPS dispatch'
                          )}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </section>
          )}

          {correction && (
            <button
              type="button"
              className="mt-2 min-h-12 bg-white border border-line rounded-xl p-3 font-semibold text-brand cursor-pointer"
              onClick={() => setQuery(correction)}
            >
              {t('Возможно, вы искали', 'Did you mean')} {correction}?
            </button>
          )}

          {!!categories.length && (
            <section className="mt-2 rounded-2xl bg-white p-3 border border-line">
              <h2 className="font-semibold">{t('Разделы', 'Categories')}</h2>
              <div className="flex flex-wrap gap-2 mt-1">
                {categories.map((n) => (
                  <a
                    key={n[1]}
                    className={quickChip + ' inline-flex items-center'}
                    href={heroDestinationUrl(n, destId, lang)}
                  >
                    {t(n[2], n[3])} ›
                  </a>
                ))}
              </div>
            </section>
          )}

          {districts.length > 0 && (
            <section className="mt-2 rounded-2xl bg-white p-3 border border-line">
              <h2 className="font-semibold">
                {t('Жильё по районам', 'Stays by district')}
              </h2>
              <div className="flex flex-wrap gap-2 mt-1">
                {districts.map((d) => (
                  <button
                    type="button"
                    key={d}
                    className={quickChip}
                    onClick={() =>
                      onHeroSearch?.({
                        ...criteria(),
                        marketMode: 'rent',
                        query: '',
                        checkInDate,
                        checkOutDate,
                        guests,
                        rental: { ...emptyRental, areas: [d] },
                      })
                    }
                  >
                    {d}
                  </button>
                ))}
              </div>
            </section>
          )}

          {!!resaleMatches.length && (
            <section className="mt-2 rounded-2xl bg-white border border-line p-3">
              <h2 className="font-semibold">
                {t('Вторичное жильё', 'Secondary market')}
              </h2>
              {resaleMatches.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => guide?.openBuyerProject?.(s.project)}
                  className="flex items-center gap-3 w-full min-h-12 text-left py-2 border-b border-line last:border-0 hover:bg-mist cursor-pointer"
                >
                  <span className="flex-1 text-sm font-semibold">
                    {[s.home.name, s.label].filter(Boolean).join(' · ')}
                    <span className="block text-brand tabular-nums">
                      {s.salePriceTHB.toLocaleString(lang)} THB · Leasehold
                    </span>
                  </span>
                  <ArrowRight
                    className="size-4 text-brand"
                    aria-hidden="true"
                  />
                </button>
              ))}
            </section>
          )}

          {profiles.length > 0 && (
            <section className="mt-2 rounded-2xl bg-white border border-line p-3">
              <h2 className="font-semibold">
                {t('Проекты Пхукета', 'Phuket projects')}
              </h2>
              <p className="text-sm text-muted">
                {t(
                  'Уточните цены и наличие по запросу.',
                  'Ask for current prices and availability.'
                )}
              </p>
              {profiles.map((row) => (
                <button
                  key={row.id}
                  type="button"
                  onClick={() => guide?.openProject?.(row.id)}
                  className="flex items-center gap-3 w-full min-h-12 text-left py-2 border-b border-line last:border-0 hover:bg-mist cursor-pointer"
                >
                  <span className="flex-1 text-sm font-semibold">
                    {row.title}
                    {row.area && (
                      <span className="block text-muted font-normal">
                        {row.area}
                      </span>
                    )}
                  </span>
                  <ArrowRight
                    className="size-4 text-brand"
                    aria-hidden="true"
                  />
                </button>
              ))}
            </section>
          )}

          {!filteredRent &&
            scoped &&
            ((!resaleMatches.length &&
              !profiles.length &&
              !districts.length &&
              !categories.length &&
              !correction &&
              !matchedSosTopics.length) ||
              Object.values(scoped.totals).some((n) => Number(n) > 0)) && (
              <FederatedResults
                query={query}
                groups={scoped.groups}
                totals={scoped.totals}
                onOpenHit={(hit) =>
                  validFor(hit.group) &&
                  onOpenSearchHit?.(hit, hitCriteria(criteria(), hit))
                }
                onSeeAll={(group) =>
                  validFor(group) && onSeeAllInGroup?.(group, criteria())
                }
              />
            )}

          {marketMode === 'all' &&
            query.trim().length >= 2 &&
            ['phuket', 'bali'].includes(destId) && (
              <LifestyleSuggestions
                href={magazine}
                query={query.trim().slice(0, 100)}
                dest={destId}
              />
            )}
        </div>
      </div>
    </section>
  );
}
