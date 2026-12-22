import React from 'react'
import {useLanguage} from '../i18n'
import {readSchedule,storeSchedule,forgetSchedule,type Schedule} from '../domain/requestDraft'

export function RequestReview({title,body,notice,children}:{title:string;body:string;notice?:string;children?:React.ReactNode}){
 const {t}=useLanguage()
 return <section className="my-3 rounded-card border border-brand/20 bg-mist p-3 text-sm text-ink [overflow-wrap:anywhere]">
 <h4 className="font-semibold">{t('Проверьте заявку','Review request')}</h4>
 <p className="font-medium">{title}</p>
 <p className="whitespace-pre-line">{body}</p>
 <p className="mt-2">{notice||t('Команда уточнит цену и доступность. Оплата не требуется.','Our team will check price and availability. No payment required.')}</p>
 {children}</section>
}
export function ScheduleDraft({id,today,data,apply}:{key?:string;id:string;today:string;data:Schedule;apply:(v:Schedule)=>void}){
 const {t}=useLanguage()
 const [saved,save]=React.useState(()=>readSchedule(id,today))
 const [error,warn]=React.useState(false)
 const latest=React.useRef(data)
 latest.current=data
 React.useEffect(()=>{
  const onHide=()=>{if(latest.current.date)storeSchedule(id,latest.current,today)}
  window.addEventListener('pagehide',onHide)
  return ()=>window.removeEventListener('pagehide',onHide)
 },[id,today])
 if(!saved&&!error)return null
 return <div className="text-sm" data-schedule="">
 {saved&&<><button type="button" className="min-h-11 underline text-brand" onClick={()=>{
 const fresh=readSchedule(id,today)
 if(fresh)apply(fresh)
 warn(!fresh);save(undefined);forgetSchedule(id)
 }}>{t('Вернуть параметры','Restore selection')} · {saved.date}</button>
 <button type="button" className="min-h-11 px-3 underline" onClick={()=>{forgetSchedule(id);save(undefined)}}>{t('Удалить','Discard')}</button></>}
 {error&&<p role="status">{t('Срок хранения истёк','Draft expired')}</p>}
 </div>
}
