import {useEffect,useState} from 'react'
import {auth} from '../firebase'

export function useTourPool(id:string|undefined,date:string){
 const [state,set]=useState({key:'',remaining:-1})
 const key=id&&date?id+'/'+date:''
 useEffect(()=>{
   if(!key)return
   const controller=new AbortController()
   let timer:number
   async function refresh(){
     try{
       const token=await auth.currentUser?.getIdToken()
       if(!token)throw Error()
       const response=await fetch('/api/ledger/tour-seats/'+key,{signal:controller.signal,headers:{Authorization:'Bearer '+token},cache:'no-store'})
       const data=response.ok?await response.json():null
       if(!Number.isSafeInteger(data?.remaining))throw Error()
       if(!controller.signal.aborted)set({key,remaining:data.remaining})
     }catch{
       if(!controller.signal.aborted)set({key,remaining:-2})
     }
     if(!controller.signal.aborted)timer=window.setTimeout(refresh,30000)
   }
   void refresh()
   return ()=>{controller.abort();window.clearTimeout(timer)}
 },[key])
 return !key?null:state.key===key?state.remaining:-1
}
