import {areaChoices,areaKey,areaLabel} from '../domain/areaNames';
import {MARKET_CHIP_CLASS} from './UnifiedMarketCard';
import {BrowseContext} from './Discover'
import {ShopRoute} from './ShopRoute'
import {useUrlFilters} from '../hooks/useUrlFilters'
import {Facet} from './Facet';
import {usePage} from './Storefront'
import {publishedPrice} from '../domain/catalogPresentation';
import './storefront.css';
import {AccountShelf} from './AccountShelf';
import {Fragment,useContext} from 'react';
import {useShelf} from './Shelf';
import {useEffect,useState} from 'react';
import {MarketHeartButton} from './UnifiedMarketCard';
import MarketplacePageHeader from './MarketplacePageHeader';
import {districtFilter,primaryServices,type Branch} from '../domain/marketTree';
import type {ServiceProvider,CatalogOffering,CharterListing,ReviewRecord} from '../types';
import {inventoryResourceId,watchResourcesLockedOn} from '../services/inventory';
import {useCurrency} from '../currency';

type Listing=ServiceProvider|CatalogOffering|CharterListing;
const keyOf=(r:Listing)=>('name' in r?'provider': 'verticalId' in r?'offer':'fleet')+'-'+r.id;
const price=(r:Listing)=>'pricePerDay' in r?r.pricePerDay:r.priceAmount;
export function useBrowse(scope:string,rows:Listing[],date:string,setDate:(date:string)=>void,today:string,service=false){
  const {t}=useLanguage();
  const route=useContext(ShopRoute)
  const [selection,setTrail]=useState<string[]>([]);
  const trail=route?.root&&selection[0]!==route.root.id?[route.root.id]:selection;
  const {currency,ratesPerUsd}=useCurrency();
  const rate=ratesPerUsd[currency]||1;

  const [limit,setLimit]=useState('');
  const [districts,setDistricts]=useState<string[]>([]);
  const [categories,setCategories]=useState<string[]>([]);
  const [types,setTypes]=useState<string[]>([]);
  const {options:areas,active,matches:inDistrict}=districtFilter(rows,districts);
  const near=active.map(a=>areaLabel(a,t)).join(', ');
  useEffect(()=>{if(rows.length&&active.length!==districts.length)setDistricts(active)},[near,districts]);
  function choose(path:string[]){setTrail(path);setCategories([]);setTypes([])}
  function accepts(root:string,type:string){
    return (!categories.length||categories.includes(root))&&(!types.length||types.includes(type))
  }
  function facets(paths:(readonly Branch[])[]){
    const scoped=route?.root?paths.filter(p=>p[0].id===route.root?.id):paths
    const options=(i:number):[string,string][]=>scoped
      .filter(p=>p[i]&&(!i||!categories.length||categories.includes(p[0].id)))
      .map(p=>[p[i].id,t(p[i].ru,p[i].en)]);
    const roots=options(0),leaves=options(1)
    const meaningful=(choices:[string,string][],selection:string[])=>selection.length>0||new Set(choices.map(([id])=>id)).size>1
    if(!meaningful(roots,categories)&&!meaningful(leaves,types))return null
    return <div className="flex flex-wrap items-start gap-2">
      {meaningful(roots,categories)&&<Facet title={t('Категории','Categories')} items={roots} values={categories} change={v=>{
        const validTypes=new Set(scoped.filter(p=>!v.length||v.includes(p[0].id)).map(p=>p[1]?.id))
        setTrail([]);setCategories(v);setTypes(current=>current.filter(id=>validTypes.has(id)))
      }}/>}
      {meaningful(leaves,types)&&<Facet title={t('Тип','Type')} items={leaves} values={types} change={v=>{setTrail([]);setTypes(v)}}/>}
    </div>
  }
  const [panel,show]=useState('');
  const [only,filter]=useState(false);
  const shelf=useContext(AccountShelf);
  const kind=service?'services':'experiences';
  const quickIds=(usePage(kind) as {enabled?:string[]}).enabled ?? ['today','near','price'];
  const ids=shelf.items[kind];
  const toggle=(key:string)=>shelf.toggle(kind,key);
  const warning=shelf.warning;
  const [locks,receive]=useState<{date:string;busy:Set<string>|null}>();
  useEffect(()=>{
    if(service && date)return watchResourcesLockedOn(date,busy=>receive({date,busy}));
  },[service,date]);
  const pack=(a:string[])=>a.length?JSON.stringify(a):''
  useUrlFilters({districts:pack(districts),branches:pack(categories),kinds:pack(types),pathFilter:pack(selection),budget:limit?currency+':'+limit:'',savedOnly:only?'1':'',...(service?{serviceDay:date}:{})},{},get=>{
    const list=(key:string):string[]=>{
      try{const a=JSON.parse(get(key)||'[]');return Array.isArray(a)?a.filter(x=>typeof x==='string'&&x.length<=100).slice(0,40):[]}catch{return []}
    }
    setDistricts(list('districts'));setCategories(list('branches'));setTypes(list('kinds'));setTrail(list('pathFilter').slice(0,3))
    const [unit,value]=(get('budget')||'').split(':')
    setLimit(unit===currency&&Number.isFinite(Number(value))&&Number(value)>0?value:'');filter(get('savedOnly')==='1')
    if(service){
      const day=get('serviceDay')||''
      setDate(/^\d{4}-\d{2}-\d{2}$/.test(day)&&day>=today&&Number.isFinite(Date.parse(day))&&new Date(day).toISOString().slice(0,10)===day?day:'')
    }
  })
  const [unit,setUnit]=useState(currency)
  useEffect(()=>{if(unit!==currency){setUnit(currency);setLimit('')}},[currency,unit])


  const areaPicker=<Facet title={t('Район','Area')} items={areaChoices(areas,t)} values={districts} change={setDistricts}/>;
  function matches(row:Listing,path:Path){
    return accepts(path[0].id,path[1].id) && under(path,trail) && (!only||ids.includes(keyOf(row))) && inDistrict(row) &&
      (!limit||(publishedPrice(price(row))&&price(row)*rate<=Number(limit)+1e-8)) && (!service||!date||(locks?.date===date && !!locks.busy && !locks.busy.has(inventoryResourceId(row.id))));
  }
  function reset(){choose([]);setDistricts([]);setLimit('');filter(false);show('');setDate('')}
  const count=[categories.length,types.length,near,limit,only,trail.length>(route?.root?1:0),service&&date].filter(Boolean).length;
  // Offers made to order have no price limit or calendar of their own to fail here.
  const narrowed=Boolean(categories.length||types.length||only||trail.length>(route?.root?1:0));
  const todayEnabled=quickIds.includes('today')||date===today;
  const quickFilters=(includeDate:boolean)=><>{[['today',t('Сегодня','Today')],['near',t('Район','Area')],['price',t('Цена до','Max price')]].filter(([id])=>quickIds.includes(id)|| (id==='today'?date===today:id==='near'?near:limit)||panel===id).map(([id,title])=>{
    if(id==='today'&&!includeDate)return null;
    if(id==='near'&&!areas.length&&!near)return null;
    if(id==='near'&&areas.length)return <Fragment key={id}>{areaPicker}</Fragment>;
    const active=id==='today'?date===today:panel===id||Boolean(id==='near'?near:limit);
    return <button key={id} type="button" aria-pressed={id==='today'?active:undefined} aria-expanded={id==='today'?undefined:panel===id} data-active={active} className={MARKET_CHIP_CLASS+(active?' !bg-ocean-50 !border-ocean !text-ocean-ink font-semibold':'')}
      onClick={()=>id==='today'?setDate(active?'':today):show(panel===id?'':id)}>{title}</button>
  })}</>;
  const options=<div className="text-sm space-y-2">

    {panel==='price' && <label className="block">{t('Максимальная цена за единицу, ','Maximum unit price, ')+currency}
      <input type="number" min="0" step="any" className="block w-full border rounded-ctl p-2" value={limit} onChange={e=>setLimit(e.target.valueAsNumber<0?'':e.target.value)}/>
    </label>}
    <div className="flex flex-wrap gap-2 empty:hidden">
      {[
        {label:near,clear:()=>setDistricts([])},
        {label:limit&&t('До ','Up to ')+limit+' '+currency,clear:()=>setLimit('')},
        {label:only&&t('Избранное','Saved'),clear:()=>filter(false)},
        {label:date&&date.split('-').reverse().join('.'),clear:()=>setDate('')},
      ].map(({label,clear},i)=>label&&<button key={i} type="button" className="min-h-11 px-3 rounded-ctl bg-brand-50 text-brand" aria-label={t('Убрать фильтр','Remove filter')+' '+label} onClick={clear}>{label} ×</button>)}
    </div>
    {service&&date&&<p role="status">{locks?.date!==date?t('Проверяем даты…','Checking dates…'):!locks.busy?t('Календарь недоступен','Calendar unavailable'):t('На эту дату нет отметок о занятости. Точное время согласуйте с исполнителем.','No closure recorded. Supplier confirms time.')}</p>}
    {warning&&<p role="status">{t('После обновления страницы избранное может не сохраниться','Saved items available until reload only')}</p>}
  </div>;
  function header(destination:string,title?:string){
    const pageTitle = route?.root ? t(route.root.ru, route.root.en) : title ?? t('Что вы ищете?', 'What are you looking for?');
    return <MarketplacePageHeader
      title={pageTitle}
      destinationLabel={destination}
      backAction={route?.root || route?.slug ? {
        label: service ? t('Все услуги', 'All services') : t('Все впечатления', 'All experiences'),
        onClick: () => route.enter(),
      } : undefined}
      saved={{
        active: only,
        count: ids.length,
        label: t('Избранное', 'Saved'),
        onToggle: () => filter(!only),
      }}
      askTeam={{
        message: service
          ? t('Здравствуйте. Подскажите, пожалуйста, по услугам на Пхукете.', 'Hello! I would like help with Phuket services.')
          : t('Здравствуйте. Подскажите, пожалуйста, по впечатлениям на Пхукете.', 'Hello! I would like help with Phuket experiences.'),
      }}
    />;
  }
  function heart(row:Listing){
    const key=keyOf(row),active=ids.includes(key);
    return <MarketHeartButton
      saved={active}
      label={(active?t('Убрать из избранного','Remove from saved'):t('В избранное','Save'))+' · '+('name' in row?row.name:row.title)}
      onClick={(e)=>{e.stopPropagation();toggle(key)}}
    />
  }
  const criteria={trail,districts,categories,types,only,limit,currency};
  function restore(value:typeof criteria){
    setTrail(value.trail);setDistricts(value.districts??[]);setCategories(value.categories??[]);setTypes(value.types??[]);filter(value.only);
    setLimit(currency===value.currency?value.limit:'');
  }
  return {criteria,restore,maxTHB:limit?Number(limit)*ratesPerUsd.THB/rate:undefined,toggle,near,facets,accepts,matches,trail,choose,count,narrowed,quick:quickFilters(true),quickWithoutDate:quickFilters(false),todayEnabled,options,header,heart,reset,ids,only};
}

