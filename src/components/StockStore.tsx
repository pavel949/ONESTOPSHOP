import React from 'react'
import {type Stock,stayTotal} from '../domain/managedStock'
import {StayDates} from './ResortListing'
import {useLanguage} from '../i18n'
let current:Stock={}
let loading:Promise<void>|undefined
const subscribers=new Set<()=>void>()
export function loadStock(){
 if(!loading)loading=fetch('/api/layantara/apartments',{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:'{}',signal:AbortSignal.timeout(10000)})
  .then(async r=>{
    if(!r.ok)throw Error()
    const data=await r.json()
    if(!data.stock)throw Error()
    current=data.stock
  }).catch(()=>{current=Object.fromEntries(Object.entries(current).map(([id,s])=>[id,{profile:s.profile,external:s.external,blocks:s.blocks}]))})
  .finally(()=>{loading=undefined;subscribers.forEach(fn=>fn())})
 return loading
}
export async function refreshStock(){
 if(loading)await loading
 await loadStock()
 return current
}
let timer:ReturnType<typeof setInterval>
function subscribe(fn:()=>void){
 if(!subscribers.size){void loadStock();timer=setInterval(loadStock,60000)}
 subscribers.add(fn)
 return ()=>{subscribers.delete(fn);if(!subscribers.size)clearInterval(timer)}
}
const snapshot=()=>current
export function useStock(){return React.useSyncExternalStore(subscribe,snapshot,snapshot)}
export function StockPrice({id}:{id:string}){
 const {t,locale}=useLanguage()
 const dates=React.useContext(StayDates)
 const stock=useStock()
 const amount=dates?stayTotal(stock,id,dates.from,dates.until):null
 return <span>{amount===-1?t('Даты закрыты','Dates blocked'):amount? (amount/100).toLocaleString(locale)+' THB · '+t('за весь срок','per stay'):t('Цена по запросу','Price on request')}</span>
}
