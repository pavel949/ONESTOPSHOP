import { WholePhoto } from './WholePhoto';
import { baht, thb } from '../domain/thb';
import { responsive } from '../utils/responsiveImage';
import type {ResortEnquiry} from '../domain/resortLookup'
import {RequestReview,ScheduleDraft} from './RequestReview'
import {forgetSchedule} from '../domain/requestDraft'
import {BookingDate,RequestReceipt} from './RequestFields'
import {useStock,refreshStock} from './StockStore'
import {nightTaken,stayPrice} from '../domain/managedStock'
import {ResidenceCounts} from './ResidenceCounts'
import {defaultFlowers} from './FlowerSelection'
import {selectFlowers,validFlowerRequest} from '../domain/flowerSelection'
import {StayFields} from './StayFields'
import {StayDates} from './ResortListing'
import {buildAdminWhatsAppUrl} from '../utils/contactRouting'
import {track} from '../utils/analytics'
import {Layantara} from './Layantara'
import {Development} from './Development'
import type {useMarketResults} from './MarketResults';
import { GuideContact } from './GuideContact';
import { GuestRequests, guestCancelled } from './GuestRequest';
import { GuestContactFields, replyText, useGuestContact } from './GuestContact';
import { button } from './kit';
export { GuideContact };
import React, { useState, useRef, useEffect } from 'react';
import { MARKET_CTA_CLASS, MARKET_GRID_CLASS, UnifiedMarketCard } from './UnifiedMarketCard';
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Images,
  X,
  Copy,
  Check,
  MessageCircle,
} from 'lucide-react';
import { useLanguage } from '../i18n';
import { useCurrency } from '../currency';
import {
  addressOf,
  findCards,
  directions,
  reviewedOn,
  type Section,
} from '../data/bangGuide';
import type { BangCard } from '../data/bangTypes';
import { homes } from '../data/bangGuide';
import type { DeliveryPoint } from '../domain/deliveryPoint';

const PlaceRequestForm = React.lazy(() => import('./PlaceRequestForm'));

