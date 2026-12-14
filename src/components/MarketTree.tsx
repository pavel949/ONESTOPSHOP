import {usePage} from './Storefront'
import {publishedPrice} from '../domain/catalogPresentation';
import './storefront.css';
import {AccountShelf} from './AccountShelf';
import {useContext} from 'react';
import {photoFor} from '../data/photos';
import {CategoryArt} from './CategoryArt';
import {useShelf} from './Shelf';
import {useEffect,useState} from 'react';
import {Heart,MapPin} from 'lucide-react';
import {primaryServices,type Branch} from '../domain/marketTree';
import type {ServiceProvider,CatalogOffering,CharterListing,ReviewRecord} from '../types';
import {inventoryResourceId,watchResourcesLockedOn} from '../services/inventory';
import {useCurrency} from '../currency';

type Listing=ServiceProvider|CatalogOffering|CharterListing;
const keyOf=(r:Listing)=>('name' in r?'provider': 'verticalId' in r?'offer':'fleet')+'-'+r.id;
const price=(r:Listing)=>'pricePerDay' in r?r.pricePerDay:r.priceAmount;
export function useBrowse(scope:string,rows:Listing[],date:string,setDate:(date:string)=>void,today:string,service=false){
  const {t}=useLanguage();
  const [trail,choose]=useState<string[]>([]);
  const {currency,ratesPerUsd}=useCurrency();
  const rate=ratesPerUsd[currency]||1;
  useEffect(()=>setLimit(''),[currency]);
  const [limit,setLimit]=useState('');
  const [near,setNear]=useState('');
  const [panel,show]=useState('');
  const [only,filter]=useState(false);
  const shelf=useContext(AccountShelf);
  const kind=service?'services':'experiences';
  const quickIds=usePage(kind).enabled;
  const ids=shelf.items[kind];
  const toggle=(key:string)=>shelf.toggle(kind,key);
  const warning=shelf.warning;
  const [locks,receive]=useState<{date:string;busy:Set<string>|null}>();
  useEffect(()=>{
    if(service && date)return watchResourcesLockedOn(date,busy=>receive({date,busy}));
  },[service,date]);
  useEffect(()=>{
    filter(false);choose([]);setNear('');setLimit('');show('');
  },[scope]);

  const areas=[...new Set(rows.map(r=>r.area?.trim()).filter(Boolean))].sort();
  useEffect(()=>{if(near&&!areas.includes(near))setNear('')},[areas,near]);
  function matches(row:Listing,path:Path){
    return under(path,trail) && (!only||ids.includes(keyOf(row))) && (!near||near===row.area?.trim()) &&
      (!limit||(publishedPrice(price(row))&&price(row)*rate<=Number(limit)+1e-8)) && (!service||!date||(locks?.date===date && !!locks.busy && !locks.busy.has(inventoryResourceId(row.id))));
  }
  function reset(){choose([]);setNear('');setLimit('');filter(false);show('');setDate('')}
  const count=[near,limit,only,trail.length,service&&date].filter(Boolean).length;
  const quick=<>{[['today',t('Сегодня','Today')],['near',t('Район','Area')],['price',t('Цена до','Max price')]].filter(([id])=>quickIds.includes(id)|| (id==='today'?date===today:id==='near'?near:limit)||panel===id).map(([id,title])=>{
    const active=id==='today'?date===today:panel===id||Boolean(id==='near'?near:limit);
    return <button key={id} type="button" aria-pressed={id==='today'?active:undefined} aria-expanded={id==='today'?undefined:panel===id} data-active={active} className={'min-h-11 rounded-xl border border-stone-200 px-2 text-xs font-medium '+(active?'bg-teal-900 text-white':'bg-white')}
      onClick={()=>id==='today'?setDate(active?'':today):show(panel===id?'':id)}>{title}</button>
  })}</>;
  const options=<div className="text-sm space-y-2">
    {panel==='near' && <label className="block">{t('Выберите район','Choose an area')}
      <select value={near} onChange={e=>setNear(e.target.value)} className="block w-full p-2 border rounded-lg">
        <option value="">{t('Все районы','All areas')}</option>
        {areas.map(a=><option key={a}>{a}</option>)}
      </select>
      {!areas.length&&t('В предложениях пока не указаны районы','No areas listed yet')}
    </label>}
    {panel==='price' && <label className="block">{t('Максимальная цена за единицу, ','Maximum unit price, ')+currency}
      <input type="number" min="0" step="any" className="block w-full border rounded-lg p-2" value={limit} onChange={e=>setLimit(e.target.valueAsNumber<0?'':e.target.value)}/>
    </label>}
    <div className="flex flex-wrap gap-2 empty:hidden">
      {[
        {label:near,clear:()=>setNear('')},
        {label:limit&&t('До ','Up to ')+limit+' '+currency,clear:()=>setLimit('')},
        {label:only&&t('Только избранное','Saved only'),clear:()=>filter(false)},
        {label:date&&date.split('-').reverse().join('.'),clear:()=>setDate('')},
      ].map(({label,clear},i)=>label&&<button key={i} type="button" className="min-h-11 px-3 rounded-xl bg-teal-50 text-brand" aria-label={t('Убрать фильтр','Remove filter')+' '+label} onClick={clear}>{label} ×</button>)}
    </div>
    {service&&date&&<p role="status">{locks?.date!==date?t('Проверяем даты…','Checking dates…'):!locks.busy?t('Календарь недоступен','Calendar unavailable'):t('На эту дату нет отметок о занятости. Точное время согласуйте с исполнителем.','No closure recorded. Supplier confirms time.')}</p>}
    {warning&&<p role="status">{t('После обновления страницы избранное может не сохраниться','Saved items available until reload only')}</p>}
  </div>;
  function header(destination:string,title?:string){
    return <header className="space-y-1">
      <div className="flex items-center justify-between"><span className="inline-flex items-center gap-1 text-sm font-semibold text-teal-900"><MapPin size={17}/>{destination}</span>
        <button type="button" className="min-h-11 min-w-11 grid place-items-center" aria-pressed={only} aria-label={t('Только избранное','Saved only')} onClick={()=>filter(!only)}><Heart fill={only?'currentColor':'none'}/></button></div>
      <h1 className="text-2xl font-semibold tracking-tight">{title??t('Что вы ищете?','What are you looking for?')}</h1>
    </header>
  }
  function heart(row:Listing){
    const key=keyOf(row),active=ids.includes(key);
    return <button type="button" className="min-h-11 min-w-11 inline-grid place-items-center text-teal-900 self-end" aria-pressed={active}
      aria-label={(active?t('Убрать из избранного','Remove from saved'):t('В избранное','Save'))+' · '+('name' in row?row.name:row.title)} onClick={()=>toggle(key)}><Heart size={19} fill={active?'currentColor':'none'}/></button>
  }
  const criteria={trail,near,only,limit,currency};
  function restore(value:typeof criteria){
    choose(value.trail);setNear(value.near);filter(value.only);
    setLimit(currency===value.currency?value.limit:'');
  }
  return {criteria,restore,maxTHB:limit?Number(limit)*ratesPerUsd.THB/rate:undefined,toggle,near,setNear,matches,trail,choose,count,quick,options,header,heart,reset,ids,only};
}

