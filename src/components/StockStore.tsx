import React from 'react'
import {type Stock,stayPrice} from '../domain/managedStock'
import {StayDates} from './ResortListing'
import {useLanguage} from '../i18n'
import {baht} from '../domain/thb'
import {destinationDay} from '../domain/destinationClock'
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
export function useStayPrice(id?:string,dates?:{from:string;until:string}|null){
 const stock=useStock()
 return id?stayPrice(stock,id,destinationDay('phuket'),dates):undefined
}
export function StockPrice({id}:{id:string}){
 const {t}=useLanguage()
 const price=useStayPrice(id,React.useContext(StayDates))!
 if(price.kind==='closed')return <span>{t('Даты закрыты','Dates blocked')}</span>
 if(price.kind==='ask')return <span>{t('Цена по запросу','Price on request')}</span>
 const amount=baht(price.satang)
 return <span data-stay-price={price.kind}>
  {price.kind==='night'?t('от ','From ')+amount:amount}
  <span className="font-normal text-muted">{price.kind==='total'?' '+t('за весь срок','per stay'):price.kind==='month'?t(' / мес',' / mo'):t(' / ночь',' / night')}</span>
 </span>
}
