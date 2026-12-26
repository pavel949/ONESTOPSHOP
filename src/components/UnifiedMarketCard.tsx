import React from 'react';
import { Heart, Star } from 'lucide-react';
import { useLanguage } from '../i18n';

/**
 * Shared grid & card anatomy for all four myUNO marketplaces
 * (Stays, Buy, Experiences, Services) per design-and-voice.md §2.6 / §7.6.
 */
export const MARKET_GRID_CLASS =
  'grid grid-cols-[repeat(auto-fill,minmax(min(100%,300px),1fr))] gap-4 lg:gap-6 items-stretch';

export const MARKET_CARD_CLASS =
  'group relative flex flex-col h-full min-w-0 rounded-card bg-field border border-line overflow-hidden shadow-card hover:shadow-raised hover:border-ocean/50 transition-all duration-200';

export const MARKET_CHIP_CLASS =
  'shrink-0 inline-flex items-center justify-center gap-1.5 min-h-11 px-3.5 rounded-full border text-sm font-medium transition-colors cursor-pointer whitespace-nowrap bg-field border-line text-ink hover:border-ocean aria-pressed:bg-brand aria-pressed:border-brand aria-pressed:text-white';

export const MARKET_CTA_CLASS =
  'min-h-11 px-4 rounded-full bg-navy-surface hover:bg-brand-hover text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';

export const MARKET_HEART_CLASS =
  'grid min-h-11 min-w-11 place-items-center rounded-full bg-field/95 hover:bg-field border border-line/60 text-brand shadow-xs transition-transform active:scale-95 cursor-pointer shrink-0';

export function MarketHeartButton({
  saved,
  label,
  onClick,
  className = '',
}: {
  saved: boolean;
  label: string;
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={saved}
      aria-label={label}
      onClick={onClick}
      className={`${MARKET_HEART_CLASS} ${className}`.trim()}
    >
      <Heart
        className={`w-4 h-4 ${saved ? 'fill-danger text-danger' : 'text-ink hover:text-danger'}`}
        strokeWidth={1.75}
      />
    </button>
  );
}

/** Everything a guest may want to read before asking, folded so that the cards stay equal. */
export function CardDetails({children}: {children: React.ReactNode}) {
  const {t} = useLanguage();
  return <details className="text-sm text-body">
    <summary className="min-h-11 cursor-pointer py-3 font-semibold text-brand">{t('Описание и условия', 'Details and terms')}</summary>
    <div className="space-y-2 break-words pb-2">{children}</div>
  </details>;
}

export function UnifiedMarketCard({
  id,
  tabIndex,
  selected,
  dataAttrs,
  onCardClick,
  onMouseEnter,
  onFocus,
  media,
  icon,
  badge,
  heart,
  eyebrow,
  rating,
  title,
  onTitleClick,
  facts,
  price,
  action,
  mediaOverlays,
  squareMedia = false,
  children,
}: {
  key?: React.Key;
  id?: string;
  tabIndex?: number;
  selected?: boolean;
  dataAttrs?: Record<string, string | boolean | undefined>;
  onCardClick?: () => void;
  onMouseEnter?: () => void;
  onFocus?: () => void;
  media?: React.ReactNode;
  /** Paperwork has nothing to photograph: such cards lead with an icon instead of a repeated stock picture. */
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  heart?: React.ReactNode;
  eyebrow?: React.ReactNode;
  rating?: number | string | null;
  title: React.ReactNode;
  onTitleClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  facts?: React.ReactNode;
  price?: React.ReactNode;
  action?: React.ReactNode;
  mediaOverlays?: React.ReactNode;
  /** Homes mix upright and wide photos: a square frame suits both. */
  squareMedia?: boolean;
  /** Only what a guest needs before choosing: free times, a price for the chosen dates. */
  children?: React.ReactNode;
}) {
  const { t } = useLanguage();
  const hasPrice = price !== undefined && price !== null && price !== false;

  return (
    <article
      id={id}
      tabIndex={tabIndex}
      data-offer-card=""
      data-selected={selected ? 'true' : undefined}
      {...dataAttrs}
      onClick={onCardClick}
      onMouseEnter={onMouseEnter}
      onFocus={onFocus}
      className={`${MARKET_CARD_CLASS} ${selected ? 'ring-2 ring-brand' : ''} ${
        onCardClick ? 'cursor-pointer' : ''
      }`}
    >
      <div className={media ? `relative ${squareMedia ? 'aspect-square' : 'aspect-[4/3]'} w-full overflow-hidden bg-brand-50 shrink-0` : "relative min-h-16 w-full shrink-0"}>
        {media ?? <span className="absolute left-4 top-2.5 grid size-11 place-items-center rounded-full bg-ocean-50 text-ocean-ink">{icon}</span>}
        {badge && (
          <span className="pointer-events-none absolute top-2.5 left-2.5 max-w-[calc(100%-4.75rem)] truncate rounded-full bg-white/95 px-2.5 py-1 text-xs font-semibold text-ink border border-line/60">
            {badge}
          </span>
        )}
        {heart && (
          <div className="absolute top-2.5 right-2.5 z-10 flex items-center gap-1.5">
            {heart}
          </div>
        )}
        {media ? mediaOverlays : <div className="absolute inset-y-0 left-14 w-40">{mediaOverlays}</div>}
      </div>

      <div className="flex flex-col flex-1 gap-1.5 p-4 min-w-0">
        {(eyebrow || (rating !== null && rating !== undefined && Number(rating) > 0)) && (
          <div className="flex items-center justify-between gap-2 text-sm text-muted min-w-0">
            <span className="truncate font-medium">{eyebrow}</span>
            {rating !== null && rating !== undefined && Number(rating) > 0 && (
              <span className="inline-flex items-center gap-1 font-semibold text-ink tabular-nums shrink-0">
                <Star className="w-3.5 h-3.5 fill-gold text-gold" aria-hidden="true" />
                {typeof rating === 'number' ? rating.toFixed(1) : rating}
              </span>
            )}
          </div>
        )}

        <h3 className="text-card text-ink line-clamp-2 break-words group-hover:text-brand transition-colors">
          {onTitleClick ? (
            <button
              type="button"
              onClick={onTitleClick}
              className="text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-brand rounded-sm"
            >
              {title}
            </button>
          ) : (
            title
          )}
        </h3>

        {facts && (
          <p className="text-sm text-muted line-clamp-2 break-words min-w-0">{facts}</p>
        )}
        {children && <div className="min-w-0 space-y-2 text-sm">{children}</div>}

        <div className="mt-auto pt-3 border-t border-line-soft flex flex-wrap items-center justify-between gap-2 min-w-0">
          <div className="min-w-[7rem] flex-1 text-base leading-snug font-bold text-ink tabular-nums break-words">
            {hasPrice ? (
              price
            ) : (
              <span className="text-sm font-medium text-muted">
                {t('Цена по запросу', 'Price on request')}
              </span>
            )}
          </div>
          {/* A request form opens under the price and takes the whole width. */}
          {action && <div className="shrink-0 has-[details[open]]:w-full">{action}</div>}
        </div>
      </div>
    </article>
  );
}