/** Property keeps baht; bouquets and menus follow the currency the guest picked, like every other card. */
const price = thb;
export function AddressPresets({
  destinationId,
  onChoose,
}: {
  destinationId?: string;
  onChoose: (address: string, point?: DeliveryPoint) => void;
}) {
  const { t } = useLanguage();
  if (destinationId !== 'phuket') return null;
  return (
    <label className="block text-xs font-semibold">
      {t('Выбрать адрес комплекса', 'Use a residence address')}
      <select
        className="block my-1 rounded-ctl border border-line w-full min-h-11 px-2 bg-white"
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
          {t('Выбрать на Пхукете…', 'Choose in Phuket…')}
        </option>
        {homes.map((r) => (
          <option key={r.id} value={r.id}>
            {r.name}
          </option>
        ))}
      </select>
      <span className="font-normal">
        {t(
          'Укажите корпус и номер квартиры или виллы в комментарии. Проверьте на карте, где находится вход.',
          'Add the building and unit in notes. Check the entrance on the map.',
        )}
      </span>
    </label>
  );
}
type DiningPrefs={ids:Set<string>;day:string;party:number}
function Details({ item, close, askTable }: { item: BangCard; close: () => void; askTable: (item: BangCard) => void }) {
  const { t, lang } = useLanguage();
  const ref = useRef<HTMLDialogElement>(null);
  const [index, setIndex] = useState(0);
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState(false);
  const contact = React.useContext(GuideContact);
  const linked = item.project && contact?.linkedProject?.(item.id);
  // A table or a bouquet is chosen on the card, so its request comes before the reference details.
  const orderFirst = !item.project && !!(item.cuisine || item.productType);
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
    'absolute flex items-center justify-center w-11 h-11 rounded-full bg-white/95 text-ink shadow-sm';
  return (
    <dialog
      ref={ref}
      aria-label={item.name}
      className="m-auto w-[94vw] max-w-2xl max-h-[90dvh] rounded-sheet bg-white text-ink backdrop:bg-black/60 overscroll-contain"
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
        <div className={'relative overflow-hidden bg-wash ' + (orderFirst ? 'h-[min(28dvh,300px)]' : 'h-[min(43dvh,410px)]')}>
          <WholePhoto src={item.images[index]} alt={item.name + ' · ' + (index + 1)}/>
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
          {item.id === 'sudara-residences-phuket' && (
            <nav
              className="flex gap-2 flex-wrap"
              aria-label={t('Разделы галереи', 'Gallery sections')}
            >
              {[
                [0, t('Галерея', 'Gallery')],
                [16, t('Генплан', 'Master plan')],
                [17, t('Планировки', 'Floor plans')],
                [20, t('Карта', 'Map')],
              ].map(([pos, label]) => (
                <button
                  type="button"
                  className="min-h-11 rounded-full px-3 border text-sm"
                  key={pos}
                  onClick={() => {
                    setIndex(Number(pos));
                    ref.current?.scrollTo(0, 0);
                  }}
                >
                  {label}
                </button>
              ))}
              {index >= 16 && !item.images[index].startsWith('data:') && (
                <a
                  className="underline p-3"
                  href={item.images[index]}
                  target="_blank"
                  rel="noreferrer"
                >
                  {t('Увеличить', 'Enlarge')}
                </a>
              )}
            </nav>
          )}
          {item.supplier && (
            <p className="text-sm font-semibold text-brand">
              {item.supplier}
            </p>
          )}
          <h3 className="text-2xl font-semibold">{item.name}</h3>
          {item.priceTHB != null && (
            <strong className="block text-lg text-brand">
              {item.productType?t('Ориентир · ','Estimate · '):''}{price(item.priceTHB)}
            </strong>
          )}
          <p className="text-sm leading-relaxed">
            {t(item.description, item.en)}
          </p>
          {item.cuisine && !item.productType ? <button type="button" className={button.primary+' w-full'} onClick={()=>askTable(item)}>{t('Запросить стол', 'Request a table')}</button> : orderFirst && <GuideRequest item={item}/>}
          <ul className="flex flex-wrap gap-2">
            {(lang === 'ru' ? item.tags : item.tagsEn.map(x=>t(x,x))).map((tag) => (
              <li
                className="rounded-ctl bg-brand-50 px-3 py-2 text-sm text-ink"
                key={tag}
              >
                {tag}
              </li>
            ))}
          </ul>
          <ProfileFields item={item} />
          <p className="text-sm">{item.address}</p>
          {!item.productType && (
            <div className="flex flex-wrap gap-2 text-sm">
              <a
                className="min-h-11 inline-flex gap-2 items-center px-3 border rounded-ctl"
                href={directions(item)}
                target="_blank"
                rel="noreferrer"
              >
                <MapPin size={16} />
                Google Maps
              </a>
              <button
                type="button"
                className="min-h-11 inline-flex gap-2 items-center px-3 border rounded-ctl"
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
          )}
          {manual && (
            <textarea
              readOnly
              className="w-full p-2 border"
              aria-label={t('Адрес', 'Address')}
              onFocus={(e) => e.target.select()}
              value={addressOf(item)}
            />
          )}
          {item.project && (
            <button
              type="button"
              className="min-h-12 w-full rounded-ctl bg-brand text-white"
              onClick={() => {
                close();
                contact?.openProject?.(linked?.propertyId??item.id);
              }}
            >
              {!linked?t('Открыть страницу комплекса','Open full residence page'):item.project?.propertyClass === 'villa'
                ? t('Виллы и предложения', 'Villas and offers')
                : t('Квартиры и предложения', 'Units and offers')}
            </button>
          )}
          {!orderFirst && <GuideRequest item={item}/>}
          {item.project && item.source && (
            <a
              className="min-h-12 flex items-center justify-center gap-2 rounded-ctl bg-brand text-white font-semibold"
              rel="noreferrer"
              target="_blank"
              href={item.source}
            >
              {t('Открыть источник', 'View source')}
              <ArrowUpRight size={18} />
            </a>
          )}
          <p className="text-xs text-muted">
            {reviewedOn} ·{' '}
            {t(
              'Перед заказом уточните у нас наличие и условия.',
              'For reference. Check terms with our team.',
            )}
          </p>
        </div>
      </div>
    </dialog>
  );
}

