import {useState,useEffect} from 'react';
import {inventoryResourceId,fetchFullyBookedNights} from '../services/inventory';

export function useRentalInventory(property?:string,unit?:string,capacity=1){
  const base=property?inventoryResourceId(property,unit):'';
  const key=JSON.stringify([base,capacity]);
  const [state,set]=useState<{key:string;locked?:Set<string>;error?:boolean}>();
  useEffect(()=>{
    if(!base)return;
    let active=true;
    set(undefined);
    fetchFullyBookedNights(base,Math.max(1,capacity))
      .then(locked=>{if(active)set({key,locked})})
      .catch(()=>{if(active)set({key,error:true})});
    return ()=>{active=false};
  },[base,key,capacity]);
  return state?.key===key?state:undefined;
}
