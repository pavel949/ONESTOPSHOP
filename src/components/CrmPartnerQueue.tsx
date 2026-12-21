import React,{useEffect,useState} from 'react'
import {collection,onSnapshot,query,where} from 'firebase/firestore'
import {db} from '../firebase'
import {candidates,partnerDealId,segment,segments} from '../domain/partnerQueue'
import type {PartnerAccount} from '../types'
import type {Opportunity} from '../domain/crm'
export function CrmPartnerQueue({region,deals,team,today,start}:{region:string;deals:Record<string,Opportunity>;team:Record<string,string>;today:string;start:(id:string,a:PartnerAccount)=>Promise<void>}){
 const [kind,pick]=useState<keyof typeof segments>('owner')
 const [rows,set]=useState<(ReturnType<typeof candidates>[number]&{id:string})[]>()
 const [failed,fail]=useState(false),[busy,wait]=useState(false),[problem,error]=useState(false)
 useEffect(()=>{
   let seq=0
   const stop=onSnapshot(query(collection(db,'partnerAccounts'),where('destinationId','==',region)),snapshot=>{
     const now=++seq
     const list=candidates(snapshot.docs.map(d=>({...d.data(),id:d.id} as PartnerAccount)))
     Promise.all(list.map(async r=>({...r,id:await partnerDealId(r.key)}))).then(data=>{
       if(now===seq)set(data)
     }).catch(()=>{if(now===seq)fail(true)})
   },()=>fail(true))
   return ()=>{seq++;stop()}
 },[region])
 if(failed)return <p role="alert">Не удалось загрузить заявки партнёров.</p>
 if(!rows)return <p role="status">Загружаем заявки…</p>
 const list=rows.filter(r=>segment(r.row)===kind)
 return <section className="space-y-3">
   <h3 className="font-semibold">Подключение партнёров · заявки на рассмотрении</h3>
   <div className="flex flex-wrap gap-2">{(Object.keys(segments) as (keyof typeof segments)[]).map(k=><button key={k} type="button" aria-pressed={kind===k} onClick={()=>pick(k)} className="min-h-11 rounded-xl px-3 border aria-pressed:bg-teal-900 aria-pressed:text-white">{segments[k]} · {rows.filter(r=>segment(r.row)===k).length}</button>)}</div>
   {problem&&<p role="alert">Проверьте соединение и обновите список перед повтором.</p>}
   {!list.length&&<p>Новых кандидатов нет.</p>}
   {list.map(({row:a,id,count,areas})=>{
     const d=deals['enq_'+a.id]??deals[id]
     return <article key={id} className="rounded-xl border p-3 space-y-2">
       <strong>{a.companyName} · {a.contactName}</strong>
       <p>{a.track==='experience_operator'?'Досуг и экскурсии':a.track==='service_provider'?'Услуги':segments[segment(a)]} · {areas.join(', ')||'Район не указан'} · {a.unitOrServiceCount} ед. · Заявки с сайта: {count}</p>
       <p>Для ответа по заявке: {a.email} · {a.phone} {a.whatsapp&&'· WhatsApp '+a.whatsapp}</p>
       <p>{a.portfolioSummary.replace(/^\[management_company\]/,'')}</p>
       <p>{d?.assigned?team[d.assigned]||d.assigned:'Без менеджера'} · {d?.action||'Нет следующего шага'} · {d?.due||'Нет срока'} {d?.due&&d.due<today&&!['won','lost'].includes(d.stage)&&'· Просрочено'}</p>
       <button type="button" disabled={busy} className="min-h-11 rounded-xl px-3 bg-teal-900 text-white" onClick={async()=>{wait(true);error(false);try{await start(id,a)}catch{error(true)}finally{wait(false)}}}>{d?'Открыть сделку':'Назначить мне и создать сделку'}</button>
     </article>
   })}
 </section>
}
