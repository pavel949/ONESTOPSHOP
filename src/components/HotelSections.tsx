import React, { lazy, Suspense, useState } from 'react';
import { useLanguage } from '../i18n';
import { largestSeating, placeKind, seatings, strengthsOf, wording, type Fact, type HotelCard, type HotelPlace } from '../domain/hotelCard';
import { responsive } from '../utils/responsiveImage';

const PlaceRequestForm = lazy(() => import('./PlaceRequestForm'));

/** One menu for every hotel and resort page. Sections without content are left out by the page. */
export function HotelMenu({ items, action }: { items: [id: string, label: string][]; action?: [id: string, label: string] }) {
  const { t } = useLanguage();
  const [active, setActive] = useState(items[0]?.[0]);
  const jump = (id: string) => {
    const el = document.getElementById(id);
    if (el instanceof HTMLDetailsElement) el.open = true;
    el?.style.setProperty('scroll-margin-top', '4.25rem');
    el?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
  };
  return (
    <nav
      aria-label={t('Разделы отеля', 'Hotel sections')}
      className="sticky top-[60px] sm:top-16 lg:top-[68px] z-20 flex items-center justify-between gap-2 overflow-x-auto border-b border-line bg-cream [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      <div className="flex shrink-0">
        {items.map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-current={active === id ? 'true' : undefined}
            onClick={() => { setActive(id); jump(id); }}
            className={'min-h-12 shrink-0 cursor-pointer whitespace-nowrap border-b-2 px-3 text-sm transition-colors sm:px-4 ' +
              (active === id ? 'border-brand font-semibold text-ink' : 'border-transparent font-medium text-muted hover:text-ink')}
          >
            {label}
          </button>
        ))}
      </div>
      {action && (
        <button type="button" onClick={() => jump(action[0])}
          className="hidden min-h-11 shrink-0 cursor-pointer rounded-ctl border border-line bg-white px-4 text-sm font-semibold text-brand hover:border-brand md:block">
          {action[1]}
        </button>
      )}
    </nav>
  );
}

export function HotelStrengths({ card, facts }: { card: HotelCard; facts: Fact[] }) {
  const { t } = useLanguage();
  const rows = strengthsOf(card, facts);
  if (!rows.length) return null;
  return (
    <ul aria-label={t('Чем отличается', 'What sets it apart')} className="grid gap-2 md:grid-cols-3 md:gap-6">
      {rows.map((f) => (
        <li key={f.id} className="border-l-2 border-gold pl-3 text-sm font-semibold text-ink md:py-1 md:text-base">{t(f.ru, f.en)}</li>
      ))}
    </ul>
  );
}

export const hasHalls = (card: HotelCard) => card.places.some((p) => p.kind === 'hall');

