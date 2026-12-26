import { Discover } from './Discover';
import React from 'react';
import {
  ArrowRight,
  BedDouble,
  Briefcase,
  Calendar,
  Compass,
  LifeBuoy,
  MapPin,
  Sailboat,
  TrendingUp,
} from 'lucide-react';
import { useLanguage } from '../i18n';
import { useCurrency } from '../currency';
import { enumLabel } from '../utils/enumLabels';
import { resolveListingImage } from '../assets/media';
import {
  GROUP_ORDER,
  type DailySearchHit,
  type MarketGroup,
  type SearchHit,
} from '../utils/federatedSearch';
import type { ParsedSearchIntent } from '../domain/searchIntent';
import { marketNames, salesName } from '../domain/marketCopy';

const GROUP_META: Record<MarketGroup, { ru: string; en: string; icon: typeof BedDouble }> = {
  rentals: { ...marketNames.stays, icon: BedDouble },
  experiences: { ...marketNames.experiences, icon: Sailboat },
  services: { ...marketNames.services, icon: Briefcase },
  situations: { ...marketNames.situations, icon: LifeBuoy },
  buy: { ...salesName, icon: TrendingUp },
};

const UNIT: Record<NonNullable<SearchHit['priceUnit']>, [string, string]> = {
  night: ['/ночь', '/night'],
  month: ['/мес', '/month'],
  day: ['/день', '/day'],
  item: ['', ''],
  total: ['', ''],
};

interface Props {
  browse?: boolean;
  query: string;
  groups: Record<MarketGroup, SearchHit[]>;
  totals: Record<MarketGroup, number>;
  events?: DailySearchHit[];
  places?: DailySearchHit[];
  intent?: ParsedSearchIntent | null;
  onOpenHit: (hit: SearchHit) => void;
  onSeeAll: (group: MarketGroup) => void;
  onApplyIntent?: (intent: ParsedSearchIntent) => void;
  onOpenEvents?: () => void;
}

