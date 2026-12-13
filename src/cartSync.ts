import {doc,runTransaction,serverTimestamp,type Firestore} from 'firebase/firestore';

function fingerprint(lines:unknown) {
  return JSON.stringify(lines,(_,v)=>v && typeof v==='object' && !Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])) : v);
}

export async function syncCart(db:Firestore, uid:string, expected:unknown[], next?:unknown[]) {
  const ref=doc(db,'users',uid,'cart','current');
  await runTransaction(db,async tx=>{
    const snap=await tx.get(ref);
    if(fingerprint(snap.data()?.lines??[])!==fingerprint(expected))throw Error('Cart changed on another device');
    if(next===undefined)return;
    if(next.length)tx.set(ref,{lines:JSON.parse(JSON.stringify(next)),updatedAt:serverTimestamp()});
    else tx.delete(ref);
  });
}
