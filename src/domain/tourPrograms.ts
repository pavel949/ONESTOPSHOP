import type {CatalogOffering} from '../types'

export type TourInfo={program:string;languages:string[];cancelHours?:number}
export type TourMap=Record<string,TourInfo>

export function tourInfo(value:unknown):TourInfo{
 const v=value as Partial<TourInfo>|null
 return {
  program:typeof v?.program==='string'?v.program.trim().slice(0,80):'',
  languages:Array.isArray(v?.languages)?Array.from(new Set(v.languages.filter(x=>typeof x==='string').map(x=>x.trim().toUpperCase()).filter(x=>/^[A-Z]{2}$/.test(x)))).slice(0,12):[],
  ...(typeof v?.cancelHours==='number'&&Number.isInteger(v.cancelHours)&&v.cancelHours>0&&v.cancelHours<=720?{cancelHours:v.cancelHours}:{})
 }
}
export function tourTotal(o:CatalogOffering,people:number){
 if(!Number.isInteger(people)||people<1||people>o.capacity||!(o.priceAmount>0)||!Number.isFinite(o.priceAmount))return
 if(o.pricingUnit==='per_trip')return o.priceAmount
 if(o.pricingUnit==='per_person'&&people<=60)return Math.round(o.priceAmount*people*100)/100
}
export function variants(o:CatalogOffering,items:CatalogOffering[],info:TourMap){
 const code=info[o.id]?.program
 return !code?[]:items.filter(x=>x.approvalStatus==='approved'&&x.ownerId===o.ownerId&&x.destinationId===o.destinationId&&x.partnerId===o.partnerId&&x.verticalId===o.verticalId&&info[x.id]?.program===code&&x.id!==o.id)
}
