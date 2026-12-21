import React,{useEffect,useState} from 'react'
import {live} from '../firebaseLazy'
import type {Placements} from '../domain/projectShowcase'

export const Publications=React.createContext<{items:Placements;loaded:boolean;region:string}>({items:{},loaded:false,region:''})
export function usePublications(region:string){
 const [state,set]=useState({region:'',items:{} as Placements,loaded:false})
 useEffect(()=>live(({fs:{doc,onSnapshot},db})=>onSnapshot(doc(db,'platformRegistries','projects_'+region),{includeMetadataChanges:true},snap=>{
   set({region,items:snap.data()?.payload?.projects||{},loaded:!snap.metadata.fromCache})
 },()=>set({region,items:{},loaded:false}))),[region])
 return state.region===region?state:{region,items:{},loaded:false}
}
