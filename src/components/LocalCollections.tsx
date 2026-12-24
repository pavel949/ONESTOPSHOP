import {useState,type ReactNode} from 'react'
import {useLanguage} from '../i18n'
import {MARKET_GRID_CLASS} from './UnifiedMarketCard'

// The directory pages its rows first. Each visible offer belongs to exactly one shelf.
export function LocalCollections<T>({rows,group,render}:{rows:T[],group?:(item:T)=>string,render:(item:T)=>ReactNode}){
 const {t}=useLanguage()
 const [expanded,set]=useState<string[]>([])
 const shelves=new Map<string,T[]>()
 for(const item of rows){
  const label=group?.(item)||''
  if(!shelves.has(label))shelves.set(label,[])
  shelves.get(label)!.push(item)
 }
 return <>{Array.from(shelves,([label,items])=>{
  const open=expanded.includes(label)
  const rail=!!label&&items.length>1&&!open
  return <div key={label} className="min-w-0 space-y-2">
   {label&&<div className="flex items-center justify-between gap-2">
    <h3 className="text-base font-semibold">{label}</h3>
    {items.length>1&&<button type="button" aria-expanded={open} className="min-h-11 shrink-0 text-brand text-sm font-semibold" onClick={()=>set(open?expanded.filter(x=>x!==label):[...expanded,label])}>{open?t('Свернуть','Collapse'):t('Плиткой','Grid view')}</button>}
   </div>}
   <div className={rail?'grid grid-flow-col auto-cols-[86%] sm:auto-cols-[46%] lg:auto-cols-[32%] gap-4 lg:gap-6 overflow-x-auto snap-x pb-2 [&>article]:snap-start items-stretch':MARKET_GRID_CLASS}>
    {items.map(render)}
   </div>
  </div>
 })}</>
}
