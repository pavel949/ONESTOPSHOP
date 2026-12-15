import type {DealMode} from '../types'

type Prices={pricePerNight:number;pricePerMonth:number;salePrice:number}
function amount(n:number){
 if(!Number.isFinite(n)||n<0)throw Error('Invalid listing price')
 return n
}
// A project grants access to a channel. A price activates it for one unit.
export function unitPrices(modes:readonly DealMode[],unit:Prices):Prices{
 return {
  pricePerNight:modes.includes('rent_short')?amount(unit.pricePerNight??0):0,
  pricePerMonth:modes.includes('rent_long')?amount(unit.pricePerMonth??0):0,
  salePrice:modes.some(m=>m.startsWith('buy_'))?amount(unit.salePrice??0):0,
 }
}
export function channelMinimums(units:readonly (Prices & {availableCount?:number})[]){
 const active=units.filter(u=>(u.availableCount??1)>0)
 const min=(key:keyof Prices)=>Math.min(...active.map(u=>u[key]).filter(p=>p>0))
 return {minPricePerNight: min('pricePerNight')===Infinity?0:min('pricePerNight'),
  minPricePerMonth:min('pricePerMonth')===Infinity?0:min('pricePerMonth'),
  minSalePrice:min('salePrice')===Infinity?0:min('salePrice')}
}
