import {createHash} from 'node:crypto'
import {destinationZone,destinationDay} from '../src/domain/destinationClock'

export const validCutoff=(value:unknown)=>typeof value==='string'&&(value===''||/^([01]\d|2[0-3]):[0-5]\d$/.test(value))
export function afterFlowerCutoff(destination:string,date:string,cutoff:unknown,now=new Date()){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||new Date(date+'T00:00:00Z').toJSON()?.slice(0,10)!==date)return true
 const today=destinationDay(destination,now)
 if(date<today)return true
 if(cutoff===undefined||cutoff==='')return false
 const zone=destinationZone(destination)
 if(zone==='UTC'||!validCutoff(cutoff))return true
 if(date!==today)return false
 const time=new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(now)
 return time>=String(cutoff)
}
export function flowerStockKey(owner:string,destination:string,source:string,id:string){
 const hash=(...items:string[])=>createHash('sha256').update(JSON.stringify(items)).digest('hex')
 return hash(hash(owner,destination,'flowers'),source+'_'+id)
}

// Non-slot orders must recheck both finished bouquets and the supplier's
// ingredient limits. A missing stock record means unmanaged inventory.
export function enoughFlowerStock(stock: FirebaseFirestore.DocumentData | undefined, quantity:number){
 if(!Number.isSafeInteger(quantity)||quantity<1)return false
 if(stock===undefined)return true
 const {available,parts=[]}=stock
 return Number.isSafeInteger(available)&&available>=quantity&&Array.isArray(parts)&&
  parts.every(part=>Number.isSafeInteger(part?.free)&&Number.isSafeInteger(part?.per)&&
    part.per>0&&Math.floor(part.free/part.per)>=quantity)
}
