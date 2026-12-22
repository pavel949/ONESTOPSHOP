import React,{useEffect,useState} from 'react'
import {live} from '../firebaseLazy'
import type {Placements} from '../domain/projectShowcase'

export const Publications=React.createContext<{items:Placements;loaded:boolean;region:string}>({items:{},loaded:false,region:''})
export function usePublications(region:string){
 const [state,set]=useState({region:'',items:{} as Placements,loaded:false})
 useEffect(()=>{
   let stop=()=>{},timer:ReturnType<typeof setTimeout>|undefined,wait=2000
   const open=()=>{stop=live(({fs:{doc,onSnapshot},db})=>onSnapshot(doc(db,'platformRegistries','projects_'+region),{includeMetadataChanges:true},snap=>{
     wait=2000
     set({region,items:snap.data()?.payload?.projects||{},loaded:!snap.metadata.fromCache})
   },()=>{
     // A failed listener never recovers by itself. Keep the last known settings, or a withdrawn
     // home would be on sale again, and subscribe anew.
     set(last=>last.region===region?{...last,loaded:false}:{region,items:{},loaded:false})
     timer=setTimeout(open,wait)
     wait=Math.min(wait*2,60000)
   }))}
   open()
   return()=>{clearTimeout(timer);stop()}
 },[region])
 return state.region===region?state:{region,items:{},loaded:false}
}
