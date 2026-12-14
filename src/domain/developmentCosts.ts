import type {DevelopmentKit} from '../data/bangTypes'

// Informational only. Integer THB inputs, no ledger postings and no USD round trip.
export function developmentCosts(kit:DevelopmentKit,code:string,furniture:boolean,houseware:boolean){
 const unit=kit.units.find(u=>u.code===code)
 if(!unit||!quotedAreaRate(unit.price,unit.sqm)) return null
 if(![kit.sinkingFundTHBPerSqm,kit.maintenanceTHBPerSqmMonth,kit.reservationTHB,
    ...(furniture?[unit.furniture]:[]),...(houseware?[unit.houseware]:[]),...kit.paymentSchedule].every(v=>Number.isFinite(v)&&v>=0))return null
 const extras=(furniture?unit.furniture:0)+(houseware?unit.houseware:0)
 const fund=unit.sqm*kit.sinkingFundTHBPerSqm
 const annual=unit.sqm*kit.maintenanceTHBPerSqmMonth*12
 const payments=kit.paymentSchedule.map(share=>Math.round(unit.price*share))
 if(payments.length<2||kit.paymentSchedule.reduce((sum,n)=>sum+n,0)!==100)return null
 payments[payments.length-1]+=unit.price*100-payments.reduce((sum,n)=>sum+n,0)
 payments[0]-=kit.reservationTHB*100
 if(payments.some(p=>p<0))return null
 return {annual,fund,extras,total:unit.price+extras+fund+annual,afterReservation:payments.map(n=>n/100)}
}

// A document date is provenance, never live confirmation. Invalid, missing and
// future timestamps cannot be used to imply verified stock.
export function sourceReview(value?:string, now=Date.now()){
 const day=value?.slice(0,10)
 if(!day||!/^\d{4}-\d{2}-\d{2}$/.test(day))return 'unknown'
 const stamp=Date.parse(day+'T00:00:00Z')
 if(!Number.isFinite(stamp)||new Date(stamp).toISOString().slice(0,10)!==day||stamp>now+7*3600000)return 'unknown'
 return Math.floor((now+7*3600000-stamp)/86400000)>14?'stale':'dated'
}
export function quotedAreaRate(price:number,sqm:number){
 return [price,sqm].every(n=>Number.isFinite(n)&&n>0)?Math.round(price/sqm):undefined
}
