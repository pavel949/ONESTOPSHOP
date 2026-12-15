import {Children,useRef,type ReactNode} from 'react'
import {ChevronLeft,ChevronRight} from 'lucide-react'
import {useLanguage} from '../i18n'
import {useProjects} from './ProjectDirectory'
import {configuredHomes} from './ManagedHomes'
import {useStock} from './StockStore'
import {commonAreas} from '../data/commonAreas'
import type {PropertyComplex} from '../types'

export function HomeRail({id,title,all,children}:{id:string;title:string;all?:()=>void;children:ReactNode}){
 const {t}=useLanguage()
 const rail=useRef<HTMLDivElement>(null)
 const count=Children.toArray(children).length
 if(!count)return null
 function move(dir:number){
   const el=rail.current
   if(el?.firstElementChild)el.scrollBy({left:dir*(el.firstElementChild.clientWidth+12)})
 }
 return <section className="min-w-0" aria-label={title} data-shelf={id}>
  <div className="flex items-center gap-2 mb-2">
   <h2 className="text-section flex-1">{title}</h2>
   {all&&<button className="text-brand text-sm font-semibold min-h-11 hover:underline" type="button" onClick={all}>{t('Все','All')} →</button>}
   {count>3&&[-1,1].map(d=><button key={d} type="button" className="hidden md:grid size-11 place-items-center border rounded-full text-brand" aria-label={d<0?t('Назад','Previous'):t('Далее','Next')} onClick={()=>move(d)}>{d<0?<ChevronLeft/>:<ChevronRight/>}</button>)}
  </div>
  <div data-home-rail={id} ref={rail} className="offer-strip">{children}</div>
 </section>
}
export function HomeRentals({projects,region,open,openApartment,all}:{projects:PropertyComplex[];region:string;open:(key:string)=>void;openApartment?:(id:string)=>void;all:()=>void}){
 const {t,locale}=useLanguage()
 const units=configuredHomes(useStock())
 const rows=useProjects(region,projects).filter(r=>r.visible&&r.setting.rent!==false&&(r.rent||r.rental||(region==='phuket'&&units.some(u=>u.project===r.id))))
 const groups=rows.map(r=>units.filter(u=>u.project===r.id))
 const featured=units.flatMap((_,i)=>groups.map(g=>g[i]).filter(Boolean)).slice(0,8)
 return <>
  <HomeRail id="rentals" title={t('Лучшие комплексы для аренды','Best rental projects')} all={all}>
   {rows.map((r,i)=>{
    const photo=commonAreas(r.id)[0]||(r.id==='layantara-villa-resort'?'/bang/layantara/hero.jpg':r.image)
    return <button type="button" key={r.key} onClick={()=>open(r.id)} className="text-left">
     {photo&&<img src={photo} loading="lazy" alt="" onError={e=>{e.currentTarget.hidden=true}}/>}
     <span className="block p-3"><strong className="block">{r.title}</strong>
      <span className="text-sm text-muted">{r.area} {groups[i].length?' · '+t('Квартир','Apartments')+' '+groups[i].length:r.id==='layantara-villa-resort'?t(' · 39 вилл',' · 39 villas'):''}</span>
     </span>
    </button>
   })}
  </HomeRail>
  <HomeRail id="apartments" title={t('Квартиры в аренду','Apartments for rent')}>
   {featured.map(u=><a key={u.id} href={'/?tab=stays&dest=phuket&lang='+locale+'&apt='+encodeURIComponent(u.id)} onClick={e=>{
    if(!openApartment||e.metaKey||e.ctrlKey||e.altKey||e.shiftKey||e.button!==0)return
    e.preventDefault()
    openApartment(u.id)
   }}>
    <img src={'/bang/apartments/'+u.images[0]+'.webp'} alt="" loading="lazy"/>
    <span className="block p-3"><strong className="block">{u.item.name} {u.label}</strong>
     <span className="text-sm text-muted">{[u.sqm&&u.sqm+t(' м²',' m²'),u.capacity&&t('Гостей до ','Up to ')+u.capacity+t('',' guests')].filter(Boolean).join(' · ')}</span>
     <span className="block text-sm font-semibold text-brand mt-1">{t('Проверить даты','Check dates')} →</span>
    </span>
   </a>)}
  </HomeRail>
 </>
}
