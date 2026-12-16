import type {PropertyComplex,PropertyUnit} from '../types'
import {unitSaleMode,type Placement} from './projectShowcase'

type Mode='buy'|'rent_short'|'rent_long'
export function supportsProjectIntent(project:PropertyComplex,unit:PropertyUnit,mode:Mode,placement?:Placement){
 if(unit.propertyId!==project.id)return false
 if(mode==='buy')return Number.isFinite(unit.salePrice)&&unit.salePrice>0&&!!unitSaleMode(project,unit.id,placement)
 const price=mode==='rent_short'?unit.pricePerNight:unit.pricePerMonth
 return project.dealModes.includes(mode)&&Number.isFinite(price)&&price>0
}

export function saleReference(project:PropertyComplex,units:PropertyUnit[],placement?:Placement){
 return units.filter(u=>u.availableCount>0&&u.availabilityStatus==='available'&&supportsProjectIntent(project,u,'buy',placement))
   .sort((a,b)=>a.salePrice-b.salePrice)[0]
}