// Keep only public listing identifiers in memory for the life of this tab.
let opened:string[]=[]
export function Picks({rows,reviews,ids,service=false}:{rows:Listing[];reviews:ReviewRecord[];ids:string[];service?:boolean}){
  const {lang,t}=useLanguage();
  const {formatPrice}=useCurrency();
  const [recent,refresh]=useState(opened)
  const matched=rows.filter(r=>ids.includes(keyOf(r)))
  const recentRows=recent.flatMap(key=>rows.filter(r=>keyOf(r)===key)).slice(0,4)
  useEffect(()=>{
    function remember(event:MouseEvent){
      if(!(event.target instanceof Element))return
      const action=event.target.closest('button:not([aria-pressed]),a')
      const card=action?.closest('[data-offer-card][id]')
      if(!card||!rows.some(r=>keyOf(r)===card.id))return
      opened=[card.id,...opened.filter(k=>k!==card.id)].slice(0,12)
      refresh(opened)
    }
    document.addEventListener('click',remember,true)
    return ()=>document.removeEventListener('click',remember,true)
  },[rows])
  function unit(r:Listing){
    if('pricePerDay' in r)return t('за день','per day')
    if('name' in r)return r.priceRate
    return {per_day:t('за день','per day'),per_visit:t('за визит','per visit'),per_trip:t('за поездку','per trip'),
      per_hour:t('за час','per hour'),per_person:t('за человека','per person'),monthly:t('за месяц','per month')}[r.pricingUnit]
  }
  const counts=new Map<string,Set<string>>();
  for(const r of reviews){
    if(r.targetType!==(service?'service':'experience'))continue;
    if(!r.referenceId)continue;
    const target=r.destinationId+'/'+r.targetId;
    if(!counts.has(target))counts.set(target,new Set());
    counts.get(target)!.add(r.referenceId);
  }
  const score=(r:Listing)=>counts.get(r.destinationId+'/'+r.id)?.size||0;
  const popular=rows.filter(score).sort((a,b)=>score(b)-score(a)).slice(0,4);
  const areas=new Set(rows.filter(r=>ids.includes(keyOf(r))).map(r=>areaKey(r.area||'')).filter(Boolean));
  const suggested=rows.filter(r=>!popular.includes(r)&&!ids.includes(keyOf(r))&&areas.has(areaKey(r.area||''))).slice(0,4);
  function section(title:string,reason:string,list:Listing[]){
    if(!list.length)return null;
    return <section><h2 className="font-semibold text-lg">{title}</h2><p className="text-xs text-muted">{reason}</p>
      <div className="mt-2 flex gap-2 overflow-x-auto">{list.map(r=><button key={keyOf(r)} type="button" className="min-w-40 max-w-56 shrink-0 rounded-ctl border bg-white p-3 text-left text-sm" onClick={()=>{
        const card=document.getElementById(keyOf(r));card?.focus();card?.scrollIntoView({block:'center'});
      }}>{'name' in r?(lang==='ru'&&r.nameRu||r.name):(lang==='ru'&&r.titleRu||r.title)}<strong className="block text-brand">{publishedPrice(price(r))?formatPrice(price(r)):t('Цена по запросу','Price on request')} →</strong></button>)}</div>
    </section>
  }
  return <>
    {matched.length>1&&<details className="rounded-ctl border border-line px-3">
      <summary className="cursor-pointer min-h-11 py-3 font-semibold text-brand">{t('Сравнить избранное','Compare saved listings')} · {matched.length}</summary>
      <p className="text-xs">{t('Базовые цены в этой выдаче. Проверьте единицу расчёта.','Base prices in this list. Check the pricing unit.')}</p>
      <div className="overflow-x-auto py-3">
        <table className="text-sm text-left"><tbody>
        {([ [t('Предложение','Listing'),(r:Listing)=>'name' in r?(lang==='ru'&&r.nameRu||r.name):(lang==='ru'&&r.titleRu||r.title)],
          [t('Район','Area'),(r:Listing)=>r.area||'—'],
          [t('Цена','Price'),(r:Listing)=>publishedPrice(price(r))?formatPrice(price(r))+' '+unit(r):t('По запросу','On request')],
          [t('Гостей','Guests'),(r:Listing)=>'capacity' in r&&r.capacity?r.capacity:'—'],
        ] as const).map(([title,render])=><tr key={title} className="border-b border-line"><th scope="row" className="sticky left-0 bg-white p-2">{title}</th>
          {matched.map(r=><td className="min-w-36 p-2 break-words" key={keyOf(r)}>{render(r)}</td>)}</tr>)}
        </tbody></table>
      </div>
    </details>}
    {recentRows.length>0&&<details><summary className="cursor-pointer min-h-11 py-3 font-semibold text-brand">{t('Недавно открытые','Recently opened')} · {recentRows.length}</summary>
       {section(t('В этой выдаче','In these results'),t('Вы открывали эти предложения в этой вкладке','Opened in this tab'),recentRows)}
    </details>}
    {section(t('Популярные предложения','Popular listings'),t('По количеству заказов, за которые оставили отзыв','By reviewed orders'),popular)}
    {section(t('Рекомендуем вам','Recommended for you'),t('В тех же районах, что и ваши избранные предложения','In your saved areas'),suggested)}</>
}
import {useLanguage} from '../i18n';
import {type Path,services,formats,under} from '../domain/marketTree';

