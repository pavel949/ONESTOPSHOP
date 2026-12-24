import {useState} from 'react'
import {CalendarDays,Mail,MessageCircle} from 'lucide-react'
import {useLanguage} from '../i18n'

import {buildAdminMailtoUrl,buildAdminWhatsAppUrl} from '../utils/contactRouting'

const copy={
 ru:['Бесплатный тур по недвижимости','Когда удобно (время Пхукета)','Дату можно согласовать в переписке. Дождитесь подтверждения.','Электронная почта','Выберите будущее время'],
 en:['Free property tour','Preferred time in Phuket','You can agree on a date by message. Please wait for confirmation.','Email','Choose a future time'],
 de:['Kostenlose Besichtigungstour','Wunschzeit auf Phuket','Den Termin können Sie per Nachricht vereinbaren. Bitte warten Sie auf die Bestätigung.','E-Mail','Bitte einen zukünftigen Termin wählen'],
 fr:['Visite immobilière gratuite','Horaire souhaité à Phuket','Vous pouvez convenir de la date par message. Attendez la confirmation.','E-mail','Choisissez un horaire à venir'],
 th:['ทัวร์ชมอสังหาริมทรัพย์ฟรี','เวลาที่สะดวกในภูเก็ต','นัดวันทางข้อความได้ โปรดรอการยืนยัน','อีเมล','โปรดเลือกเวลาในอนาคต'],
 zh:['免费看房团','意向时间（普吉岛当地时间）','可通过消息商定日期，请等待确认。','电子邮件','请选择未来的时间']
}
const phuketNow=()=>new Date(Date.now()+7*3600000).toISOString().slice(0,16)

export function HomePurchase(){
 const {locale,t}=useLanguage()
 const [tour,when,note,email,error]=copy[locale]
 const [heading,consult,both,request,hello]={
 ru:['Подберём жильё и покажем на месте','Подборка квартир','Подборка и показ','Оставить запрос','Здравствуйте. Меня интересует недвижимость на Пхукете. Можно согласовать время?'],
 en:['We shortlist homes and show you round in person','Shortlist','Shortlist and viewing','Request a time','Hi! I’m interested in property in Phuket. Can we arrange a time?'],
 de:['Kostenlose Beratung und Besichtigung auf Phuket','Beratung','Beratung und Besichtigung','Termin anfragen','Hallo! Ich interessiere mich für Immobilien auf Phuket. Können wir einen Termin vereinbaren?'],
 fr:['Conseil et visite immobilière gratuits','Conseil','Conseil et visite','Demander un rendez-vous','Bonjour, je cherche un bien à Phuket. Peut-on convenir d’un rendez-vous ?'],
 th:['ปรึกษาและเยี่ยมชมอสังหาฯ ฟรี','ปรึกษา','ปรึกษาและเยี่ยมชม','ขอนัดหมาย','สวัสดี สนใจอสังหาริมทรัพย์ในภูเก็ต ขอนัดหมายได้ไหม'],
 zh:['免费房产咨询与看房','咨询','咨询与看房','申请预约','您好，我想了解普吉岛的房产，请问什么时候方便？']
 }[locale]
 const [choice,choose]=useState(2)
 const options=[consult,tour,both]
 const message=hello+'\n'+options[choice]
 const [expanded,show]=useState(false)
 const [date,setDate]=useState('')
 const [time,setTime]=useState('')
 const [expired,warn]=useState(false)
 const draft=message+(date?'\n'+when+' — '+date+(time?' '+time:'')+' (UTC+7)':'')
 const button='inline-flex items-center justify-center gap-2 rounded-card min-h-11 px-4 text-sm font-semibold'
 return <div className="rounded-card border border-line bg-field shadow-card mt-6">
  <button type="button" className="flex items-center text-left w-full gap-3 md:gap-6 pr-4 rounded-[inherit] cursor-pointer" aria-expanded={expanded} onClick={()=>show(!expanded)}>
   <img className="w-24 self-stretch min-h-20 md:w-52 md:h-28 shrink-0 object-cover rounded-l-[inherit]" src="/property-visit.webp" alt="" loading="lazy"/>
   <span className="flex flex-1 flex-wrap items-center justify-between gap-2 py-3">
    <strong className="text-sm sm:text-lg">{heading}</strong>
    <span className="text-brand text-sm font-semibold flex items-center gap-2"><CalendarDays size={16}/>{request}</span>
   </span>
  </button>
  {expanded&&<div className="p-4 border-t border-line">
   <div className="flex flex-wrap gap-2 mb-4">{options.map((item,i)=><button key={item} type="button" aria-pressed={choice===i} onClick={()=>choose(i)} className={button+(choice===i?' bg-brand text-white':' bg-white border border-line')}>{item}</button>)}</div>
   <fieldset><legend className="font-semibold text-sm">{when}</legend>
    <div className="flex flex-wrap gap-2 mt-2">
     <input aria-label={t('Дата','Date')} className="min-w-0 max-w-full bg-white border border-line rounded-ctl p-3 grow" type="date" min={phuketNow().slice(0,10)} value={date} onChange={e=>{setDate(e.target.value);warn(false);if(!e.target.value)setTime('')}}/>
     <input aria-label={t('Время','Time')} className="min-w-0 max-w-full bg-white border border-line rounded-ctl p-3 grow disabled:opacity-50" type="time" disabled={!date} value={time} onChange={e=>{setTime(e.target.value);warn(false)}}/>
    </div>
   </fieldset>
   {date&&<p className="mt-3 font-semibold text-brand" aria-live="polite">{new Intl.DateTimeFormat(locale,{dateStyle:"long",calendar:"gregory"}).format(new Date(date+"T12:00:00"))}{time?" · "+time+" (UTC+7)":""}</p>}
   <p className="text-sm my-3">{note}</p>
   {expired&&<p role="alert" className="mb-3 text-danger">{error}</p>}
   <div className="flex flex-wrap gap-2" onClickCapture={e=>{if(date&&date+'T'+(time||'23:59')<=phuketNow()){e.preventDefault();warn(true)}}}>
    <a className={button+' grow bg-brand text-white'} target="_blank" rel="noopener noreferrer" href={buildAdminWhatsAppUrl(draft)}><MessageCircle size={16}/>WhatsApp</a>
    <a className={button+' grow border border-line bg-white text-brand'} href={buildAdminMailtoUrl(heading,draft)}><Mail size={16}/>{email}</a>
   </div>
  </div>}
 </div>
}
