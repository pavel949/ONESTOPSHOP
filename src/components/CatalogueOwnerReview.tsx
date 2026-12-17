import {useEffect,useRef,useState} from 'react';
import {createOwnerReviewClient} from './catalogueOwnerClient.mjs';
type Ref={supplierId:string;offerId:string;version:number};
type Detail={label:string;value:string};
type Snapshot={code:string;channel:string;version:number;digest:string;publicationAllowed:false;details:Detail[]};
type Props={channel:'oss'|'myuno';reference:Ref;request:(body:Record<string,unknown>)=>Promise<unknown>;isRu?:boolean};
const labels:Record<string,[string,string]>={needs_data:['Недостаточно данных','Needs data'],ready:['Готово к утверждению','Ready for review'],approved:['Утверждено · не опубликовано','Approved · not published'],rejected:['Отклонено','Rejected'],approval_invalidated:['Утверждение утратило силу','Approval invalidated']};
export default function CatalogueOwnerReview({channel,reference,request,isRu=true}:Props){
 const [snapshot,setSnapshot]=useState<Snapshot|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(false);
 const generation=useRef(0),inFlight=useRef(false);
 useEffect(()=>{generation.current++;inFlight.current=false;setSnapshot(null);setError(false);setBusy(false);return()=>{generation.current++;inFlight.current=false}},[channel,reference.supplierId,reference.offerId,reference.version,request]);
 const run=async(decision?:'approve'|'reject')=>{
  if(inFlight.current)return;
  inFlight.current=true;const captured=++generation.current;setBusy(true);setError(false);
  try{
   const client=createOwnerReviewClient({channel,ref:reference,request});
   const next=decision?await client.decide(snapshot,decision):await client.inspect();
   if(captured===generation.current)setSnapshot(next as Snapshot);
  }catch{if(captured===generation.current){setSnapshot(null);setError(true)}}
  finally{if(captured===generation.current){inFlight.current=false;setBusy(false)}}
 };
 return <section aria-label={isRu?'Утверждение нативной версии':'Native revision review'} className="mt-3 space-y-2 border-t pt-3">
  <p className="text-sm">{isRu?'Решение относится только к указанной закрытой версии и платформе. Публикация не выполняется.':'Decision applies only to this private revision and channel. Nothing is published.'}</p>
  <button type="button" disabled={busy} className="rounded border px-3 py-2" onClick={()=>void run()}>{isRu?'Проверить нативную версию':'Inspect native revision'}</button>
  {busy&&<p role="status">{isRu?'Проверка…':'Checking…'}</p>}
  {error&&<p role="alert">{isRu?'Результат не подтверждён. Обновите карточку и проверьте снова.':'Result not confirmed. Reload and inspect again.'}</p>}
  {snapshot&&<div>
   <p role="status">{labels[snapshot.code]?.[isRu?0:1]} · {channel} · v{snapshot.version}</p>
   <dl className="space-y-1 text-sm">{snapshot.details.map((x,i)=><div key={i}><dt className="font-medium">{x.label}</dt><dd className="whitespace-pre-wrap break-words">{x.value}</dd></div>)}</dl>
   {snapshot.code==='ready'&&<div className="flex flex-wrap gap-2 mt-3">
    <button type="button" disabled={busy} className="rounded border px-3 py-2" onClick={()=>void run('approve')}>{isRu?'Утвердить эту версию':'Approve this revision'}</button>
    <button type="button" disabled={busy} className="rounded border px-3 py-2" onClick={()=>void run('reject')}>{isRu?'Отклонить эту версию':'Reject this revision'}</button>
   </div>}
  </div>}
 </section>;
}
