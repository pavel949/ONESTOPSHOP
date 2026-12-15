import React,{useRef,useState} from 'react'
import list from '../data/managedHomes.json'
import {homes} from '../data/bangGuide'
import {GuideRequest} from './BangGuide'
import {useLanguage,matchesBilingualQuery} from '../i18n'
import {areaKey} from '../domain/areaNames'

const features:Record<string,[string,string]>={
 wifi:['Wi-Fi','Wi-Fi'],tv:['Smart TV','Smart TV'],kitchen:['Оборудованная кухня','Equipped kitchen'],
 parking:['Парковка','Parking'],security:['Охрана','Security'],ac:['Кондиционер','Air conditioning'],
 dryer:['Стиральная машина с сушкой','Washer-dryer'],washer:['Стиральная машина','Washing machine'],
 coffee:['Кофемашина','Coffee machine'],toaster:['Тостер','Toaster'],desk:['Рабочее место','Workspace'],
 shuttle:['Шаттл до пляжа','Beach shuttle'],linen:['Еженедельная уборка со сменой белья','Weekly cleaning and linen change']
}
type Unit=typeof list[number]
export const managed=list.map(unit=>({...unit,item:homes.find(h=>h.id===unit.project)!}))
export function managedMatches(query:string,areas:string[],beds:number,guests:number){
 return managed.filter(u=>{
  const area=u.item.area||'Bangtao'
  const names=area==='Bangtao'?'Банг Тао Бангтао Bang Tao Bangtao Лагуна Laguna':'Nai Yang Най Янг'
  return (!areas.length||areas.some(a=>areaKey(a)===areaKey(area)))&&
   (!beds||(u.bedrooms??0)>=beds)&&(!u.capacity||u.capacity>=guests)&&
   (!query.trim()||matchesBilingualQuery([u.item.name,u.item.address,area,names,u.label,'Phuket Пхукет condo кондо апартаменты',u.id==='oceanstone'?'Ocean Stone':''].join(' '),query))
 })
}
const src=(i:number)=>'/bang/apartments/'+i+'.webp'

