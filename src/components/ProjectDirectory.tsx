import {availableResales} from '../domain/managedResales'
import {THB_PER_USD} from '../domain/seasonRules'
import {CatalogState} from '../domain/catalogState'
import {directoryRow,developerNames} from '../domain/directoryPresentation'
import {ResidenceCounts} from './ResidenceCounts'
import React,{useContext,useMemo,useEffect,useState} from 'react'
import {doc,onSnapshot,runTransaction,serverTimestamp} from 'firebase/firestore'
import {db} from '../firebase'
import {useLanguage} from '../i18n'
import {useCurrency} from '../currency'
import type {PropertyComplex,DeveloperProfile} from '../types'
import {showcase,type Placements,type Placement,type ProjectRow} from '../domain/projectShowcase'
import {GuideContact} from './GuideContact'
import {HomePurchase} from './HomePurchase'
import {buildAdminWhatsAppUrl} from '../utils/contactRouting'

export const Publications=React.createContext<{items:Placements;loaded:boolean;region:string}>({items:{},loaded:false,region:''})
export function usePublications(region:string){
 const [state,set]=useState({region:'',items:{} as Placements,loaded:false})
 useEffect(()=>onSnapshot(doc(db,'platformRegistries','projects_'+region),snap=>{
   set({region,items:snap.data()?.payload?.projects||{},loaded:!snap.metadata.fromCache})
 },()=>set({region,items:{},loaded:false})),[region])
 return state.region===region?state:{region,items:{},loaded:false}
}
export function useProjects(region:string,projects:PropertyComplex[]){
 const {items}=useContext(Publications)
 const contact=useContext(GuideContact)
 return useMemo(()=>showcase(region,projects,id=>contact?.linkedProject?.(id),items),[region,projects,contact,items])
}
const btn="min-h-11 px-3 py-2 rounded-xl border border-line text-sm font-semibold hover:bg-mist"
function Editor({row}:{key?:string;row:ProjectRow}){
 const {region,loaded}=useContext(Publications)
 const [value,set]=useState<Placement>(row.setting)
 const [pending,busy]=useState(false)
 const [message,report]=useState('')
 const {t}=useLanguage()
 const flags=[
  ['operating',t('Действующий комплекс','Operating'),true,row.operating],
  ['directory',t('Справочник','Directory'),true,row.visible],
  ['offPlan',t('Строящиеся проекты','Off-plan'),row.eligible,row.offPlan],
  ['rent',t('Рекомендуем для аренды','Featured rentals'),row.rentEligible,row.rent],
  ['featuredSale',t('Приоритет в продаже','Featured for sale'),row.eligible||!!row.p?.dealModes.some(m=>m.startsWith('buy_')),false]
 ] as const
 async function save(){
   busy(true)
   try{
     const id='projects_'+region
     await runTransaction(db,async tx=>{
       const ref=doc(db,'platformRegistries',id)
       const projects=(await tx.get(ref)).data()?.payload?.projects||{}
       if(JSON.stringify(projects[row.id]||{})!==JSON.stringify(row.setting))throw Error()
       tx.set(ref,{id,registryType:'taxonomies',payload:{projects:{...projects,[row.id]:{...value,offPlan:row.eligible&&(value.offPlan??row.offPlan),rent:row.rentEligible&&(value.rent??row.rent)}}},updatedAt:serverTimestamp()})
     })
     report(t('Сохранено','Saved'))
   }catch{report(t('Не удалось сохранить. Обновите данные и проверьте доступ.','Save failed. Refresh and check access.'))}finally{busy(false)}
 }
 return <div className="grid gap-2 p-3 bg-mist rounded-xl">
 <label>{t('Пляж','Beach')} <input className={btn} value={value.beach??row.beach} onChange={e=>set({...value,beach:e.target.value})}/></label>
 {flags.map(([key,label,allowed,fallback])=><label key={key}><input type="checkbox" disabled={!allowed} checked={allowed&&(value[key]??fallback)} onChange={e=>set({...value,[key]:e.target.checked})}/> {label}</label>)}
 <label>{t('Роль организации','Company role')} <select value={value.role??row.role} onChange={e=>set({...value,role:e.target.value as Placement['role']})}>
 {['developer','operator','brand','manager'].map((role,i)=><option key={role} value={role}>{t(['Застройщик','Оператор','Бренд','Управляющая компания'][i],role)}</option>)}</select></label>
 {row.p&&row.p.dealModes.filter(m=>m.startsWith('buy_')).length>1&&row.p.unitSummaries.filter(u=>u.salePrice>0).map(u=>
 <label key={u.unitId}>{u.name} <select value={value.saleKinds?.[u.unitId]||''} onChange={e=>set({...value,saleKinds:{...value.saleKinds,[u.unitId]:e.target.value}})}>
 <option value="">{t('Уточнить тип продажи','Unclassified')}</option>
 {row.p!.dealModes.filter(m=>m.startsWith('buy_')).map(m=><option key={m} value={m}>{m==='buy_new'?t('Первичная','Primary'):m==='buy_resale'?t('Вторичная','Secondary'):t('Переуступка','Assignment')}</option>)}</select></label>)}
 <button type="button" className={btn} disabled={pending||!loaded} onClick={save}>{t('Сохранить публикацию','Save publication')}</button>
 <p role="status">{loaded?message:t('Ожидание связи с базой','Waiting for server')}</p></div>
}
export function ProjectDirectory({rows,mode,open,admin=false,developers=[]}:{key?:string;rows:ProjectRow[];mode:'directory'|'new_builds'|'developers';open:(id:string)=>void;admin?:boolean;developers?:DeveloperProfile[]}){
 const {t}=useLanguage()
 const {formatPrice}=useCurrency()
 const {region}=useContext(Publications)
 const [query,search]=useState('')
 const [area,choose]=useState('')
 const [beach,coast]=useState('')
 const [stock,filter]=useState('')
 const [chosenCompany,select]=useState('')
 const [compare,mark]=useState<string[]>([])
 const [edit,manage]=useState(false)
 const ready=useContext(CatalogState)==='ready'
 const managed=mode==='new_builds'?[]:availableResales(rows)
 const display=rows.map(r=>{
   const item=directoryRow(r,ready)
   const prices=managed.filter(u=>r.h&&u.project===r.id).map(u=>u.salePriceTHB/THB_PER_USD)
   return prices.length?{...item,sale:true,salePrice:Math.min(item.salePrice||Infinity,...prices)}:item
 })
 const published=display.filter(r=>r.visible)
 const names=developerNames(published,developers)
 const companies=Array.from(names.keys())
 const name=(id:string)=>names.get(id)||''
 const company=names.has(chosenCompany)?chosenCompany:''
 const match=(v:string)=>v.toLowerCase().includes(query.trim().toLowerCase())
 const list=(admin&&edit?display:published).filter(r=>mode==='directory'||(mode==='new_builds'?r.offPlan:r.developerId===company))
 const results=list.filter(r=>(!beach||r.beach===beach)&&(!stock||r[stock as 'operating'|'eligible'|'sale'|'rental'|'assignment'])&&(!area||r.area===area)&&match([r.title,r.area,r.developer,r.p?.propertyCode].join(' '))).sort((a,b)=>Number(!!b.setting.featuredSale)-Number(!!a.setting.featuredSale))
 const selected=list.filter(r=>compare.includes(r.id))
 const grid=mode==='developers'&&!company
 const dev=developers.find(d=>d.id===company)
 function pick(id:string){select(id);search('');choose('');coast('');filter('');mark([])}
 return <section className="space-y-4">
 {company&&<><button type="button" className={btn} onClick={()=>pick('')}>← {t('Все застройщики','All developers')}</button>
 <h2 className="text-2xl font-semibold">{name(company)}</h2>
 <p>{dev?t(dev.trackRecordSummaryRu||dev.trackRecordSummary,dev.trackRecordSummary):list[0]?.h?.project?.developerDescriptionEn&&t(list[0].h.project.developerDescription,list[0].h.project.developerDescriptionEn)}</p>
 <a className="text-brand font-semibold" href={buildAdminWhatsAppUrl(t('Интересуют проекты компании ','I am interested in projects by ')+name(company))}>WhatsApp →</a></>}
 <div className="flex gap-2 flex-wrap">
 <input type="search" value={query} onChange={e=>search(e.target.value)} className="min-w-0 grow rounded-xl border bg-mist min-h-12 px-3" aria-label={t('Поиск','Search')} placeholder={grid?t('Название застройщика','Developer name'):t('Комплекс, район или застройщик','Project, area or developer')}/>
 {!grid&&<select className={btn} aria-label={t('Район','Area')} value={area} onChange={e=>choose(e.target.value)}><option value="">{t('Все районы','All areas')}</option>{[...new Set(list.map(r=>r.area).filter(Boolean))].map(a=><option key={a}>{a}</option>)}</select>}
 {!grid&&<>
 <select className={btn} aria-label={t('Пляж','Beach')} value={beach} onChange={e=>coast(e.target.value)}><option value="">{t('Все пляжи','All beaches')}</option>{[...new Set(list.map(r=>r.beach).filter(Boolean))].sort().map(a=><option key={a}>{a}</option>)}</select>
 <select className={btn} aria-label={t('Статус и предложения','Status and offers')} value={stock} onChange={e=>filter(e.target.value)}>
 <option value="">{t('Все статусы','All statuses')}</option><option value="operating">{t('Действует','Operating')}</option><option value="eligible">{t('Строится','Off-plan')}</option>
 <option value="rental">{t('Есть варианты аренды','Rental listings')}</option><option value="sale">{t('Есть в продаже','For sale')}</option><option value="assignment">{t('Переуступка','Assignment')}</option></select></>}
 {admin&&mode==='directory'&&<button type="button" className={btn} aria-pressed={edit} onClick={()=>manage(!edit)}>{edit?t('Закончить','Done'):t('Публикация и витрины','Manage publication')}</button>}
 </div>
 {grid?<div className="grid gap-4 md:grid-cols-3">
 {companies.filter(id=>match(name(id))).map(id=>{
 const portfolio=published.filter(r=>r.developerId===id)
 return <button type="button" data-offer-card="" key={id} className="text-left overflow-hidden" onClick={()=>pick(id)}>
 {portfolio[0].image&&<img alt="" src={portfolio[0].image} className="aspect-[16/9] object-cover w-full"/>}
 <span className="block p-4"><strong>{name(id)}</strong><span className="block mt-2">{t('Проекты','Projects')} · {portfolio.length}　{t('Строятся','Off-plan')} · {portfolio.filter(r=>r.offPlan).length}</span></span></button>})}
 {!companies.some(id=>match(name(id)))&&<p>{t('Застройщиков не найдено','No matching developers')}</p>}</div>:<>
 {selected.length>0&&<div className="overflow-x-auto"><table className="w-full text-sm text-left"><thead><tr>{['Проект','Район','Застройщик','Покупка от'].map((v,i)=><th key={v} className="p-2">{t(v,['Project','Area','Developer','Sale from'][i])}</th>)}</tr></thead><tbody>{selected.map(r=><tr key={r.id}>{[r.title,r.area,r.developer,r.salePrice?formatPrice(r.salePrice):'—'].map((v,i)=><td className="border-t p-2" key={i}>{v}</td>)}</tr>)}</tbody></table></div>}
 <p role="status">{t('Проекты','Projects')} · {results.length}</p>
 {!results.length&&<button type="button" className={btn} onClick={()=>{search('');choose('');coast('');filter('')}}>{t('Нет совпадений. Сбросить фильтры','No matches. Clear filters')}</button>}
 <div className={results.length===1?'':'grid sm:grid-cols-2 lg:grid-cols-3 gap-4'}>
 {results.map(r=><article data-offer-card="" key={r.id} className="overflow-hidden flex flex-col">
 <button type="button" className="text-left" onClick={()=>open(r.id)}>
 {r.image&&<img className={'object-cover w-full '+(results.length===1?'h-64 md:h-96':'aspect-[16/10]')} src={r.image} alt=""/>}
 <span className="block p-4 space-y-2"><span className="text-brand text-sm">{[r.area,r.beach].filter(Boolean).join(' · ')}{r.operating?' · '+t('Действует','Operating'):r.eligible?' · '+t('Строится','Off-plan'):r.completed?' · '+t('Сдан','Completed'):''}</span>
 <strong className="block text-xl">{r.title}</strong><span className="block">{r.developer}</span>
 <ResidenceCounts id={r.id}/>
 <span className="block text-sm">{[r.rental&&t('Аренда','Rent'),r.sale&&t('Продажа','Sale'),r.assignment&&t('Переуступка','Assignment')].filter(Boolean).join(' · ')||t('Наличие по запросу','Check availability')}</span>
 {r.p?.completionQuarter&&<span className="block">{r.p.completionQuarter}</span>}
 {!!r.salePrice&&<span className="block">{t('Покупка от ','Sale from ')}{formatPrice(r.salePrice)}</span>}
 {!!r.nightPrice&&<span className="block">{t('За ночь от ','Nightly from ')}{formatPrice(r.nightPrice)}</span>}</span></button>
 <div className="p-4 pt-0 mt-auto flex flex-wrap items-center gap-2">
 <button type="button" className={btn+' text-brand'} onClick={()=>open(r.id)}>{t('О проекте','Explore project')} →</button>
 <label><input type="checkbox" checked={compare.includes(r.id)} disabled={compare.length>=3&&!compare.includes(r.id)} onChange={()=>mark(compare.includes(r.id)?compare.filter(k=>k!==r.id):[...compare,r.id])}/> {t('Сравнить','Compare')}</label>
 {r.offPlan&&<a className="text-brand text-sm font-semibold" href={buildAdminWhatsAppUrl(t('Пришлите актуальный прайс и доступные квартиры в ','Please send current prices and availability for ')+r.title)}>{t('Запросить прайс','Request price list')} →</a>}
 </div>
 {admin&&edit&&<Editor key={JSON.stringify(r.setting)} row={r}/>}
 </article>)}</div></>}
 {region==='phuket'&&<div id="project-tour"><HomePurchase/></div>}
 </section>
}

