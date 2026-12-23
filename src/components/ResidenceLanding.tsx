import { responsive } from '../utils/responsiveImage';
import { StayHost } from './StayHost'
import type {ResortEnquiry} from '../domain/resortLookup'
import {CatalogState} from '../domain/catalogState'
import {useStock} from './StockStore'
import {stayTotal} from '../domain/managedStock'
import {residenceOffers} from '../domain/residenceOffers'
import {managedResales} from '../domain/managedResales'
import {ManagedResaleDetails} from './ManagedResaleCard'
import {ResidenceCounts,useResidenceInventory} from './ResidenceCounts'
import {StayDates} from './ResortListing'
import {StayFields} from './StayFields'
import { ManagedHomes } from './ManagedHomes'
import { configuredHomes } from '../domain/configuredHomes'
import { Layantara } from './Layantara';
import { LayantaraHero } from './LayantaraHero';
import { DevelopmentSummary, DevelopmentContact } from './Development';
import React, { useState } from 'react';
import { MapPin, ExternalLink, Compass } from 'lucide-react';
import { useLanguage } from '../i18n';
import { directions, homes } from '../data/bangGuide';
import type { BangCard } from '../data/bangTypes';
import { ProfileFields, GuideRequest } from './BangGuide';
import { GuideContact } from './GuideContact';

export function useResidence(id: string | null | undefined, region: string) {
  const context = React.useContext(GuideContact);
  if (!id || region !== 'phuket') return;
  const item = homes.find(
    (h) => h.id === id || context?.linkedProject?.(h.id)?.propertyId === id,
  );
  if (!item) return;
  const link = context?.linkedProject?.(item.id);
  return { item, linked: link?.propertyId };
}

