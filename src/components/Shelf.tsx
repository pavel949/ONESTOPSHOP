import {CategoryArt,artwork} from './CategoryArt';
import {branch,primaryServices} from '../domain/marketTree';
import {verticalTermsFromForm} from '../domain/verticalTerms';
import {createContext,useContext,useEffect,useState,type ReactNode} from 'react';
import {firebase,live,type FirestoreSdk,type Sdk} from '../firebaseLazy';
// SDK bindings, filled before use so this module stays out of the first-paint bundle.
let runTransaction!:FirestoreSdk['runTransaction'],doc!:FirestoreSdk['doc'],onSnapshot!:FirestoreSdk['onSnapshot'],serverTimestamp!:FirestoreSdk['serverTimestamp'],setDoc!:FirestoreSdk['setDoc'],db!:Sdk['db'];
const bind=(s:Sdk)=>{({runTransaction,doc,onSnapshot,serverTimestamp,setDoc}=s.fs);db=s.db};
import {useLanguage} from '../i18n';
import {services,tourRoots,formats,type Path,type Branch,label} from '../domain/marketTree';
import type {CatalogVertical} from '../types';

const propertyMenus={
  stays:[branch('all','Все','All'),branch('rent_short','Посуточно','Nightly'),branch('rent_long','Помесячно','Monthly'),branch('buy','Купить','Buy')],
  investments:[branch('all','Все объекты','All properties'),branch('new_builds','Новостройки','Off-plan projects'),branch('resale','Вторичное жильё','Secondary market'),branch('directory','Все комплексы','All projects'),branch('developers','Застройщики','Developers')]
};
type Scope='services'|'experiences'|keyof typeof propertyMenus;

