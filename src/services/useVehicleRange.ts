import {useEffect,useState} from 'react'
import {watchInventory,windowAvailability} from './inventoryAvailability'
import {inventoryResourceId} from './inventory'
import {busyVehicles,vehicleWindows,type VehicleWindow} from '../domain/vehicleRental'

async function lockedVehicles(windows:VehicleWindow[],signal?:AbortSignal){
 const rows=await windowAvailability(windows.map(({resource,from,until})=>({
  resource,from:from.slice(-10),until:until.slice(-10)
 })),signal)
 return busyVehicles(windows,rows.map(row=>row.resourceId+'__'+row.slot))
}
export async function vehiclePeriodOpen(id:string,period:{start:string;end:string}){
 const windows=vehicleWindows([{resource:inventoryResourceId(id),period}])
 return (await lockedVehicles(windows)).size===0
}

type Result={key:string;busy?:Set<string>;failed?:boolean}
export function useVehicleRange(rows:{id:string;period:{start:string;end:string}}[]){
 const key=JSON.stringify(vehicleWindows(rows.map(row=>({...row,resource:inventoryResourceId(row.id)}))))
 const [result,set]=useState<Result>({key:''})
 const [attempt,retry]=useState(0)
 useEffect(()=>{
  const windows:VehicleWindow[]=JSON.parse(key)
  if(!windows.length)return
  const groups:VehicleWindow[][]=[]
  for(let i=0;i<windows.length;i+=20)groups.push(windows.slice(i,i+20))
  return watchInventory(
   async signal=>new Set((await Promise.all(groups.map(group=>lockedVehicles(group,signal))))
    .flatMap(ids=>Array.from(ids))),
   busy=>set(busy===null?{key,failed:true}:{key,busy}),
  )

 },[key,attempt])
 const busy=key===result.key?result.busy:undefined
 return {
  pending:rows.length>0&&!busy,
  failed:key===result.key&&result.failed,
  retry:()=>{set({key:''});retry(n=>n+1)},
  allows:(id:string)=>!!busy&&!busy.has(inventoryResourceId(id))
 }
}
