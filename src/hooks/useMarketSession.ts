import {useCallback, useEffect, useRef, useState} from 'react'

/**
 * Search and filter state that survives opening an offer and pressing Back.
 * Stored per marketplace in sessionStorage (this tab only, cleared when it closes),
 * so guests keep their place without an account and nothing personal leaves the device.
 */
const prefix='mk:'
function read<T>(key:string, initial:T):T{
  try{
    const raw=sessionStorage.getItem(prefix+key)
    if(raw==null)return initial
    const value=JSON.parse(raw)
    return typeof value===typeof initial||initial==null?value as T:initial
  }catch{return initial}
}

export function useMarketSession<T>(key:string, initial:T):[T,(next:T|((prev:T)=>T))=>void]{
  const [value,setValue]=useState<T>(()=>read(key,initial))
  const first=useRef(true)
  useEffect(()=>{
    if(first.current){first.current=false;return}
    try{sessionStorage.setItem(prefix+key,JSON.stringify(value))}catch{/* private mode */}
  },[key,value])
  const set=useCallback((next:T|((prev:T)=>T))=>setValue(next),[])
  return [value,set]
}

/** Clears every stored value for one marketplace (used by "Clear all"). */
export function clearMarketSession(market:string){
  try{
    for(let i=sessionStorage.length-1;i>=0;i--){
      const k=sessionStorage.key(i)
      if(k?.startsWith(prefix+market+':'))sessionStorage.removeItem(k)
    }
  }catch{/* ignore */}
}
