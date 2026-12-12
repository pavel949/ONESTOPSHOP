import React from 'react';
import type { DestinationPolicy } from '../domain/destinationPolicy';
import type { PartnerEcosystemConfig as Partner } from '../types';
import { useLanguage } from '../i18n';

interface Props {
  policy: DestinationPolicy;
  change: (next: DestinationPolicy) => void;
  partners: Partner[];
  setPartners: (next: Partner[]) => void;
  editable: boolean;
}

export default function RegionalPolicyFields({policy, change, partners, setPartners, editable}: Props) {
  const {t} = useLanguage();
  const {str, payments} = policy;
  const patch = (fields: Partial<typeof str>) => change({...policy, str:{...str,...fields}});
  const money = (fields: Partial<typeof payments>) => change({...policy,payments:{...payments,...fields}});
  const edit = (index: number, fields: Partial<Partner>) =>
    setPartners(partners.map((p,i) => i === index ? {...p,...fields} : p));
  const style = 'block w-full min-w-0 mt-1 rounded-md border border-gray-300 bg-white p-2';
  return <fieldset disabled={!editable} className="min-w-0 space-y-4 text-xs">
    <legend className="text-sm font-semibold">{t('Региональные правила','Regional policy')}</legend>
    <div className="grid gap-3 sm:grid-cols-2">
      <label>{t('Источник визовых правил','Visa reference')}
        <input className={style} type="url" placeholder="https://" value={policy.visaSource}
          onChange={e=>change({...policy,visaSource:e.target.value})}/></label>
      <label>{t('Краткосрочная аренда','Short-term rentals')}
        <select className={style} value={str.status} onChange={e=>patch({status:e.target.value as typeof str.status})}>
          <option value="review">{t('Требуется проверка','Review required')}</option>
          <option value="licensed">{t('Нужна лицензия','Licence required')}</option>
          <option value="restricted">{t('С ограничениями','Restricted')}</option>
          <option value="prohibited">{t('Запрещена','Prohibited')}</option>
        </select></label>
      <label>{t('Минимум ночей, если установлен','Minimum nights, if applicable')}
        <input className={style} type="number" min="1" max="365" value={str.minimumNights ?? ''}
          onChange={e=>patch({minimumNights:e.target.value ? e.target.valueAsNumber : null})}/></label>
      <label>{t('Источник правил аренды','Rental regulations reference')}
        <input className={style} type="url" required={str.status!=='review'} placeholder="https://"
          value={str.source} onChange={e=>patch({source:e.target.value})}/></label>
      <label className="sm:col-span-2">{t('Требования к размещению','Accommodation requirements')}
        <textarea className={style} maxLength={1000} required={str.status!=='review'}
          value={str.requirements} onChange={e=>patch({requirements:e.target.value})}/></label>
      <label>{t('Местная валюта','Local currency')}
        <input className={style} required maxLength={3} pattern="[A-Z]{3}" value={payments.localCurrency}
          onChange={e=>money({localCurrency:e.target.value.toUpperCase()})}/></label>
      <label>{t('Валюты отображения через запятую','Display currencies, comma separated')}
        <input className={style} required value={payments.presentment.join(',')}
          onChange={e=>money({presentment:e.target.value.toUpperCase().split(',').map(s=>s.trim())})}/></label>
    </div>
    <p>{t('Включите местную валюту и USD. Расчёты ведутся в USD. Настройки справочные и не меняют бронирования.',
      'Include the local currency and USD. Settlement remains in USD. These settings do not change bookings.')}</p>
    <h3 className="font-semibold">{t('Региональные партнёры','Regional partners')}</h3>
    <p>{t('Публичный справочник. Не указывайте личные данные.','Public directory. Omit private data.')}</p>
    {partners.map((p,i)=><div className="grid gap-2 sm:grid-cols-2 rounded-lg bg-stone-50 p-3" key={p.id}>
      <label>{t('Название','Name')}<input className={style} required value={p.name} onChange={e=>edit(i,{name:e.target.value})}/></label>
      <label>{t('Категория','Category')}<select className={style} value={p.category} onChange={e=>edit(i,{category:e.target.value as Partner['category']})}>
        {['legal','visa','cleaning','driver','tutor','developer'].map(c=><option key={c}>{c}</option>)}</select></label>
      <label>{t('Комиссия, доля от 0 до 1','Commission fraction, 0 to 1')}<input className={style} type="number" min="0" max="1" step="any" required
        value={p.commissionRate} onChange={e=>edit(i,{commissionRate:e.target.valueAsNumber})}/></label>
      <label>{t('Ответ, минут','Response time in minutes')}<input className={style} type="number" required min="0" value={p.slaResponseMin}
        onChange={e=>edit(i,{slaResponseMin:e.target.valueAsNumber})}/></label>
      {editable && <button type="button" className="text-red-700 text-left py-2" onClick={()=>setPartners(partners.filter((_,j)=>j!==i))}>{t('Удалить','Remove')} {p.name}</button>}
    </div>)}
    {editable && <button type="button" className="p-3 rounded-lg bg-teal-900 text-white" disabled={partners.length>=30}
      onClick={()=>setPartners([...partners,{id:crypto.randomUUID(),name:'',category:'legal',commissionRate:0,slaResponseMin:0}])}>
      {t('Добавить партнёра','Add regional partner')}</button>}
  </fieldset>;
}
