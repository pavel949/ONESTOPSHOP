import type {PropertyComplex} from '../types'
import {commonAreas} from '../data/commonAreas'
import {homes} from '../data/bangGuide'

export type Placement={withdrawnResales?:string[];beach?:string;operating?:boolean;offPlan?:boolean;rent?:boolean;directory?:boolean;featuredSale?:boolean;role?:'developer'|'operator'|'brand'|'manager';saleKinds?:Record<string,string>}
export type Placements=Record<string,Placement>
// The villa and its pool, the same picture the home page and the rental list show.
export const covers:Record<string,string>={'layantara-villa-resort':'/bang/layantara/2gd-1.jpg'}
export const partners=['the-title-heritage-bang-tao','the-title-legendary-bang-tao','oceanstone-laguna','layantara-villa-resort']
type Link={propertyId:string;completed:boolean}
// A channel flag alone is not proof that a project is still being built.
export function projectUnderConstruction(p?:PropertyComplex){
 const stage=p?.newDevelopmentSpecs?.constructionStage
 return !!p&&!p.handoverConfirmed&&!!stage&&['presale','foundation','structure','finishing'].includes(stage)
}
export function showcase(region:string,projects:PropertyComplex[],link:(id:string)=>Link|undefined,config:Placements){
 const records=region==='phuket'?homes:[]
 const byId=new Map(projects.filter(p=>p.destinationId===region&&p.approvalStatus==='approved'&&p.listingScope!=='standalone').map(p=>[p.id,p]))
 const seen=new Set<string>()
 function row(id:string,h?:typeof homes[number],l?:Link){
   const p=byId.get(l?.propertyId||id)
   const key=p?.id||id
   if(seen.has(key))return
   seen.add(key)
   const setting:Placement=config[id]??config[key]??{}
   const stage=p?.newDevelopmentSpecs?.constructionStage
   const operating=setting.operating??(id==='layantara-villa-resort'||commonAreas(id).length>0)
   const beach=setting.beach?.trim()||h?.project?.nearbyEn?.find(v=>/ Beach( —|$)/i.test(v))?.split(' —')[0]||''
   const available=(p?.unitSummaries||[]).filter(u=>u.availableCount>0)
   const rental=available.some(u=>(u.pricePerNight>0||u.pricePerMonth>0)&&p?.dealModes.some(m=>m.startsWith('rent_')))
   const sale=available.some(u=>u.salePrice>0)&&!!p?.dealModes.some(m=>m.startsWith('buy_'))
   const completed=!!(l?.completed||p?.handoverConfirmed||stage==='handover_ready')
   const eligible=!operating&&!completed && !!(h?.development || (projectUnderConstruction(p)&&p?.dealModes.some(m=>m==='buy_new'||m==='buy_assignment')))
   const offPlan=eligible&&setting.offPlan!==false
   const assignment=offPlan&&!!p&&!!saleSlice(p,'buy_assignment',setting)?.unitSummaries?.length
   const rentEligible=partners.includes(id)||!!p?.dealModes.some(m=>m.startsWith('rent_'))
   const role=setting.role??h?.project?.developerRole??(h?.project?.developerId||p?.developerId||p?.newDevelopmentSpecs?.developerId?'developer':'brand')
   const developerId=role==='developer'?(h?.project?.developerId||p?.developerId||p?.newDevelopmentSpecs?.developerId):undefined
   return {operating,beach,rental,sale,assignment,id,p,h,key,setting,eligible,completed,rentEligible,role,developerId,
    visible:setting.directory!==false,offPlan,
    rent:rentEligible&&(setting.rent??partners.includes(id)),
    // A published record wins over the card that ships with the site, as it does for resale homes.
    title:p?.title||h?.name||id,area:p?.area||h?.area||'',image:p?.galleryImages?.[0]||p?.image||covers[id]||h?.images[0],
    villas:(p?.propertyClass||h?.project?.propertyClass||'condo')==='villa',
    developer:p?.developerOrBrand||h?.project?.developerOrBrand||''}
 }
 return [...records.map(h=>row(h.id,h,link(h.id))),...Array.from(byId.keys(),id=>row(id))].filter((r):r is NonNullable<typeof r>=>!!r)
}
export type ProjectRow=ReturnType<typeof showcase>[number]
export function saleSlice(p:PropertyComplex,mode:'buy_new'|'buy_resale'|'buy_assignment',setting?:Placement){
 if(!p.dealModes.includes(mode))return
 if(mode==='buy_assignment'&&(!p.unitSummaries?.length||p.handoverConfirmed||p.newDevelopmentSpecs?.constructionStage==='handover_ready'||setting?.operating||setting?.offPlan===false))return
 const mixed=p.dealModes.filter(m=>m.startsWith('buy_')).length>1
 const units=(p.unitSummaries||[]).filter(u=>Number.isFinite(u.salePrice)&&u.salePrice>0&&Number.isSafeInteger(u.availableCount)&&u.availableCount>0&&(!mixed||setting?.saleKinds?.[u.unitId]===mode))
 if(!units.length && (mixed||p.unitSummaries?.length||!p.minSalePrice))return
 return {...p,dealModes:[mode],unitSummaries:units,minSalePrice:units.length?Math.min(...units.map(u=>u.salePrice)):p.minSalePrice}
}


// Never infer a specific commercial channel from the order of a mixed project's modes.
export function unitSaleMode(p:PropertyComplex,unitId?:string,setting?:Placement){
 const modes=p.dealModes.filter((m):m is 'buy_new'|'buy_assignment'|'buy_resale'=>m==='buy_new'||m==='buy_assignment'||m==='buy_resale')
 return modes.length===1?modes[0]:modes.find(m=>!!unitId&&setting?.saleKinds?.[unitId]===m)
}
export function eligibleSales(p:PropertyComplex,setting?:Placement){
 if(!p.unitSummaries?.length)return p.dealModes.includes('buy_assignment')?{...p,minSalePrice:0}:p
 const units=p.unitSummaries.filter(u=>Number.isFinite(u.salePrice)&&u.salePrice>0&&u.availableCount>0&&unitSaleMode(p,u.unitId,setting))
 return {...p,unitSummaries:units,minSalePrice:units.length?Math.min(...units.map(u=>u.salePrice)):0}
}

// Rental availability is a separate enquiry. Never infer it from another unit in this project.
export function alsoOfferedForRent(project:PropertyComplex,unit:PropertyComplex['unitSummaries'][number]){
 return unit.availableCount>0 && unit.salePrice>0 && (
  (project.dealModes.includes('rent_short')&&unit.pricePerNight>0)||
  (project.dealModes.includes('rent_long')&&unit.pricePerMonth>0)
 )
}
