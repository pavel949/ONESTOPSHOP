import { unitOfferCurrency,offerAmountUsd } from './inventoryContract';
import type {PhysicalUnit,ProjectBuilding,PropertyComplex} from '../types'
import type {UnitListing} from '../services/unitListings'
import {canonicalUnitCode,sameUnit} from './unitRegistry'
import {saleSlice,unitSaleMode,type Placement} from './projectShowcase'
import {THB_PER_USD} from './seasonRules'

export type DevelopmentStock={units:PhysicalUnit[];buildings:ProjectBuilding[];listings:UnitListing[]}
export type DevelopmentUnit={
 id:string;kind:'new'|'assignment';unit:string;priceUsd:number;priceTHB?:number;count:number
}

// Owner listings override a mirrored registry row. The stored channel on a
// generated registry unit can be the project default, so use the explicit
// per-unit placement for mixed projects. No price is inferred from another lot.
export function developmentUnits(project:PropertyComplex,setting:Placement,stock:DevelopmentStock,
 phase='all',building='all'){
 const result:DevelopmentUnit[]=[]
 const byId=new Map(stock.units.map(u=>[u.id,u]))
 const buildingById=new Map(stock.buildings.map(b=>[b.id,b.name]))
 const seen=new Set<string>()
 const address=(code:string,block='')=>'code:'+canonicalUnitCode(block)+'/'+canonicalUnitCode(code)
 const summaries=project.unitSummaries||[]
 const mixed=project.dealModes.filter(m=>m.startsWith('buy_')).length>1
 const summaryIds=new Set(summaries.map(u=>u.unitId))
 const physicalTypeIds=new Set(stock.units.filter(u=>u.propertyId===project.id&&u.typeId).map(u=>u.typeId))
 for(const u of stock.units){
   if(u.propertyId!==project.id||u.status==='available')continue
   seen.add(u.id)
   if(u.unitCode)seen.add(address(u.unitCode,buildingById.get(u.buildingId||'')))
 }
 function append(u:PhysicalUnit,listing?:UnitListing){
   if(u.propertyId!==project.id||u.status!=='available'||phase!=='all'&&u.phaseId!==phase||building!=='all'&&u.buildingId!==building)return
   const id=listing?.physicalUnitId||u.id
   const block=buildingById.get(u.buildingId||'')||u.buildingId||''
   const key=u.unitCode?address(u.unitCode,block):''
   if(seen.has(id)||seen.has(key))return
   const sale=u.offers?.find(o=>o.mode==='sale'&&Number.isFinite(o.price)&&o.price>0)
   if(sale?.mode!=='sale')return
   let kind=sale.kind
   if(!listing&&mixed&&summaryIds.has(id)){
     const mode=unitSaleMode(project,id,setting)
     if(!mode)return
     kind=mode==='buy_new'?'new':mode==='buy_assignment'?'assignment':'resale'
   }
   seen.add(id)
   if(key)seen.add(key)
   if(kind!=='new'&&kind!=='assignment')return
   result.push({id:u.id,kind,unit:[block,u.unitCode||u.name].filter(Boolean).join(' · '),count:1,
     priceUsd:offerAmountUsd(sale.price,sale,listing?'sellerListing':'physicalUnit',THB_PER_USD),...(unitOfferCurrency(sale,listing?'sellerListing':'physicalUnit')==='THB'?{priceTHB:sale.price}:{})})
 }
 for(const ad of stock.listings){
   if(ad.approvalStatus!=='approved')continue
   const record=ad.physicalUnitId?byId.get(ad.physicalUnitId):undefined
   if(ad.physicalUnitId&&(!record||record.status!=='available'||!sameUnit(record,ad)))continue
   append(ad,ad)
 }
 for(const unit of stock.units)append(unit)
 if(phase==='all'&&building==='all'){
   for(const mode of ['buy_new','buy_assignment'] as const){
     for(const u of saleSlice(project,mode,setting)?.unitSummaries||[]){
       if(!u.unitId||!Number.isSafeInteger(u.availableCount)||seen.has(u.unitId)||physicalTypeIds.has(u.unitId)||u.unitCode&&seen.has(address(u.unitCode,u.building)))continue
       seen.add(u.unitId)
       if(u.unitCode)seen.add(address(u.unitCode,u.building))
       result.push({id:u.unitId,kind:mode==='buy_new'?'new':'assignment',unit:[u.building,u.unitCode||u.name].filter(Boolean).join(' · '),priceUsd:u.salePrice,count:u.availableCount})
     }
   }
 }
 return result
}
