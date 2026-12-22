import { responsive } from '../utils/responsiveImage';
import {availableResales} from '../domain/managedResales'
import {useProjects} from './ProjectDirectory'
import {GuideContact} from './GuideContact'
import {saleSlice} from '../domain/projectShowcase'
import {useLanguage} from '../i18n'
import {useCurrency} from '../currency'
import {saleCards,type HomeLane} from '../domain/homeOffers'
import type {PropertyComplex} from '../types'
import {ChevronLeft,ChevronRight} from 'lucide-react'
import {useContext,useRef} from 'react'
import {CatalogState} from '../domain/catalogState'
import {HomePurchase} from './HomePurchase'

export function HomeOffers({projects,region,open,more,all}:{projects:PropertyComplex[];region:string;open:(p:PropertyComplex,lane:HomeLane,unitId?:string)=>void;more:(lane:HomeLane|'assignments')=>void;all:()=>void}){
 const {t,locale}=useLanguage()
 const {formatPrice}=useCurrency()
 const ready=useContext(CatalogState)==='ready'
 const directory=useProjects(region,projects)
 const contact=useContext(GuideContact)
 const published=directory.filter(r=>r.visible&&r.offPlan)
 const byId=new Map<string,import("../domain/projectShowcase").ProjectRow>(directory.map(r=>[r.key,r] as const))
 const inventory=projects.flatMap(p=>{
   const row=byId.get(p.id)
   if(row&&!row.visible)return []
   const resale=saleSlice(p,'buy_resale',row?.setting)
   const primary=row?.offPlan?saleSlice(p,'buy_new',row.setting):undefined
   return [primary,resale].filter((x):x is NonNullable<typeof x>=>!!x)
 })
 const cards=ready?saleCards(inventory,region):[]
 const managed=region==='phuket'&&contact?.openBuyerProject?availableResales(directory)
   .filter(s=>!directory.some(r=>r.id===s.project&&!r.visible)):[]
 const editorial=contact?.openProject?published.filter(r=>!cards.some(c=>c.p.id===r.key&&c.lane==='new-developments')):[]

 const rail=useRef<HTMLDivElement>(null)
 const labels={'new-developments':t('Новостройки','New developments'),resale:t('Вторичное жильё','Secondary market')}
 const title={ru:'Покупка жилья',en:'Buy a home',de:'Immobilien kaufen',fr:'Acheter un logement',th:'ซื้อบ้าน',zh:'购房'}[locale]
 const link='min-h-11 text-sm font-semibold text-brand hover:underline'
 function move(direction:number){
   const el=rail.current
   if(el?.firstElementChild)el.scrollBy({left:direction*(el.firstElementChild.clientWidth+14)})
 }
 return <section data-home-homes="" aria-label={title}>
  <div className="flex items-center gap-2 flex-wrap justify-between">
   <h2 className="text-section">{title}</h2>
   <button type="button" onClick={all} className={link+' inline-flex items-center'}>{t('Все объекты','All properties')}<ChevronRight size={16}/></button>
  </div>
  <div className="flex items-center flex-wrap gap-x-4 mb-2">
   <button type="button" className={link} onClick={()=>more('new-developments')}>{labels['new-developments']}</button>
   <button type="button" className={link} onClick={()=>more('resale')}>{locale==='ru'?'Вторичное жильё':labels.resale}</button>
   {cards.length+editorial.length+managed.length>3&&<div className="hidden md:flex ml-auto gap-2">
    {[-1,1].map(d=><button key={d} type="button" className="w-11 h-11 grid place-items-center rounded-full border border-line" aria-label={d<0?t('Назад','Back'):t('Далее','Next')} onClick={()=>move(d)}>{d<0?<ChevronLeft/>:<ChevronRight/>}</button>)}
   </div>}
  </div>
  {cards.length+editorial.length+managed.length>0&&<div data-home-rail="sale" ref={rail} key={region} className="offer-strip">
   {editorial.map(r=><button type="button" key={r.key} className="home-development text-left" onClick={()=>contact?.openProject?.(r.id)}>
     {r.image&&<img loading="lazy" {...responsive(r.image, '(min-width: 1024px) 420px, 80vw')} alt=""/>}
     <span className="block p-3">
      <span className="block text-xs text-brand font-semibold">{labels['new-developments']} · {r.area}</span>
      <strong className="block">{r.title}</strong>
      {r.h&&<span className="development-copy">{locale==='ru'?r.h.description:r.h.en}</span>}
      <span className="text-sm text-brand">{t('Посмотреть проект','Explore project')} →</span>
     </span>
   </button>)}
   {managed.map(s=><button data-offer-card="" type="button" key={s.id} className="snap-start shrink-0 w-[84%] sm:w-[calc((100%-12px)/2)] md:w-[calc((100%-24px)/3)] only:w-full text-left border border-line rounded-ctl overflow-hidden flex flex-col hover:bg-mist"
     onClick={()=>contact?.openBuyerProject?.(s.project)}>
     {(s.images[0]||s.home.images[0])&&<img loading="lazy" {...responsive(s.images[0]||s.home.images[0], '(min-width: 1024px) 420px, 80vw')} alt="" className="w-full aspect-[16/10] object-cover"/>}
     <span className="p-3 flex flex-col gap-1 w-full grow">
       <span className="text-xs text-brand font-semibold">{labels.resale} · {s.home.area||'Bangtao'}</span>
       <strong className="text-sm md:text-base line-clamp-2">{[s.home.name,s.label||t('Квартира','Apartment')].filter(Boolean).join(' · ')}</strong>
       <span className="text-xs text-muted">{s.sqm&&s.sqm+' m² · '}Leasehold{!s.label&&' · '+t('Фото комплекса','Project photo')}</span>
       <span className="mt-auto pt-1 flex items-center justify-between gap-2 text-brand text-sm font-bold tabular-nums">
         <span>{s.salePriceTHB.toLocaleString(locale)} THB</span>
         <span className="text-xs font-semibold">{t('К квартире','View')} →</span>
       </span>
     </span>
   </button>)}
   {cards.map(({p,lane,unit})=>{
     const photo=[...(p.galleryImages||[]),p.image].find(url=>/^(https:\/\/|\/(?!\/))/.test(url||''))
     return <button data-offer-card="" key={lane+p.id+':'+(unit?.unitId||'')} type="button" onClick={()=>open(p,lane,unit?.unitId)}
      className="snap-start shrink-0 w-[84%] sm:w-[calc((100%-12px)/2)] md:w-[calc((100%-24px)/3)] only:w-full text-left border border-line rounded-ctl overflow-hidden flex flex-col hover:bg-mist">
      {photo&&<img {...responsive(photo, '(min-width: 1024px) 420px, 80vw')} loading="lazy" alt="" className="w-full aspect-[16/10] object-cover"/>}
      <span className="p-3 flex flex-col gap-1 w-full grow">
       <span className="text-xs text-brand font-semibold">{labels[lane]} · {p.area}</span>
       {Number(p.rating) > 0 && <span className="text-xs font-semibold text-ink" data-offer-rating="">★ {Number(p.rating).toFixed(1)}</span>}
       <strong className="text-sm md:text-base line-clamp-2 break-words">{unit?unit.name:p.title}</strong>{unit&&<span className="text-xs text-muted line-clamp-2">{p.title}</span>}
       <span className="mt-auto text-brand text-sm font-bold tabular-nums">{unit?formatPrice(unit.salePrice):t('от ','from ')+formatPrice(p.minSalePrice)}</span>
      </span>
     </button>
   })}
  </div>}
  {region==='phuket'&&<HomePurchase/>}
 </section>
}
