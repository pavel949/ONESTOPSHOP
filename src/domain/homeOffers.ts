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
