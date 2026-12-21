import { responsive } from '../utils/responsiveImage';
import {ArrowRight, Heart} from 'lucide-react'
import { StayHost } from './StayHost'
import {useStock,StockPrice} from './StockStore'
import {stayTotal,type Stock} from '../domain/managedStock'
import {StayDates} from './ResortListing'
import {ResidenceCounts,useResidenceInventory} from './ResidenceCounts'
import React,{useRef,useState} from 'react'
import {homes} from '../data/bangGuide'
import { managed, configuredHomes } from '../domain/configuredHomes'
export { managed, configuredHomes }
import {GuideRequest} from './BangGuide'
import {OwnHere} from './OwnHere'
import {useLanguage,matchesBilingualQuery} from '../i18n'
import {areaKey} from '../domain/areaNames'

const features:Record<string,[string,string]>={
 wifi:['Wi-Fi','Wi-Fi'],tv:['Smart TV','Smart TV'],kitchen:['Оборудованная кухня','Equipped kitchen'],
 parking:['Парковка','Parking'],security:['Охрана','Security'],ac:['Кондиционер','Air conditioning'],
 dryer:['Стиральная машина с сушкой','Washer-dryer'],washer:['Стиральная машина','Washing machine'],
 coffee:['Кофемашина','Coffee machine'],toaster:['Тостер','Toaster'],desk:['Рабочее место','Workspace'],
 shuttle:['Шаттл до пляжа','Beach shuttle'],linen:['Еженедельная уборка со сменой белья','Weekly cleaning and linen change']
}
type Unit=(typeof managed)[number]
export function managedMatches(query:string,areas:string[],beds:number,guests:number,units=managed){
 return units.filter(u=>{
  const area=u.item.area||'Bangtao'
  const names=area==='Bangtao'?'Банг Тао Бангтао Bang Tao Bangtao Лагуна Laguna':'Nai Yang Най Янг'
  return (!areas.length||areas.some(a=>areaKey(a)===areaKey(area)))&&
   (!beds||(u.bedrooms??0)>=beds)&&(!u.capacity||u.capacity>=guests)&&
   (!query.trim()||matchesBilingualQuery([u.item.name,u.item.address,area,names,u.label, u.id,
   u.project.includes('legendary')?'Тайтл Легендари Леджендари':u.project.includes('heritage')?'Тайтл Херитейдж Херитаж':u.project.includes('serenity')?'Тайтл Серенити':u.id==='oceanstone'?'Оушен Стоун':'Бейс Чернгталай','Phuket Пхукет condo кондо апартаменты',u.id==='oceanstone'?'Ocean Stone':''].join(' '),query))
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
 const id=new URL(e.currentTarget.href).searchParams.get('apt')!
 history.pushState({...history.state,aptScroll:0,fromApartmentList:true},'',apartmentUrl(id))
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
  return <div className={'relative overflow-hidden '+(expanded?'h-full bg-black':'bg-mist rounded-card aspect-[4/3] w-full '+(large?'max-h-[70dvh]':''))}
   onTouchStart={e=>start.current=e.touches[0].clientX}
   onTouchEnd={e=>{if(!large&&e.currentTarget.closest('[data-residence-rail]'))return;const dx=e.changedTouches[0].clientX-start.current;if(Math.abs(dx)>42)move(dx>0?-1:1)}}
   onKeyDown={e=>{if(e.key==='ArrowLeft')move(-1);if(e.key==='ArrowRight')move(1)}}>
    <img className={'h-full w-full '+(expanded?'object-contain':'object-cover')} loading={large?'eager':'lazy'} src={src(unit.images[index])} alt={label+' · '+(index+1)}/>
    {!expanded&&(large?<button type="button" aria-label={t('Развернуть фото','Expand photo')} className="absolute inset-0" onClick={()=>full.current?.showModal()}/>:<a className="absolute inset-0" href={typeof location==="undefined"?"?tab=stays&apt="+unit.id:apartmentUrl(unit.id)} onClick={navigate} aria-label={label}/>)}
    {[-1,1].map(n=><button key={n} type="button" className={'absolute top-1/2 -translate-y-1/2 bg-white/95 text-ink shadow rounded-full h-11 w-11 text-xl '+(n<0?'left-2':'right-2')} aria-label={n<0?t('Предыдущее фото','Previous photo'):t('Следующее фото','Next photo')} onClick={()=>move(n)}>{n<0?'‹':'›'}</button>)}
    <span aria-live="polite" className="absolute bottom-3 right-3 pointer-events-none bg-black/65 rounded-full px-3 py-1 text-white text-xs">{index+1} / {total}</span>
    {expanded&&<button type="button" className="absolute top-3 right-3 bg-white rounded-full px-4 min-h-11" onClick={()=>full.current?.close()}>{t('Закрыть','Close')} ×</button>}
  </div>
 }
 return <>{view(false)}{large&&<dialog className="m-auto w-[96vw] h-[94dvh] max-w-none max-h-none backdrop:bg-black/90" aria-label={label} ref={full}>{view(true)}</dialog>}</>
}
export function groupHomes(rows:Home[]){
 const groups=new Map<string,Home[]>()
 for(const row of rows){
  if(!groups.has(row.project)) groups.set(row.project,[])
  groups.get(row.project)!.push(row)
 }
 return [...groups.values()].sort((a,b)=>b.length-a.length)
}

function Rail({children,label,compact=false}:{children:React.ReactNode;label:string;compact?:boolean}){
 const {t}=useLanguage()
 const track=useRef<HTMLDivElement>(null)
 const [edges,set]=useState([false,false])
 React.useEffect(()=>{
  const el=track.current!
  const measure=()=>set([el.scrollLeft>2,el.scrollWidth-el.clientWidth-el.scrollLeft>2])
  const observer=new ResizeObserver(measure)
  observer.observe(el)
  el.addEventListener('scroll',measure)
  measure()
  return ()=>{observer.disconnect();el.removeEventListener('scroll',measure)}
 },[children])
 return <div className="relative min-w-0">
  <div data-residence-rail="" ref={track} aria-label={label} role="region" tabIndex={0}
   className={'grid grid-flow-col gap-4 overflow-x-auto snap-x snap-mandatory pb-3 overscroll-x-contain '+(compact?'auto-cols-[46%] sm:auto-cols-[30%] lg:auto-cols-[21%]':'auto-cols-[86%] sm:auto-cols-[46%] lg:auto-cols-[31%] xl:auto-cols-[24%]')}>
   {children}
  </div>
  {edges.map((visible,i)=>visible&&<button key={i} type="button" aria-label={label+' · '+(i?t('Дальше','Next'):t('Назад','Previous'))}
   onClick={()=>{const el=track.current!;el.scrollBy({left:(i?1:-1)*(el.firstElementChild!.clientWidth+16),behavior:'smooth'})}}
   className={'hidden sm:block absolute top-1/4 rounded-full shadow-md border border-line bg-white text-brand size-11 text-xl '+(i?'right-1':'left-1')}>{i?'→':'←'}</button>)}
 </div>
}

function PurchaseLink({unit}:{unit:Home}){
 const {locale,t}=useLanguage()
 const sale=useResidenceInventory(unit.project).sales.find(s=>s.id===unit.id)
 if(!sale)return null
 return <a className="inline-flex min-h-11 items-center text-sm font-semibold text-brand underline" href={'/?lang='+locale+'&tab=investments&inv=directory&project='+unit.project+'#managed-sale'}>
  {t('Также продаётся','Also for sale')} · {t('Лизхолд','Leasehold')} · {sale.salePriceTHB.toLocaleString(locale)} ฿ →
 </a>
}

export function ManagedHomeCard({unit:u,saved=false,onToggleSave}:{unit:Home;key?:string;saved?:boolean;onToggleSave?:(id:string)=>void}){
 const {t}=useLanguage()
 const title=[u.item.name,u.label].filter(Boolean).join(' · ')
 const details=[
  u.bedrooms===1?t('1 спальня','1 bedroom'):u.bedrooms?u.bedrooms+t(' спальни',' bedrooms'):undefined,
  u.capacity?t('До ','Up to ')+u.capacity+t(' гост.',' guests'):undefined,
  u.sqm&&u.sqm+t(' м²',' m²'),
 ].filter(Boolean).join(' · ')
 return <article data-offer-card="" className="group relative flex flex-col rounded-card bg-white border border-line shadow-[0_2px_12px_rgba(20,23,26,0.04)] hover:shadow-[0_12px_28px_rgba(20,23,26,0.09)] hover:border-brand/40 overflow-hidden transition-all min-w-0 snap-start">
   {onToggleSave && (
     <button
       type="button"
       aria-pressed={saved}
       aria-label={saved ? t('Убрать из избранного', 'Remove from saved homes') : t('Добавить в избранное', 'Save home')}
       onClick={(e) => {
         e.stopPropagation();
         onToggleSave(u.project);
       }}
       className="absolute top-3 right-3 z-10 min-w-11 min-h-11 rounded-full bg-white/92 hover:bg-white grid place-items-center shadow-xs cursor-pointer transition-transform active:scale-95"
     >
       <Heart className={`w-4 h-4 ${saved ? 'fill-danger text-danger' : 'text-ink hover:text-danger'}`} strokeWidth={1.75} />
     </button>
   )}
   <Photos unit={u}/>
   <a className="flex-1 flex flex-col justify-between gap-2 p-4" href={typeof location==="undefined"?"?tab=stays&apt="+u.id:apartmentUrl(u.id)} onClick={navigate}>
    <span className="space-y-1">
      <span className="block text-xs font-medium text-muted">{u.item.area} · {t('Кондо','Condo')}</span>
      <strong className="block text-base sm:text-lg font-semibold text-ink group-hover:text-brand transition-colors">{title}</strong>
      {details && <span className="block text-xs sm:text-sm text-muted tabular-nums">{details}</span>}
      <StayHost compact/>
      <StockPrice id={u.id}/>
    </span>
    <span className="pt-2 border-t border-line/70 flex items-center justify-between gap-2 text-xs sm:text-sm font-semibold text-brand">
      <span>{t('Проверить даты', 'Check dates')}</span>
      <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
    </span>
   </a>
   <div className="px-4 pb-2 empty:hidden"><PurchaseLink unit={u}/></div>
  </article>
}

export function ManagedHomes({project,units=managed,open,flat=false,savedIds=[],onToggleSave,skipSectionHeader=false}:{project?:string;units?:Home[];open?:(id:string)=>void;flat?:boolean;savedIds?:string[];onToggleSave?:(id:string)=>void;skipSectionHeader?:boolean}){
 const {t}=useLanguage()
 const stock=useStock()
 const dates=React.useContext(StayDates)
 const rows=(units===managed?configuredHomes(stock):units).filter(u=>(!project||u.project===project)&&(!dates||stayTotal(stock,u.id,dates.from,dates.until)!==-1))
 const title=(u:typeof managed[number])=>[u.item.name,u.label].filter(Boolean).join(' · ')
 const details=(u:Unit)=>[
  u.sqm&&u.sqm+t(' м²',' m²'),u.bedrooms&&t('Спальни: ','Bedrooms: ')+u.bedrooms,
  u.bathrooms&&t('Санузлы: ','Bathrooms: ')+u.bathrooms,u.floor&&t('Этаж ','Floor ')+u.floor,
  u.capacity?t('Гостей до ','Up to ')+u.capacity+t(' гостей',' guests'):t('Вместимость уточним','Capacity on request')
 ].filter(Boolean).join(' · ')

 if(!rows.length)return null
 const cards=(items:Home[])=>items.map(u=><article key={u.id} className="min-w-0 snap-start">
    <Photos unit={u}/>
    <a className="block pt-3 space-y-1" href={typeof location==="undefined"?"?tab=stays&apt="+u.id:apartmentUrl(u.id)} onClick={navigate}>
     <strong>{title(u)}</strong>
     <p className="text-sm text-muted">{u.item.area} · {details(u)}</p>
     <StayHost compact/>
     <StockPrice id={u.id}/>
     <p className="font-semibold text-brand py-2">{t('Посмотреть квартиру','View apartment')} →</p>
    </a>
    <PurchaseLink unit={u}/>
   </article>)
 const groups=groupHomes(rows)
 const grid=(items:Home[])=><div className="grid gap-x-4 gap-y-7 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{cards(items)}</div>
 return <section className="my-6 space-y-4 min-w-0">
  {open&&!flat&&groups.length>1&&<>
    <h2 className="text-xl font-semibold">{t('Комплексы с квартирами','Residences with apartments')}</h2>
    <Rail compact label={t('Выбрать комплекс','Choose a residence')}>
     {groups.map(([u])=><button type="button" key={u.project} onClick={()=>open(u.project)} className="text-left snap-start self-start group">
       <img loading="lazy" className="aspect-[3/2] w-full rounded-card object-cover group-hover:brightness-90" {...responsive(u.item.images[0], '(min-width: 1024px) 320px, 70vw')} alt=""/>
       <strong className="block mt-2 text-sm">{u.item.name} →</strong>
       <span className="text-sm text-muted">{u.item.area}</span>
       <ResidenceCounts id={u.project}/>
     </button>)}
    </Rail>
  </>}
  <h2 className="font-semibold text-xl">{t('Апартаменты по запросу','Apartments on request')} · {rows.length}</h2>
  <p className="text-sm">{dates&&rows.some(u=>(stayTotal(stock,u.id,dates.from,dates.until)??0)>0)?t('Цены указаны за весь срок. Команда на Пхукете подтвердит доступность.','Prices cover the entire stay. Our Phuket team will confirm availability.'):t('Цена по запросу. Наша команда на Пхукете проверит даты и условия проживания.','Price on request. Our Phuket team will check dates and stay terms.')}</p>
  {open&&!flat?groups.map(items=>{
    const {item,project:id}=items[0]
    return <section key={id} className="space-y-3 pt-4 border-t border-line">
      <h3><button type="button" className="font-semibold text-lg text-left text-brand hover:underline min-h-11" onClick={()=>open(id)}>{item.name} →</button></h3>
      <ResidenceCounts id={id}/>
      <p className="text-sm text-muted">{item.area} · {t('Под нашим управлением','Managed by our team')} · {items.length}</p>
      {items.length>1?<Rail label={item.name}>{cards(items)}</Rail>:grid(items)}
      <button type="button" className="rounded-ctl border border-line px-4 min-h-11 font-semibold text-brand hover:bg-mist" onClick={()=>open(id)}>{t('Все квартиры комплекса','All apartments in this residence')} →</button>
    </section>
  }):grid(rows)}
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
  u.capacity?t('Гостей до ','Up to ')+u.capacity+t(' гостей',' guests'):t('Вместимость уточним','Capacity on request')
 ].filter(Boolean).join(' · ')

 const stock=useStock()
 const copy=stock[chosen.id]?.profile
 const also=configuredHomes(stock).filter(u=>u.project===chosen.project&&u.id!==chosen.id)
 return <article className="space-y-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pb-8">
  <button type="button" className="min-h-11 text-brand" onClick={back}>← {t('Назад','Back')}</button>
  <h1 className="font-semibold text-2xl md:text-4xl">{title(chosen)}</h1>
  <p>{chosen.item.address}</p>
  <PurchaseLink unit={chosen}/>
  <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_370px] gap-6 items-start">
   <div className="space-y-4 min-w-0">
    <Photos unit={chosen} large/>
    {copy&&<p className="whitespace-pre-line break-words">{t(copy.ru||copy.en||"",copy.en||copy.ru||"")}</p>}
    <p className="font-semibold">{details(chosen)}</p>
    {chosen.bedding?<p>{t('Кровать','Bed')} {chosen.bedding[0]}{typeof chosen.bedding[0]==='number'&&t(' см',' cm')}{chosen.id==='oceanstone'&&t(', две кровати по 120 см',', two 120 cm beds')} · {t('Диван','Sofa')}{chosen.bedding[1]?' '+chosen.bedding[1]+t(' см',' cm'):t(' раскладной',' bed')}</p>:<p>{t('Гостиная с кухней и обеденной зоной, спальная зона и ванная комната. Площадь и спальные места уточним.','Living area with kitchen and dining space, sleeping area and bathroom. Contact us for size and sleeping arrangements.')}</p>}
    {chosen.beach&&<p>{t('До пляжа около ','Beach approximately ')}{chosen.beach}{t(' м',' m away')}</p>}
    <ul className="flex flex-wrap gap-2">{chosen.features?.map(f=><li key={f} className="rounded-ctl bg-mist py-1 px-2 text-sm">{t(...features[f])}</li>)}</ul>

    <section className="rounded-card p-5 bg-mist space-y-2">
     <h2 className="font-semibold">{t('Мы управляем этой квартирой','Managed by our local team')}</h2>
     <p>{t('Команда на Пхукете уточнит стоимость, условия отмены и заезда. В запросе можно указать, нужен ли трансфер или дополнительная уборка.','Our Phuket team will verify the rate, cancellation and arrival terms. Ask about airport pickup or extra cleaning in your request.')}</p>
    </section>
    <h2 className="text-xl font-semibold">{t('О комплексе','About the residence')}</h2>
    <p>{t(chosen.item.description,chosen.item.en)}</p>
    <button className="w-full text-left space-y-3 text-brand font-semibold" type="button" onClick={openProject}>
     <span className="grid grid-cols-3 gap-2">{chosen.item.images.slice(0,3).map(url=><img className="aspect-[4/5] w-full object-cover rounded-card" {...responsive(url, '(min-width: 1024px) 15vw, 33vw')} key={url} alt="" loading="lazy"/>)}</span>
     <span>{t('Все фото и удобства комплекса','All residence photos and amenities')} →</span>
    </button>
    <OwnHere project={chosen.project} name={chosen.item.name} unitName={chosen.label||undefined}/>
   </div>
   <aside ref={form} className="min-w-0 lg:sticky lg:top-28 lg:max-h-[calc(100dvh-8rem)] lg:overflow-y-auto space-y-3 rounded-card border border-line p-3 sm:p-4 scroll-mt-32">
    <h2 className="text-xl font-semibold">{t('Запросить доступность и цену','Request availability and price')}</h2>
    <StayHost compact/>
    <p className="text-sm">{t('Оплата не требуется. Даты остаются открытыми до подтверждения.','No payment required. Dates are not held until confirmation.')}</p>
    <GuideRequest stockId={chosen.id} item={chosen.item} intent="rent" unitName={chosen.label||'Ocean Stone · 90 m²'} capacity={chosen.capacity??undefined}/>
   </aside>
  </div>
  {also.length>0&&<ManagedHomes project={chosen.project} units={also}/>}
  {!inView&&<div className="lg:hidden fixed inset-x-0 bottom-0 z-30 bg-white border-t border-line px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgba(20,23,26,0.08)] flex items-center justify-between gap-2">
   <span className="text-sm font-semibold"><StockPrice id={chosen.id}/></span>
   <button type="button" className="min-h-12 px-4 rounded-ctl bg-brand text-white font-semibold text-sm" onClick={()=>{form.current?.scrollIntoView({block:'start'})}}>{t('Запросить даты','Check dates')}</button>
  </div>}
 </article>
}
