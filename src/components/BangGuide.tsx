import React, { useState, useRef, useEffect } from 'react';
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Images,
  X,
  Copy,
  Check,
} from 'lucide-react';
import { useLanguage } from '../i18n';
import {
  addressOf,
  findCards,
  directions,
  reviewedOn,
  type Section,
} from '../data/bangGuide';
import type { BangCard } from '../data/bangTypes';
import { homes } from '../data/bangHomes';
import type { DeliveryPoint } from '../domain/deliveryPoint';

export const guideEnabled =
  import.meta.env.DEV || import.meta.env.VITE_BANG_TAO_PREVIEW === 'true';
const price = (n: number) => '฿' + n.toLocaleString('en-US');
export function AddressPresets({
  destinationId,
  onChoose,
}: {
  destinationId?: string;
  onChoose: (address: string, point?: DeliveryPoint) => void;
}) {
  const { t } = useLanguage();
  if (!guideEnabled || destinationId !== 'phuket') return null;
  return (
    <label className="block text-xs font-semibold">
      {t('Подставить адрес комплекса', 'Use a residence address')}
      <select
        className="block my-1 rounded-xl border border-stone-300 w-full min-h-11 px-2 bg-white"
        value=""
        onChange={(e) => {
          const r = homes.find((x) => x.id === e.target.value);
          if (r)
            onChoose(
              addressOf(r),
              r.lat != null && r.lng != null
                ? { lat: r.lat, lng: r.lng }
                : undefined,
            );
        }}
      >
        <option value="">
          {t('Выбрать в Банг Тао…', 'Choose in Bang Tao…')}
        </option>
        {homes.map((r) => (
          <option key={r.id} value={r.id}>
            {r.name}
          </option>
        ))}
      </select>
      <span className="font-normal">
        {t(
          'Уточните корпус и квартиру в комментарии. Проверьте вход на карте.',
          'Add the building and unit in notes. Check the entrance on the map.',
        )}
      </span>
    </label>
  );
}
function Details({ item, close }: { item: BangCard; close: () => void }) {
  const { t, lang } = useLanguage();
  const ref = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(0);
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState(false);
  const count = item.images.length;
  function move(delta: number) {
    setIndex((i) => (i + delta + count) % count);
  }
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    const old = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = old;
      d.close();
    };
  }, []);
  const round =
    'absolute flex items-center justify-center w-11 h-11 rounded-full bg-white/95 text-teal-950 shadow-sm';
  return (
    <dialog
      ref={ref}
      aria-label={item.name}
      className="m-auto w-[94vw] max-w-2xl max-h-[90dvh] rounded-3xl bg-white text-stone-900 backdrop:bg-black/60 overscroll-contain"
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') move(1);
        if (e.key === 'ArrowLeft') move(-1);
      }}
    >
      <div>
        <div className="relative bg-stone-100">
          <img
            src={item.images[index]}
            alt={item.name + ' · ' + (index + 1)}
            className="w-full h-[min(43dvh,410px)] object-contain"
          />
          <button
            type="button"
            aria-label={t('Закрыть', 'Close')}
            className={round + ' top-3 right-3'}
            onClick={close}
          >
            <X />
          </button>
          {count > 1 && (
            <>
              <button
                type="button"
                className={round + ' left-2 top-1/2 -translate-y-1/2'}
                onClick={() => move(-1)}
                aria-label={t('Назад', 'Previous')}
              >
                <ChevronLeft />
              </button>
              <button
                type="button"
                className={round + ' right-2 top-1/2 -translate-y-1/2'}
                onClick={() => move(1)}
                aria-label={t('Дальше', 'Next')}
              >
                <ChevronRight />
              </button>
              <span
                aria-live="polite"
                className="absolute bottom-2 right-3 rounded-full bg-black/70 text-xs text-white px-3 py-1"
              >
                {index + 1} / {count}
              </span>
            </>
          )}
        </div>
        <div className="space-y-4 p-5 sm:p-7">
          {item.supplier && (
            <p className="text-sm font-semibold text-teal-800">
              {item.supplier}
            </p>
          )}
          <h3 className="text-2xl font-semibold">{item.name}</h3>
          {item.priceTHB != null && (
            <strong className="block text-lg text-teal-900">
              {price(item.priceTHB)}
            </strong>
          )}
          <p className="text-sm leading-relaxed">
            {t(item.description, item.en)}
          </p>
          <ul className="flex flex-wrap gap-2">
            {(lang === 'ru' ? item.tags : item.tagsEn).map((tag) => (
              <li
                className="rounded-xl bg-teal-50 px-3 py-2 text-sm text-teal-950"
                key={tag}
              >
                {tag}
              </li>
            ))}
          </ul>
          <p className="text-sm">{item.address}</p>
          <div className="flex flex-wrap gap-2 text-sm">
            <a
              className="min-h-11 inline-flex gap-2 items-center px-3 border rounded-xl"
              href={directions(item)}
              target="_blank"
              rel="noreferrer"
            >
              <MapPin size={16} />
              Google Maps
            </a>
            <button
              type="button"
              className="min-h-11 inline-flex gap-2 items-center px-3 border rounded-xl"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(addressOf(item));
                  setCopied(true);
                } catch {
                  setManual(true);
                }
              }}
            >
              {copied ? <Check size={16} /> : <Copy size={16} />}
              {copied
                ? t('Адрес скопирован', 'Copied')
                : t('Скопировать адрес', 'Copy address')}
            </button>
          </div>
          {manual && (
            <textarea
              readOnly
              className="w-full p-2 border"
              aria-label={t('Адрес', 'Address')}
              onFocus={(e) => e.target.select()}
              value={addressOf(item)}
            />
          )}
          <a
            className="min-h-12 flex items-center justify-center gap-2 rounded-xl bg-teal-900 text-white font-semibold"
            rel="noreferrer"
            target="_blank"
            href={item.source}
          >
            {t('Посмотреть у источника', 'View source')}
            <ArrowUpRight size={18} />
          </a>
          <p className="text-xs text-stone-600">
            {reviewedOn} ·{' '}
            {t(
              'Справочная карточка. Наличие, цены и условия уточняйте у поставщика.',
              'For reference. Confirm availability, prices and terms with the business.',
            )}
          </p>
        </div>
      </div>
    </dialog>
  );
}