export function MarketTree({compact=false,paths,trail,choose,roots=primaryServices,scope='services'}:{compact?:boolean;scope?:'services'|'experiences';roots?:Branch[];paths:(Path|[Branch,Branch])[];trail:string[];choose:(value:string[])=>void}){
  const {lang,t}=useLanguage();
  const shelf=useShelf();
  const route=useContext(ShopRoute)
  if(route?.slug&&!route.root&&route.slug!=='car-rental')compact=true
  // The category row changes the height above the results. Restore it with
  // this history entry so returning to the same card does not shift the page.
  const [expanded,setExpanded]=useState(()=>typeof history!=='undefined'&&history.state?.marketTreeScope===scope);
  function expand(next:boolean){
    setExpanded(next)
    history.replaceState({...history.state,marketTreeScope:next?scope:null},'')
  }
  const browse=useContext(BrowseContext)
  const landing=browse&&route&&!route.root&&!route.slug&&!trail.length
  if(landing&&!expanded)return paths.length ? (
    <div data-all-categories="" className="relative -mt-11 flex justify-end">
      <button type="button" className="min-h-10 text-xs sm:text-sm text-brand font-semibold hover:underline cursor-pointer" aria-expanded={false} onClick={()=>expand(true)}>
        {t('Все категории','All categories')} ›
      </button>
    </div>
  ) : null;
  const names=[t('Категория','Category'),t('Подкатегория','Subcategory'),t('Тип предложения','Offer type')];
  return <nav aria-label={t('Каталог предложений','Browse listings')} className="space-y-2.5">
    {names.slice(0,trail.length+1).map((name,i)=>{
      if(!i&&(route?.root||(route?.slug&&route.slug!=='car-rental')))return null
      const prefix=trail.slice(0,i);
      const rows=paths.filter(p=>prefix.every((id,j)=>p[j]?.id===id));
      const nodes=new Map<string,Branch>();
      if(!i)for(const n of roots)if(rows.some(p=>p[0].id===n.id))nodes.set(n.id,n);
      for(const p of rows){const node=p[i];if(node)nodes.set(node.id,node)}
      const limit=scope==="services"?9:6;
      const visible=[...nodes.values()].sort((a,b)=>(shelf.find(scope,i,a)?.rank??50)-(shelf.find(scope,i,b)?.rank??50)).filter((n,index)=>i||expanded||index<limit||n.id===trail[i]);
      if((route?.root&&nodes.size===1&&!trail[i])||!nodes.size||(compact&&!i&&nodes.size===1&&!trail.length&&rows.every(p=>p[1].id===rows[0][1].id&&p[2]?.id===rows[0][2]?.id)))return null;
      return <div key={i} role="group" aria-label={name} className="space-y-1.5">
        <div className="flex items-center justify-between gap-2 text-xs font-semibold text-muted">
          <span>{i?name:scope==='services'?t('Категории услуг','Service categories'):t('Категории впечатлений','Experience categories')}</span>
          <div className="flex items-center gap-3">
            {!i&&(landing||nodes.size>limit)&&<button type="button" className="min-h-9 text-xs font-semibold text-brand hover:underline cursor-pointer" aria-expanded={expanded} onClick={()=>expand(!expanded)}>{expanded?t('Свернуть','Show less'):t('Все категории','All categories')}</button>}
            {trail[i]&&<button type="button" className="min-h-9 text-xs font-semibold text-brand hover:underline cursor-pointer" onClick={()=>choose(prefix)}>{t('Все','All')}</button>}
          </div>
        </div>
        <div className="flex items-center gap-2 overflow-x-auto [scrollbar-width:none] py-0.5 sm:flex-wrap">
          {visible.map(n=>{
            const active=trail[i]===n.id;
            const caption=shelf.find(scope,i,n);
            const chipText=caption?(t(caption.ru,caption.en)):!i&&lang==='ru'?(({home:'Уборка и быт',cars:'Авто',law:'Юристы'} as Record<string,string>)[n.id]||n.ru):t(n.ru,n.en);
            return <button type="button" key={n.id} aria-pressed={active}
              onClick={()=>!i&&route?route.enter(n):choose(active?prefix:[...prefix,n.id])}
              className={'shrink-0 inline-flex items-center justify-center min-h-11 px-3.5 rounded-full border text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap '+(active?'border-brand bg-brand text-white font-semibold':'bg-white border-line text-ink hover:border-brand/50')}>
              <span>{chipText}</span>
            </button>
          })}
        </div>
      </div>
    })}
  </nav>
}

export function OfferType({category,value,onChange}:{category?:string;value:string;onChange:(v:string)=>void}){
  const {t}=useLanguage();
  const shelf=useShelf();
  const caption=(scope:'experiences'|'services',level:number,n:Branch)=>{const saved=shelf.find(scope,level,n);return saved?t(saved.ru,saved.en):t(n.ru,n.en)};
  const items=services.filter(s=>s.category===category);
  return <label className="block text-sm">{t('Тип предложения','Offer type')}
    <select className="block w-full min-w-0 rounded-ctl border p-2" value={category===undefined?value:items.some(i=>i.path[2].id===value)?value:''} onChange={e=>onChange(e.target.value)}>
      {category===undefined ? <>
        <option value="">{t('Программа','Experience')}</option>
        {formats.map(f=><option key={f.id} value={f.id}>{caption('experiences',2,f)}</option>)}
      </> : <><option value="">{t('Не выбран','Not selected')}</option>{items.map(({path})=><option key={path[2].id} value={path[2].id}>{path.map((n,i)=>caption('services',i,n)).join(' › ')}</option>)}</>}
    </select>
  </label>
}