/** Instant results across events, places, experiences, services, real estate and island life. */
export default function FederatedResults({
  browse,
  query,
  groups,
  totals,
  events = [],
  places = [],
  intent,
  onOpenHit,
  onSeeAll,
  onApplyIntent,
  onOpenEvents,
}: Props) {
  const { t, lang } = useLanguage();
  const { formatPrice } = useCurrency();
  const visible = GROUP_ORDER.filter((g) => totals[g] > 0);
  const total = visible.reduce((n, g) => n + totals[g], 0) + events.length + places.length;

  if (!browse && query.trim().length < 2) return null;
  if (browse && !total && !intent?.confident) {
    return <p className="py-3 text-sm">{t('Предложений не найдено', 'No matching offers')}</p>;
  }
  if (total === 0 && !intent?.confident) {
    return (
      <div className="mt-2 rounded-card bg-white border border-line px-5 py-4 text-sm text-muted">
        {t(
          `По запросу «${query}» ничего не нашли. Укажите другой район, дату или название услуги.`,
          `Nothing matches “${query}”. Try another district, date or service name.`,
        )}
        <Discover initial="homes" />
      </div>
    );
  }

  return (
    <div
      aria-live="polite"
      className="mt-2 rounded-card bg-white border border-line shadow-[0_8px_30px_rgba(20,23,26,0.08)] p-3 sm:p-4 space-y-3"
    >
      {intent?.confident && onApplyIntent && (
        <div
          data-search-intent={intent.target}
          className="flex flex-wrap items-center justify-between gap-2 rounded-ctl border border-line bg-cream px-3 py-2"
        >
          <span className="inline-flex items-center gap-2 text-sm font-medium text-ink">
            <Compass className="w-4 h-4 text-brand shrink-0" strokeWidth={1.75} aria-hidden />
            {t(intent.labelRu, intent.labelEn)}
          </span>
          <button
            type="button"
            onClick={() => onApplyIntent(intent)}
            className="inline-flex min-h-9 items-center gap-1 rounded-ctl bg-brand px-3 text-xs font-semibold text-white hover:bg-brand-hover cursor-pointer"
          >
            {t('Открыть подборку', 'Open section')}
            <ArrowRight className="w-3.5 h-3.5" aria-hidden />
          </button>
        </div>
      )}

      {total > 0 && (
        <div className="text-eyebrow text-muted px-1">
          {t(`Найдено: ${total}`, `Found across the platform: ${total}`)}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {events.length > 0 && (
          <section data-result-group="events" className="min-w-0 rounded-card border border-ink/[0.06] bg-mist p-2.5">
            <header className="flex flex-wrap items-center justify-between px-1 pb-1.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
                <Calendar className="w-3.5 h-3.5 text-brand" strokeWidth={1.75} />
                {t('События и афиша', 'Events & agenda')}
                <span className="text-subtle font-mono tabular-nums">{events.length}</span>
              </span>
              {onOpenEvents && (
                <button
                  type="button"
                  onClick={onOpenEvents}
                  className="inline-flex items-center gap-0.5 text-xs font-semibold text-brand hover:underline cursor-pointer"
                >
                  {t('Все', 'See all')} <ArrowRight className="w-3 h-3" />
                </button>
              )}
            </header>
            <ul className="space-y-1">
              {events.map((hit) => (
                <li key={`ev_${hit.id}`}>
                  <a
                    href={hit.href}
                    className="w-full grid grid-cols-[40px_minmax(0,1fr)] items-center gap-x-2.5 rounded-ctl px-1.5 py-1.5 hover:bg-white text-left"
                  >
                    {hit.image ? (
                      <img src={hit.image} alt="" loading="lazy" className="w-10 h-10 rounded-ctl object-cover shrink-0" />
                    ) : (
                      <span className="w-10 h-10 rounded-ctl bg-white border border-ink/[0.06] flex items-center justify-center shrink-0">
                        <Calendar className="w-4 h-4 text-brand" strokeWidth={1.5} />
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-ink break-words line-clamp-2">{hit.title}</span>
                      <span className="block text-xs text-muted truncate">
                        {[hit.subtitle, hit.isFree ? t('Бесплатно', 'Free') : ''].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}

        {places.length > 0 && (
          <section data-result-group="places" className="min-w-0 rounded-card border border-ink/[0.06] bg-mist p-2.5">
            <header className="flex flex-wrap items-center justify-between px-1 pb-1.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
                <MapPin className="w-3.5 h-3.5 text-brand" strokeWidth={1.75} />
                {t('Места и маршруты', 'Places & guides')}
                <span className="text-subtle font-mono tabular-nums">{places.length}</span>
              </span>
            </header>
            <ul className="space-y-1">
              {places.map((hit) => (
                <li key={`pl_${hit.id}`}>
                  <a
                    href={hit.href}
                    className="w-full grid grid-cols-[40px_minmax(0,1fr)] items-center gap-x-2.5 rounded-ctl px-1.5 py-1.5 hover:bg-white text-left"
                  >
                    {hit.image ? (
                      <img src={hit.image} alt="" loading="lazy" className="w-10 h-10 rounded-ctl object-cover shrink-0" />
                    ) : (
                      <span className="w-10 h-10 rounded-ctl bg-white border border-ink/[0.06] flex items-center justify-center shrink-0">
                        <MapPin className="w-4 h-4 text-brand" strokeWidth={1.5} />
                      </span>
                    )}
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-ink break-words line-clamp-2">{hit.title}</span>
                      <span className="block text-xs text-muted truncate">{hit.subtitle}</span>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}

        {visible.map((g) => {
          const meta = GROUP_META[g];
          const Icon = meta.icon;
          return (
            <section key={g} data-result-group={g} className="min-w-0 rounded-card border border-ink/[0.06] bg-mist p-2.5">
              <header className="flex flex-wrap items-center justify-between px-1 pb-1.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
                  <Icon className="w-3.5 h-3.5 text-brand" strokeWidth={1.75} />
                  {t(meta.ru, meta.en)}
                  <span className="text-subtle font-mono tabular-nums">{totals[g]}</span>
                </span>
                <button
                  type="button"
                  onClick={() => onSeeAll(g)}
                  className="inline-flex items-center gap-0.5 text-xs font-semibold text-brand hover:underline cursor-pointer"
                >
                  {t('Все', 'See all')} <ArrowRight className="w-3 h-3" />
                </button>
              </header>
              <ul className="space-y-1">
                {groups[g].map((hit) => (
                  <li key={`${g}_${hit.id}`}>
                    <button
                      type="button"
                      onClick={() => onOpenHit(hit)}
                      className="w-full grid grid-cols-[40px_minmax(0,1fr)] items-center gap-x-2.5 rounded-ctl px-1.5 py-1.5 hover:bg-white text-left cursor-pointer"
                    >
                      {hit.group !== 'services' && hit.group !== 'situations' ? (
                        <img
                          src={resolveListingImage(hit.image?.replace(/^local:\/\//, '') || hit.id, hit.subtitle.split(' · ')[0])}
                          alt=""
                          loading="lazy"
                          className="w-10 h-10 rounded-ctl object-cover shrink-0"
                        />
                      ) : (
                        <span className="w-10 h-10 rounded-ctl bg-white border border-ink/[0.06] flex items-center justify-center shrink-0">
                          <Icon className="w-4 h-4 text-brand" strokeWidth={1.5} />
                        </span>
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium text-ink break-words line-clamp-2">{hit.title}</span>
                        <span className="block text-xs text-muted truncate">
                          {g === 'services'
                            ? enumLabel(hit.subtitle, t)
                            : hit.subtitle
                                .split(' · ')
                                .map((part, i) => (i === 0 ? part : enumLabel(part, t)))
                                .join(' · ')}
                        </span>
                      </span>
                      {hit.priceUsd ? (
                        <span className="col-start-2 text-xs font-semibold text-brand tabular-nums break-words">
                          {hit.priceUnit === 'item' ? t('от ', 'from ') : ''}
                          {formatPrice(hit.priceUsd)}
                          {hit.priceUnit ? UNIT[hit.priceUnit][lang === 'ru' ? 0 : 1] : ''}
                        </span>
                      ) : null}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}
