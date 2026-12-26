import {heroDestinations,heroDestinationUrl} from '../domain/heroDestinations'
import {niches} from '../domain/marketHubs'
import React from 'react'
import {BookOpen,ChevronRight,Compass,House,KeyRound,LifeBuoy,Search,BriefcaseBusiness,X} from 'lucide-react'
import {useLanguage} from '../i18n'
import type {HeroSearchPayload} from './FirstScreenConcierge'

type Mode=HeroSearchPayload['marketMode']
const icons={all:Search,rent:House,buy:KeyRound,services:BriefcaseBusiness,experiences:Compass,situations:LifeBuoy}
export function SearchCategories({destination,modes,current,choose,close,magazine,recent,clear,repeat}:{
 destination?:string; modes:{id:Mode;label:string}[];current:Mode;choose:(v:Mode)=>void;close:()=>void;magazine:string;
 recent:string[];clear:()=>void;repeat:(v:string)=>void
}){
 const {t,lang}=useLanguage()
 const [text,edit]=React.useState('')
 const matches=text.trim()?heroDestinations(text,t):niches.filter(n=>['events','tours','yachts','transfers','car-rental','flowers'].includes(n[1]))
 const dialog=React.useRef<HTMLDialogElement>(null)
 React.useEffect(()=>{
  const el=dialog.current!
  el.showModal()
  return ()=>el.close()
 },[])
 const hints={
  all:t('Искать сразу во всех разделах','Search across marketplaces'),
  rent:t('Квартиры, виллы, отели и комплексы','Condos, villas, hotels and resorts'),
  experiences:t('Афиша, экскурсии, яхты, рестораны, шоу и спа','Events, tours, yachts, dining, shows and spa'),
  services:t('Трансферы, авто, цветы и бытовые услуги','Transfers, vehicles, flowers and home care'),
  buy:t('Новостройки и вторичное жильё','New developments and resale homes'),
  situations:t('Что делать: визы, жильё, школы, здоровье','What to do: visas, homes, schools, health')
 }
 return <dialog ref={dialog} className="search-categories" aria-labelledby="category-title" onCancel={close} onClick={e=>{if(e.target===dialog.current)close()}}>
 <div className="min-h-full bg-white px-4 pb-6">
 <header className="flex items-center justify-between sticky top-0 bg-white py-2 border-b border-line">
 <h2 id="category-title" className="font-semibold text-lg min-w-0 break-words">{t('Где искать?','Where would you like to search?')}</h2>
 <button type="button" onClick={close} className="grid place-items-center size-11 shrink-0 rounded-full bg-mist" aria-label={t('Закрыть','Close')}><X size={19}/></button>
 </header>
 <form role="search" className="flex items-center rounded-ctl bg-mist px-3 gap-2 mt-2" onSubmit={e=>{e.preventDefault();if(text.trim().length>=2)repeat(text.trim())}}>
  <input type="search" minLength={2} required value={text} onChange={e=>edit(e.target.value)} aria-label={t('Поиск по всем разделам','Search across categories')} placeholder={t('Район, проект или услуга','Area, project or service')} className="min-w-0 flex-1 bg-transparent min-h-12 text-base"/>
  <button className="grid place-items-center size-11 text-brand" type="submit" aria-label={t('Искать','Search')}><Search size={20}/></button>
 </form>
 {destination&&matches.length>0&&<section className="py-3 border-b border-line">
 <h3 className="text-sm font-semibold mb-2">{text.trim()?t('Перейти в раздел','Open category'):t('Быстрый переход','Quick links')}</h3>
 <div className="flex gap-2 overflow-x-auto pb-1">{matches.map(n=><a key={n[1]} href={heroDestinationUrl(n,destination,lang)} className="inline-flex shrink-0 max-w-full break-words items-center gap-1 min-h-11 rounded-full border border-line px-3 text-sm font-semibold text-brand hover:bg-mist">{t(n[2],n[3])}<ChevronRight aria-hidden size={15} className="shrink-0"/></a>)}</div>
 </section>}
 {modes.map(({id,label})=>{
 const Icon=icons[id]
 return <button key={id} type="button" data-mode={id} aria-pressed={current===id} onClick={()=>choose(id)}
 className="flex items-center gap-3 text-left w-full rounded-ctl px-3 py-3 my-1 hover:bg-mist aria-pressed:bg-brand-50">
 <Icon className="text-brand shrink-0" size={21}/><span className="flex-1 min-w-0 break-words"><strong className="text-base font-semibold">{label}</strong><span className="block text-sm text-muted">{hints[id]}</span></span>
 <ChevronRight size={16}/></button>})}
 <a href={magazine} className="flex items-center gap-3 p-3 border-t border-line hover:bg-mist"><BookOpen className="text-brand" size={21}/><span className="flex-1 min-w-0 break-words"><strong>Lifestyle</strong><span className="block text-sm text-muted">{t('Журнал, гиды и подборки','Magazine, guides and local picks')}</span></span><ChevronRight size={16}/></a>
 {!!recent.length&&<div className="border-t border-line"><div className="flex items-center justify-between"><strong>{t('Недавние запросы','Recent searches')}</strong><button type="button" className="min-h-11 underline text-brand" onClick={clear}>{t('Очистить','Clear')}</button></div>
 {recent.map(q=><button type="button" className="min-h-11 block break-all text-left" key={q} onClick={()=>repeat(q)}>{q}</button>)}</div>}
 </div></dialog>
}
