import {GuestRequests, guestCancelled} from './GuestRequest';
import { responsive } from '../utils/responsiveImage';
import React, { useContext, useRef, useState } from 'react';
import { ArrowRight, Heart } from 'lucide-react';
import { useLanguage } from '../i18n';
import { useCurrency } from '../currency';
import type { ManagedResale } from '../domain/managedResales';
import { GuideContact } from './GuideContact';
import { RequestReceipt } from './RequestFields';

function saleTitle(u: ManagedResale) {
  return [u.home.name, u.label].filter(Boolean).join(' · ');
}

const amountThb = (u: ManagedResale) => u.salePriceTHB.toLocaleString('en-US') + ' ฿';

function Features({ unit: u }: { unit: ManagedResale }) {
  const { t } = useLanguage();
  if (!u.label) {
    return (
      <span className="text-xs sm:text-sm leading-5 text-muted break-words">
        {t('Кондоминиум · Фото комплекса', 'Condominium · Photo of the complex')}
      </span>
    );
  }
  return (
    <span className="text-xs sm:text-sm leading-5 text-muted break-words">
      {[
        u.bedrooms === 1
          ? t('1 спальня', '1 bedroom')
          : u.bedrooms
            ? u.bedrooms + t(' спальни', ' bedrooms')
            : undefined,
        u.sqm && u.sqm + t(' м²', ' m²'),
        u.floor && t('Этаж ', 'Floor ') + u.floor,
      ]
        .filter(Boolean)
        .join(' · ')}
    </span>
  );
}

export function ManagedResaleCard({
  unit,
  open,
  saved = false,
  onToggleSave,
}: {
  unit: ManagedResale;
  key?: string;
  open: (id: string) => void;
  saved?: boolean;
  onToggleSave?: (id: string) => void;
}) {
  const { t } = useLanguage();
  const { currency, formatPrice, ratesPerUsd } = useCurrency();
  const title = saleTitle(unit);
  const thbText = amountThb(unit);
  const convertedHint =
    currency !== 'THB' && ratesPerUsd.THB > 0
      ? `≈ ${formatPrice(unit.salePriceTHB / ratesPerUsd.THB)}`
      : '';

  return (
    <article data-offer-card="" className="group relative flex flex-col rounded-card border border-line bg-white hover:border-brand/50 shadow-[0_2px_10px_rgba(20,23,26,0.03)] hover:shadow-[0_10px_24px_rgba(20,23,26,0.07)] transition-all overflow-hidden w-full min-w-0">
      <div className="relative aspect-[4/3] w-full bg-mist overflow-hidden">
        <button
          type="button"
          onClick={() => open(unit.project)}
          aria-label={title}
          className="block w-full h-full cursor-pointer text-left"
        >
          <img
            loading="lazy"
            alt=""
            {...responsive(unit.images[0], '(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw')}
            className="object-cover w-full h-full motion-safe:transition-transform motion-safe:group-hover:scale-[1.03]"
          />
        </button>
        {onToggleSave && (
          <button
            type="button"
            aria-pressed={saved}
            aria-label={(saved ? t('Убрать из избранного', 'Remove from saved') : t('В избранное', 'Save')) + ' · ' + title}
            onClick={() => onToggleSave(unit.id)}
            className="absolute top-2.5 right-2.5 grid min-h-11 min-w-11 place-items-center rounded-full bg-white/95 text-brand shadow-xs hover:bg-white cursor-pointer transition-colors"
          >
            <Heart size={19} fill={saved ? 'currentColor' : 'none'} />
          </button>
        )}
      </div>

      <button
        type="button"
        data-managed-resale={unit.id}
        onClick={() => open(unit.project)}
        className="flex flex-1 flex-col gap-1.5 p-4 w-full text-left cursor-pointer"
      >
        <span className="text-xs font-medium text-muted">
          {unit.home.area} · {t('Вторичка', 'Resale')} · Leasehold
        </span>
        <strong className="text-base leading-snug font-semibold text-ink group-hover:text-brand transition-colors">
          {title}
        </strong>
        <Features unit={unit} />
        <span className="mt-auto pt-2.5 w-full flex items-center justify-between gap-2 border-t border-line/60">
          <span className="inline-flex flex-wrap items-baseline gap-x-2">
            <strong className="text-sm sm:text-base font-bold tabular-nums text-ink">
              {thbText}
            </strong>
            {convertedHint && (
              <span className="text-xs text-muted tabular-nums">{convertedHint}</span>
            )}
          </span>
          <ArrowRight
            aria-hidden="true"
            size={16}
            className="text-brand shrink-0 motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5"
          />
        </span>
      </button>
    </article>
  );
}

