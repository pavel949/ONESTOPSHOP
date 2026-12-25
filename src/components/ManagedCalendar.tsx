import { baht, thb } from '../domain/thb';
import {StockTools} from './StockTools'
import {useWeek,StayInfo,WeekSummary} from './StockWeek'
import type {BookingRecord} from '../types'
import {StockEditor,stockApi} from './StockEditor'
import {destinationDay} from '../domain/destinationClock'
import {onDay} from '../domain/managedStock'
import React,{useEffect,useState,useContext} from 'react'
import {useLanguage} from '../i18n'
import {GuideContact} from './GuideContact'
import {homes} from '../data/bangGuide'
import villas from '../data/layantara.json'
import apartments from '../data/managedHomes.json'
import {portfolioSales} from '../data/managedPortfolio'
import {resortKey,unitMatches} from '../domain/residenceOffers'
import type {HostProperty} from '../domain/HostSchedule'

type Board={dates:string[];units:{code:string;nights:(number|null)[]}[]}

export function ManagedCalendar({days,properties,search,orders,openBooking}:{orders:BookingRecord[];openBooking?:(id:string)=>void;days:string[];properties:HostProperty[];search:string}){
 const {t,locale}=useLanguage()
 const links=useContext(GuideContact)
 const [data,store]=useState<Awaited<ReturnType<typeof stockApi>>>()
 const [selected,pick]=useState<string[]>([])
 const [notice,tell]=useState('')
 async function reload(){
   try{store(await stockApi());tell('')}catch{store(undefined);tell(t('Настройки недоступны','Inventory settings unavailable'))}
 }
 useEffect(()=>{void reload()},[])
 const permissionKey=JSON.stringify(data?.scope)
 useEffect(()=>{
   if(!data?.scope||data.scope.admin)return
   let live=true
   const timer=setInterval(async()=>{
     try{
       const latest=await stockApi()
       if(live&&JSON.stringify(latest.scope)!==permissionKey)window.location.reload()
     }catch{if(live){store(undefined);pick([]);tell(t('Проверьте доступ','Check access'))}}
   },60000)
   return ()=>{live=false;clearInterval(timer)}
 },[permissionKey])
 const [board,set]=useState<Board>()
 const [error,fail]=useState(false)
 const [retry,refresh]=useState(0)
 useEffect(()=>pick([]),[search])
 const week=useWeek(days[0],retry)
 const [ref,inspect]=useState('')
 const stay=week?.stays.find(s=>s.id===ref)
 const [category,setCategory]=useState('')
 const [night,setNight]=useState('')
 const editor=React.useRef<HTMLDivElement>(null)
 const today=destinationDay('phuket')
 useEffect(()=>{setNight('')},[days[0],search])
 function open(ids:string[],date:string){
   pick(ids);setNight(date);tell('')
   requestAnimationFrame(()=>{editor.current?.scrollIntoView({block:'center'});editor.current?.focus({preventScroll:true})})
 }
 const [project,select]=useState('')
 useEffect(()=>{
   const c=new AbortController()
   let timer:ReturnType<typeof setTimeout>
   async function load(){
     try{
       const response=await fetch('/api/layantara/calendar',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}',cache:'no-store',signal:c.signal})
       if(!response.ok)throw Error()
       const result=await response.json()
       if(!Array.isArray(result.dates)||!Array.isArray(result.units)||!result.units.every((u:Board['units'][number])=>Array.isArray(u.nights)))throw Error()
       if(!c.signal.aborted){set(result);fail(false)}
     }catch{if(!c.signal.aborted){set(undefined);fail(true)}}
     if(!c.signal.aborted)timer=setTimeout(load,60000)
   }
   void load()
   return ()=>{c.abort();clearTimeout(timer)}
 },[retry])
 useEffect(()=>inspect(''),[project,category,search,days[0],selected])
 const names=new Map(homes.map(h=>[h.id,h.name]))
 const forSale=portfolioSales.filter(u=>{
   if(!data || (data.scope&&!data.scope.projects.includes(u.project)))return false
   const onlineId=links?.linkedProject?.(u.project)?.propertyId??u.project
   if(links?.projects?.some(p=>p.id===onlineId&&p.unitSummaries?.some(row=>row.salePrice>0&&unitMatches(row,u.id))))return false
   return (!project||u.project===project)&&[u.label,names.get(u.project)].join(' ').toLowerCase().includes(search.trim().toLowerCase())
 })
 const managed=apartments.filter(a=>{
   const link=links?.linkedProject?.(a.project)?.propertyId
   return !properties.some(p=>(p.id===a.project||p.id===link)&&'unitSummaries' in p&&p.unitSummaries?.some(u=>unitMatches(u,a.id)))
 })
 const rows=[
   ...managed.map(a=>({id:a.id,project:a.project,code:a.label||'Ocean Stone',category:''})),
   ...villas.flatMap(v=>v.units.map(code=>({id:code,project:resortKey,code,category:v.name})))
 ].filter(r=>data&&(!data.scope||data.scope.projects.includes(r.project)))
 const filtered=rows.filter(r=>(!category||r.category===category)&&(!project||r.project===project)&&[r.code,r.category,names.get(r.project)].join(' ').toLowerCase().includes(search.trim().toLowerCase()))
 const indexes=days.map(day=>board?.dates.indexOf(day)??-1)
 return <section className="min-w-0 space-y-3 border-t border-line pt-4">
  {forSale.length>0&&!category&&<details className="rounded-ctl border border-line px-3">
    <summary className="cursor-pointer py-3 font-semibold text-brand">{t('Вторичное жильё','Secondary market')} · {forSale.length}</summary>
    <p className="mb-2 text-sm text-muted">{t('Цена за квартиру. Тарифы и блокировки календаря относятся только к аренде.','Asking prices per home. Rates and calendar blocks apply to rentals only.')}</p>
    {forSale.map(u=><a key={u.id} className="flex flex-wrap gap-2 items-center justify-between py-3 min-h-12 border-t border-line text-sm hover:underline"
      href={'/?'+new URLSearchParams({tab:'investments',inv:'resale',project:u.project,lang:locale.split('-')[0]})}>
      <span>{names.get(u.project)} {u.label} · Leasehold</span>
      <strong className="text-brand tabular-nums">{thb(u.salePriceTHB)} →</strong>
    </a>)}
  </details>}
  <h4 className="font-semibold">{t('Квартиры по запросу и виллы Layantara','On-request apartments and Layantara villas')} · {filtered.length}</h4>
  <div className="flex flex-wrap gap-2">
   <select aria-label={t('Комплекс','Residence')} className="min-w-0 max-w-full rounded-ctl border p-2 min-h-11" value={project} onChange={e=>{select(e.target.value);setCategory("");setNight("");pick([])}}>
    <option value="">{t('Все комплексы','All residences')}</option>
    {[...new Set(rows.map(r=>r.project))].map(id=><option key={id} value={id}>{names.get(id)} · {rows.filter(r=>r.project===id).length}</option>)}
   </select>
   {project===resortKey&&<select aria-label={t('Категория вилл','Villa category')} className="rounded-ctl border min-h-11 p-2 max-w-full" value={category} onChange={e=>{setCategory(e.target.value);pick([]);setNight('')}}>
    <option value="">{t('Все категории','All categories')}</option>
    {villas.map(v=><option key={v.id} value={v.name}>{v.name} · {v.units.length}</option>)}
   </select>}
   <button type="button" className="text-brand min-h-11 underline"  onClick={()=>{set(undefined);fail(false);refresh(n=>n+1)}}>{t('Обновить виллы','Refresh villas')}</button>
  </div>
  <div className="flex flex-wrap gap-3">
   <button type="button" className="min-h-11 text-brand underline" onClick={()=>pick(filtered.map(r=>r.id))}>{t('Выбрать показанные','Select visible')} · {filtered.length}</button>
   <button type="button" className="min-h-11 text-brand underline" onClick={()=>pick([])}>{t('Снять выбор','Clear selection')}</button>
  </div>
  {notice&&<p role="status">{notice}</p>}
  <a className="inline-flex items-center min-h-11 text-brand underline" target="_blank" rel="noopener noreferrer" href="https://www.tmd.go.th/en/weather/province/phuket">{t('Погода на Пхукете · метеослужба Таиланда ↗','Phuket weather · Thai Meteorological Department ↗')}</a>
  {data?.scope&&<StockTools scope={data.scope} revision={data.revision} reload={async()=>{await reload();pick([]);set(undefined);refresh(n=>n+1)}} days={days} units={filtered.map(r=>r.id)}/>}
  <WeekSummary week={week} days={days} ids={filtered.filter(r=>r.project===resortKey).map(r=>r.id)}/>
  <div ref={editor} tabIndex={-1} className="scroll-mt-28">
  <div key={stay?.id||selected.join(',')+'|'+(night||days[0])}>
  {stay?<StayInfo update={data?.scope?.admin?()=>refresh(n=>n+1):undefined} stay={stay} orders={orders} openBooking={openBooking} close={()=>inspect('')}/>:<StockEditor ids={selected} start={night||days[0]} data={data} reload={reload} saved={next=>{store(next);setNight("");pick([]);tell(t('Изменения сохранены','Changes saved'));set(undefined);refresh(n=>n+1)}}/>}
  </div></div>
  {!filtered.length&&<p role="status">{t('Нет совпадений. Проверьте поиск и фильтры.','No matches. Check search and filters.')}</p>}
  <details className="text-sm"><summary className="cursor-pointer text-brand py-2">{t('Обозначения и выбор дат','Calendar key and date selection')}</summary>
  <p className="text-sm">{t('Нажмите на ночь в строке объекта или группы. В редакторе можно продлить период.','Choose a night on a unit or group row. Extend the period in the editor.')}</p>
  <p className="text-sm">{t('THB за ночь для гостя. × — недоступно, ? — цена по запросу, — нет данных.','Guest rate in THB per night. × unavailable, ? on request, — no data.')}</p></details>
  {error&&<p role="status">{t('Календарь Layantara недоступен. Занятость не подтверждена.','Layantara calendar unavailable. Occupancy unverified.')}</p>}
  <div className="overflow-auto max-h-[32rem]">
   <table className="w-full text-center text-xs border-separate border-spacing-1">
    <thead><tr><th className="sticky top-0 left-0 bg-white z-20 text-left">{t('Объект','Property')}</th>
    {days.map(d=><th key={d} className="sticky top-0 bg-white z-10 py-2">{d.slice(8)}.{d.slice(5,7)}</th>)}</tr></thead>
    <tbody>{filtered.map((row,index)=>{
     const group=row.category||row.project
     const prev=filtered[index-1]
     const first=group!==(prev?.category||prev?.project)
     const members=first?filtered.filter(r=>(r.category||r.project)===group).map(r=>r.id):[]
     const title=row.category||names.get(row.project)

     const unit=board?.units.find(u=>u.code===row.code)
     return <React.Fragment key={row.id}>
     {first&&<tr className="bg-brand-50 text-brand" data-group={group}>
      <th scope="row" className="sticky left-0 bg-brand-50 rounded-l-lg">
       <button type="button" className="min-h-11 w-32 text-left px-2 hover:underline" onClick={()=>open(members,days[0])}>{title} · {members.length}<span className="block text-brand underline">{t('Выбрать группу','Select group')}</span></button>
      </th>
      {days.map(d=><td key={d}><button type="button" className="w-full min-h-11 hover:bg-brand-50" disabled={d<today} aria-label={title+' · '+members.length+' · '+d} onClick={()=>open(members,d)}>{d.slice(8)}.{d.slice(5,7)}</button></td>)}
     </tr>}
     <tr data-unit={row.id}>
      <th className="sticky left-0 bg-white text-left" scope="row"><div className="w-32"><label className="min-h-11 flex items-center gap-2"><input type="checkbox" checked={selected.includes(row.id)} onChange={e=>pick(e.target.checked?[...selected,row.id]:selected.filter(id=>id!==row.id))}/>{row.code}</label><span className="block text-muted font-normal">{names.get(row.project)} {row.category}</span>{!!data?.stock[row.id]?.monthly&&<span className="block font-normal text-brand">{baht(data.stock[row.id].monthly!)}{t(' / мес',' / mo')}</span>}</div></th>
      {indexes.map((idx,i)=>{
        const booking=row.project===resortKey?week?.stays.find(s=>s.units.includes(row.id)&&s.arrival<=days[i]&&days[i]<s.departure):undefined
        if(booking)return <td key={days[i]} className={booking.status==='Pending'?'bg-ochre-50':'bg-brand-hover text-white'}>
         <button type="button" className="min-h-11 min-w-16 w-full hover:underline" aria-label={row.code+' · '+days[i]+' · '+booking.id} onClick={()=>{inspect(booking.id);editor.current?.scrollIntoView({block:'center'})}}>{booking.arrival===days[i]||!i?booking.id:'↔'}</button>
        </td>
        const config=data?.stock[row.id]
        const external=onDay(config?.external,days[i])
        const local=external||onDay(config?.blocks,days[i])
        const price=local?-1:row.project===resortKey?unit?.nights[idx]:onDay(config?.rates,days[i])??null
        const priced=typeof price==='number'&&Number.isSafeInteger(price)&&price>0
        return <td key={days[i]} className={'min-w-16 rounded-ctl h-12 '+(priced?'bg-brand-50 text-brand':price===-1?'bg-line-soft':'bg-ochre-50')}>
          <button type="button" className="w-full min-h-11 hover:ring-2 ring-brand rounded-ctl aria-pressed:ring-2" aria-pressed={selected.includes(row.id)&&days[i]===(night||days[0])} disabled={days[i]<today} aria-label={row.code+' · '+days[i]+' · '+(priced?price/100+' THB':price===-1?t('Закрыто','Closed'):t('По запросу','On request'))} onClick={()=>open([row.id],days[i])}>
          {priced?(price/100).toLocaleString(locale):price===-1?(external?'× EXT':local?'× OSS':'×'):price===null?'?':'—'}
          {onDay(config?.minimums,days[i])&&<small className="block">{t('мин. ','min. ')}{onDay(config?.minimums,days[i])}</small>}
          </button>
        </td>
      })}
     </tr></React.Fragment>
    })}</tbody>
   </table>
  </div>
 </section>
}
