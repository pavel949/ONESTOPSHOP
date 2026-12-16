import {flowerFacets,occasions} from '../domain/flowerSelection'
import type {BangCard} from '../data/bangTypes'
import { useLanguage } from '../i18n';

export const defaultFlowers = { type:'', order:'', ceiling:'', facets:[] as string[] };
export function FlowerSelection({value, change, count, candidates}:{
  value:typeof defaultFlowers; change:(value:typeof defaultFlowers)=>void; count:number; candidates:BangCard[];
}) {
  const {t}=useLanguage();
  const field='mt-1 w-full rounded-xl border bg-white px-3 min-h-11';
  return <div className="mb-4 text-sm">
    <label className="block mb-2">{t('Размер букета','Bouquet size')}
      <select className={field+' text-base'} value={value.facets.find(v=>v.startsWith('size-'))||''}
        onChange={e=>change({...value,facets:[...value.facets.filter(v=>!v.startsWith('size-')), e.target.value].filter(Boolean)})}>
        <option value="">{t('Любой размер','Any size')}</option>
        <option value="size-S">{t('S · Маленький','S · Small')}</option>
        <option value="size-M">{t('M · Средний','M · Medium')}</option>
        <option value="size-L">{t('L · Большой','L · Large')}</option>
      </select>
    </label>
    <div role="group" aria-label={t('Виды цветов и поводы','Flowers and occasions')}>
      {[false,true].map(isOccasion=><div key={String(isOccasion)} role="group" aria-label={isOccasion?t('Повод','Occasion'):t('Цветы','Flowers')} className="flex gap-2 overflow-x-auto pb-2">
      {flowerFacets.filter(([key,,,regex])=>occasions.has(key)===isOccasion&&candidates.some(row=>regex.test([...row.tagsEn,...(row.composition||[])].join(' ')))).map(([key,ru,en])=>{
        const selected=value.facets.includes(key)
        return <button key={key} type="button" aria-pressed={selected} className="min-h-11 px-3 border rounded-full shrink-0 aria-pressed:bg-teal-900 aria-pressed:text-white" onClick={()=>change({...value,facets:selected?value.facets.filter(v=>v!==key):[...value.facets,key]})}>{t(ru,en)}</button>
      })}
      </div>)}
    </div>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 [&>label]:min-w-0 [&_select]:text-base [&_input]:text-base">
      <label>{t('Композиция','Arrangement')}
        <select className={field} value={value.type} onChange={e=>change({...value,type:e.target.value})}>
          <option value="">{t('Все варианты','All styles')}</option>
          <option value="bouquet">{t('Букет','Bouquet')}</option>
          <option value="box">{t('В коробке','Flower box')}</option>
          <option value="basket">{t('В корзине','Basket')}</option>
        </select>
      </label>
      <label>{t('Бюджет, ฿','Budget, ฿')}
        <input className={field} inputMode="numeric" placeholder={t('Любая цена','Any price')} value={value.ceiling}
          onChange={e=>change({...value,ceiling:e.target.value.replace(/\D/g,'').slice(0,7)})}/>
      </label>
      <label className="col-span-2 sm:col-span-1 flex sm:block items-center gap-2">{t('Сортировка','Sort')}
        <select className={field} value={value.order} onChange={e=>change({...value,order:e.target.value})}>
          <option value="">{t('По умолчанию','Default')}</option>
          <option value="asc">{t('Сначала дешевле','Lowest price first')}</option>
          <option value="desc">{t('Сначала дороже','Highest price first')}</option>
        </select>
      </label>
    </div>
    {value.ceiling&&<p className="text-xs mt-2">{t('При выборе бюджета скрыты букеты без цены.','Bouquets awaiting a quote are hidden while a budget is set.')}</p>}
    {!!count&&<p role="status" className="mt-2">{t('Подходящих вариантов','Matching styles')} · {count}</p>}
    {!count&&<p role="status" className="mt-3">{t('Нет примеров с такими параметрами.','No examples match these filters.')}</p>}
    {(value.order||value.type||value.ceiling||value.facets.length>0)&&<button type="button" className="min-h-11 text-teal-900 underline" onClick={()=>change(defaultFlowers)}>{t('Сбросить фильтры подборки','Reset example filters')}</button>}
  </div>;
}
