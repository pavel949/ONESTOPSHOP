import {matchingInventory} from './projectInventory'
import type {PropertyComplex,PlatformPromotion} from '../types'
import {publishedPrice} from './catalogPresentation'

export type HomeLane='rentals'|'new-developments'|'resale'

// Prices come from the same available inventory projection used by the catalog.
export function homeOffers(projects:PropertyComplex[],region:string){
  const rows=projects.filter(p=>p.destinationId===region&&p.approvalStatus==='approved')
  const lanes:HomeLane[]=['rentals','new-developments','resale']
  const used=new Set<string>()
  return lanes.flatMap(lane=>{
    const candidates=rows.flatMap(p=>{
      const night=p.dealModes.includes('rent_short')&&publishedPrice(p.minPricePerNight)
      const month=p.dealModes.includes('rent_long')&&publishedPrice(p.minPricePerMonth)
      if(lane==='rentals'?!night&&!month:!p.dealModes.includes(lane==='resale'?'buy_resale':'buy_new')||!publishedPrice(p.minSalePrice))return []
      const photo=[...(p.galleryImages||[]),p.image].find(url=>/^(https:\/\/|\/(?!\/))/.test(url||''))
      const price=lane==='rentals'?(night?p.minPricePerNight:p.minPricePerMonth):p.minSalePrice
      return [{p,photo,price,lane,night}]
    }).sort((a,b)=>Number(used.has(a.p.id))-Number(used.has(b.p.id))||
      Number(!!b.photo)-Number(!!a.photo)||(b.p.rating||0)-(a.p.rating||0)||a.price-b.price)
    if(!candidates.length)return []
    used.add(candidates[0].p.id)
    return [candidates[0]]
  })
}

export function linkedPromotion(promo:PlatformPromotion,market:{projects:{id:string}[];services:{id:string}[];tours:{id:string}[]}){
  if(promo.targetType==='destination')return false
  const rows=promo.targetType==='property'?market.projects:promo.targetType==='service'?market.services:market.tours
  return rows.some(row=>row.id===promo.targetId)
}


export function saleCards(projects:PropertyComplex[],region:string){
  const rows=projects.filter(p=>p.destinationId===region&&p.approvalStatus==='approved'&&publishedPrice(p.minSalePrice))
  const fresh=rows.filter(p=>p.dealModes.includes('buy_new'))
  const resale=rows.filter(p=>p.dealModes.includes('buy_resale')).map(p=>{
    const units=matchingInventory(p.unitSummaries||[],'buy_resale')
    return units.length?units.map(unit=>({p,unit})):p.unitSummaries?.length||p.dealModes.includes('buy_new')?[]:[{p,unit:undefined}]
  })
  const cards:{p:PropertyComplex;lane:'new-developments'|'resale';unit?:PropertyComplex['unitSummaries'][number]}[]=[]
  const units=[...resale.map(group=>group[0]).filter(Boolean),...resale.map(group=>group.slice(1)).flat()]
  for(let i=0;i<Math.max(fresh.length,units.length)&&cards.length<12;i++){
    if(fresh[i])cards.push({p:fresh[i],lane:'new-developments'})
    if(units[i])cards.push({...units[i],lane:'resale'})
  }
  const illustrated=cards.filter(({p})=>[...(p.galleryImages||[]),p.image].some(url=>url?.startsWith("https://")||url?.startsWith("/")))
  return [...illustrated,...cards.filter(c=>!illustrated.includes(c))].slice(0,12)
}
