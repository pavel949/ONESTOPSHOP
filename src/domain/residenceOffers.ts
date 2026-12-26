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
const typedSales=(p?:Pick<PropertyComplex,'dealModes'|'unitSummaries'>)=>p?.dealModes.some(m=>m.startsWith('buy_'))?
  matchingInventory(p.unitSummaries||[],'buy_resale').reduce((sum,u)=>sum+u.availableCount,0):0
/** A number typed for a layout is not a list of homes. Only the project page, which reads the register, prints how many are left. */
export const saleCountExact=(p?:Pick<PropertyComplex,'dealModes'|'unitSummaries'>)=>typedSales(p)<=1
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
  const sale=typedSales(p)
  return {rent:codes.size+[...rentals.values()].reduce((sum,n)=>sum+n,0),sale:sale+managedSalesFor(id,p,withdrawn).length}
}

/**
 * What a guest staying in a residence can buy there today: the number of homes for sale and the
 * lowest asking price in US dollars (directory prices are kept in dollars, managed resales in baht,
 * converted at `thbPerUsd`). Both come from the same records as the "For sale" count, so the
 * bridge from a stay to a purchase never shows a home the directory does not list.
 */
export function residenceSaleSummary(id:string,thbPerUsd:number,p?:Pick<PropertyComplex,'dealModes'|'unitSummaries'>,withdrawn:string[]=[]){
  const {sale}=residenceOffers(id,p,withdrawn)
  const listed=p?.dealModes.some(m=>m.startsWith('buy_'))?
    matchingInventory(p.unitSummaries||[],'buy_resale').map(u=>u.salePrice):[]
  const resales=thbPerUsd>0?managedSalesFor(id,p,withdrawn).map(s=>s.salePriceTHB/thbPerUsd):[]
  const prices=[...listed,...resales].filter(n=>Number.isFinite(n)&&n>0)
  return {count:sale,fromUsd:prices.length?Math.min(...prices):null}
}