type Home=typeof managed[number]
export const apartmentUrl=(id:string)=>{
 const url=new URL(location.href)
 url.searchParams.set('tab','stays')
 url.searchParams.set('apt',id)
 return url.pathname+url.search
}
function navigate(e:React.MouseEvent<HTMLAnchorElement>){
 if(e.metaKey||e.ctrlKey||e.altKey||e.shiftKey||e.button!==0)return
 e.preventDefault()
 history.replaceState({...history.state,aptScroll:window.scrollY},'',location.href)
 history.pushState({...history.state,aptScroll:0,fromApartmentList:true},'',e.currentTarget.href)
 window.dispatchEvent(new Event('apartmentchange'))
 window.scrollTo(0,0)
}
function Photos({unit,large=false}:{unit:Home;large?:boolean}){
 const {t}=useLanguage()
 const [index,set]=useState(0)
 const full=useRef<HTMLDialogElement>(null)
 const start=useRef(0)
 const total=unit.images.length
 const move=(delta:number)=>set(i=>(i+delta+total)%total)
 const label=unit.item.name+' '+(unit.label||'90 m²')
 function view(expanded:boolean){
  return <div className={'relative overflow-hidden bg-mist '+(expanded?'h-full':'rounded-2xl aspect-[4/5] '+(large?'max-h-[70dvh] w-full':''))}
   onTouchStart={e=>start.current=e.touches[0].clientX}
   onTouchEnd={e=>{const dx=e.changedTouches[0].clientX-start.current;if(Math.abs(dx)>42)move(dx>0?-1:1)}}
   onKeyDown={e=>{if(e.key==='ArrowLeft')move(-1);if(e.key==='ArrowRight')move(1)}}>
    <img className={'h-full w-full '+(expanded||large?'object-contain':'object-cover')} loading={large?'eager':'lazy'} src={src(unit.images[index])} alt={label+' · '+(index+1)}/>
    {!expanded&&(large?<button type="button" aria-label={t('Развернуть фото','Expand photo')} className="absolute inset-0" onClick={()=>full.current?.showModal()}/>:<a className="absolute inset-0" href={typeof location==="undefined"?"?tab=stays&apt="+unit.id:apartmentUrl(unit.id)} onClick={navigate} aria-label={label}/>)}
    {[-1,1].map(n=><button key={n} type="button" className={'absolute top-1/2 -translate-y-1/2 bg-white/95 text-ink shadow rounded-full h-11 w-11 text-xl '+(n<0?'left-2':'right-2')} aria-label={n<0?t('Предыдущее фото','Previous photo'):t('Следующее фото','Next photo')} onClick={()=>move(n)}>{n<0?'‹':'›'}</button>)}
    <span aria-live="polite" className="absolute bottom-3 right-3 pointer-events-none bg-black/65 rounded-full px-3 py-1 text-white text-xs">{index+1} / {total}</span>
    {expanded&&<button type="button" className="absolute top-3 right-3 bg-white rounded-full px-4 min-h-11" onClick={()=>full.current?.close()}>{t('Закрыть','Close')} ×</button>}
  </div>
 }
 return <>{view(false)}{large&&<dialog className="m-auto w-[96vw] h-[94dvh] max-w-none max-h-none backdrop:bg-black/90" aria-label={label} ref={full}>{view(true)}</dialog>}</>
}
export function ManagedHomes({project,units=managed}:{project?:string;units?:Home[]}){
 const {t}=useLanguage()
 const rows=project?units.filter(u=>u.project===project):units
 const title=(u:typeof managed[number])=>[u.item.name,u.label].filter(Boolean).join(' · ')
 const details=(u:Unit)=>[
  u.sqm&&u.sqm+t(' м²',' m²'),u.bedrooms&&t('Спальни: ','Bedrooms: ')+u.bedrooms,
  u.bathrooms&&t('Санузлы: ','Bathrooms: ')+u.bathrooms,u.floor&&t('Этаж ','Floor ')+u.floor,
  u.capacity?t('Гостей до ','Up to ')+u.capacity+t('',' guests'):t('Вместимость уточним','Capacity on request')
 ].filter(Boolean).join(' · ')

 if(!rows.length)return null
 return <section className="my-6 space-y-3 min-w-0">
  <h2 className="font-semibold text-xl">{t('Апартаменты по запросу','Apartments on request')} · {rows.length}</h2>
  <p className="text-sm">{t('Цена по запросу. Наша команда на Пхукете проверит даты и условия проживания.','Price on request. Our Phuket team will check dates and stay terms.')}</p>
  <div className={'grid gap-x-4 gap-y-7 sm:grid-cols-2 '+(project?'':'lg:grid-cols-3 xl:grid-cols-4')}>
   {rows.map(u=><article key={u.id} className="min-w-0">
    <Photos unit={u}/>
    <a className="block pt-3 space-y-1" href={typeof location==="undefined"?"?tab=stays&apt="+u.id:apartmentUrl(u.id)} onClick={navigate}>
     <strong>{title(u)}</strong>
     <p className="text-sm text-muted">{u.item.area} · {details(u)}</p>
     <p className="font-semibold text-brand py-2">{t('Посмотреть квартиру','View apartment')} →</p>
    </a>
   </article>)}
  </div>
 </section>
}
export function ApartmentPage({chosen,back,openProject}:{chosen:Home;back:()=>void;openProject:()=>void}){
 const {t}=useLanguage()
 const [inView,setInView]=useState(false)
 const form=useRef<HTMLElement>(null)
 React.useEffect(()=>{
  if(!form.current||typeof IntersectionObserver==='undefined')return
  const observer=new IntersectionObserver(([entry])=>setInView(entry.isIntersecting),{rootMargin:'-120px 0px -140px'})
  observer.observe(form.current)
  return ()=>observer.disconnect()
 },[])
 const title=(u:typeof managed[number])=>[u.item.name,u.label].filter(Boolean).join(' · ')
 const details=(u:Unit)=>[
  u.sqm&&u.sqm+t(' м²',' m²'),u.bedrooms&&t('Спальни: ','Bedrooms: ')+u.bedrooms,
  u.bathrooms&&t('Санузлы: ','Bathrooms: ')+u.bathrooms,u.floor&&t('Этаж ','Floor ')+u.floor,
  u.capacity?t('Гостей до ','Up to ')+u.capacity+t('',' guests'):t('Вместимость уточним','Capacity on request')
 ].filter(Boolean).join(' · ')

 const also=managed.filter(u=>u.project===chosen.project&&u.id!==chosen.id)
 return <article className="space-y-4 pb-32">
  <button type="button" className="min-h-11 text-brand" onClick={back}>← {t('Назад','Back')}</button>
  <h1 className="font-semibold text-2xl md:text-4xl">{title(chosen)}</h1>
  <p>{chosen.item.address}</p>
  <div className="grid lg:grid-cols-[minmax(0,1fr)_370px] gap-6 items-start">
   <div className="space-y-4 min-w-0">
    <Photos unit={chosen} large/>
    <p className="font-semibold">{details(chosen)}</p>
    {chosen.bedding?<p>{t('Кровать','Bed')} {chosen.bedding[0]}{typeof chosen.bedding[0]==='number'&&t(' см',' cm')}{chosen.id==='oceanstone'&&t(', две кровати по 120 см',', two 120 cm beds')} · {t('Диван','Sofa')}{chosen.bedding[1]?' '+chosen.bedding[1]+t(' см',' cm'):t(' раскладной',' bed')}</p>:<p>{t('Гостиная с кухней и обеденной зоной, спальная зона и ванная комната. Площадь и спальные места уточним.','Living area with kitchen and dining space, sleeping area and bathroom. Contact us for size and sleeping arrangements.')}</p>}
    {chosen.beach&&<p>{t('До пляжа около ','Beach approximately ')}{chosen.beach}{t(' м',' m away')}</p>}
    <ul className="flex flex-wrap gap-2">{chosen.features?.map(f=><li key={f} className="rounded-xl bg-mist py-1 px-2 text-sm">{t(...features[f])}</li>)}</ul>

    <section className="rounded-2xl p-5 bg-mist space-y-2">
     <h2 className="font-semibold">{t('Мы управляем этой квартирой','Managed by our local team')}</h2>
     <p>{t('Команда на Пхукете уточнит стоимость, условия отмены и заезда. В запросе можно указать, нужен ли трансфер или дополнительная уборка.','Our Phuket team will verify the rate, cancellation and arrival terms. Ask about airport pickup or extra cleaning in your request.')}</p>
    </section>
    <h2 className="text-xl font-semibold">{t('О комплексе','About the residence')}</h2>
    <p>{t(chosen.item.description,chosen.item.en)}</p>
    <button className="w-full text-left space-y-3 text-brand font-semibold" type="button" onClick={openProject}>
     <span className="grid grid-cols-3 gap-2">{chosen.item.images.slice(0,3).map(url=><img className="aspect-[4/5] w-full object-cover rounded-xl" src={url} key={url} alt="" loading="lazy"/>)}</span>
     <span>{t('Все фото и удобства комплекса','All residence photos and amenities')} →</span>
    </button>
   </div>
   <aside ref={form} className="lg:sticky lg:top-28 space-y-3 rounded-2xl border border-line p-4 scroll-mt-32">
    <h2 className="text-xl font-semibold">{t('Запросить доступность и цену','Request availability and price')}</h2>
    <p className="text-sm">{t('Оплата не требуется. Даты остаются открытыми до подтверждения.','No payment required. Dates are not held until confirmation.')}</p>
    <GuideRequest item={chosen.item} intent="rent" unitName={chosen.label||'Ocean Stone · 90 m²'} capacity={chosen.capacity??undefined}/>
   </aside>
  </div>
  {also.length>0&&<ManagedHomes project={chosen.project} units={also}/>}
  {!inView&&<div className="lg:hidden fixed inset-x-0 z-30 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] bg-white border-t border-line p-2 flex items-center justify-between gap-2">
   <span className="text-sm font-semibold">{t('Цена по запросу','Price on request')}</span>
   <button type="button" className="min-h-11 px-3 rounded-xl bg-brand text-white font-semibold text-sm" onClick={()=>{form.current?.scrollIntoView({block:'start'})}}>{t('Запросить даты','Check dates')}</button>
  </div>}
 </article>
}
