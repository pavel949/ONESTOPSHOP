import React,{useState,useEffect} from 'react'
import {useLanguage} from '../i18n'
import {authHeaders} from '../services/ledgerClient'
import {type Scope,projects,rights} from '../domain/stockAccess'
import {homes} from '../data/bangGuide'
export async function send(body:object){
 const res=await fetch('/api/layantara/operations',{method:'POST',headers:{'Content-Type':'application/json',...await authHeaders()},body:JSON.stringify(body)})
 if(!res.ok)throw Error()
 return res.json()
}
export function StockTools({scope,days,units,revision,reload}:{scope:Scope;days:string[];units:string[];revision:number;reload:()=>Promise<void>}){
 const {t}=useLanguage()
 const [uid,user]=useState('')
 const [target,load]=useState('')
 const [grant,edit]=useState<Scope>({rights:[],projects:[]})
 const [history,log]=useState<any[]>([])
 const [tasks,list]=useState<any[]>([])
 const [msg,say]=useState('')
 const [busy,lock]=useState(false)
 const [forecast,weather]=useState<any>()
 const field='border rounded-ctl p-2 min-h-11 max-w-full'
 const btn='min-h-11 px-3 bg-brand text-white rounded-ctl'
 const kinds={arrival:t('Заезд','Arrival'),departure:t('Выезд','Departure'),clean:t('Уборка','Cleaning'),repair:t('Ремонт','Repair'),event:t('Событие','Event')}
 const labels=[t('Тарифы','Rates'),t('Блокировки и импорт','Blocks and import'),t('Карточки','Listings'),t('Гости','Guests'),t('Финансы','Finance'),t('Задачи','Tasks')]
 async function run(fn:()=>Promise<void>){
   if(busy)return
   lock(true);say('')
   try{await fn()}catch{say(t('Проверьте доступ и обновите данные.','Check permissions and refresh.'))}finally{lock(false)}
 }
 const getTasks=async()=>list((await send({op:'list',start:days[0],end:days[6]})).rows)
 const getHistory=async()=>log((await send({op:'history'})).rows)
 useEffect(()=>{list([])},[days[0]])
 return <fieldset disabled={busy} className="min-w-0 space-y-2 text-sm">
 {scope.admin&&<details className="border rounded-card p-3"><summary className="cursor-pointer font-semibold">{t('Доступ сотрудников','Staff access')}</summary>
 <p>{t('Ссылка после входа','Link after sign-in')} <a href="/?inventory=1" className="underline">{location.origin}/?inventory=1</a></p>
 <input className={field} placeholder="Firebase UID" value={uid} onChange={e=>{user(e.target.value.trim());load('')}}/>
 <button className={btn} onClick={()=>run(async()=>{edit(await send({op:'staff',uid}));load(uid)})}>{t('Открыть права','Load permissions')}</button>
 {target&&target===uid&&<>
 {(['projects','rights'] as const).map(key=><div key={key} className="grid sm:grid-cols-3 border-t my-2">{(key==='projects'?projects:rights).map((v,i)=><label key={v} className="flex items-center gap-2 min-h-11"><input type="checkbox" checked={grant[key].includes(v)} onChange={e=>edit({...grant,[key]:e.target.checked?[...grant[key],v]:grant[key].filter(x=>x!==v)})}/>{key==='projects'?homes.find(h=>h.id===v)?.name||v:labels[i]}</label>)}</div>)}
 <button className={btn} onClick={()=>run(async()=>{if(confirm(uid+' · '+grant.projects.join(', ')+' · '+grant.rights.join(', '))){await send({...grant,op:'grant',uid});say(t('Права сохранены','Permissions saved'))}})}>{grant.projects.length?t('Сохранить','Save'):t('Отозвать доступ','Revoke access')}</button></>}
 </details>}
 {scope.admin&&<details className="border rounded-card p-3" onToggle={e=>{if(e.currentTarget.open)void run(getHistory)}}><summary className="cursor-pointer font-semibold">{t('История и отмена изменений','History and undo')}</summary>
 <button className="underline min-h-11" onClick={()=>run(getHistory)}>{t('Обновить','Refresh')}</button>
 {history.map(h=><div className="border-t py-2 break-words" key={h.revision}>#{h.revision} · {new Date(h.time).toLocaleString()} · {h.actor} · {h.action} · {h.ids.join(', ')} · {h.from} {h.until}
 {revision===h.revision&&<button className={btn} onClick={()=>run(async()=>{if(confirm(t('Отменить всю операцию','Undo entire batch')+' #'+revision+'?')){await send({op:'undo',revision});await reload();await getHistory()}})}>{t('Отменить','Undo')}</button>}</div>)}
 </details>}
 {scope.rights.includes('task')&&<details className="border rounded-card p-3" onToggle={e=>{if(e.currentTarget.open)void run(getTasks)}}><summary className="cursor-pointer font-semibold">{t('Задачи и события недели','Weekly tasks and events')}</summary>
 <form className="flex flex-wrap gap-2 my-3" onSubmit={e=>{e.preventDefault();const f=e.currentTarget;const values=Object.fromEntries(new FormData(f));void run(async()=>{await send({...values,op:'task'});f.reset();await getTasks()})}}>
 <select name="unit" required className={field}>{units.map(id=><option key={id}>{id}</option>)}</select>
 <select name="kind" className={field}>{Object.entries(kinds).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
 <input name="day" type="date" required defaultValue={days[0]} key={days[0]} min={days[0]} max={days[6]} className={field}/>
 <input name="note" maxLength={200} placeholder={t('Исполнитель и задача без данных гостя','Assignee and task, no guest data')} className={field}/>
 <button className={btn}>{t('Добавить','Add')}</button></form>
 <button className="underline min-h-11" onClick={()=>run(getTasks)}>{t('Обновить','Refresh')}</button>
 {tasks.filter(r=>units.includes(r.unit)&&days.includes(r.day)).map(r=><label className="flex items-center min-h-11 gap-2" key={r.id}><input type="checkbox" checked={r.done} onChange={()=>run(async()=>{await send({...r,done:!r.done,op:'task'});await getTasks()})}/>{r.day} · {r.unit} · {kinds[r.kind as keyof typeof kinds]} · {r.note}</label>)}
 </details>}
 <details className="border rounded-card p-3" onToggle={e=>{if(e.currentTarget.open&&!forecast)void run(async()=>{
 const r=await fetch('https://api.open-meteo.com/v1/forecast?latitude=7.88&longitude=98.39&daily=temperature_2m_max,precipitation_probability_max&timezone=Asia%2FBangkok&forecast_days=14')
 if(!r.ok){weather({});return}weather((await r.json()).daily)
 })}}><summary className="cursor-pointer font-semibold">{t('Прогноз на неделю · Пхукет','Weekly forecast · Phuket')}</summary>
 {days.map(d=>{const i=forecast?.time?.indexOf(d);return <p key={d}>{d} · {i>=0?(forecast.temperature_2m_max[i]??'—')+' °C · '+t('осадки','rain')+' '+(forecast.precipitation_probability_max[i]??'—')+'%':'—'}</p>})}
 <a href="https://open-meteo.com/" className="underline">Open-Meteo</a></details>
 <p role="status">{msg}</p>
 </fieldset>
}
