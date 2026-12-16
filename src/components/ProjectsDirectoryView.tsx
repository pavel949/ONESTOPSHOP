import {CatalogState} from '../domain/catalogState'
import {matchesStayType,residenceOffers} from '../domain/residenceOffers'
import {ResidenceCounts} from './ResidenceCounts'
import {Discover} from './Discover';
import {findCards, homes, includesDistrict, districtKeywords} from '../data/bangGuide';
import {BangGuide, GuideContact} from './BangGuide';
import React, { useMemo, useState } from 'react';
import {
  Building2,
  MapPin,
  Search,
  Star,
  Heart,
  Video,
  Waves,
  Plane,
  LayoutGrid,
  Map as MapIcon,
  ArrowRight,
  Edit3,
  X,
  PawPrint,
  Footprints,
  Film,
  Layers,
} from 'lucide-react';
import {
  DealMode,
  PropertyClass,
  PropertyComplex,
  UnifiedUserProfile,
} from '../types';
import { inventoryCount, matchingInventory } from '../domain/projectInventory';
import { resolvePropertyGallery } from '../assets/media';
import PropertyMedia from './PropertyMedia';
import ProjectInteractiveMap from './ProjectInteractiveMap';
import GooglePlacesSearchInput from './GooglePlacesSearchInput';
import { AppLang, matchesBilingualQuery, useLanguage } from '../i18n';
import { handoverLabel } from '../utils/enumLabels';
import { useCurrency } from '../currency';
import { getPropertyDisplayCode } from '../utils/contactRouting';

interface ProjectsDirectoryViewProps {
  classes?:string[];clearClasses?:()=>void;
  /** Storefront mode: the page owns the search text; the directory hides its own search box and folds its extra filters. */
  query?:string;setQuery?:(query:string)=>void;
  complexes: PropertyComplex[];
  destinationId: string;
  destinationName: string;
  savedIds?: string[];
  onToggleSave?: (projectId: string) => void;
  onOpenProject: (projectId: string) => void;
  isAdmin: boolean;
  profile: UnifiedUserProfile | null;
  onEditProject?: (project: PropertyComplex) => void;
}

function getProjectClassLabel(cls: PropertyClass, lang: AppLang): string {
  const map: Record<PropertyClass, { ru: string; en: string }> = {
    hotel: { ru: 'Отель', en: 'Hotel' },
    resort: { ru: 'Курортный комплекс', en: 'Resort' },
    condo: { ru: 'Кондоминиум', en: 'Condo' },
    villa: { ru: 'Посёлок вилл', en: 'Villa Estate' },
    serviced_apartment: { ru: 'Апарт-отель', en: 'Serviced Residence' },
    townhouse: { ru: 'Таунхаусы', en: 'Townhouse' },
    land: { ru: 'Участки', en: 'Land' },
  };
  return map[cls][lang];
}