export function Picks({rows,reviews,ids,service=false}:{rows:Listing[];reviews:ReviewRecord[];ids:string[];service?:boolean}){
  const {lang,t}=useLanguage();
  const {formatPrice}=useCurrency();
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
  const areas=new Set(rows.filter(r=>ids.includes(keyOf(r))).map(r=>r.area).filter(Boolean));
  const suggested=rows.filter(r=>!popular.includes(r)&&!ids.includes(keyOf(r))&&areas.has(r.area)).slice(0,4);
  function section(title:string,reason:string,list:Listing[]){
    if(!list.length)return null;
    return <section><h2 className="font-semibold text-lg">{title}</h2><p className="text-xs text-slate-600">{reason}</p>
      <div className="mt-2 flex gap-2 overflow-x-auto">{list.map(r=><button key={keyOf(r)} type="button" className="min-w-40 max-w-56 shrink-0 rounded-xl border bg-white p-3 text-left text-sm" onClick={()=>{
        const card=document.getElementById(keyOf(r));card?.focus();card?.scrollIntoView({block:'center'});
      }}>{'name' in r?(lang==='ru'&&r.nameRu||r.name):(lang==='ru'&&r.titleRu||r.title)}<strong className="block text-teal-900">{publishedPrice(price(r))?formatPrice(price(r)):t('Цена по запросу','Price on request')} →</strong></button>)}</div>
    </section>
  }
  return <>{section(t('Популярные предложения','Popular listings'),t('По количеству заказов, за которые оставили отзыв','By reviewed orders'),popular)}
    {section(t('Рекомендуем вам','Recommended for you'),t('В тех же районах, что и ваши избранные предложения','In your saved areas'),suggested)}</>
}
import {useLanguage} from '../i18n';
import {type Path,label,services,formats,under} from '../domain/marketTree';

