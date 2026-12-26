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

import {Building2,MapPin} from 'lucide-react'
import {SearchSelect,StorefrontQuery} from './StorefrontQuery'
import {MarketBar,type BarChip} from './MarketBar'
import {FilterOptions} from './FilterOptions'
import {MARKET_CTA_CLASS,MARKET_GRID_CLASS,UnifiedMarketCard} from './UnifiedMarketCard'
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
export function ProjectDirectory({rows,mode,open,admin=false,developers=[],assignmentsOnly,onAssignmentsChange,brief,sections}:{sections:BarChip[];brief?:React.ReactNode;assignmentsOnly?:boolean;onAssignmentsChange?:(only:boolean)=>void;key?:string;rows:ProjectRow[];mode:'directory'|'new_builds'|'developers';open:(id:string)=>void;admin?:boolean;developers?:DeveloperProfile[]}){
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
     stock:text(value.stock),kind:text(value.kind),company:text(value.company),developer:value.channel==='developer'}
 })
 const [query,search]=useState(saved?.query??'')
 const [area,choose]=useState(saved?.area??'')
 const [beach,coast]=useState(saved?.beach??'')
 const [stock,filter]=useState(saved?.stock??'')
 const [kind,setKind]=useState(saved?.kind??'')
 const [chosenCompany,select]=useState(saved?.company??'')
 const [edit,manage]=useState(false)
 const builds=mode==='new_builds'
 const [localChannel,setChannel]=useState<BuildChannel>(saved?.developer?'developer':'all')
 const channel:BuildChannel=assignmentsOnly?'assignment':assignmentsOnly===false&&localChannel==='assignment'?'all':localChannel
 function changeChannel(next:BuildChannel){
   setChannel(next)
   if((next==='assignment')!==!!assignmentsOnly)onAssignmentsChange?.(next==='assignment')
 }
 const ready=useContext(CatalogState)==='ready'
 const managed=mode==='new_builds'?[]:availableResales(rows)
 const [retry,refresh]=useState(0)
 const inventory=useDevelopmentStock(rows,ready&&loaded&&mode!=='developers',retry)
 const failed=Object.values(inventory).some(v=>v===null)
 function view(id:string){
   history.replaceState({...history.state,directoryFilters:{mode,region,query,area,beach,stock,kind,company:chosenCompany,channel}},'')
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
 const resetDirFilters=()=>{search('');choose('');coast('');filter('');setKind('');if(builds)changeChannel('all')}
 const grid=mode==='developers'&&!company
 const dev=developers.find(d=>d.id===company)
 function pick(id:string){select(id);search('');choose('');coast('');filter('');setKind('')}
 const beaches=[...new Set(list.map(r=>r.beach).filter(Boolean))].sort()
 const makers=companies.filter(id=>match(name(id)))
 return <section className="space-y-3">
 <StorefrontQuery value={query} setValue={search} label={t('Поиск','Search')} placeholder={grid?t('Название застройщика','Developer name'):t('Район, комплекс или застройщик','Area, project or developer')}
  fields={!grid&&<>
   <SearchSelect icon={<MapPin strokeWidth={1.75}/>} label={t('Район','Area')} value={area} change={choose} options={[['',t('Любой район','Any area')],...areaChoices(list.map(r=>r.area),t)]}/>
   <SearchSelect icon={<Building2 strokeWidth={1.75}/>} label={t('Тип жилья','Home type')} value={kind} change={setKind} options={[['',t('Любой тип','Any type')],['villa',t('Виллы','Villas')],['condo',t('Кондо','Condos')]]}/>
  </>}/>
 <MarketBar label={t('Категории недвижимости','Property categories')} chips={sections} noFilters={grid}
  count={Number(!!beach)+Number(builds?channel!=='all':!!stock)} total={grid?makers.length:results.length}
  status={builds&&!verified&&!results.length?t('Наличие уточняется','Availability pending'):undefined} reset={hasDirFilters?resetDirFilters:undefined}>
  {builds?<FilterOptions title={t('Тип продажи','Sale channel')} single any={t('Все новостройки','All new builds')} items={[['developer',t('От застройщика','From developer')],['assignment',t('Переуступки','Assignments')]] as const}
    values={channel==='all'?[]:[channel]} change={([next])=>changeChannel(next??'all')}/>
   :<FilterOptions title={t('Статус и предложения','Status and offers')} single any={t('Все','All')} values={stock?[stock]:[]} change={([next])=>filter(next??'')}
    items={[['operating',t('Действует','Operating')],['eligible',t('Строится','Off-plan')],['rental',t('Есть варианты аренды','Rental listings')],['sale',t('Есть в продаже','For sale')],['assignment',t('Переуступка','Assignment')]]}/>}
  <FilterOptions title={t('Пляж','Beach')} single any={t('Любой','Any')} items={beaches.map(b=>[b,b] as const)} values={beach?[beach]:[]} change={([next])=>coast(next??'')}/>
 </MarketBar>
 {admin&&mode==='directory'&&<button type="button" className={btn} aria-pressed={edit} onClick={()=>manage(!edit)}>{edit?t('Закончить','Done'):t('Публикация и витрины','Manage publication')}</button>}
 {company&&<div className="space-y-2">
  <button type="button" className="min-h-11 font-semibold text-brand cursor-pointer" onClick={()=>pick('')}>← {t('Все застройщики','All developers')}</button>
  <h2 className="text-section">{name(company)}</h2>
  <p>{dev?t(dev.trackRecordSummaryRu||dev.trackRecordSummary,dev.trackRecordSummary):list[0]?.h?.project?.developerDescriptionEn&&t(list[0].h.project.developerDescription,list[0].h.project.developerDescriptionEn)}</p>
  <a className="inline-flex min-h-11 items-center text-brand font-semibold" href={buildAdminWhatsAppUrl(t('Интересуют проекты компании ','I am interested in projects by ')+name(company))}>WhatsApp →</a>
 </div>}
 {grid?<div className={MARKET_GRID_CLASS}>
 {makers.map(id=>{
 const portfolio=published.filter(r=>r.developerId===id), building=portfolio.filter(r=>r.offPlan).length
 return <UnifiedMarketCard key={id} onCardClick={()=>pick(id)} media={portfolio[0].image&&<img alt="" loading="lazy" {...responsive(portfolio[0].image, '(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw')} className="size-full object-cover"/>}
  title={name(id)} onTitleClick={e=>{e.stopPropagation();pick(id)}} facts={building?t('Строятся','Off-plan')+' · '+building:undefined}
  price={<span className="text-sm">{t('Проекты','Projects')} · {portfolio.length}</span>}
  action={<button type="button" data-offer-action="" className={MARKET_CTA_CLASS} onClick={e=>{e.stopPropagation();pick(id)}}>{t('Проекты','Projects')}</button>}/>})}
 {!makers.length&&<p>{t('Застройщиков не найдено','No matching developers')}</p>}</div>:<>
 {failed&&<p role="status" className="text-sm">{t('Полный список не подтверждён. Уточните наличие у брокера.','We could not verify the full list. Ask our team to check availability.')} <button type="button" className={btn} onClick={()=>refresh(n=>n+1)}>{t('Повторить','Retry')}</button></p>}
 {builds&&!results.length&&<div className="text-sm space-y-2">
  <p>{!verified?t('Актуальные цены и остатки пока недоступны.','Live prices and inventory are currently unavailable.'):channel==='assignment'?t('По этим условиям нет опубликованных переуступок.','No published assignments match these filters.'):t('По этим условиям нет новостроек.','No new builds match these filters.')}</p>
  <a className="text-brand font-semibold inline-flex items-center min-h-11" href={buildAdminWhatsAppUrl(channel==='assignment'?t('Подберите переуступку в новостройке','Please help me find an off-plan assignment'):t('Помогите подобрать новостройку','Please help me find a new build'))}>{t('Запросить подбор','Ask for suggestions')} · WhatsApp →</a>
 </div>}
 {!results.length&&<button type="button" className={btn} onClick={resetDirFilters}>{builds||!verified?t('Сбросить фильтры','Clear filters'):t('Нет совпадений. Сбросить фильтры','No matches. Clear filters')}</button>}
 <div className={MARKET_GRID_CLASS}>
 {results.map(r=>{
  const offers=builds?(['developer','assignment'] as const).flatMap(key=>{const offer=r.offers[key];return offer&&(channel==='all'||channel===key)?[{key,...offer}]:[]}):[]
  const go=(e:React.MouseEvent)=>{e.stopPropagation();view(r.id)}
  const lines:[string,number][]=builds?offers.map(o=>[(o.key==='developer'?t('От застройщика','From developer'):t('Переуступки','Assignments'))+(o.count!==undefined?' · '+o.count:''),o.from])
   :r.salePrice?[[t('Покупка','Purchase'),r.salePrice]]:r.nightPrice?[[t('Аренда, за ночь','Rent, per night'),r.nightPrice]]:[]
  return <UnifiedMarketCard key={r.id} onCardClick={()=>view(r.id)}
   media={r.image&&<img className="size-full object-cover" {...responsive(r.image, '(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw')} loading="lazy" alt=""/>}
   eyebrow={[areaLabel(r.area,t),r.beach].filter(Boolean).join(' · ')} title={r.title} onTitleClick={go}
   facts={[r.operating?t('Действует','Operating'):r.eligible?t('Строится','Off-plan'):r.completed?t('Сдан','Completed'):'',r.p?.completionQuarter,r.developer].filter(Boolean).join(' · ')}
   price={lines.length?lines.map(([label,from])=><span key={label} className="block">{t('от ','from ')}{formatPrice(from)}<span className="block text-sm font-normal text-muted">{label}</span></span>)
    :r.offPlan?<a className="inline-flex min-h-11 items-center text-sm font-semibold text-brand underline underline-offset-4" target="_blank" rel="noopener noreferrer" onClick={e=>e.stopPropagation()} href={buildAdminWhatsAppUrl(t('Пришлите актуальный прайс и доступные квартиры в ','Please send current prices and availability for ')+r.title)}>{t('Запросить прайс','Request price list')}</a>
    :!builds?<ResidenceCounts id={r.id} empty={<span className="text-sm font-medium text-muted">{t('Наличие по запросу','Check availability')}</span>}/>:undefined}
   action={<button type="button" data-offer-action="" className={MARKET_CTA_CLASS} onClick={go}>{t('О проекте','Explore project')}</button>}
  >{admin&&edit&&<div onClick={e=>e.stopPropagation()}><Editor key={JSON.stringify(r.setting)} row={r}/></div>}</UnifiedMarketCard>
 })}</div></>}
 {builds&&brief}
 {region==='phuket'&&<div id="project-tour"><HomePurchase/></div>}
 </section>
}

