import apartments from '../data/managedHomes.json'
import villas from '../data/layantara.json'
export const villaIds=new Set(villas.flatMap(v=>v.units))
const keys=new Set([...apartments.map(u=>u.id),...villaIds])
type Period={from:string;until:string;value:number}
export type Profile={sqm?:number;floor?:number;bedrooms?:number;bathrooms?:number;capacity?:number;cover?:number;ru?:string;en?:string}
export type Stock=Record<string,{profile?:Profile;rates?:Period[];monthly?:number;longRates?:Period[];blocks?:Period[];external?:Period[];minimums?:Period[]}>
export type Change={ids:string[];longStay?:boolean;calendar?:string;minimum?:number;action:'monthly'|'import'|'minimum'|'clearMinimum'|'rate'|'reset'|'block'|'release'|'profile';from:string;until:string;price:string;profile?:Profile}
export const validDay=(s:string)=>typeof s==='string'&&/^20\d\d-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s
export const onDay=(ranges:Period[]=[],day:string)=>ranges.find(r=>r.from<=day&&day<r.until)?.value
/** The owner closed the night, or the calendar of another booking site did. */
export const nightTaken=(stock:Stock,id:string,day:string)=>!!(onDay(stock[id]?.blocks,day)||onDay(stock[id]?.external,day))
export function stayTotal(stock:Stock,id:string,from:string,until:string){
 if(!validDay(from)||!validDay(until)||until<=from||Date.parse(until)-Date.parse(from)>180*86400000)return null
 let total=0,complete=true
 for(let ms=Date.parse(from);ms<Date.parse(until);ms+=86400000){
   const day=new Date(ms).toISOString().slice(0,10)
   if(nightTaken(stock,id,day))return -1
   const price=onDay(stock[id]?.rates,day)
   if(price)total+=price
   else complete=false
 }
 return complete?total:null
}
const nightsOf=(from:string,until:string)=>Math.round((Date.parse(until)-Date.parse(from))/86400000)
/** From this length a stay is let by the month, not by the night. */
export const MONTH_NIGHTS=28
export type StayPrice={kind:'closed'}|{kind:'total'|'month'|'night';satang:number}|{kind:'ask'}
/**
 * What a guest is told about the price of an apartment: the sum for the chosen dates, the monthly
 * price for a long stay, otherwise the lowest nightly price still ahead. Only figures the owner typed.
 */
