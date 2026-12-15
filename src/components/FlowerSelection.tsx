import { useLanguage } from '../i18n';

export const defaultFlowers = { type:'', order:'', ceiling:'' };
export function FlowerSelection({value, change, count}:{
  value:typeof defaultFlowers; change:(value:typeof defaultFlowers)=>void; count:number;
}) {
  const {t}=useLanguage();
  const field='mt-1 w-full rounded-xl border bg-white px-3 min-h-11';
  return <div className="mb-4 text-sm">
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
    {!count&&<p role="status" className="mt-3">{t('Нет примеров с такими параметрами.','No examples match these filters.')}</p>}
    {Object.values(value).some(Boolean)&&<button type="button" className="min-h-11 text-teal-900 underline" onClick={()=>change(defaultFlowers)}>{t('Сбросить фильтры подборки','Reset example filters')}</button>}
  </div>;
}
