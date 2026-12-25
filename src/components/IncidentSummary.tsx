import {useEffect,useState} from 'react'
import {slotCall} from '../services/slotsClient'
import {useLanguage} from '../i18n'

export function IncidentSummary({destination,open}:{destination:string;open:()=>void}){
 const {t}=useLanguage()
 const [result,set]=useState<string|null>(null)
 const [retry,refresh]=useState(0)
 useEffect(()=>{
   let active=true
   set(null)
   slotCall<{cases:unknown[];more:boolean}>('incidents',{destination}).then(page=>{
     if(active)set(String(page.cases.length)+(page.more?'+':''))
   }).catch(()=>{if(active)set('error')})
   return ()=>{active=false}
 },[destination,retry])
 // Nothing disputed is not a task: the overview shows this line only when there is something to do.
 if(result===null||result==='0')return null
 return <section className="rounded-card border border-line p-3 flex flex-wrap gap-2 items-center justify-between">
   <button type="button" className="min-h-11 text-left text-brand font-semibold underline" onClick={open}>
     {t('Спорные бронирования','Reservation issues')} →
   </button>
   <span role="status">{result==='error'?t('Данные недоступны','Unavailable'):result??t('Загрузка…','Loading…')}</span>
   <button type="button" className="min-h-11 underline" disabled={result===null} onClick={()=>refresh(n=>n+1)}>
     {t('Обновить список споров','Refresh issues')}
   </button>
 </section>
}
