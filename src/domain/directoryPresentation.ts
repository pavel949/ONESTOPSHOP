import {developmentUnits,type DevelopmentStock} from './developmentInventory'
import type {DeveloperProfile, PropertyComplex} from '../types'
import {eligibleSales, saleSlice, unitSaleMode, type Placement, type ProjectRow} from './projectShowcase'

export function saleFloor(p?:PropertyComplex,setting?:Placement){
 if(!p)return 0
 const value=p.unitSummaries?.length?eligibleSales(p,setting).minSalePrice:unitSaleMode(p,undefined,setting)?p.minSalePrice:0
 return value&&Number.isFinite(value)&&value>0?value:0
}
export type BuildChannel='all'|'developer'|'assignment'
export function buildOffers(row:ProjectRow,ready:boolean,stock?:DevelopmentStock){
 const project=ready&&row.visible&&row.eligible&&row.offPlan&&!row.completed&&!row.operating?row.p:undefined
 const units=project&&stock?developmentUnits(project,row.setting,stock):undefined
 function channel(mode:'buy_new'|'buy_assignment'){
   if(!project)return
   if(units){
     const available=units.filter(u=>u.kind===(mode==='buy_new'?'new':'assignment'))
     if(available.length)return {count:available.reduce((n,u)=>n+u.count,0),from:Math.min(...available.map(u=>u.priceUsd))}
     if(project.unitSummaries?.length||mode==='buy_assignment'||stock?.units.length)return
   }
   const slice=saleSlice(project,mode,row.setting)
   if(mode==='buy_assignment'&&!slice?.unitSummaries?.length)return
   if(!slice||!Number.isFinite(slice.minSalePrice)||!(slice.minSalePrice>0))return
   // A published project floor is not evidence of how many units are for sale.
   const count=slice.unitSummaries.length?slice.unitSummaries.reduce((sum,u)=>sum+u.availableCount,0):undefined
   return {count,from:slice.minSalePrice}
 }
 return {developer:channel('buy_new'),assignment:channel('buy_assignment')}
}
export function buildFloor(offers:ReturnType<typeof buildOffers>,channel:BuildChannel){
 if(channel!=='all')return offers[channel]?.from??0
 const from=Math.min(offers.developer?.from??Infinity,offers.assignment?.from??Infinity)
 return Number.isFinite(from)?from:0
}
export function directoryRow(row:ProjectRow,ready:boolean,stock?:DevelopmentStock){
 const p=ready?row.p:undefined
 const offers=buildOffers(row,ready,stock)
 const salePrice=row.offPlan&&stock?buildFloor(offers,'all'):saleFloor(p,row.setting)
 const nightly=p?.dealModes.includes('rent_short')?(p.unitSummaries||[]).filter(u=>u.availableCount>0&&Number.isFinite(u.pricePerNight)&&u.pricePerNight>0).map(u=>u.pricePerNight):[]
 return {...row,p,offers,sale:!!salePrice,rental:ready&&row.rental,assignment:!!offers.assignment,salePrice,nightPrice:nightly.length?Math.min(...nightly):0}
}
export function developerNames(rows:ProjectRow[],developers:DeveloperProfile[]){
 const names=new Map<string,string>()
 for(const r of rows){
  if(!r.visible||!r.developerId)continue
  const d=developers.find(d=>d.id===r.developerId)
  const name=d?d.status==='published'&&d.name:r.h?.project?.developerId===r.developerId&&r.h.project.developerOrBrand
  if(name&&name.trim())names.set(r.developerId,name)
 }
 return names
}