export function ManagedResaleDetails({ unit }: { unit: ManagedResale; key?: string }) {
  const { t } = useLanguage();
  const guide = useContext(GuideContact);
  const ready = useContext(GuestRequests) || !!guide?.authenticated;
  const [guestDone, finishGuest] = useState(false);
  const [receipt, setReceipt] = useState('');
  const [sending, busy] = useState(false);
  const [failed, error] = useState(false);
  const pending = useRef(false);
  const title = saleTitle(unit);
  const action = t('Запросить просмотр', 'Request a viewing');
  const [image, select] = useState(0);
  const photos = unit.images.length ? unit.images : unit.home.images;
  async function request() {
    if (!guide || pending.current || receipt || guestDone) return;
    if (!ready) {
      await guide.signIn();
      return;
    }
    pending.current = true;
    busy(true);
    error(false);
    try {
      await guide.send({
        enquiryType: 'purchase_inquiry',
        onCreated: setReceipt,
        propertyId: guide.linkedProject?.(unit.project)?.propertyId ?? unit.project,
        propertyCode: unit.id,
        unitName: unit.label || unit.home.name,
        subjectTitle: t('Просмотр квартиры', 'Resale viewing') + ' · ' + title,
        message: [
          t('Хочу посмотреть квартиру на вторичном рынке.', 'I would like to view this resale apartment.'),
          title,
          amountThb(unit),
          'Leasehold',
        ].join(' · '),
      });
      if (!guide.authenticated) finishGuest(true);
    } catch (cause) {
      error(!guestCancelled(cause));
    } finally {
      pending.current = false;
      busy(false);
    }
  }
  return (
    <section
      data-managed-viewing={unit.id}
      className="rounded-card border border-brand/25 bg-white p-4 sm:p-5 shadow-[0_6px_24px_rgba(7,94,89,0.06)] min-w-0"
    >
      <div className="grid gap-4 md:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)] items-start">
        {photos.length > 0 && (
          <div className="relative overflow-hidden bg-mist rounded-card border border-line/70 min-w-0">
            <img
              className={'w-full aspect-[4/3] ' + (unit.label ? 'object-contain' : 'object-cover')}
              src={photos[image]}
              alt={title + ' · ' + (image + 1)}
            />
            {!unit.label && (
              <span className="block px-3 py-1.5 bg-ink/80 text-white text-xs">
                {t(
                  'Фото жилого комплекса · фото и планировку квартиры отправим по запросу',
                  'Residence photo · apartment photos & floor plan sent on request',
                )}
              </span>
            )}
            {photos.length > 1 && (
              <div className="flex items-center justify-between px-2 text-sm font-semibold bg-white/90 border-t border-line/60">
                <button
                  type="button"
                  className="size-11 cursor-pointer hover:text-brand"
                  aria-label={t('Предыдущее фото', 'Previous photo')}
                  onClick={() => select((i) => (i + photos.length - 1) % photos.length)}
                >
                  ←
                </button>
                <span aria-live="polite" className="tabular-nums">
                  {image + 1} / {photos.length}
                </span>
                <button
                  type="button"
                  className="size-11 cursor-pointer hover:text-brand"
                  aria-label={t('Следующее фото', 'Next photo')}
                  onClick={() => select((i) => (i + 1) % photos.length)}
                >
                  →
                </button>
              </div>
            )}
          </div>
        )}
        <div className="space-y-3 min-w-0 flex flex-col">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-brand">
              {t('Вторичное жильё · Предложение на продажу', 'Secondary market · Resale offer')}
            </p>
            <h3 className="text-xl font-bold leading-snug text-ink">
              {unit.label
                ? `${t('Квартира на продажу', 'Apartment for sale')} · ${unit.label}`
                : `${t('Квартира на продажу · ', 'Apartment for sale · ')}${unit.home.name}`}
            </h3>
          </div>
          <Features unit={unit} />
          {!unit.label && (
            <p className="text-xs text-muted leading-relaxed">
              {t(
                'Корпус, этаж и точную площадь уточним у собственника перед просмотром.',
                'Building, floor and exact area confirmed with the owner prior to viewing.',
              )}
            </p>
          )}
          <strong className="block text-brand text-2xl sm:text-3xl font-bold tabular-nums">{amountThb(unit)}</strong>
          <p className="text-sm text-muted leading-relaxed">
            {t(
              'Уточним у продавца актуальность цены, оставшийся срок договора leasehold и время просмотра.',
              'We’ll check the asking price, remaining lease term and viewing times with the seller.',
            )}
          </p>
          {guestDone ? (
            <p role="status" className="font-semibold">{t('Запрос на просмотр отправлен. Время согласуем по указанному контакту.', 'Viewing requested. We will arrange a time using the contact you gave.')}</p>
          ) : receipt ? (
            <RequestReceipt
              id={receipt}
              title={t('Запрос на просмотр отправлен', 'Viewing requested')}
              detail={t('Время согласуем в сообщениях.', 'We’ll arrange a time in Messages.')}
            />
          ) : (
            guide && (
              <>
                <button
                  type="button"
                  onClick={request}
                  disabled={sending}
                  className="min-h-12 px-4 rounded-ctl font-semibold text-white bg-brand w-full hover:brightness-95 disabled:opacity-60 cursor-pointer transition"
                >
                  {sending
                    ? t('Отправляем…', 'Sending…')
                    : ready
                      ? action
                      : t('Войти и запросить просмотр', 'Sign in to request a viewing')}
                </button>
                {failed && (
                  <p role="alert" className="text-sm text-danger">
                    {t('Отправка не подтверждена. Проверьте вход и повторите попытку.', 'Submission unconfirmed. Check your sign-in and try again.')}
                  </p>
                )}
              </>
            )
          )}
        </div>
      </div>
    </section>
  );
}
