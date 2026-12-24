import {ChevronDown} from 'lucide-react'
import {MARKET_CHIP_CLASS} from './UnifiedMarketCard'
import {flowerFacets,occasions} from '../domain/flowerSelection'
import type {BangCard} from '../data/bangTypes'
import { useLanguage } from '../i18n';

export const defaultFlowers = { type:'', order:'', facets:[] as string[] };
export function FlowerSelection({value, change, count, candidates, capped}:{
  value:typeof defaultFlowers; change:(value:typeof defaultFlowers)=>void; count:number; candidates:BangCard[]; capped:boolean;
}) {
  const {t}=useLanguage();
  const refined=[value.type,value.order,value.facets.some(v=>v.startsWith('size-'))].filter(Boolean).length;
  const field='mt-1 w-full rounded-ctl border bg-white px-3 min-h-11';
  return <div className="mb-4 text-sm">
    <div role="group" aria-label={t('Виды цветов и поводы','Flowers and occasions')} className="flex gap-2 overflow-x-auto pb-2 md:flex-wrap">
      {[false,true].map(isOccasion=><div key={String(isOccasion)} role="group" aria-label={isOccasion?t('Повод','Occasion'):t('Цветы','Flowers')} className="contents">
      {flowerFacets.filter(([key,,,regex])=>occasions.has(key)===isOccasion&&candidates.some(row=>regex.test([...row.tagsEn,...(row.composition||[])].join(' ')))).map(([key,ru,en])=>{
        const selected=value.facets.includes(key)
        return <button key={key} type="button" aria-pressed={selected} className={MARKET_CHIP_CLASS} onClick={()=>change({...value,facets:selected?value.facets.filter(v=>v!==key):[...value.facets,key]})}>{t(ru,en)}</button>
      })}
      </div>)}
    </div>
    <details className="group mt-1" open={refined>0||undefined}>
      <summary className="inline-flex min-h-11 items-center gap-1 font-semibold text-brand cursor-pointer">{t('Размер, композиция и сортировка','Size, arrangement and sort')}{refined>0&&` (${refined})`}<ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden /></summary>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 [&>label]:min-w-0 [&_select]:text-base">
    <label>{t('Размер букета','Bouquet size')}
      <select className={field} value={value.facets.find(v=>v.startsWith('size-'))||''}
        onChange={e=>change({...value,facets:[...value.facets.filter(v=>!v.startsWith('size-')), e.target.value].filter(Boolean)})}>
        <option value="">{t('Любой размер','Any size')}</option>
        <option value="size-S">{t('S · Маленький','S · Small')}</option>
        <option value="size-M">{t('M · Средний','M · Medium')}</option>
        <option value="size-L">{t('L · Большой','L · Large')}</option>
      </select>
    </label>
      <label>{t('Композиция','Arrangement')}
        <select className={field} value={value.type} onChange={e=>change({...value,type:e.target.value})}>
          <option value="">{t('Все варианты','All styles')}</option>
          <option value="bouquet">{t('Букет','Bouquet')}</option>
          <option value="box">{t('В коробке','Flower box')}</option>
          <option value="basket">{t('В корзине','Basket')}</option>
        </select>
      </label>
      <label className="col-span-2 sm:col-span-1 flex sm:block items-center gap-2">{t('Сортировка','Sort')}
        <select className={field} value={value.order} onChange={e=>change({...value,order:e.target.value})}>
          <option value="">{t('По умолчанию','Default')}</option>
          <option value="asc">{t('Сначала дешевле','Lowest price first')}</option>
          <option value="desc">{t('Сначала дороже','Highest price first')}</option>
        </select>
      </label>
    </div>
    </details>
    {capped&&<p className="text-xs mt-2">{t('При выборе бюджета скрыты букеты без цены.','Bouquets awaiting a quote are hidden while a budget is set.')}</p>}
    {!!count&&count<candidates.length&&<p role="status" className="mt-2">{t('Подходящих вариантов','Matching styles')} · {count}</p>}
    {!count&&<p role="status" className="mt-3">{t('Нет примеров с такими параметрами.','No examples match these filters.')}</p>}
    {(value.order||value.type||value.facets.length>0)&&<button type="button" className="min-h-11 text-brand underline" onClick={()=>change(defaultFlowers)}>{t('Сбросить фильтры подборки','Reset example filters')}</button>}
  </div>;
}
