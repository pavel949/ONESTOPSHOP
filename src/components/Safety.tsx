import {TeamContact} from './TeamContact';
import React,{useState} from 'react'
import type {Locale} from '../locales'

export const safetyLocales=['ru','en','th','fr','de','zh'] as const
export function safetyLang(raw:unknown):Locale{
  return safetyLocales.find(l=>l===raw)??'en'
}
const copy={
  title:['Безопасность','Safety','ความปลอดภัย','Sécurité','Sicherheit','安全求助'],
  place:['Пхукет','Phuket','ภูเก็ต','Phuket','Phuket','普吉岛'],
  urgent:['При угрозе жизни звоните сразу. Не ждите ответа в чате.','In immediate danger, call now. Do not wait for a chat reply.','หากมีอันตรายถึงชีวิต โทรทันที อย่ารอคำตอบทางแชต','En cas de danger immédiat, appelez sans attendre une réponse sur le chat.','Bei akuter Gefahr sofort anrufen. Warten Sie nicht auf eine Chatantwort.','遇到紧急危险请立即拨打求助电话，不要等待聊天回复。'],
  find:['Поиск по экстренным ситуациям','Search for urgent help','ค้นหาความช่วยเหลือฉุกเฉิน','Rechercher une aide urgente','Notfallhilfe suchen','搜索紧急帮助'],
  hint:['ДТП, больница, граница, юрист','Crash, hospital, border, lawyer','อุบัติเหตุ โรงพยาบาล ตม. ทนาย','Accident, hôpital, frontière, avocat','Unfall, Klinik, Einreise, Anwalt','车祸、医院、入境、律师'],
  empty:['Совпадений нет. Выберите тему ниже.','No matches. Browse all topics below.','ไม่พบผลลัพธ์ โปรดเลือกหัวข้อด้านล่าง','Aucun résultat. Consultez les rubriques ci-dessous.','Keine Treffer. Wählen Sie unten ein Thema.','未找到匹配项，请查看下方所有主题。'],
  checked:['Номера сверены','Numbers checked','ตรวจสอบหมายเลขแล้ว','Numéros vérifiés','Nummern geprüft','号码核实日期'],
  source:['Источник номеров — туристическая полиция Таиланда','Source for emergency numbers · Thai Tourist Police','ที่มาของหมายเลขโทรศัพท์ · ตำรวจท่องเที่ยว','Source des numéros · Police touristique thaïlandaise','Telefonnummern der thailändischen Touristenpolizei','号码来源 · 泰国旅游警察'],
  support:['Запросить помощь команды после обращения в экстренные службы','Contact our team after calling emergency services','ติดต่อทีมงานหลังจากแจ้งเหตุฉุกเฉิน','Contacter notre équipe après avoir appelé les secours','Nach dem Notruf unser Team kontaktieren','联系紧急服务后向平台求助'],
  full:['Все инструкции','All safety guides','ดูคำแนะนำทั้งหมด','Tous les conseils','Alle Hinweise','全部指南'],
  ambulance:['Скорая помощь','Ambulance','รถพยาบาล','Ambulance','Rettungsdienst','急救'],
  police:['Полиция','Police','ตำรวจ','Police','Polizei','报警'],
  tourist:['Туристическая полиция','Tourist police','ตำรวจท่องเที่ยว','Police touristique','Touristenpolizei','旅游警察'],
  fire:['Пожарные и спасатели','Fire and rescue','ดับเพลิง','Pompiers','Feuerwehr','消防救援'],
  border:['Иммиграционная служба','Immigration police','ตรวจคนเข้าเมือง','Immigration','Einwanderungsbehörde','移民局'],
}
export const emergencyPhones=[['1669','ambulance'],['191','police'],['1155','tourist'],['199','fire'],['1178','border']] as const
const topics=[
  {id:'medical',phone:'1669',terms:'больниц врач отравлен аллерг травм скорая авария дтп кровь плохо инсульт сердце ambulance doctor crash injury accident hospital krankenhaus accident hôpital 医院 车祸 โรงพยาบาล',
  name:['Срочная медицинская помощь и ДТП','Medical emergency or road crash','เหตุฉุกเฉินทางการแพทย์หรืออุบัติเหตุ','Urgence médicale ou accident','Medizinischer Notfall oder Unfall','医疗急救与交通事故'],
  body:['Позвоните 1669. Назовите место, ориентир и число пострадавших. Следуйте указаниям диспетчера. Свяжитесь со страховой, когда это будет безопасно.','Call 1669. Give your location, a landmark and the number of people injured. Follow the dispatcher’s instructions. Contact your insurer when safe.','โทร 1669 แจ้งสถานที่ จุดสังเกต และจำนวนผู้บาดเจ็บ ทำตามคำแนะนำของเจ้าหน้าที่ ติดต่อประกันเมื่อปลอดภัย','Appelez le 1669. Indiquez le lieu, un repère et le nombre de blessés. Suivez les consignes. Contactez votre assurance dès que possible sans risque.','1669 anrufen. Ort, markanten Punkt und Zahl der Verletzten nennen. Anweisungen befolgen. Versicherung kontaktieren, sobald es sicher ist.','拨打1669，说明位置、附近地标和受伤人数。按调度员指示行动，安全后联系保险公司。']},
  {id:'danger',phone:'191',terms:'199 угрожают угроз напад преслед насили ограб пожар опасност украли кража danger assault unsafe theft stolen vol gefahr hilfe 盗窃 อันตราย',
  name:['Угроза личной безопасности','Personal safety','ความปลอดภัยส่วนบุคคล','Sécurité personnelle','Persönliche Sicherheit','人身安全'],
  body:['Если можете безопасно уйти, перейдите в людное место. При угрозе звоните 191, при пожаре — 199. Сообщите адрес и что произошло.','Move to a public place if safe. Call 191 for danger or 199 for fire. Give the address and explain what happened.','ไปยังที่ที่มีคนหากปลอดภัย โทร 191 เมื่อมีภัย หรือ 199 เมื่อเกิดไฟไหม้ แจ้งที่อยู่และเหตุการณ์','Si possible, rejoignez un lieu fréquenté sans vous exposer. Danger immédiat, appelez le 191. Incendie, le 199. Indiquez où vous êtes et ce qui se passe.','Wenn gefahrlos möglich, einen belebten Ort aufsuchen. Bei Gefahr 191, bei Feuer 199 anrufen. Adresse und Vorfall nennen.','在安全的情况下前往人多的地方。遇到危险拨191，火灾拨199。告知地址和情况。']},
  {id:'immigration',phone:'1178',terms:'задержали пропускают границ аэропорт въезд иммиграц визу виза таможн пропускают паспортный fast track airport border passport entry visa einreise grenze frontière 入境 ตม.',
  name:['Аэропорт и паспортный контроль','Airport and border control','สนามบินและด่านตรวจคนเข้าเมือง','Aéroport et contrôle aux frontières','Flughafen und Einreise','机场与入境检查'],
  body:['Уточните причину задержки и попросите переводчика. По вопросам въезда звоните 1178. При необходимости попросите связаться с консульством. Fast Track не гарантирует въезд.','Ask for the reason for the delay and an interpreter. Call 1178 for immigration questions. Ask to contact your consulate if needed. Fast Track does not guarantee entry.','สอบถามสาเหตุที่ล่าช้าและขอล่าม โทร 1178 เรื่องการเข้าเมือง ขอติดต่อสถานกงสุลหากจำเป็น Fast Track ไม่รับประกันการเข้าประเทศ','Demandez la raison du retard et un interprète. Pour les formalités, appelez le 1178. Demandez à joindre votre consulat si nécessaire. Fast Track ne garantit pas l’entrée.','Nach dem Grund der Verzögerung und einem Dolmetscher fragen. Einreisefragen unter 1178. Bei Bedarf das Konsulat kontaktieren. Fast Track garantiert keine Einreise.','询问延误原因并要求口译。入境问题拨1178。必要时要求联系领事馆。快速通道不保证获准入境。']},
  {id:'legal',phone:'1155',terms:'юрист адвокат задержан полиц обман мошеннич паспорт потерял переводчик консул arrest lawyer police interpreter fraud lost passport avocat anwalt 律师 ทนาย',
  name:['Юридическая помощь и потеря документов','Legal help and lost documents','ความช่วยเหลือทางกฎหมายและเอกสารสูญหาย','Aide juridique et perte de documents','Rechtshilfe und Dokumentenverlust','法律帮助与证件遗失'],
  body:['Для помощи с переводом позвоните в туристическую полицию по номеру 1155. Попросите адвоката, если вас задержали. При потере паспорта обратитесь в полицию и своё консульство.','Call tourist police on 1155 for language assistance. If detained, ask for a lawyer. Report a lost passport to the police and your consulate.','โทร 1155 เพื่อขอความช่วยเหลือด้านภาษา หากถูกควบคุมตัวให้ขอทนาย หากหนังสือเดินทางหายให้แจ้งตำรวจและสถานกงสุล','Pour une aide linguistique, appelez la police touristique au 1155. En cas de détention, demandez un avocat. Signalez la perte de votre passeport à la police et au consulat.','Für Sprachhilfe die Touristenpolizei unter 1155 anrufen. Bei Festnahme um einen Anwalt bitten. Passverlust bei Polizei und Konsulat melden.','需要语言协助可拨打旅游警察热线1155。被拘留时要求联系律师。护照遗失请向警方和领事馆报失。']}
]
export function safetyCopy(locale:Locale,key:keyof typeof copy){return copy[key][safetyLocales.indexOf(locale)]}
export const safetyUrl=(lang:Locale)=>'/phuket/safety?lang='+lang