export default function ProjectsDirectoryView({
  classes=[],clearClasses,complexes,query:outerQuery,setQuery:setOuterQuery,
  destinationId,
  destinationName,
  savedIds = [],
  onToggleSave,
  onOpenProject,
  isAdmin,
  profile,
  onEditProject,
}: ProjectsDirectoryViewProps) {
  const { lang, t } = useLanguage();
  const { currency, formatPrice } = useCurrency();

  const [innerQuery, setInnerQuery] = useState('');
  const storefront = outerQuery !== undefined;
  const query = storefront ? outerQuery : innerQuery;
  const setQuery = storefront ? (next:string)=>setOuterQuery?.(next) : setInnerQuery;
  const [moreFilters, setMoreFilters] = useState(false);
  const [districtFilter, setDistrictFilter] = useState('all');
  const classFilter=classes.join(',')||'all';
  const [dealFilter, setDealFilter] = useState<'all' | DealMode>('all');
  const [minBeds, setMinBeds] = useState<'any' | 0 | 1 | 2 | 3>('any');
  const [maxMonthlyUsd, setMaxMonthlyUsd] = useState<number>(0);
  const [petFriendlyOnly, setPetFriendlyOnly] = useState(false);
  const [walkToBeachOnly, setWalkToBeachOnly] = useState(false);
  const [hasVideoOnly, setHasVideoOnly] = useState(false);
  const [layoutMode, setLayoutMode] = useState<'grid' | 'split'>('split');

  const [selectedMapProjectId, setSelectedMapProjectId] = useState<string | null>(null);
  const [hoveredProjectId, setHoveredProjectId] = useState<string | null>(null);

  const enrichedProjects = useMemo(
    () =>
      complexes
        .filter((c) => c.destinationId === destinationId),
    [complexes, destinationId]
  );

  const districts = useMemo(() => {
    const set = new Set<string>();
    if(destinationId==='phuket')homes.forEach(h=>set.add(h.area||'Bangtao'));
    enrichedProjects.forEach((p) => {
      if (p.area) set.add(p.area);
    });
    return Array.from(set);
  }, [enrichedProjects, destinationId]);

  const contact=React.useContext(GuideContact);
  const directoryRows = destinationId==='phuket' && dealFilter==='all' && minBeds==='any' && !maxMonthlyUsd && !petFriendlyOnly && !walkToBeachOnly && !hasVideoOnly ? findCards('homes',query,districtFilter,classFilter) : [];
  const linkedIds = new Set(directoryRows.map(h=>contact?.linkedProject?.(h.id)?.propertyId??h.id));
  const matchingProjects = useMemo(() => {
    // Keep linked listings discoverable when inventory filters hide the reference cards.
    const references = new Map<string, (typeof homes)[number]>();
    if (destinationId === 'phuket') {
      for (const home of homes) {
        const propertyId = contact?.linkedProject?.(home.id)?.propertyId;
        if (propertyId) references.set(propertyId, home);
      }
    }
    return enrichedProjects.filter((proj) => {
      const reference = references.get(proj.id);
      if (query.trim()) {
        const code = getPropertyDisplayCode(proj);
        const hay = `${code} ${proj.id} ${proj.title} ${proj.area} ${proj.address || ''} ${proj.developerOrBrand || ''} ${proj.description} ${proj.amenities.join(' ')}`;
        const keywords = reference ? ' ' + districtKeywords(reference) : '';
        if (!matchesBilingualQuery(hay + keywords, reference ? query.replaceAll('/', ' ') : query)) return false;
      }

      if (districtFilter !== 'all' && proj.area !== districtFilter &&
          !(reference && includesDistrict(reference, districtFilter))) return false;
      if (!matchesStayType(classes,proj.propertyClass,reference?.id??proj.id)) return false;
      if (dealFilter !== 'all' && !proj.dealModes.includes(dealFilter)) return false;

      if ((dealFilter !== 'all' || minBeds !== 'any' || maxMonthlyUsd > 0) &&
          !matchingInventory(proj.unitSummaries, dealFilter, minBeds, maxMonthlyUsd).length) return false;
      if (petFriendlyOnly) {
        const policy = (proj.projectSpecs?.petPolicy || '').toLowerCase();
        const amenitiesText = proj.amenities.join(' ').toLowerCase();
        const allowsPets =
          (policy.includes('pet') && !policy.includes('no pet')) ||
          amenitiesText.includes('pet');
        if (!allowsPets) return false;
      }

      if (walkToBeachOnly) {
        const beach = proj.distances?.find((d) => d.category === 'beach');
        if (!beach || beach.distanceKm > 1.0) return false;
      }

      if (hasVideoOnly && (!proj.videoTours || proj.videoTours.length === 0)) {
        return false;
      }

      return true;
    });
  }, [
    enrichedProjects,
    contact,
    destinationId,
    query,
    districtFilter,
    classFilter,
    dealFilter,
    minBeds,
    maxMonthlyUsd,
    petFriendlyOnly,
    walkToBeachOnly,
    hasVideoOnly,
  ]);

  const filteredProjects = matchingProjects.filter(p=>!linkedIds.has(p.id));
  const ready=React.useContext(CatalogState)==='ready'
  const totals=[
    ...directoryRows.map(h=>residenceOffers(h.id,matchingProjects.find(p=>p.id===(contact?.linkedProject?.(h.id)?.propertyId??h.id)))),
    ...filteredProjects.map(p=>residenceOffers(contact?.referenceId?.(p.id)??p.id,p))
  ].reduce((sum,c)=>({rent:sum.rent+c.rent,sale:sum.sale+c.sale}),{rent:0,sale:0})

  const hasActiveFilters =
    Boolean(query.trim()) ||
    districtFilter !== 'all' ||
    classFilter !== 'all' ||
    dealFilter !== 'all' ||
    minBeds !== 'any' ||
    maxMonthlyUsd > 0 ||
    petFriendlyOnly ||
    walkToBeachOnly ||
    hasVideoOnly;

  const resetFilters = () => {
    setQuery('');
    setDistrictFilter('all');
    clearClasses?.();
    setDealFilter('all');
    setMinBeds('any');
    setMaxMonthlyUsd(0);
    setPetFriendlyOnly(false);
    setWalkToBeachOnly(false);
    setHasVideoOnly(false);
  };

  const renderProjectCard = (proj: PropertyComplex, compact = false) => {
    const cover = resolvePropertyGallery(
      proj.id,
      proj.area,
      proj.destinationId,
      proj.galleryImages
    )[0];
    const isSaved = savedIds.includes(proj.id);
    const canEdit =
      isAdmin || Boolean(profile?.userId && proj.ownerId === profile.userId);
    const beachDist = proj.distances?.find((d) => d.category === 'beach');
    const airportDist = proj.distances?.find((d) => d.category === 'airport');
    const availableCount = inventoryCount(matchingInventory(proj.unitSummaries, dealFilter, minBeds, maxMonthlyUsd));
    const isHighlighted =
      proj.id === selectedMapProjectId || proj.id === hoveredProjectId;

    return (
      <article data-offer-card="" data-selected={isHighlighted}
        key={proj.id}
        onMouseEnter={() => setHoveredProjectId(proj.id)}
        onMouseLeave={() => setHoveredProjectId((curr) => (curr === proj.id ? null : curr))}
        onClick={() => onOpenProject(proj.id)}
        className={`group cursor-pointer rounded-2xl bg-white border transition-all flex flex-col justify-between overflow-visible ${
          isHighlighted
            ? 'border-brand shadow-[0_10px_28px_rgba(15,76,76,0.14)]'
            : 'border-line shadow-[0_2px_12px_rgba(20,23,26,0.03)] hover:border-brand/35 hover:shadow-[0_10px_24px_rgba(20,23,26,0.07)]'
        }`}
      >
        <div>
          <div className="aspect-[16/10] w-full bg-wash relative overflow-hidden rounded-t-2xl">
            <PropertyMedia
              id={proj.id}
              imageSrc={cover}
              title={proj.title}
              area={proj.area}
              destinationId={proj.destinationId}
              className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
            />
            <div className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-black/45 to-transparent" />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/65 to-transparent" />

            {/* Top Left: Single Architectural Tag */}
            <div className="absolute top-3 left-3 flex items-center gap-1.5">
              <span className="px-2.5 py-1 rounded-lg bg-white/92 backdrop-blur-sm border border-white/60 text-xs font-semibold text-ink shadow-xs">
                {getProjectClassLabel(proj.propertyClass, lang)}
              </span>
            </div>

            {/* Top Right: Video icon + Edit + Save */}
            <div className="absolute top-3 right-3 flex items-center gap-1.5">
              {proj.videoTours && proj.videoTours.length > 0 && (
                <span
                  title={t('Есть видеообзор', 'Includes video walkthrough')}
                  className="px-2 py-1 rounded-lg bg-white/92 border border-white/60 text-xs font-semibold text-brand inline-flex items-center gap-1 shadow-xs"
                >
                  <Video className="w-3 h-3" />
                  <span>{proj.videoTours.length}</span>
                </span>
              )}

              {canEdit && onEditProject && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onEditProject(proj);
                  }}
                  className="px-2 py-1 rounded-lg bg-white/92 hover:bg-brand text-ink hover:text-white border border-white/60 text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer shadow-xs"
                >
                  <Edit3 className="w-3 h-3" />
                  <span>{t('Изменить', 'Edit')}</span>
                </button>
              )}

              {onToggleSave && (
                <button
                  type="button"
                  aria-label={t('Добавить проект в избранное', 'Save project')}
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleSave(proj.id);
                  }}
                  className="w-7 h-7 rounded-full bg-white/90 hover:bg-white flex items-center justify-center cursor-pointer shadow-xs"
                >
                  <Heart
                    className={`w-3.5 h-3.5 ${
                      isSaved ? 'fill-rose-500 text-rose-500' : 'text-ink hover:text-rose-500'
                    }`}
                  />
                </button>
              )}
            </div>

            {/* Bottom Media Overlay: Live Available Units */}
            <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-xs">
              <span className="text-white font-medium inline-flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-[#E5B84B]" />
                <span className="font-mono tabular-nums">
                  {t(
                    `В подборке — ${availableCount} · Планировок — ${proj.unitSummaries.length}`,
                    `${availableCount} matching units (${proj.unitSummaries.length} plans)`
                  )}
                </span>
              </span>
              <span className="inline-flex items-center gap-1 text-white font-semibold tabular-nums">
                <Star className="w-3.5 h-3.5 fill-gold text-gold" />
                {proj.rating.toFixed(2)}
              </span>
            </div>
          </div>

          <div className="p-4 space-y-2.5">
            <ResidenceCounts id={proj.id}/>
            <div className="flex items-center justify-between gap-2 text-xs text-muted">
              <span className="inline-flex items-center gap-1 truncate">
                <MapPin className="w-3.5 h-3.5 text-brand shrink-0" />
                <span className="truncate font-medium">{proj.area}</span>
              </span>
              <span className="font-mono text-xs font-semibold text-ochre shrink-0">
                {getPropertyDisplayCode(proj)}
              </span>
            </div>

            <div>
              <h3 className="text-card text-ink group-hover:text-brand transition-colors line-clamp-2">
                {proj.title}
              </h3>
              {proj.developerOrBrand && (
                <p className="text-xs text-muted mt-0.5 truncate">
                  {proj.developerOrBrand}
                  {proj.projectSpecs?.yearBuilt || proj.completionQuarter
                    ? ` · ${proj.projectSpecs?.yearBuilt || handoverLabel(proj.completionQuarter || '', t)}`
                    : ''}
                </p>
              )}
            </div>

            {/* Key Distance Strip */}
            <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
              {beachDist ? (
                <div className="bg-mist border border-line rounded-lg px-2.5 py-1.5 flex items-center gap-1.5 text-body min-w-0">
                  <Waves className="w-3.5 h-3.5 text-brand shrink-0" />
                  <span className="font-mono tabular-nums truncate">
                    {beachDist.distanceKm} {t('км', 'km')} ·{' '}
                    {beachDist.walkMinutes
                      ? `${beachDist.walkMinutes} ${t('мин пешком', 'm walk')}`
                      : `${beachDist.driveMinutes} ${t('мин', 'min')}`}
                  </span>
                </div>
              ) : (
                <div className="bg-mist border border-line rounded-lg px-2.5 py-1.5 flex items-center gap-1.5 text-body min-w-0">
                  <Building2 className="w-3.5 h-3.5 text-ochre shrink-0" />
                  <span className="font-mono tabular-nums truncate">
                    {proj.projectSpecs?.totalUnits ? t(`Всего квартир — ${proj.projectSpecs.totalUnits}`, `${proj.projectSpecs.totalUnits} units`) : t('Комплекс', 'Project')}
                  </span>
                </div>
              )}

              {airportDist ? (
                <div className="bg-mist border border-line rounded-lg px-2.5 py-1.5 flex items-center gap-1.5 text-body min-w-0">
                  <Plane className="w-3.5 h-3.5 text-brand shrink-0" />
                  <span className="font-mono tabular-nums truncate">
                    {airportDist.driveMinutes} {t('мин до аэропорта', 'min airport')}
                  </span>
                </div>
              ) : (
                <div className="bg-mist border border-line rounded-lg px-2.5 py-1.5 flex items-center gap-1.5 text-body min-w-0">
                  <Building2 className="w-3.5 h-3.5 text-ochre shrink-0" />
                  <span className="truncate">{proj.area}</span>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="px-4 pb-4 pt-3 border-t border-ink/[0.06] flex items-end justify-end gap-2">

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenProject(proj.id);
            }}
            className="px-3 py-1.5 rounded-xl bg-brand/10 hover:bg-brand text-brand hover:text-white border border-brand/25 text-xs font-semibold inline-flex items-center gap-1 transition-colors shrink-0 cursor-pointer"
          >
            <span>{t('Проект и квартиры', 'Explore Units')}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </article>
    );
  };

  return (
    <div className="space-y-6">
      {storefront && <button type="button" aria-expanded={moreFilters} aria-controls="residence-filters"
        className="min-h-11 px-4 rounded-xl border border-line text-sm font-semibold text-brand"
        onClick={() => setMoreFilters(v => !v)}>
        {moreFilters ? t('Скрыть фильтры комплексов', 'Hide residence filters') : t('Фильтры комплексов', 'Residence filters')}
      </button>}
      {/* Directory Filter Bar */}
      <div id="residence-filters" hidden={storefront && !moreFilters} className="bg-white border border-line rounded-2xl p-4 space-y-4 shadow-[0_2px_14px_rgba(20,23,26,0.03)]">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          {/* Search with Google Places */}
          <div className="md:col-span-4" hidden={storefront}>
            <GooglePlacesSearchInput
              destinationId={destinationId}
              value={query}
              onChange={setQuery}
              onSelectPlace={(place) => setQuery(place.area || place.name)}
              curatedAreas={districts}
              leadingIcon="search"
              tone="light"
              placeholder={t(
                'Название комплекса, район, адрес или номер объекта',
                'Project, district, address, or ID...'
              )}
              inputClassName="w-full pl-8 pr-8 py-2.5 bg-mist border border-line focus:border-brand rounded-xl text-xs text-ink placeholder-subtle outline-none"
            />
          </div>

          {/* District */}
          <div className="md:col-span-2">
            <select
              value={districtFilter}
              onChange={(e) => setDistrictFilter(e.target.value)}
              className="w-full px-3 py-2.5 bg-mist border border-line rounded-xl text-xs text-ink"
            >
              <option value="all">{t('Все районы', 'All districts')}</option>
              {districts.map((d) => (
                <option key={d} value={d}>
                  {d === 'Bangtao' && destinationId === 'phuket' ? t('Банг-Тао / Лаян', 'Bang Tao / Layan') : d}
                </option>
              ))}
            </select>
          </div>

          {/* Deal Mode */}
          <div className="md:col-span-2">
            <select
              value={dealFilter}
              onChange={(e) => setDealFilter(e.target.value as 'all' | DealMode)}
              className="w-full px-3 py-2.5 bg-mist border border-line rounded-xl text-xs text-ink"
            >
              <option value="all">{t('Любой тип сделки', 'Any deal mode')}</option>
              <option value="rent_long">{t('Долгосрочная аренда', 'Monthly Lease')}</option>
              <option value="rent_short">{t('Посуточная аренда', 'Short Stay')}</option>
              <option value="buy_new">{t('Покупка в новостройке', 'Buy: New Build')}</option>
              <option value="buy_resale">{t('Покупка готового жилья', 'Buy: Resale')}</option>
            </select>
          </div>

          {/* Max Monthly Budget */}
          <div className="md:col-span-2">
            <select
              value={maxMonthlyUsd}
              onChange={(e) => setMaxMonthlyUsd(Number(e.target.value))}
              className="w-full px-3 py-2.5 bg-mist border border-line rounded-xl text-xs text-ink"
            >
              <option value={0}>
                {t(`Бюджет в месяц (${currency})`, `Monthly budget (${currency})`)}
              </option>
              <option value={2500}>{t(`До ${formatPrice(2500)}`, `Up to ${formatPrice(2500)}`)}</option>
              <option value={4500}>{t(`До ${formatPrice(4500)}`, `Up to ${formatPrice(4500)}`)}</option>
              <option value={7500}>{t(`До ${formatPrice(7500)}`, `Up to ${formatPrice(7500)}`)}</option>
            </select>
          </div>
        </div>

        {/* Second Row: Bedrooms + Lifestyle Toggles + View Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-ink/[0.06] text-xs">
          <div className="flex flex-wrap items-center gap-2">
            {/* Bedrooms */}
            <div className="inline-flex items-center bg-wash border border-line rounded-xl p-0.5">
              {(
                [
                  { id: 'any', label: t('Любая планировка', 'All BR') },
                  { id: 0, label: t('Студия', 'Studio') },
                  { id: 1, label: '1BR' },
                  { id: 2, label: '2BR' },
                  { id: 3, label: '3BR+' },
                ] as const
              ).map((b) => (
                <button
                  key={String(b.id)}
                  type="button"
                  onClick={() => setMinBeds(b.id)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    minBeds === b.id
                      ? 'bg-brand text-white font-semibold shadow-xs'
                      : 'text-muted hover:text-ink'
                  }`}
                >
                  {b.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setWalkToBeachOnly((v) => !v)}
              className={`px-2.5 py-1.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                walkToBeachOnly
                  ? 'border-brand bg-brand/10 text-brand font-semibold'
                  : 'border-ink/[0.1] bg-mist text-muted hover:text-ink'
              }`}
            >
              <Footprints className="w-3.5 h-3.5" />
              <span>{t('До пляжа не более 1 км', 'Walk to Beach (≤1 km)')}</span>
            </button>

            <button
              type="button"
              onClick={() => setPetFriendlyOnly((v) => !v)}
              className={`px-2.5 py-1.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                petFriendlyOnly
                  ? 'border-brand bg-brand/10 text-brand font-semibold'
                  : 'border-ink/[0.1] bg-mist text-muted hover:text-ink'
              }`}
            >
              <PawPrint className="w-3.5 h-3.5" />
              <span>{t('Можно с питомцами', 'Pet-Friendly')}</span>
            </button>

            <button
              type="button"
              onClick={() => setHasVideoOnly((v) => !v)}
              className={`px-2.5 py-1.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                hasVideoOnly
                  ? 'border-brand bg-brand/10 text-brand font-semibold'
                  : 'border-ink/[0.1] bg-mist text-muted hover:text-ink'
              }`}
            >
              <Film className="w-3.5 h-3.5" />
              <span>{t('С видеообзором', 'Video Tour')}</span>
            </button>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="text-brand font-semibold hover:underline text-xs ml-1 cursor-pointer"
              >
                {t('Сбросить', 'Reset')}
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <div className="inline-flex bg-wash border border-line rounded-xl p-0.5">
              <button
                type="button"
                onClick={() => setLayoutMode('split')}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                  layoutMode === 'split'
                    ? 'bg-brand text-white font-semibold shadow-xs'
                    : 'text-muted hover:text-ink'
                }`}
              >
                <MapIcon className="w-3.5 h-3.5" />
                <span>{t('Карта и список', 'Map & List')}</span>
              </button>
              <button
                type="button"
                onClick={() => setLayoutMode('grid')}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                  layoutMode === 'grid'
                    ? 'bg-brand text-white font-semibold shadow-xs'
                    : 'text-muted hover:text-ink'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>{t('Карточки', 'Grid')}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Results Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <div className="flex items-center gap-2">
          <span className="text-ink font-semibold tabular-nums">
            {t(
              `${destinationName} · Найдено комплексов — ${filteredProjects.length+directoryRows.length}`,
              `${filteredProjects.length+directoryRows.length} Residential Projects in ${destinationName}`
            )}
          </span>
          {ready&&<span className="tabular-nums">{t('В аренду','For rent')} · {totals.rent} / {t('На продажу','For sale')} · {totals.sale}</span>}
        </div>
        <span className="text-xs text-muted">
          {t(
            'Откройте карточку комплекса, чтобы узнать об удобствах и посмотреть предложения.',
            'Open a residence to explore facilities and available offers'
          )}
        </span>
      </div>

      {directoryRows.length>0 &&
        <BangGuide destinationId={destinationId} section="homes" query={query} district={districtFilter} kind={classFilter}/>}
      {/* Empty State */}
      {filteredProjects.length === 0 ? directoryRows.length ? null : (
        <div className="bg-white border border-dashed border-ink/[0.15] rounded-2xl p-3 sm:p-8 text-center space-y-3">
          <Building2 className="w-8 h-8 text-subtle mx-auto" />
          <p className="text-sm font-medium text-ink">
            {t(
              `${destinationName} — комплексов с такими параметрами нет. Попробуйте снять часть фильтров.`,
              `No residential projects match your current filters in ${destinationName}.`
            )}
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="px-4 py-2 bg-brand hover:bg-brand-hover text-white text-xs font-semibold rounded-xl cursor-pointer"
          >
            {t('Показать все проекты', 'Show All Projects')}
          </button>
          <Discover initial="homes"/>

        </div>
      ) : layoutMode === 'split' ? (
        /* Split Map + List View */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {filteredProjects.map((proj) => renderProjectCard(proj, true))}
          </div>
          <div className="lg:col-span-6 lg:sticky lg:top-24 space-y-3">
            <ProjectInteractiveMap
              mode="directory"
              destinationId={destinationId}
              projects={matchingProjects}
              selectedProjectId={selectedMapProjectId}
              hoveredProjectId={hoveredProjectId}
              onSelectProject={setSelectedMapProjectId}
              onOpenProject={onOpenProject}
              heightClassName="h-[540px]"
              tone="light"
            />
            <p className="text-xs text-muted flex items-center justify-between px-1">
              <span>
                {t(
                  'Выберите метку на карте, чтобы посмотреть комплекс и доступные квартиры.',
                  'Click any project marker to preview rates, distance to beach, and open available units.'
                )}
              </span>
            </p>
          </div>
        </div>
      ) : (
        /* Full 3-Column Architectural Grid */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredProjects.map((proj) => renderProjectCard(proj, false))}
        </div>
      )}
    </div>
  );
}