export function HotelPlaces({ card, hotel, id, destinationId = 'phuket' }: { card: HotelCard; hotel: string; id: string; destinationId?: string }) {
  const { t, lang } = useLanguage();
  const [asked, setAsked] = useState<HotelPlace>();
  const halls = card.places.filter((p) => p.kind === 'hall');
  const places = card.places.filter((p) => p.kind !== 'hall');
  // A photo or something to ask for deserves a card; the rest is a short list.
  const rich = places.filter((p) => p.photo || p.action === 'table' || p.action === 'time');
  const plain = places.filter((p) => !rich.includes(p));
  const status = (p: HotelPlace) => p.action === 'included' ? t('Входит в проживание', 'Included in your stay') : p.action === 'paid' ? t('За отдельную плату', 'Extra charge') : '';
  const ask = (p: HotelPlace) => {
    const label = p.action === 'table' ? t('Запросить стол', 'Request a table') : p.action === 'time' ? t('Запросить время', 'Request a time') : p.action === 'event' ? t('Запросить мероприятие', 'Request an event') : '';
    if (!label) return null;
    return (
      <button type="button" onClick={() => setAsked(p)} className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-ctl border border-line bg-white px-4 text-sm font-semibold text-brand hover:border-brand">
        {label}
      </button>
    );
  };
  const tile = (p: HotelPlace) => {
    const about = wording(p.about, p.aboutEn, lang);
    return (
      <li key={p.id} className="flex min-w-0 flex-col overflow-hidden rounded-card border border-line-soft bg-white">
        {p.photo && <img {...responsive(p.photo, '(min-width: 1024px) 420px, (min-width: 640px) 50vw, 100vw')} alt="" loading="lazy" className="aspect-[16/9] w-full object-cover" />}
        <div className="flex flex-1 flex-col gap-2 p-4 md:p-5">
          <h3 className="text-lg font-semibold text-ink">{wording(p.name, p.nameEn, lang)}</h3>
          {about && <p className="text-sm leading-relaxed text-body">{about}</p>}
          {(p.hours || p.outsiders || p.areaSqm) && (
            <p className="text-sm text-muted">{[p.areaSqm && p.areaSqm + ' ' + t('м²', 'm²'), p.hours, p.outsiders && t('Открыто для всех', 'Open to everyone')].filter(Boolean).join(' · ')}</p>
          )}
          {largestSeating(p) > 0 && (
            <dl className="flex flex-wrap gap-2">
              {seatings.filter((s) => p.seats[s.id]).map((s) => (
                <div key={s.id} className="flex min-w-16 flex-1 flex-col-reverse rounded-ctl bg-mist px-2 py-2 text-center">
                  <dt className="text-xs text-muted">{t(s.ru, s.en)}</dt>
                  <dd className="font-semibold tabular-nums text-ink">{p.seats[s.id]}</dd>
                </div>
              ))}
            </dl>
          )}
          <div className="mt-auto pt-1">{ask(p) ?? (status(p) && <p className="text-sm font-medium text-confirmed">{status(p)}</p>)}</div>
        </div>
      </li>
    );
  };
  const grid = 'grid gap-4 sm:grid-cols-2 lg:grid-cols-3';
  return (
    <>
      {places.length > 0 && (
        <section id="hotel-places" className="space-y-4">
          <h2 className="text-2xl font-semibold tracking-tight text-ink">{t('Что есть в отеле', 'What the hotel has')}</h2>
          {rich.length > 0 && <ul className={grid}>{rich.map(tile)}</ul>}
          {plain.length > 0 && (
            <ul className="divide-y divide-line-soft rounded-card border border-line-soft bg-white px-4">
              {plain.map((p) => (
                <li key={p.id} className="flex items-baseline justify-between gap-4 py-3 text-sm">
                  <span className="min-w-0">
                    <strong className="font-semibold text-ink">{wording(p.name, p.nameEn, lang) || t(placeKind(p.kind).ru, placeKind(p.kind).en)}</strong>
                    {wording(p.about, p.aboutEn, lang) && <span className="block text-body">{wording(p.about, p.aboutEn, lang)}</span>}
                  </span>
                  <span className="shrink-0 text-right text-muted">{[p.hours, status(p)].filter(Boolean).join(' · ')}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {halls.length > 0 && (
        <section id="hotel-events" className="space-y-4">
          <h2 className="text-2xl font-semibold tracking-tight text-ink">{t('Залы и площадки', 'Event spaces')}</h2>
          <ul className={grid}>{halls.map(tile)}</ul>
        </section>
      )}
      {asked && (
        <Suspense fallback={null}>
          <PlaceRequestForm close={() => setAsked(undefined)} venue={{
            id: `hotel:${id}:${asked.id}`, kind: asked.action === 'table' ? 'table' : asked.action === 'event' ? 'event' : 'time', destinationId, hotel,
            name: wording(asked.name, asked.nameEn, lang), photo: asked.photo, note: [asked.hours, asked.outsiders && t('Открыто для всех', 'Open to everyone')].filter(Boolean).join(' · '),
            rules: asked.booking, treatments: asked.treatments, halls,
          }} />
        </Suspense>
      )}
    </>
  );
}
