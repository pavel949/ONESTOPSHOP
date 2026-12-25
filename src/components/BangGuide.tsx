import { WholePhoto } from './WholePhoto';
import { baht, thb } from '../domain/thb';
import { responsive } from '../utils/responsiveImage';
import type {ResortEnquiry} from '../domain/resortLookup'
import {RequestReview,ScheduleDraft} from './RequestReview'
import {forgetSchedule} from '../domain/requestDraft'
import {BookingDate,RequestReceipt} from './RequestFields'
import {useStock,refreshStock} from './StockStore'
import {stayPrice} from '../domain/managedStock'
import {ResidenceCounts} from './ResidenceCounts'
import {defaultFlowers,FlowerSelection} from './FlowerSelection'
import {selectFlowers,validFlowerRequest} from '../domain/flowerSelection'
import {StayFields} from './StayFields'
import {StayDates} from './ResortListing'
import {buildAdminWhatsAppUrl} from '../utils/contactRouting'
import {track} from '../utils/analytics'
import {Layantara} from './Layantara'
import {Development} from './Development'
import type {useMarketResults} from './MarketResults';
import { GuideContact } from './GuideContact';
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
function Details({ item, close,diningPrefs }: { diningPrefs?:DiningPrefs;item: BangCard; close: () => void }) {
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
          {orderFirst && <GuideRequest item={item} diningPrefs={diningPrefs}/>}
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
          {!orderFirst && <GuideRequest item={item} diningPrefs={diningPrefs}/>}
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
  const [flowers,filterFlowers]=useState(defaultFlowers)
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
    {item&&<Details diningPrefs={diningPrefs} item={item} close={()=>select(undefined)}/>}
  </>;
  const title =
    section === 'homes'
      ? t('Жилые комплексы', 'Residences')
      : section === 'flowers'
        ? t('Букеты и композиции под заказ', 'Bouquets and arrangements to order')
        : t('Рестораны', 'Restaurants');
  const hideHeader = embedded && section === 'dining';
  return (
    <section
      data-guide={section}
      aria-label={title}
      className={hideHeader ? 'min-w-0 text-ink' : 'min-w-0 text-ink my-5'}
    >
      {!hideHeader && (
        <>
          <p className={section==='flowers'?'hidden':'text-xs font-semibold tracking-widest uppercase text-brand'}>
            {section === 'homes'||section==='flowers'
              ? t('Пхукет', 'Phuket')
              : t('Пхукет   /   Бангтао', 'Phuket   /   Bang Tao')}
          </p>
          <h2 className={section==='flowers'?'font-semibold text-base mb-1':'font-semibold text-2xl sm:text-3xl tracking-tight my-2'}>
            {title}{' '}
            <span className="text-base font-normal text-muted">
              {rows.length}
            </span>
          </h2>
          <p className="mb-4 text-sm text-muted">
            {section==='flowers'?t('Цены ориентировочные, без доставки. Флорист подтвердит состав, стоимость и время. Заявка не резервирует цветы.','Estimates, delivery excluded. The florist will confirm the arrangement, price and time. An enquiry does not reserve flowers.'):t(
              section === 'homes'
                ? 'Выберите комплекс, чтобы посмотреть фотографии и узнать, что есть на территории. Цены указаны в предложениях квартир и вилл.'
                : 'Перед заказом мы уточним цену и наличие.',
              section === 'homes'
                ? 'Residence directory · check individual apartment and villa listings for availability'
                : 'Local guide · confirm availability and prices',
            )}
          </p>
        </>
      )}
      {section==='flowers'&&<FlowerSelection capped={!!maxTHB} candidates={candidates} value={flowers} change={filterFlowers} count={rows.length}/>}
      {section==='dining' ? (
        <div className={MARKET_GRID_CLASS}>
          {(pager?.visible('guide',rows)??rows).map((row) => {
            const tags = (lang === 'ru' ? row.tags : row.tagsEn.map(x => t(x, x))).slice(0, 2).join(' · ');
            const eyebrow = [row.area || t('Пхукет', 'Phuket'), tags].filter(Boolean).join(' · ');
            const openRow = () => select(row);
            return (
              <UnifiedMarketCard
                key={row.id}
                onCardClick={openRow}
                media={
                  <img
                    {...responsive(row.images[0], '(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw')}
                    className="w-full h-full object-cover motion-safe:transition-transform group-hover:scale-[1.03]"
                    loading="lazy"
                    decoding="async"
                    alt={row.name}
                  />
                }
                mediaOverlays={
                  row.images.length > 1 ? (
                    <span className="pointer-events-none absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 bg-ink/75 text-xs font-semibold text-white px-2 py-1 rounded-full tabular-nums">
                      <Images size={13} aria-hidden="true" />
                      {row.images.length}
                    </span>
                  ) : undefined
                }
                eyebrow={eyebrow}
                title={row.name}
                onTitleClick={(e) => {
                  e.stopPropagation();
                  openRow();
                }}
                facts={row.address}
                price={row.priceTHB != null ? <span className="tabular-nums">≈ {offerPrice(row.priceTHB)}</span> : (
                  <span className="font-sans text-xs font-medium text-muted">{t('Столик через нас', 'Booked through us')}</span>
                )}
                action={
                  <button
                    type="button"
                    data-offer-action=""
                    onClick={(e) => {
                      e.stopPropagation();
                      openRow();
                    }}
                    className={MARKET_CTA_CLASS}
                  >
                    {t('Запросить столик', 'Request table')}
                  </button>
                }
              />
            );
          })}
        </div>
      ) : (
      <div
        className={
          section === 'flowers' ? 'grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4' : 'grid gap-4 sm:grid-cols-2'
        }
      >
        {(pager?.visible('guide',rows)??rows).map((row) => (
          <button
            key={row.id}
            type="button"
            data-offer-card="" className="group text-left flex flex-col min-w-0 rounded-sheet bg-white overflow-hidden border border-line hover:shadow-md focus-visible:outline-brand"
            onClick={() => row.project && contact?.openProject?contact.openProject(row.id):select(row)}
          >
            <div
              className={
                'relative w-full overflow-hidden bg-wash ' +
                (section === 'flowers' ? 'aspect-square' : 'aspect-[16/10]')
              }
            >
              <img
                {...responsive(row.images[0], '(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw')}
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
            {section==='flowers'?<div className="flex flex-col flex-1 gap-1 w-full p-3 break-words">
              <h3 className="text-sm font-semibold">{row.name}</h3>
              <span className="text-xs text-muted">{(lang==='ru'?row.tags:row.tagsEn).slice(0,2).join(' · ')}</span>
              {row.supplier&&<span className="text-xs text-muted">{row.supplier}</span>}
              <strong className="mt-auto">{row.priceTHB==null?t('По запросу','On request'):'≈ '+offerPrice(row.priceTHB)}</strong>
              <span className="text-brand text-sm font-medium">{t('Уточнить доставку','Check delivery')} ›</span>
            </div>:<><div className="p-4 space-y-2 w-full">
              <p className="text-xs font-medium text-brand">
                {row.supplier ||
                  (lang === 'ru' ? row.tags : row.tagsEn.map(x=>t(x,x)))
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
              {section==='homes'&&<ResidenceCounts id={row.id}/>}
              <p className="text-sm leading-relaxed text-muted line-clamp-2">
                {t(row.description, row.en)}
              </p>
            </div>
            <div className="mt-auto flex gap-1.5 w-full items-center text-xs text-muted px-4 pb-4">
              <MapPin className="shrink-0" size={15} />
              <span className="truncate">{row.address}</span>
            </div></>}
          </button>
        ))}
      </div>
      )}
      {pager?.more('guide',rows.length)}
      {item && <Details diningPrefs={diningPrefs} item={item} close={() => select(undefined)} />}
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

export function GuideRequest({ resortEnquiry,diningPrefs,stockId,item,intent,selection,unitName,capacity,initialNote="" }: { resortEnquiry?:ResortEnquiry;diningPrefs?:DiningPrefs;stockId?:string;unitName?:string;capacity?:number;selection?:string; initialNote?:string; item: BangCard;intent?:"rent"|"buy" }) {
  const contact = React.useContext(GuideContact);
  const { t } = useLanguage();
  const stay=React.useContext(StayDates)
  const rent=intent==='rent' && item.id!=='layantara-villa-resort' && !!item.project
  const [arrival,arrive]=useState(stay?.from||'')
  const [departure,depart]=useState(stay?.until||'')
  const [party,count]=useState(diningPrefs?.party||stay?.guests||2)
  const today=new Date(Date.now()+7*3600000).toISOString().slice(0,10)
  const flower=!!item.productType
  const [photoApproval,askPhoto]=useState(false)
  const [approveChanges,askChanges]=useState(false)
  const [day,setDay]=useState(diningPrefs?.day||'')
  const [area,setArea]=useState('')
  const [timeWindow,setWindow]=useState('')
  const stock=useStock()
  const quote=stockId?stayPrice(stock,stockId,today,{from:arrival,until:departure}):undefined
  const quoted=quote&&'satang' in quote?(quote.kind==='night'?t('от ','From '):'')+baht(quote.satang)+' · '+(quote.kind==='total'?t('за весь срок','per stay'):quote.kind==='month'?t('за месяц','per month'):t('за ночь','per night')):''
  const dining=!!item.cuisine&&!flower&&!rent
  const invalid=(dining&&(day<today||!timeWindow||Date.parse(day+'T'+timeWindow+':00+07:00')<=Date.now()||!Number.isInteger(party)||party<1))||quote?.kind==='closed'|| (flower?!validFlowerRequest(day,area,today):rent && (arrival<today||departure<=arrival||!Number.isInteger(party)||party<1||party>(capacity??39)||(!!unitName&&(Date.parse(departure)-Date.parse(arrival)>180*86400000))))
  React.useEffect(()=>{
    if(rent&&unitName&&arrival&&departure>arrival)stay?.update?.(arrival,departure,party)
  },[arrival,departure,party,unitName,rent])
  React.useEffect(()=>{
    if(rent&&!unitName&&stay){arrive(stay.from);depart(stay.until);count(stay.guests)}
  },[rent,unitName,stay?.from,stay?.until,stay?.guests])
  const rentBase=rent?arrival+' → '+departure+' · '+party+' '+t('гост.','guests'):''
  const resort = intent==='rent' && item.id==='layantara-villa-resort' ? resortEnquiry : undefined
  const summary=resort ? resort.detail : dining?[t('Столик','Table'),day,timeWindow,t('Гостей','Guests')+' '+party].join(' · '):flower?[t('Доставка','Delivery'),day,area.trim(),timeWindow.trim(),
    photoApproval?t('Прошу прислать фото перед отправкой','Please send a photo before dispatch'):'',
    approveChanges?t('Согласуйте со мной любые замены','Please confirm any substitutions with me'):'',
    item.priceTHB!=null?t('Ориентир ','Estimate ')+price(item.priceTHB):''].filter(Boolean).join(' · '):rent?rentBase+(quoted?' · '+quoted:''):''
  const reviewSummary=rent?rentBase:summary
  const [stockWarning,setStockWarning]=useState('')
  React.useEffect(()=>{setStockWarning('')},[stockId,party,arrival,departure])
  const [receipt,thread]=useState<{id:string;title:string;detail:string}>()
  const [note, edit] = useState(initialNote);
  const [status, set] = useState<'idle' | 'busy' | 'sent' | 'error'>('idle');
  const lock = useRef(false);
  if (!contact) return null;
  if (status === 'sent')
    return (
      <div className="space-y-2">
        <RequestReceipt id={receipt?.id} title={receipt?.title||item.name} detail={[t('Запрос отправлен команде. Дождитесь подтверждения условий.', 'Request sent. Wait for the team to confirm terms.'),receipt?.detail].filter(Boolean).join(' ')}/>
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
  // WhatsApp needs no account and carries what the guest has filled in so far. For a guest who
  // is not signed in it is the main way to reach the team; signing in to send a tracked request
  // stays available as the second option.
  const wa=(
      <a className={"flex min-h-12 items-center justify-center gap-2 rounded-ctl text-center font-semibold py-2 "+(contact.authenticated?"border border-brand/30 bg-white text-brand":"bg-confirmed text-white")}
        target="_blank" rel="noopener noreferrer" data-request-whatsapp=""
        onClick={()=>track('contact_click',{channel:'whatsapp',project:item.id,kind:intent||'request'})}
        href={buildAdminWhatsAppUrl([t('Здравствуйте. Прошу уточнить наличие и условия','Hello! Please check availability and terms'),subjectTitle,invalid?'':summary,selection,note.trim()].filter(Boolean).join('\n'))}>
        <MessageCircle className="w-4 h-4" aria-hidden="true"/>
        {contact.authenticated?t('Написать в WhatsApp','Message via WhatsApp'):t('WhatsApp — без регистрации','WhatsApp — no sign-up')}
      </a>)
  return (
    <div className="space-y-3 rounded-card bg-brand-50 p-3 text-sm [&_input]:text-base [&_select]:text-base [&_textarea]:text-base">
      {(rent||dining||flower)&&<ScheduleDraft key={draftKey} id={draftKey} today={today}
        data={rent?{date:arrival,returnDate:departure,adults:String(party)}:{date:day,...(dining?{start:timeWindow,adults:String(party)}:{})}}
        apply={d=>{if(rent){arrive(d.date||'');depart(d.returnDate||'')}else{setDay(d.date||'');if(dining)setWindow(d.start||'')}
        if(d.adults)count(Number(d.adults))}}/>}
      {rent&&<StayFields t={t} from={arrival} until={departure} min={today} guests={party} maxGuests={capacity??39} maxNights={unitName?180:undefined}
          onArrival={v=>{arrive(v);if(departure<=v)depart(v?new Date(Date.parse(v)+86400000).toISOString().slice(0,10):'')}} onDeparture={depart} onGuests={v=>count(Number(v))}/>}
      {stockWarning&&<p className="text-sm font-medium text-ochre" role="alert">{stockWarning}</p>}
      {stockId&&<p aria-live="polite" className="font-semibold">{quote?.kind==='closed'?t('Даты закрыты. Выберите другой период.','Dates blocked. Choose another period.'):quoted||t('Цена по запросу','Price on request')}</p>}
      {capacity&&party>capacity&&<p role="alert">{t("Превышена вместимость","Guest limit exceeded")} · {capacity}</p>}
      {dining&&<fieldset className="grid gap-3" disabled={status==='busy'}>
       <legend className="font-semibold">{t('Запросить столик','Request a table')}</legend>
       <label>{t('Дата визита','Visit date')}<BookingDate value={day} min={today} onChange={e=>setDay(e.target.value)}/></label>
       <div className="grid grid-cols-2 gap-3">
        <label>{t('Время','Time')}<input type="time" className="w-full min-h-11 rounded-ctl border p-2" value={timeWindow} onChange={e=>setWindow(e.target.value)}/></label>
        <label>{t('Гости','Guests')}<input type="number" min={1} className="w-full min-h-11 rounded-ctl border p-2" value={party||''} onChange={e=>count(Number(e.target.value))}/></label>
       </div>
       <p>{t('Столик закрепят после подтверждения ресторана.','Your table requires restaurant confirmation.')}</p>
      </fieldset>}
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
        {flower?t('Пожелания и текст открытки','Preferences and card message'):item.cuisine
          ? t('Уточните меню и наличие столиков у нашей команды', 'Ask our team about the menu and availability')
          : t('Что вы хотели бы уточнить?', 'Ask our team about availability and terms')}
        <textarea
          className="mt-2 w-full rounded-ctl border bg-white p-3"
          value={note}
          disabled={status === 'busy'}
          maxLength={1200}
          onChange={(e) => edit(e.target.value)}
          placeholder={flower?t('Например, согласовать замену цветов','For example, ask before substituting flowers'):item.cuisine
            ? t('Другое удобное время, пожелания к столику', 'Alternative time or seating preferences')
            : t('Расскажите, что вам нужно и на какие даты', 'Dates and preferences')}
        />
      </label>
      {!invalid&&reviewSummary&&<RequestReview title={subjectTitle} body={[reviewSummary,selection,note.trim()].filter(Boolean).join('\n')}/>}
      {!contact.authenticated&&wa}
      <button
        type="button"
        disabled={(contact.authenticated&&invalid)||status === 'busy'}
        className={"w-full min-h-12 rounded-ctl "+(contact.authenticated?"bg-brand text-white":"border border-line bg-white text-ink")}
        onClick={async () => {
          if (lock.current) return;
          lock.current = true;
          set('busy');
          try {
            if (!contact.authenticated) {
              await contact.signIn();
              set('idle');
              return;
            }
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
              ...(dining||flower?{checkInDate:day}:{}),
              ...(dining?{guests:party}:{}),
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
          } catch {
            set('error');
          } finally {
            lock.current = false;
          }
        }}
      >
        {contact.authenticated
          ? dining?t('Запросить столик','Request table'):flower?t('Запросить цену с доставкой','Request delivery quote'):t('Отправить запрос', 'Send enquiry')
          : t('Или войти и отправить заявку на сайте', 'Or sign in to send it here')}
      </button>
      {contact.authenticated&&wa}
      {status === 'error' && (
        <p role="alert">
          {t(
            'Прежде чем отправлять запрос ещё раз, проверьте его статус в личном кабинете.',
            'Check your account before retrying.',
          )}
        </p>
      )}
    </div>
  );
}
