import {HomePurchase} from "./HomePurchase";
import {marketNames} from '../domain/marketCopy';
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
    : ['transfers','car-rental','cleaning','tours','fast-track','visas']
        .flatMap(slug=>niches.filter(n=>n[1]===slug));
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
            (hub ? 'flex items-center gap-2 px-2 border shrink-0 snap-center ' : 'py-1 px-1 border flex flex-wrap gap-1 justify-center items-center ') +
            (active === n[1]
              ? 'bg-teal-900 text-white'
              : 'bg-white text-teal-950 border-stone-200 hover:bg-teal-50')
          }
        >
          {!menu && hub && (
            <img
              src={'/demo/' + n[6] + '.webp'}
              alt=""
              className="size-8 rounded-lg object-cover"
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
  phuket,
}: Props & { phuket:boolean; children?: ReactNode; concierge: () => void }) {
  const { t } = useLanguage();
  return (
    <section className="home-sections flex flex-col gap-6 md:gap-8">
      <nav
        className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-4"
        aria-label={t('Маркетплейсы', 'Marketplaces')}
      >
        {[...hubs,{id:'situations',photo:'c24',...marketNames.situations} as const].map((h) => (
          <button
            key={h.id}
            type="button"
            onClick={() => h.id==='situations'?concierge():open(h.id)}
            aria-label={t(h.ru, h.en)}
            className="group flex flex-col text-left min-w-0 rounded-2xl bg-white border border-stone-200 overflow-hidden hover:border-teal-700 focus-visible:outline-teal-700"
          >
            <img
              className="w-full aspect-[2/1] sm:aspect-[2.8/1] object-cover"
              src={'/demo/' + h.photo + '.webp'}
              alt=""
            />
            <span className="flex items-center gap-1 flex-1 min-w-0 w-full justify-center text-center sm:text-left sm:justify-between py-2 sm:p-3">
              <span className="min-w-0">
                <span className="block font-semibold text-teal-950 text-xs sm:text-base">{t(h.ru,h.en)}</span>
                <span className="hidden sm:block mt-1 text-xs leading-4 text-stone-600 lg:text-sm">
                  {h.id==='stays'?t('Отели, квартиры и виллы','Hotels, apartments and villas'):
                    h.id==='situations'?t('Переезд и срочная помощь','Moving and urgent help'):h.id==='services'?t('От трансфера до уборки','From transfers to cleaning'):
                    t('Яхты, экскурсии и рестораны','Yachts, tours and dining')}
                </span>
              </span>
              <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-teal-700 hidden lg:block" />
            </span>
          </button>
        ))}
      </nav>
      <HomePurchase open={open} phuket={phuket}/>
      <NicheLinks open={open} />
      {children}
    </section>
  );
}
