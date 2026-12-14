import {Facet} from './Facet';
import {CatalogState} from '../domain/catalogState';
import {publishedPrice} from '../domain/catalogPresentation';
import {useShelf} from './Shelf';
import { hitCriteria, nextDay } from '../domain/heroNavigation';
import React, { useEffect, useMemo, useState } from 'react';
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
import { useLanguage, localizeDestinationName } from '../i18n';
import { track } from '../utils/analytics';
import { useCurrency } from '../currency';
import { SERVICE_GROUPS_META } from '../utils/platformRegistries';
import { EMPTY_BUY_CRITERIA, isForSale, PRICE_BANDS, type BuyCriteria, type BuyHomeType, type BuyKind } from '../domain/buySearch';
import { DESTINATION_HERO_MEDIA } from '../assets/media';
import GooglePlacesSearchInput from './GooglePlacesSearchInput';
import FederatedResults from './FederatedResults';
import { rentalIntent, federatedSearch, type MarketGroup, type SearchHit, type SearchSources } from '../utils/federatedSearch';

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
  rentalMode?: 'rent_long' | 'rent_short';
  /** Quick-picked service group (see SERVICE_GROUPS_META). */
  serviceGroup?: string;
}

interface FirstScreenConciergeProps {
  initialSearch?: HeroSearchPayload;
  activeRole: PlatformRole;
  activeDestination: DestinationConfig | undefined;
  destinations?: DestinationConfig[];
  onDestinationSelect?: (id: string) => void;
  onSelectRole: (role: PlatformRole) => void;
  onNavigateAction: (target: QuickActionTarget) => void;
  onOpenQuiz: () => void;
  onOpenSos: () => void;
  onHeroSearch?: (payload: HeroSearchPayload) => void;
  /** Catalogue to search across all marketplaces as the user types. */
  regionalSources?: Map<string,SearchSources>;
  searchSources?: SearchSources;
  onOpenSearchHit?: (hit: SearchHit, criteria: HeroSearchPayload) => void;
  onSeeAllInGroup?: (group: MarketGroup, criteria: HeroSearchPayload) => void;
  /** Live size of each marketplace, shown on the tabs and in the preview strip. */
  marketStats?: Partial<Record<'rent' | 'buy' | 'experiences' | 'services', { count: number; priced?: number; fromUsd?: number; unit?: 'night' | 'item' | 'total' }>>;
}

type MarketMode = HeroSearchPayload['marketMode'];

