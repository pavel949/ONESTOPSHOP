import React, { createContext, useEffect, useState } from 'react';
import { firebase, live } from '../firebaseLazy';

export type ShelfKind = 'homes'|'services'|'experiences';
type Lists = Record<ShelfKind,string[]>;
const empty:Lists={homes:[],services:[],experiences:[]};
const clean=(value:unknown):string[]=>Array.isArray(value)?value.filter(x=>typeof x==='string' && x.length<=200):[];
export function useAccountShelf(uid:string|null, region:string){
  const scope=JSON.stringify(['saved-v2',region,uid]);
  const [state,set]=useState({scope:'',items:empty,warning:false});
  useEffect(()=>{
    let current=true;
    let items=empty;
    try {
      const local=JSON.parse(localStorage.getItem(scope)||'null');
      const read=(kind:ShelfKind)=>clean(local?.[kind]??(kind==='homes'?[]:
        JSON.parse(localStorage.getItem(JSON.stringify([kind,region,uid]))||'[]')));
      items={homes:read('homes'),services:read('services'),experiences:read('experiences')};
    } catch { /* A damaged cache must not prevent server sync. */ }
    set({scope,items,warning:false});
    if(!uid)return;
    return live(({fs:{doc,onSnapshot,runTransaction},db})=>{
    const ref=doc(db,'users',uid,'favorites',region);
    if(items.services.length || items.experiences.length){
      void runTransaction(db,async tx=>{
        const existing=await tx.get(ref);
        if(current && !existing.exists())tx.set(ref,items);
      }).catch(()=>{if(current)set(s=>s.scope===scope?{...s,warning:true}:s)});
    }
    const stop=onSnapshot(ref,snap=>{
      if(!current || snap.metadata.fromCache && !snap.exists())return;
      const data=snap.data();
      if(!data)return;
      const next={homes:clean(data.homes),services:clean(data.services),experiences:clean(data.experiences)};
      set({scope,items:next,warning:false});
      try{localStorage.setItem(scope,JSON.stringify(next))}catch{}
    },()=>{if(current)set(s=>s.scope===scope?{...s,warning:true}:s)});
    return ()=>{current=false;stop()};
    });
  },[scope,uid,region]);
  const items=state.scope===scope?state.items:empty;
  function toggle(kind:ShelfKind,id:string){
    if(state.scope!==scope)return;
    const removing=items[kind].includes(id);
    const next={...items,[kind]:removing?items[kind].filter(x=>x!==id):[...items[kind],id]};
    const warn=()=>set(s=>s.scope===scope?{...s,warning:true}:s);
    set({...state,items:next});
    try{localStorage.setItem(scope,JSON.stringify(next))}catch{warn()}
    if(uid)void firebase().then(({fs:{setDoc,doc,arrayRemove,arrayUnion},db})=>setDoc(doc(db,'users',uid,'favorites',region),
      {[kind]:removing?arrayRemove(id):arrayUnion(id)}, {merge:true})).catch(warn);
  }
  return {items,toggle,warning:state.scope===scope&&state.warning};
}
export const AccountShelf=createContext<ReturnType<typeof useAccountShelf>>({items:empty,toggle:()=>{},warning:false});