export function BangGuide({
  diningPrefs,
  flowers=defaultFlowers,
  pager,
  compact=false,
  embedded=false,
  section,
  destinationId,
  query = '',
  standalone = false,
  maxTHB,
  district = 'all',
  kind = 'all',
}: {
  diningPrefs?:DiningPrefs;
  flowers?:typeof defaultFlowers;
  section: Section;
  destinationId: string;
  query?: string;
  compact?: boolean;
  embedded?: boolean;
  pager?:ReturnType<typeof useMarketResults>;
  standalone?: boolean;
  maxTHB?: number;
  district?: string;
  kind?: string;
}) {
  const { t, lang } = useLanguage();
  const { formatPrice, ratesPerUsd } = useCurrency();
  const offerPrice = (baht: number) => ratesPerUsd.THB > 0 ? formatPrice(baht / ratesPerUsd.THB) : price(baht);
  const contact = React.useContext(GuideContact);
  const [item, select] = useState<BangCard>();
  const [table,askTable]=useState<BangCard>()
  const dialogs=<>
    {item&&<Details item={item} askTable={askTable} close={()=>select(undefined)}/>}
    {table&&<React.Suspense fallback={null}><PlaceRequestForm close={()=>askTable(undefined)} start={{date:diningPrefs?.day,guests:diningPrefs?.party||2}}
      venue={{id:'guide:'+table.id,kind:'table',destinationId,name:table.name,photo:table.images[0],note:table.area||''}}/></React.Suspense>}
  </>
  if (destinationId !== 'phuket') return null;
  const candidates = findCards(section, query, district, kind).filter(c=>!diningPrefs||diningPrefs.ids.has(c.id)).map((r): BangCard => {
    if (!r.project || !contact?.linkedProject?.(r.id)?.completed) return r;
    return {
      ...r,
      tags: ['Сдан', ...r.tags.filter((tag) => tag !== 'Строится')],
      tagsEn: [
        'Completed',
        ...r.tagsEn.filter((tag) => tag !== 'Under construction'),
      ],
      description:
        'Комплекс сдан. Характеристики указаны по проектной документации.',
      en: 'Handover confirmed. Specifications below come from project materials.',
    };
  });
  const rows=section==='flowers'&&!compact?selectFlowers(candidates,flowers.type,maxTHB?String(maxTHB):'',flowers.order,flowers.facets):candidates
  if (!candidates.length && !standalone) return null;
  if(compact) return <>
    <div className="grid gap-3 sm:grid-cols-3">
      {rows.slice(0,3).map(row=><button type="button" key={row.id} onClick={()=>select(row)}
        className="group flex sm:flex-col items-center sm:items-stretch text-left overflow-hidden rounded-ctl border border-line bg-white hover:border-brand hover:shadow-sm transition-all cursor-pointer">
        <img loading="lazy" alt="" {...responsive(row.images[0], '(min-width: 640px) 33vw, 96px')} className="w-24 h-24 sm:w-full sm:h-auto sm:aspect-[3/2] object-cover shrink-0"/>
        <span className="p-3.5 min-w-0 flex-1 flex flex-col gap-1"><strong className="block text-sm sm:text-base font-semibold text-ink break-words">{row.name}</strong>
          <span className="block text-xs font-semibold text-brand mt-auto pt-1">{row.priceTHB!=null?price(row.priceTHB)+' · ':''}{t('Открыть карточку','View card')} →</span></span>
      </button>)}
    </div>
    <p className="mt-2 text-xs text-muted">{t('Справочные карточки каталога. Уточним цены и наличие по вашему запросу.','Catalog reference cards. Prices and availability are confirmed on request.')}</p>
    {dialogs}
  </>;
  const title =
    section === 'homes'
      ? t('Жилые комплексы', 'Residences')
      : section === 'flowers'
        ? t('Букеты и композиции под заказ', 'Bouquets and arrangements to order')
        : t('Рестораны', 'Restaurants');
  // Restaurants stand in the one grid of the page; its other cards come from the catalogue and the hotels.
  const inGrid = embedded && section === 'dining';
  const hideHeader = section === 'flowers' || inGrid;
  const cards = (pager?.visible('guide',rows)??rows).map((row) => {
    const tags = (lang === 'ru' ? row.tags : row.tagsEn.map(x => t(x, x))).slice(0, 2).join(' · ');
    const open = () => row.project && contact?.openProject ? contact.openProject(row.id) : select(row);
    const act = (e:React.MouseEvent) => { e.stopPropagation(); if (section === 'dining') askTable(row); else open(); };
    return <UnifiedMarketCard key={row.id} squareMedia={section === 'flowers'} onCardClick={open}
      media={<img {...responsive(row.images[0], '(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw')} loading="lazy" decoding="async" alt={row.name}
        className="size-full object-cover motion-safe:transition-transform group-hover:scale-[1.03]"/>}
      mediaOverlays={row.images.length > 1 && <span className="pointer-events-none absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-full bg-ink/75 px-2 py-1 text-xs font-semibold text-white tabular-nums">
        <Images size={13} aria-hidden="true"/>{row.images.length}</span>}
      eyebrow={section === 'flowers' ? row.supplier || t('Пхукет', 'Phuket') : [row.area || t('Пхукет', 'Phuket'), tags].filter(Boolean).join(' · ')}
      title={row.name} onTitleClick={(e) => { e.stopPropagation(); open(); }}
      facts={section === 'flowers' ? tags : section === 'homes' ? t(row.description, row.en) : row.address}
      price={row.priceTHB != null ? '≈ ' + offerPrice(row.priceTHB)
        : section === 'dining' ? <span className="text-sm font-medium text-muted">{t('Столик через нас', 'Booked through us')}</span>
        : section === 'homes' ? <ResidenceCounts id={row.id}/> : undefined}
      action={<button type="button" data-offer-action="" onClick={act} className={MARKET_CTA_CLASS}>
        {section === 'dining' ? t('Запросить стол', 'Request a table') : section === 'flowers' ? t('Уточнить доставку', 'Check delivery') : t('О проекте', 'Explore project')}</button>}/>;
  });
  return (
    <section
      data-guide={section}
      aria-label={title}
      className={inGrid ? 'contents' : hideHeader ? 'min-w-0 text-ink' : 'min-w-0 text-ink my-5'}
    >
      {!hideHeader && (
        <>
          <p className="text-xs font-semibold tracking-widest uppercase text-brand">
            {section === 'homes' ? t('Пхукет', 'Phuket') : t('Пхукет   /   Бангтао', 'Phuket   /   Bang Tao')}
          </p>
          <h2 className="font-semibold text-2xl sm:text-3xl tracking-tight my-2">
            {title}{' '}
            <span className="text-base font-normal text-muted">{rows.length}</span>
          </h2>
          <p className="mb-4 text-sm text-muted">
            {section === 'homes'
              ? t('Выберите комплекс, чтобы посмотреть фотографии и узнать, что есть на территории. Цены указаны в предложениях квартир и вилл.', 'Residence directory · check individual apartment and villa listings for availability')
              : t('Перед заказом мы уточним цену и наличие.', 'Local guide · confirm availability and prices')}
          </p>
        </>
      )}
      <div className={inGrid ? 'contents' : MARKET_GRID_CLASS}>{cards}</div>
      <div className="col-span-full empty:hidden">{pager?.more('guide',rows.length)}</div>
      {section==='flowers'&&<p className="mt-3 text-sm text-muted">{t('Цены ориентировочные, без доставки. Флорист подтвердит состав, стоимость и время. Заявка не резервирует цветы.','Estimates, delivery excluded. The florist will confirm the arrangement, price and time. An enquiry does not reserve flowers.')}</p>}
      {dialogs}
    </section>
  );
}

