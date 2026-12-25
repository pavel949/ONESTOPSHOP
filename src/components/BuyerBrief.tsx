import {GuestRequests, guestCancelled} from './GuestRequest';
import React, {useContext, useRef, useState} from 'react'
import {useLanguage} from '../i18n'
import {RequestReceipt} from './RequestFields'
import {buyerBrief, type PurchaseBrief} from '../domain/buyerBrief'

type Props = {
  /** Side card on wide screens: already open, one column. */
  rail?:boolean
  signedIn:boolean
  login:()=>void
  send:(request:{enquiryType:'purchase_inquiry',subjectTitle:string,message:string,buyerBrief:PurchaseBrief,onCreated:(id:string)=>void})=>Promise<void>
}

// This is an introduction request. Neither the URL nor an external messenger receives the brief.
export function BuyerBrief({rail,signedIn:member,login,send}:Props){
  const {t}=useLanguage()
  const signedIn=useContext(GuestRequests)||member
  const [guestDone,finishGuest]=useState(false)
  const [receipt,complete]=useState('')
  const pending=useRef(false)
  const [busy,working]=useState(false)
  const [open]=useState(()=>!!rail&&matchMedia('(min-width: 1024px)').matches)
  const [error,fail]=useState('')
  const title=t('Индивидуальный подбор недвижимости','Private property search')
  const options={
    personal:t('Для себя','Personal use'),
    investment:t('Для инвестиций','Investment'),
    off_market:t('Закрытые предложения','Off-market opportunities'),
    quick_sale:t('Срочная продажа от собственника','Motivated sellers')
  }
  const field="block w-full mt-1 px-3 rounded-ctl border border-line bg-white min-h-12 text-base text-ink"
  async function submit(e:React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if(pending.current||receipt||guestDone)return
    if(!signedIn){login();return}
    const form=new FormData(e.currentTarget)
    const b=buyerBrief(form.get('purpose'),form.get('area'),form.get('maximum'),form.get('permission'))
    if(!b){fail(t('Проверьте район, бюджет и согласие на связь.','Check the area, budget and permission to contact you.'));return}
    pending.current=true
    working(true)
    fail('')
    try{
      await send({enquiryType:'purchase_inquiry',subjectTitle:title,buyerBrief:b,onCreated:complete,
        message:[title,options[b.purpose],b.area,b.maxThb?t('Бюджет до','Budget up to')+' '+b.maxThb.toLocaleString('en-US')+' THB':t('Бюджет обсуждается','Flexible budget')].join(' · ')})
      if(!member)finishGuest(true)
    }catch(cause){if(!guestCancelled(cause))fail(t('Не удалось подтвердить отправку. Повторите попытку.','Could not confirm submission. Please try again.'))}
    finally{pending.current=false;working(false)}
  }
  return <details data-buyer-brief open={open||undefined} className={'group rounded-card border border-line text-ink '+(rail?'bg-field shadow-card lg:sticky lg:top-36':'bg-mist')}>
    <summary className="flex items-center justify-between gap-3 cursor-pointer px-4 py-3 text-sm font-semibold text-brand min-h-12">
      {title}<span aria-hidden="true" className="text-xl transition-transform group-open:rotate-45">+</span>
    </summary>
    <div className="px-4 pb-4">
      {guestDone?<p role="status" className="font-semibold">{t('Запрос на подбор отправлен. Ответим по указанному контакту.','Search request sent. We will reply to the contact you gave.')}</p>:receipt?<div role="status"><RequestReceipt id={receipt} title={t('Запрос на подбор отправлен','Search request sent')} detail={t('Продолжите обсуждение с командой в сообщениях.','Continue with our team in Messages.')}/></div>:
      <form className={'grid gap-3 text-sm '+(rail?'sm:grid-cols-2 lg:grid-cols-1 lg:[&>*]:col-span-1':'sm:grid-cols-2')} onSubmit={submit}>
        <p className="sm:col-span-2">{t('Подберём варианты для покупки, в том числе вне открытого каталога. Условия и наличие проверим у продавца.','We can look beyond public listings. Our team checks terms and availability with the seller.')}</p>
        <label>{t('Цель подбора','Search preference')}<select name="purpose" className={field}>{Object.entries(options).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
        <label>{t('Район или проект','Area or project')}<input name="area" required minLength={2} maxLength={100} className={field}/></label>
        <label>{t('Бюджет до, THB (необязательно)','Maximum budget in THB (optional)')}<input type="number" min="1" step="1" max="999999999999" inputMode="numeric" name="maximum" className={field}/></label>
        <label className="flex gap-3 items-center min-h-12"><input required type="checkbox" name="permission" className="size-5 shrink-0 accent-brand"/>{t('Разрешаю команде связаться со мной по этому запросу.','Our team may contact me about this request.')}</label>
        {error&&<p className="sm:col-span-2 text-danger" role="alert">{error}</p>}
        <button type={signedIn?'submit':'button'} onClick={signedIn?undefined:login} disabled={busy} className="min-h-12 bg-brand text-white px-5 font-semibold rounded-ctl disabled:opacity-60 sm:col-span-2">
          {busy?t('Отправляем…','Sending…'):signedIn?t('Запросить подбор','Request a property search'):t('Войти для отправки','Sign in to submit')}
        </button>
      </form>}
    </div>
  </details>
}
