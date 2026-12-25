import { thb } from '../domain/thb';
import {areaChoices,areaLabel,homeInDistricts} from '../domain/areaNames';
import { responsive } from '../utils/responsiveImage';
import {fetchApprovedListings} from '../services/unitListings'
import {fetchPropertyStructure} from '../services/propertyStructure'
import type {DevelopmentStock} from '../domain/developmentInventory'
import {availableResales,managedResales} from '../domain/managedResales'
import {getThbPerUsd} from '../domain/seasonRules'
import {CatalogState} from '../domain/catalogState'
import {directoryRow,developerNames,buildFloor,type BuildChannel} from '../domain/directoryPresentation'
import {ResidenceCounts} from './ResidenceCounts'
import React,{useContext,useMemo,useEffect,useState} from 'react'
import {firebase} from '../firebaseLazy'
import {useLanguage,matchesBilingualQuery} from '../i18n'
import {useCurrency} from '../currency'
import type {PropertyComplex,DeveloperProfile} from '../types'
import {showcase,type Placement,type ProjectRow} from '../domain/projectShowcase'
import {GuideContact} from './GuideContact'
import {HomePurchase} from './HomePurchase'
import {buildAdminWhatsAppUrl} from '../utils/contactRouting'

import {useOfferEdits} from '../services/offerEditsLive'
import {Publications} from './ProjectPublications'
export {Publications,usePublications} from './ProjectPublications'
export function useProjects(region:string,projects:PropertyComplex[]){
 const {items}=useContext(Publications)
 const contact=useContext(GuideContact)
 const edits=useOfferEdits()
 return useMemo(()=>showcase(region,projects,id=>contact?.linkedProject?.(id),items),[region,projects,contact,items,edits])
}
const btn="min-h-11 px-3 py-2 rounded-ctl border border-line bg-white text-sm font-semibold hover:bg-mist"
function Editor({row}:{key?:string;row:ProjectRow}){
 const {region,loaded}=useContext(Publications)
 const [value,set]=useState<Placement>(row.setting)
 const [pending,busy]=useState(false)
 const [message,report]=useState('')
 const {t}=useLanguage()
 const allowAssignments=row.eligible&&!row.completed&&!(value.operating??row.operating)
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
     const {fs:{doc,runTransaction,serverTimestamp},db}=await firebase()
     await runTransaction(db,async tx=>{
       const ref=doc(db,'platformRegistries',id)
       const projects=(await tx.get(ref)).data()?.payload?.projects||{}
       if(JSON.stringify(projects[row.id]||{})!==JSON.stringify(row.setting))throw Error()
       tx.set(ref,{id,registryType:'taxonomies',payload:{projects:{...projects,[row.id]:{...value,offPlan:row.eligible&&(value.offPlan??row.offPlan),rent:row.rentEligible&&(value.rent??row.rent)}}},updatedAt:serverTimestamp()})
     })
     report(t('Сохранено','Saved'))
   }catch{report(t('Не удалось сохранить. Обновите данные и проверьте доступ.','Save failed. Refresh and check access.'))}finally{busy(false)}
 }
 return <div className="grid gap-2 p-3 bg-mist rounded-card">
 <label>{t('Пляж','Beach')} <input className={btn} value={value.beach??row.beach} onChange={e=>set({...value,beach:e.target.value})}/></label>
 {managedResales.filter(u=>u.project===row.id).map(u=><label key={u.id} className="flex gap-2 items-center min-h-11">
   <input type="checkbox" checked={!value.withdrawnResales?.includes(u.id)}
     onChange={e=>set({...value,withdrawnResales:e.target.checked?(value.withdrawnResales||[]).filter(id=>id!==u.id):[...(value.withdrawnResales||[]),u.id]})}/>
   {t('Вторичное жильё','Secondary market')} · {u.label||row.title} · {thb(u.salePriceTHB)}
 </label>)}
 {flags.map(([key,label,allowed,fallback])=><label key={key}><input type="checkbox" disabled={!allowed} checked={allowed&&(value[key]??fallback)} onChange={e=>set({...value,[key]:e.target.checked})}/> {label}</label>)}
 <label>{t('Роль организации','Company role')} <select value={value.role??row.role} onChange={e=>set({...value,role:e.target.value as Placement['role']})}>
 {['developer','operator','brand','manager'].map((role,i)=><option key={role} value={role}>{t(['Застройщик','Оператор','Бренд','Управляющая компания'][i],role)}</option>)}</select></label>
 {row.p&&row.p.dealModes.filter(m=>m.startsWith('buy_')).length>1&&(row.p.unitSummaries||[]).filter(u=>u.salePrice>0).map(u=>
 <label key={u.unitId}>{t('Тип продажи','Sale channel')} · {u.name} <select value={value.saleKinds?.[u.unitId]||''} onChange={e=>set({...value,saleKinds:{...value.saleKinds,[u.unitId]:e.target.value}})}>
 <option value="">{t('Уточнить тип продажи','Unclassified')}</option>
 {row.p!.dealModes.filter(m=>m.startsWith('buy_')).map(m=><option key={m} disabled={m==='buy_assignment'&&!allowAssignments} value={m}>{m==='buy_new'?t('От застройщика','From developer'):m==='buy_resale'?t('Вторичная','Secondary'):t('Переуступка в новостройке','Off-plan assignment')}</option>)}</select></label>)}
 <button type="button" className={btn} disabled={pending||!loaded} onClick={save}>{t('Сохранить публикацию','Save publication')}</button>
 <p role="status">{loaded?message:t('Ожидание связи с базой','Waiting for server')}</p></div>
}
// Fetch approved offers only for published off-plan projects. Limit concurrent
// reads and discard late responses after a region or publication change.
function useDevelopmentStock(rows:ProjectRow[],enabled:boolean,retry:number){
 const key=JSON.stringify(enabled?rows.filter(r=>r.visible&&r.offPlan&&r.p).map(r=>r.key).sort():[])
 const [snapshot,save]=useState<{key:string;byId:Record<string,DevelopmentStock|null>}>({key:'',byId:{}})
 useEffect(()=>{
   let active=true
   const ids:string[]=JSON.parse(key)
   async function load(){
     while(active&&ids.length){
       const id=ids.shift()!
       let stock:DevelopmentStock|null=null
       try{
         const [{units,buildings},listings]=await Promise.all([fetchPropertyStructure(id),fetchApprovedListings(id)])
         stock={units,buildings,listings}
       }catch{ /* A failed inventory read must never become zero offers. */ }
       if(active)save(s=>({key,byId:{...(s.key===key?s.byId:{}),[id]:stock}}))
     }
   }
   for(let n=0;n<3;n++)void load()
   return ()=>{active=false}
 },[key,retry])
 return snapshot.key===key?snapshot.byId:{}
}
export function ProjectDirectory({rows,mode,open,admin=false,developers=[],assignmentsOnly,onAssignmentsChange,brief}:{brief?:React.ReactNode;assignmentsOnly?:boolean;onAssignmentsChange?:(only:boolean)=>void;key?:string;rows:ProjectRow[];mode:'directory'|'new_builds'|'developers';open:(id:string)=>void;admin?:boolean;developers?:DeveloperProfile[]}){
 const {t}=useLanguage()
 const {formatPrice,ratesPerUsd}=useCurrency()
 const liveThbPerUsd=ratesPerUsd.THB||getThbPerUsd()
 const {region,loaded}=useContext(Publications)
 // Scope the catalogue to the history entry. Never copy buyer briefs or
 // customer contact details into public URLs.
 const [saved]=useState(()=>{
   const value=typeof history!=='undefined'&&history.state?.directoryFilters
   if(!value||value.mode!==mode||value.region!==region)return
   const text=(v:unknown)=>typeof v==='string'?v:''
   return {query:text(value.query),area:text(value.area),beach:text(value.beach),
     stock:text(value.stock),kind:text(value.kind),company:text(value.company),developer:value.channel==='developer',
     compare:Array.isArray(value.compare)?value.compare.map(text).slice(0,3):[]}
 })
 const [query,search]=useState(saved?.query??'')
 const [area,choose]=useState(saved?.area??'')
 const [beach,coast]=useState(saved?.beach??'')
 const [stock,filter]=useState(saved?.stock??'')
 const [kind,setKind]=useState(saved?.kind??'')
 const [chosenCompany,select]=useState(saved?.company??'')
 const [compare,mark]=useState<string[]>(saved?.compare??[])
 const [edit,manage]=useState(false)
 const builds=mode==='new_builds'
 const [localChannel,setChannel]=useState<BuildChannel>(saved?.developer?'developer':'all')
 const channel:BuildChannel=assignmentsOnly?'assignment':assignmentsOnly===false&&localChannel==='assignment'?'all':localChannel
 function changeChannel(next:BuildChannel){
   setChannel(next)
   if((next==='assignment')!==!!assignmentsOnly)onAssignmentsChange?.(next==='assignment')
   mark([])
 }
 const ready=useContext(CatalogState)==='ready'
 const managed=mode==='new_builds'?[]:availableResales(rows)
 const [retry,refresh]=useState(0)
 const inventory=useDevelopmentStock(rows,ready&&loaded&&mode!=='developers',retry)
 const failed=Object.values(inventory).some(v=>v===null)
 function view(id:string){
   history.replaceState({...history.state,directoryFilters:{mode,region,query,area,beach,stock,kind,company:chosenCompany,channel,compare}},'')
   open(id)
 }
 const display=rows.map(r=>{
   const stock=inventory[r.key]
   const verified=ready&&loaded&&(!r.offPlan||!r.p||!!stock)
   const item={...directoryRow(r,r.offPlan&&mode!=='developers'?verified:ready,stock??undefined),verified}
   if(builds)return {...item,salePrice:buildFloor(item.offers,channel)}
   const prices=managed.filter(u=>r.h&&u.project===r.id).map(u=>u.salePriceTHB/liveThbPerUsd)
   return prices.length?{...item,sale:true,salePrice:Math.min(item.salePrice||Infinity,...prices)}:item
 })
 const published=display.filter(r=>r.visible)
 const names=developerNames(published,developers)
 const companies=Array.from(names.keys())
 const name=(id:string)=>names.get(id)||''
 const company=names.has(chosenCompany)?chosenCompany:''
 const match=(v:string)=>matchesBilingualQuery(v,query)
 const list=(admin&&edit?display:published).filter(r=>mode==='directory'||(builds?r.offPlan&&r.eligible&&!r.operating&&!r.completed:r.developerId===company))
 const verified=ready&&loaded&&list.every(r=>r.verified)
 const results=list.filter(r=>(!builds||channel==='all'||!!r.offers[channel])&&(!beach||r.beach===beach)&&(!kind||r.villas===(kind==='villa'))&&(builds||!stock||r[stock as 'operating'|'eligible'|'sale'|'rental'|'assignment'])&&(!area||homeInDistricts({area:r.area,searchAreas:r.h?.searchAreas},[area]))&&match([r.title,r.area,r.beach,r.developer,r.p?.propertyCode].join(' '))).sort((a,b)=>Number(!!b.setting.featuredSale)-Number(!!a.setting.featuredSale))
 const hasDirFilters=Boolean(query.trim()||area||beach||kind||(!builds&&stock)||(builds&&channel!=='all'))
 // Filters help choose from many projects; over two or three cards they only push the cards down.
 const filterable=admin||hasDirFilters||!builds||list.length>3
 const resetDirFilters=()=>{search('');choose('');coast('');filter('');setKind('');if(builds)changeChannel('all')}
 const selected=(builds?results:list).filter(r=>compare.includes(r.id))
 const grid=mode==='developers'&&!company
 const dev=developers.find(d=>d.id===company)
 function pick(id:string){select(id);search('');choose('');coast('');filter('');setKind('');mark([])}
 return <section className="space-y-4">
 {company&&<><button type="button" className={btn} onClick={()=>pick('')}>← {t('Все застройщики','All developers')}</button>
 <h2 className="text-2xl font-semibold">{name(company)}</h2>
 <p>{dev?t(dev.trackRecordSummaryRu||dev.trackRecordSummary,dev.trackRecordSummary):list[0]?.h?.project?.developerDescriptionEn&&t(list[0].h.project.developerDescription,list[0].h.project.developerDescriptionEn)}</p>
 <a className="text-brand font-semibold" href={buildAdminWhatsAppUrl(t('Интересуют проекты компании ','I am interested in projects by ')+name(company))}>WhatsApp →</a></>}
 {builds&&<div role="group" aria-label={t('Тип продажи','Sale channel')} className="flex gap-1 rounded-card bg-mist p-1 w-full sm:w-fit">
   {(['all','developer','assignment'] as const).map(key=><button type="button" key={key} aria-pressed={channel===key}
     onClick={()=>changeChannel(key)} aria-label={key==='all'?t('Все новостройки','All new builds'):key==='developer'?t('От застройщика','From developer'):t('Переуступки','Assignments')}
     className={'min-h-11 min-w-0 grow px-1 sm:px-4 rounded-ctl text-sm sm:text-sm font-semibold leading-tight [overflow-wrap:anywhere] transition-colors '+(channel===key?'bg-brand text-white':'text-brand hover:bg-white')}>
     {key==='all'?t('Все','All'):key==='developer'?t('От застройщика','From developer'):t('Переуступки','Assignments')}
   </button>)}
 </div>}
 {filterable&&<div className={builds?'grid grid-cols-2 gap-2 sm:grid-cols-[minmax(0,1fr)_auto_auto_auto] [&>select]:min-w-0 [&>select]:max-w-full':'grid grid-cols-2 gap-2 sm:flex sm:flex-wrap [&>select]:min-w-0'}>
 <input type="search"  value={query} onChange={e=>search(e.target.value)} className="col-span-2 sm:col-span-1 min-w-0 grow rounded-ctl border border-line bg-white min-h-12 px-3" aria-label={t('Поиск','Search')} placeholder={grid?t('Название застройщика','Developer name'):t('Комплекс, район или застройщик','Project, area or developer')}/>
 {!grid&&<select className={btn} aria-label={t('Район','Area')} value={area} onChange={e=>choose(e.target.value)}><option value="">{t('Все районы','All areas')}</option>{areaChoices(list.map(r=>r.area),t).map(([a,name])=><option key={a} value={a}>{name}</option>)}</select>}
 {!grid&&<>
 <select className={btn} aria-label={t('Тип жилья','Home type')} value={kind} onChange={e=>setKind(e.target.value)}><option value="">{t('Все типы','All types')}</option><option value="villa">{t('Виллы','Villas')}</option><option value="condo">{t('Кондо','Condos')}</option></select>
 <select className={btn} aria-label={t('Пляж','Beach')} value={beach} onChange={e=>coast(e.target.value)}><option value="">{t('Все пляжи','All beaches')}</option>{[...new Set(list.map(r=>r.beach).filter(Boolean))].sort().map(a=><option key={a}>{a}</option>)}</select>
 {!builds&&<select className={btn} aria-label={t('Статус и предложения','Status and offers')} value={stock} onChange={e=>filter(e.target.value)}>
 <option value="">{t('Все статусы','All statuses')}</option><option value="operating">{t('Действует','Operating')}</option><option value="eligible">{t('Строится','Off-plan')}</option>
 <option value="rental">{t('Есть варианты аренды','Rental listings')}</option><option value="sale">{t('Есть в продаже','For sale')}</option><option value="assignment">{t('Переуступка','Assignment')}</option></select>}</>}
 {admin&&mode==='directory'&&<button type="button" className={btn} aria-pressed={edit} onClick={()=>manage(!edit)}>{edit?t('Закончить','Done'):t('Публикация и витрины','Manage publication')}</button>}
 </div>}
 {grid?<div className="grid gap-4 md:grid-cols-3">
 {companies.filter(id=>match(name(id))).map(id=>{
 const portfolio=published.filter(r=>r.developerId===id)
 return <button type="button" data-offer-card="" key={id} className="text-left overflow-hidden" onClick={()=>pick(id)}>
 {portfolio[0].image&&<img alt="" loading="lazy" {...responsive(portfolio[0].image, '(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw')} className="aspect-[16/9] object-cover w-full"/>}
 <span className="block p-4"><strong>{name(id)}</strong><span className="block mt-2">{t('Проекты','Projects')} · {portfolio.length}{portfolio.some(r=>r.offPlan)&&<>　{t('Строятся','Off-plan')} · {portfolio.filter(r=>r.offPlan).length}</>}</span></span></button>})}
 {!companies.some(id=>match(name(id)))&&<p>{t('Застройщиков не найдено','No matching developers')}</p>}</div>:<>
 {selected.length>0&&<div className="overflow-x-auto"><table className="w-full text-sm text-left"><thead><tr>{['Проект','Район','Застройщик','Покупка от'].map((v,i)=><th key={v} className="p-2">{t(v,['Project','Area','Developer','Sale from'][i])}</th>)}</tr></thead><tbody>{selected.map(r=><tr key={r.id}>{[r.title,areaLabel(r.area,t),r.developer,r.salePrice?formatPrice(r.salePrice):'—'].map((v,i)=><td className="border-t p-2" key={i}>{v}</td>)}</tr>)}</tbody></table></div>}
 {failed&&<p role="status" className="text-sm">{t('Полный список не подтверждён. Уточните наличие у брокера.','We could not verify the full list. Ask our team to check availability.')} <button type="button" className={btn} onClick={()=>refresh(n=>n+1)}>{t('Повторить','Retry')}</button></p>}
 {(!builds||verified||results.length>0)&&<div className="flex flex-wrap items-center justify-between gap-2"><p role="status">{t('Проекты','Projects')} · {results.length}</p>{hasDirFilters&&results.length>0&&<button type="button" className="text-sm font-semibold text-brand hover:underline cursor-pointer" onClick={resetDirFilters}>{t('Сбросить фильтры','Clear filters')}</button>}</div>}
 {builds&&!results.length&&<div className="text-sm space-y-2">
  <p>{!verified?t('Актуальные цены и остатки пока недоступны.','Live prices and inventory are currently unavailable.'):channel==='assignment'?t('По этим условиям нет опубликованных переуступок.','No published assignments match these filters.'):t('По этим условиям нет новостроек.','No new builds match these filters.')}</p>
  <a className="text-brand font-semibold inline-flex items-center min-h-11" href={buildAdminWhatsAppUrl(channel==='assignment'?t('Подберите переуступку в новостройке','Please help me find an off-plan assignment'):t('Помогите подобрать новостройку','Please help me find a new build'))}>{t('Запросить подбор','Ask for suggestions')} · WhatsApp →</a>
 </div>}
 {!results.length&&<button type="button" className={btn} onClick={resetDirFilters}>{builds||!verified?t('Сбросить фильтры','Clear filters'):t('Нет совпадений. Сбросить фильтры','No matches. Clear filters')}</button>}
 <div className={results.length===1?'':'grid sm:grid-cols-2 lg:grid-cols-3 gap-4'}>
 {results.map(r=><article data-offer-card="" key={r.id} className="overflow-hidden flex flex-col">
 <button type="button" className="text-left" onClick={()=>view(r.id)}>
 {r.image&&<img className={'object-cover w-full '+(results.length===1?'h-64 md:h-96':'aspect-[16/10]')} {...responsive(r.image, results.length===1?'100vw':'(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw')} loading="lazy" alt=""/>}
 <span className="block p-4 space-y-2"><span className="block text-xs font-medium text-muted">{[areaLabel(r.area,t),r.beach].filter(Boolean).join(' · ')}{r.operating?' · '+t('Действует','Operating'):r.eligible?' · '+t('Строится','Off-plan'):r.completed?' · '+t('Сдан','Completed'):''}</span>
 <strong className="block text-card text-ink">{r.title}</strong><span className="block text-sm text-muted">{r.developer}</span>
 {builds?<span className="block space-y-1 text-sm">
   {(['developer','assignment'] as const).map(key=>{
     const offer=r.offers[key]
     if(!offer)return key==='assignment'&&r.verified?<span key={key} className="block text-muted">{t('Переуступки','Assignments')} · {t('Нет опубликованных квартир','No published units')}</span>:null
     return <span key={key} className={'flex flex-wrap gap-x-2 '+(key===channel?'font-bold text-brand':'')}>
       <span>{key==='developer'?t('От застройщика','From developer'):t('Переуступки','Assignments')}{offer.count!==undefined&&' · '+offer.count}</span>
       <span className="tabular-nums">{t('от ','from ')}{formatPrice(offer.from)}</span>
     </span>
   })}
   {!r.salePrice&&<span className="block">{!r.verified?t('Полный список не подтверждён. Уточните наличие у брокера.','We could not verify the full list. Ask our team to check availability.'):t('Наличие и цены по запросу','Ask for availability and pricing')}</span>}
 </span>:<>
 <ResidenceCounts id={r.id} empty={!r.rental&&!r.sale&&!r.assignment&&<span className="block text-sm text-muted">{t('Наличие по запросу','Check availability')}</span>}/>
 {r.assignment&&<span className="block text-sm">{t('Есть переуступка','Assignment available')}</span>}
 </>}
 {r.p?.completionQuarter&&<span className="block">{r.p.completionQuarter}</span>}
 {!builds&&!!r.salePrice&&<span className="block text-sm">{t('Покупка от ','Sale from ')}<b className="tabular-nums">{formatPrice(r.salePrice)}</b></span>}
 {!builds&&!!r.nightPrice&&<span className="block text-sm">{t('За ночь от ','Nightly from ')}<b className="tabular-nums">{formatPrice(r.nightPrice)}</b></span>}</span></button>
 <div className="p-4 pt-0 mt-auto flex flex-wrap items-center gap-2">
 {r.offPlan&&<a className="inline-flex min-h-12 w-full items-center justify-center rounded-ctl bg-brand px-4 text-center font-semibold text-white hover:bg-brand-hover" target="_blank" rel="noopener noreferrer" href={buildAdminWhatsAppUrl(t('Пришлите актуальный прайс и доступные квартиры в ','Please send current prices and availability for ')+r.title)}>{t('Запросить прайс','Request price list')} · WhatsApp</a>}
 <button type="button" className={btn+' text-brand'} onClick={()=>view(r.id)}>{t('О проекте','Explore project')} →</button>
 <label className="ml-auto inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm text-muted"><input type="checkbox" className="size-5 accent-brand" checked={compare.includes(r.id)} disabled={compare.length>=3&&!compare.includes(r.id)} onChange={()=>mark(compare.includes(r.id)?compare.filter(k=>k!==r.id):[...compare,r.id])}/> {t('Сравнить','Compare')}</label>
 </div>
 {admin&&edit&&<Editor key={JSON.stringify(r.setting)} row={r}/>}
 </article>)}</div></>}
 {builds&&brief}
 {region==='phuket'&&<div id="project-tour"><HomePurchase/></div>}
 </section>
}

