import React from 'react'
import {useLanguage} from '../i18n'

const labels={
  returnDate:['Дата возврата','Return date'],pickup:['Место получения','Pickup location'],drop:['Место возврата','Return location'],
  start:['Время начала','Start time'],end:['Время возврата','Return time'],
  direction:['Направление','Direction'],flight:['Номер рейса','Flight number'],terminal:['Аэропорт и терминал','Airport and terminal'],
  adults:['Взрослые','Adults'],children:['Дети','Children'],hotel:['Отель для трансфера','Pickup hotel'],
  route:['Маршрут','Route'],duration:['Продолжительность','Duration'],extras:['Дополнения','Extras'],
  delivery:['Район доставки','Delivery area'],card:['Текст открытки','Card message'],window:['Интервал доставки','Delivery window'],
  alternative:['Другое удобное время','Alternative time'],program:['Программа или категория билета','Program or ticket class']
}
type Field=keyof typeof labels
const groups={
 vehicle:['pickup','start','returnDate','end','drop','extras'],
 flight:['direction','terminal','flight','start','adults','children'],
 flowers:['delivery','window','card'],
 yacht:['adults','children','start','route','duration','extras'],
 tour:['adults','children','program','start','hotel'],
 dining:['adults','children','start','alternative']
} satisfies Record<string,Field[]>
export type Kind=keyof typeof groups
export type Answers=Partial<Record<Field,string>>
export function serviceKind(key:string):Kind|undefined{
 if(['cars','bikes','auto_rental','group:auto_rental'].includes(key))return 'vehicle'
 if(key==='fast_track')return 'flight'
 if(key==='flowers')return 'flowers'
}
export function describe(kind:Kind|undefined,data:Answers,t:(ru:string,en:string)=>string){
 if(!kind)return ''
 return groups[kind].map(k=>{
 const v=data[k]?.trim()
 return v?t(labels[k][0],labels[k][1])+' · '+(k==='direction'?(v==='in'?t('Прилёт','Arrival'):t('Вылет','Departure')):v):''
 }).filter(Boolean).join('\n')
}
export function RequestFields({kind,data,change,min}:{kind:Kind,data:Answers,change:(a:Answers)=>void,min:string}){
 const {t}=useLanguage()
 return <div className="grid grid-cols-2 gap-3 text-sm my-3">
 {groups[kind].map(k=>{
 const label=t(labels[k][0],labels[k][1])
 const count=k==='children'||k==='adults'
 const type=count?'number':k==='returnDate'?'date':['start','end','alternative'].includes(k)?'time':'text'
 const props={value:data[k]||'',className:'block w-full min-w-0 min-h-11 rounded-ctl border bg-white px-2 text-base mt-1',onChange:(e:React.ChangeEvent<HTMLInputElement|HTMLSelectElement>)=>change({...data,[k]:e.target.value})}
 return <label key={k} className={count?'min-w-0':'col-span-2 min-w-0'}>{label}
 {k==='direction'?<select {...props}><option value="">—</option><option value="in">{t('Прилёт','Arrival')}</option><option value="out">{t('Вылет','Departure')}</option></select>:
 type==='date'?<BookingDate {...props} min={min}/>:<input {...props} type={type} min={count?(k==='adults'?1:0):undefined} maxLength={120}/>}
 </label>
 })}
 </div>
}

// Keep the shared date dialog, native constraint validation and keyboard navigation.
export function BookingDate(props:React.InputHTMLAttributes<HTMLInputElement>){
 const {locale,t}=useLanguage()
 const date=props.value?new Date(String(props.value)+'T12:00:00'):null
 return <span className="relative flex flex-1 min-w-0 rounded-card focus-within:ring-2 focus-within:ring-brand">
  <input {...props} type="date" className="absolute inset-0 w-full h-full opacity-0 text-base"/>
  <span aria-hidden="true" className="pointer-events-none flex min-h-11 items-center rounded-ctl border border-line bg-white px-3 text-sm">{date?date.toLocaleDateString(locale,{day:'numeric',month:'short',year:'numeric'}):t('Выбрать дату','Choose date')}</span>
 </span>
}

export function RequestReceipt({id,title,detail,onClose,trips,destinationId}:{destinationId?:string;trips?:boolean;id?:string;title?:string;detail?:string;onClose?:()=>void}){
 const {t,locale}=useLanguage()
 if(!id&&!trips)return null
 const query=new URLSearchParams({...(id?{tab:'crm-profile',section:'enquiries',thread:id}:{tab:'trip'}),lang:locale,dest:destinationId||new URLSearchParams(location.search).get('dest')||'phuket'})
 return <span data-request-receipt="" className="block space-y-2 text-center text-sm normal-case tracking-normal">
   {title&&<strong className="block break-words text-ink">{title}</strong>}
   {detail&&<span className="block text-muted">{detail}</span>}
   <a className="flex w-full items-center justify-center min-h-12 rounded-ctl bg-brand px-3 font-semibold text-white hover:brightness-95 focus-visible:outline-offset-2" href={'/?'+query}>{id?t('Открыть переписку','Open conversation'):t('План поездки','Trip plan')} →</a>
   {onClose&&<button type="button" className="min-h-11 text-brand" onClick={onClose}>{t('Продолжить просмотр','Continue browsing')}</button>}
 </span>
}
