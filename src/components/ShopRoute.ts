import {createContext} from 'react'
import {primaryServices,tourRoots,type Branch} from '../domain/marketTree'
import type {CatalogVertical} from '../types'
import {experienceVertical} from '../domain/market'
import {niches} from '../domain/marketHubs'

export const ShopRoute=createContext<{root?:Branch;slug?:string;enter:(branch?:Branch)=>void}|null>(null)
// Route IDs can arrive before the registry. Resolve their display labels only
// from the live, active catalogue for the current marketplace.
export function readShopId(tab:string){
 if(tab!=='services'&&tab!=='experiences')return
 return new URLSearchParams(location.search).get('shop')||undefined
}
export function resolveShop(tab:string,id:string|undefined,verticals:CatalogVertical[]):Branch|undefined{
 if(!id)return
 const fixed=tab==='services'?primaryServices:tab==='experiences'?tourRoots:[]
 const builtIn=fixed.find(row=>row.id===id)
 const row=verticals.find(v=>v.isActive&&(tab==='experiences'?experienceVertical(v)&&id===v.id:
   tab==='services'&&((v.group==='mobility'&&id===v.id)||(v.group==='services'&&id==='catalog:'+v.id))))
 return row?{id,ru:row.titleRu?.trim()||row.title,en:row.title}:builtIn
}
export function nicheFor(tab:string,id:string){
 const slug:Record<string,string>=tab==='services'
   ?{cars:'car-rental',bikes:'car-rental',flowers:'flowers',travel:'transfers',visas:'visas',law:'legal'}
   :{events:'events',sea_programs:'yachts',restaurants:'restaurants',food_culture:'restaurants',tours_excursions:'tours',shows_events:'shows',wellness_nature:'wellness',golf:'wellness',diving:'wellness',nature:'wellness'}
 return niches.find(n=>n[0]===tab&&n[1]===slug[id])
}
