import {send as readOps} from './StockTools'
import React,{useEffect,useState} from 'react'
import {authHeaders} from '../services/ledgerClient'
import {useLanguage} from '../i18n'
import type {BookingRecord} from '../types'

type Stay={id:string;units:string[];arrival:string;departure:string;status:string;commission?:number;cost?:number;gross?:number;bookingId?:string}
type Week={history?:({added:string[];cancelled:string[]}|null)[];start:string;days:boolean[];stays:Stay[]}
async function read<T>(path:string,body:object):Promise<T>{
 const r=await fetch('/api/layantara/stock-'+path,{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json',...await authHeaders()},body:JSON.stringify(body)})
 if(!r.ok)throw Error()
 return r.json()
}
export function useWeek(start:string,retry:number){
 const [week,set]=useState<Week>()
 useEffect(()=>{
   let live=true
   set(undefined)
   const load=()=>read<Week>('week',{start}).then(w=>{if(live)set(w)}).catch(()=>{if(live)set(undefined)})
   void load()
   const timer=setInterval(load,60000)
   return ()=>{live=false;clearInterval(timer)}
 },[start,retry])
 return week?.start===start?week:undefined
}
export function WeekSummary({week,days,ids}:{week?:Week;days:string[];ids:string[]}){
 const {t,locale}=useLanguage()
 if(!ids.length)return <p className="text-sm">{t('По квартирам нет данных о фактическом проживании.','Apartment occupancy data unavailable.')}</p>
 if(!week)return <p role="status">{t('Нет данных для расчёта загрузки вилл','Villa occupancy data unavailable')}</p>
 let commission=0,profit=0,withCommission=0,withProfit=0
 const money=(n:number)=>(n/100).toLocaleString(locale,{maximumFractionDigits:2})+' THB'
 let sold=0,priced=0,value=0
 const counts=days.map((d,i)=>{
   if(!week.days[i])return null
   const occupied=new Set<string>()
   for(const s of week.stays){
     if(s.status==='Pending'||s.arrival>d||s.departure<=d)continue
     const units=s.units.filter(u=>ids.includes(u))
     units.forEach(u=>occupied.add(u))
     if(s.gross&&units.length===s.units.length){
       const share=86400000/(Date.parse(s.departure)-Date.parse(s.arrival))
       if(s.commission!=null){
         commission+=s.commission*share;withCommission+=units.length
         if(s.cost!=null){profit+=(s.commission-s.cost)*share;withProfit+=units.length}
       }
       priced+=units.length
       value+=s.gross*86400000/(Date.parse(s.departure)-Date.parse(s.arrival))
     }
   }
   sold+=occupied.size
   return occupied.size
 })
 const capacity=week.days.filter(Boolean).length*ids.length
 return <section className="rounded-card bg-mist p-3 text-sm space-y-2">
  <strong>{t('Загрузка вилл','Villa occupancy')} · {capacity?Math.round(100*sold/capacity)+'%':'—'} · {sold}/{capacity} {t('вилло-ночей','villa nights')}</strong>
  <div className="grid grid-cols-7 gap-1 text-center text-xs">{counts.map((n,i)=><div key={days[i]}>{days[i].slice(8)}.{days[i].slice(5,7)}<div className="h-2 rounded bg-white my-1"><div className="bg-brand-hover h-full rounded" style={{width:100*(n??0)/ids.length+'%'}}/></div>{n??'—'}</div>)}</div>
  <p>ADR · {priced&&priced<=sold?(value/100/priced).toLocaleString(locale,{maximumFractionDigits:2})+' THB':'—'} · {t('С известной суммой','Priced')} {priced}/{sold}</p>
  {priced>0&&<div>
   <p>{t('Сумма известных броней','Known bookings')} · {money(value)} · RevPAR {capacity&&priced===sold?money(value/capacity):'—'}</p>
   <p>{t('Комиссия','Commission')} · {withCommission===sold?money(commission):'—'} · {t('После прямых затрат','After direct costs')} · {withProfit===sold?money(profit):'—'}</p>
  </div>}
  {week.history&&<details><summary>{t('Новые брони и отмены за 1, 7, 30 дней','New bookings and cancellations over 1, 7, 30 days')}</summary>
   {week.history.map((h,i)=>{const count=(rows:string[])=>rows.filter(r=>r.split(',').some(id=>ids.includes(id))).length
    return <p key={i}>{[1,7,30][i]} {t('дн.','days')} · {h?'+'+count(h.added)+' / −'+count(h.cancelled):t('Нет снимка','No snapshot')}</p>})}
  </details>}
  <details className="text-xs"><summary className="cursor-pointer text-brand py-1">{t('Как считаем загрузку и ADR','How occupancy and ADR work')}</summary><p>{t('Весь показанный фонд вилл. Только подтверждённые проживания, без блокировок. ADR по сумме брони платформы, без распределения групповой цены между виллами.','All displayed villas. Confirmed stays only, excluding blocks. ADR uses platform booking totals, without splitting group prices across villas.')}</p></details>
 </section>
}
export function StayInfo({stay,orders,openBooking,close,update}:{update?:()=>void;stay:Stay;orders:BookingRecord[];openBooking?:(id:string)=>void;close:()=>void}){
 const {t}=useLanguage()
 const [guest,set]=useState<Record<string,string>>()
 const order=orders.find(b=>b.id===stay.bookingId)
 useEffect(()=>{let live=true;read<Record<string,string>>('guest',{id:stay.id}).then(g=>{if(live)set(g)}).catch(()=>{if(live)set({})});return ()=>{live=false}},[stay.id])
 return <section className="rounded-card p-4 bg-mist space-y-2" aria-live="polite">
  <button className="float-right underline min-h-11" type="button" onClick={close}>{t('Закрыть','Close')}</button>
  <h4 className="font-semibold">{stay.id} · {stay.status}</h4>
  <p>{stay.units.join(', ')} · {stay.arrival} → {stay.departure}</p>
  <p>{order?.clientName||guest?.name||(guest?t('Имя гостя недоступно','Guest name unavailable'):'…')}</p>
  {guest&&Object.entries({adults:t('Взрослые','Adults'),children:t('Дети','Children'),channel:t('Канал','Channel'),paymentStatus:t('Оплата','Payment'),breakfast:t('Завтрак','Breakfast'),included:t('Включено','Included')}).map(([k,label])=>guest[k]&&<p key={k}>{label} · {guest[k]}</p>)}
  {stay.gross&&<p>{stay.gross/100} THB · {t('Комиссия','Commission')} {stay.commission==null?'—':stay.commission/100+' THB'}</p>}
  {update&&stay.bookingId&&<form onSubmit={async e=>{
    e.preventDefault()
    const amount=Math.round(Number(new FormData(e.currentTarget).get('amount'))*100)
    try{await readOps({op:'cost',amount,id:stay.id,previous:stay.cost??null});update()}catch{alert(t('Проверьте данные и обновите страницу','Check data and reload'))}
  }}><label>{t('Прямые затраты на бронь, THB','Booking costs, THB')} <input name="amount" className="border p-2 rounded-ctl" type="number" step="0.01" required min={0} defaultValue={stay.cost==null?'':stay.cost/100}/></label><button className="underline min-h-11">{t('Сохранить затраты','Save costs')}</button></form>}
  {order&&openBooking&&<button className="bg-brand text-white px-4 min-h-11 rounded-ctl" type="button" onClick={()=>openBooking(order.id)}>{t('Открыть бронь в журнале','Open booking in journal')}</button>}
 </section>
}
