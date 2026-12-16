import type {DeveloperProfile, PropertyComplex} from '../types'
import {eligibleSales, unitSaleMode, type Placement, type ProjectRow} from './projectShowcase'

export function saleFloor(p?:PropertyComplex,setting?:Placement){
 if(!p)return 0
 const value=p.unitSummaries?.length?eligibleSales(p,setting).minSalePrice:unitSaleMode(p,undefined,setting)?p.minSalePrice:0
 return value&&Number.isFinite(value)&&value>0?value:0
}
export function directoryRow(row:ProjectRow,ready:boolean){
 const p=ready?row.p:undefined
 const salePrice=saleFloor(p,row.setting)
 const nightly=p?.dealModes.includes('rent_short')?(p.unitSummaries||[]).filter(u=>u.availableCount>0&&Number.isFinite(u.pricePerNight)&&u.pricePerNight>0).map(u=>u.pricePerNight):[]
 return {...row,p,sale:!!salePrice,rental:ready&&row.rental,assignment:ready&&row.assignment,salePrice,nightPrice:nightly.length?Math.min(...nightly):0}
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
