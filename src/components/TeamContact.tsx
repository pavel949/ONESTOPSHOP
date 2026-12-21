import React from 'react'
import {MessageCircle,Phone,Send} from 'lucide-react'
import type {Locale} from '../locales'
import {ADMIN_WHATSAPP_DISPLAY,ADMIN_WHATSAPP_NUMBER,buildAdminTelegramUrl,buildAdminWhatsAppUrl} from '../utils/contactRouting'

const prompts:Record<Locale,[string,string,string]>={
  ru:['Связаться с командой','Здравствуйте. Мне нужна помощь. Можно написать или поговорить?','Позвонить'],
  en:['Contact our team','Hello! I need help. Can we chat or talk?','Call'],
  th:['ติดต่อทีมงาน','สวัสดี ต้องการความช่วยเหลือ ขอแชตหรือโทรคุยได้ไหม','โทร'],
  de:['Team kontaktieren','Hallo, ich brauche Hilfe. Können wir schreiben oder telefonieren?','Anrufen'],
  fr:['Contacter notre équipe','Bonjour, j’ai besoin d’aide. Pouvons-nous échanger par message ou par téléphone ?','Appeler'],
  zh:['联系团队','您好，我需要帮助。可以发消息或通话吗？','打电话']
}

/** WhatsApp, Telegram and a call to the team. `message` replaces the generic greeting, e.g. with the SOS situation. */
export function TeamContact({locale,message:custom,onChannel}:{locale:Locale;message?:string;onChannel?:(channel:'whatsapp'|'telegram'|'call')=>void}){
  const [title,greeting,call]=prompts[locale]
  const message=custom||greeting
  const style='inline-flex justify-center items-center gap-2 min-h-11 px-3 rounded-ctl text-sm font-semibold'
  return <section data-team-contact="" aria-label={title} className="p-3 rounded-card border border-line bg-mist flex flex-wrap items-center justify-between gap-3">
    <div className="flex flex-wrap gap-x-2 text-sm"><strong>{title}</strong><span className="whitespace-nowrap tabular-nums">{ADMIN_WHATSAPP_DISPLAY}</span></div>
    <div className="flex flex-wrap grow sm:grow-0 gap-2">
      <a className={style+' grow bg-brand text-white'} href={buildAdminWhatsAppUrl(message)} onClick={()=>onChannel?.('whatsapp')} target="_blank" rel="noopener noreferrer"><MessageCircle size={16}/>WhatsApp</a>
      <a className={style+' grow bg-white border border-line text-brand'} href={buildAdminTelegramUrl(message)} onClick={()=>onChannel?.('telegram')} target="_blank" rel="noopener noreferrer"><Send size={16}/>Telegram</a>
      <a className={style+' grow bg-white border border-line text-brand'} href={'tel:+'+ADMIN_WHATSAPP_NUMBER} onClick={()=>onChannel?.('call')}><Phone size={16}/>{call}</a>
    </div>
  </section>
}
