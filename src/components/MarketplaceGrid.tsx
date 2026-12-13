import { useEffect, useRef } from 'react';
import { useLanguage } from '../i18n';
import {
  hubs,
  niches,
  parentHub,
  type Hub,
  type Niche,
} from '../domain/marketHubs';

type Props = { open: (id: Hub | Niche) => void };
export function NicheLinks({
  open,
  hub,
  active,
  menu = false,
}: Props & { hub?: Hub; active?: string; menu?: boolean }) {
  const { t } = useLanguage();
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    const rail = nav.current;
    const el = rail?.querySelector<HTMLElement>('[aria-pressed=true]');
    if (rail && el && !menu) {
      rail.scrollLeft += el.getBoundingClientRect().left - rail.getBoundingClientRect().left - (rail.clientWidth - el.offsetWidth) / 2;
    }
  }, [active, menu]);
  const rows = hub
    ? niches.filter((n) => parentHub(n[0])?.id === hub)
    : niches.filter((n) =>
        [
          'yachts',
          'restaurants',
          'car-rental',
          'flowers',
          'fast-track',
          'visas',
        ].includes(n[1]),
      );
  return (
    <nav ref={nav}
      aria-label={
        hub
          ? t('Разделы каталога', 'Categories')
          : t('Быстрый выбор', 'Quick access')
      }
      className={
        menu
          ? 'grid gap-1'
          : hub
            ? 'flex gap-2 mb-3 overflow-x-auto py-1 sm:flex-wrap'
            : 'grid grid-cols-3 md:grid-cols-6 gap-2'
      }
    >
      {rows.map((n) => (
        <button
          type="button"
          key={n[1]}
          aria-pressed={active === n[1]}
          onClick={() => open(n)}
          className={
            'min-h-11 text-xs sm:text-sm font-semibold rounded-xl overflow-hidden ' +
            (hub ? 'px-3 border shrink-0 ' : 'pb-2 ') +
            (active === n[1]
              ? 'bg-teal-900 text-white'
              : 'bg-white text-teal-950 border-stone-200 hover:bg-teal-50')
          }
        >
          {!hub && (
            <img
              src={'/demo/' + n[6] + '.webp'}
              alt=""
              className="w-full aspect-[5/3] object-cover mb-2"
            />
          )}
          {t(n[2], n[3])}
        </button>
      ))}
    </nav>
  );
}

export default function MarketplaceGrid({
  open,
  concierge,
}: Props & { concierge: () => void }) {
  const { t } = useLanguage();
  return (
    <section className="space-y-5 my-5">
      <nav
        className="grid grid-cols-3 gap-2 sm:gap-4"
        aria-label={t('Маркетплейсы', 'Marketplaces')}
      >
        {hubs.map((h) => (
          <button
            key={h.id}
            type="button"
            onClick={() => open(h.id)}
            className="group min-w-0 rounded-2xl bg-white border border-stone-200 overflow-hidden hover:border-teal-700"
          >
            <img
              className="w-full object-cover aspect-square sm:aspect-[2/1]"
              src={'/demo/' + h.photo + '.webp'}
              alt=""
            />
            <span className="block text-[clamp(10px,2.85vw,20px)] py-3 font-bold text-teal-950">
              {t(h.ru, h.en)}
            </span>
          </button>
        ))}
      </nav>
      <h2 className="text-lg font-bold">
        {t('Быстрый выбор', 'Quick access')}
      </h2>
      <NicheLinks open={open} />
      <button
        type="button"
        onClick={concierge}
        className="text-left w-full p-4 rounded-2xl bg-teal-950 text-white"
      >
        <strong>{t('Персональный консьерж', 'Personal concierge')} →</strong>
        <span className="block text-sm mt-1">
          {t(
            'Планируете приезд, переезд или праздник? Соберите услуги по ситуации.',
            'Plan your arrival, move or celebration with services for your situation.',
          )}
        </span>
      </button>
    </section>
  );
}
