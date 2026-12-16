import React,{useContext,useRef,useState} from 'react'
import {ArrowRight} from 'lucide-react'
import {useLanguage} from '../i18n'
import type {ManagedResale} from '../domain/managedResales'
import {GuideContact} from './GuideContact'
import {RequestReceipt} from './RequestFields'

function saleTitle(u:ManagedResale){
  return [u.home.name,u.label].filter(Boolean).join(' · ')
}
const amount=(u:ManagedResale)=>u.salePriceTHB.toLocaleString('en-US')+' ฿'
function Features({unit:u}:{unit:ManagedResale}){
  const {t}=useLanguage()
  return <span className="text-sm leading-5 text-muted break-words">{[
    'Leasehold',u.sqm&&u.sqm+t(' м²',' m²'),u.bedrooms===1?t('1 спальня','1 bedroom'):undefined,
    u.floor&&t('Этаж ','Floor ')+u.floor
  ].filter(Boolean).join(' · ')}</span>
}

export function ManagedResaleCard({unit,open}:{unit:ManagedResale;key?:string;open:(id:string)=>void}){
  const {t}=useLanguage()
  const title=saleTitle(unit)
  return <button type="button" data-managed-resale={unit.id} onClick={()=>open(unit.project)}
    className="group flex flex-col text-left rounded-2xl border border-line bg-white hover:border-brand transition overflow-hidden w-full min-w-0">
    <span className="relative block aspect-[4/3] w-full bg-mist overflow-hidden">
      <img loading="lazy" alt="" src={unit.images[0]} className="object-cover w-full h-full motion-safe:transition-transform motion-safe:group-hover:scale-[1.03]"/>
      <span className="absolute top-3 left-3 rounded-lg bg-white/95 px-3 py-1.5 font-semibold text-xs text-brand">{t('Вторичное жильё','Resale')}</span>
      {!unit.label&&<span className="absolute bottom-2 left-2 rounded-lg bg-black/65 px-2 py-1 text-xs text-white">{t('Фото комплекса','Project photo')}</span>}
    </span>
    <span className="flex flex-1 flex-col gap-1.5 p-4 w-full">
      <span className="text-sm text-muted">{unit.home.area}</span>
      <strong className="text-lg leading-snug text-ink">{title}</strong>
      <Features unit={unit}/>
      <span className="mt-auto pt-2 flex gap-2 items-center justify-between">
        <strong className="text-xl font-bold tabular-nums text-brand">{amount(unit)}</strong>
        <ArrowRight aria-hidden="true" size={20} className="text-brand"/>
      </span>
    </span>
  </button>
}

export function ManagedResaleDetails({unit}:{unit:ManagedResale;key?:string}){
  const {t}=useLanguage()
  const guide=useContext(GuideContact)
  const [receipt,setReceipt]=useState('')
  const [sending,busy]=useState(false)
  const [failed,error]=useState(false)
  const pending=useRef(false)
  const title=saleTitle(unit)
  const action=t('Запросить просмотр','Request a viewing')
  const [image,select]=useState(0)
  async function request(){
    if(!guide||pending.current||receipt)return
    if(!guide.authenticated){await guide.signIn();return}
    pending.current=true
    busy(true)
    error(false)
    try{
      await guide.send({enquiryType:'purchase_inquiry',onCreated:setReceipt,
        propertyId:guide.linkedProject?.(unit.project)?.propertyId??unit.project,propertyCode:unit.id,
        unitName:unit.label||unit.home.name,subjectTitle:t('Просмотр квартиры','Resale viewing')+' · '+title,
        message:[t('Хочу посмотреть квартиру на вторичном рынке.','I would like to view this resale apartment.'),
          title,amount(unit),'Leasehold'].join(' · ')})
    }catch{error(true)}
    finally{pending.current=false;busy(false)}
  }
  return <section data-managed-viewing={unit.id} className="space-y-3 min-w-0">
    <h3 className="text-lg font-bold leading-snug">{t('Квартира на продажу','Apartment for sale')}{unit.label?' · '+unit.label:''}</h3>
    {unit.label&&<div className="relative overflow-hidden bg-mist rounded-xl">
      <img className="w-full aspect-[4/3] object-contain" src={unit.images[image]} alt={title+' · '+(image+1)}/>
      {unit.images.length>1&&<div className="flex items-center justify-between px-2 text-sm font-semibold">
        <button type="button" className="size-11" aria-label={t('Предыдущее фото','Previous photo')} onClick={()=>select(i=>(i+unit.images.length-1)%unit.images.length)}>←</button>
        <span aria-live="polite">{image+1} / {unit.images.length}</span>
        <button type="button" className="size-11" aria-label={t('Следующее фото','Next photo')} onClick={()=>select(i=>(i+1)%unit.images.length)}>→</button>
      </div>}
    </div>}
    <Features unit={unit}/>
    <strong className="block text-brand text-2xl tabular-nums">{amount(unit)}</strong>
    <p className="text-sm text-muted">{t('Уточним у продавца актуальность цены, оставшийся срок договора leasehold и время просмотра.','We’ll check the asking price, remaining lease term and viewing times with the seller.')}</p>
    {receipt?<RequestReceipt id={receipt} title={t('Запрос на просмотр отправлен','Viewing requested')} detail={t('Время согласуем в сообщениях.','We’ll arrange a time in Messages.')}/>:guide&&<>
      <button type="button" onClick={request} disabled={sending} className="min-h-12 px-4 rounded-xl font-semibold text-white bg-brand w-full hover:brightness-95 disabled:opacity-60">
        {sending?t('Отправляем…','Sending…'):guide.authenticated?action:t('Войти и запросить просмотр','Sign in to request a viewing')}
      </button>
      {failed&&<p role="alert" className="text-sm text-red-800">{t('Отправка не подтверждена. Проверьте вход и повторите попытку.','Submission unconfirmed. Check your sign-in and try again.')}</p>}
    </>}
  </section>
}
