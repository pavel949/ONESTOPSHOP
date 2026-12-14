import type {DevelopmentKit} from '../data/bangTypes'

// Informational only. Integer THB inputs, no ledger postings and no USD round trip.
export function developmentCosts(kit:DevelopmentKit,code:string,furniture:boolean,houseware:boolean){
 const unit=kit.units.find(u=>u.code===code)
 if(!unit||unit.price<=0||unit.sqm<=0) return null
 const extras=(furniture?unit.furniture:0)+(houseware?unit.houseware:0)
 const fund=unit.sqm*kit.sinkingFundTHBPerSqm
 const annual=unit.sqm*kit.maintenanceTHBPerSqmMonth*12
 const payments=kit.paymentSchedule.map(share=>Math.round(unit.price*share))
 if(payments.length<2||kit.paymentSchedule.reduce((sum,n)=>sum+n,0)!==100)return null
 payments[payments.length-1]+=unit.price*100-payments.reduce((sum,n)=>sum+n,0)
 payments[0]-=kit.reservationTHB*100
 return {annual,fund,extras,total:unit.price+extras+fund+annual,afterReservation:payments.map(n=>n/100)}
}