export function stayPrice(stock:Stock,id:string,today:string,dates?:{from:string;until:string}|null):StayPrice{
 const unit=stock[id]
 const total=dates?stayTotal(stock,id,dates.from,dates.until):null
 if(total===-1)return {kind:'closed'}
 const month=unit?.monthly&&unit.monthly>0?unit.monthly:undefined
 if(dates&&month&&nightsOf(dates.from,dates.until)>=MONTH_NIGHTS)return {kind:'month',satang:month}
 if(total)return {kind:'total',satang:total}
 const nightly=(unit?.rates||[]).filter(r=>r.until>today&&r.value>0).map(r=>r.value)
 if(nightly.length)return {kind:'night',satang:Math.min(...nightly)}
 return month?{kind:'month',satang:month}:{kind:'ask'}
}
export const isPriced=(p:StayPrice)=>p.kind!=='ask'&&p.kind!=='closed'
/** Homes with a price come first; the order inside each half stays as it was. */
export function pricedFirst<T extends {id:string}>(rows:T[],stock:Stock,today:string,dates?:{from:string;until:string}|null):T[]{
 const priced=new Map(rows.map(r=>[r.id,isPriced(stayPrice(stock,r.id,today,dates))]))
 return [...rows].sort((a,b)=>Number(priced.get(b.id))-Number(priced.get(a.id)))
}
export function changeStock(stock:Stock,c:Change,today:string):Stock{
 if(!c||!Array.isArray(c.ids)||!c.ids.length||c.ids.length>keys.size||new Set(c.ids).size!==c.ids.length||c.ids.some(id=>!keys.has(id)))throw Error('units')
 const next={...stock}
 if(c.action==='import'){
   const id=c.ids[0]
   if(c.ids.length!==1||villaIds.has(id)||typeof c.calendar!=='string'||!c.calendar.trim()||c.calendar.length>25000)throw Error('calendar')
   const external=c.calendar.trim()==='CLEAR'?[]:c.calendar.trim().split(/\r?\n/).map(line=>{
     const [from,until,...extra]=line.trim().split(/[,;]/)
     if(extra.length||!validDay(from)||!validDay(until)||until<=from)throw Error('period')
     return {from,until,value:1}
   })
   next[id]={...stock[id],external}
   if(JSON.stringify(next).length>320000)throw Error('size')
   return next
 }
 if(c.action==='profile'){
   const id=c.ids[0],unit=apartments.find(a=>a.id===id)
   if(!unit||c.ids.length!==1||!c.profile||typeof c.profile!=='object'||Array.isArray(c.profile))throw Error('profile')
   const limits:Record<string,number[]>={sqm:[1,5000],floor:[0,150],capacity:[1,30],bedrooms:[0,30],bathrooms:[1,30]}
   for(const [k,v] of Object.entries(c.profile)){
     if(k==='ru'||k==='en'){if(typeof v!=='string'||v.length>1500)throw Error('copy')}
     else if(k==='cover'){if(typeof v!=='number'||!unit.images.includes(v))throw Error('photo')}
     else if(!Object.hasOwn(limits,k)||typeof v!=='number'||!Number.isInteger(v)||v<limits[k][0]||v>limits[k][1])throw Error('field')
   }
   next[id]={...stock[id],profile:c.profile}
   return next
 }
 if(c.action==='monthly'){
   const price=typeof c.price==='string'?c.price.trim():'x'
   if(c.ids.some(id=>villaIds.has(id))||price!==''&&(!/^\d{1,8}([.,]\d{1,2})?$/.test(price)||Number(price.replace(',','.'))<=0))throw Error('price')
   for(const id of c.ids){
     const {monthly:_,...rest}=stock[id]??{}
     next[id]=price===''?rest:{...rest,monthly:Math.round(Number(price.replace(',','.'))*100)}
   }
   if(JSON.stringify(next).length>320000)throw Error('size')
   return next
 }
 const {from,until,action}=c
 if(!['rate','reset','block','release','minimum','clearMinimum'].includes(action)||!validDay(from)||!validDay(until)||from<today||until<=from||Date.parse(until)-Date.parse(from)>730*86400000)throw Error('dates')
 const minimum=action==='minimum'||action==='clearMinimum'
 if(minimum&&(!c.ids.every(id=>villaIds.has(id))||action==='minimum'&&(!Number.isInteger(c.minimum)||c.minimum!<1||c.minimum!>29)))throw Error('minimum')
 if(c.longStay!==undefined&&typeof c.longStay!=='boolean')throw Error('term')
 if(c.longStay&&(!c.ids.every(id=>villaIds.has(id))||!['rate','reset'].includes(action)))throw Error('term')
 const field=c.longStay?'longRates':minimum?'minimums':action==='rate'||action==='reset'?'rates':'blocks'
 if(action==='rate'&&(typeof c.price!=='string'||!/^\d{1,8}([.,]\d{1,2})?$/.test(c.price)||Number(c.price.replace(',','.'))<=0||new Set(c.ids.map(id=>villaIds.has(id))).size>1))throw Error('price')
 for(const id of c.ids){
   const spans:Period[]=[]
   for(const r of stock[id]?.[field]||[]){
     if(r.until<=from||r.from>=until)spans.push({...r})
     else{
       if(r.from<from)spans.push({...r,until:from})
       if(r.until>until)spans.push({...r,from:until})
     }
   }
   if(action==='minimum')spans.push({from,until,value:c.minimum!})
   if(action==='rate'||action==='block')spans.push({from,until,value:action==='block'?1:Math.round(Number(c.price.replace(',','.'))*100)})
   const result:Period[]=[]
   for(const r of spans.sort((a,b)=>a.from.localeCompare(b.from))){
     const last=result.at(-1)
     if(last&&last.until===r.from&&last.value===r.value)last.until=r.until
     else result.push(r)
   }
   next[id]={...stock[id],[field]:result}
 }
 if(JSON.stringify(next).length>320000)throw Error('size')
 return next
}
