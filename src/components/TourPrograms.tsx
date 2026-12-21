import {useEffect,useState} from 'react'
import {doc,getDocFromServer,onSnapshot,runTransaction,serverTimestamp} from 'firebase/firestore'
import {db} from '../firebase'
import {useLanguage} from '../i18n'
import {parseTickets,parseDepartures,tourInfo,type TourMap,type TourInfo} from '../domain/tourPrograms'
const registry=(dest:string)=>'tour_programs_'+dest
export async function latestProgram(dest:string,id:string){
 const snap=await getDocFromServer(doc(db,'platformRegistries',registry(dest)))
 return tourInfo(snap.data()?.payload?.programs?.[id])
}
export function useTourPrograms(dest:string):TourMap{
 const [state,set]=useState({dest:'',items:{} as TourMap})
 useEffect(()=>{
  if(!dest)return
  return onSnapshot(doc(db,'platformRegistries',registry(dest)),snap=>{
   const data=snap.data()?.payload?.programs||{}
   set({dest,items:Object.fromEntries(Object.entries(data).map(([k,v])=>[k,tourInfo(v)]))})
  },()=>set({dest,items:{}}))
 },[dest])
 return state.dest===dest?state.items:{}
}
export function TourProgramEditor({dest,id,info,perPerson}:{perPerson:boolean;dest:string;id:string;info?:TourInfo}){
 const {t}=useLanguage()
 const [status,set]=useState('')
 const cls='block min-h-11 bg-white border rounded-ctl px-2 w-full'
 return <details className="text-sm">
  <summary className="cursor-pointer py-3">{t('Настроить программу','Manage program')}</summary>
  <form key={JSON.stringify(info)} className="space-y-2" onSubmit={async e=>{
   e.preventDefault()
   const form=new FormData(e.currentTarget)
   const raw=String(form.get('langs')).trim()
   if(raw&&!/^[a-z]{2}(\s*,\s*[a-z]{2}){0,11}$/i.test(raw)){set(t('Укажите коды через запятую','Enter comma-separated codes'));return}
   const child=form.get('child'),age=form.get('age')
   if(Boolean(child)!==Boolean(age)){set(t('Укажите и тариф, и возраст','Specify both child rate and age'));return}
   const departures=parseDepartures(String(form.get('departures')).split('\n').map(x=>x.trim()).filter(Boolean))
   if(!departures)return set(t('До 180 уникальных дат и времени в формате ГГГГ-ММ-ДД ЧЧ:ММ','Enter up to 180 unique departures in YYYY-MM-DD HH:MM format'))
   const tickets=String(form.get('tickets')||'').split('\n').map(x=>x.trim()).filter(Boolean)
   if(tickets.length&&(!perPerson||!parseTickets(tickets,departures)||child))return set(t('Проверьте даты, классы и цены. Детский тариф задайте отдельным вариантом программы.','Check dates, classes and prices. Set child rates on a separate package.'))
   const next=tourInfo({...(tickets.length?{tickets}:{}),...(departures.length?{departures}:{}),...(child&&age?{childUsd:Number(child),maxAge:Number(age)}:{}),program:form.get('program'),languages:raw.split(','),cancelHours:Number(form.get('hours'))})
   set('…')
   try{
    const key=registry(dest)
    await runTransaction(db,async tx=>{
     const ref=doc(db,'platformRegistries',key)
     const programs=(await tx.get(ref)).data()?.payload?.programs||{}
     if(JSON.stringify(tourInfo(programs[id]))!==JSON.stringify(tourInfo(info)))throw Error()
     tx.set(ref,{id:key,registryType:'taxonomies',updatedAt:serverTimestamp(),payload:{programs:{...programs,[id]:next}}})
    })
    set(t('Сохранено','Saved'))
   }catch{set(t('Не сохранено. Обновите страницу и проверьте права.','Save failed. Refresh and check access.'))}
  }}>
   <label>{t('Общий код для вариантов одной экскурсии','Shared program code for variants')}<input className={cls} name="program" maxLength={80} defaultValue={info?.program}/></label>
   <label>{t('Выезды по запросу. По одному в строке, местное время ГГГГ-ММ-ДД ЧЧ:ММ. Оставьте пустым для обычной продажи.','Request-only departures. One local YYYY-MM-DD HH:MM per line. Leave blank for standard checkout.')}<textarea name="departures" className={cls} defaultValue={info?.departures?.join('\n')}/></label>
   <label>{t('Языки гида','Guide languages')}<input className={cls} name="langs" placeholder="RU, EN, TH" defaultValue={info?.languages.join(', ')}/></label>
   <label>{t('Бесплатная отмена за сколько часов до начала','Free cancellation deadline in hours before start')}<input className={cls} name="hours" type="number" min="1" max="720" defaultValue={info?.cancelHours}/></label>
   {perPerson&&<>
    <label>{t('Классы билетов по запросу. На каждую строку укажите время из расписания | класс | USD за билет | лимит гостей (0 — распродано)','Request-only tickets. Per line enter scheduled date and time | class | whole USD per ticket | party limit (0 sold out)')}<textarea className={cls} name="tickets" defaultValue={info?.tickets?.join('\n')}/></label>
    <label>{t('Цена за ребёнка, USD (для бесплатного участия укажите 0)','Child rate, USD (0 for free)')}<input className={cls} type="number" name="child" min="0" max="100000" defaultValue={info?.childUsd}/></label>
    <label>{t('До какого возраста включительно','Child age up to and including')}<input className={cls} type="number" name="age" min="1" max="17" defaultValue={info?.maxAge}/></label>
   </>}
   <button className={cls} disabled={status==='…'}>{t('Сохранить','Save')}</button><span role="status">{status}</span>
  </form>
 </details>
}