export function BangGuide({
  section,
  destinationId,
  query = '',
  standalone = false,
}: {
  section: Section;
  destinationId: string;
  query?: string;
  standalone?: boolean;
}) {
  const { t, lang } = useLanguage();
  const [item, select] = useState<BangCard>();
  if ((!guideEnabled && !standalone) || destinationId !== 'phuket') return null;
  const rows = findCards(section, query);
  if (!rows.length && !standalone) return null;
  const title =
    section === 'homes'
      ? t('Жилые комплексы', 'Residences')
      : section === 'flowers'
        ? t('Букеты местных флористов', 'Local bouquets')
        : t('Рестораны', 'Restaurants');
  return (
    <section
      data-guide={section}
      aria-label={title}
      className="min-w-0 text-stone-900 my-5"
    >
      <p className="text-xs font-semibold tracking-widest uppercase text-teal-800">
        {t('Пхукет   /   Банг Тао', 'Phuket   /   Bang Tao')}
      </p>
      <h2 className="font-semibold text-2xl sm:text-3xl tracking-tight my-2">
        {title}{' '}
        <span className="text-base font-normal text-stone-500">
          {rows.length}
        </span>
      </h2>
      <p className="mb-4 text-sm text-stone-600">
        {t(
          'Справочник района · без бронирования на платформе',
          'Local guide · no on-platform booking',
        )}
      </p>
      <div
        className={
          'grid gap-4 sm:grid-cols-2 ' +
          (section !== 'homes' ? 'xl:grid-cols-3' : '')
        }
      >
        {rows.map((row) => (
          <button
            key={row.id}
            type="button"
            className="group text-left flex flex-col min-w-0 rounded-3xl bg-white overflow-hidden border border-stone-200 hover:shadow-md focus-visible:outline-teal-800"
            onClick={() => select(row)}
          >
            <div
              className={
                'relative w-full overflow-hidden bg-stone-100 ' +
                (section === 'flowers' ? 'aspect-square' : 'aspect-[16/10]')
              }
            >
              <img
                src={row.images[0]}
                className="absolute inset-0 w-full h-full object-cover motion-safe:transition-transform group-hover:scale-105"
                loading="lazy"
                decoding="async"
                alt={row.name}
              />
              {row.images.length > 1 && (
                <span className="absolute flex items-center gap-1 right-3 bottom-3 bg-black/65 text-xs font-semibold text-white px-2.5 py-1.5 rounded-full">
                  <Images size={14} />
                  {row.images.length}
                </span>
              )}
            </div>
            <div className="p-4 space-y-2 w-full">
              <p className="text-xs font-medium text-teal-800">
                {row.supplier ||
                  (lang === 'ru' ? row.tags : row.tagsEn)
                    .slice(0, 2)
                    .join(' · ')}
              </p>
              <div className="flex justify-between gap-2">
                <h3 className="font-semibold text-lg leading-tight break-words">
                  {row.name}
                </h3>
                {row.priceTHB != null && (
                  <strong className="whitespace-nowrap">
                    {price(row.priceTHB)}
                  </strong>
                )}
              </div>
              <p className="text-sm leading-relaxed text-stone-600 line-clamp-2">
                {t(row.description, row.en)}
              </p>
            </div>
            <div className="mt-auto flex gap-1.5 w-full items-center text-xs text-stone-600 px-4 pb-4">
              <MapPin className="shrink-0" size={15} />
              <span className="truncate">{row.address}</span>
            </div>
          </button>
        ))}
      </div>
      {item && <Details item={item} close={() => select(undefined)} />}
    </section>
  );
}
