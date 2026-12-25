import {depositUsd} from '../domain/residenceTerms';
import React,{useState} from 'react';
import {useCurrency} from '../currency';
import {useLanguage} from '../i18n';
import {batchNightRates} from '../domain/hostRates';
import {stayRange} from '../domain/realEstate';
import {rentalProblem} from '../domain/rentalGuard';
import {addDaysToIso,calculateAirbnbStayQuote,diffDaysIso,toIsoDate} from '../utils/pricingCalendar';
import type {BookingRecord,CalendarDateOverride,PropertyRateCard} from '../types';
import type {StudioUnitDraft} from './AdminPropertyStudioModal';

type Props={
  units:StudioUnitDraft[]; propertyId?:string; bookings?:BookingRecord[];
  card:PropertyRateCard; nightly:boolean; monthly:boolean; minimum:number;
  onChange:(rows:CalendarDateOverride[])=>void
};

export default function HostRatePreview({units,propertyId,bookings,card,nightly,monthly,minimum,onChange}:Props){
  const {t}=useLanguage();
  const {formatPrice}=useCurrency();
  const today=toIsoDate(new Date());
  const [start,setStart]=useState(()=>addDaysToIso(today,31));
  const [end,setEnd]=useState(()=>addDaysToIso(start,7));
  const [guests,setGuests]=useState(1);
  const [months,setMonths]=useState(1);
  const [perMonth,setPerMonth]=useState(!nightly);
  const [rateCurrency,setRateCurrency]=useState<'THB'|'USD'>('USD');
  const [price,setPrice]=useState('');
  const [selection,setSelection]=useState<string[]>([]);
  const [notice,setNotice]=useState('');
  const options=units.map((unit,i)=>({unit,id:unit.id||'unit_'+i,label:[unit.unitCode,unit.name].filter(Boolean).join(' · ')||'#'+(i+1)}));
  const selected=options.filter(o=>selection.includes(o.id));
  const count=perMonth?months:diffDaysIso(start,end);
  const mode=perMonth?'months':'days';
  const range=stayRange(start,count,mode);
  const valid=range&&start>=today&&Number.isSafeInteger(guests)&&guests>=1&&count<=(perMonth?12:180)&&(perMonth||range.end===end);
  const input='mt-1 block w-full min-w-0 rounded-ctl border bg-white p-2.5';
  const policies={
    flexible:t('Гибкая · 24 ч','Flexible · 24h'), moderate:t('Умеренная · 5 дней','Moderate · 5 days'),
    strict:t('Строгая · 14 дней','Strict · 14 days'),non_refundable:t('Невозвратный тариф','Non-refundable')
  };
  function apply(){
    const result=batchNightRates(card.dateOverrides??[],selected.map(o=>o.id),start,end,Number(price.replace(',','.')),crypto.randomUUID(),rateCurrency);
    if(typeof result==='string'){
      setNotice(result==='limit'?t('Вместе с новыми датами получится больше 365 исключений.','This exceeds 365 exceptions.'):
        result==='overlap'?t('Есть пересечение с закрытыми датами или тарифом. Выберите другой период.','Existing closure or rate overlaps the selection.'):
        t('Выберите варианты, даты и цену в выбранной валюте.','Select units, dates and a valid rate.'));
      return;
    }
    onChange(result);
    setNotice(t('Тариф добавлен в черновик. Проверьте итог и сохраните объект.','Draft rates updated. Review totals and save the property.'));
  }
  return <details className="rounded-card border bg-white p-4 text-sm text-ink">
    <summary className="cursor-pointer py-2 font-semibold">{nightly?t('Расчёт для гостя и групповые тарифы','Guest quote and bulk rates'):t('Расчёт помесячной аренды','Monthly lease preview')}</summary>
    <div className="space-y-3 pt-3" onChange={()=>setNotice('')}>
      {nightly&&monthly&&<select className={input} aria-label={t('Срок аренды','Term')} value={mode} onChange={e=>setPerMonth(e.target.value==='months')}>
        <option value="days">{t('Посуточно','Nightly')}</option><option value="months">{t('Помесячно','Monthly')}</option>
      </select>}
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="min-w-0">{t('Заезд','Arrival')}<input className={input} type="date" value={start} onChange={e=>setStart(e.target.value)}/></label>
        {perMonth?<label>{t('Месяцы','Months')}<input className={input} type="number" value={months||''} onChange={e=>setMonths(Number(e.target.value))}/></label>:
          <label className="min-w-0">{t('Выезд','Departure')}<input className={input} type="date" value={end} onChange={e=>setEnd(e.target.value)}/></label>}
        <label>{t('Гости','Guests')}<input className={input} type="number" value={guests||''} onChange={e=>setGuests(Number(e.target.value))}/></label>
      </div>
      {!valid?<p role="status">{t('Проверьте даты, число гостей и срок до 180 ночей или 12 месяцев.','Check dates, guests and term up to 180 nights or 12 months.')}</p>:
        <p>{start} → {range.end} · {t('Ночей','Nights')} {range.days}</p>}
      <fieldset>
        <legend>{t('Варианты для сравнения','Units to compare')}</legend>
        <button type="button" className="py-2 underline" onClick={()=>{setNotice('');setSelection(selected.length===options.length?[]:options.map(o=>o.id))}}>
          {selected.length===options.length?t('Снять выбор','Clear selection'):t('Выбрать все','Select all')}
        </button>
        <div className="grid gap-2 sm:grid-cols-2">{options.map(o=><label className="flex items-center gap-2 rounded-ctl border p-3 break-words" key={o.id}>
          <input type="checkbox" checked={selection.includes(o.id)} onChange={e=>setSelection(e.target.checked?[...selection,o.id]:selection.filter(x=>x!==o.id))}/>{o.label}
        </label>)}</div>
      </fieldset>
      {!perMonth&&<div className="flex flex-wrap items-end gap-2">
        <label>{t('Валюта тарифа','Rate currency')}<select className={input} value={rateCurrency} onChange={e=>{setPrice('');setRateCurrency(e.target.value as 'USD'|'THB')}}><option>USD</option><option>THB</option></select></label>
        <label>{t('Цена за ночь в ','Nightly rate in ')}{rateCurrency}<input className={input} inputMode="decimal" value={price} onChange={e=>setPrice(e.target.value)}/></label>
        <button type="button" className="rounded-ctl bg-brand p-3 text-white disabled:opacity-50" disabled={!valid||!selected.length||!price}
          onClick={apply}>{t('Применить в черновике','Apply to draft')} ({selected.length})</button>
      </div>}
      <p role="status">{notice}</p>
      {valid&&selected.map(({unit,id,label})=>{
        const rate=perMonth?unit.pricePerMonth:unit.pricePerNight;
        const issue=rentalProblem(start,count,mode,id,unit,card);
        const quote=perMonth||!(rate>0)?null:calculateAirbnbStayQuote({checkInDate:start,nights:count,guestsCount:guests,
          baseNightlyRate:rate,rateCard:card,unitId:id,unitName:unit.name,unitInventoryCount:unit.availableCount,propertyId,bookings});
        const unavailable=issue||!(rate>0)||range.days<minimum||guests>(unit.maxGuests??Infinity)||quote?.belowMinNights||quote?.aboveMaxNights||quote?.violatesAdvanceNotice||quote?.unavailableDates.length;
        return <section key={id} className="space-y-1 rounded-card bg-brand-50 p-3">
          <strong>{label}</strong>
          {unavailable?<p>{t('Проверьте цену, ограничения срока, вместимость и доступность.','Check rate, term restrictions, capacity and availability.')}</p>:<>
            {quote&&<>
              <p>{t('Проживание','Accommodation')} {formatPrice(quote.subtotalUsd)} · {t('Скидки','Discounts')} −{formatPrice(quote.losDiscountUsd+quote.promoDiscountUsd)}</p>
              <p>{t('Уборка','Cleaning')} {formatPrice(quote.cleaningFee)} · {t('Доп. гости','Extra guests')} {formatPrice(quote.extraGuestFeeTotal)}</p>
            </>}
            <strong>{t('Итого без залога','Total excluding deposit')} {formatPrice(quote?.totalUsd??Math.round(rate*count))}</strong>
          </>}
        </section>;
      })}
      <p>{t('Залог','Deposit')} {[...new Set(selected.map(o=>formatPrice(depositUsd(card,o.id))))].join(' / ')} · {t('Отмена','Cancellation')} · {policies[card.cancellationPolicy??'moderate']}</p>
      <p className="text-xs text-muted">{t('Предварительный расчёт до промокода. Наличие проверяется при заказе. При прямой оплате залог согласуют отдельно. Сумму возврата сверяйте с условиями заказа и полученными платежами.','Estimate before coupon. Availability is checked at booking. Direct deposits are agreed separately. Verify refunds against order terms and payments received.')}</p>
    </div>
  </details>;
}
