import {CART_RETENTION_MS} from './domain/cartRetention';
import type {Firestore} from 'firebase/firestore';
import {firestore} from './firebaseLazy';

function fingerprint(lines:unknown) {
  return JSON.stringify(lines,(_,v)=>v && typeof v==='object' && !Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])) : v);
}

export class CartConflict extends Error {
  constructor(){super('Cart changed on another device')}
}

export async function restoreCart(db:Firestore,uid:string){
  const {doc,runTransaction}=await firestore();
  const ref=doc(db,'users',uid,'cart','current');
  return runTransaction(db,async tx=>{
    const snap=await tx.get(ref);
    if(!snap.exists())return [];
    const updated=snap.get('updatedAt')?.toMillis();
    if(!Number.isFinite(updated))throw Error('Invalid draft timestamp');
    if(Date.now()-updated>=CART_RETENTION_MS){
      tx.delete(ref);
      return [];
    }
    return snap.get('lines');
  });
}

export async function syncCart(db:Firestore, uid:string, expected:unknown[], next?:unknown[]) {
  const {doc,runTransaction,serverTimestamp}=await firestore();
  const ref=doc(db,'users',uid,'cart','current');
  await runTransaction(db,async tx=>{
    const snap=await tx.get(ref);
    if(snap.exists() && Date.now()-snap.get('updatedAt').toMillis()>=CART_RETENTION_MS)throw new CartConflict();
    if(fingerprint(snap.data()?.lines??[])!==fingerprint(expected))throw new CartConflict();
    if(next===undefined)return;
    if(next.length)tx.set(ref,{lines:JSON.parse(JSON.stringify(next)),updatedAt:serverTimestamp()});
    else tx.delete(ref);
  });
}
