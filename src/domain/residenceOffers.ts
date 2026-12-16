import {portfolioSales} from '../data/managedPortfolio'
import type {PropertyComplex} from '../types'
import apartments from '../data/managedHomes.json'
import villas from '../data/layantara.json'
import {matchingInventory} from './projectInventory'

export const resortKey='layantara-villa-resort'
const isCondoClass=(c:string)=>c==='condo'||c==='serviced_apartment'
export function matchesStayType(types:string[],kind:string,id:string){
  return !types.length || types.includes(kind) ||
    (id===resortKey && types.some(t=>['hotel','villa','resort'].includes(t))) ||
    (isCondoClass(kind) && types.some(isCondoClass)) ||
    (kind==='resort' && types.includes('hotel'))
}

const normalize=(code:string)=>code.trim().toUpperCase().replace(/[\s-]+/g,'')
export function unitMatches(unit:{unitId:string;unitCode?:string;name:string},code:string){
  return [unit.unitCode,unit.unitId,unit.name].some(v=>v&&normalize(v)===normalize(code))
}
export function managedSalesFor(id:string,p?:Pick<PropertyComplex,'unitSummaries'>,withdrawn:string[]=[]){
  return portfolioSales.filter(s=>s.project===id&&!withdrawn.includes(s.id)&&!p?.unitSummaries?.some(u=>u.salePrice>0&&unitMatches(u,s.id)))
}
export function residenceOffers(id:string,p?:Pick<PropertyComplex,'dealModes'|'unitSummaries'>,withdrawn:string[]=[]){
  const codes=new Set((id===resortKey?villas.flatMap(v=>v.units):
    apartments.filter(a=>a.project===id).map(a=>a.id)).map(normalize))
  const units=p?.unitSummaries||[]
  const rentals=new Map<string,number>()
  for(const mode of ['rent_short','rent_long'] as const){
    if(!p?.dealModes.includes(mode))continue
    for(const unit of matchingInventory(units,mode)){
      const key=[...codes].find(code=>unitMatches(unit,code))
      if(key) codes.delete(normalize(key))
      rentals.set(unit.unitId,unit.availableCount)
    }
  }
  const sale=p?.dealModes.some(m=>m.startsWith('buy_'))?
    matchingInventory(units,'buy_resale').reduce((sum,u)=>sum+u.availableCount,0):0
  return {rent:codes.size+[...rentals.values()].reduce((sum,n)=>sum+n,0),sale:sale+managedSalesFor(id,p,withdrawn).length}
}
