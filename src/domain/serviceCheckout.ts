import {serviceNode} from './marketTree'
import type {CatalogOffering,ServiceProvider} from '../types'

// An unchanged numeric amount can buy a different duration or service.
export function serviceTerms(row:ServiceProvider|CatalogOffering) {
  return JSON.stringify([
    row.destinationId,row.ownerId,row.partnerId,row.priceAmount,row.approvalStatus,row.offerType,
    'verticalId' in row
      ? [row.verticalId,row.subcategory,row.pricingUnit,row.durationLabel,row.capacity,row.managedByInHouseTeam]
      : [row.category,row.priceRate],
  ])
}

export function selectedServiceDate(value:string,today:string) {
  if(!/^\d{4}-\d\d-\d\d$/.test(value)||value<today)return ''
  const stamp=Date.parse(value)
  return Number.isFinite(stamp)&&new Date(stamp).toISOString().startsWith(value)?value:''
}

// Provider intake accepts a billing unit. The number comes only from the price field.
export function providerTariff(amount:string,unit:string){
  const label=unit.trim()
  if(!/^[0-9]+$/.test(amount)||Number(amount)<1||Number(amount)>100000||
    !label||!/[\p{L}]/u.test(label)||/[\p{Sc}/]/u.test(label))return null
  const priceAmount=Number(amount)
  const priceRate='$'+priceAmount+' / '+label
  return priceRate.length<=64?{priceAmount,priceRate}:null
}

// Legacy service providers have no rental-period ledger. Their checkout charges
// a single service date, even when the guest searched for several rental days.
export function needsVehicleQuote(kind:string,hasRentalCheckout:boolean){
  return kind==='vehicle'&&!hasRentalCheckout
}

// Only call on the services rail. Mobility and fleet have dedicated range-aware checkout.
export function quoteOnlyService(row:{category?:unknown;subcategory?:unknown;verticalId?:unknown}) {
  if(row.category==='auto_rental')return true
  return row.verticalId!=='flowers' && typeof row.subcategory==='string' &&
    serviceNode({subcategory:row.subcategory} as CatalogOffering)?.category==='auto_rental'
}
