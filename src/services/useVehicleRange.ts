import {useEffect,useState} from 'react'
import {and,collection,documentId,getDocsFromServer,onSnapshot,or,query,where} from 'firebase/firestore'
import {db} from '../firebase'
import {inventoryResourceId} from './inventory'
import {busyVehicles,vehicleWindows,type VehicleWindow} from '../domain/vehicleRental'

function vehicleQuery(windows:VehicleWindow[]){
 // Query only these vehicles, never an entire destination's bookings. Each batch is below
 // Firestore's 30-disjunction limit and uses only the automatic document ID index.
 return query(collection(db,'inventoryLocks'),or(...windows.map(({from,until})=>and(
  where(documentId(),'>=',from),where(documentId(),'<',until)
 ))))
}
export async function vehiclePeriodOpen(id:string,period:{start:string;end:string}){
 const windows=vehicleWindows([{resource:inventoryResourceId(id),period}])
 const snapshot=await getDocsFromServer(vehicleQuery(windows))
 return busyVehicles(windows,snapshot.docs.map(row=>row.id)).size===0
}

type Result={key:string;busy?:Set<string>;failed?:boolean}
export function useVehicleRange(rows:{id:string;period:{start:string;end:string}}[]){
 const key=JSON.stringify(vehicleWindows(rows.map(row=>({...row,resource:inventoryResourceId(row.id)}))))
 const [result,set]=useState<Result>({key:''})
 const [attempt,retry]=useState(0)
 useEffect(()=>{
  const windows:VehicleWindow[]=JSON.parse(key)
  if(!windows.length)return
  let active=true
  const groups:VehicleWindow[][]=[]
  for(let i=0;i<windows.length;i+=20)groups.push(windows.slice(i,i+20))
  const verified=new Map<number,Set<string>>()
  const unsubscribe=groups.map((group,i)=>onSnapshot(vehicleQuery(group),{includeMetadataChanges:true},snapshot=>{
   if(!active)return
   if(snapshot.metadata.fromCache||snapshot.metadata.hasPendingWrites)verified.delete(i)
   else verified.set(i,busyVehicles(group,snapshot.docs.map(row=>row.id)))
   if(verified.size===groups.length)set({key,busy:new Set(Array.from(verified.values()).flatMap(ids=>Array.from(ids)))})
   else set({key})
  },()=>{if(active){active=false;set({key,failed:true})}}))
  return ()=>{active=false;unsubscribe.forEach(stop=>stop())}
 },[key,attempt])
 const busy=key===result.key?result.busy:undefined
 return {
  pending:rows.length>0&&!busy,
  failed:key===result.key&&result.failed,
  retry:()=>{set({key:''});retry(n=>n+1)},
  allows:(id:string)=>!!busy&&!busy.has(inventoryResourceId(id))
 }
}
