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
export function ManagedHomes({project,units=managed}:{project?:string;units?:typeof managed}){
 const {t}=useLanguage()
 const rows=project?units.filter(u=>u.project===project):units
 const [chosen,set]=useState<typeof managed[number]>()
 const [photo,show]=useState(0)
 const dialog=useRef<HTMLDialogElement>(null)
 const title=(u:typeof managed[number])=>[u.item.name,u.label].filter(Boolean).join(' · ')
 const details=(u:Unit)=>[
  u.sqm&&u.sqm+t(' м²',' m²'),u.bedrooms&&t('Спальни: ','Bedrooms: ')+u.bedrooms,
  u.bathrooms&&t('Санузлы: ','Bathrooms: ')+u.bathrooms,u.floor&&t('Этаж ','Floor ')+u.floor,
  u.capacity?t('Гостей до ','Up to ')+u.capacity+t('',' guests'):t('Вместимость уточним','Capacity on request')
 ].filter(Boolean).join(' · ')
 if(!rows.length)return null
 return <section className="min-w-0 my-6 space-y-3">
  <h2 className="text-xl font-semibold">{t('Апартаменты под нашим управлением','Apartments we manage')}</h2>
  <p className="text-sm">{t('Цена по запросу. Проверим свободные даты и пришлём условия до бронирования.','Price on request. We’ll check availability and send the terms before you book.')}</p>
  <div className="flex overflow-x-auto gap-4 snap-x pb-3">
   {rows.map(u=><button type="button" key={u.id} className="snap-start shrink-0 w-[85%] max-w-[19rem] flex flex-col text-left rounded-2xl overflow-hidden border border-line hover:border-brand" onClick={()=>{set(u);show(0);dialog.current?.showModal()}}>
    <img loading="lazy" className="w-full aspect-[4/3] object-cover" src={src(u.images[0])} alt={title(u)}/>
    <strong className="p-3 pb-1">{title(u)}</strong>
    <span className="px-3 text-sm mb-2">{details(u)}</span>
    <span className="p-3 mt-auto text-brand font-semibold">{t('Запросить доступность','Request availability')} →</span>
   </button>)}
  </div>
  <dialog ref={dialog} onClose={()=>set(undefined)} className="m-auto w-[95vw] max-w-xl max-h-[90dvh] overflow-auto rounded-2xl bg-white text-ink backdrop:bg-black/60">
   {chosen&&<div key={chosen.id} className="space-y-3 p-4 pt-0">
    <div className="sticky top-0 bg-white z-10 flex items-center justify-between gap-2 py-2"><h3 className="font-semibold">{title(chosen)}</h3><button type="button" className="min-h-11 px-2" onClick={()=>dialog.current?.close()}>{t('Закрыть','Close')} ×</button></div>
    <img className="w-full h-[38dvh] object-contain bg-mist rounded-xl" src={src(chosen.images[photo])} alt={title(chosen)+' · '+(photo+1)}/>
    <div className="flex items-center justify-between">
     <button className="min-h-11 px-3 border rounded-full" type="button" onClick={()=>show((photo+chosen.images.length-1)%chosen.images.length)}>← {t('Назад','Previous')}</button>
     <span aria-live="polite">{photo+1} / {chosen.images.length}</span>
     <button className="min-h-11 px-3 border rounded-full" type="button" onClick={()=>show((photo+1)%chosen.images.length)}>{t('Далее','Next')} →</button>
    </div>
    <p className="font-semibold">{details(chosen)}</p>
    {chosen.bedding?<p>{t('Кровать','Bed')} {chosen.bedding[0]}{typeof chosen.bedding[0]==='number'&&t(' см',' cm')}{chosen.id==='oceanstone'&&t(', две кровати по 120 см',', two 120 cm beds')} · {t('Диван','Sofa')}{chosen.bedding[1]?' '+chosen.bedding[1]+t(' см',' cm'):t(' раскладной',' bed')}</p>:<p>{t('Гостиная с кухней и обеденной зоной, спальная зона и ванная комната. Площадь и спальные места уточним.','Living area with kitchen and dining space, sleeping area and bathroom. Contact us for size and sleeping arrangements.')}</p>}
    {chosen.beach&&<p>{t('До пляжа около ','Beach approximately ')}{chosen.beach}{t(' м',' m away')}</p>}
    <ul className="flex flex-wrap gap-2">{chosen.features?.map(f=><li key={f} className="rounded-xl bg-mist py-1 px-2 text-sm">{t(...features[f])}</li>)}</ul>
    <p className="font-semibold">{t('Запросить доступность и цену','Request availability and price')}</p>
    <p className="text-sm">{t('Запрос не резервирует даты. Оплата не требуется.','No payment required. A request does not hold dates.')}</p>
    <GuideRequest item={chosen.item} intent="rent" unitName={chosen.label||'Ocean Stone · 90 m²'} capacity={chosen.capacity??undefined}/>
   </div>}
  </dialog>
 </section>
}
