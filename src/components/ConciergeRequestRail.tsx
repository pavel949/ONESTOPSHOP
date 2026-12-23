import React from 'react';
import { ArrowRight, ShoppingBag, Trash2 } from 'lucide-react';
import { useLanguage } from '../i18n';
import { useCurrency } from '../currency';
import { useTripBundle } from '../tripBundle';

interface ConciergeRequestRailProps {
  /** Heading context such as Experiences or Services */
  contextLabel?: string;
  /** 'rail' renders a sticky sidebar card; 'bar' renders a slim inline summary bar above grids */
  layout?: 'rail' | 'bar';
}

/**
 * Sticky Warm Coastal Modern concierge request summary wired live to the
 * shared TripBundle context. Displays selected items, running total, and a
 * direct CTA to open the TripBundleDrawer for request submission.
 */
export const ConciergeRequestRail: React.FC<ConciergeRequestRailProps> = ({
  contextLabel,
  layout = 'rail',
}) => {
  const { t } = useLanguage();
  const { formatPrice } = useCurrency();
  const { items, grossTotalUsd, bundleDiscountPct, removeItem, setDrawerOpen } =
    useTripBundle();

  const estimatedTotalUsd =
    bundleDiscountPct > 0
      ? grossTotalUsd * (1 - bundleDiscountPct / 100)
      : grossTotalUsd;

  if (layout === 'bar') {
    return (
      <aside
        aria-label={t('Сводка запроса консьержу', 'Concierge request summary')}
        className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-line bg-field px-4 py-3 shadow-card"
      >
        <div className="flex min-w-0 items-center gap-3">
          <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-ocean-50 text-ocean-ink">
            <ShoppingBag className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-ink truncate">
              {items.length > 0
                ? t(
                    `В плане поездки: ${items.length}`,
                    `Trip plan: ${items.length} ${items.length === 1 ? 'item' : 'items'}`
                  )
                : contextLabel || t('Консьерж-запрос', 'Concierge request')}
            </p>
            <p className="text-xs text-muted truncate font-mono tabular-nums">
              {items.length > 0
                ? grossTotalUsd > 0
                  ? `${t('Ориентир', 'Est.')} ${formatPrice(estimatedTotalUsd)}${bundleDiscountPct > 0 ? ` (−${bundleDiscountPct}%)` : ''}`
                  : t('Цена по запросу', 'Quote on request')
                : t(
                    'Добавляйте позиции — подтвердим наличие одним сообщением.',
                    'Add items — our Phuket team confirms everything in one request.'
                  )}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="min-h-10 shrink-0 rounded-full bg-navy-surface hover:bg-brand-hover px-4 text-xs font-semibold text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer"
        >
          <span>
            {items.length > 0
              ? t('Отправить запрос', 'Review request')
              : t('Открыть план', 'Open plan')}
          </span>
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </button>
      </aside>
    );
  }

  return (
    <aside
      aria-label={t('Сводка запроса консьержу', 'Concierge request summary')}
      className="rounded-card border border-line bg-field p-5 shadow-card lg:sticky lg:top-28 space-y-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-ocean">
            {contextLabel || t('Консьерж-запрос', 'Concierge request')}
          </p>
          <h2 className="mt-0.5 font-display text-lg font-semibold text-ink">
            {t('Ваш план поездки', 'Your trip plan')}
          </h2>
        </div>
        <span className="inline-flex min-w-7 h-7 items-center justify-center rounded-full bg-ocean-50 px-2 font-mono text-xs font-semibold text-ocean-ink tabular-nums">
          {items.length}
        </span>
      </div>

      {items.length === 0 ? (
        <div className="rounded-ctl bg-mist p-4 text-xs leading-relaxed text-muted space-y-1.5">
          <div className="inline-flex items-center gap-1.5 font-semibold text-ink">
            <ShoppingBag className="size-4 text-ocean" aria-hidden="true" />
            <span>{t('Пока пусто', 'No items added yet')}</span>
          </div>
          <p>
            {t(
              'Добавляйте экскурсии, чартеры, трансферы или услуги — команда на Пхукете подтвердит наличие и стоимость одним сообщением.',
              'Add charters, tours, transfers, or local services — our Phuket team confirms availability and rates together in one request.'
            )}
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-line-soft max-h-72 overflow-y-auto pr-1">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex items-start justify-between gap-2.5 py-2.5 text-xs"
            >
              <div className="min-w-0">
                <p className="font-semibold text-ink truncate">{item.title}</p>
                {item.subtitle && (
                  <p className="text-muted truncate">{item.subtitle}</p>
                )}
                <p className="mt-0.5 font-mono font-medium text-ocean-ink tabular-nums">
                  {item.grossUsd > 0
                    ? formatPrice(item.grossUsd)
                    : t('Цена по запросу', 'Quote on request')}
                </p>
              </div>
              <button
                type="button"
                aria-label={t(`Убрать ${item.title}`, `Remove ${item.title}`)}
                onClick={() => removeItem(item.id)}
                className="grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-mist hover:text-danger transition-colors cursor-pointer"
              >
                <Trash2 className="size-3.5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {items.length > 0 && (
        <div className="border-t border-line-soft pt-3 space-y-1 text-xs">
          {bundleDiscountPct > 0 && (
            <div className="flex items-center justify-between text-confirmed font-medium font-mono tabular-nums">
              <span>{t('Скидка за пакет', 'Bundle savings')}</span>
              <span>−{bundleDiscountPct}%</span>
            </div>
          )}
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-semibold text-ink">
              {t('Ориентир', 'Estimated total')}
            </span>
            <span className="font-mono text-base font-bold text-ink tabular-nums">
              {grossTotalUsd > 0
                ? formatPrice(estimatedTotalUsd)
                : t('По запросу', 'On request')}
            </span>
          </div>
          <p className="text-xs text-muted">
            {t(
              'Без оплаты сейчас — подтвердим слоты и детали.',
              'No payment now — we confirm slots and final details first.'
            )}
          </p>
        </div>
      )}

      <button
        type="button"
        onClick={() => setDrawerOpen(true)}
        className="w-full min-h-11 rounded-full bg-navy-surface hover:bg-brand-hover text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
      >
        <span>
          {items.length > 0
            ? t('Открыть и отправить запрос', 'Review & send request')
            : t('Открыть план поездки', 'Open trip plan')}
        </span>
        <ArrowRight className="size-4" aria-hidden="true" />
      </button>
    </aside>
  );
};
