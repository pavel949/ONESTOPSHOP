import {FieldValue,type Firestore,type Transaction} from 'firebase-admin/firestore'
import {onDay,changeStock,villaIds,type Stock,type Change} from '../src/domain/managedStock'
import {serial,today,type Inventory,type Rate} from './layantaraModel'

export function localRules(source:Inventory,rates:Rate[],stock:Stock={}){
 const blocked=new Map(source.blocked)
 const overrides:Rate[]=[]
 for(const id of villaIds){
   const unit=stock[id]
   if(!unit)continue
   const nights=new Set(blocked.get(id))
   for(const r of unit.blocks||[])for(let i=serial(r.from);i<serial(r.until);i++)nights.add(i)
   blocked.set(id,nights)
   for(const r of unit.longRates||[])overrides.push({target:id,from:r.from,until:r.until,min:30,max:365,net:r.value})
   for(const r of unit.rates||[])overrides.push({target:id,from:r.from,until:r.until,min:1,max:29,net:r.value})
 }
 return {inventory:{...source,blocked,arrivalMinimum:(id:string,date:string)=>onDay(stock[id]?.minimums,date)??1},rates:[...overrides,...rates]}
}
export function projectStock(stock:Stock={}){
 return Object.fromEntries(Object.entries(stock).filter(([id])=>!villaIds.has(id)))
}
export async function saveStock(db:Firestore,uid:string,authorized:(tx:Transaction)=>Promise<boolean>,revision:number,change:Change){
 const ref=db.doc('layantaraConfig/rates')
 return db.runTransaction(async tx=>{
   if(!await authorized(tx))return 403
   const snap=await tx.get(ref)
   if((snap.get('revision')??0)!==revision)return 409
   const before:Stock=snap.get('managed')??{}
   let managed:Stock
   try{managed=changeStock(before,change,today())}catch{return 400}
   const stamp={actor:uid,updated:FieldValue.serverTimestamp(),revision:revision+1}
   tx.set(ref,{managed,...stamp},{mergeFields:['managed','actor','updated','revision']})
   tx.create(ref.collection('inventoryHistory').doc(String(revision+1)),{...stamp,from:typeof change.from==='string'?change.from.slice(0,10):'',until:typeof change.until==='string'?change.until.slice(0,10):'',ids:change.ids,action:change.longStay?change.action+' 30–365':change.action,before:change.ids.map(id=>before[id]??{}),after:change.ids.map(id=>managed[id])})
   return 200
 })
}