// Verified against the visible hotline and emergency directory on this page.
// Update timestamp only when all five services and numbers have been rechecked.
export const emergencyDirectory = {
  url:'https://www.touristpolice.go.th/en/main',
  checkedAt:'2026-12-14T12:40:27Z',
} as const
// Match explicit emergency terms independently of the marketplace and topic filters.
// Do not route a fire to the general police line or a medical emergency to the concierge.
const signals={
  ambulance:/ambulance|hospital|injur|accident|crash|doctor|heart attack|stroke|скорая|скорую|врач|больниц|травм|дтп|инсульт|инфаркт|кровотеч|urgences médicales|hôpital|krankenhaus|rettungsdienst|unfall|arzt|รถพยาบาล|โรงพยาบาล|อุบัติเหตุ|救护车|医院|急救|车祸/u,
  police:/danger|unsafe|assault|threat|police|polizei|gefahr|attaque|полици|опасност|угроз|напад|угрож|ตำรวจ|อันตราย|报警|危险/u,
  tourist:/tourist police|lost passport|passport lost|interpreter|переводчик|потер.*паспорт|паспорт.*потер|туристическ.*полиц|interprète|dolmetscher|touristenpolizei|police touristique|ตำรวจท่องเที่ยว|护照丢失|旅游警察/u,
  fire:/\b(?:fire|smoke|brand|feuer|feuerwehr|incendie|pompiers)\b|пожар|горит|дым|ไฟไหม้|ดับเพลิง|火灾|着火|消防/u,
  border:/immigration|border control|passport control|паспортн.*контрол|границ|иммиграц|einreise|frontière|ตรวจคนเข้าเมือง|入境/u,
}
export function emergencyMatches(query:string){
 const text=query.trim().toLowerCase().normalize('NFKC').slice(0,200)
 return emergencyPhones.filter(([number,key])=>text===number||signals[key].test(text))
}
export function UrgentCalls({query,locale}:{query:string;locale:Locale}){
 const matches=emergencyMatches(query)
 if(!matches.length)return null
 return <aside data-urgent-calls="" className="border border-danger/30 rounded-card p-3 text-danger bg-white space-y-2">
   <p role="status" className="font-semibold text-sm">{safetyCopy(locale,'urgent')}</p>
   <div className="flex flex-wrap gap-2">{matches.map(([number,key])=>
     <a key={number} href={'tel:'+number} className="inline-flex gap-2 items-center min-h-12 rounded-ctl text-white bg-danger px-3">
       <strong>{number}</strong>{safetyCopy(locale,key)}
     </a>)}</div>
 </aside>
}

