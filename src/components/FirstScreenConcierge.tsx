import {availableResales,matchesManagedResale} from '../domain/managedResales'
import {marketNames} from '../domain/marketCopy';
import {heroDestinations,heroDestinationUrl} from '../domain/heroDestinations'
import {LifestyleSuggestions} from './LifestyleSuggestions'
import {SearchCategories} from './SearchCategories'
import {nearName,rentalDistricts,areaKey} from '../domain/areaNames'
import {ChevronDown as CategoryArrow} from 'lucide-react'
import { GuideContact } from './GuideContact';
import { useProjects } from './ProjectDirectory';
import { districtKeywords } from '../data/bangGuide';
import {areaChoices,quickChip} from '../domain/areaNames';
import {niches} from '../domain/marketHubs';
import type {LifeSituationCategoryId} from '../types';
import {RentalFilters,emptyRental,type RentalFiltersValue} from './RentalFilters';
import {StayFields} from './StayFields'
import {Facet} from './Facet';
import {CatalogState} from '../domain/catalogState';
import {publishedPrice} from '../domain/catalogPresentation';
import {useShelf} from './Shelf';
import { hitCriteria, nextDay, stayDefaults } from '../domain/heroNavigation';
import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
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
// The Places input pulls in the Google Maps SDK (~130 kB); the default "all" mode never needs it.
const GooglePlacesSearchInput = lazy(() => import('./GooglePlacesSearchInput'));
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
  rental?:RentalFiltersValue;
  rentalMode?: 'rent_long' | 'rent_short';
  monthlyUsd?: number;
  /** Quick-picked service group (see SERVICE_GROUPS_META). */
  serviceGroup?: string;
  topic?:LifeSituationCategoryId;
  vertical?:string;
}