export default function ResidenceLanding({
  item,
  purchaseContext = false,
  back,
}: {
  item: BangCard;
  purchaseContext?: boolean;
  back: () => void;
}) {
  const { lang, locale, t } = useLanguage();
  const openDevelopments = React.useContext(GuideContact)?.openDevelopments;
  const [returning, setReturning] = React.useState(false);
  React.useEffect(() => {
    const frame = requestAnimationFrame(() => setReturning(Boolean(window.history.state?.fromCatalogue)));
    return () => cancelAnimationFrame(frame);
  }, [item.id]);
  const catalog = !returning && !purchaseContext && item.development && openDevelopments;
  const [resortEnquiry,setResortEnquiry]=useState<ResortEnquiry>()
  const [selection,setSelection]=useState("")
  const [slide, show] = useState(0);
  const [intent, choose] = useState<'rent' | 'buy'>(purchaseContext||item.development?'buy':'rent');
  const [zoom, expand] = useState(false);
  const verified=React.useContext(CatalogState)==='ready'
  const resort=item.id==='layantara-villa-resort'
  const stay=React.useContext(StayDates)
  const touch=React.useRef(0)
  const stock=useStock()
  const managed=configuredHomes(stock)
  const {sales,live,canonical,withdrawn}=useResidenceInventory(item.id)
  const inventory=residenceOffers(canonical,live,withdrawn)
  const resales=managedResales.filter(u=>sales.some(s=>s.id===u.id&&s.project===u.project))
  const buyingResale=intent==='buy'&&resales.length>0
  const portfolio=managed.filter(u=>u.project===item.id)
  const apartments=portfolio.filter(u=>!stay||stayTotal(stock,u.id,stay.from,stay.until)!==-1)
  const matches=apartments.filter(u=>!stay||((!u.capacity||u.capacity>=stay.guests)&&(!stay.bedrooms||(u.bedrooms??0)>=stay.bedrooms)))
  const [all,setAll]=useState(false)
  React.useEffect(()=>setAll(false),[stay?.guests,stay?.bedrooms])
  const trip=stay?'&arrival='+stay.from+'&departure='+stay.until+'&guests='+stay.guests+'&beds='+stay.bedrooms:''
  const image = item.images[slide];
  const move = (n: number) =>
    show((slide + n + item.images.length) % item.images.length);
  return (
    <article className="space-y-6 pb-24 min-w-0">
      <button type="button" onClick={catalog || back} className="text-brand min-h-11">
        ← {returning ? t('К результатам поиска','Back to results') : purchaseContext ? t('К покупке недвижимости','Back to homes for sale') : catalog ? t('Новостройки','New developments') : t('Все комплексы', 'All residences')}
      </button>
      {resort ? (
        <LayantaraHero
          images={item.images}
          onOpenImage={(idx) => {
            show(idx);
            expand(true);
          }}
          gallery={() => {
            show(0);
            expand(true);
          }}
        />
      ) : (
        <>
      <header>
        <p className="text-sm text-brand mb-2">
          {t('Пхукет', 'Phuket')} ·{' '}
          {item.area === 'Bangtao'
            ? t('Банг-Тао / Лаян', 'Bang Tao / Layan')
            : item.area}
        </p>
        <h1 className="font-semibold text-2xl md:text-4xl tracking-tight">
          {item.name}
        </h1>
        <ResidenceCounts id={item.id}/>
        {intent==='rent'&&!item.development&&!purchaseContext&&<StayHost compact/>}
        {resales.map(u=><a key={u.id} className={buyingResale
          ? "inline-flex min-h-11 items-center text-brand font-semibold underline"
          : "mt-2 inline-flex flex-wrap min-h-11 items-center gap-1.5 rounded-ctl border border-brand/25 bg-brand-50 px-3.5 py-2 text-sm text-brand font-semibold hover:border-brand transition-colors"} href="#managed-sale" onClick={e=>{
          if(intent==='buy')return
          e.preventDefault()
          choose('buy')
          requestAnimationFrame(()=>document.getElementById('managed-sale')?.scrollIntoView({behavior:'smooth',block:'start'}))
        }}>
          {t('Купить','Buy')} {u.label || t('квартиру','apartment')} · {t('Лизхолд','Leasehold')} · {u.salePriceTHB.toLocaleString(locale)} ฿ →
        </a>)}
        {buyingResale&&portfolio.length>0&&<button type="button" onClick={()=>choose('rent')} className="block min-h-11 text-brand underline">{t('Посмотреть аренду','View rentals')}</button>}
        {item.development&&<p className="mt-2 text-sm font-medium text-brand">{t('Новостройка','New development')} · {item.development.tenures.join(' / ')} · {t('Планируемая передача ключей','Target handover')} {item.development.handoverQuarter.replace(/(\d+)-Q(\d)/,lang==='ru'?'$2 кв. $1':'Q$2 $1')}</p>}
      </header>
      {buyingResale&&<section id="managed-sale" className="space-y-4 scroll-mt-36">
        {resales.map(u=><ManagedResaleDetails key={u.id} unit={u}/>)}
      </section>}
      {buyingResale&&<h2 className="text-xl font-semibold pt-2">{t('О жилом комплексе','About the residence')} · {item.name}</h2>}
      {item.development && <DevelopmentSummary item={item}/>}
      <section className="grid gap-2 grid-cols-2 lg:grid-cols-4 rounded-card overflow-hidden">
        {item.images.slice(0, 5).map((src, i) => (
          <button
            key={src}
            type="button"
            onClick={() => {
              show(i);
              expand(true);
            }}
            className={'relative ' + (i === 0 ? 'col-span-2 row-span-2' : (item.development||portfolio.length>0)&&i!==4&&i!==1?'hidden lg:block':'')}
          >
            <img
              className="w-full h-full aspect-[3/2] object-cover"
              loading={i ? 'lazy' : 'eager'}
              {...responsive(src, '(min-width: 768px) 33vw, 50vw')}
              alt={item.name + ' · ' + (i + 1)}
            />
            {i === 4 && (
              <span className="absolute inset-0 bg-black/45 text-white flex justify-center items-center font-medium">
                {t('Все фото', 'All photos')} · {item.images.length}
              </span>
            )}
          </button>
        ))}
      </section>
      </>)}
      {item.development&&<nav className="flex gap-2 flex-wrap" aria-label={item.name}>
        {Object.entries({plans:t('Планировки','Floor plans'),prices:t('Цены','Prices'),broker:t('Сравнить предложения','Compare offers'),terms:t('Условия покупки','Purchase terms'),location:t('Построить маршрут','Directions'),media:t('Видео и 360°','Videos & 360°'),...(item.sourceDefaults?.construction?{progress:t('Ход строительства','Construction progress')}:{}),documents:t('Документы застройщика','Developer documents'),consult:t('Запросить просмотр','Request viewing')}).map(([id,label])=>
         <button key={id} type="button" className={'min-h-11 px-4 rounded-ctl text-sm font-semibold '+(id==='consult'?'bg-brand text-white':'bg-mist text-brand')} onClick={()=>{
          const section=document.getElementById(id)
          if(section instanceof HTMLDetailsElement)section.open=true
          section?.scrollIntoView({block:'start'})
         }}>{label}</button>)}
      </nav>}
      {zoom && (
        <dialog
          ref={(d) => {
            if (d && !d.open) d.showModal();
          }}
          onTouchStart={e=>touch.current=e.touches[0].clientX}
          onTouchEnd={e=>{const dx=e.changedTouches[0].clientX-touch.current;if(Math.abs(dx)>45)move(dx>0?-1:1)}}
          onCancel={() => expand(false)}
          className="m-auto rounded-card overflow-hidden bg-black text-white max-w-[96vw]"
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') move(-1);
            if (e.key === 'ArrowRight') move(1);
          }}
        >
          <img
            className="max-h-[75vh] max-w-full object-contain"
            src={image}
            alt={item.name}
          />
          <div className="flex justify-between items-center p-2">
            <button
              type="button"
              aria-label={t('Назад', 'Previous')}
              className="size-12"
              onClick={() => move(-1)}
            >
              ←
            </button>
            {slide + 1} / {item.images.length}
            <button
              type="button"
              aria-label={t('Далее', 'Next')}
              className="size-12"
              onClick={() => move(1)}
            >
              →
            </button>
            <button type="button" className="p-3" onClick={() => expand(false)}>
              {t('Закрыть', 'Close')}
            </button>
          </div>
        </dialog>
      )}

      {intent==='rent'&&portfolio.length>0&&<section className="space-y-3 min-w-0">
        <h2 className="text-2xl font-semibold">{t('Выберите квартиру','Choose an apartment')}</h2>
        <p className="text-sm text-brand">{t('Под нашим управлением на Пхукете','Managed by our Phuket team')} · {portfolio.length}</p>
        {stay?.update&&<div className="bg-mist rounded-card p-3">
          <StayFields t={t} wide from={stay.from} until={stay.until} min={new Date(Date.now()+7*3600000).toISOString().slice(0,10)}
            guests={stay.guests} maxGuests={30} maxNights={180}
            onArrival={v=>{if(v)stay.update?.(v,stay.until>v&&Date.parse(stay.until)-Date.parse(v)<=180*86400000?stay.until:new Date(Date.parse(v)+86400000).toISOString().slice(0,10),stay.guests)}}
            onDeparture={v=>stay.update?.(stay.from,v,stay.guests)}
            onGuests={v=>stay.update?.(stay.from,stay.until,Number(v))}/>
        </div>}
        {matches.length<apartments.length&&<div className="flex flex-wrap items-center gap-3">
          <span>{t('По числу гостей и спален','By guests and bedrooms')} · {matches.length} / {apartments.length}</span>
          <button type="button" className="text-brand underline min-h-11" onClick={()=>setAll(!all)}>{all?t('Только подходящие','Show matches'):t('Показать все квартиры','Show all apartments')}</button>
        </div>}
        {!apartments.length&&<p>{t('На эти даты все квартиры закрыты. Выберите другие даты.','All apartments are blocked for these dates. Choose other dates.')}</p>}
        {!!apartments.length&&!matches.length&&<a href="#consult" className="block font-semibold text-brand">{t('Запросить индивидуальный подбор','Request help finding a stay')} →</a>}
        <ManagedHomes project={item.id} units={all?apartments:matches}/>
      </section>}
      {resort ? (
        <Layantara
          onEnquiry={setResortEnquiry}
          overview={
            <div className="space-y-8">
              <div className="grid gap-8 lg:grid-cols-[minmax(0,1.6fr)_minmax(320px,1fr)] items-start">
                <section id="resort-overview" className="scroll-mt-24 space-y-6 min-w-0">
                  <div className="space-y-3">
                    <h2 className="text-2xl font-semibold tracking-tight text-ink">
                      {t('О курорте', 'About the resort')}
                    </h2>
                    <p className="text-sm sm:text-base text-body leading-relaxed">
                      {t(item.description, item.en)}
                    </p>
                    <p className="text-xs sm:text-sm text-muted">
                      {(lang === 'ru' ? item.tags : item.tagsEn.map((x) => t(x, x))).join(' · ')}
                    </p>
                    {item.project?.details?.map((d) => (
                      <p key={d.en} className="text-sm text-body leading-relaxed">
                        {t(d.ru, d.en)}
                      </p>
                    ))}
                  </div>

                  {item.project && (
                    <div className="grid gap-6 sm:grid-cols-2 pt-5 border-t border-line">
                      <div className="space-y-2.5">
                        <h3 className="text-sm font-semibold text-ink">
                          {t('Инфраструктура комплекса', 'Facilities')}
                        </h3>
                        <ul className="space-y-1.5 text-sm text-body">
                          {(lang === 'ru'
                            ? item.project.amenities
                            : item.project.amenitiesEn.map((x) => t(x, x))
                          ).map((a) => (
                            <li key={a} className="flex items-center gap-2">
                              <span className="text-brand" aria-hidden="true">·</span>
                              <span>{a}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div className="space-y-2.5">
                        <h3 className="text-sm font-semibold text-ink">
                          {t('Сервис и питание', 'Services & dining')}
                        </h3>
                        <ul className="space-y-1.5 text-sm text-body">
                          {[
                            t('Шаттл до пляжа Лаян (~7 мин)', 'Shuttle to Layan Beach (~7 min)'),
                            t('Консьерж 24/7', '24/7 on-site concierge'),
                            t('Завтрак и ежедневная уборка (до 29 ночей)', 'Breakfast & daily housekeeping (up to 29 nights)'),
                            t('Ресторан на территории', 'On-site restaurant'),
                            t('Доп. кровать и питомцы по согласованию', 'Extra bed & pets on prior request'),
                          ].map((line) => (
                            <li key={line} className="flex items-center gap-2">
                              <span className="text-brand" aria-hidden="true">·</span>
                              <span>{line}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  )}

                  {item.project && (
                    <div className="pt-5 border-t border-line space-y-1.5">
                      <h3 className="text-sm font-semibold text-ink">
                        {t('Оператор', 'Operator')} ·{' '}
                        <a
                          href={item.project.developerWebsite}
                          rel="noreferrer"
                          target="_blank"
                          className="text-brand hover:underline"
                        >
                          {item.project.developerOrBrand}
                        </a>
                      </h3>
                      <p className="text-sm text-body leading-relaxed">
                        {t(item.project.developerDescription, item.project.developerDescriptionEn)}
                      </p>
                    </div>
                  )}
                </section>

                <aside
                  id="consult"
                  className="rounded-card border border-line bg-white p-5 space-y-3 lg:sticky lg:top-24 scroll-mt-24"
                >
                  {purchaseContext ? (
                    <>
                      <p className="text-sm text-body">
                        {verified
                          ? t('Виллы доступны для запроса аренды.', 'Villa rentals are available on request.')
                          : t('Не удалось проверить предложения продажи.', 'Sale listings could not be verified.')}
                      </p>
                      <a
                        className="inline-flex items-center min-h-11 text-sm text-brand font-semibold underline"
                        href={'/?lang=' + locale + '&tab=stays&view=projects&project=' + item.id + trip}
                      >
                        {t('Выбрать виллу для аренды', 'Browse villa rentals')} →
                      </a>
                    </>
                  ) : (
                    <>
                      <h2 className="font-semibold text-xl text-ink">
                        {t('Связаться с хостом', 'Contact your host')}
                      </h2>
                      <StayHost compact />
                      <p className="text-sm text-muted leading-relaxed">
                        {t(
                          'Укажите предпочтения по кроватям и возраст детей. Если нужно несколько вилл рядом, мы проверим их расположение.',
                          'Tell us your bedding preferences and children’s ages. If you need several villas together, we’ll check their locations.',
                        )}
                      </p>
                      <GuideRequest
                        resortEnquiry={resortEnquiry}
                        selection={selection}
                        item={item}
                        intent={intent}
                      />
                    </>
                  )}
                </aside>
              </div>

              <section id="location" className="scroll-mt-24 pt-6 border-t border-line space-y-4">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div className="space-y-1">
                    <h2 className="text-2xl font-semibold tracking-tight text-ink">
                      {t('Локация и рядом', 'Location & nearby')}
                    </h2>
                    <p className="text-sm text-muted inline-flex items-center gap-1.5">
                      <MapPin className="w-4 h-4 text-brand shrink-0" aria-hidden="true" />
                      <span>{item.address}</span>
                    </p>
                  </div>
                  <a
                    href={directions(item)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 min-h-10 px-4 rounded-ctl border border-line hover:border-brand text-sm font-medium text-brand transition-colors whitespace-nowrap"
                  >
                    <Compass className="w-4 h-4" aria-hidden="true" />
                    <span>{t('Построить маршрут', 'Directions')}</span>
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                </div>

                <div className="grid gap-3 sm:grid-cols-3 text-sm tabular-nums">
                  {[
                    [t('Пляж Лаян', 'Layan Beach'), t('~7 мин на шаттле', '~7 min by shuttle')],
                    [t('Лагуна и Банг-Тао', 'Laguna & Bang Tao'), t('~10 мин на машине', '~10 min by car')],
                    [t('Аэропорт Пхукета', 'Phuket Airport'), t('~25 мин на машине', '~25 min by car')],
                  ].map(([place, time]) => (
                    <div key={place} className="rounded-card bg-mist p-4">
                      <strong className="block font-semibold text-ink">{place}</strong>
                      <span className="text-xs text-muted">{time}</span>
                    </div>
                  ))}
                </div>

                {item.project && (
                  <p className="text-xs text-muted">
                    {t('Рядом', 'Nearby')}:{' '}
                    {(lang === 'ru' ? item.project.nearby : item.project.nearbyEn.map((x) => t(x, x))).join(' · ')}
                  </p>
                )}
              </section>
            </div>
          }
        />
      ) : (
      <div className={buyingResale?"min-w-0":"grid gap-6 lg:grid-cols-[minmax(0,1.7fr)_minmax(320px,1fr)] items-start"}>
        <div className="space-y-5 min-w-0">
          <h2 className="text-xl font-semibold">
            {t('О комплексе', 'Overview')}
          </h2>
          <p>{t(item.description,item.en)}</p>
          <div className="flex flex-wrap gap-2">
            {(lang === 'ru' ? item.tags : item.tagsEn.map(x=>t(x,x))).map((tag) => (
              <span
                className="text-sm rounded-full px-3 py-2 bg-brand-50 text-brand"
                key={tag}
              >
                {tag}
              </span>
            ))}
          </div>
          <a
            id="location" style={{scrollMarginTop:144}}
            href={directions(item)}
            target="_blank"
            rel="noreferrer"
            className="block scroll-mt-36 rounded-card p-4 border hover:border-brand"
          >
            {item.address}
            <span className="block mt-2 text-brand">
              {t('Построить маршрут', 'Directions')} ↗
            </span>
          </a>

          <ProfileFields item={item} onChoice={setSelection} onResortEnquiry={setResortEnquiry} />
          {intent==='rent'&&!item.development&&<><h2 className="text-lg font-semibold">
            {t('Правила проживания', 'House rules')}
          </h2>
          <p>
            {t(
              'Правила комплекса пока не опубликованы. До бронирования уточните минимальный срок аренды, условия заселения, размещение с животными, парковку и доступ к бассейну.',
              'Rules have not yet been published. Ask about minimum stays, check-in, pets, parking and pool access before booking.',
            )}
          </p></>}
        </div>
        {!buyingResale&&<aside id="consult" className="rounded-card p-4 border space-y-3 lg:sticky lg:top-32 scroll-mt-36">
          {item.development?<DevelopmentContact item={item} selection={selection}/>:<>
          <h2 className="font-semibold text-xl">
            {t('Предложения в комплексе', 'Listings')}
          </h2>
          <div className="grid grid-cols-2 bg-wash rounded-card p-1">
            {(['rent', 'buy'] as const).map((k) => (
              <button
                key={k}
                type="button"
                className="rounded-ctl min-h-11 aria-pressed:bg-brand-hover aria-pressed:text-white"
                aria-pressed={k === intent}
                onClick={() => {
                  choose(k)
                  if(k==='buy'&&resales.length)requestAnimationFrame(()=>document.getElementById('managed-sale')?.scrollIntoView())
                }}
              >
                {k === 'rent' ? t('Аренда', 'Rent') : t('Покупка', 'Buy')}
              </button>
            ))}
          </div>
          <p className="text-sm">
            {!verified?t('Наличие уточняется по запросу.','Ask us to check availability.'):intent === 'rent' && managed.some(u=>u.project===item.id)
              ? t('Выберите квартиру в разделе апартаментов или отправьте общий запрос.', 'Choose an apartment or send a general enquiry.')
              : intent === 'rent'
              ? t(
                  'Пока нет опубликованных вариантов аренды. Укажите даты и число гостей.',
                  'No rentals listed yet. Send your dates and guest count.',
                )
              : inventory.sale>0
              ? t('Укажите бюджет и число спален, чтобы получить подборку предложений продажи.', 'Share your budget and bedroom count for a selection of homes for sale.')
              : t(
                  'Пока нет опубликованных предложений продажи. Укажите бюджет и число спален.',
                  'No sale listings yet. Send your budget and bedroom count.',
                )}
          </p>
          </>}
          <GuideRequest resortEnquiry={resortEnquiry} selection={selection} item={item} intent={intent} />
        </aside>}
      </div>
      )}
      <section className="space-y-4 pt-6 border-t border-line">
        <h2 className="text-xl font-semibold text-ink">
          {t('Другие комплексы на Пхукете', 'More residences in Phuket')}
        </h2>
        <div className="grid gap-5 sm:grid-cols-3">
          {homes
            .filter((h) => h.id !== item.id)
            .sort((a, b) => Number(b.area === item.area) - Number(a.area === item.area))
            .slice(0, 3)
            .map((h) => (
              <a
                className="group block rounded-card bg-white border border-line hover:border-brand/40 hover:shadow-md overflow-hidden transition-all"
                href={
                  '/?lang=' +
                  locale +
                  (intent === 'buy'
                    ? '&tab=investments&inv=directory&project='
                    : '&tab=stays&view=projects&project=') +
                  h.id +
                  (intent === 'buy' ? '' : trip)
                }
                key={h.id}
              >
                <div className="aspect-[4/3] w-full overflow-hidden bg-mist">
                  <img
                    alt={h.name}
                    loading="lazy"
                    decoding="async"
                    {...responsive(h.images[0], '(min-width: 768px) 33vw, 100vw')}
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                  />
                </div>
                <div className="p-3.5 space-y-1">
                  <p className="text-xs text-muted">
                    {h.area === 'Bangtao'
                      ? t('Банг-Тао / Лаян', 'Bang Tao / Layan')
                      : h.area}
                  </p>
                  <strong className="block text-sm font-semibold text-ink group-hover:text-brand transition-colors">
                    {h.name}
                  </strong>
                  <p className="text-xs text-muted truncate">
                    {(lang === 'ru' ? h.tags : h.tagsEn).slice(0, 2).join(' · ')}
                  </p>
                </div>
              </a>
            ))}
        </div>
      </section>
    </article>
  );
}
