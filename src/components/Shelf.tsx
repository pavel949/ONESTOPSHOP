import {createContext,useContext,useEffect,useState,type ReactNode} from 'react';
import {doc,onSnapshot,serverTimestamp,setDoc} from 'firebase/firestore';
import {db} from '../firebase';
import {useLanguage} from '../i18n';
import {services,tourRoots,formats,type Path,type Branch,label} from '../domain/marketTree';
import type {CatalogVertical} from '../types';

type Scope='services'|'experiences';
type Caption={ru:string;en:string;rank:number};
type Store=Record<string,Caption>;
const ref=()=>doc(db,'platformRegistries','storefrontLabels');
const key=(scope:Scope,level:number,id:string)=>JSON.stringify([scope,level,id]);
const Context=createContext<Store>({});
export function ShelfProvider({children}:{children:ReactNode}){
  const [store,set]=useState<Store>({});
  useEffect(()=>onSnapshot(ref(),snap=>{
    const rows=snap.data()?.payload?.labels??{};
    set(Object.fromEntries(Object.entries(rows as Store).filter(([,v])=>typeof v?.en==='string'&&typeof v.ru==='string'&&Number.isFinite(v.rank))));
  },()=>set({})),[]);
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
export function ShelfEditor(){
  const {t,lang}=useLanguage();
  const shelf=useShelf();
  const [scope,setScope]=useState<Scope>('services');
  const [level,setLevel]=useState(0);
  const nodes=scope==='services'?services.map(s=>s.path[level]):level===0?tourRoots:formats;
  const options=[...new Map(nodes.map(n=>[n.id,n])).values()];
  const [id,select]=useState('');
  const item=options.find(n=>n.id===id)??options[0];
  const current=shelf.find(scope,level,item);
  const [message,set]=useState('');
  const [busy,wait]=useState(false);
  return <details className="rounded-xl border p-4 text-sm">
    <summary className="font-semibold cursor-pointer">{t('Названия и порядок категорий витрины','Storefront labels and order')}</summary>
    <p className="my-3">{t('Для всех регионов. Меняет подписи, сохраняя коды услуг и расчёты. У новых вертикалей используйте редактор ниже.','All regions. Preserves billing and service IDs. Edit new verticals below.')}</p>
    <div className="grid gap-2 sm:grid-cols-2">
      <select aria-label={t('Витрина','Storefront')} value={scope} onChange={e=>{setScope(e.target.value as Scope);setLevel(0);select('');set('')}}>
        <option value="services">{t('Услуги','Services')}</option><option value="experiences">{t('Впечатления','Experiences')}</option>
      </select>
      <select aria-label={t('Уровень','Level')} value={level} onChange={e=>{setLevel(Number(e.target.value));select('');set('')}}>
        <option value="0">{t('Категория','Category')}</option>{scope==='services'&&<option value="1">{t('Подкатегория','Subcategory')}</option>}<option value="2">{t('Тип предложения','Offer type')}</option>
      </select>
      <select className="min-w-0" aria-label={t('Элемент витрины','Shelf item')} value={item.id} onChange={e=>{select(e.target.value);set('')}}>
        {options.map(n=><option key={n.id} value={n.id}>{label(n,lang)} · {n.id}</option>)}
      </select>
    </div>
    <form key={key(scope,level,item.id)+JSON.stringify(current)} className="my-3 grid gap-2" onSubmit={async e=>{
      e.preventDefault();
      const data=new FormData(e.currentTarget);
      const ru=String(data.get('ru')).trim(),en=String(data.get('en')).trim(),rank=Number(data.get('rank'));
      if(!ru||!en)return set(t('Укажите оба названия','Enter both names'));
      wait(true);
      try{
        await setDoc(ref(),{id:'storefrontLabels',registryType:'taxonomies',updatedAt:serverTimestamp(),payload:{labels:{[key(scope,level,item.id)]:{ru,en,rank}}}},{merge:true});
        set(t('Витрина обновлена','Storefront updated'));
      }catch{set(t('Ошибка записи в каталог','Catalog write failed'))}finally{wait(false)}
    }}>
      {(['ru','en'] as const).map(l=><label key={l}>{l.toUpperCase()} <input className="border rounded-lg p-2" maxLength={60} required name={l} defaultValue={current?.[l]??item[l]}/></label>)}
      <label>{t('Порядок','Order')} <input name="rank" className="border p-2 rounded-lg" type="number" min="0" max="999" required defaultValue={current?.rank??50}/></label>
      <button disabled={busy} className="bg-teal-900 text-white rounded-lg p-3">{t('Сохранить на витрине','Save to storefront')}</button>
    </form>
    <p role="status">{message}</p>
  </details>
}

export function VerticalEditor({v,save}:{v:CatalogVertical;save:(v:CatalogVertical)=>Promise<void>}){
  const {t}=useLanguage();
  const [message,set]=useState('');
  const [busy,wait]=useState(false);
  return <details><summary className="cursor-pointer py-2 text-teal-900 font-semibold">{t('Изменить вертикаль','Edit vertical')}</summary>
    <form className="grid gap-2" onSubmit={async e=>{
      e.preventDefault();
      const form=new FormData(e.currentTarget);
      const read=(s:string)=>String(form.get(s)??'').trim();
      const subcategories=read('subs').split('\n').map(a=>a.trim()).filter(Boolean);
      if(read('title').length<2||!read('description')||subcategories.length>15||new Set(subcategories.map(s=>s.toLowerCase())).size!==subcategories.length||subcategories.some(s=>s.length>60)||v.subcategories.some(s=>!subcategories.includes(s)))
        return set(t('Сохраните существующие коды. До 15 разных строк по 60 знаков.','Keep existing codes. Up to 15 unique lines of 60 characters.'));
      wait(true);
      try{
        await save({...v,title:read('title'),titleRu:read('titleRu'),description:read('description'),subcategories,sortOrder:Number(read('rank'))});
        set(t('Сохранено','Saved'));
      }catch{set(t('Ошибка сохранения. Обновите страницу.','Save failed. Refresh the page.'))}finally{wait(false)}
    }}>
      {(['title','titleRu','description'] as const).map((k,i)=><label key={k}>{['EN','RU',t('Описание','Description')][i]}
        <input className="block w-full p-2 rounded-lg border" name={k} defaultValue={v[k]} required={k!=='titleRu'} maxLength={[100,120,600][i]}/></label>)}
      <label>{t('Подкатегории по одной на строку. Существующие коды сохраняются.','One subcategory per line. Keep existing codes.')}
        <textarea className="w-full block rounded-lg border p-2" name="subs" defaultValue={v.subcategories.join('\n')}/></label>
      <label>{t('Порядок','Order')} <input type="number" name="rank" min={0} max={999} defaultValue={v.sortOrder} required/></label>
      <button disabled={busy} className="bg-teal-900 text-white rounded-lg p-3">{t('Сохранить изменения','Save changes')}</button>
      <p role="status">{message}</p>
    </form>
  </details>
}