export function MarketTree({compact=false,paths,trail,choose,roots=primaryServices,scope='services'}:{compact?:boolean;scope?:'services'|'experiences';roots?:Branch[];paths:(Path|[Branch,Branch])[];trail:string[];choose:(value:string[])=>void}){
  const {lang,t}=useLanguage();
  const shelf=useShelf();
  const [expanded,expand]=useState(false);
  const names=[t('Категория','Category'),t('Подкатегория','Subcategory'),t('Тип предложения','Offer type')];
  return <nav aria-label={t('Каталог предложений','Browse listings')} className="space-y-3">
    {names.slice(0,trail.length+1).map((name,i)=>{
      const prefix=trail.slice(0,i);
      const rows=paths.filter(p=>prefix.every((id,j)=>p[j]?.id===id));
      const nodes=new Map<string,Branch>();
      if(!i)for(const n of roots)if(rows.some(p=>p[0].id===n.id))nodes.set(n.id,n);
      for(const p of rows){const node=p[i];if(node)nodes.set(node.id,node)}
      const limit=scope==="services"?9:6;
      const visible=[...nodes.values()].sort((a,b)=>(shelf.find(scope,i,a)?.rank??50)-(shelf.find(scope,i,b)?.rank??50)).filter((n,index)=>i||expanded||index<limit||n.id===trail[i]);
      if(!nodes.size||(compact&&!i&&nodes.size===1&&!trail.length&&rows.every(p=>p[1].id===rows[0][1].id&&p[2]?.id===rows[0][2]?.id)))return null;
      return <div key={i} role="group" aria-label={name}>
        <div className="flex items-center justify-between text-sm font-semibold mb-2">{i?name:scope==='services'?t('Категории услуг','Service categories'):t('Категории впечатлений','Experience categories')}
        {!i&&nodes.size>limit&&<button className="min-h-11 text-sm font-semibold text-teal-900" aria-expanded={expanded} onClick={()=>expand(!expanded)}>{expanded?t('Свернуть категории','Show fewer categories'):t('Все категории','All categories')}</button>}
          {trail[i]&&<button className="min-h-11 text-teal-900 underline" onClick={()=>choose(prefix)}>{t('Все','All')}</button>}</div>
        <div className={i||compact?'flex flex-wrap gap-2':'market-photos grid grid-cols-3 gap-2 '+(visible.length===5?'market-five':'')}>
          {visible.map(n=>{
            const active=trail[i]===n.id;
            const caption=shelf.find(scope,i,n);
            return <button type="button" key={n.id} aria-pressed={active}
              onClick={()=>choose(active?prefix:[...prefix,n.id])}
              className={'min-h-11 min-w-0 break-words rounded-2xl border p-1.5 pb-2 text-xs font-semibold transition-colors sm:text-sm focus-visible:outline-offset-2 '+(active?'border-teal-900 bg-teal-900 text-white':'bg-white border-stone-200 text-slate-800 hover:border-teal-700')}>
              <CategoryArt small={!!i||compact} id={caption?.art||(i?photoFor(n.id,trail[0]):n.id)}/>
              <span className="px-1">{caption?(lang==='ru'?caption.ru:caption.en):!i&&lang==='ru'?(({home:'Уборка и быт',cars:'Авто',law:'Юристы'} as Record<string,string>)[n.id]||n.ru):label(n,lang)}</span>
            </button>
          })}
        </div>

      </div>
    })}
  </nav>
}

export function OfferType({category,value,onChange}:{category?:string;value:string;onChange:(v:string)=>void}){
  const {lang,t}=useLanguage();
  const items=services.filter(s=>s.category===category);
  return <label className="block text-sm">{t('Тип предложения','Offer type')}
    <select className="block w-full min-w-0 rounded-lg border p-2" value={value} onChange={e=>onChange(e.target.value)}>
      {category===undefined ? <>
        <option value="">{t('Программа','Experience')}</option>
        {formats.map(f=><option key={f.id} value={f.id}>{label(f,lang)}</option>)}
      </> : items.map(({path})=><option key={path[2].id} value={path[2].id}>{path.map(n=>label(n,lang)).join(' › ')}</option>)}
    </select>
  </label>
}
