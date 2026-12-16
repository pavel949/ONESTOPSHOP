import {createContext} from 'react'
import {primaryServices,tourRoots,type Branch} from '../domain/marketTree'
import {niches} from '../domain/marketHubs'

export const ShopRoute=createContext<{root?:Branch;slug?:string;enter:(branch?:Branch)=>void}|null>(null)
export function readShop(tab:string){
 const id=new URLSearchParams(location.search).get('shop')
 return (tab==='services'?primaryServices:tab==='experiences'?tourRoots:[]).find(row=>row.id===id)
}
export function nicheFor(tab:string,id:string){
 const slug:Record<string,string>=tab==='services'
   ?{cars:'car-rental',bikes:'car-rental',flowers:'flowers',travel:'transfers',visas:'visas',law:'legal'}
   :{sea_programs:'yachts',restaurants:'restaurants',tours_excursions:'tours',shows_events:'shows'}
 return niches.find(n=>n[0]===tab&&n[1]===slug[id])
}
