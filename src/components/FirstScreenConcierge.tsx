import React, { useMemo, useState } from 'react';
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
}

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
  const [marketMode, setMarketMode] = useState<'all' | 'rent' | 'buy' | 'experiences' | 'services'>('all');
  const federated = useMemo(
    () =>
      searchSources
        ? federatedSearch(query, searchSources, { destinationId: destId, isRu: lang === 'ru' })
        : null,
    [query, searchSources, destId, lang]
  );

  const resolvedStaffLabel =
    staffCountLabel || t('40+ специалистов на месте', '40+ specialists on site');

  const curatedDistricts = (activeDestination?.neighborhoods || []).map((n) => n.name);

  const handleSubmitSearch = (e: React.FormEvent) => {
    e.preventDefault();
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

  const ecosystemPillars: Array<{
    icon: React.FC<{ className?: string; strokeWidth?: number }>;
    title: string;
    subtitle: string;
    cta: string;
    onClick: () => void;
    tone?: 'default' | 'danger';
  }> = [
    {
      icon: Building2,
      title: resolvedStaffLabel,
      subtitle: t(
        'Эскроу-защита оплаты и проверенные календари с SLA до 4 ч',
        'Escrow hold protection & verified calendars with 4h partner SLA'
      ),
      cta: t('Найти жильё', 'Browse Homes'),
      onClick: () => {
        const catalogEl = document.getElementById('marketplace-catalog');
        if (catalogEl) catalogEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      },
    },
    {
      icon: Compass,
      title: t('Персональный план жизни', '1-Min Relocation Plan'),
      subtitle: t(
        'Виза, жильё, авто, школа и страховка под ваш сценарий за минуту',
        'Match visa, home, car, school & healthcare to your stay length'
      ),
      cta: t('Пройти подбор', 'Start Match'),
      onClick: onOpenQuiz,
    },
    {
      icon: ShieldCheck,
      title: t('Быт, трансферы и яхты', 'On-Island Care & Fleet'),
      subtitle: t(
        'Объединяйте жильё, авто и яхту в один маршрут со скидкой −5%',
        'Bundle stay, transfer & yacht in one trip checkout for 5% off'
      ),
      cta: t('Смотреть сервисы', 'Explore Services'),
      onClick: () => onNavigateAction({ tab: 'services' }),
    },
    {
      icon: Headphones,
      title: t('24/7 Медицина и SOS', '24/7 Emergency SOS'),
      subtitle: t(
        'Прямая связь с дежурным координатором, врачами и юристами на месте',
        'Instant callback from medical, legal & villa crisis responders'
      ),
      cta: t('Открыть линию SOS', 'Emergency Line'),
      onClick: onOpenSos,
      tone: 'danger',
    },
  ];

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
              <span className="text-[#A57A22]">{resolvedStaffLabel}</span>
              <span className="text-white/40 hidden sm:inline" aria-hidden="true">
                ·
              </span>
              <span className="text-white/75 hidden sm:inline">
                {t('Эскроу-защита и поддержка 24/7', 'Escrow Protection & 24/7 Concierge')}
              </span>
            </div>

            <h1 className="text-display text-white">
              {lang === 'ru' ? (
                <>
                  Ваш дом, сервис и{' '}
                  <em className="font-editorial italic font-semibold text-[#A57A22]">
                    спокойствие
                  </em>{' '}
                  за рубежом — со своей командой на месте
                </>
              ) : (
                <>
                  Your home, local care, and{' '}
                  <em className="font-editorial italic font-semibold text-[#A57A22]">
                    peace of mind
                  </em>{' '}
                  abroad — backed by our on-island team
                </>
              )}
            </h1>

            <p className="text-sm sm:text-base text-white/85 max-w-2xl leading-relaxed">
              {t(
                'Проверенные виллы и комплексы, аренда авто, яхты, юристы и поддержка 24/7 в одной управляемой экосистеме.',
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
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setMarketMode(tab.id)}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      marketMode === tab.id
                        ? 'bg-[#0F4C4C] text-white'
                        : 'text-[#5E666E] hover:text-[#14171A] hover:bg-[#FAF8F4]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={onOpenQuiz}
                className="hidden sm:inline-flex items-center gap-1 text-xs font-semibold text-[#A57A22] hover:text-[#0F4C4C] transition-colors cursor-pointer whitespace-nowrap"
              >
                <span>{t('Подобрать всё за 1 минуту', '1-Min Relocation Match')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-2 items-center pt-1 border-t border-[#14171A]/[0.06]">
              {/* 1. Destination + Google Places Autocomplete */}
              <div className="xl:col-span-5 flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-[#FAF8F4] transition-colors">
                <MapPin className="w-4 h-4 text-[#0F4C4C] shrink-0" strokeWidth={1.75} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 mb-0.5">
                    <label
                      htmlFor="hero-search-query"
                      className="text-[11px] font-semibold text-[#5E666E] block"
                    >
                      {t('Локация, район или место (Google Maps)', 'District, hotel, or address (Google Maps)')}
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
                    placeholder={`${districtPlaceholders}...`}
                    inputClassName="w-full bg-transparent text-sm font-medium text-[#14171A] placeholder:text-[#8A929A] outline-none pr-7"
                  />
                </div>
              </div>

              {/* 2. Dates */}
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

              {/* 3. Guests */}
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

              {/* 4. Submit CTA */}
              <div className="xl:col-span-2 flex items-center justify-end pl-1">
                <button
                  type="submit"
                  className="w-full px-5 py-3.5 bg-[#0F4C4C] hover:bg-[#0B3A3A] active:translate-y-px text-white text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap shadow-sm"
                >
                  <Search className="w-4 h-4" strokeWidth={2} />
                  <span>{t('Найти', 'Search')}</span>
                </button>
              </div>
            </div>
          </form>
          {marketMode === 'all' && federated && (
            <FederatedResults
              query={query}
              groups={federated.groups}
              totals={federated.totals}
              onOpenHit={(hit) => onOpenSearchHit?.(hit, query)}
              onSeeAll={(group) => onSeeAllInGroup?.(group, query)}
            />
          )}
        </div>
      </div>

      {/* UNIFIED 4-COLUMN PLATFORM GUARANTEE & QUICK ACTION BAND */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {ecosystemPillars.map((pillar) => {
          const Icon = pillar.icon;
          const isDanger = pillar.tone === 'danger';
          return (
            <button
              key={pillar.title}
              type="button"
              onClick={pillar.onClick}
              className={`text-left rounded-2xl px-4 py-3.5 border transition-all cursor-pointer group flex flex-col justify-between gap-2.5 ${
                isDanger
                  ? 'bg-[#FFF5F5] border-[#C53030]/20 hover:border-[#C53030]/50'
                  : 'bg-[#F2EFE9]/90 border-[#14171A]/[0.07] hover:bg-white hover:border-[#0F4C4C]/35 hover:shadow-xs'
              }`}
            >
              <div className="flex items-start gap-3">
                <div
                  className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
                    isDanger
                      ? 'bg-white border-[#C53030]/20 text-[#C53030]'
                      : 'bg-white border-[#14171A]/[0.07] text-[#0F4C4C]'
                  }`}
                >
                  <Icon className="w-4 h-4" strokeWidth={1.65} />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#14171A] leading-snug">
                    {pillar.title}
                  </div>
                  <div className="text-[11px] text-[#5E666E] leading-snug mt-0.5 line-clamp-2">
                    {pillar.subtitle}
                  </div>
                </div>
              </div>
              <div
                className={`text-[11px] font-semibold inline-flex items-center gap-1 ${
                  isDanger
                    ? 'text-[#C53030]'
                    : 'text-[#0F4C4C] group-hover:translate-x-0.5 transition-transform'
                }`}
              >
                {isDanger && <AlertTriangle className="w-3 h-3" />}
                <span>{pillar.cta}</span>
                <ArrowRight className="w-3 h-3" />
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
