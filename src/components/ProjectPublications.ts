import React,{useEffect,useState} from 'react'
import {doc,onSnapshot} from 'firebase/firestore'
import {db} from '../firebase'
import type {Placements} from '../domain/projectShowcase'

export const Publications=React.createContext<{items:Placements;loaded:boolean;region:string}>({items:{},loaded:false,region:''})
export function usePublications(region:string){
 const [state,set]=useState({region:'',items:{} as Placements,loaded:false})
 useEffect(()=>onSnapshot(doc(db,'platformRegistries','projects_'+region),{includeMetadataChanges:true},snap=>{
   set({region,items:snap.data()?.payload?.projects||{},loaded:!snap.metadata.fromCache})
 },()=>set({region,items:{},loaded:false})),[region])
 return state.region===region?state:{region,items:{},loaded:false}
}
