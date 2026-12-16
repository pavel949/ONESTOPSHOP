import {HomeRail} from './HomeRail'
import {niches} from '../domain/marketHubs'
import {CatalogState} from '../domain/catalogState';
import {publishedPrice,recommendationShelf} from '../domain/catalogPresentation';
import { useCurrency } from '../currency';
import type { CatalogOffering, CharterListing } from '../types';
import { createContext, lazy, Suspense, useContext, useState } from 'react';
import { useLanguage } from '../i18n';
import { hubs, type Hub, type Niche } from '../domain/marketHubs';
const Directory = lazy(() =>
  import('./BangGuide').then((m) => ({ default: m.BangGuide })),
);
type Section = 'homes' | 'dining' | 'flowers';
export const BrowseContext = createContext<{
  region: string;
  open: (entry: Hub | Niche) => void;
} | null>(null);

type Related = { listing: CatalogOffering | CharterListing; open: () => void };
export function Discover({
  initial = 'homes',
  home = false,
  related = [],
}: {
  initial?: Section;
  home?: boolean;
  related?: Related[];
}) {
  const { formatPrice } = useCurrency();
  const ctx = useContext(BrowseContext);
  const { t, lang } = useLanguage();
  const [section, choose] = useState(initial);
  if (!ctx) return null;
  const options = related
    .filter(
      ({ listing: o }) =>
        o.destinationId === ctx.region &&
        o.approvalStatus === 'approved' &&
        publishedPrice('priceAmount' in o?o.priceAmount:o.pricePerDay) &&
        /^(https:\/\/|\/(?!\/))/.test(o.image),
    )
    .slice(0, 3);
  if(!home&&!options.length)return null;
  const local = ctx.region === 'phuket';
  const sections = {
    homes: t('Комплексы', 'Residences'),
    dining: t('Рестораны', 'Dining'),
    flowers: t('Букеты', 'Flowers'),
  };
  return (
    <section data-discover="" className="my-5 text-left min-w-0 text-ink">
      <h2 className="text-section">
        {home
          ? section==='homes'?t('Жилые комплексы Пхукета','Residences in Phuket'):section==='dining'?t('Рестораны Пхукета','Dining in Phuket'):t('Цветы на Пхукете','Flowers in Phuket')
          : t('Посмотрите также', 'Explore other options')}
      </h2>
      {!home && (
        <p className="text-sm text-muted mt-1">
          {t(
            'Эти варианты показаны без ваших фильтров.',
            'These suggestions are outside your filters.',
          )}
        </p>
      )}
      {options.length > 0 && (
        <>
          <div className="grid gap-2 my-3 lg:grid-cols-3">
            {options.map(({ listing: o, open }) => (
              <button
                type="button"
                key={o.id}
                onClick={open}
                className="flex lg:flex-col text-left overflow-hidden rounded-xl border bg-white"
              >
                <img
                  src={o.image}
                  alt=""
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  className="w-24 h-24 lg:w-full lg:h-40 object-cover shrink-0"
                  onError={(e) => {
                    e.currentTarget.hidden = true;
                  }}
                />
                <span className="p-3 text-sm break-words min-w-0">
                  <strong>{(lang === 'ru' && o.titleRu) || o.title}</strong>
                  <span className="block text-teal-800">
                    {o.area} · {t('от ', 'from ')}
                    {formatPrice(
                      'priceAmount' in o ? o.priceAmount : o.pricePerDay,
                    )}
                  </span>
                  {t('Выбрать дату', 'Choose date')} →
                </span>
              </button>
            ))}
          </div>
          <p className="text-sm mb-4">
            {t(
              'Доступность на ваши даты нужно проверить отдельно.',
              'Check availability for your dates separately.',
            )}
          </p>
        </>
      )}
      {home&&(local ? (
        <>
          <div className="flex gap-1 flex-wrap my-2">
            {(Object.keys(sections) as Section[]).map((id) => (
              <button
                type="button"
                key={id}
                aria-pressed={section === id}
                onClick={() => choose(id)}
                className="min-h-11 px-3 text-xs font-semibold rounded-full bg-stone-100 aria-pressed:bg-teal-800 aria-pressed:text-white"
              >
                {sections[id]}
              </button>
            ))}
          </div>
          <Suspense
            fallback={
              <p role="status">
                {t('Загружаем подборку…', 'Loading suggestions…')}
              </p>
            }
          >
            <Directory
              key={section}
              section={section}
              destinationId={ctx.region}
              compact
            />
          </Suspense>
        </>
      ) : (
        <div className="grid grid-cols-3 gap-2 my-3">
          {hubs.map((h) => (
            <button
              key={h.id}
              type="button"
              onClick={() => ctx.open(h.id)}
              className="text-xs break-words"
            >
              <img
                src={'/demo/' + h.photo + '.webp'}
                alt=""
                className="aspect-square object-cover rounded-xl mb-2"
              />
              {t(h.ru, h.en)}
            </button>
          ))}
        </div>
      ))}
    </section>
  );
}

export function Suggestions({
  items,
  services,
  tours,
  search,
}: {
  items: Record<'homes' | 'services' | 'experiences', string[]>;
  services: CatalogOffering[];
  tours: CatalogOffering[];
  search: (group: 'services' | 'experiences', query: string) => void;
}) {
  const { t, lang } = useLanguage();
  const { formatPrice } = useCurrency();
  const ctx=useContext(BrowseContext);
  const state=useContext(CatalogState);
  if(!ctx)return null
  return <>{(['experiences','services'] as const).map(group=>{
    const experiences=group==='experiences'
    const keys=experiences?['yachts','tours','restaurants']:['transfers','car-rental','fast-track']
    const rows=experiences?tours:services
    const {picks}=recommendationShelf(state==='ready'?rows:[],items[group],ctx.region)
    const categories=ctx.region==='phuket'?keys.map(k=>niches.find(n=>n[1]===k)!).filter(n=>!picks.some(o=>o.verticalId===n[5])):[]
    return <div key={group} className="empty:hidden min-w-0">
     <HomeRail id={group} title={experiences?t('Популярные впечатления','Popular experiences'):t('Востребованные услуги','Popular services')} all={()=>ctx.open(group)}>
      {picks.map(o=><button type="button" key={o.id} data-offer-card="" className="text-left" onClick={()=>search(group,o.title)}>
       <img src={o.image} alt="" loading="lazy" referrerPolicy="no-referrer" onError={e=>{e.currentTarget.hidden=true}}/>
       <span className="block p-3"><strong className="block line-clamp-2">{lang==='ru'&&o.titleRu||o.title}</strong>
        <span className="text-sm text-brand">{formatPrice(o.priceAmount)} · {o.area}</span></span>
      </button>)}
      {categories.map(n=><button type="button" key={n[1]} className="text-left" onClick={()=>ctx.open(n)}>
       <img src={'/demo/'+n[6]+'.webp'} loading="lazy" alt=""/>
       <span className="block p-3"><strong className="block">{t(n[2],n[3])}</strong><span className="text-sm text-brand">{t('Открыть раздел','Browse category')} →</span></span>
      </button>)}
     </HomeRail>
    </div>
  })}</>
}
