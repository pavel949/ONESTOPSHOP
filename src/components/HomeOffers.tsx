import { thb } from '../domain/thb';
import {areaLabel} from '../domain/areaNames';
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
import {CardImage} from './CardImage'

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
 const title={ru:'Жильё на продажу',en:'Homes for sale',de:'Immobilien zum Kauf',fr:'Biens à vendre',th:'อสังหาริมทรัพย์สำหรับขาย',zh:'在售房产'}[locale]
 const link='min-h-11 inline-flex items-center gap-1 text-sm font-semibold text-ocean hover:text-brand hover:underline cursor-pointer'
 function move(direction:number){
   const el=rail.current
   if(el?.firstElementChild)el.scrollBy({left:direction*(el.firstElementChild.clientWidth+16)})
 }
 return <section data-home-homes="" aria-label={title} className="space-y-4">
  <div className="space-y-1">
   <div className="flex items-end gap-3 flex-wrap justify-between">
    <h2 className="text-section text-ink">{title}</h2>
    <button type="button" onClick={all} className={link}>{t('Все объекты','All properties')}<ChevronRight size={16}/></button>
   </div>
   <p className="text-sm text-muted">
    {t('Ориентировочные стартовые цены · Актуальное наличие юнитов подтверждает команда на Пхукете.', 'Indicative starting prices · Final unit availability confirmed by our Phuket team.')}
   </p>
  </div>
  <div className="flex items-center flex-wrap gap-x-4">
   <button type="button" className={link} onClick={()=>more('new-developments')}>{labels['new-developments']}</button>
   <button type="button" className={link} onClick={()=>more('resale')}>{locale==='ru'?'Вторичное жильё':labels.resale}</button>
   {cards.length+editorial.length+managed.length>3&&<div className="hidden md:flex ml-auto gap-2">
    {[-1,1].map(d=><button key={d} type="button" className="w-11 h-11 grid place-items-center rounded-full border border-line bg-field hover:border-ocean cursor-pointer" aria-label={d<0?t('Назад','Back'):t('Далее','Next')} onClick={()=>move(d)}>{d<0?<ChevronLeft className="size-4"/>:<ChevronRight className="size-4"/>}</button>)}
   </div>}
  </div>
  {cards.length+editorial.length+managed.length>0&&<div data-home-rail="sale" ref={rail} key={region} className="offer-strip">
   {editorial.map(r=><button type="button" key={r.key} className="home-development text-left flex flex-col h-full cursor-pointer" onClick={()=>contact?.openProject?.(r.id)}>
     <CardImage
       {...(r.image ? responsive(r.image, '(min-width: 1024px) 420px, 80vw') : { src: undefined })}
       alt={r.title}
       overlay={
         r.area ? (
           <span className="absolute top-2.5 left-2.5 rounded-full bg-field/95 px-2.5 py-1 text-xs font-semibold text-ink shadow-xs">
             {areaLabel(r.area,t)}
           </span>
         ) : undefined
       }
     />
     <span className="p-4 flex flex-col gap-2 grow w-full">
      <strong className="block text-base font-semibold text-ink leading-snug line-clamp-2">{r.title}</strong>
      {r.h&&<span className="development-copy">{locale==='ru'?r.h.description:r.h.en}</span>}
      <span className="mt-auto pt-3 border-t border-line-soft flex items-baseline justify-between gap-2 text-sm">
       <span className="text-xs font-medium text-muted">{labels['new-developments']}</span>
       <span className="text-xs font-semibold text-ocean whitespace-nowrap shrink-0">{t('Посмотреть проект','View project')} →</span>
      </span>
     </span>
   </button>)}
   {managed.map(s=><button data-offer-card="" type="button" key={s.id} className="text-left flex flex-col h-full cursor-pointer"
     onClick={()=>contact?.openBuyerProject?.(s.project)}>
     <CardImage
       {...(s.images[0]||s.home.images[0] ? responsive(s.images[0]||s.home.images[0], '(min-width: 1024px) 420px, 80vw') : { src: undefined })}
       alt={[s.home.name,s.label||t('Квартира','Apartment')].filter(Boolean).join(' · ')}
       overlay={
         <span className="absolute top-2.5 left-2.5 rounded-full bg-field/95 px-2.5 py-1 text-xs font-semibold text-ink shadow-xs">
           {areaLabel(s.home.area||'Bangtao',t)}
         </span>
       }
     />
     <span className="p-4 flex flex-col gap-2 w-full grow">
       <span className="space-y-1">
         <strong className="block text-base font-semibold text-ink line-clamp-2 leading-snug">{[s.home.name,s.label||t('Квартира','Apartment')].filter(Boolean).join(' · ')}</strong>
         <span className="block text-sm text-muted">{s.sqm&&s.sqm+t(' м² · ',' m² · ')}Leasehold{!s.label&&' · '+t('Фото комплекса','Project photo')}</span>
       </span>
       <span className="mt-auto pt-3 border-t border-line-soft flex items-baseline justify-between gap-2 text-sm tabular-nums">
         <span className="font-bold text-brand">{thb(s.salePriceTHB)}</span>
         <span className="text-xs font-semibold text-ocean whitespace-nowrap shrink-0">{t('К квартире','View')} →</span>
       </span>
     </span>
   </button>)}
   {cards.map(({p,lane,unit})=>{
     const photo=[...(p.galleryImages||[]),p.image].find(url=>/^(https:\/\/|\/(?!\/))/.test(url||''))
     return <button data-offer-card="" key={lane+p.id+':'+(unit?.unitId||'')} type="button" onClick={()=>open(p,lane,unit?.unitId)}
      className="text-left flex flex-col h-full cursor-pointer">
      <CardImage
        {...(photo ? responsive(photo, '(min-width: 1024px) 420px, 80vw') : { src: undefined })}
        alt={unit?unit.name:p.title}
        overlay={
          p.area ? (
            <span className="absolute top-2.5 left-2.5 rounded-full bg-field/95 px-2.5 py-1 text-xs font-semibold text-ink shadow-xs">
              {areaLabel(p.area,t)}
            </span>
          ) : undefined
        }
      />
      <span className="p-4 flex flex-col gap-2 w-full grow">
       <span className="space-y-1">
         <strong className="block text-base font-semibold text-ink line-clamp-2 break-words leading-snug">{unit?unit.name:p.title}</strong>
         {unit&&<span className="block text-sm text-muted line-clamp-1">{p.title}</span>}
         {Number(p.rating) > 0 && <span className="block text-xs font-semibold text-ink" data-offer-rating="">★ {Number(p.rating).toFixed(1)}</span>}
       </span>
       <span className="mt-auto pt-3 border-t border-line-soft flex items-baseline justify-between gap-2 text-sm tabular-nums">
         <span className="font-bold text-brand">{unit?formatPrice(unit.salePrice):t('От ','From ')+formatPrice(p.minSalePrice)}</span>
         <span className="text-xs font-semibold text-ocean whitespace-nowrap shrink-0">{t('Открыть','View project')} →</span>
       </span>
      </span>
     </button>
   })}
  </div>}
  {region==='phuket'&&<HomePurchase/>}
 </section>
}
