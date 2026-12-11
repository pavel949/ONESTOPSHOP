import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  MapPin,
  Calendar,
  Users,
  ShieldCheck,
  Clock,
  Headphones,
  Building2,
  ArrowRight,
  AlertTriangle,
  Compass,
} from 'lucide-react';
import { PlatformRole, DestinationConfig } from '../types';
import { useLanguage, localizeDestinationName, localizeDestinationCountry } from '../i18n';
import { track } from '../utils/analytics';
import { useCurrency } from '../currency';
import { SERVICE_GROUPS_META } from '../utils/platformRegistries';
import { EMPTY_BUY_CRITERIA, isForSale, PRICE_BANDS, type BuyCriteria, type BuyHomeType, type BuyKind } from '../domain/buySearch';
import { DESTINATION_HERO_MEDIA } from '../assets/media';
import GooglePlacesSearchInput from './GooglePlacesSearchInput';
import FederatedResults from './FederatedResults';
import { federatedSearch, type MarketGroup, type SearchHit, type SearchSources } from '../utils/federatedSearch';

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
  marketMode: 'all' | 'rent' | 'buy' | 'experiences' | 'services';
  timestamp: number;
  /** Purchase criteria from the Buy tab. */
  buy?: BuyCriteria;
  /** Quick-picked service group (see SERVICE_GROUPS_META). */
  serviceGroup?: string;
}

interface FirstScreenConciergeProps {
  activeRole: PlatformRole;
  activeDestination: DestinationConfig | undefined;
  destinations?: DestinationConfig[];
  onDestinationSelect?: (id: string) => void;
  staffCountLabel?: string;
  onSelectRole: (role: PlatformRole) => void;
  onNavigateAction: (target: QuickActionTarget) => void;
  onOpenQuiz: () => void;
  onOpenSos: () => void;
  onHeroSearch?: (payload: HeroSearchPayload) => void;
  /** Catalogue to search across all marketplaces as the user types. */
  searchSources?: SearchSources;
  onOpenSearchHit?: (hit: SearchHit, query: string) => void;
  onSeeAllInGroup?: (group: MarketGroup, query: string) => void;
  /** Live size of each marketplace, shown on the tabs and in the preview strip. */
  marketStats?: Partial<Record<'rent' | 'buy' | 'experiences' | 'services', { count: number; fromUsd?: number; unit?: 'night' | 'item' | 'total' }>>;
}

type MarketMode = HeroSearchPayload['marketMode'];

/** Which search fields each marketplace actually uses; the rest are hidden instead of ignored. */
const MODE_UI: Record<MarketMode, { dates: boolean; guests: boolean; date?: boolean; group?: MarketGroup }> = {
  all: { dates: true, guests: true },
  rent: { dates: true, guests: true, group: 'rentals' },
  buy: { dates: false, guests: false, group: 'buy' },
  experiences: { dates: false, guests: false, date: true, group: 'experiences' },
  services: { dates: false, guests: false, group: 'services' },
};

const QUERY_SPAN: Record<number, string> = {
  5: 'xl:col-span-5',
  7: 'xl:col-span-7',
  10: 'xl:col-span-10',
};

function getDefaultIsoOffset(daysAhead: number): string {
  return new Date(Date.now() + daysAhead * 86400000).toISOString().split('T')[0];
}

