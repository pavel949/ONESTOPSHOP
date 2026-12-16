import {ManagedCalendar} from './ManagedCalendar'
import {destinationZone,destinationDay} from '../domain/destinationClock';
import React,{useState} from 'react';
import {useLanguage} from '../i18n';
import {confirmedStay,hostWeek,hostEvent,type HostEvent,type HostProperty} from '../domain/HostSchedule';
import {addDaysToIso} from '../utils/pricingCalendar';
import type {BookingRecord} from '../types';

export default function HostBoard({properties,orders,destination,show,refresh,openBooking,admin=false}:{
  openBooking?:(id:string)=>void;admin?:boolean;properties:HostProperty[];orders:BookingRecord[];destination:string;
  show:(date:string,event:HostEvent,property?:string,unit?:string)=>void;
  refresh:()=>Promise<void>;
}){
  const {t,locale}=useLanguage();
  const today=destinationDay(destination);
  const [start,setStart]=useState(today);
  const [search,setSearch]=useState('');
  const [page,setPage]=useState(0);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState(false);
  const {days,rows}=hostWeek(properties,orders,start);
  const filtered=rows.filter(r=>[r.title,r.id,r.unit,r.property].join(' ').toLowerCase().includes(search.trim().toLowerCase()));
  const last=Math.max(0,Math.ceil(filtered.length/20)-1);
  const current=Math.min(page,last);
  const confirmed=orders.filter(confirmedStay);
  return <section id="host-arrivals" className="scroll-mt-24 min-w-0 lg:col-span-3 rounded-2xl bg-white p-4 sm:p-6 border border-black/10 space-y-4 text-sm">
    <div className="flex flex-wrap justify-between items-center gap-2">
      <h3 className="text-lg font-semibold">{t('План размещения','Stay planner')}</h3>
      <button type="button" className="text-teal-900 underline p-2" disabled={busy} onClick={async()=>{
        setBusy(true);setError(false);
        try{await refresh()}catch{setError(true)}finally{setBusy(false)}
      }}>{busy?'…':t('Обновить','Refresh')}</button>
    </div>
    {error&&<p role="alert">{t('Не удалось обновить данные','Could not refresh data')}</p>}
    <div className="flex flex-wrap gap-2">
      <button type="button" className="border rounded-lg p-3" onClick={()=>setStart(addDaysToIso(start,-7))}>{t('− Неделя','− Week')}</button>
      <input className="border rounded-lg p-2 min-w-0" type="date" value={start} aria-label={t('Первый день','Start date')} onChange={e=>{if(/^\d{4}-\d{2}-\d{2}$/.test(e.target.value))setStart(e.target.value)}}/>
      <button type="button" className="border rounded-lg p-3" onClick={()=>setStart(addDaysToIso(start,7))}>{t('+ Неделя','+ Week')}</button>
      <button type="button" className="rounded-lg p-3 bg-teal-900 text-white" onClick={()=>setStart(today)}>{t('Сегодня','Today')}</button>
    </div>
    <p className="text-xs">{t('Подтверждённые брони на','Confirmed bookings on')} {start} · {destinationZone(destination)}</p>
    <div className="grid grid-cols-3 gap-2">
      {(['arrival','night','departure'] as const).map((event,i)=><button key={event} type="button" className="bg-teal-50 rounded-xl py-3 text-teal-950 text-xs sm:text-sm" onClick={()=>show(start,event)}>
        <strong className="block text-xl">{confirmed.filter(b=>hostEvent(b,start,event)).length}</strong>
        {[t('Заезды','Arrivals'),t('Ночёвки','Stays'),t('Выезды','Departures')][i]}
      </button>)}
    </div>
    <input className="w-full border rounded-lg p-3" type="search" value={search} onChange={e=>{setSearch(e.target.value);setPage(0)}} placeholder={t('Объект, тип или ID','Property, unit type or ID')}/>
    {admin&&destination==='phuket'&&<ManagedCalendar orders={orders} openBooking={openBooking} days={days} properties={properties} search={search}/>}
    {!!rows.length&&<h4 className="font-semibold">{t('Объекты с календарём платформы','Platform calendar')}</h4>}
    {!!rows.length&&<p className="text-xs text-slate-600">{t('Занято / фонд по типам. Жёлтый — есть заявки, × — закрыто, ! — проверить. П — подготовка. Нажмите на ячейку, чтобы увидеть брони этой категории на ночь.','Reserved / capacity by type. Amber includes requests, × closed, ! review. P means preparation. Tap a cell for this unit’s stays overnight.')}</p>}
    {!rows.length&&admin&&destination==="phuket"?null:!filtered.length?<p>{t('Нет подходящих объектов','No matching properties')}</p>:<div className="overflow-x-auto max-h-96">
      <table className="text-xs w-full text-center border-separate border-spacing-1">
        <thead><tr><th className="bg-white sticky left-0 top-0 z-20">{t('Объект','Property')}</th>{days.map(d=><th key={d} className="bg-white sticky top-0 z-10 py-2">{d.slice(8)}.{d.slice(5,7)}</th>)}</tr></thead>
        <tbody>{filtered.slice(current*20,current*20+20).map(r=><tr key={JSON.stringify([r.property,r.id])}>
          <th scope="row" className="sticky left-0 bg-white text-left"><div className="w-28 break-words">{r.title}<span className="block font-normal">{r.unit??(r.capacity===null?t('Без привязки','Unassigned'):'')} {r.id}</span></div></th>
          {r.cells.map(c=><td key={c.day}><button type="button" onClick={()=>show(c.day,'night',r.property,r.id)} className={'w-full min-w-14 min-h-11 rounded-md '+(c.conflict?'bg-rose-100 text-rose-950':c.closed?'bg-slate-200':c.held?'bg-amber-100':c.total?'bg-teal-900 text-white':'bg-slate-50')}>
            {c.conflict?'! ':''}{c.closed?'× ':''}{c.total}/{r.capacity??'?'}{c.prep&&<span className="block">{t('П','P')} {c.prep}</span>}
            {c.rate&&<span className="block text-xs tabular-nums">{c.rate.value.toLocaleString(locale)} {c.rate.currency}</span>}
          </button></td>)}
        </tr>)}</tbody>
      </table>
    </div>}
    {last>0&&<div className="flex gap-4 items-center"><button type="button" className="p-3" disabled={!current} onClick={()=>setPage(current-1)}>←</button>{current+1}/{last+1}<button type="button" className="p-3" disabled={current===last} onClick={()=>setPage(current+1)}>→</button></div>}
    <button type="button" className="text-teal-900 underline py-2" onClick={()=>show('','arrival')}>{t('Журнал всех бронирований','All bookings')}</button>
  </section>
}