type Caption={ru:string;en:string;rank:number;art?:string};
type Store=Record<string,Caption>;
const ref=()=>doc(db,'platformRegistries','storefrontLabels');
const key=(scope:Scope,level:number,id:string)=>JSON.stringify([scope,level,id]);
// Only fill missing presentation records. Never create offers or rewrite commercial IDs.
async function publishMissing(){
  bind(await firebase());
  const defaults:Store={};
  const add=(scope:Scope,level:number,n:Branch,rank:number)=>{
    const k=key(scope,level,n.id);
    defaults[k]??={ru:n.ru,en:n.en,rank,art:level===0&&artwork.includes(n.id)?n.id:''};
  };
  primaryServices.forEach((n,i)=>add('services',0,n,10+i*5));
  services.forEach(({path})=>path.slice(1).forEach((n,i)=>add('services',i+1,n,50)));
  tourRoots.forEach((n,i)=>add('experiences',0,n,10+i*5));
  formats.forEach(n=>add('experiences',2,n,50));
  for(const scope of ['stays','investments'] as const)propertyMenus[scope].forEach((n,i)=>add(scope,0,n,10+i*5));
  await runTransaction(db,async tx=>{
    const reference=ref();
    const data=(await tx.get(reference)).data();
    const missing=Object.fromEntries(Object.entries(defaults).filter(([id])=>!data?.payload?.labels?.[id]));
    if(Object.keys(missing).length)tx.set(reference,{id:'storefrontLabels',registryType:'taxonomies',updatedAt:serverTimestamp(),payload:{labels:missing}},{merge:true});
  });
}
const Context=createContext<Store>({});
export function ShelfProvider({children}:{children:ReactNode}){
  const [store,set]=useState<Store>({});
  useEffect(()=>live(s=>{bind(s);return onSnapshot(ref(),snap=>{
    const rows=snap.data()?.payload?.labels??{};
    set(Object.fromEntries(Object.entries(rows as Store).filter(([,v])=>typeof v?.en==='string'&&typeof v.ru==='string'&&Number.isFinite(v.rank)&&(!v.art||typeof v.art==='string'))));
  },()=>set({}))}),[]);
  return <Context.Provider value={store}>{children}</Context.Provider>
}
export function useShelf(){
  const rows=useContext(Context);
  const find=(scope:Scope,level:number,n:Branch)=>rows[key(scope,level,n.id)];
  return {find,text:(scope:Scope,path:Path)=>path.map((n,i)=>{
    const v=find(scope,i,n);
    return v?[v.ru,v.en].join(' '):'';
  }).join(' ')};
}
export function PropertyMenu({scope,active,select,counts={}}:{scope:keyof typeof propertyMenus;active:string;select:(id:string)=>void;counts?:Record<string,number>}){
  const {t}=useLanguage();
  const shelf=useShelf();
  const options=propertyMenus[scope].map(n=>({...n,...shelf.find(scope,0,n)})).sort((a,b)=>(a.rank??50)-(b.rank??50));
  return <nav aria-label={t('Категории недвижимости','Property categories')} className="flex overflow-x-auto [scrollbar-width:none] sm:grid sm:grid-cols-3 lg:grid-cols-6 gap-2 sm:gap-2.5 w-full min-w-0 max-sm:[&>button]:shrink-0 max-sm:[&>button]:whitespace-nowrap max-sm:[&>button]:justify-center">
    {options.map(n=>{
      const isSelected=n.id===active;
      return <button key={n.id} type="button" aria-pressed={isSelected} onClick={()=>select(n.id)}
        className={'min-w-0 flex flex-col justify-between min-h-11 overflow-hidden rounded-ctl border text-xs font-semibold transition-colors cursor-pointer '+(isSelected?'bg-brand text-white border-brand shadow-xs':'bg-white text-ink border-line hover:border-brand/60 hover:bg-brand-50/40')}>
        <span className="hidden sm:block shrink-0 w-full [&>span]:aspect-[3/1] [&>span]:rounded-none"><CategoryArt id={n.art||n.id}/></span>
        <span className="flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 px-2 py-2.5 sm:py-2 w-full min-w-0 text-center">
          <span className="min-w-0 break-words text-xs sm:text-sm">{t(n.ru,n.en)}</span>
          {counts[n.id]!=null&&<span className={'text-xs tabular-nums '+(isSelected?'text-white/85':'text-muted')}>· {counts[n.id]}</span>}
        </span>
      </button>;
    })}
  </nav>
}
export function ShelfEditor({verticals=[]}:{verticals?:CatalogVertical[]}){
  const {t,lang}=useLanguage();
  const shelf=useShelf();
  const [scope,setScope]=useState<Scope>('services');
  const [level,setLevel]=useState(0);
  const property=scope==='stays'||scope==='investments';
  const custom=verticals.filter(v=>scope==='services'?['services','mobility'].includes(v.group):['custom','experiences'].includes(v.group)).map(v=>branch(scope==='services'&&v.group==='services'?'catalog:'+v.id:v.id,v.titleRu||v.title,v.title));
  const nodes=property?propertyMenus[scope]:scope==='services'?services.map(s=>s.path[level]):level===0?tourRoots:level===1?[branch('Private Yachts','Частные яхты','Private Yachts'),...verticals.filter(v=>['custom','experiences'].includes(v.group)).flatMap(v=>(v.subcategories||[]).map(s=>branch(s,s,s)))]:formats;
  const roots=new Set(nodes.map(n=>n.id));
  const options=[...new Map([...nodes,...(!level&&!property?custom.filter(n=>!roots.has(n.id)):[])].map(n=>[n.id,n])).values()];
  const [id,select]=useState('');
  const item=options.find(n=>n.id===id)??options[0];
  const current=shelf.find(scope,level,item);
  const [message,set]=useState('');
  const [busy,wait]=useState(false);
  const [preview,show]=useState('');
  return <details className="rounded-card border p-4 text-sm" onChange={e=>{if((e.target as HTMLSelectElement).name!=='art'&&(e.target as HTMLElement).tagName==='SELECT')show('')}}>
    <summary className="font-semibold cursor-pointer">{t('Названия и порядок категорий витрины','Storefront labels and order')}</summary>
    <p className="my-3">{t('Названия изменятся во всех регионах. Коды услуг и расчёты останутся прежними. Новые разделы можно настроить ниже.','All regions. Preserves billing and service IDs. Edit new verticals below.')}</p>
    <button type="button" disabled={busy} className="rounded-ctl px-3 py-2 border text-brand mb-3" onClick={async()=>{
      wait(true);
      try{await publishMissing();set(t('Базовые категории сохранены','Base categories saved'))}
      catch{set(t('Не удалось обновить реестр','Registry update failed'))}finally{wait(false)}
    }}>{t('Добавить недостающие категории в Firebase','Add missing categories to Firebase')}</button>
    <div className="grid gap-2 sm:grid-cols-2">
      <select aria-label={t('Витрина','Storefront')} value={scope} onChange={e=>{setScope(e.target.value as Scope);setLevel(0);select('');set('')}}>
        <option value="stays">{t('Аренда','Stays')}</option><option value="investments">{t('Покупка','Buy')}</option>
        <option value="services">{t('Услуги на месте','Local services')}</option><option value="experiences">{t('Досуг и экскурсии','Tours and activities')}</option>
      </select>
      <select disabled={property} aria-label={t('Уровень','Level')} value={level} onChange={e=>{setLevel(Number(e.target.value));select('');set('')}}>
        <option value="0">{t('Категория','Category')}</option>{!property&&<option value="1">{t('Подкатегория','Subcategory')}</option>}<option value="2">{t('Тип предложения','Offer type')}</option>
      </select>
      <select className="min-w-0" aria-label={t('Элемент витрины','Shelf item')} value={item.id} onChange={e=>{select(e.target.value);set('')}}>
        {options.map(n=><option key={n.id} value={n.id}>{t(n.ru,n.en)} · {n.id}</option>)}
      </select>
    </div>
    <form key={key(scope,level,item.id)+JSON.stringify(current)} className="my-3 grid grid-cols-1 min-w-0 gap-2" onSubmit={async e=>{
      e.preventDefault();
      const data=new FormData(e.currentTarget);
      const ru=String(data.get('ru')).trim(),en=String(data.get('en')).trim(),rank=Number(data.get('rank'));
      if(!ru||!en)return set(t('Укажите оба названия','Enter both names'));
      wait(true);
      try{
        bind(await firebase());
        await setDoc(ref(),{id:'storefrontLabels',registryType:'taxonomies',updatedAt:serverTimestamp(),payload:{labels:{[key(scope,level,item.id)]:{ru,en,rank,art:String(data.get('art')||'')}}}},{merge:true});
        set(t('Витрина обновлена','Storefront updated'));
      }catch{set(t('Не удалось сохранить изменения в каталоге','Catalog write failed'))}finally{wait(false)}
    }}>
      {(['ru','en'] as const).map(l=><label key={l}>{l.toUpperCase()} <input className="w-full min-w-0 border rounded-ctl p-2" maxLength={60} required name={l} defaultValue={current?.[l]??item[l]}/></label>)}
      {<label className="flex flex-wrap min-w-0 items-center gap-3"><span className="w-24"><CategoryArt id={preview||current?.art||item.id}/></span>
        {t('Иллюстрация','Artwork')}<select className="min-w-0 w-full sm:w-auto sm:flex-1 border p-2 rounded-ctl" name="art" defaultValue={current?.art||''} onChange={e=>show(e.target.value||item.id)}>
        <option value="">{t('Автоматически','Automatic')}</option>
        {artwork.map(code=><option key={code} value={code}>{label([...primaryServices,...tourRoots,...propertyMenus.stays,...propertyMenus.investments].find(n=>n.id===code)??branch(code,code,code),lang)}</option>)}
        </select></label>}
      <label>{t('Порядок','Order')} <input name="rank" className="w-full min-w-0 border p-2 rounded-ctl" type="number" min="0" max="999" required defaultValue={current?.rank??50}/></label>
      <button disabled={busy} className="bg-brand text-white rounded-ctl p-3">{t('Сохранить на витрине','Save to storefront')}</button>
    </form>
    <p role="status">{message}</p>
  </details>
}

