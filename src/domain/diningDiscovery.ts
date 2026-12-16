import type {BangCard} from '../data/bangTypes'
import type {CatalogOffering} from '../types'
export type DiningChoice={cuisine:string[],place:string[],occasion:string[],budget:string[]}
export const anyDining:DiningChoice={cuisine:[],place:[],occasion:[],budget:[]}
export type Venue={cuisine:string[],place:string[],occasion:string[],budget:string[]}
export const bands=['low','mid','high','premium','ask']
export function priceBand(thb?:number){
 return !thb||thb<=0||!Number.isFinite(thb)?'ask':thb<=500?'low':thb<=1000?'mid':thb<=2000?'high':'premium'
}
export function directoryVenue(card:BangCard):Venue{
 return {cuisine:card.cuisine??[],place:card.diningPlaces??[],occasion:card.diningOccasions??[],budget:[priceBand(card.priceTHB)]}
}
function values(raw:unknown){
 return typeof raw==='string'?raw.split(/[,;|]/).map(s=>s.trim()).filter(Boolean):[]
}
export function liveVenue(o:CatalogOffering,rate:number):Venue{
 const attrs=o.customAttributes??{}
 const cuisine=values(attrs.cuisine)
 return {cuisine:cuisine.length?cuisine:values(o.subcategory),place:values(o.area),
  occasion:values(attrs.occasion),budget:[priceBand(o.pricingUnit==='per_person'?o.priceAmount*rate:undefined)]}
}
export function fitsDining(v:Venue,f:DiningChoice){
 return (Object.keys(anyDining) as (keyof DiningChoice)[]).every(k=>!f[k].length||f[k].some(x=>v[k].includes(x)))
}
export function readDining(raw:string|null){
 const out={...anyDining}
 try{
  const parsed=JSON.parse(raw||'{}')
  for(const k of Object.keys(out) as (keyof DiningChoice)[]){
   if(Array.isArray(parsed?.[k]))out[k]=[...new Set<string>(parsed[k].filter((v:unknown)=>typeof v==='string'&&v.length>0&&v.length<=100))].slice(0,40)
  }
 }catch{}
 return out
}
