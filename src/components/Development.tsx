import { tripDateLabel } from '../domain/tripContinuity'
import { thb } from '../domain/thb';
import {DevelopmentOffers} from './DevelopmentOffers'
import {BuyerService} from './BrokerRequest'
import {CatalogState} from '../domain/catalogState'
import {GuideContact} from './GuideContact'
import React,{useContext} from 'react'
import {developmentCosts,sourceReview} from '../domain/developmentCosts'
import {useCurrency} from '../currency'
import {useState} from 'react'
import type {BangCard} from '../data/bangTypes'
import {useLanguage} from '../i18n'
import {buildAdminWhatsAppUrl,buildAdminMailtoUrl} from '../utils/contactRouting'

const file=(id:string)=>'https://drive.google.com/file/d/'+id+'/view'
const link='inline-flex items-center min-h-11 px-3 rounded-ctl text-brand border border-line bg-white font-semibold hover:bg-mist'
const chip=link+' aria-pressed:bg-brand aria-pressed:text-white'
const box='rounded-card border border-line p-4 space-y-3 min-w-0'
const heading='text-lg font-semibold'
export function Development({item,onChoice:notify,offers}:{item:BangCard;offers?:React.ReactNode;onChoice?:(s:string)=>void}){
 const [choice,setChoice]=useState('')
 const linked=useContext(GuideContact)?.linkedProject?.(item.id)
 const propertyId=linked?.propertyId??item.id
 const catalog=useContext(CatalogState)
 const onChoice=(s:string)=>{setChoice(s);notify?.(s)}
 const {locale,t}=useLanguage()
 const kit=item.development!
 const blocks=[...new Set(kit.plans.map(p=>p.block))]
 const [block,select]=useState(blocks[0])
 const [beds,filter]=useState(0)
 const plans=kit.plans.filter(p=>p.block===block&&(!beds||p.bedrooms===beds))
 const [id,show]=useState('')
 const plan=plans.find(p=>p.id===id)||plans[0]
 const money=(value:number)=>Number.isFinite(value)&&value>=0?thb(value):t('Уточнить','On request')
 const area=t('м²','m²')
 const docs=kit.docs
 const ru=locale==='ru'
 const {currency,ratesPerUsd,formatPrice}=useCurrency()
 const [stockBlock,setStockBlock]=useState(blocks[0])
 const [stockBeds,setStockBeds]=useState(0)
 const listed=kit.units.filter(u=>u.code.startsWith(stockBlock+'-')&&(!stockBeds||u.beds===stockBeds))
 const [code,setCode]=useState(kit.units[0]?.code)
 const [furnished,furnish]=useState(false)
 const [house,include]=useState(false)
 const chooseUnit=(value:string)=>{
   const unit=kit.units.find(u=>u.code===value)
   if(!unit)return
   setCode(value)
   setStockBlock(value.split('-')[0])
   setStockBeds(0)
   onChoice?.([unit.code,unit.sqm+' '+area,money(unit.price),kit.asOf].join(' · '))
 }
 const cost=developmentCosts(kit,code,furnished,house)
 const name=(s:string)=>s.replace(/(\d) Bedroom/,(_,n)=>n+' '+(n==='1'?t('спальня','bedroom'):t('спальни','bedrooms'))+' ·').replace('Standard',t('стандарт','Standard')).replace('Garden',t('с садом','Garden')).replace('Pool',t('с бассейном','Pool')).replace('End Corner',t('угловая','End Corner')).replace('Special',t('особая','Special')).replace('Type',t('тип','Type'))
 const ask=(choice:string)=>buildAdminWhatsAppUrl(t('Здравствуйте. Прошу уточнить наличие и цену.','Hello! Please confirm availability and price.')+' '+item.name+' · '+choice)
 const resources=[
  [ru?docs.overviewRu:docs.overview,t('Обзор проекта','Project overview')],
  [docs.brochure,'Brochure · EN · 2026'],[docs.brochureRu,'Брошюра · RU · 2025'],
  [ru?docs.faqRu:docs.faq,'FAQ · 2025'],[docs.terms,t('Цены и график оплаты','Prices and payment schedule')],
  [docs.extended,t('Рассрочка','Extended payments')],[docs.packages,t('Комплектация · 2024','Packages · 2024')],
  [docs.andara,'Andara'],[docs.lkf,'Lan Kwai Fong'],[docs.wellness,'Sustainability & Wellness'],[docs.awards,t('Награды','Awards')]
 ]
 return <section className="space-y-4 text-sm min-w-0" data-development={item.id}>
  <div id="progress" className="grid grid-cols-2 gap-3 scroll-mt-36">
   {[[t('Очередь','Phase'),kit.phase],[t('Участок','Site'),kit.siteSqm.toLocaleString(locale)+' '+area],[t('Окончание строительства','Construction target'),new Date(kit.completionMonth+'-01T12:00:00').toLocaleDateString(locale,{month:'long',year:'numeric',calendar:'gregory'})],[t('Передача ключей','Target handover'),kit.handoverQuarter.replace(/(\d+)-Q(\d)/,ru?'$2 кв. $1':'Q$2 $1')]].map(([title,value])=><div key={title} className="bg-mist rounded-card p-3"><span className="block text-xs text-muted">{title}</span><strong>{value}</strong></div>)}
  </div>
  {item.sourceDefaults?.construction&&<a href={item.sourceDefaults.construction} className={link} target="_blank" rel="noreferrer">{t('Ход строительства','Construction progress')} ↗</a>}
  {!linked?.completed&&<a href="#broker" className={link}>{t('От застройщика','From developer')} · {t('Переуступки','Assignments')} ↓</a>}
  <div id="plans"  className={box+' scroll-mt-36'}>
   <h3 className={heading}>{t('Планировки','Floor plans')} · {kit.plans.length}</h3>
   <details><summary className="cursor-pointer text-brand py-2 font-semibold">{t('Генплан','Master plan')}</summary>
     <a href={kit.masterplan} target="_blank" rel="noreferrer"><img loading="lazy" className="w-full" src={kit.masterplan} alt={t('Генплан','Master plan')}/></a>
   </details>
   <div className="flex flex-wrap gap-2">{blocks.map(b=><button type="button" key={b} className={chip} aria-pressed={b===block} onClick={()=>{select(b);onChoice?.("");show('')}}>{t('Корпус','Block')} {b}</button>)}</div>
   <div className="flex items-center flex-wrap gap-2">{t('Спальни','Bedrooms')}{[0,1,2,3].map(n=><button type="button" key={n} className={chip+' min-w-11 justify-center'} aria-pressed={n===beds} onClick={()=>{filter(n);onChoice?.("");show('')}}>{n||t('Все','All')}</button>)}</div>
   {plan?<><select aria-label={t('Планировка','Layout')} className="w-full bg-mist rounded-ctl min-h-12 px-2 text-base" value={plan.id} onChange={e=>{
     show(e.target.value)
     const p=plans.find(x=>x.id===e.target.value)
     if(p)onChoice?.([block,name(p.name),p.area+' '+area].join(' · '))
   }}>
     {plans.map(p=><option key={p.id} value={p.id}>{p.area} {area} · {name(p.name)}</option>)}
   </select>
   <a href={file(plan.id)} target="_blank" rel="noreferrer" className="block text-brand"><img className="w-full rounded-card mb-2" loading="lazy" src={plan.image} alt={block+' · '+name(plan.name)+' · '+plan.area+' '+area}/>{t('Увеличить планировку','Enlarge floor plan')} · PDF ↗</a>
   <div className="flex flex-wrap gap-2">
    <a className={link} href={file(docs[block])} target="_blank" rel="noreferrer">{t('Этажи корпуса','Floor maps')} {block} ↗</a>
    <a className={link} href={ask(block+' · '+plan.name+' · '+plan.area+' m²')} target="_blank" rel="noreferrer">{t('Уточнить цену','Check price')} · WhatsApp</a>
   </div></>:<p>{t('Выберите другой корпус','Select another building')}</p>}
  </div>
  <div className={box+' scroll-mt-36'} id="prices">
   <h3 className={heading}>{t('Цены застройщика','Developer prices')}</h3>
   <p>{t('Прайс от','Price sheet dated')} {tripDateLabel(kit.asOf,locale)} · {t('Условия от','Terms dated')} {tripDateLabel(kit.termsDate,locale)}. {t('Площадь может включать террасу или сад.','Areas may include terraces or gardens.')}</p>
   <p className="text-muted">{t('Примеры из прайса не подтверждают наличие. Запросите актуальную цену, статус квартиры и доступную форму собственности.', 'Price examples do not guarantee availability. Request the current quote, unit status and ownership options.')}</p>
   {sourceReview(kit.asOf)!=='dated'&&<p className="text-ochre">{t('Прайс требует повторной сверки.','This price sheet needs a fresh review.')}</p>}
   {kit.ranges.map(({beds:n,low,high,price})=><div key={n} className="flex flex-wrap justify-between gap-2 border-t border-line pt-3"><span>{n} {n===1?t('спальня','bedroom'):t('спальни','bedrooms')} · {low}–{high} {area}</span><strong>{t('от ','from ')}{money(price)}</strong></div>)}
   <details><summary className="cursor-pointer py-3 font-semibold text-brand">{t('Примеры квартир и стоимость комплектации','Sample homes and package costs')}</summary>
   <p>{t('Выдержка из прайса. Наличие и условия уточняйте перед покупкой. Мебель и предметы обихода указаны отдельно.','Price snapshot. Verify current availability and terms before purchase. Furniture and housewares are priced separately.')} · {kit.asOf}</p>
   <div className="flex flex-wrap gap-2 my-3">{blocks.map(b=><button type="button" key={b} className={chip} aria-pressed={stockBlock===b} onClick={()=>setStockBlock(b)}>{t('Корпус','Block')} {b} · {kit.units.filter(u=>u.code.startsWith(b+'-')).length}</button>)}</div>
   <div className="flex flex-wrap items-center gap-2">{t('Спальни','Bedrooms')}{[0,1,2,3].map(n=><button key={n} type="button" className={chip} aria-pressed={n===stockBeds} onClick={()=>setStockBeds(n)}>{n||t('Все','All')}</button>)}</div>
   {!listed.length&&<p className="p-3">{t('Выберите другой корпус','Select another building')}</p>}
   {listed.map(u=><div key={u.code}><a key={u.code} className="block py-3 border-b border-line" href={ask(u.code)} target="_blank" rel="noreferrer">
    <strong>{u.code} · {u.beds} {u.beds===1?t('спальня','bedroom'):t('спальни','bedrooms')} · {u.sqm} {area} · {money(u.price)}</strong>
    <span className="block">{t('Мебель','Furniture')} {money(u.furniture)} · {t('Предметы обихода','Housewares')} {money(u.houseware)}</span>
    <span className="text-brand">{t('Уточнить наличие и цену','Check availability and price')} · WhatsApp ↗</span></a>
    <button type="button" className={link} onClick={e=>{
      chooseUnit(u.code)
      const calc=e.currentTarget.closest('details')?.nextElementSibling
      if(calc instanceof HTMLDetailsElement){calc.open=true;calc.scrollIntoView({block:'start'})}
    }}>{t('Рассчитать бюджет покупки','Estimate purchase costs')}</button>
   </div>)}</details>
   {!cost&&<p>{t('Нет подтверждённых данных для расчёта. Запросите смету.', 'Budget details are incomplete. Request a quote.')}</p>}
   {cost&&<details className="scroll-mt-36 bg-mist rounded-card p-3">
    <summary className="font-semibold cursor-pointer py-2">{t('Рассчитать бюджет покупки','Estimate purchase costs')}</summary>
    <select aria-label={t('Квартира','Unit')} className="w-full rounded-ctl p-3 bg-white my-2" value={code} onChange={e=>chooseUnit(e.target.value)}>
     {kit.units.map(u=><option key={u.code} value={u.code}>{u.code} · {u.sqm} {area} · {money(u.price)}</option>)}
    </select>
    {kit.units.filter(u=>u.code===code).map(u=><p key={u.code} className="font-semibold">{money(Math.round(u.price/u.sqm))} / {area}</p>)}
    <label className="flex items-center gap-2 min-h-11"><input type="checkbox" checked={furnished} onChange={e=>furnish(e.target.checked)}/>{t('Мебель','Furniture')}</label>
    <label className="flex items-center gap-2 min-h-11"><input type="checkbox" checked={house} onChange={e=>include(e.target.checked)}/>{t('Предметы обихода','Housewares')}</label>
    <dl>{[[t('Комплектация','Packages'),cost.extras],[t('Резервный фонд','Sinking fund'),cost.fund],[t('Содержание за год','Annual maintenance'),cost.annual]].map(([title,val])=><div key={title} className="flex flex-wrap gap-2 justify-between py-2"><dt>{title}</dt><dd>{money(Number(val))}</dd></div>)}</dl>
    <output data-budget="" className="block text-xl font-semibold text-brand">{money(cost.total)}{currency!=='THB'&&ratesPerUsd.THB>0&&<small className="block">≈ {formatPrice(cost.total/ratesPerUsd.THB)}</small>}</output>
    <p className="mt-2">{t('Оценка без налогов и регистрации. Резерв уже включён.','Estimate excluding tax and registration. Reservation included.')}</p>
    <p className="mt-2">{t('Платежи после резерва','Payments after reservation')} · {cost.afterReservation.map(money).join(' → ')}</p>
    <a href={ask(code)} target="_blank" rel="noreferrer" className={link+' mt-3'}>{t('Уточнить цену','Check price')} · WhatsApp</a>
   </details>}
   <a className={link} href={kit.pricing} target="_blank" rel="noreferrer">{t('Прайс застройщика','Developer price list')} ↗</a>
  </div>
  <div id="broker" className="scroll-mt-36 space-y-4">
    {offers??(!linked?.completed&&<DevelopmentOffers title={item.name} propertyId={propertyId} selection={choice} verified={catalog==='ready'&&!linked}/>)}
    <BuyerService title={item.name} propertyId={propertyId} selection={choice} website={item.sourceDefaults?.website} salesKit={item.sourceDefaults?.salesKit}/>
  </div>
  <details className={box+" scroll-mt-36"} id="terms"><summary className="cursor-pointer py-2 font-semibold">{t('Как купить · Оплата и расходы','Buying process · Payments and fees')}</summary>
   <p>{kit.tenures.join(' / ')} · {t('Проверьте доступность иностранной квоты для конкретной квартиры.','Check the foreign ownership quota for the chosen home.')}</p>
   <p>{t('Резерв','Reservation')} · {money(kit.reservationTHB)}. {t('Сумма входит в первый взнос.','Included in the first instalment.')}</p>
   <ol className="space-y-2">{kit.paymentSchedule.map((share,i)=><li key={i} className="flex gap-3"><strong className="text-brand">{share}%</strong>{[t('При подписании договора','On signing'),t('Через 90 дней после первого взноса','90 days after first payment'),t('По завершении основных строительных работ','On main construction completion'),t('После осмотра, при передаче ключей и регистрации','At handover and registration after inspection')][i]}</li>)}</ol>
   {kit.extendedLeaseSchedule&&<p><strong>Leasehold · {kit.extendedLeaseSchedule.join('% / ')}%</strong><br/>{t('Отдельная программа рассрочки для ограниченного числа квартир. Первые четыре платежа — договор, 90 дней, кровля и завершение строительства. Остальные — при передаче ключей и через 6, 12 и 24 месяца. Уточните доступность программы и применимый график в договоре.','Limited extended plan. First four payments at signing, after 90 days, roof completion and construction completion. Remaining payments at handover and after 6, 12 and 24 months. Confirm eligibility and the contractual schedule.')}</p>}
   <p>FAQ · {kit.feesDate}<br/>{t('Содержание в месяц за м², оплата ежегодно','Monthly maintenance per m², billed annually')} · {money(kit.maintenanceTHBPerSqmMonth)}<br/>{t('Резервный фонд разово за м²','One-time sinking fund per m²')} · {money(kit.sinkingFundTHBPerSqm)}</p>
   <p>EIA · {kit.eia}<br/>{t('Разрешение на строительство','Building permit')} · {kit.permit}<br/>{t('Парковочных мест','Parking spaces')} · {kit.parking}+</p>
   <a className={link} href={file(docs.terms)} target="_blank" rel="noreferrer">{t('График застройщика','Developer schedule')} ↗</a>
  </details>
  <div className={box+' scroll-mt-36'} id="media">
   <h3 className={heading}>{t('Виртуальные туры','Virtual tours')} · 360°</h3>
   <div className="grid grid-cols-2 gap-2">{kit.interiors.map((src,i)=><img key={src} src={src} loading="lazy" className="rounded-card w-full aspect-[3/2] object-cover" alt={item.name+' · '+t('Интерьер','Interior')+' '+(i+1)}/>)}</div>
   <div className="flex flex-wrap gap-2">{kit.tours.map(v=><a key={v.url} href={v.url} target="_blank" rel="noreferrer" className={link}>{name(v.name)} ↗</a>)}</div>
   <h4 className="font-semibold">{t('Видеообзоры квартир','Video walkthroughs')}</h4>
   <div className="flex flex-wrap gap-2">{kit.videos.map(v=><a key={v.id} href={file(v.id)} target="_blank" rel="noreferrer" className={link}>▷ {v.name}</a>)}</div>
  </div>
  <details id="documents" className={box+' scroll-mt-36'}><summary className="cursor-pointer font-semibold py-2">{t('Документы застройщика','Developer documents')}</summary>
   <div className="flex flex-wrap gap-2">{resources.map(([key,label])=><a key={key} href={file(key)} target="_blank" rel="noreferrer" className={link}>{label} ↗</a>)}</div>
  </details>
 </section>
}

