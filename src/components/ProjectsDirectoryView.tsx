import {BangGuide} from './BangGuide';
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
import { enrichProjectWithDefaults } from '../data/seedCatalog';
import { resolvePropertyGallery } from '../assets/media';
import PropertyMedia from './PropertyMedia';
import ProjectInteractiveMap from './ProjectInteractiveMap';
import GooglePlacesSearchInput from './GooglePlacesSearchInput';
import { InstantPriceConverter } from './CurrencyConverterWidget';
import { AppLang, matchesBilingualQuery, useLanguage } from '../i18n';
import { handoverLabel } from '../utils/enumLabels';
import { useCurrency } from '../currency';
import { getPropertyDisplayCode } from '../utils/contactRouting';

interface ProjectsDirectoryViewProps {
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
    serviced_apartment: { ru: 'Апарт-резиденция', en: 'Serviced Residence' },
    townhouse: { ru: 'Таунхаусы', en: 'Townhouse' },
    land: { ru: 'Участки', en: 'Land' },
  };
  return map[cls][lang];
}

export default function ProjectsDirectoryView({
  complexes,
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

  const [query, setQuery] = useState('');
  const [districtFilter, setDistrictFilter] = useState('all');
  const [classFilter, setClassFilter] = useState<'all' | PropertyClass>('all');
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
        .filter((c) => c.destinationId === destinationId)
        .map((c) => enrichProjectWithDefaults(c)),
    [complexes, destinationId]
  );

  const districts = useMemo(() => {
    const set = new Set<string>();
    enrichedProjects.forEach((p) => {
      if (p.area) set.add(p.area);
    });
    return Array.from(set);
  }, [enrichedProjects]);

  const filteredProjects = useMemo(() => {
    return enrichedProjects.filter((proj) => {
      if (query.trim()) {
        const code = getPropertyDisplayCode(proj);
        const hay = `${code} ${proj.id} ${proj.title} ${proj.area} ${proj.address || ''} ${proj.developerOrBrand || ''} ${proj.description} ${proj.amenities.join(' ')}`;
        if (!matchesBilingualQuery(hay, query)) return false;
      }

      if (districtFilter !== 'all' && proj.area !== districtFilter) return false;
      if (classFilter !== 'all' && proj.propertyClass !== classFilter) return false;
      if (dealFilter !== 'all' && !proj.dealModes.includes(dealFilter)) return false;

      if (minBeds !== 'any') {
        const hasMatchingUnit = proj.unitSummaries.some((u) =>
          minBeds === 3 ? u.bedrooms >= 3 : u.bedrooms === minBeds
        );
        if (!hasMatchingUnit) return false;
      }

      if (maxMonthlyUsd > 0) {
        const monthlyPrices = proj.unitSummaries
          .map((u) => u.pricePerMonth)
          .filter((p) => p > 0);
        const lowestMonthly =
          monthlyPrices.length > 0 ? Math.min(...monthlyPrices) : proj.minPricePerMonth;
        if (lowestMonthly <= 0 || lowestMonthly > maxMonthlyUsd) return false;
      }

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

  const totalUnitsAcrossFiltered = useMemo(
    () =>
      filteredProjects.reduce(
        (sum, p) =>
          sum + p.unitSummaries.reduce((uSum, u) => uSum + Math.max(1, u.availableCount || 0), 0),
        0
      ),
    [filteredProjects]
  );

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
    setClassFilter('all');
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
    const availableCount = proj.unitSummaries.reduce(
      (sum, u) => sum + Math.max(0, u.availableCount || 0),
      0
    );
    const isHighlighted =
      proj.id === selectedMapProjectId || proj.id === hoveredProjectId;

    return (
      <article
        key={proj.id}
        onMouseEnter={() => setHoveredProjectId(proj.id)}
        onMouseLeave={() => setHoveredProjectId((curr) => (curr === proj.id ? null : curr))}
        onClick={() => onOpenProject(proj.id)}
        className={`group cursor-pointer rounded-2xl bg-white border transition-all flex flex-col justify-between overflow-visible ${
          isHighlighted
            ? 'border-[#0F4C4C] shadow-[0_10px_28px_rgba(15,76,76,0.14)]'
            : 'border-[#14171A]/[0.08] shadow-[0_2px_12px_rgba(20,23,26,0.03)] hover:border-[#0F4C4C]/35 hover:shadow-[0_10px_24px_rgba(20,23,26,0.07)]'
        }`}
      >
        <div>
          <div className="aspect-[16/10] w-full bg-[#F2EFE9] relative overflow-hidden rounded-t-2xl">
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
              <span className="px-2.5 py-1 rounded-lg bg-white/92 backdrop-blur-sm border border-white/60 text-[11px] font-semibold text-[#14171A] shadow-xs">
                {getProjectClassLabel(proj.propertyClass, lang)}
              </span>
            </div>

            {/* Top Right: Video icon + Edit + Save */}
            <div className="absolute top-3 right-3 flex items-center gap-1.5">
              {proj.videoTours && proj.videoTours.length > 0 && (
                <span
                  title={t('Есть видеообзор', 'Includes video walkthrough')}
                  className="px-2 py-1 rounded-lg bg-white/92 border border-white/60 text-[11px] font-semibold text-[#0F4C4C] inline-flex items-center gap-1 shadow-xs"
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
                  className="px-2 py-1 rounded-lg bg-white/92 hover:bg-[#0F4C4C] text-[#14171A] hover:text-white border border-white/60 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer shadow-xs"
                >
                  <Edit3 className="w-3 h-3" />
                  <span>{t('Изм.', 'Edit')}</span>
                </button>
              )}

              {onToggleSave && (
                <button
                  type="button"
                  aria-label={t('Сохранить проект', 'Save project')}
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleSave(proj.id);
                  }}
                  className="w-7 h-7 rounded-full bg-white/90 hover:bg-white flex items-center justify-center cursor-pointer shadow-xs"
                >
                  <Heart
                    className={`w-3.5 h-3.5 ${
                      isSaved ? 'fill-rose-500 text-rose-500' : 'text-[#14171A] hover:text-rose-500'
                    }`}
                  />
                </button>
              )}
            </div>

            {/* Bottom Media Overlay: Live Available Units */}
            <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-[11px]">
              <span className="text-white font-medium inline-flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-[#E5B84B]" />
                <span className="font-mono tabular-nums">
                  {t(
                    `Свободно: ${availableCount} · планировок: ${proj.unitSummaries.length}`,
                    `${availableCount} units available (${proj.unitSummaries.length} plans)`
                  )}
                </span>
              </span>
              <span className="inline-flex items-center gap-1 text-white font-semibold tabular-nums">
                <Star className="w-3.5 h-3.5 fill-[#C89B3C] text-[#C89B3C]" />
                {proj.rating.toFixed(2)}
              </span>
            </div>
          </div>

          <div className="p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs text-[#5E666E]">
              <span className="inline-flex items-center gap-1 truncate">
                <MapPin className="w-3.5 h-3.5 text-[#0F4C4C] shrink-0" />
                <span className="truncate font-medium">{proj.area}</span>
              </span>
              <span className="font-mono text-[10px] font-semibold text-[#A57A22] shrink-0">
                {getPropertyDisplayCode(proj)}
              </span>
            </div>

            <div>
              <h3 className="text-card text-[#14171A] group-hover:text-[#0F4C4C] transition-colors line-clamp-1">
                {proj.title}
              </h3>
              {proj.developerOrBrand && (
                <p className="text-[11px] text-[#5E666E] mt-0.5 truncate">
                  {proj.developerOrBrand}
                  {proj.projectSpecs?.yearBuilt || proj.completionQuarter
                    ? ` · ${proj.projectSpecs?.yearBuilt || handoverLabel(proj.completionQuarter || '', t)}`
                    : ''}
                </p>
              )}
            </div>

            {/* Key Distance Strip */}
            <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
              {beachDist ? (
                <div className="bg-[#FAF8F4] border border-[#14171A]/[0.08] rounded-lg px-2.5 py-1.5 flex items-center gap-1.5 text-[#424950] min-w-0">
                  <Waves className="w-3.5 h-3.5 text-[#0F4C4C] shrink-0" />
                  <span className="font-mono tabular-nums truncate">
                    {beachDist.distanceKm} {t('км', 'km')} ·{' '}
                    {beachDist.walkMinutes
                      ? `${beachDist.walkMinutes} ${t('м пеш.', 'm walk')}`
                      : `${beachDist.driveMinutes} ${t('мин', 'min')}`}
                  </span>
                </div>
              ) : (
                <div className="bg-[#FAF8F4] border border-[#14171A]/[0.08] rounded-lg px-2.5 py-1.5 flex items-center gap-1.5 text-[#424950] min-w-0">
                  <Building2 className="w-3.5 h-3.5 text-[#A57A22] shrink-0" />
                  <span className="font-mono tabular-nums truncate">
                    {proj.projectSpecs?.totalUnits || 40} {t('квартир', 'units')}
                  </span>
                </div>
              )}

              {airportDist ? (
                <div className="bg-[#FAF8F4] border border-[#14171A]/[0.08] rounded-lg px-2.5 py-1.5 flex items-center gap-1.5 text-[#424950] min-w-0">
                  <Plane className="w-3.5 h-3.5 text-[#0F4C4C] shrink-0" />
                  <span className="font-mono tabular-nums truncate">
                    {airportDist.driveMinutes} {t('мин аэроп.', 'min airport')}
                  </span>
                </div>
              ) : (
                <div className="bg-[#FAF8F4] border border-[#14171A]/[0.08] rounded-lg px-2.5 py-1.5 flex items-center gap-1.5 text-[#424950] min-w-0">
                  <Building2 className="w-3.5 h-3.5 text-[#A57A22] shrink-0" />
                  <span className="truncate">{proj.area}</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer: Pricing in 4 Currencies + Open Project CTA */}
        <div className="px-4 pb-4 pt-3 border-t border-[#14171A]/[0.06] flex items-end justify-between gap-2">
          <div>
            {proj.minPricePerMonth > 0 ? (
              <InstantPriceConverter
                usdAmount={proj.minPricePerMonth}
                prefix={t('от ', 'from ')}
                suffix={t('/ мес', '/ mo')}
                secondaryUsdAmount={proj.minPricePerNight > 0 ? proj.minPricePerNight : undefined}
                secondarySuffix={t(' / ночь', ' / night')}
                compact
                tone="light"
                priceClassName="font-display font-bold text-base text-[#14171A] font-mono tabular-nums"
              />
            ) : (
              <InstantPriceConverter
                usdAmount={proj.minSalePrice}
                prefix={t('от ', 'from ')}
                compact
                tone="light"
                priceClassName="font-display font-bold text-base text-[#14171A] font-mono tabular-nums"
              />
            )}
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenProject(proj.id);
            }}
            className="px-3 py-1.5 rounded-xl bg-[#0F4C4C]/10 hover:bg-[#0F4C4C] text-[#0F4C4C] hover:text-white border border-[#0F4C4C]/25 text-xs font-semibold inline-flex items-center gap-1 transition-colors shrink-0 cursor-pointer"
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
      {/* Directory Filter Bar */}
      <div className="bg-white border border-[#14171A]/[0.08] rounded-2xl p-4 space-y-4 shadow-[0_2px_14px_rgba(20,23,26,0.03)]">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          {/* Search with Google Places */}
          <div className="md:col-span-4">
            <GooglePlacesSearchInput
              destinationId={destinationId}
              value={query}
              onChange={setQuery}
              onSelectPlace={(place) => setQuery(place.area || place.name)}
              curatedAreas={districts}
              leadingIcon="search"
              tone="light"
              placeholder={t(
                'ЖК, район, адрес или номер (OSA-PKT…)',
                'Project, district, address, or ID...'
              )}
              inputClassName="w-full pl-8 pr-8 py-2.5 bg-[#FAF8F4] border border-[#14171A]/[0.12] focus:border-[#0F4C4C] rounded-xl text-xs text-[#14171A] placeholder-[#8A929A] outline-none"
            />
          </div>

          {/* District */}
          <div className="md:col-span-2">
            <select
              value={districtFilter}
              onChange={(e) => setDistrictFilter(e.target.value)}
              className="w-full px-3 py-2.5 bg-[#FAF8F4] border border-[#14171A]/[0.12] rounded-xl text-xs text-[#14171A]"
            >
              <option value="all">{t('Все районы', 'All districts')}</option>
              {districts.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>

          {/* Class */}
          <div className="md:col-span-2">
            <select
              value={classFilter}
              onChange={(e) => setClassFilter(e.target.value as 'all' | PropertyClass)}
              className="w-full px-3 py-2.5 bg-[#FAF8F4] border border-[#14171A]/[0.12] rounded-xl text-xs text-[#14171A]"
            >
              <option value="all">{t('Все типы комплексов', 'All project types')}</option>
              <option value="condo">{t('Кондоминиумы', 'Condominiums')}</option>
              <option value="resort">{t('Курортные комплексы', 'Resorts')}</option>
              <option value="villa">{t('Посёлки вилл', 'Villa Estates')}</option>
              <option value="hotel">{t('Отели и резиденции', 'Hotels')}</option>
              <option value="serviced_apartment">{t('Апарт-комплексы', 'Serviced Suites')}</option>
            </select>
          </div>

          {/* Deal Mode */}
          <div className="md:col-span-2">
            <select
              value={dealFilter}
              onChange={(e) => setDealFilter(e.target.value as 'all' | DealMode)}
              className="w-full px-3 py-2.5 bg-[#FAF8F4] border border-[#14171A]/[0.12] rounded-xl text-xs text-[#14171A]"
            >
              <option value="all">{t('Любой формат сделки', 'Any deal mode')}</option>
              <option value="rent_long">{t('Долгосрочная аренда', 'Monthly Lease')}</option>
              <option value="rent_short">{t('Посуточная аренда', 'Short Stay')}</option>
              <option value="buy_new">{t('Покупка: новостройки', 'Buy: New Build')}</option>
              <option value="buy_resale">{t('Покупка: готовое жильё', 'Buy: Resale')}</option>
            </select>
          </div>

          {/* Max Monthly Budget */}
          <div className="md:col-span-2">
            <select
              value={maxMonthlyUsd}
              onChange={(e) => setMaxMonthlyUsd(Number(e.target.value))}
              className="w-full px-3 py-2.5 bg-[#FAF8F4] border border-[#14171A]/[0.12] rounded-xl text-xs text-[#14171A]"
            >
              <option value={0}>
                {t(`Бюджет / мес (${currency})`, `Monthly budget (${currency})`)}
              </option>
              <option value={2500}>{t(`До ${formatPrice(2500)}`, `Up to ${formatPrice(2500)}`)}</option>
              <option value={4500}>{t(`До ${formatPrice(4500)}`, `Up to ${formatPrice(4500)}`)}</option>
              <option value={7500}>{t(`До ${formatPrice(7500)}`, `Up to ${formatPrice(7500)}`)}</option>
            </select>
          </div>
        </div>

        {/* Second Row: Bedrooms + Lifestyle Toggles + View Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#14171A]/[0.06] text-xs">
          <div className="flex flex-wrap items-center gap-2">
            {/* Bedrooms */}
            <div className="inline-flex items-center bg-[#F2EFE9] border border-[#14171A]/[0.08] rounded-xl p-0.5">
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
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                    minBeds === b.id
                      ? 'bg-[#0F4C4C] text-white font-semibold shadow-xs'
                      : 'text-[#5E666E] hover:text-[#14171A]'
                  }`}
                >
                  {b.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setWalkToBeachOnly((v) => !v)}
              className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                walkToBeachOnly
                  ? 'border-[#0F4C4C] bg-[#0F4C4C]/10 text-[#0F4C4C] font-semibold'
                  : 'border-[#14171A]/[0.1] bg-[#FAF8F4] text-[#5E666E] hover:text-[#14171A]'
              }`}
            >
              <Footprints className="w-3.5 h-3.5" />
              <span>{t('Пешком до пляжа (≤1 км)', 'Walk to Beach (≤1 km)')}</span>
            </button>

            <button
              type="button"
              onClick={() => setPetFriendlyOnly((v) => !v)}
              className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                petFriendlyOnly
                  ? 'border-[#0F4C4C] bg-[#0F4C4C]/10 text-[#0F4C4C] font-semibold'
                  : 'border-[#14171A]/[0.1] bg-[#FAF8F4] text-[#5E666E] hover:text-[#14171A]'
              }`}
            >
              <PawPrint className="w-3.5 h-3.5" />
              <span>{t('Можно с питомцами', 'Pet-Friendly')}</span>
            </button>

            <button
              type="button"
              onClick={() => setHasVideoOnly((v) => !v)}
              className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                hasVideoOnly
                  ? 'border-[#0F4C4C] bg-[#0F4C4C]/10 text-[#0F4C4C] font-semibold'
                  : 'border-[#14171A]/[0.1] bg-[#FAF8F4] text-[#5E666E] hover:text-[#14171A]'
              }`}
            >
              <Film className="w-3.5 h-3.5" />
              <span>{t('С видеообзором', 'Video Tour')}</span>
            </button>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="text-[#0F4C4C] font-semibold hover:underline text-[11px] ml-1 cursor-pointer"
              >
                {t('Сбросить', 'Reset')}
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <div className="inline-flex bg-[#F2EFE9] border border-[#14171A]/[0.08] rounded-xl p-0.5">
              <button
                type="button"
                onClick={() => setLayoutMode('split')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                  layoutMode === 'split'
                    ? 'bg-[#0F4C4C] text-white font-semibold shadow-xs'
                    : 'text-[#5E666E] hover:text-[#14171A]'
                }`}
              >
                <MapIcon className="w-3.5 h-3.5" />
                <span>{t('Карта и список', 'Map & List')}</span>
              </button>
              <button
                type="button"
                onClick={() => setLayoutMode('grid')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer ${
                  layoutMode === 'grid'
                    ? 'bg-[#0F4C4C] text-white font-semibold shadow-xs'
                    : 'text-[#5E666E] hover:text-[#14171A]'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>{t('Сетка', 'Grid')}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Results Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5E666E]">
        <div className="flex items-center gap-2">
          <span className="text-[#14171A] font-semibold tabular-nums">
            {t(
              `Проектов в ${destinationName}: ${filteredProjects.length}`,
              `${filteredProjects.length} Residential Projects in ${destinationName}`
            )}
          </span>
          <span>·</span>
          <span className="font-mono tabular-nums">
            {t(
              `Свободных квартир для аренды и покупки: ${totalUnitsAcrossFiltered}`,
              `${totalUnitsAcrossFiltered} available units ready to inspect & book`
            )}
          </span>
        </div>
        <span className="text-[11px] text-[#5E666E]">
          {t(
            'Откройте проект, чтобы посмотреть карту, видео, планировки и забронировать квартиру',
            'Open any project to explore distances, video tours, floorplans, and book an individual unit'
          )}
        </span>
      </div>

      {districtFilter==='all' && classFilter==='all' && dealFilter==='all' && minBeds==='any' && !maxMonthlyUsd && !petFriendlyOnly && !walkToBeachOnly && !hasVideoOnly &&
        <BangGuide destinationId={destinationId} section="homes" query={query}/>}
      {/* Empty State */}
      {filteredProjects.length === 0 ? (
        <div className="bg-white border border-dashed border-[#14171A]/[0.15] rounded-2xl p-12 text-center space-y-3">
          <Building2 className="w-8 h-8 text-[#8A929A] mx-auto" />
          <p className="text-sm font-medium text-[#14171A]">
            {t(
              `В локации ${destinationName} нет комплексов с такими параметрами. Попробуйте ослабить фильтры.`,
              `No residential projects match your current filters in ${destinationName}.`
            )}
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="px-4 py-2 bg-[#0F4C4C] hover:bg-[#0B3A3A] text-white text-xs font-semibold rounded-xl cursor-pointer"
          >
            {t('Показать все проекты', 'Show All Projects')}
          </button>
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
              projects={filteredProjects}
              selectedProjectId={selectedMapProjectId}
              hoveredProjectId={hoveredProjectId}
              onSelectProject={setSelectedMapProjectId}
              onOpenProject={onOpenProject}
              heightClassName="h-[540px]"
              tone="light"
            />
            <p className="text-[11px] text-[#5E666E] flex items-center justify-between px-1">
              <span>
                {t(
                  'Нажмите на метку на карте, чтобы увидеть проект и свободные квартиры.',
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
