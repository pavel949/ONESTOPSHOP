import type { ReactNode } from 'react';
import { useEffect, useRef } from 'react';
import { ChevronRight } from 'lucide-react';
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
            ? 'flex gap-2 mb-3 overflow-x-auto snap-x py-1 sm:flex-wrap'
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
            'min-h-11 text-xs sm:text-sm font-semibold rounded-xl overflow-hidden focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-teal-600 ' +
            (hub ? 'flex items-center gap-2 px-2 border shrink-0 snap-center ' : 'pb-2 border flex flex-col items-center ') +
            (active === n[1]
              ? 'bg-teal-900 text-white'
              : 'bg-white text-teal-950 border-stone-200 hover:bg-teal-50')
          }
        >
          {!menu && (
            <img
              src={'/demo/' + n[6] + '.webp'}
              alt=""
              className={hub ? "size-8 rounded-lg object-cover" : "w-full aspect-[5/3] object-cover mb-2"}
            />
          )}
          {n[1]==='rentals'?t('Посуточная аренда','Nightly rentals'):t(n[2], n[3])}
        </button>
      ))}
    </nav>
  );
}

export default function MarketplaceGrid({
  open,
  children,
  concierge,
}: Props & { children?: ReactNode; concierge: () => void }) {
  const { t } = useLanguage();
  return (
    <section className="space-y-4 mt-5 sm:mt-7">
      <nav
        className="grid grid-cols-3 gap-2 sm:gap-4"
        aria-label={t('Маркетплейсы', 'Marketplaces')}
      >
        {hubs.map((h) => (
          <button
            key={h.id}
            type="button"
            onClick={() => open(h.id)}
            aria-label={t(h.ru, h.en)}
            className="group flex flex-col text-left min-w-0 rounded-2xl bg-white border border-stone-200 overflow-hidden hover:border-teal-700 focus-visible:outline-teal-700"
          >
            <img
              className="w-full aspect-[5/4] sm:aspect-[2.8/1] object-cover"
              src={'/demo/' + h.photo + '.webp'}
              alt=""
            />
            <span className="flex items-center justify-between gap-1 flex-1 min-w-0 w-full justify-center sm:justify-between py-2 sm:p-3">
              <span className="min-w-0">
                <span className="block font-semibold text-teal-950 text-xs sm:text-base"><span className="sm:hidden">{h.id==='stays'?t('Жильё','Homes'):t(h.ru,h.en)}</span><span className="hidden sm:inline">{t(h.ru,h.en)}</span></span>
                <span className="hidden sm:block mt-1 text-xs leading-4 text-stone-600 lg:text-sm">
                  {h.id==='stays'?t('Снять или купить жильё','Rent or buy a home'):
                    h.id==='services'?t('От трансфера до уборки','From transfers to cleaning'):
                    t('Яхты, экскурсии и рестораны','Yachts, tours and dining')}
                </span>
              </span>
              <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-teal-700 hidden lg:block" />
            </span>
          </button>
        ))}
      </nav>
      {children}
      <h2 className="pt-3 text-xl sm:text-2xl font-bold tracking-tight">
        {t('Популярные категории', 'Popular categories')}
      </h2>
      <NicheLinks open={open} />
      <button
        type="button"
        onClick={concierge}
        className="text-left w-full p-4 rounded-2xl bg-[#EAF5F2] text-[#075E59]"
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
