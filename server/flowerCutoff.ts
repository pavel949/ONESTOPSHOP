import {createHash} from 'node:crypto'
import {destinationZone,destinationDay} from '../src/domain/destinationClock'

export const validCutoff=(value:unknown)=>typeof value==='string'&&(value===''||/^([01]\d|2[0-3]):[0-5]\d$/.test(value))
export function afterFlowerCutoff(destination:string,date:string,cutoff:unknown,now=new Date()){
 if(cutoff===undefined||cutoff==='')return false
 const zone=destinationZone(destination)
 if(zone==='UTC'||!validCutoff(cutoff))return true
 const today=destinationDay(destination,now)
 if(date!==today)return date<today
 const time=new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(now)
 return time>=String(cutoff)
}
export function flowerStockKey(owner:string,destination:string,source:string,id:string){
 const hash=(...items:string[])=>createHash('sha256').update(JSON.stringify(items)).digest('hex')
 return hash(hash(owner,destination,'flowers'),source+'_'+id)
}
