import {homes} from '../data/bangGuide'
import type {BangCard} from '../data/bangTypes'
import {portfolioSales} from '../data/managedPortfolio'
import apartments from '../data/managedHomes.json'
import type {ProjectRow} from './projectShowcase'
import {areaKey} from './areaNames'
import {getThbPerUsd} from './seasonRules'
import {PRICE_BANDS,type BuyCriteria} from './buySearch'
import {unitMatches} from './residenceOffers'

export type ManagedResale = typeof portfolioSales[number] & {
  home:BangCard; images:string[]; sqm?:number; bedrooms?:number; floor?:number
}

// Prices are asking prices in baht, never rental tariffs or a USD quote.
export const managedResales:ManagedResale[]=portfolioSales.flatMap(sale=>{
  const home=homes.find(h=>h.id===sale.project)
  if(!home)return []
  const apartment=apartments.find(a=>a.project===sale.project&&a.id===sale.id)
  return [{...sale,home,images:apartment?.images.map(n=>'/bang/apartments/'+n+'.webp')??home.images,
    sqm:apartment?.sqm??undefined,bedrooms:apartment?.bedrooms??undefined,floor:apartment?.floor??undefined}]
})

// A matching published online unit wins over its built-in version, including when sold.
export function availableResales(rows:ProjectRow[]){
  return managedResales.filter(sale=>!rows.some(r=>(r.id===sale.project||r.key===sale.project)&&
    (!r.visible||r.setting?.withdrawnResales?.includes(sale.id)||r.p?.unitSummaries?.some(u=>unitMatches(u,sale.id)&&u.salePrice>0))))
}

export function matchesManagedResale(s:ManagedResale,query:string,criteria?:BuyCriteria,thbPerUsd:number=getThbPerUsd()){
  const text=areaKey([s.home.name,s.label,s.home.area,s.project,s.home.project?.developerOrBrand,
    'Phuket Пхукет resale вторичка leasehold condo condominium квартира кондоминиум'].filter(Boolean).join(' '))
  const normalized=query.trim().toLowerCase().replace(/х[еэ]рит[еэ]й?дж/g,'heritage').replace(/капри/g,'capri')
  if(normalized&&!normalized.split(/\s+/).every(w=>text.includes(areaKey(w))))return false
  if(!criteria||criteria.advise)return true
  if(criteria.installment||criteria.kinds.length&&!criteria.kinds.includes('resale')||
    criteria.homeTypes.length&&!criteria.homeTypes.includes('condo'))return false
  if(criteria.areas.length&&!criteria.areas.some(a=>areaKey(a)===areaKey(s.home.area||'')))return false
  if(criteria.developers?.length&&!criteria.developers.includes(s.home.project?.developerOrBrand||''))return false
  const usd=s.salePriceTHB/thbPerUsd
  return !criteria.priceBands.length||PRICE_BANDS.some(b=>criteria.priceBands.includes(b.id)&&usd>=b.minUsd&&usd<b.maxUsd)
}
