import {useState,type ReactNode} from 'react'
import {slotCall} from '../services/slotsClient'
import {useLanguage} from '../i18n'

// Only the scheduled reservation transaction consumes tracked bouquets and their parts.
// Keep the normal checkout for suppliers who explicitly have no stock record.
export function FlowerCheckout({source,listingId,date,authenticated,login,children}:{
 key?:string;source:'catalogOfferings'|'serviceProviders';listingId:string;date:string
 authenticated:boolean;login:()=>void;children:ReactNode
}){
 const {t}=useLanguage()
 const [status,setStatus]=useState<'idle'|'loading'|'slots'|'unmanaged'|'error'>('idle')
 if(status==='unmanaged')return <>{children}</>
 if(status==='slots')return <p role="status" className="text-sm text-brand max-w-xs">
  {t('Выберите время доставки в расписании. Букет отложат после подтверждения брони.','Choose delivery in the schedule. The bouquet is set aside when your reservation is confirmed.')}
 </p>
 return <>
  <button type="button" disabled={status==='loading'} className="min-h-11 px-3 py-2 rounded-ctl bg-brand text-white font-medium text-sm" onClick={async()=>{
   if(!authenticated)return login()
   setStatus('loading')
   try{
    const data=await slotCall<{stockManaged?:boolean}>('read',{source,listingId,date})
    setStatus(data.stockManaged===false?'unmanaged':data.stockManaged?'slots':'error')
   }catch{setStatus('error')}
  }}>{status==='loading'?t('Проверяем…','Checking…'):t('Проверить способы заказа','Check order options')}</button>
  {status==='error'&&<p role="alert" className="text-sm max-w-xs">{t('Не удалось проверить остаток. Повторите проверку или отправьте запрос.','Unable to verify stock. Try again or send an enquiry.')}</p>}
 </>
}