export function ProfileFields({ item,onChoice,offers,onResortEnquiry }: { onResortEnquiry?:(value:ResortEnquiry|undefined)=>void; offers?: React.ReactNode; onChoice?:(s:string)=>void; item: BangCard }) {
  const { lang, t } = useLanguage();
  const p = item.project;
  return (
    <div className="space-y-3 text-sm">
      {p && (
        <>
          <dl className="grid grid-cols-3 gap-2 rounded-card bg-wash p-3">
            {[
              p.propertyClass === 'villa'
                ? [t('Спальни', 'Bedrooms'), p.bedroomRange.join('–')]
                : [t('Корпуса', 'Buildings'), p.specifications.buildings],
              [t('Этажей', 'Floors'), p.specifications.floors],
              [
                p.propertyClass === 'villa'
                  ? t('Вилл', 'Villas')
                  : t('Квартир', 'Units'),
                p.specifications.totalUnits,
              ],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="text-xs">{k}</dt>
                <dd className="font-semibold text-xl">{v}</dd>
              </div>
            ))}
          </dl>
          {item.id==='layantara-villa-resort'&&<Layantara onEnquiry={onResortEnquiry}/>}
          {item.development&&<Development item={item} onChoice={onChoice} offers={offers}/>}
          {p.details?.map(d=>{
            const body=t(d.ru,d.en)
            const cut=body.indexOf('. ')
            if(!item.development||cut<1)return <p key={d.en} className="leading-relaxed">{body}</p>
            return <details key={d.en} className="border-b border-line">
              <summary className="cursor-pointer py-3 font-semibold">{body.slice(0,cut)}</summary>
              <p className="pb-4 leading-relaxed">{body.slice(cut+2)}</p>
            </details>
          })}
          {p.buildingLabels?.length > 0 && (
            <p>{p.buildingLabels.join(' · ')}</p>
          )}
          <h4 className="font-semibold">
            {t('Инфраструктура комплекса', 'Facilities')}
          </h4>
          <ul className="list-disc pl-5 grid sm:grid-cols-2 gap-x-4">
            {(lang === 'ru' ? p.amenities : p.amenitiesEn.map(x=>t(x,x))).map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
          {item.development&&<img loading="lazy" className="w-full rounded-card aspect-[5/2] object-cover" src={item.development.clubImage} alt={item.name+' · The Pavilion'}/>}
          <h4 className="font-semibold">{t('Рядом', 'Nearby')}</h4>
          {item.development&&<a className="block" href={directions(item)} target="_blank" rel="noreferrer">
            <img className="w-full rounded-card" loading="lazy" src={item.development.areaMap} alt={t('Карта района','Area map')}/>
            <span className="block py-3 text-brand font-semibold">Google Maps ↗</span>
          </a>}
          <p>{(lang === 'ru' ? p.nearby : p.nearbyEn.map(x=>t(x,x))).join(' · ')}</p>
          <h4 className="font-semibold">
            {p.developerRole === 'operator'
              ? t('Оператор', 'Operator')
              : p.developerRole === 'brand'
                ? t('Застройщик и бренд', 'Developer and brand')
                : t('Застройщик', 'Developer')}{' '}
            ·{' '}
            <a
              href={p.developerWebsite}
              rel="noreferrer"
              target="_blank"
              className="underline"
            >
              {p.developerOrBrand}
            </a>
          </h4>
          <p>{t(p.developerDescription, p.developerDescriptionEn)}</p>
        </>
      )}
      {item.deliveryTerms && (
        <p>
          {t(item.deliveryTerms, item.deliveryTermsEn || item.deliveryTerms)}
        </p>
      )}
      {item.composition && lang === 'en' && (
        <p>{item.composition.join(' · ')}</p>
      )}
      {item.openingHours && lang === 'en' && <p>{item.openingHours}</p>}
    </div>
  );
}

