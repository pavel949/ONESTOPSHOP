import {areaChoices,areaKey,areaLabel} from '../domain/areaNames';
import type {BarChip} from './MarketBar'
import {FilterOptions} from './FilterOptions'
import {PriceRange} from './FilterSheet'
import {ShopRoute} from './ShopRoute'
import {useUrlFilters} from '../hooks/useUrlFilters'
import {publishedPrice} from '../domain/catalogPresentation';
import {AccountShelf} from './AccountShelf';
import {useContext} from 'react';
import {useShelf} from './Shelf';
import {useEffect,useState} from 'react';
import {MarketHeartButton} from './UnifiedMarketCard';
import MarketplacePageHeader from './MarketplacePageHeader';
import {districtFilter,type Branch} from '../domain/marketTree';
import type {ServiceProvider,CatalogOffering,CharterListing,ReviewRecord} from '../types';
import {inventoryResourceId,watchResourcesLockedOn} from '../services/inventory';
import {useCurrency} from '../currency';

type Listing=ServiceProvider|CatalogOffering|CharterListing;
const keyOf=(r:Listing)=>('name' in r?'provider': 'verticalId' in r?'offer':'fleet')+'-'+r.id;
const price=(r:Listing)=>'pricePerDay' in r?r.pricePerDay:r.priceAmount;
type Paths=readonly (readonly Branch[])[];
/** The full names are for lists; a chip has room for one word. */
const SHORT:Record<string,string>={home:'Уборка и быт',cars:'Авто',law:'Юристы'};
export function useBrowse(scope:string,rows:Listing[],date:string,setDate:(date:string)=>void,today:string,service=false){
  const {t,lang}=useLanguage();
  const labels=useShelf();
  const kind=service?'services':'experiences';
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
  useEffect(()=>{if(!service&&rows.length&&active.length!==districts.length)setDistricts(active)},[near,districts]);
  function choose(path:string[]){setTrail(path);setCategories([]);setTypes([])}
  function accepts(root:string,type:string){
    return (!categories.length||categories.includes(root))&&(!types.length||types.includes(type))
  }
  const caption=(level:number,node:Branch)=>{
    const saved=labels.find(kind,level,node);
    if(saved)return t(saved.ru,saved.en);
    return !level&&lang==='ru'&&SHORT[node.id]||t(node.ru,node.en);
  };
  const rank=(level:number,node:Branch)=>labels.find(kind,level,node)?.rank??50;
  const nodesAt=(paths:Paths,level:number,prefix:string[],order:readonly Branch[]=[])=>{
    const rows=paths.filter(p=>prefix.every((id,i)=>p[i]?.id===id)&&p[level]);
    const nodes=new Map(order.filter(n=>rows.some(p=>p[level].id===n.id)).map(n=>[n.id,n]));
    for(const p of rows)nodes.set(p[level].id,nodes.get(p[level].id)??p[level]);
    return [...nodes.values()].sort((a,b)=>rank(level,a)-rank(level,b));
  };
  /** The level the row of chips shows: categories on the landing page, kinds of offers inside a category. */
  function rowAt(paths:Paths,roots:readonly Branch[]){
    let prefix:string[]=[],nodes=nodesAt(paths,0,prefix,roots);
    while((nodes.length===1||prefix.length===0&&route?.root&&route.slug!=='car-rental')&&prefix.length<2){
      const only=nodes.length===1?nodes[0].id:route!.root!.id;
      const next=nodesAt(paths,prefix.length+1,[...prefix,only]);
      if(!next.length)break;
      prefix=[...prefix,only];nodes=next;
    }
    return {prefix,nodes};
  }
  /** «Все» and the choices of this page. A category opens its own page; a kind narrows the list in place. */
  function chips(paths:Paths,roots:readonly Branch[]):BarChip[]{
    const {prefix,nodes}=rowAt(paths,roots),level=prefix.length;
    if(nodes.length<2)return [];
    const opens=!level&&route&&(!route.slug||route.slug==='car-rental');
    return [
      {id:'all',title:t('Все','All'),active:!trail[level],open:()=>opens&&route.root?route.enter():choose(prefix)},
      ...nodes.map(n=>({id:n.id,title:caption(level,n),active:trail[level]===n.id,open:()=>opens?route.enter(n):choose(trail[level]===n.id?prefix:[...prefix,n.id])})),
    ];
  }
  /** Questions of the filter window that every section shares. */
  function questions(paths:Paths,roots:readonly Branch[]){
    const {prefix,nodes}=rowAt(paths,roots),level=prefix.length+1;
    const kinds=nodes.length>1&&trail[prefix.length]&&level<3?nodesAt(paths,level,trail.slice(0,level)):[];
    const named=(i:number)=>[...new Map(paths.filter(p=>p[i]).map(p=>[p[i].id,caption(i,p[i])] as const))];
    return <>
      {!service&&<FilterOptions title={t('Район','Area')} items={areaChoices(areas,t)} values={active} change={setDistricts}/>}
      {kinds.length>1&&<FilterOptions title={t('Вид','Type')} single any={t('Любой','Any')} items={kinds.map(n=>[n.id,caption(level,n)] as const)}
        values={trail[level]?[trail[level]]:[]} change={([id])=>choose(id?[...trail.slice(0,level),id]:trail.slice(0,level))}/>}
      {categories.length>0&&<FilterOptions title={t('Категории','Categories')} items={named(0)} values={categories} change={setCategories}/>}
      {types.length>0&&<FilterOptions title={t('Тип','Type')} items={named(1)} values={types} change={setTypes}/>}
      <PriceRange label={t('Цена, ','Price, ')+currency} until={limit} onUntil={setLimit}/>
    </>;
  }
  const [only,filter]=useState(false);
  const shelf=useContext(AccountShelf);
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


  function matches(row:Listing,path:Path){
    return accepts(path[0].id,path[1].id) && under(path,trail) && (!only||ids.includes(keyOf(row))) && (service||inDistrict(row)) &&
      (!limit||(publishedPrice(price(row))&&price(row)*rate<=Number(limit)+1e-8)) && (!service||!date||(locks?.date===date && !!locks.busy && !locks.busy.has(inventoryResourceId(row.id))));
  }
  function reset(){choose([]);setDistricts([]);setLimit('');filter(false);setDate('')}
  // What the filter window holds; the row of chips and the search show their own state.
  const count=[categories.length,types.length,!service&&near,limit].filter(Boolean).length;
  const chosen=trail.length>(route?.root?1:0);
  // Offers made to order have no price limit or calendar of their own to fail here.
  const narrowed=Boolean(categories.length||types.length||only||chosen);
  const touched=Boolean(count||narrowed||districts.length||date);
  const notice=<>
    {service&&date&&<p role="status" className="text-sm text-muted">{locks?.date!==date?t('Проверяем даты…','Checking dates…'):!locks.busy?t('Календарь недоступен','Calendar unavailable'):t('На эту дату нет отметок о занятости. Точное время согласуйте с исполнителем.','No closure recorded. Supplier confirms time.')}</p>}
    {warning&&<p role="status" className="text-sm text-muted">{t('После обновления страницы избранное может не сохраниться','Saved items available until reload only')}</p>}
  </>;
  function header(destination:string,title?:string){
    // Cars and bikes are one page with chips, so its name stays while the choice changes.
    const pageTitle = route?.root && route.slug !== 'car-rental' ? caption(0, route.root) : title ?? t('Что вы ищете?', 'What are you looking for?');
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
  return {criteria,restore,maxTHB:limit?Number(limit)*ratesPerUsd.THB/rate:undefined,toggle,near,area:districts[0]??'',setArea:(id:string)=>setDistricts(id?[id]:[]),
    chips,questions,accepts,matches,trail,choose,count,narrowed,touched,notice,header,heart,reset,ids,only};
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