export function DevelopmentContact({item,selection}:{item:BangCard;selection?:string}){
 const {t}=useLanguage()
 const message=t('Здравствуйте. Хочу уточнить цены и записаться на консультацию или просмотр.','Hello! Please confirm prices and arrange a consultation or viewing.')+' '+item.name+(selection?' · '+selection:'')
 return <div className="space-y-3">
  <h2 className={heading}>{t('Консультация и просмотр','Consultation and viewing')}</h2>
  {selection&&<p aria-live="polite" className="text-sm text-brand">{selection}</p>}
  <div className="flex flex-wrap gap-2"><a className={chip+' grow justify-center'} href={buildAdminWhatsAppUrl(message)} target="_blank" rel="noreferrer">WhatsApp</a><a className={link+' grow justify-center'} href={buildAdminMailtoUrl(item.name,message)}>{t('Написать на почту','Email us')}</a></div>
 </div>
}

/** Phones only: a new-build page is long, and the way to ask about it must not scroll away. */
export function DevelopmentBar({item,selection}:{item:BangCard;selection?:string}){
 const {t}=useLanguage()
 const kit=item.development
 if(!kit)return null
 const prices=kit.ranges.map(r=>r.price)
 return <div data-development-bar="" data-bottom-bar="" className="lg:hidden fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-2 border-t border-line bg-white px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgba(20,23,26,0.08)]">
  <span className="min-w-0 text-sm"><span className="block truncate text-muted">{selection||item.name}</span>{prices.length>0&&<strong className="tabular-nums">{t('от ','from ')}{thb(Math.min(...prices))}</strong>}</span>
  <a className="inline-flex min-h-12 shrink-0 items-center rounded-ctl bg-brand px-4 text-sm font-semibold text-white" target="_blank" rel="noopener noreferrer"
   href={buildAdminWhatsAppUrl(t('Здравствуйте. Прошу уточнить наличие и цену.','Hello! Please confirm availability and price.')+' '+item.name+(selection?' · '+selection:''))}>{t('Уточнить цену','Check price')}</a>
 </div>
}

