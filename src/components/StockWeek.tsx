import React,{useEffect,useState} from 'react'
import {authHeaders} from '../services/ledgerClient'
import {useLanguage} from '../i18n'
import type {BookingRecord} from '../types'

type Stay={id:string;units:string[];arrival:string;departure:string;status:string;gross?:number;bookingId?:string}
type Week={start:string;days:boolean[];stays:Stay[]}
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
 let sold=0,priced=0,value=0
 const counts=days.map((d,i)=>{
   if(!week.days[i])return null
   const occupied=new Set<string>()
   for(const s of week.stays){
     if(s.status==='Pending'||s.arrival>d||s.departure<=d)continue
     const units=s.units.filter(u=>ids.includes(u))
     units.forEach(u=>occupied.add(u))
     if(s.gross&&units.length===s.units.length){
       priced+=units.length
       value+=s.gross*86400000/(Date.parse(s.departure)-Date.parse(s.arrival))
     }
   }
   sold+=occupied.size
   return occupied.size
 })
 const capacity=week.days.filter(Boolean).length*ids.length
 return <section className="rounded-xl bg-mist p-3 text-sm space-y-2">
  <strong>{t('Загрузка вилл','Villa occupancy')} · {capacity?Math.round(100*sold/capacity)+'%':'—'} · {sold}/{capacity} {t('вилло-ночей','villa nights')}</strong>
  <div className="grid grid-cols-7 gap-1 text-center text-xs">{counts.map((n,i)=><div key={days[i]}>{days[i].slice(8)}.{days[i].slice(5,7)}<div className="h-2 rounded bg-white my-1"><div className="bg-teal-700 h-full rounded" style={{width:100*(n??0)/ids.length+'%'}}/></div>{n??'—'}</div>)}</div>
  <p>ADR · {priced&&priced<=sold?(value/100/priced).toLocaleString(locale,{maximumFractionDigits:2})+' THB':'—'} · {t('С известной суммой','Priced')} {priced}/{sold}</p>
  <details className="text-xs"><summary className="cursor-pointer text-brand py-1">{t('Как считаем загрузку и ADR','How occupancy and ADR work')}</summary><p>{t('Весь показанный фонд вилл. Только подтверждённые проживания, без блокировок. ADR по сумме брони платформы, без распределения групповой цены между виллами.','All displayed villas. Confirmed stays only, excluding blocks. ADR uses platform booking totals, without splitting group prices across villas.')}</p></details>
 </section>
}
export function StayInfo({stay,orders,openBooking,close}:{stay:Stay;orders:BookingRecord[];openBooking?:(id:string)=>void;close:()=>void}){
 const {t}=useLanguage()
 const [guest,set]=useState<Record<string,string>>()
 const order=orders.find(b=>b.id===stay.bookingId)
 useEffect(()=>{let live=true;read<Record<string,string>>('guest',{id:stay.id}).then(g=>{if(live)set(g)}).catch(()=>{if(live)set({})});return ()=>{live=false}},[stay.id])
 return <section className="rounded-xl p-4 bg-mist space-y-2" aria-live="polite">
  <button className="float-right underline min-h-11" type="button" onClick={close}>{t('Закрыть','Close')}</button>
  <h4 className="font-semibold">{stay.id} · {stay.status}</h4>
  <p>{stay.units.join(', ')} · {stay.arrival} → {stay.departure}</p>
  <p>{order?.clientName||guest?.name||(guest?t('Имя гостя недоступно','Guest name unavailable'):'…')}</p>
  {guest&&Object.entries({adults:t('Взрослые','Adults'),children:t('Дети','Children'),channel:t('Канал','Channel'),paymentStatus:t('Оплата','Payment'),breakfast:t('Завтрак','Breakfast'),included:t('Включено','Included')}).map(([k,label])=>guest[k]&&<p key={k}>{label} · {guest[k]}</p>)}
  {order&&openBooking&&<button className="bg-brand text-white px-4 min-h-11 rounded-xl" type="button" onClick={()=>openBooking(order.id)}>{t('Открыть бронь в журнале','Open booking in journal')}</button>}
 </section>
}
