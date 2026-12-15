import {StockEditor,stockApi} from './StockEditor'
import {onDay} from '../domain/managedStock'
import React,{useEffect,useState,useContext} from 'react'
import {useLanguage} from '../i18n'
import {GuideContact} from './GuideContact'
import {homes} from '../data/bangGuide'
import villas from '../data/layantara.json'
import apartments from '../data/managedHomes.json'
import {resortKey,unitMatches} from '../domain/residenceOffers'
import type {HostProperty} from '../domain/HostSchedule'

type Board={dates:string[];units:{code:string;nights:(number|null)[]}[]}

export function ManagedCalendar({days,properties,search}:{days:string[];properties:HostProperty[];search:string}){
 const {t,locale}=useLanguage()
 const links=useContext(GuideContact)
 const [data,store]=useState<Awaited<ReturnType<typeof stockApi>>>()
 const [selected,pick]=useState<string[]>([])
 const [notice,tell]=useState('')
 async function reload(){
   try{store(await stockApi());tell('')}catch{store(undefined);tell(t('Настройки недоступны','Inventory settings unavailable'))}
 }
 useEffect(()=>{void reload()},[])
 const [board,set]=useState<Board>()
 const [error,fail]=useState(false)
 const [retry,refresh]=useState(0)
 useEffect(()=>pick([]),[search])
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
 const names=new Map(homes.map(h=>[h.id,h.name]))
 const managed=apartments.filter(a=>{
   const link=links?.linkedProject?.(a.project)?.propertyId
   return !properties.some(p=>(p.id===a.project||p.id===link)&&'unitSummaries' in p&&p.unitSummaries?.some(u=>unitMatches(u,a.id)))
 })
 const rows=[
   ...managed.map(a=>({id:a.id,project:a.project,code:a.label||'Ocean Stone',category:''})),
   ...villas.flatMap(v=>v.units.map(code=>({id:code,project:resortKey,code,category:v.name})))
 ]
 const filtered=rows.filter(r=>(!project||r.project===project)&&[r.code,r.category,names.get(r.project)].join(' ').toLowerCase().includes(search.trim().toLowerCase()))
 const indexes=days.map(day=>board?.dates.indexOf(day)??-1)
 return <section className="min-w-0 space-y-3 border-t border-line pt-4">
  <h4 className="font-semibold">{t('Квартиры по запросу и виллы Layantara','On-request apartments and Layantara villas')} · {filtered.length}</h4>
  <div className="flex flex-wrap gap-2">
   <select aria-label={t('Комплекс','Residence')} className="min-w-0 max-w-full rounded-xl border p-2 min-h-11" value={project} onChange={e=>{select(e.target.value);pick([])}}>
    <option value="">{t('Все комплексы','All residences')}</option>
    {[...new Set(rows.map(r=>r.project))].map(id=><option key={id} value={id}>{names.get(id)}</option>)}
   </select>
   <button type="button" className="text-brand min-h-11 underline" onClick={()=>{set(undefined);fail(false);refresh(n=>n+1)}}>{t('Обновить виллы','Refresh villas')}</button>
  </div>
  <div className="flex flex-wrap gap-3">
   <button type="button" className="min-h-11 text-brand underline" onClick={()=>pick(filtered.map(r=>r.id))}>{t('Выбрать показанные','Select visible')} · {filtered.length}</button>
   <button type="button" className="min-h-11 text-brand underline" onClick={()=>pick([])}>{t('Снять выбор','Clear selection')}</button>
  </div>
  {notice&&<p role="status">{notice}</p>}
  <StockEditor ids={selected} start={days[0]} data={data} reload={reload} saved={next=>{store(next);pick([]);tell(t('Изменения сохранены','Changes saved'));set(undefined);refresh(n=>n+1)}}/>
  <p className="text-sm">{t('THB за ночь для гостя. × — недоступно, ? — цена по запросу, — нет данных.','Guest rate in THB per night. × unavailable, ? on request, — no data.')}</p>
  {error&&<p role="status">{t('Календарь Layantara недоступен. Занятость не подтверждена.','Layantara calendar unavailable. Occupancy unverified.')}</p>}
  <div className="overflow-auto max-h-[32rem]">
   <table className="w-full text-center text-xs border-separate border-spacing-1">
    <thead><tr><th className="sticky top-0 left-0 bg-white z-20 text-left">{t('Объект','Property')}</th>
    {days.map(d=><th key={d} className="sticky top-0 bg-white z-10 py-2">{d.slice(8)}.{d.slice(5,7)}</th>)}</tr></thead>
    <tbody>{filtered.map(row=>{
     const unit=board?.units.find(u=>u.code===row.code)
     return <tr key={row.project+row.code}>
      <th className="sticky left-0 bg-white text-left" scope="row"><div className="w-32"><label className="min-h-11 flex items-center gap-2"><input type="checkbox" checked={selected.includes(row.id)} onChange={e=>pick(e.target.checked?[...selected,row.id]:selected.filter(id=>id!==row.id))}/>{row.code}</label><span className="block text-muted font-normal">{names.get(row.project)} {row.category}</span></div></th>
      {row.project!==resortKey&&!data?.stock[row.id]?.rates?.length&&!data?.stock[row.id]?.blocks?.length?<td colSpan={7} className="bg-amber-50 rounded-lg">{t('По запросу · календарь и тарифы не подключены','On request · no calendar or rates connected')}</td>:indexes.map((idx,i)=>{
        const config=data?.stock[row.id]
        const local=onDay(config?.blocks,days[i])
        const price=local?-1:row.project===resortKey?unit?.nights[idx]:onDay(config?.rates,days[i])??null
        const priced=typeof price==='number'&&Number.isSafeInteger(price)&&price>0
        return <td key={days[i]} className={'min-w-16 rounded-lg h-12 '+(priced?'bg-teal-50 text-teal-900':price===-1?'bg-stone-200':'bg-amber-50')}>
          {priced?(price/100).toLocaleString(locale):price===-1?(local?'× OSS':'×'):price===null?'?':'—'}
        </td>
      })}
     </tr>
    })}</tbody>
   </table>
  </div>
 </section>
}
