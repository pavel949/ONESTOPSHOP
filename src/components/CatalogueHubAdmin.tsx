import CatalogueQueueOverview, { CatalogueObservationChecklist } from './CatalogueQueueOverview';
import { useCallback, useEffect, useState } from 'react';
import CatalogueOwnerReview from './CatalogueOwnerReview';
import type { User } from 'firebase/auth';

type Tariff = {id:string; label:string; price:number|null; net:number|null; currency:string; unit:string};
type Offer = {details?:{description:string;minimumOrSla:string;safety:string;cancellation:string;channelRights:string};observed?:Record<string,boolean>;id:string; supplierId:string; version:number; category:string; title:string; reviewStatus:string; missing:string; mode:string; language:string; capacity:string; schedule:string; tariffs:Tariff[];
  commission:{rate:number|null; status:string; basis:string}|null};

const observation = (o:Offer)=>({observed:o.observed,id:o.id,title:o.title,category:o.category,version:o.version,missing:o.missing,tariffCount:o.tariffs.length,hasRetail:o.tariffs.length>0&&o.tariffs.every(t=>t.price!==null),hasNet:o.tariffs.length>0&&o.tariffs.every(t=>t.net!==null),commissionKnown:o.commission?.rate!=null});

export default function CatalogueHubAdmin({user}:{user:User}) {
  const [offers,setOffers] = useState<Offer[]|null>(null);
  const [error,setError] = useState('');
  const [visibleIds,setVisibleIds]=useState<string[]|null>(null);
  const [nativeReview,setNativeReview]=useState(false);
  const requestReview=useCallback(async(body:Record<string,unknown>)=>{const token=await user.getIdToken();const r=await fetch('/api/admin/catalogue-hub/review',{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store'});if(!r.ok)throw Error('review_unavailable');return r.json()},[user]);
  const [revision,refresh] = useState(0);
  useEffect(()=>{
    const controller = new AbortController();
    setOffers(null);
    setVisibleIds(null);
    setNativeReview(false);
    setError('');
    async function load() {
      try {
        const token = await user.getIdToken();
        const r = await fetch('/api/admin/catalogue-hub',{headers:{Authorization:`Bearer ${token}`},signal:controller.signal,cache:'no-store'});
        if (r.status === 401 || r.status === 403) {
          if(!controller.signal.aborted)setError('Недостаточно прав для закрытого реестра.');
          return;
        }
        if (!r.ok) throw Error('unavailable');
        const data = await r.json();
        if (!Array.isArray(data.offers)) throw Error('unavailable');
        if(!controller.signal.aborted){setOffers(data.offers);setNativeReview(data.nativeReviewAvailable===true);}
      } catch {
        if(!controller.signal.aborted)setError('Реестр временно недоступен или источник не настроен.');
      }
    }
    void load();
    return ()=>controller.abort();
  },[user,revision]);
  const quote=(n:number|null,t:Tariff)=>n===null?'не подтверждено':`${n.toLocaleString('ru-RU')} ${t.currency} ${t.unit}`;
  return <section className="rounded-2xl border border-line p-4 my-4" data-testid="catalogue-hub-admin">
    <header className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-lg font-semibold">Предложения поставщиков</h2>
      <button type="button" className="rounded border border-line px-3 py-2" onClick={()=>{setOffers(null);setError('');refresh(x=>x+1)}}>Обновить</button>
    </header>
    <p className="text-sm">Закрытый список из CRM. Записи не являются опубликованными карточками.</p>
    {error ? <p role="alert">{error}</p> : offers===null ? <p role="status">Загрузка реестра…</p> : <p role="status">Предложений: {offers.length}</p>}
    {offers!==null&&<div key={revision}><CatalogueQueueOverview rows={offers.map(observation)} onFilter={setVisibleIds}/></div>}
    {offers?.filter(o=>visibleIds===null||visibleIds.includes(o.id)).map(o=><details key={`${o.id}:${o.version}`} className="mt-2 border border-line rounded p-2">
      <summary>{o.title || 'Без названия'} · {o.id} · v{o.version} · CRM: {o.reviewStatus} · Не опубликовано</summary>
      <p>{[o.category,o.supplierId,o.mode,o.language,o.capacity,o.schedule].filter(Boolean).join(' · ')}</p>
      {o.details && <dl className="mt-2 space-y-1 text-sm" aria-label="Сведения CRM, не подтверждены">
        {([['Описание',o.details.description],['Минимум / SLA',o.details.minimumOrSla],['Безопасность / страхование',o.details.safety],['Отмена',o.details.cancellation],['Права OSS',o.details.channelRights]] as const).map(([label,value])=><div key={label}><dt className="font-medium">{label}</dt><dd className="whitespace-pre-wrap">{value||'Не подтверждено'}</dd></div>)}
      </dl>}
      {o.tariffs.length ? <ul>{o.tariffs.map(t=><li key={t.id}>{t.label||t.id}: {quote(t.price,t)}; нетто: {quote(t.net,t)}</li>)}</ul> : <p>Тарифы не подтверждены.</p>}
      {o.commission && <p>Комиссия: {o.commission.rate===null ? 'не подтверждена' : `${o.commission.rate}%`} · {o.commission.status} {o.commission.basis}</p>}
      {o.missing && <p>Необходимо проверить: {o.missing}</p>}
      <CatalogueObservationChecklist row={observation(o)} />
      {nativeReview?<CatalogueOwnerReview channel="oss" reference={{supplierId:o.supplierId,offerId:o.id,version:o.version}} request={requestReview}/>:<p className="text-sm">Нативное утверждение пока не подключено.</p>}
    </details>)}
  </section>;
}