export function EmergencySource({locale}:{locale:Locale}){
  const {url,checkedAt}=emergencyDirectory
  return <p className="text-xs text-muted leading-relaxed">
    <a className="underline" href={url} target="_blank" rel="noreferrer">{safetyCopy(locale,'source')}</a>
    {' · '}{safetyCopy(locale,'checked')} <time dateTime={checkedAt}>{new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeZone:'Asia/Bangkok'}).format(new Date(checkedAt))}</time>
  </p>
}
export function Safety({locale,compact=false}:{locale:Locale;compact?:boolean}){
  const [query,setQuery]=useState('')
  const i=safetyLocales.indexOf(locale)
  const t=(key:keyof typeof copy)=>safetyCopy(locale,key)
  const words=query.toLowerCase().trim().split(/[^\p{L}\p{N}]+/u).filter(w=>w.length>=3||/[\p{Script=Han}]/u.test(w))
  const matches=topics.filter(topic=>{
    const text=[topic.terms,topic.phone,topic.name[i],topic.body[i]].join(' ').toLowerCase()
    return words.some(word=>text.includes(word)||word.length>=4&&text.includes(word.slice(0,4)))
  })
  return <section className="text-left text-ink text-sm space-y-4 bg-white rounded-card p-4 border border-line">
    <p className="font-semibold text-danger">{t('urgent')}</p>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {emergencyPhones.map(([phone,key])=><a key={phone} href={'tel:'+phone} className="block p-2 bg-danger-50 text-danger rounded-ctl last:col-span-2 last:flex last:gap-3 last:items-center break-words">
        <strong className="text-xl block">{phone}</strong>{t(key)}
      </a>)}
    </div>
    <label className="block font-semibold">{t('find')}
      <input type="search" autoComplete="off" value={query} onChange={e=>setQuery(e.target.value)} placeholder={t('hint')}
        className="block w-full mt-2 min-h-12 rounded-ctl border border-line bg-mist px-3 text-base font-normal"/>
    </label>
    <UrgentCalls query={query} locale={locale}/>
    {words.length>0&&!matches.length&&!emergencyMatches(query).length&&<p role="status">{t('empty')}</p>}
    {(matches.length?matches:topics).map(topic=><article id={topic.id} key={topic.id} className="space-y-1">
      <h2 className="font-semibold text-base">{topic.name[i]} · <a className="underline text-danger" href={'tel:'+topic.phone}>{topic.phone}</a></h2>
      <p>{topic.body[i]}</p>
    </article>)}
    <EmergencySource locale={locale}/>
    <TeamContact locale={locale}/>
    <a href={'/?tab=situations&sit=emergency_24_7&dest=phuket&lang='+locale} className="block rounded-ctl bg-brand text-white font-semibold p-3">{t('support')} →</a>
    {compact&&<a className="block text-brand underline" href={safetyUrl(locale)}>{t('full')} →</a>}

  </section>
}
export function SafetyPage({locale}:{locale:Locale}){
  return <main className="mx-auto max-w-2xl p-4 space-y-4">
    <a href={'/?dest=phuket&lang='+locale} className="inline-block py-3 font-bold text-brand">← myUNO</a>
    <h1 className="text-2xl font-bold">{safetyCopy(locale,'title')} · {safetyCopy(locale,'place')}</h1>
    <Safety locale={locale}/>
  </main>
}