/** Which search fields each marketplace actually uses; the rest are hidden instead of ignored. */
const MODE_UI: Record<MarketMode, { dates: boolean; guests: boolean; date?: boolean; group?: MarketGroup }> = {
  all: { dates: true, guests: true },
  rent: { dates: true, guests: true, group: 'rentals' },
  buy: { dates: false, guests: false, group: 'buy' },
  experiences: { dates: false, guests: true, date: true, group: 'experiences' },
  situations: { dates:false, guests:false, group:'situations' },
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
  onNavigateAction,
  onOpenQuiz,
  onOpenSos,
  initialSearch,
  onHeroSearch,
  regionalSources,searchSources,
  onOpenSearchHit,
  onSeeAllInGroup,
  marketStats,
}: FirstScreenConciergeProps) {
  const { lang, t } = useLanguage();
  const destId = activeDestination?.id || 'phuket';
  const destName = localizeDestinationName(destId, activeDestination?.name || 'Phuket', lang);
  const [regions,setRegions]=useState<string[]>([destId]);
  useEffect(()=>setRegions([destId]),[destId]);
  const multi=regions.length>1;
  const regionNames=destinations.map(d=>[d.id,localizeDestinationName(d.id,d.name,lang)] as [string,string]);
  const heroPhoto = DESTINATION_HERO_MEDIA[destId] || DESTINATION_HERO_MEDIA.phuket;

  const [query, setQuery] = useState(initialSearch?.query ?? '');
  const [checkInDate, setCheckInDate] = useState(() => initialSearch?.checkInDate || getDefaultIsoOffset(14));
  const [checkOutDate, setCheckOutDate] = useState(() => initialSearch?.checkOutDate || getDefaultIsoOffset(21));
  const [guests, setGuests] = useState(initialSearch?.guests ?? 2);
  const [marketMode, setMarketMode] = useState<MarketMode>(initialSearch?.marketMode ?? 'all');
  const ui = MODE_UI[marketMode];
  const { formatPrice } = useCurrency();
  const catalogState=React.useContext(CatalogState);
  const [buy, setBuy] = useState<BuyCriteria>(initialSearch?.buy ?? EMPTY_BUY_CRITERIA);
  const [hint, setHint] = useState(false);
  const toggle = <T,>(list: T[], v: T): T[] => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  // Choosing any concrete filter cancels "recommend something", and vice versa.
  const setBuyField = (patch: Partial<BuyCriteria>) => setBuy((b) => ({ ...b, ...patch, advise: false }));
  // Areas that actually have homes for sale here, so a chosen area can never match nothing by spelling.
  const buyAreas = useMemo(
    () =>
      Array.from(
        new Set(
          (multi?regions.flatMap(id=>regionalSources?.get(id)?.complexes||[]):searchSources?.complexes || [])
            .filter((c) => (multi || !c.destinationId || c.destinationId === destId) && isForSale(c.dealModes))
            .map((c) => String(c.area))
        )
      ).sort(),
    [searchSources, destId, multi, regions, regionalSources]
  );
  const buyCount = buy.areas.length + buy.kinds.length + buy.homeTypes.length + buy.priceBands.length + (buy.installment ? 1 : 0);
  const shelf=useShelf();
  const federated = useMemo(
    () =>
      catalogState==='ready'&&searchSources
        ? federatedSearch(query, {...searchSources,shelfText:shelf.text}, { destinationId: destId, isRu: lang === 'ru', guests, buy: marketMode === 'buy' ? buy : undefined })
        : null,
    [catalogState,query, searchSources, destId, lang, guests, marketMode, buy,shelf.text]
  );

  const comparisons=useMemo(()=>!multi||catalogState!=='ready'?[]:regions.flatMap(id=>{
    const source=regionalSources?.get(id);
    if(!source)return [];
    const {groups,totals}=federatedSearch(query,{...source,shelfText:shelf.text},{destinationId:id,isRu:lang==='ru',guests,
      buy:marketMode==='buy'?buy:undefined,browse:true});
    for(const key of Object.keys(totals) as MarketGroup[]){
      if(ui.group&&key!==ui.group){groups[key]=[];totals[key]=0}
    }
    return [{id,groups,totals}];
  }),[multi,catalogState,regions,regionalSources,shelf.text,query,lang,guests,buy,marketMode,ui.group]);
  const switching=React.useRef(false);
  async function inRegion(id:string,open:()=>void){
    if(switching.current)return;
    switching.current=true;
    try{
      if(id!==destId)await onDestinationSelect?.(id);
      open();
    }finally{switching.current=false}
  }
  const mode = rentalIntent(checkInDate, checkOutDate, federated?.groups.rentals || []);
  const criteria = (): HeroSearchPayload => ({
    query: query.trim(), checkInDate, checkOutDate, guests, marketMode, rentalMode: mode,
    ...(marketMode === 'buy' ? { buy } : {}), timestamp: Date.now(),
  });

  // Store search text only in this tab's history, never in a shareable URL.
  useEffect(() => {
    window.history.replaceState({ ...window.history.state, draft: criteria() }, '');
  }, [query, checkInDate, checkOutDate, guests, marketMode, buy, mode]);
  useEffect(() => { setHint(false); }, [query, marketMode]);
  // One event per finished search: fired after the visitor stops typing, with the number of hits.
  useEffect(() => {
    const text = query.trim();
    if (multi || text.length < 2 || !federated) return undefined;
    const total = ui.group ? federated.totals[ui.group] : (Object.values(federated.totals) as number[]).reduce((sum, n) => sum + n, 0);
    const timer = window.setTimeout(() => track('search_submit', { results: total }), 1200);
    return () => window.clearTimeout(timer);
  }, [query, federated, ui.group,multi]);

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

  const curatedDistricts = (activeDestination?.neighborhoods || []).map((n) => n.name);

  const handleSubmitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if(multi&&query.trim().length!==1){
      document.getElementById('regional-matches')?.scrollIntoView({block:'start',behavior:'smooth'});
      return;
    }
    if ((multi||marketMode === 'all') && query.trim().length < 2) {
      setHint(true);
      document.getElementById('hero-search-query')?.focus();
      return;
    }
    if (marketMode === 'all' && federated && onSeeAllInGroup) {
      // Enter in "Everything" opens the marketplace with the most matches.
      const best = (Object.keys(federated.totals) as MarketGroup[]).reduce((a, b) =>
        federated.totals[b] > federated.totals[a] ? b : a
      );
      if (federated.totals[best] > 0) {
        onSeeAllInGroup(best, criteria());
        return;
      }
    }
    if (marketMode === 'all') return; // FederatedResults already explains an empty result.
    onHeroSearch?.(criteria());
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
      placeholder: t('Лагуна, Лаян, новостройки…', 'Laguna, Layan, new builds…'),
      cta: t('Найти объекты', 'Find properties'),
    },
    experiences: {
      label: t('Экскурсия, остров или яхта', 'Yacht, island or programme'),
      placeholder: t('Прогулка на яхте, Пхи-Пхи…', 'Sunset yacht, Phi Phi…'),
      cta: t('Найти впечатления', 'Find experiences'),
    },
    situations: {label:t('Особенные ситуации','Special situations'),placeholder:t('Что произошло?','What happened?'),cta:t('Найти','Search')},
    services: {
      label: t('Какая услуга вам нужна?', 'What do you need'),
      placeholder: t('Аренда авто, уборка, помощь с визой…', 'Cars, scooters, legal help…'),
      cta: t('Найти услуги', 'Find services'),
    },
  };
  const copy = MODE_COPY[marketMode];
  const emptyAll = !multi && marketMode === 'all' && marketStats?.rent?.count === 0 && marketStats.buy?.count === 0 && marketStats.services?.count === 0 && marketStats.experiences?.count === 0;
  const stat = multi||marketMode === 'all'||marketMode==='situations' ? undefined : marketStats?.[marketMode];
  const searchForm = React.useRef<HTMLFormElement>(null);
  const validFor = (group: MarketGroup) =>
    (group !== 'rentals' && group !== 'experiences') || searchForm.current?.reportValidity();
  const openMarket = () => searchForm.current?.requestSubmit();
  const querySpan = QUERY_SPAN[10 - (ui.dates ? 3 : 0) - (ui.guests ? 2 : 0) - (ui.date ? 3 : 0)] || 'xl:col-span-5';


  const [expanded, setExpanded] = useState(false);
  const searchModes = [
                  { id: 'all' as const, label: t('Все разделы', 'All categories') },
                  { id: 'rent' as const, label: t('Аренда жилья', 'Stays') },

                  { id: 'experiences' as const, label: t('Впечатления', 'Experiences') },
                  { id: 'services' as const, label: t('Услуги', 'Services') },
                  { id: 'situations' as const, label:t('Особенные ситуации','Special situations') },
                ];
  const compact = marketMode === 'all' && !expanded && checkInDate >= getDefaultIsoOffset(0) && checkOutDate > checkInDate;
  return (
    <section aria-label={t('Главный экран и поиск', 'Hero & Search')} className="destination-intro">
      <div className="relative sm:bg-[#172321] sm:rounded-[20px]">
        <div className="absolute inset-x-0 top-0 h-44 sm:h-full rounded-[20px] overflow-hidden">
          <img src={heroPhoto} fetchPriority="high" alt="" referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-center" />
          <div className="absolute inset-0 bg-linear-to-r from-[#081e1c]/85 via-[#081e1c]/55 to-transparent" />
        </div>
        <div className="relative z-20 sm:p-7 lg:p-9 space-y-0 sm:space-y-6">
          <div className="text-white px-5 sm:px-0 min-h-36 sm:min-h-0 flex flex-col justify-center pb-2 sm:pb-0">
            <h1 className="text-[28px] leading-[1.2] font-bold tracking-tight text-balance sm:text-4xl lg:text-[44px] max-w-[620px]">
              {multi?regionNames.filter(([id])=>regions.includes(id)).map(([,name])=>name).join(' · '):destId==='phuket'
                ? t('Всё для отдыха и жизни на Пхукете','Everything for your stay in Phuket')
                : t('Отдых и жизнь · ','Explore ')+destName}
            </h1>
            <p className="hidden sm:block mt-2 text-white sm:text-base">
              {t('Жильё, услуги и впечатления в одном месте','Homes, local services and experiences in one place')}
            </p>
          </div>
          <form
            ref={searchForm}
            onSubmit={handleSubmitSearch}
            className="intro-search relative mx-2 sm:mx-0 shadow-sm bg-white rounded-2xl sm:p-2.5 sm:shadow-lg border border-[#d7e3df] space-y-1"
            data-compact={compact}
          >
            {/* Top Mini Intent Switcher inside Capsule */}
            <div className="grid grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] sm:flex sm:flex-wrap items-center gap-2 p-2 sm:p-0">
              {destinations.length>1&&onDestinationSelect&&regionalSources?
                <div className="region-picker min-w-0">
                  <Facet hideSingle title={multi?t('Направления','Destinations'):destName} items={regionNames} values={regions}
                    change={ids=>{
                      const next=ids.length?ids:[destId];
                      setBuy(b=>({...b,areas:[]}));
                      setRegions(next);
                      if(next.length===1&&next[0]!==destId)void onDestinationSelect(next[0]);
                    }}/>
                </div>:<span className="text-sm font-semibold text-brand px-2">{destName}</span>}
              <div className="relative min-w-0 lg:hidden sm:flex-1">
                <span aria-hidden="true" className="flex items-center justify-between gap-1 bg-teal-50 rounded-xl min-h-11 px-2 font-semibold text-brand text-xs"><span className="min-w-0 break-words">{searchModes.find(m=>m.id===(marketMode==='buy'?'rent':marketMode))?.label}</span>⌄</span>
                <select aria-label={t('Область поиска','Search category')}
                  value={marketMode==='buy'?'rent':marketMode}
                  onChange={e=>setMarketMode(e.target.value as MarketMode)}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer">
                  {searchModes.map(tab=><option key={tab.id} value={tab.id}>{tab.label}</option>)}
                </select>
              </div>
              <div className="intro-modes hidden lg:flex flex-wrap max-w-full items-center sm:gap-1 overflow-x-auto">
                {searchModes.map((tab) => {
                  const selected=marketMode===tab.id||(tab.id==='rent'&&marketMode==='buy');
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setMarketMode(selected?marketMode:tab.id)}
                      className={`min-h-11 px-1.5 sm:px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#075E59] text-white'
                          : 'text-muted hover:text-ink hover:bg-mist'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={onOpenQuiz}
                className="hidden sm:inline-flex items-center gap-1 text-sm font-semibold text-[#075E59] hover:text-[#075E59] transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>{t('Помогите выбрать', '1-Min Relocation Match')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {(marketMode==='rent'||marketMode==='buy')&&<div className="flex gap-2 px-2">
              {(['rent','buy'] as const).map(mode=><button key={mode} type="button" aria-pressed={marketMode===mode}
                className={'min-h-11 px-4 rounded-xl text-sm font-medium '+(marketMode===mode?'bg-teal-100 text-teal-950':'text-stone-600')}
                onClick={()=>setMarketMode(mode)}>{mode==='rent'?t('Арендовать','Rent'):t('Купить','Buy')}</button>)}
            </div>}
            <div className="intro-fields grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-2 items-center pt-1 border-t border-ink/[0.06]">
              {/* 1. Destination + Google Places Autocomplete */}
              <div className={`${querySpan} flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-mist transition-colors`}>
                <MapPin className="w-4 h-4 text-[#075E59] shrink-0" strokeWidth={1.75} />
                <div className="intro-query min-w-0 flex-1">
                  <div className="flex items-center gap-2 mb-0.5">
                    <label
                      htmlFor="hero-search-query"
                      className="text-[11px] font-semibold text-muted block"
                    >
                      {copy.label}
                    </label>

                  </div>
                  {hint && <p id="hero-query-hint" role="status" className="px-3 py-2 text-sm text-[#075E59]">
                    {t('Введите хотя бы два символа. Чтобы посмотреть все предложения, выберите раздел.', 'Enter at least two characters or select a category to see all options.')}
                  </p>}
                  <GooglePlacesSearchInput
                    errorId={hint ? "hero-query-hint" : undefined}
                    id="hero-search-query"
                    ariaLabel={marketMode==='all'?t('Что вы ищете?', 'What are you looking for?'):copy.label}
                    destinationId={destId}
                    value={query}
                    onChange={setQuery}
                    onSelectPlace={(place) => setQuery(place.area || place.name || place.formattedAddress)}
                    curatedAreas={curatedDistricts}
                    leadingIcon="none"
                    tone="light"
                    placeholder={marketMode==='all'?t('Что вы ищете?', 'What are you looking for?'):copy.placeholder}
                    inputClassName="w-full bg-transparent text-sm font-medium text-ink placeholder:text-[#596966] focus-visible:ring-2 focus-visible:ring-[#075E59] focus-visible:ring-2 focus-visible:ring-[#075E59] rounded pr-7"
                  />
                </div>
              </div>

              {marketMode==='all' && <button type="button" aria-expanded={expanded}
                onClick={()=>{if(!expanded || searchForm.current?.reportValidity())setExpanded(!expanded)}}
                className="intro-dates sm:hidden min-h-11 px-2 text-xs font-semibold text-[#075E59]">
                {expanded?t('Свернуть даты и гостей','Hide dates and guests'):
                  t('Даты','Dates')+' · '+checkInDate.slice(5).split('-').reverse().join('.')+' – '+checkOutDate.slice(5).split('-').reverse().join('.')+' · '+t('Гостей','Guests')+' '+guests}
              </button>}
              {ui.dates && (
              <div className="intro-extra xl:col-span-3 flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-mist transition-colors xl:border-l xl:border-line">
                <Calendar className="w-4 h-4 text-[#075E59] shrink-0" strokeWidth={1.75} />
                <div className="min-w-0 flex-1">
                  <span className="text-[11px] font-semibold text-muted block">
                    {t('Заезд и выезд', 'Dates')}
                  </span>
                  <div className="flex items-center gap-1 mt-0.5">
                    <input
                      type="date"
                      aria-label={t('Дата заезда', 'Check-in date')}
                      value={checkInDate}
                      required
                      min={getDefaultIsoOffset(0)}
                      onChange={(e) => {
                        const next = e.target.value;
                        setCheckInDate(next);
                        if (checkOutDate <= next) {
                          setCheckOutDate(nextDay(next, 5));
                        }
                      }}
                      className="w-full min-w-0 bg-transparent text-xs font-mono font-medium text-ink focus-visible:ring-2 focus-visible:ring-[#075E59]"
                    />
                    <span className="text-[#596966] text-xs">–</span>
                    <input
                      type="date"
                      aria-label={t('Дата выезда', 'Check-out date')}
                      value={checkOutDate}
                      required
                      min={nextDay(checkInDate)}
                      onChange={(e) => setCheckOutDate(e.target.value)}
                      className="w-full min-w-0 bg-transparent text-xs font-mono font-medium text-ink focus-visible:ring-2 focus-visible:ring-[#075E59]"
                    />
                  </div>
                </div>
              </div>
              )}

              {ui.date && (
                <div className="intro-extra xl:col-span-3 flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-mist transition-colors xl:border-l xl:border-line">
                  <Calendar className="w-4 h-4 text-[#075E59] shrink-0" strokeWidth={1.75} />
                  <div className="min-w-0 flex-1">
                    <label htmlFor="hero-exp-date" className="text-[11px] font-semibold text-muted block">
                      {t('Желаемая дата', 'Preferred date')}
                    </label>
                    <input
                      id="hero-exp-date"
                      type="date"
                      value={checkInDate}
                      required
                      min={getDefaultIsoOffset(0)}
                      onChange={(e) => {
                        const next = e.target.value;
                        setCheckInDate(next);
                        if (next && checkOutDate <= next) setCheckOutDate(nextDay(next, 5));
                      }}
                      className="w-full min-w-0 bg-transparent text-xs font-mono font-medium text-ink focus-visible:ring-2 focus-visible:ring-[#075E59] mt-0.5"
                    />
                  </div>
                </div>
              )}

              {ui.guests && (
              <div className="intro-extra xl:col-span-2 flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-mist transition-colors xl:border-l xl:border-line">
                <Users className="w-4 h-4 text-[#075E59] shrink-0" strokeWidth={1.75} />
                <div className="min-w-0 flex-1">
                  <label
                    htmlFor="hero-guests"
                    className="text-[11px] font-semibold text-muted block"
                  >
                    {t('Гости', 'Guests')}
                  </label>
                  <select
                    id="hero-guests"
                    value={guests}
                    onChange={(e) => setGuests(Number(e.target.value))}
                    className="w-full bg-transparent text-sm font-medium text-ink focus-visible:ring-2 focus-visible:ring-[#075E59] mt-0.5 cursor-pointer"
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
              <div className="intro-submit xl:col-span-2 flex items-center justify-end pl-1">
                <button
                  type="submit"
                  className="w-full px-3 py-3.5 bg-[#075E59] hover:bg-[#064D49] active:translate-y-px text-white text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-normal shadow-sm"
                >
                  <Search className="w-4 h-4" strokeWidth={2} />
                  <span>{copy.cta}</span>
                </button>
              </div>
            </div>
            {marketMode === 'buy' && (
              <div className="border-t border-ink/[0.06] px-2 pt-3 pb-2 space-y-3">
                {([
                  {
                    label: t('Район', 'Area'),
                    items: buyAreas.map((d) => ({ id: d, label: d, on: buy.areas.includes(d), flip: () => setBuyField({ areas: toggle(buy.areas, d) }) })),
                  },
                  {
                    label: t('Вариант покупки', 'Type of deal'),
                    items: ([
                      ['new_build', t('Новостройка', 'New build')],
                      ['assignment', t('Покупка по переуступке', 'Assignment')],
                      ['resale', t('Вторичное жильё', 'Resale')],
                    ] as Array<[BuyKind, string]>).map(([id, label]) => ({ id, label, on: buy.kinds.includes(id), flip: () => setBuyField({ kinds: toggle(buy.kinds, id) }) })),
                  },
                  {
                    label: t('Объект', 'Property'),
                    items: ([
                      ['villa', t('Вилла', 'Villa')],
                      ['condo', t('Квартира', 'Condo')],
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
                    <span className="w-24 shrink-0 text-[11px] font-semibold text-muted">{row.label}</span>
                    {row.items.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={item.on}
                        onClick={item.flip}
                        className={`px-3 py-1 rounded-full border text-xs font-medium cursor-pointer transition-colors ${
                          item.on ? 'bg-[#075E59] border-[#075E59] text-white' : 'bg-white border-ink/[0.14] text-ink hover:border-[#075E59]'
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
                      buy.installment ? 'bg-[#075E59] border-[#075E59] text-white' : 'bg-white border-ink/[0.14] text-ink hover:border-[#075E59]'
                    }`}
                  >
                    {t('Рассрочка от застройщика', 'Developer payment plan')}
                  </button>
                  <button
                    type="button"
                    aria-pressed={buy.advise}
                    onClick={() => setBuy(buy.advise ? EMPTY_BUY_CRITERIA : { ...EMPTY_BUY_CRITERIA, advise: true })}
                    className={`px-3 py-1 rounded-full border text-xs font-semibold cursor-pointer ${
                      buy.advise ? 'bg-[#80601B] border-[#80601B] text-white' : 'bg-[#E9C978]/25 border-[#E9C978] text-[#7A5A12] hover:bg-[#E9C978]/45'
                    }`}
                  >
                    {t('Помогите выбрать', 'Not sure — recommend for me')}
                  </button>
                  {(buyCount > 0 || buy.advise) && (
                    <button type="button" onClick={() => setBuy(EMPTY_BUY_CRITERIA)} className="text-xs font-semibold text-muted hover:text-ink cursor-pointer ml-auto">
                      {t('Сбросить', 'Clear')}
                    </button>
                  )}
                </div>
              </div>
            )}

            {!multi && marketMode === 'services' && (
              <div className="border-t border-ink/[0.06] px-2 pt-3 pb-2 flex flex-wrap items-center gap-1.5">
                <span className="w-24 shrink-0 text-[11px] font-semibold text-muted">{t('Быстрый выбор', 'Quick pick')}</span>
                {SERVICE_GROUPS_META.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() =>
                      onHeroSearch?.({ query: query.trim(), checkInDate, checkOutDate, guests, marketMode: 'services', timestamp: Date.now(), serviceGroup: g.id })
                    }
                    className="px-3 py-1 rounded-full border border-ink/[0.14] bg-white text-xs font-medium text-ink hover:border-[#075E59] hover:text-[#075E59] cursor-pointer"
                  >
                    {t(g.labelRu, g.labelEn)}
                  </button>
                ))}
              </div>
            )}
          </form>
          {catalogState==='loading' && <p role="status" className="mt-2 p-3 bg-white rounded-xl text-sm">{t('Обновляем каталог…','Updating the catalogue…')}</p>}
          {catalogState==='error' && <p role="status" className="mt-2 p-3 bg-white rounded-xl text-sm">{t('Не удалось обновить предложения. Проверьте подключение.','Could not refresh offers. Check your connection.')}</p>}
          {catalogState==='ready' && (emptyAll || stat?.count===0) && query.trim().length<2 &&
            <p role="status" className="mt-2 p-3 bg-white rounded-xl text-sm">{emptyAll ? t('Здесь пока нет опубликованных предложений. Посмотрите разделы ниже или свяжитесь с нами.', 'No offers published here yet. Explore the categories below or contact us.') : t('В этом разделе пока нет предложений.','No offers in this category yet.')} {marketMode !== "all" && <button type="button" className="underline text-brand min-h-11" onClick={()=>setMarketMode('all')}>{t('Все разделы','All categories')}</button>}</p>}
          {catalogState==='ready' && marketMode !== 'all' && query.trim().length < 2 && stat && stat.count > 0 && (
            <button
              type="button"
              onClick={openMarket}
              className="mt-2 w-full flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white/95 border border-line px-5 py-3 text-left text-sm text-ink hover:bg-white cursor-pointer"
            >
              <span>
                {stat.priced !== undefined ? t('Объекты и комплексы', 'Properties and complexes') : t('В каталоге', 'Catalog entries')}{' '}
                <strong className="font-semibold">{stat.count}</strong>
                {stat.priced !== undefined && <span className="block text-xs text-slate-600">{stat.priced ? t('С указанной ценой', 'With a price') + ' · ' + stat.priced : t('Уточните условия у менеджера', 'Ask us for details')}</span>}
                {stat.unit !== 'item' && publishedPrice(stat.fromUsd) ? (
                  <span className="text-muted">
                    {' · '}
                    {t('от', 'from')} {formatPrice(stat.fromUsd,undefined,{exact:true})}
                    {stat.unit === 'night' ? t(' / ночь', ' / night') : ''}
                  </span>
                ) : null}
              </span>
              <span className="inline-flex items-center gap-1 font-semibold text-[#075E59] whitespace-nowrap">
                {t('Открыть раздел', 'Open section')} <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>
          )}
          {multi&&<div id="regional-matches" className="space-y-4 mt-4 scroll-mt-28">
            {comparisons.map(({id,groups,totals})=>{
              const draft:HeroSearchPayload={...criteria(),rentalMode:rentalIntent(checkInDate,checkOutDate,groups.rentals)};
              return <section key={id} className="rounded-2xl bg-white border border-line p-3">
                <h2 className="text-lg font-semibold">{regionNames.find(([key])=>key===id)?.[1]} · {(Object.values(totals) as number[]).reduce((sum,n)=>sum+n,0)}</h2>
                <FederatedResults browse query={query} groups={groups} totals={totals}
                  onOpenHit={hit=>validFor(hit.group)&&inRegion(id,()=>onOpenSearchHit?.(hit,hitCriteria(draft,hit)))}
                  onSeeAll={group=>validFor(group)&&inRegion(id,()=>onSeeAllInGroup?.(group,draft))}/>
              </section>
            })}
          </div>}
          {!multi && scoped && (
            <FederatedResults
              query={query}
              groups={scoped.groups}
              totals={scoped.totals}
              onOpenHit={(hit) => validFor(hit.group) && onOpenSearchHit?.(hit, hitCriteria(criteria(), hit))}
              onSeeAll={(group) => validFor(group) && onSeeAllInGroup?.(group, criteria())}
            />
          )}
        </div>
      </div>

    </section>
  );
}