interface FirstScreenConciergeProps {
  topics?:{id:LifeSituationCategoryId;labelRu:string;labelEn:string}[];
  initialSearch?: HeroSearchPayload;
  activeRole: PlatformRole;
  activeDestination: DestinationConfig | undefined;
  destinations?: DestinationConfig[];
  onDestinationSelect?: (id: string) => void;
  onSelectRole: (role: PlatformRole) => void;
  retry?:()=>void;
  onNavigateAction: (target: QuickActionTarget) => void;
  planReady?: boolean;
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
  all: { dates: false, guests: false },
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


export default function FirstScreenConcierge({
  activeDestination,
  destinations = [],
  onDestinationSelect,
  retry,
  onNavigateAction,
  planReady, onOpenQuiz,
  onOpenSos,
  initialSearch,
  onHeroSearch, topics=[],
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
  const defaults = stayDefaults(destId, initialSearch?.checkInDate, initialSearch?.checkOutDate);
  const [checkInDate, setCheckInDate] = useState(() => defaults.from);
  const [checkOutDate, setCheckOutDate] = useState(() => defaults.until);
  const [guests, setGuests] = useState(initialSearch?.guests ?? 2);
  const [marketMode, setMarketMode] = useState<MarketMode>(initialSearch?.marketMode ?? 'all');
  const [rental,setRental]=useState(initialSearch?.rental??emptyRental);
  const filteredRent = marketMode==='rent' && !multi && !!(rental.areas.length||rental.classes.length||rental.bedrooms);
  const ui = MODE_UI[marketMode];
  const { formatPrice } = useCurrency();
  const catalogState=React.useContext(CatalogState);
  const [buy, setBuy] = useState<BuyCriteria>(initialSearch?.buy ?? EMPTY_BUY_CRITERIA);
  const [menu,showMenu]=useState(false)
  const queries=React.useRef<Partial<Record<MarketMode,string>>>({})
  const recentKey='recentSearch:'+destId
  const [recentOpen,showRecent]=useState(false)
  const [recent,setRecent]=useState<string[]>([])
  useEffect(()=>{
    try{
      const list=JSON.parse(sessionStorage.getItem(recentKey)||'[]')
      setRecent(Array.isArray(list)?list.filter(v=>typeof v==='string').slice(0,5):[])
    }catch{setRecent([])}
  },[recentKey])
  function updateRecent(list:string[]){
    setRecent(list)
    try{sessionStorage.setItem(recentKey,JSON.stringify(list))}catch{}
  }
  function chooseMode(mode:MarketMode){
    if(mode!==marketMode){
      queries.current[marketMode]=query
      setQuery(queries.current[mode]||'')
      setMarketMode(mode)
    }
    showMenu(false)
  }
  const magazine='/lifestyle'+(!multi&&['phuket','bali'].includes(destId)?'/'+destId:'')+'?'+new URLSearchParams({lang,...(marketMode==='all'&&query.trim()?{q:query.trim().slice(0,100)}:{})})
  const [hint, setHint] = useState(false);
  const toggle = <T,>(list: T[], v: T): T[] => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  // Choosing any concrete filter cancels "recommend something", and vice versa.
  const setBuyField = (patch: Partial<BuyCriteria>) => setBuy((b) => ({ ...b, ...patch, advise: false }));
  const guide = React.useContext(GuideContact);
  const projects = useProjects(destId, guide?.projects ?? []);
  const managed = useMemo(() => !multi && destId==='phuket' && guide?.openBuyerProject
    ? availableResales(projects).filter(s=>!projects.some(r=>r.id===s.project&&!r.visible)) : [], [multi,destId,guide,projects]);
  const resaleMatches = useMemo(() => {
    if ((marketMode!=='all' && marketMode!=='buy') || query.trim().length<2) return [];
    return managed.filter(u=>matchesManagedResale(u,query,marketMode==='buy'?buy:undefined));
  }, [managed,query,marketMode,buy]);
  // Areas that actually have homes for sale here, so a chosen area can never match nothing by spelling.
  const buyAreas = useMemo(
    () =>
      Array.from(
        new Set(
          (multi?regions.flatMap(id=>regionalSources?.get(id)?.complexes||[]):searchSources?.complexes || [])
            .filter((c) => (multi || !c.destinationId || c.destinationId === destId) && isForSale(c.dealModes))
            .map((c) => String(c.area)).concat(managed.map(s=>s.home.area||"Bangtao"))
        )
      ).sort(),
    [searchSources, destId, multi, regions, regionalSources, managed]
  );
  const buyCount = buy.areas.length + buy.kinds.length + buy.homeTypes.length + buy.priceBands.length + (buy.installment ? 1 : 0);
  const shelf=useShelf();
  const federated = useMemo(
    () =>
      catalogState==='ready'&&searchSources
        ? federatedSearch(query, {...searchSources,shelfText:shelf.text}, { destinationId: destId, isRu: lang === 'ru', guests:ui.guests?guests:1, buy: marketMode === 'buy' ? buy : undefined })
        : null,
    [catalogState,query, searchSources, destId, lang, guests, marketMode, buy,shelf.text]
  );

  const profiles = useMemo(() => {
    if (multi || destId !== 'phuket' || marketMode !== 'all' || !guide?.openProject || query.trim().length < 2) return [];
    const words = query.toLowerCase().normalize('NFKC')
      .replace(/х[еэ]рит[еэ]й?дж/g, 'heritage').replace(/легендари/g, 'legendary')
      .replace(/ла[яй]нтара/g, 'layantara').replace(/судара/g, 'sudara')
      .split(/[^\p{L}\p{N}]+/u).filter(Boolean);
    if (!words.length) return [];
    const liveIds = new Set([...(federated?.groups.rentals ?? []), ...(federated?.groups.buy ?? [])].map(hit => hit.id));
    return projects.filter(row => {
      if (resaleMatches.some(s=>s.project===row.id) || !row.h || !row.visible || liveIds.has(row.id) || liveIds.has(row.key)) return false;
      const text = [row.id, row.title, row.developer, districtKeywords(row.h), 'Phuket Пхукет'].join(' ').toLowerCase();
      return words.every(word => text.includes(word));
    });
  }, [multi, destId, marketMode, guide, query, federated, projects, resaleMatches]);

  const comparisons=useMemo(()=>!multi||catalogState!=='ready'?[]:regions.flatMap(id=>{
    const source=regionalSources?.get(id);
    if(!source)return [];
    const {groups,totals}=federatedSearch(query,{...source,shelfText:shelf.text},{destinationId:id,isRu:lang==='ru',guests:ui.guests?guests:1,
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
    ...(marketMode==='all'?{checkInDate:'',checkOutDate:'',guests:1,rentalMode:undefined}:{}),
    ...(marketMode === 'buy' ? { buy } : filteredRent?{rental}:{}), timestamp: Date.now(),
  });

  // Store search text only in this tab's history, never in a shareable URL.
  useEffect(() => {
    window.history.replaceState({ ...window.history.state, draft: criteria() }, '');
  }, [query, checkInDate, checkOutDate, guests, marketMode, buy, mode,rental,multi]);
  useEffect(() => { setHint(false); }, [query, marketMode]);
  // One event per finished search: fired after the visitor stops typing, with the number of hits.
  useEffect(() => {
    const text = query.trim();
    if (multi || text.length < 2 || (!federated && !resaleMatches.length&&!profiles.length)) return undefined;
    const total = !federated ? 0 : ui.group ? federated.totals[ui.group] : (Object.values(federated.totals) as number[]).reduce((sum, n) => sum + n, 0);
    const timer = window.setTimeout(() => track('search_submit', { results: total + profiles.length + resaleMatches.length }), 1200);
    return () => window.clearTimeout(timer);
  }, [query, federated, ui.group,multi,profiles.length,resaleMatches.length]);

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

  const curatedDistricts = rentalDistricts(destId,(activeDestination?.neighborhoods || []).map((n) => n.name))
  const term=areaKey(query)
  const districts=marketMode==='all'&&!multi&&term.length>=2?curatedDistricts.filter(d=>areaKey(d).includes(term)).slice(0,4):[]

  const categories=marketMode==='all'&&!multi&&term.length>=2?heroDestinations(query,t):[]
  const correction=marketMode==='all'&&!multi&&!resaleMatches.length&&!profiles.length&&!districts.length&&!categories.length&&term.length>=4?
    [...curatedDistricts,...(destId==='phuket'?projects.flatMap(p=>p.title.split(/\s+/)):[]),...niches.map(n=>t(n[2],n[3]))].find(v=>nearName(term,areaKey(v))):undefined

  const handleSubmitSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if(!multi&&marketMode==='all'&&!query.trim()){showMenu(true);return}
    const text=query.trim()
    if(!multi&&marketMode!=='situations'&&text.length>=2&&text.length<=60&&!/[0-9@]/.test(text)){
      updateRecent([text,...recent.filter(q=>q!==text)].slice(0,5))
    }
    if(multi&&query.trim().length!==1){
      document.getElementById('regional-matches')?.scrollIntoView({block:'start',behavior:'smooth'});
      return;
    }
    if ((multi||marketMode === 'all') && query.trim().length < 2) {
      setHint(true);
      document.getElementById('hero-search-query')?.focus();
      return;
    }
    if (marketMode === 'all' || resaleMatches.length) {
      const results=document.getElementById('all-results')
      results?.focus({preventScroll:true})
      results?.scrollIntoView({block:'nearest'})
      return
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
    areaChoices(curatedDistricts).slice(0,3).map(([,label])=>label).join(', ') || 'Bangtao, Layan, Laguna';
  const MODE_COPY: Record<MarketMode, { label: string; placeholder: string; cta: string }> = {
    all: {
      label: t('Что вы ищете?', 'What are you looking for?'),
      placeholder: `${districtPlaceholders}...`,
      cta: t('Найти', 'Search'),
    },
    rent: {
      label: t('Район, название или адрес', 'District, hotel or address'),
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
    situations: {label:t(marketNames.situations.ru,marketNames.situations.en),placeholder:t('Что произошло?','What happened?'),cta:t('Найти','Search')},
    services: {
      label: t('Какая услуга вам нужна?', 'What do you need?'),
      placeholder: t('Аренда авто, уборка, помощь с визой…', 'Cars, scooters, legal help…'),
      cta: t('Найти услуги', 'Find services'),
    },
  };
  const copy = MODE_COPY[marketMode];
  const emptyAll = !managed.length && !multi && marketMode === 'all' && marketStats?.rent?.count === 0 && marketStats.buy?.count === 0 && marketStats.services?.count === 0 && marketStats.experiences?.count === 0;
  const stat = filteredRent||multi||marketMode === 'all'||marketMode==='situations' ? undefined : marketStats?.[marketMode];
  const searchForm = React.useRef<HTMLFormElement>(null);
  const validFor = (group: MarketGroup) =>
    (group !== 'rentals' && group !== 'experiences') || searchForm.current?.reportValidity();
  const openMarket = () => searchForm.current?.requestSubmit();
  const querySpan = QUERY_SPAN[10 - (ui.dates ? 3 : 0) - (ui.guests ? 2 : 0) - (ui.date ? 3 : 0)] || 'xl:col-span-5';



  const searchModes = [
                  { id: 'all' as const, label: t('Все разделы', 'All categories') },
                  { id: 'rent' as const, label: t('Аренда жилья', 'Stays') },

                  { id: 'experiences' as const, label: t('Впечатления', 'Experiences') },
                  { id: 'services' as const, label: t('Услуги', 'Services') },
                  { id: 'buy' as const, label:t('Покупка недвижимости','Homes for sale') },
                  { id: 'situations' as const, label:t(marketNames.situations.ru,marketNames.situations.en) },
                ];
  const compact = marketMode === 'all';
  return (
    <section aria-label={t('Главный экран и поиск', 'Hero & Search')} className="destination-intro">
      <div className="relative sm:bg-ink sm:rounded-[20px]">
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
            onFocus={e=>{if(e.target.id==='hero-search-query'&&marketMode==='all'&&!query)showRecent(true)}}
            onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))showRecent(false)}}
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
                      setBuy(b=>({...b,areas:[]}));setRental(emptyRental);
                      setRegions(next);
                      if(next.length===1&&next[0]!==destId)void onDestinationSelect(next[0]);
                    }}/>
                </div>:<span className="text-sm font-semibold text-brand px-2">{destName}</span>}
              <button type="button" data-search-mode={marketMode} aria-haspopup="dialog" aria-expanded={menu}
                aria-label={t('Область поиска','Search category')+' · '+searchModes.find(m=>m.id===marketMode)?.label}
                onClick={()=>showMenu(true)}
                className="min-w-0 lg:hidden flex items-center justify-between text-left gap-1 bg-teal-50 rounded-xl min-h-11 px-2 font-semibold text-brand text-sm hover:bg-teal-100">
                {searchModes.find(m=>m.id===marketMode)?.label}<CategoryArrow size={16} className="shrink-0"/>
              </button>
              <div className="intro-modes hidden lg:flex flex-wrap max-w-full items-center sm:gap-1 overflow-x-auto">
                {searchModes.map((tab) => {
                  const selected=marketMode===tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => chooseMode(tab.id)}
                      className={`min-h-11 px-1.5 sm:px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors cursor-pointer ${
                        selected
                          ? 'bg-brand text-white'
                          : 'text-muted hover:text-ink hover:bg-mist'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
                <a className="min-h-11 px-2 inline-flex items-center text-brand text-sm font-semibold hover:underline" href={magazine}>Lifestyle</a>
              </div>

              <button
                type="button"
                onClick={onOpenQuiz}
                className="hidden sm:inline-flex items-center gap-1 text-sm font-semibold text-brand hover:text-brand transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>{planReady ? t('Мой план','My plan') : t('Помогите выбрать', 'Help me choose')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {!multi&&marketMode==='rent'&&<RentalFilters value={rental} change={setRental}
              areas={[...curatedDistricts,...(searchSources?.complexes||[]).filter(p=>!p.destinationId||p.destinationId===destId).map(p=>p.area)]}/>}
            <div className="intro-fields grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-2 items-center pt-1 border-t border-ink/[0.06]">
              {/* 1. Destination + Google Places Autocomplete */}
              <div className={`${querySpan} flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-mist transition-colors`}>
                <MapPin className="w-4 h-4 text-brand shrink-0" strokeWidth={1.75} />
                <div className="intro-query min-w-0 flex-1">
                  <div className="flex items-center gap-2 mb-0.5">
                    <label
                      htmlFor="hero-search-query"
                      className="text-xs font-semibold text-muted block"
                    >
                      {copy.label}
                    </label>

                  </div>
                  {hint && <p id="hero-query-hint" role="status" className="px-3 py-2 text-sm text-brand">
                    {t('Введите хотя бы два символа. Чтобы посмотреть все предложения, выберите раздел.', 'Enter at least two characters or select a category to see all options.')}
                  </p>}
                  {marketMode==='all'?<input type="search" id="hero-search-query" aria-label={copy.label} onKeyDown={e=>{
                      if(e.key==='Escape'){setQuery('');setHint(false)}
                      if(e.key==='ArrowDown'){
                        const first=document.querySelector<HTMLElement>('#all-results button,#all-results a')
                        if(first){e.preventDefault();first.focus()}
                      }
                    }} aria-describedby={hint?'hero-query-hint':undefined}
                    value={query} onChange={e=>setQuery(e.target.value)} placeholder={t('Район или услуга','Area or service')}
                    className="w-full min-w-0 bg-transparent text-sm font-medium text-ink placeholder:text-muted focus-visible:ring-2 focus-visible:ring-brand rounded"/>:<Suspense fallback={<input type="search" id="hero-search-query" aria-label={copy.label} value={query} onChange={e=>setQuery(e.target.value)} placeholder={copy.placeholder} className="w-full min-w-0 bg-transparent text-sm font-medium text-ink placeholder:text-muted rounded"/>}><GooglePlacesSearchInput
                    errorId={hint ? "hero-query-hint" : undefined}
                    id="hero-search-query"
                    ariaLabel={copy.label}
                    destinationId={destId}
                    value={query}
                    onChange={setQuery}
                    onSelectPlace={(place) => setQuery(place.area || place.name || place.formattedAddress)}
                    curatedAreas={curatedDistricts}
                    leadingIcon="none"
                    tone="light"
                    placeholder={copy.placeholder}
                    inputClassName="w-full bg-transparent text-sm font-medium text-ink placeholder:text-muted focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-2 focus-visible:ring-brand rounded pr-7"
                  /></Suspense>}
                </div>
              </div>

              <>{ui.dates&&<StayFields hero t={t} min={defaults.today} from={checkInDate} until={checkOutDate} guests={guests} maxNights={180}
                onArrival={next=>{setCheckInDate(next);if(checkOutDate<=next||checkOutDate>nextDay(next,180))setCheckOutDate(nextDay(next,5))}}
                onDeparture={setCheckOutDate} onGuests={n=>setGuests(Number(n))}/>}</>
              {ui.date && (
                <div className="intro-extra xl:col-span-3 flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-mist transition-colors xl:border-l xl:border-line">
                  <Calendar className="w-4 h-4 text-brand shrink-0" strokeWidth={1.75} />
                  <div className="min-w-0 flex-1">
                    <label htmlFor="hero-exp-date" className="text-xs font-semibold text-muted block">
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
                        if (next && checkOutDate <= next) setCheckOutDate(nextDay(next, 5));
                      }}
                      className="w-full min-w-0 bg-transparent text-sm font-medium text-ink focus-visible:ring-2 focus-visible:ring-brand mt-0.5"
                    />
                  </div>
                </div>
              )}

              {ui.guests && !ui.dates && (
              <div className="intro-extra xl:col-span-2 flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-mist transition-colors xl:border-l xl:border-line">
                <Users className="w-4 h-4 text-brand shrink-0" strokeWidth={1.75} />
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
                    {Array.from({length:16},(_,i)=>i+1).map((num) => (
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
                  type="submit" aria-label={copy.cta}
                  className="w-full px-3 py-3.5 bg-brand hover:bg-brand-hover active:translate-y-px text-white text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-normal shadow-sm"
                >
                  <Search className="w-4 h-4" strokeWidth={2} />
                  <span>{copy.cta}</span>
                </button>
              </div>
            </div>
            {recentOpen&&!multi&&marketMode==='all'&&!query&&recent.length>0&&<div className="flex gap-2 overflow-x-auto px-2 items-center">
              <span className="text-sm text-muted">{t('Недавние','Recent')}</span>
              {recent.map(q=><button key={q} type="button" className={quickChip+' shrink-0'} onClick={()=>{setQuery(q);showRecent(false)}}>{q}</button>)}
              <button type="button" className="text-sm text-brand underline min-h-11" onClick={()=>updateRecent([])}>{t('Очистить','Clear')}</button>
            </div>}
            {!multi&&marketMode==='all'&&!query.trim()&&<div className="phone-chips flex overflow-x-auto gap-2 px-2 py-1">
              {niches.filter(n=>['transfers','yachts','restaurants','tours','shows','car-rental','flowers','cleaning','fast-track','visas'].includes(n[1])).map(n=>
                <button key={n[1]} data-shortcut={n[1]} type="button" className={quickChip+" shrink-0"}
                  onClick={()=>onHeroSearch?.({...criteria(),query:'',marketMode:n[0]==='services'?'services':'experiences',vertical:n[5],checkInDate:'',checkOutDate:'',guests:1})}>{t(n[2],n[3])}</button>)}
            </div>}
            {marketMode === 'buy' && (
              <div className="border-t border-ink/[0.06] px-2 pt-3 pb-2 space-y-3">
                {([
                  {
                    label: t('Район', 'Area'),
                    items: areaChoices([...buy.areas,...buyAreas]).map(([d,label]) => ({ id: d, label, on: buy.areas.includes(d), flip: () => setBuyField({ areas: toggle(buy.areas, d) }) })),
                  },
                  {
                    label: t('Вариант покупки', 'Type of deal'),
                    items: ([
                      ['new_build', t('Новостройка', 'New build')],
                      ['assignment', t('Переуступка в новостройке', 'Off-plan assignment')],
                      ['resale', t('Вторичное жильё', 'Secondary market')],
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
                    <span className="w-24 shrink-0 text-sm leading-snug font-semibold text-muted">{row.label}</span>
                    {row.items.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={item.on}
                        onClick={item.flip}
                        className={`min-h-11 px-3 py-1.5 rounded-full border text-sm leading-snug font-semibold cursor-pointer transition-colors ${
                          item.on ? 'bg-brand border-brand text-white' : 'bg-white border-ink/[0.14] text-ink hover:border-brand'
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
                    className={`min-h-11 px-3 py-1.5 rounded-full border text-sm leading-snug font-semibold cursor-pointer ${
                      buy.installment ? 'bg-brand border-brand text-white' : 'bg-white border-ink/[0.14] text-ink hover:border-brand'
                    }`}
                  >
                    {t('Рассрочка от застройщика', 'Developer payment plan')}
                  </button>
                  <button
                    type="button"
                    aria-pressed={buy.advise}
                    onClick={() => setBuy(buy.advise ? EMPTY_BUY_CRITERIA : { ...EMPTY_BUY_CRITERIA, advise: true })}
                    className={`min-h-11 px-3 py-1.5 rounded-full border text-sm leading-snug font-semibold cursor-pointer ${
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

            {!multi && (marketMode==='experiences'||marketMode==='situations')&&
              <div className="phone-chips flex gap-2 overflow-x-auto px-2 py-1">
                {(marketMode==='experiences'?
                  niches.filter(n=>n[0]==='experiences').map(n=>({label:t(n[2],n[3]),filter:{vertical:n[5]}})):
                  topics.map(c=>({label:t(c.labelRu,c.labelEn),filter:{topic:c.id}}))
                ).map(({label,filter})=><button type="button" key={label} className={quickChip+" shrink-0"}
                  onClick={()=>onHeroSearch?.({...criteria(),...filter})}>{label}</button>)}
              </div>}
            {!multi && marketMode === 'services' && (
              <div className="border-t border-ink/[0.06] px-2 pt-3 pb-2 flex flex-wrap items-center gap-1.5">
                <span className="w-24 shrink-0 text-sm leading-snug font-semibold text-muted">{t('Быстрый выбор', 'Quick pick')}</span>
                {SERVICE_GROUPS_META.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() =>
                      onHeroSearch?.({ query: query.trim(), checkInDate, checkOutDate, guests, marketMode: 'services', timestamp: Date.now(), serviceGroup: g.id })
                    }
                    className={quickChip}
                  >
                    {t(g.labelRu, g.labelEn)}
                  </button>
                ))}
              </div>
            )}
          </form>
          {menu&&<SearchCategories destination={multi?undefined:destId} modes={searchModes} current={marketMode} choose={chooseMode} close={()=>showMenu(false)} magazine={magazine}
            recent={recent} clear={()=>updateRecent([])} repeat={q=>{chooseMode('all');setQuery(q);requestAnimationFrame(()=>{document.getElementById('hero-search-query')?.focus();searchForm.current?.requestSubmit()})}}/>}
          {catalogState==='loading' && <div role="status" aria-busy="true" className="mt-2 h-12 rounded-xl bg-white/80 animate-pulse"><span className="sr-only">{t('Обновляем каталог…','Updating the catalogue…')}</span></div>}
          {catalogState==='error' && <p role="status" className="mt-2 p-3 bg-white rounded-xl text-sm">{t('Данные о ценах и наличии временно недоступны.','Live prices and availability are temporarily unavailable.')} {retry&&<button type="button" className="min-h-11 px-2 text-brand font-semibold underline" onClick={retry}>{t('Повторить','Retry')}</button>}</p>}
          {catalogState==='ready' && (emptyAll || (stat?.count===0 && !(managed.length && marketMode==='buy'))) && query.trim().length<2 &&
            <p role="status" className="mt-2 p-3 bg-white rounded-xl text-sm">{emptyAll ? t('Здесь пока нет опубликованных предложений. Посмотрите разделы ниже или свяжитесь с нами.', 'No offers published here yet. Explore the categories below or contact us.') : t('В этом разделе пока нет предложений.','No offers in this category yet.')} {marketMode !== "all" && <button type="button" className="underline text-brand min-h-11" onClick={()=>chooseMode('all')}>{t('Все разделы','All categories')}</button>}</p>}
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
              <span className="inline-flex items-center gap-1 font-semibold text-brand whitespace-nowrap">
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
          <div id="all-results" onKeyDown={e=>{
            if(!['Escape','ArrowDown','ArrowUp'].includes(e.key))return
            const options=Array.from((e.currentTarget as HTMLElement).querySelectorAll<HTMLElement>('button:not([disabled]),a[href]')).filter(x=>x.offsetWidth)
            const index=options.indexOf(e.target as HTMLElement)
            e.preventDefault()
            if(e.key==='Escape'||(e.key==='ArrowUp'&&index<=0))document.getElementById('hero-search-query')?.focus()
            else options[index+(e.key==='ArrowDown'?1:-1)]?.focus()
          }} tabIndex={-1} className="scroll-mt-32">
          {correction&&<button type="button" className="mt-2 min-h-12 bg-white rounded-xl p-3 font-semibold text-brand" onClick={()=>setQuery(correction)}>
            {t('Возможно, вы искали','Did you mean')} {correction}?
          </button>}
          {!!categories.length&&<section className="mt-2 rounded-2xl bg-white p-3 border border-line">
            <h2 className="font-semibold">{t('Разделы','Categories')}</h2>
            <div className="flex flex-wrap gap-2 mt-1">{categories.map(n=><a key={n[1]} className={quickChip+" inline-flex items-center"} href={heroDestinationUrl(n,destId,lang)}>{t(n[2],n[3])} ›</a>)}</div>
          </section>}
          {districts.length>0&&<section className="mt-2 rounded-2xl bg-white p-3 border border-line">
            <h2 className="font-semibold">{t('Жильё по районам','Stays by district')}</h2>
            <div className="flex flex-wrap gap-2 mt-1">{districts.map(d=><button type="button" key={d} className={quickChip}
              onClick={()=>onHeroSearch?.({...criteria(),marketMode:'rent',query:'',checkInDate,checkOutDate,guests,rental:{...emptyRental,areas:[d]}})}>{d}</button>)}</div>
          </section>}
          {!!resaleMatches.length&&<section className="mt-2 rounded-2xl bg-white border border-line p-3">
            <h2 className="font-semibold">{t('Вторичное жильё','Secondary market')}</h2>
            {resaleMatches.map(s=><button key={s.id} type="button" onClick={()=>guide?.openBuyerProject?.(s.project)}
                className="flex items-center gap-3 w-full min-h-12 text-left py-2 border-b border-line last:border-0 hover:bg-mist">
              <span className="flex-1 text-sm font-semibold">{[s.home.name,s.label].filter(Boolean).join(' · ')}
                <span className="block text-brand tabular-nums">{s.salePriceTHB.toLocaleString(lang)} THB · Leasehold</span>
              </span>
              <ArrowRight className="size-4 text-brand" aria-hidden="true"/>
            </button>)}
          </section>}
          {profiles.length > 0 && (
            <section className="mt-2 rounded-2xl bg-white border border-line p-3">
              <h2 className="font-semibold">{t('Проекты Пхукета', 'Phuket projects')}</h2>
              <p className="text-sm text-muted">{t('Уточните цены и наличие по запросу.', 'Ask for current prices and availability.')}</p>
              {profiles.map(row => (
                <button key={row.id} type="button" onClick={() => guide?.openProject?.(row.id)}
                  className="flex items-center gap-3 w-full min-h-12 text-left py-2 border-b border-line last:border-0 hover:bg-mist">
                  <span className="flex-1 text-sm font-semibold">{row.title}
                    {row.area && <span className="block text-muted font-normal">{row.area}</span>}
                  </span>
                  <ArrowRight className="size-4 text-brand" aria-hidden="true" />
                </button>
              ))}
            </section>
          )}
          {!multi && !filteredRent && scoped && ((!resaleMatches.length&&!profiles.length&&!districts.length&&!categories.length&&!correction) || Object.values(scoped.totals).some(n => Number(n) > 0)) && (
            <FederatedResults
              query={query}
              groups={scoped.groups}
              totals={scoped.totals}
              onOpenHit={(hit) => validFor(hit.group) && onOpenSearchHit?.(hit, hitCriteria(criteria(), hit))}
              onSeeAll={(group) => validFor(group) && onSeeAllInGroup?.(group, criteria())}
            />
          )}
          {!multi&&marketMode==='all'&&query.trim().length>=2&&['phuket','bali'].includes(destId)&&
            <LifestyleSuggestions href={magazine} query={query.trim().slice(0,100)} dest={destId}/>}
          </div>
        </div>
      </div>

    </section>
  );
}
