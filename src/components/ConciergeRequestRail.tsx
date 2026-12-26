import React, { useRef, useState } from 'react';
import { ArrowRight, ArrowUp, X } from 'lucide-react';
import { useLanguage } from '../i18n';
import { useCurrency } from '../currency';
import { useTripBundle } from '../tripBundle';
import { clearConciergeItems, toggleConciergeItem, useConciergeItems } from '../conciergeList';
import { shownServices } from '../data/phuketServices';
import { requestCategory, stepOfCategory, type TripStepId } from '../domain/tripPlan';
import { SearchAssistance } from './SearchAssistance';

type Assistance = React.ComponentProps<typeof SearchAssistance>;

/** One request for everything picked on the page. Hidden on phones until there is something in it. */
export function ConciergeRequestRail({ send, login, authenticated, destinationId, type, initialDate, initialGuests }:
  Pick<Assistance, 'send' | 'login' | 'authenticated' | 'destinationId' | 'type'> & { initialDate?: string; initialGuests?: number }) {
  const { t } = useLanguage();
  const { formatPrice, ratesPerUsd } = useCurrency();
  const { items: basket, setDrawerOpen } = useTripBundle();
  const rows = useConciergeItems();
  const asideRef = useRef<HTMLElement>(null);
  // The form keeps its "sent" receipt after the list is emptied; a new pick starts a new request.
  const [request, renew] = useState(0);
  const [sent, setSent] = useState(false);
  const empty = !rows.length && !basket.length && !sent;

  return (
    <>
      <aside
        ref={asideRef}
        data-concierge-request=""
        aria-label={t('Заявка консьержу', 'Concierge request')}
        className={`min-w-0 rounded-card border border-line bg-field p-5 shadow-card space-y-4 order-first lg:order-none lg:sticky lg:top-24 ${empty ? 'hidden lg:block' : ''}`}
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-panel text-ink">{t('Ваша заявка консьержу', 'Your concierge request')}</h2>
          {rows.length > 0 && (
            <span className="inline-flex h-7 min-w-7 items-center justify-center rounded-full bg-ocean-50 px-2 text-xs font-semibold text-ocean-ink tabular-nums">
              {rows.length}
            </span>
          )}
        </div>

        {rows.length === 0 && !sent && (
          <p className="text-sm text-muted">
            {t(
              'Отметьте на карточках то, что хотите заказать. Отправим всё одной заявкой, команда проверит наличие и назовёт цену.',
              'Tap Add on the cards you like. Send them as one request, and our team will check availability and the price.'
            )}
          </p>
        )}

        {rows.length > 0 && (
          <ul className="space-y-2">
            {rows.map((row) => (
              <li key={row.id} className="flex items-center justify-between gap-2 rounded-ctl bg-mist pl-3 text-sm">
                <div className="min-w-0 py-2">
                  <p className="font-semibold text-ink break-words">{t(row.ru, row.en)}</p>
                  <p className="text-xs text-muted tabular-nums">
                    {row.priceThb && ratesPerUsd.THB > 0
                      ? t('от ', 'from ') + formatPrice(row.priceThb / ratesPerUsd.THB)
                      : t('Цена по запросу', 'Price on request')}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label={t('Убрать', 'Remove') + ' · ' + t(row.ru, row.en)}
                  onClick={() => toggleConciergeItem(row)}
                  className="grid size-11 shrink-0 place-items-center rounded-full text-muted hover:text-danger cursor-pointer"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}

        {(rows.length > 0 || sent) && (
          <SearchAssistance
            key={request}
            plan
            specific
            destinationId={destinationId}
            topic={t('Заявка консьержу', 'Concierge request')}
            criteria={rows.map((row) => t(row.ru, row.en))}
            type={type}
            initialDate={initialDate}
            initialGuests={initialGuests}
            authenticated={authenticated}
            login={login}
            send={send && (async (body) => {
              const steps = [...new Set<TripStepId>(rows.flatMap((row) => stepOfCategory(shownServices().find((x) => x.id === row.id)?.category) ?? []))];
              await send({ ...body, ...(steps.length ? { situationCategory: requestCategory(steps) } : {}) });
              setSent(true);
              clearConciergeItems();
            })}
          />
        )}
        {sent && rows.length > 0 && (
          <button type="button" className="min-h-11 text-sm font-semibold text-ocean underline cursor-pointer" onClick={() => { setSent(false); renew((n) => n + 1); }}>
            {t('Отправить новую заявку', 'Send a new request')}
          </button>
        )}

        {basket.length > 0 && (
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="flex min-h-11 w-full items-center justify-between gap-2 border-t border-line-soft pt-3 text-sm font-semibold text-ocean hover:text-brand cursor-pointer"
          >
            <span>{t('Корзина с онлайн-бронью', 'Online booking basket')} · {basket.length}</span>
            <ArrowRight className="size-4" aria-hidden="true" />
          </button>
        )}
      </aside>

      {rows.length > 0 && (
        <div className="lg:hidden fixed inset-x-4 bottom-[calc(118px+env(safe-area-inset-bottom))] sm:bottom-[calc(76px+env(safe-area-inset-bottom))] z-40 flex justify-center pointer-events-none">
          <button
            type="button"
            onClick={() => asideRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
            className="pointer-events-auto min-h-11 px-4 rounded-full bg-navy-surface text-white shadow-raised text-sm font-semibold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <span className="tabular-nums">
              {t(`В заявке: ${rows.length} · Оформить`, `In request: ${rows.length} · Review`)}
            </span>
            <ArrowUp className="size-4 shrink-0" aria-hidden="true" />
          </button>
        </div>
      )}
    </>
  );
}