export function DevelopmentSummary({item}:{item:BangCard}) {
 const {t,locale}=useLanguage()
 const {currency,ratesPerUsd,formatPrice}=useCurrency()
 const kit=item.development
 if(!kit?.ranges.length)return null
 const min=Math.min(...kit.ranges.map(r=>r.price))
 const span=(values:number[])=>[...new Set([Math.min(...values),Math.max(...values)])].join('–')
 return <dl className="grid grid-cols-2 lg:grid-cols-4 gap-4 p-4 rounded-card bg-mist text-sm">
   <div><dt>{t('По прайсу от','Indicative price from')}</dt>
     <dd className="text-brand font-semibold text-lg">{thb(min)}</dd>
     {currency!=='THB'&&ratesPerUsd.THB>0&&<dd>≈ {formatPrice(min/ratesPerUsd.THB)}</dd>}
   </div>
   <div><dt>{t('Спальни','Bedrooms')}</dt><dd className="text-lg font-semibold">{span(kit.ranges.map(r=>r.beds))}</dd></div>
   <div><dt>{t('Площадь','Unit area')}</dt><dd className="text-lg font-semibold">{span(kit.ranges.flatMap(r=>[r.low,r.high]))} {t('м²','m²')}</dd></div>
   <div><dt>{t('Цены застройщика','Developer prices')}</dt><dd className="font-semibold text-lg">{tripDateLabel(kit.asOf,locale)}</dd></div>
 </dl>
}