export function GuideRequest({ resortEnquiry,stockId,item,intent,selection,unitName,capacity,initialNote="" }: { resortEnquiry?:ResortEnquiry;stockId?:string;unitName?:string;capacity?:number;selection?:string; initialNote?:string; item: BangCard;intent?:"rent"|"buy" }) {
  const contact = React.useContext(GuideContact);
  const guestRequests = React.useContext(GuestRequests);
  const guestContact = useGuestContact();
  const { t } = useLanguage();
  const stay=React.useContext(StayDates)
  const rent=intent==='rent' && item.id!=='layantara-villa-resort' && !!item.project
  const [arrival,arrive]=useState(stay?.from||'')
  const [departure,depart]=useState(stay?.until||'')
  const [party,count]=useState(stay?.guests||2)
  const today=new Date(Date.now()+7*3600000).toISOString().slice(0,10)
  const flower=!!item.productType
  const [photoApproval,askPhoto]=useState(false)
  const [approveChanges,askChanges]=useState(false)
  const [day,setDay]=useState('')
  const [area,setArea]=useState('')
  const [timeWindow,setWindow]=useState('')
  const stock=useStock()
  const quote=stockId?stayPrice(stock,stockId,today,{from:arrival,until:departure}):undefined
  const quoted=quote&&'satang' in quote?(quote.kind==='night'?t('от ','From '):'')+baht(quote.satang)+' · '+(quote.kind==='total'?t('за весь срок','per stay'):quote.kind==='month'?t('за месяц','per month'):t('за ночь','per night')):''
  const invalid=quote?.kind==='closed'|| (flower?!validFlowerRequest(day,area,today):rent && (arrival<today||departure<=arrival||!Number.isInteger(party)||party<1||party>(capacity??39)||(!!unitName&&(Date.parse(departure)-Date.parse(arrival)>180*86400000))))
  React.useEffect(()=>{
    if(rent&&unitName&&arrival&&departure>arrival)stay?.update?.(arrival,departure,party)
  },[arrival,departure,party,unitName,rent])
  React.useEffect(()=>{
    if(rent&&!unitName&&stay){arrive(stay.from);depart(stay.until);count(stay.guests)}
  },[rent,unitName,stay?.from,stay?.until,stay?.guests])
  const rentBase=rent?arrival+' → '+departure+' · '+party+' '+t('гост.','guests'):''
  const resort = intent==='rent' && item.id==='layantara-villa-resort' ? resortEnquiry : undefined
  const summary=resort ? resort.detail : flower?[t('Доставка','Delivery'),day,area.trim(),timeWindow.trim(),
    photoApproval?t('Прошу прислать фото перед отправкой','Please send a photo before dispatch'):'',
    approveChanges?t('Согласуйте со мной любые замены','Please confirm any substitutions with me'):'',
    item.priceTHB!=null?t('Ориентир ','Estimate ')+price(item.priceTHB):''].filter(Boolean).join(' · '):rent?rentBase+(quoted?' · '+quoted:''):''
  const reviewSummary=rent?rentBase:summary
  const [stockWarning,setStockWarning]=useState('')
  const [guestWarn,setGuestWarn]=useState('')
  React.useEffect(()=>{setStockWarning('')},[stockId,party,arrival,departure])
  React.useEffect(()=>{setGuestWarn('')},[guestContact.draft])
  const [receipt,thread]=useState<{id:string;title:string;detail:string}>()
  const [note, edit] = useState(initialNote);
  const [status, set] = useState<'idle' | 'busy' | 'sent' | 'error'>('idle');
  const lock = useRef(false);
  if (!contact) return null;
  const canSubmitDirect = contact.authenticated || guestRequests;
  if (status === 'sent')
    return (
      <div className="space-y-2">
        <RequestReceipt
          id={receipt?.id}
          title={receipt?.title||item.name}
          detail={[
            !contact.authenticated && guestContact.value
              ? replyText(guestContact.value, t)
              : t('Запрос отправлен команде. Дождитесь подтверждения условий.', 'Request sent. Wait for the team to confirm terms.'),
            receipt?.detail,
          ].filter(Boolean).join(' ')}
        />
        {receipt && <a className="inline-flex min-h-11 items-center text-brand underline" target="_blank" rel="noopener noreferrer"
          href={buildAdminWhatsAppUrl([t("По заявке","Regarding request")+" #"+receipt.id,receipt.title,receipt.detail].filter(Boolean).join("\n"))}>
          {t("Уточнить по заявке в WhatsApp","Follow up on WhatsApp")}
        </a>}
      </div>
    );
  const draftKey=JSON.stringify(['guide',item.id,unitName,intent])
  const subjectTitle = [intent==='rent'?t('Аренда','Rent'):intent==='buy'?t('Покупка','Buy'):'',item.name, unitName, item.supplier, item.area || 'Bangtao']
    .filter(Boolean)
    .join(' · ');
  const wa=(
      <a className={"flex min-h-12 items-center justify-center gap-2 rounded-ctl text-center font-semibold py-2 "+(canSubmitDirect?"border border-brand/30 bg-white text-brand":"bg-confirmed text-white")}
        target="_blank" rel="noopener noreferrer" data-request-whatsapp=""
        onClick={()=>track('contact_click',{channel:'whatsapp',project:item.id,kind:intent||'request'})}
        href={buildAdminWhatsAppUrl([t('Здравствуйте. Прошу уточнить наличие и условия','Hello! Please check availability and terms'),subjectTitle,invalid?'':summary,selection,note.trim()].filter(Boolean).join('\n'))}>
        <MessageCircle className="w-4 h-4" aria-hidden="true"/>
        {canSubmitDirect?t('Написать в WhatsApp','Message via WhatsApp'):t('WhatsApp — без регистрации','WhatsApp — no sign-up')}
      </a>)
  return (
    <div className="space-y-3 rounded-card bg-brand-50 p-3 text-sm [&_input]:text-base [&_select]:text-base [&_textarea]:text-base">
      {(rent||flower)&&<ScheduleDraft key={draftKey} id={draftKey} today={today}
        data={rent?{date:arrival,returnDate:departure,adults:String(party)}:{date:day}}
        apply={d=>{if(rent){arrive(d.date||'');depart(d.returnDate||'')}else{setDay(d.date||'')}
        if(d.adults)count(Number(d.adults))}}/>}
      {rent&&<StayFields t={t} from={arrival} until={departure} min={today} guests={party} maxGuests={capacity??39} maxNights={unitName?180:undefined} taken={stockId?night=>nightTaken(stock,stockId,night):undefined}
          onArrival={v=>{arrive(v);if(departure<=v)depart(v?new Date(Date.parse(v)+86400000).toISOString().slice(0,10):'')}} onDeparture={depart} onGuests={v=>count(Number(v))}/>}
      {stockWarning&&<p className="text-sm font-medium text-ochre" role="alert">{stockWarning}</p>}
      {stockId&&<p aria-live="polite" className="font-semibold">{quote?.kind==='closed'?t('Даты закрыты. Выберите другой период.','Dates blocked. Choose another period.'):quoted||t('Цена по запросу','Price on request')}</p>}
      {capacity&&party>capacity&&<p role="alert">{t("Превышена вместимость","Guest limit exceeded")} · {capacity}</p>}
      {flower&&<fieldset disabled={status==='busy'} className="grid gap-2">
        <legend className="font-semibold">{t('Уточнить цену с доставкой','Request a delivery quote')}</legend>
        <label>{t('Дата доставки на Пхукете','Delivery date in Phuket')}
          <BookingDate type="date" required min={today} className="block w-full min-w-0 rounded-card border bg-white p-3" value={day} onChange={e=>setDay(e.target.value)}/>
        </label>
        <label>{t('Район или отель','District or hotel')}
          <input required maxLength={120} className="block w-full rounded-ctl border bg-white p-3" value={area} onChange={e=>setArea(e.target.value)}/>
        </label>
        <label>{t('Желаемое время, необязательно','Preferred time, optional')}
          <input maxLength={50} className="block w-full rounded-ctl border bg-white p-3" value={timeWindow} onChange={e=>setWindow(e.target.value)}/>
        </label>
        <p>{t('Флорист проверит наличие и доставку. После согласования итоговой цены консьерж пришлёт инструкции по оплате.','The florist will confirm timing and price. No payment is due now.')}</p>
      <label className="min-h-11 flex items-center gap-2"><input type="checkbox" checked={photoApproval} onChange={e=>askPhoto(e.target.checked)}/>{t('Запросить фото перед отправкой','Request a photo before dispatch')}</label>
        <label className="min-h-11 flex items-center gap-2"><input type="checkbox" checked={approveChanges} onChange={e=>askChanges(e.target.checked)}/>{t('Согласовать со мной замену цветов','Ask me before replacing flowers')}</label>
      </fieldset>}
      <label className="block">
        {flower?t('Пожелания и текст открытки','Preferences and card message')
          : t('Что вы хотели бы уточнить?', 'Ask our team about availability and terms')}
        <textarea
          className="mt-2 w-full rounded-ctl border bg-white p-3"
          value={note}
          disabled={status === 'busy'}
          maxLength={1200}
          onChange={(e) => edit(e.target.value)}
          placeholder={flower?t('Например, согласовать замену цветов','For example, ask before substituting flowers')
            : t('Расскажите, что вам нужно и на какие даты', 'Dates and preferences')}
        />
      </label>
      {!contact.authenticated && guestRequests && (
        <GuestContactFields
          contact={guestContact}
          id={'guide-contact-' + item.id + (unitName ? '-' + unitName : '')}
          busy={status === 'busy'}
          signIn={() => void contact.signIn()}
        />
      )}
      {guestWarn && <p role="alert" className="text-sm font-medium text-danger">{guestWarn}</p>}
      {!invalid&&reviewSummary&&<RequestReview title={subjectTitle} body={[reviewSummary,selection,note.trim()].filter(Boolean).join('\n')}/>}
      {!canSubmitDirect&&wa}
      <button
        type="button"
        disabled={(canSubmitDirect&&invalid)||status === 'busy'}
        className={"w-full min-h-12 rounded-ctl font-semibold cursor-pointer disabled:opacity-50 "+(canSubmitDirect?"bg-brand hover:bg-brand-hover text-white":"border border-line bg-white text-ink")}
        onClick={async () => {
          if (lock.current) return;
          if (!contact.authenticated && !guestRequests) {
            lock.current = true;
            set('busy');
            try {
              await contact.signIn();
              set('idle');
            } finally {
              lock.current = false;
            }
            return;
          }
          if (!contact.authenticated && guestRequests && !guestContact.value) {
            setGuestWarn(t('Укажите имя и телефон с кодом страны.', 'Add your name and a phone number with the country code.'));
            return;
          }
          lock.current = true;
          setGuestWarn('');
          set('busy');
          try {
            if(stockId){
              const fresh=await refreshStock()
              const now=stayPrice(fresh,stockId,today,{from:arrival,until:departure})
              if(now.kind==='closed'||JSON.stringify(now)!==JSON.stringify(quote)||party>(fresh[stockId]?.profile?.capacity??capacity??39)){
                setStockWarning(now.kind==='closed'?t('Даты больше недоступны. Выберите другой период.','Dates are no longer available. Choose another stay.')
                  :party>(fresh[stockId]?.profile?.capacity??capacity??39)
                  ?t('Вместимость изменилась. Проверьте число гостей.','Capacity changed. Check the number of guests.')
                  :t('Цена изменилась. Проверьте новый расчёт и отправьте запрос повторно.','Price changed. Review the new estimate before submitting again.'))
                set('idle');return
              }
              setStockWarning('')
            }
            await contact.send({
              onCreated:id=>thread({id,title:subjectTitle,detail:[summary,selection].filter(Boolean).join(" · ")}),
              ...(!contact.authenticated && guestContact.value
                ? {
                    clientName: guestContact.value.name,
                    clientPhone: guestContact.value.phone,
                    guestChannel: guestContact.value.channel,
                  }
                : {}),
              ...(flower?{checkInDate:day}:{}),
              subjectTitle,
              ...(item.project
                ? {
                    enquiryType: rent||resort?'booking_inquiry':'property_question',
                    ...(resort?{checkInDate:resort.checkInDate,checkOutDate:resort.checkOutDate,
                      ...(resort.guests?{guests:resort.guests}:{}),...(resort.unitName?{unitName:resort.unitName}:{})}:{}),
                    ...(rent&&unitName?{unitName}:{}),
                    ...(rent&&stockId?{propertyCode:stockId}:{}),
                    ...(rent?{checkInDate:arrival,checkOutDate:departure,guests:party}:{}),
                    propertyId:
                      contact.linkedProject?.(item.id)?.propertyId ?? item.id,
                  }
                : {
                    enquiryType: item.productType
                      ? 'service_enquiry'
                      : 'experience_enquiry',
                    serviceId: item.id,
                  }),
              message: [
                t(
                  'Прошу уточнить наличие и условия',
                  'Please check availability and terms',
                ),
                subjectTitle,
                summary,
                selection,
                note.trim(),
                item.project && item.source,
              ]
                .filter(Boolean)
                .join('\n'),
            });
            forgetSchedule(draftKey);set('sent');
          } catch (err) {
            set(guestCancelled(err) ? 'idle' : 'error');
          } finally {
            lock.current = false;
          }
        }}
      >
        {canSubmitDirect
          ? status === 'busy'
            ? t('Отправляем…', 'Sending…')
            : flower?t('Запросить цену с доставкой','Request delivery quote'):t('Отправить запрос', 'Send enquiry')
          : t('Или войти и отправить заявку на сайте', 'Or sign in to send it here')}
      </button>
      {canSubmitDirect&&wa}
      {status === 'error' && (
        <p role="alert" className="text-sm text-danger">
          {contact.authenticated
            ? t('Прежде чем отправлять запрос ещё раз, проверьте его статус в личном кабинете.', 'Check your account before retrying.')
            : t('Не удалось отправить заявку. Проверьте связь или напишите нам в WhatsApp.', 'Could not send the request. Check your connection or message us on WhatsApp.')}
        </p>
      )}
    </div>
  );
}