export default function FirstScreenConcierge({
  activeDestination,
  destinations = [],
  onDestinationSelect,
  staffCountLabel,
  onNavigateAction,
  onOpenQuiz,
  onOpenSos,
  onHeroSearch,
  searchSources,
  onOpenSearchHit,
  onSeeAllInGroup,
  marketStats,
}: FirstScreenConciergeProps) {
  const { lang, t } = useLanguage();
  const destId = activeDestination?.id || 'phuket';
  const destName = localizeDestinationName(destId, activeDestination?.name || 'Phuket', lang);
  const destCountry = localizeDestinationCountry(
    destId,
    activeDestination?.country || 'Thailand',
    lang
  );
  const heroPhoto = DESTINATION_HERO_MEDIA[destId] || DESTINATION_HERO_MEDIA.phuket;

  const [query, setQuery] = useState('');
  const [checkInDate, setCheckInDate] = useState(() => getDefaultIsoOffset(14));
  const [checkOutDate, setCheckOutDate] = useState(() => getDefaultIsoOffset(21));
  const [guests, setGuests] = useState(2);
  const [marketMode, setMarketMode] = useState<MarketMode>('all');
  const ui = MODE_UI[marketMode];
  const { formatPrice } = useCurrency();
  const [buy, setBuy] = useState<BuyCriteria>(EMPTY_BUY_CRITERIA);
  const digestRef = useRef<HTMLDivElement>(null);
  const toggle = <T,>(list: T[], v: T): T[] => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  // Choosing any concrete filter cancels "recommend something", and vice versa.
  const setBuyField = (patch: Partial<BuyCriteria>) => setBuy((b) => ({ ...b, ...patch, advise: false }));
  // Areas that actually have homes for sale here, so a chosen area can never match nothing by spelling.
  const buyAreas = useMemo(
    () =>
      Array.from(
        new Set(
          (searchSources?.complexes || [])
            .filter((c) => (!c.destinationId || c.destinationId === destId) && isForSale(c.dealModes))
            .map((c) => String(c.area))
        )
      ).sort(),
    [searchSources, destId]
  );
  const buyCount = buy.areas.length + buy.kinds.length + buy.homeTypes.length + buy.priceBands.length + (buy.installment ? 1 : 0);
  const federated = useMemo(
    () =>
      searchSources
        ? federatedSearch(query, searchSources, { destinationId: destId, isRu: lang === 'ru' })
        : null,
    [query, searchSources, destId, lang]
  );

  // One event per finished search: fired after the visitor stops typing, with the number of hits.
  useEffect(() => {
    const text = query.trim();
    if (text.length < 2 || !federated) return undefined;
    const total = (Object.values(federated.totals) as number[]).reduce((sum, n) => sum + n, 0);
    const timer = window.setTimeout(() => track('search_submit', { query: text.toLowerCase(), results: total }), 1200);
    return () => window.clearTimeout(timer);
  }, [query, federated]);

  // A tab narrows the instant results to its own marketplace.
  const scoped = useMemo(() => {
    if (!federated || !ui.group) return federated;
    const g = ui.group;
    const zero = { rentals: 0, experiences: 0, services: 0, situations: 0, buy: 0 };
    return {
      groups: { rentals: [], experiences: [], services: [], situations: [], buy: [], [g]: federated.groups[g] } as typeof federated.groups,
      totals: { ...zero, [g]: federated.totals[g] },
    };
  }, [federated, ui.group]);

  const resolvedStaffLabel =
    staffCountLabel || t('Команда на месте', 'On-island team');

  const curatedDistricts = (activeDestination?.neighborhoods || []).map((n) => n.name);

  const handleSubmitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (marketMode === 'all' && query.trim().length < 2) {
      // Nothing typed: the overview of every marketplace is already on screen, bring it into view.
      digestRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (marketMode === 'all' && federated && onSeeAllInGroup) {
      // Enter in "Everything" opens the marketplace with the most matches.
      const best = (Object.keys(federated.totals) as MarketGroup[]).reduce((a, b) =>
        federated.totals[b] > federated.totals[a] ? b : a
      );
      if (federated.totals[best] > 0) {
        onSeeAllInGroup(best, query.trim());
        return;
      }
    }
    onHeroSearch?.({
      query: query.trim(),
      checkInDate,
      checkOutDate,
      guests,
      marketMode,
      timestamp: Date.now(),
      ...(marketMode === 'buy' ? { buy } : {}),
    });
    if (marketMode === 'rent') {
      const catalogEl = document.getElementById('marketplace-catalog');
      if (catalogEl) {
        catalogEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  };

  const districtPlaceholders =
    curatedDistricts.slice(0, 3).join(', ') || 'Bangtao, Layan, Laguna';
  const MODE_COPY: Record<MarketMode, { label: string; placeholder: string; cta: string }> = {
    all: {
      label: t('Район, адрес или место', 'District, hotel, or address (Google Maps)'),
      placeholder: `${districtPlaceholders}...`,
      cta: t('Найти', 'Search'),
    },
    rent: {
      label: t('Район, адрес или место', 'District, hotel, or address (Google Maps)'),
      placeholder: `${districtPlaceholders}...`,
      cta: t('Найти жильё', 'Find a home'),
    },
    buy: {
      label: t('Район или проект', 'District or project'),
      placeholder: t('Лагуна, Layan, новостройки…', 'Laguna, Layan, new builds…'),
      cta: t('Найти объекты', 'Find properties'),
    },
    experiences: {
      label: t('Яхта, остров или программа', 'Yacht, island or programme'),
      placeholder: t('Яхта на закате, Пхи-Пхи…', 'Sunset yacht, Phi Phi…'),
      cta: t('Найти программы', 'Find experiences'),
    },
    services: {
      label: t('Какая услуга нужна', 'What do you need'),
      placeholder: t('Аренда авто, юрист, виза…', 'Car rental, lawyer, visa…'),
      cta: t('Найти услуги', 'Find services'),
    },
  };
  const copy = MODE_COPY[marketMode];
  const stat = marketMode === 'all' ? undefined : marketStats?.[marketMode];
  const openMarket = () =>
    onHeroSearch?.({ query: query.trim(), checkInDate, checkOutDate, guests, marketMode, timestamp: Date.now(), ...(marketMode === 'buy' ? { buy } : {}) });
  const querySpan = QUERY_SPAN[10 - (ui.dates ? 3 : 0) - (ui.guests ? 2 : 0) - (ui.date ? 3 : 0)] || 'xl:col-span-5';


  return (
    <section aria-label={t('Главный экран и поиск', 'Hero & Search')} className="space-y-4">
      {/* CINEMATIC EDITORIAL HERO */}
      <div className="relative rounded-3xl overflow-visible bg-[#14171A] min-h-[450px] md:min-h-[490px] flex flex-col justify-end shadow-[0_20px_50px_rgba(20,23,26,0.12)]">
        {/* Sunlit Architectural Backdrop inside clipped container */}
        <div className="absolute inset-0 rounded-3xl overflow-hidden">
          <img
            src={heroPhoto}
            alt={`${destName}, ${destCountry}`}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-center scale-[1.01]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#0E1315]/92 via-[#0E1315]/48 to-[#0E1315]/25" />
        </div>

        {/* Content Overlay */}
        <div className="relative z-20 p-6 sm:p-8 md:p-11 lg:p-12 space-y-6">
          <div className="max-w-3xl space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm font-medium text-white/90">
              <span>
                {destName}, {destCountry}
              </span>
              <span className="text-white/40" aria-hidden="true">
                ·
              </span>
              <span className="text-[#E9C978]">{resolvedStaffLabel}</span>
              <span className="text-white/40 hidden sm:inline" aria-hidden="true">
                ·
              </span>
              <span className="text-white/75 hidden sm:inline">
                {t('Оплата картой и помощь на связи', 'Card payment & concierge on call')}
              </span>
            </div>

            <h1 className="text-display text-white">
              {lang === 'ru' ? (
                <>
                  Жильё, сервис и{' '}
                  <em className="font-editorial italic font-semibold text-[#E9C978]">
                    спокойствие
                  </em>{' '}
                  за рубежом — с нашей командой на месте
                </>
              ) : (
                <>
                  Your home, local care, and{' '}
                  <em className="font-editorial italic font-semibold text-[#E9C978]">
                    peace of mind
                  </em>{' '}
                  abroad — backed by our on-island team
                </>
              )}
            </h1>

            <p className="text-sm sm:text-base text-white/85 max-w-2xl leading-relaxed">
              {t(
                'Проверенные виллы, аренда авто, яхты, юристы и поддержка 24/7. Всё в одном месте, с одной командой.',
                'Verified villas, residential complexes, chauffeur & car rentals, private yachts, and 24/7 local assistance in one unified ecosystem.'
              )}
            </p>
          </div>

          {/* UNIFIED FLOATING SEARCH CAPSULE WITH INLINE GOOGLE PLACES */}
          <form
            onSubmit={handleSubmitSearch}
            className="bg-white rounded-2xl xl:rounded-3xl p-2.5 shadow-[0_18px_48px_rgba(14,19,21,0.28)] border border-[#14171A]/70 space-y-2"
          >
            {/* Top Mini Intent Switcher inside Capsule */}
            <div className="flex flex-wrap items-center justify-between gap-2 px-2 pt-0.5">
              <div className="inline-flex flex-wrap items-center gap-1">
                {[
                  { id: 'all' as const, label: t('Везде', 'Everything') },
                  { id: 'rent' as const, label: t('Аренда жилья', 'Rent Homes') },
                  { id: 'buy' as const, label: t('Покупка и ROI', 'Buy & ROI') },
                  { id: 'experiences' as const, label: t('Яхты и туры', 'Experiences') },
                  { id: 'services' as const, label: t('Сервисы и авто', 'Services & Cars') },
                ].map((tab) => {
                  const n = tab.id === 'all' ? undefined : marketStats?.[tab.id]?.count;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      aria-pressed={marketMode === tab.id}
                      onClick={() => setMarketMode(tab.id)}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        marketMode === tab.id
                          ? 'bg-[#0F4C4C] text-white'
                          : 'text-[#5E666E] hover:text-[#14171A] hover:bg-[#FAF8F4]'
                      }`}
                    >
                      {tab.label}
                      {typeof n === 'number' && n > 0 && (
                        <span className={`ml-1.5 font-mono text-[10px] ${marketMode === tab.id ? 'text-white/70' : 'text-[#8A929A]'}`}>{n}</span>
                      )}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={onOpenQuiz}
                className="hidden sm:inline-flex items-center gap-1 text-xs font-semibold text-[#A57A22] hover:text-[#0F4C4C] transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>{t('Подобрать за минуту', '1-Min Relocation Match')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-2 items-center pt-1 border-t border-[#14171A]/[0.06]">
              {/* 1. Destination + Google Places Autocomplete */}
              <div className={`${querySpan} flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-[#FAF8F4] transition-colors`}>
                <MapPin className="w-4 h-4 text-[#0F4C4C] shrink-0" strokeWidth={1.75} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 mb-0.5">
                    <label
                      htmlFor="hero-search-query"
                      className="text-[11px] font-semibold text-[#5E666E] block"
                    >
                      {copy.label}
                    </label>
                    {destinations.length > 1 && onDestinationSelect && (
                      <select
                        aria-label={t('Выбрать направление', 'Choose destination')}
                        value={destId}
                        onChange={(e) => onDestinationSelect(e.target.value)}
                        className="text-[11px] font-semibold text-[#0F4C4C] bg-[#F2EFE9] rounded px-1.5 py-0.5 cursor-pointer outline-none"
                      >
                        {destinations.map((d) => (
                          <option key={d.id} value={d.id}>
                            {localizeDestinationName(d.id, d.name, lang)}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                  <GooglePlacesSearchInput
                    id="hero-search-query"
                    destinationId={destId}
                    value={query}
                    onChange={setQuery}
                    onSelectPlace={(place) => setQuery(place.area || place.name)}
                    curatedAreas={curatedDistricts}
                    leadingIcon="none"
                    tone="light"
                    placeholder={copy.placeholder}
                    inputClassName="w-full bg-transparent text-sm font-medium text-[#14171A] placeholder:text-[#8A929A] outline-none pr-7"
                  />
                </div>
              </div>

              {ui.dates && (
              <div className="xl:col-span-3 flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-[#FAF8F4] transition-colors xl:border-l xl:border-[#14171A]/[0.08]">
                <Calendar className="w-4 h-4 text-[#0F4C4C] shrink-0" strokeWidth={1.75} />
                <div className="min-w-0 flex-1">
                  <span className="text-[11px] font-semibold text-[#5E666E] block">
                    {t('Заезд — Выезд', 'Dates')}
                  </span>
                  <div className="flex items-center gap-1 mt-0.5">
                    <input
                      type="date"
                      aria-label={t('Дата заезда', 'Check-in date')}
                      value={checkInDate}
                      onChange={(e) => {
                        const next = e.target.value;
                        setCheckInDate(next);
                        if (checkOutDate <= next) {
                          const d = new Date(next);
                          if (!Number.isNaN(d.getTime())) {
                            d.setDate(d.getDate() + 5);
                            setCheckOutDate(d.toISOString().split('T')[0]);
                          }
                        }
                      }}
                      className="w-full min-w-0 bg-transparent text-xs font-mono font-medium text-[#14171A] outline-none"
                    />
                    <span className="text-[#8A929A] text-xs">–</span>
                    <input
                      type="date"
                      aria-label={t('Дата выезда', 'Check-out date')}
                      value={checkOutDate}
                      min={checkInDate}
                      onChange={(e) => setCheckOutDate(e.target.value)}
                      className="w-full min-w-0 bg-transparent text-xs font-mono font-medium text-[#14171A] outline-none"
                    />
                  </div>
                </div>
              </div>
              )}

              {ui.date && (
                <div className="xl:col-span-3 flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-[#FAF8F4] transition-colors xl:border-l xl:border-[#14171A]/[0.08]">
                  <Calendar className="w-4 h-4 text-[#0F4C4C] shrink-0" strokeWidth={1.75} />
                  <div className="min-w-0 flex-1">
                    <label htmlFor="hero-exp-date" className="text-[11px] font-semibold text-[#5E666E] block">
                      {t('Дата (свободно)', 'Date (available)')}
                    </label>
                    <input
                      id="hero-exp-date"
                      type="date"
                      value={checkInDate}
                      min={getDefaultIsoOffset(0)}
                      onChange={(e) => setCheckInDate(e.target.value)}
                      className="w-full min-w-0 bg-transparent text-xs font-mono font-medium text-[#14171A] outline-none mt-0.5"
                    />
                  </div>
                </div>
              )}

              {ui.guests && (
              <div className="xl:col-span-2 flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-[#FAF8F4] transition-colors xl:border-l xl:border-[#14171A]/[0.08]">
                <Users className="w-4 h-4 text-[#0F4C4C] shrink-0" strokeWidth={1.75} />
                <div className="min-w-0 flex-1">
                  <label
                    htmlFor="hero-guests"
                    className="text-[11px] font-semibold text-[#5E666E] block"
                  >
                    {t('Гости', 'Guests')}
                  </label>
                  <select
                    id="hero-guests"
                    value={guests}
                    onChange={(e) => setGuests(Number(e.target.value))}
                    className="w-full bg-transparent text-sm font-medium text-[#14171A] outline-none mt-0.5 cursor-pointer"
                  >
                    {[1, 2, 3, 4, 6, 8, 10].map((num) => (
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
              <div className="xl:col-span-2 flex items-center justify-end pl-1">
                <button
                  type="submit"
                  className="w-full px-5 py-3.5 bg-[#0F4C4C] hover:bg-[#0B3A3A] active:translate-y-px text-white text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap shadow-sm"
                >
                  <Search className="w-4 h-4" strokeWidth={2} />
                  <span>{copy.cta}</span>
                </button>
              </div>
            </div>
            {marketMode === 'buy' && (
              <div className="border-t border-[#14171A]/[0.06] px-2 pt-3 pb-2 space-y-3">
                {([
                  {
                    label: t('Район', 'Area'),
                    items: buyAreas.map((d) => ({ id: d, label: d, on: buy.areas.includes(d), flip: () => setBuyField({ areas: toggle(buy.areas, d) }) })),
                  },
                  {
                    label: t('Что покупаем', 'Type of deal'),
                    items: ([
                      ['new_build', t('Новостройка', 'New build')],
                      ['assignment', t('Переуступка прав', 'Assignment')],
                      ['resale', t('Вторичное жильё', 'Resale')],
                    ] as Array<[BuyKind, string]>).map(([id, label]) => ({ id, label, on: buy.kinds.includes(id), flip: () => setBuyField({ kinds: toggle(buy.kinds, id) }) })),
                  },
                  {
                    label: t('Объект', 'Property'),
                    items: ([
                      ['villa', t('Вилла', 'Villa')],
                      ['condo', t('Кондо', 'Condo')],
                    ] as Array<[BuyHomeType, string]>).map(([id, label]) => ({ id, label, on: buy.homeTypes.includes(id), flip: () => setBuyField({ homeTypes: toggle(buy.homeTypes, id) }) })),
                  },
                  {
                    label: t('Бюджет', 'Budget'),
                    items: PRICE_BANDS.map((b) => ({
                      id: b.id,
                      label: Number.isFinite(b.maxUsd) ? `${formatPrice(b.minUsd)} – ${formatPrice(b.maxUsd)}` : `${formatPrice(b.minUsd)}+`,
                      on: buy.priceBands.includes(b.id),
                      flip: () => setBuyField({ priceBands: toggle(buy.priceBands, b.id) }),
                    })),
                  },
                ]).filter((row) => row.items.length > 0).map((row) => (
                  <div key={row.label} className="flex flex-wrap items-center gap-1.5">
                    <span className="w-24 shrink-0 text-[11px] font-semibold text-[#5E666E]">{row.label}</span>
                    {row.items.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={item.on}
                        onClick={item.flip}
                        className={`px-3 py-1 rounded-full border text-xs font-medium cursor-pointer transition-colors ${
                          item.on ? 'bg-[#0F4C4C] border-[#0F4C4C] text-white' : 'bg-white border-[#14171A]/[0.14] text-[#14171A] hover:border-[#0F4C4C]'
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
                    onClick={() => setBuyField({ installment: !buy.installment })}
                    className={`px-3 py-1 rounded-full border text-xs font-semibold cursor-pointer ${
                      buy.installment ? 'bg-[#0F4C4C] border-[#0F4C4C] text-white' : 'bg-white border-[#14171A]/[0.14] text-[#14171A] hover:border-[#0F4C4C]'
                    }`}
                  >
                    {t('Рассрочка от застройщика', 'Developer payment plan')}
                  </button>
                  <button
                    type="button"
                    aria-pressed={buy.advise}
                    onClick={() => setBuy(buy.advise ? EMPTY_BUY_CRITERIA : { ...EMPTY_BUY_CRITERIA, advise: true })}
                    className={`px-3 py-1 rounded-full border text-xs font-semibold cursor-pointer ${
                      buy.advise ? 'bg-[#A57A22] border-[#A57A22] text-white' : 'bg-[#E9C978]/25 border-[#E9C978] text-[#7A5A12] hover:bg-[#E9C978]/45'
                    }`}
                  >
                    {t('Не знаю — посоветуйте', 'Not sure — recommend for me')}
                  </button>
                  {(buyCount > 0 || buy.advise) && (
                    <button type="button" onClick={() => setBuy(EMPTY_BUY_CRITERIA)} className="text-xs font-semibold text-[#5E666E] hover:text-[#14171A] cursor-pointer ml-auto">
                      {t('Сбросить', 'Clear')}
                    </button>
                  )}
                </div>
              </div>
            )}

            {marketMode === 'services' && (
              <div className="border-t border-[#14171A]/[0.06] px-2 pt-3 pb-2 flex flex-wrap items-center gap-1.5">
                <span className="w-24 shrink-0 text-[11px] font-semibold text-[#5E666E]">{t('Быстрый выбор', 'Quick pick')}</span>
                {SERVICE_GROUPS_META.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() =>
                      onHeroSearch?.({ query: query.trim(), checkInDate, checkOutDate, guests, marketMode: 'services', timestamp: Date.now(), serviceGroup: g.id })
                    }
                    className="px-3 py-1 rounded-full border border-[#14171A]/[0.14] bg-white text-xs font-medium text-[#14171A] hover:border-[#0F4C4C] hover:text-[#0F4C4C] cursor-pointer"
                  >
                    {t(g.labelRu, g.labelEn)}
                  </button>
                ))}
              </div>
            )}
          </form>
          {marketMode === 'all' && query.trim().length < 2 && marketStats && (
            <div ref={digestRef} className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
              {([
                ['rent', t('Аренда жилья', 'Rent homes')],
                ['buy', t('Покупка и ROI', 'Buy & ROI')],
                ['experiences', t('Яхты и туры', 'Yachts & tours')],
                ['services', t('Сервисы и авто', 'Services & cars')],
              ] as Array<['rent' | 'buy' | 'experiences' | 'services', string]>).map(([id, label]) => {
                const st = marketStats[id];
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onHeroSearch?.({ query: '', checkInDate, checkOutDate, guests, marketMode: id, timestamp: Date.now(), ...(id === 'buy' ? { buy: EMPTY_BUY_CRITERIA } : {}) })}
                    className="text-left rounded-2xl bg-white/95 hover:bg-white border border-[#14171A]/[0.08] px-4 py-3 cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-[#5E666E]">{label}</div>
                    <div className="mt-0.5 text-sm text-[#14171A]">
                      {t('Вариантов:', 'Options:')} <strong className="font-semibold">{st?.count ?? 0}</strong>
                      {st?.fromUsd ? <span className="text-[#5E666E]"> · {t('от', 'from')} {formatPrice(st.fromUsd)}</span> : null}
                    </div>
                    <div className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-[#0F4C4C]">
                      {t('Открыть', 'Open')} <ArrowRight className="w-3 h-3" />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
          {marketMode !== 'all' && query.trim().length < 2 && stat && stat.count > 0 && (
            <button
              type="button"
              onClick={openMarket}
              className="mt-2 w-full flex items-center justify-between gap-3 rounded-2xl bg-white/95 border border-[#14171A]/[0.08] px-5 py-3 text-left text-sm text-[#14171A] hover:bg-white cursor-pointer"
            >
              <span>
                {t('Вариантов в разделе:', 'Options in this section:')}{' '}
                <strong className="font-semibold">{stat.count}</strong>
                {stat.fromUsd ? (
                  <span className="text-[#5E666E]">
                    {' · '}
                    {t('от', 'from')} ${Math.round(stat.fromUsd).toLocaleString('en-US')}
                    {stat.unit === 'night' ? t(' / ночь', ' / night') : ''}
                  </span>
                ) : null}
              </span>
              <span className="inline-flex items-center gap-1 font-semibold text-[#0F4C4C] whitespace-nowrap">
                {t('Открыть раздел', 'Open section')} <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>
          )}
          {scoped && (
            <FederatedResults
              query={query}
              groups={scoped.groups}
              totals={scoped.totals}
              onOpenHit={(hit) => onOpenSearchHit?.(hit, query)}
              onSeeAll={(group) => onSeeAllInGroup?.(group, query)}
            />
          )}
        </div>
      </div>

    </section>
  );
}
