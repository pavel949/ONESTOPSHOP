import {useState} from 'react'
import {CalendarDays,Mail,MessageCircle} from 'lucide-react'
import {useLanguage} from '../i18n'
import {niches,type Niche} from '../domain/marketHubs'
import {buildAdminMailtoUrl,buildAdminWhatsAppUrl} from '../utils/contactRouting'

const copy={
 ru:['Покупка жилья','Бесплатный тур по недвижимости','Когда удобно (время Пхукета)','Дату можно согласовать в переписке. Дождитесь подтверждения.','Электронная почта','Здравствуйте! Хочу записаться на бесплатный тур по недвижимости на Пхукете. Когда можно приехать?','Выберите будущее время'],
 en:['Buy a home','Free property tour','Preferred time in Phuket','You can agree on a date by message. Please wait for confirmation.','Email','Hi! Could we arrange a free property tour in Phuket?','Choose a future time'],
 de:['Immobilien kaufen','Kostenlose Besichtigungstour','Wunschzeit auf Phuket','Den Termin können Sie per Nachricht vereinbaren. Bitte warten Sie auf die Bestätigung.','E-Mail','Hallo! Können wir eine kostenlose Besichtigungstour auf Phuket vereinbaren?','Bitte einen zukünftigen Termin wählen'],
 fr:['Acheter un logement','Visite immobilière gratuite','Horaire souhaité à Phuket','Vous pouvez convenir de la date par message. Attendez la confirmation.','E-mail','Bonjour, peut-on organiser une visite immobilière gratuite à Phuket ?','Choisissez un horaire à venir'],
 th:['ซื้อบ้าน','ทัวร์ชมอสังหาริมทรัพย์ฟรี','เวลาที่สะดวกในภูเก็ต','นัดวันทางข้อความได้ โปรดรอการยืนยัน','อีเมล','สวัสดี สนใจนัดทัวร์ชมอสังหาริมทรัพย์ฟรีในภูเก็ต','โปรดเลือกเวลาในอนาคต'],
 zh:['购房','免费看房团','意向时间（普吉岛当地时间）','可通过消息商定日期，请等待确认。','电子邮件','您好，我想预约普吉岛免费看房团，可以安排吗？','请选择未来的时间']
}
const phuketNow=()=>new Date(Date.now()+7*3600000).toISOString().slice(0,16)

export function HomePurchase({open,phuket}:{open:(entry:Niche)=>void;phuket:boolean}){
 const {locale,t}=useLanguage()
 const [title,tour,when,note,email,message,error]=copy[locale]
 const [expanded,show]=useState(false)
 const [date,setDate]=useState('')
 const [time,setTime]=useState('')
 const [expired,warn]=useState(false)
 const draft=message+(date?'\n'+when+' — '+date+(time?' '+time:'')+' (UTC+7)':'')
 const button='inline-flex items-center justify-center gap-2 rounded-xl min-h-11 px-4 text-sm font-semibold'
 return <section className="rounded-2xl border border-line bg-mist p-4 sm:p-5" aria-label={title}>
  <div className="flex flex-wrap gap-3 items-center justify-between">
   <h2 className="text-lg font-bold">{title}</h2>
   <div className="flex flex-wrap gap-2">
    {niches.filter(n=>n[1]==='new-developments'||n[1]==='resale').map(n=>
     <button key={n[1]} type="button" className={button+' bg-white border border-line text-brand grow'} onClick={()=>open(n)}>{t(n[2],n[3])}</button>)}
   </div>
   {phuket&&<button type="button" aria-expanded={expanded} onClick={()=>show(!expanded)} className={button+' bg-brand text-white w-full md:w-auto'}><CalendarDays size={18} className="shrink-0"/>{tour}</button>}
  </div>
  {phuket&&expanded&&<div className="mt-4 pt-4 border-t border-line">
   <fieldset><legend className="font-semibold text-sm">{when}</legend>
    <div className="flex flex-wrap gap-2 mt-2">
     <input aria-label={t('Дата','Date')} className="min-w-0 max-w-full bg-white border border-line rounded-xl p-3 grow" type="date" min={phuketNow().slice(0,10)} value={date} onChange={e=>{setDate(e.target.value);warn(false);if(!e.target.value)setTime('')}}/>
     <input aria-label={t('Время','Time')} className="min-w-0 max-w-full bg-white border border-line rounded-xl p-3 grow disabled:opacity-50" type="time" disabled={!date} value={time} onChange={e=>{setTime(e.target.value);warn(false)}}/>
    </div>
   </fieldset>
   {date&&<p className="mt-3 font-semibold text-brand" aria-live="polite">{new Intl.DateTimeFormat(locale,{dateStyle:"long",calendar:"gregory"}).format(new Date(date+"T12:00:00"))}{time?" · "+time+" (UTC+7)":""}</p>}
   <p className="text-sm my-3">{note}</p>
   {expired&&<p role="alert" className="mb-3 text-red-800">{error}</p>}
   <div className="flex flex-wrap gap-2" onClickCapture={e=>{if(date&&date+'T'+(time||'23:59')<=phuketNow()){e.preventDefault();warn(true)}}}>
    <a className={button+' grow bg-brand text-white'} target="_blank" rel="noopener noreferrer" href={buildAdminWhatsAppUrl(draft)}><MessageCircle size={16}/>WhatsApp</a>
    <a className={button+' grow border border-line bg-white text-brand'} href={buildAdminMailtoUrl(tour,draft)}><Mail size={16}/>{email}</a>
   </div>
  </div>}
 </section>
}