export function VerticalEditor({v,save}:{v:CatalogVertical;save:(v:CatalogVertical)=>Promise<void>}){
  const {t}=useLanguage();
  const [message,set]=useState('');
  const [busy,wait]=useState(false);
  return <details><summary className="cursor-pointer py-2 text-brand font-semibold">{t('Изменить раздел','Edit vertical')}</summary>
    <form className="grid gap-2" onSubmit={async e=>{
      e.preventDefault();
      const form=new FormData(e.currentTarget);
      const read=(s:string)=>String(form.get(s)??'').trim();
      const subcategories=read('subs').split('\n').map(a=>a.trim()).filter(Boolean);
      if(read('title').length<2||!read('description')||subcategories.length>15||new Set(subcategories.map(s=>s.toLowerCase())).size!==subcategories.length||subcategories.some(s=>s.length>60)||v.subcategories.some(s=>!subcategories.includes(s)))
        return set(t('Оставьте текущие коды без изменений. Можно добавить до 15 строк, в каждой до 60 знаков.','Keep existing codes. Up to 15 unique lines of 60 characters.'));
      const terms=verticalTermsFromForm(read('commissionPct'),read('slaMinutes'));
      if(!terms) return set(t('Комиссия от 0 до 50%, срок ответа от 5 до 10080 минут.','Fee 0–50%, response time 5–10080 minutes.'));
      wait(true);
      try{
        await save({...v,title:read('title'),titleRu:read('titleRu'),description:read('description'),subcategories,sortOrder:Number(read('rank')),...terms});
        set(t('Сохранено','Saved'));
      }catch{set(t('Ошибка сохранения. Обновите страницу.','Save failed. Refresh the page.'))}finally{wait(false)}
    }}>
      {(['title','titleRu','description'] as const).map((k,i)=><label key={k}>{['EN','RU',t('Описание','Description')][i]}
        <input className="block w-full p-2 rounded-ctl border" name={k} defaultValue={v[k]} required={k!=='titleRu'} maxLength={[100,120,600][i]}/></label>)}
      <label>{t('Подкатегории по одной на строку. Существующие коды сохраняются.','One subcategory per line. Keep existing codes.')}
        <textarea className="w-full block rounded-ctl border p-2" name="subs" defaultValue={v.subcategories.join('\n')}/></label>
      <label>{t('Порядок','Order')} <input type="number" name="rank" min={0} max={999} defaultValue={v.sortOrder} required/></label>
      <label>{t('Комиссия платформы, %','Platform fee, %')}
        <input className="block w-full p-2 rounded-ctl border" type="number" name="commissionPct" min={0} max={50} step={0.1} required defaultValue={Math.round((v.commissionRate??0)*1000)/10}/>
        <span className="block text-xs text-muted">{t('Применяется к заказам услуг и впечатлений этого раздела.','Applies to service and experience orders in this vertical.')}</span></label>
      <label>{t('Срок ответа, минут (видит гость)','Response time, minutes (shown to guests)')}
        <input className="block w-full p-2 rounded-ctl border" type="number" name="slaMinutes" min={5} max={10080} step={1} required defaultValue={v.slaMinutes}/></label>
      <button disabled={busy} className="bg-brand text-white rounded-ctl p-3">{t('Сохранить изменения','Save changes')}</button>
      <p role="status">{message}</p>
    </form>
  </details>
}
