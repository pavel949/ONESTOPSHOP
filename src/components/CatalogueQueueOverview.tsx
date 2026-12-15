import { useState } from 'react';

type Observation = {id:string; title:string; category:string; version:number; missing:string; tariffCount:number; hasRetail:boolean; hasNet:boolean; commissionKnown:boolean};
export default function CatalogueQueueOverview({rows,isRu=true,onFilter}:{rows:Observation[];isRu?:boolean;onFilter:(ids:string[])=>void}) {
  const [query,setQuery]=useState('');
  const [filter,setFilter]=useState<'all'|'missing'|'commercial'>('all');
  const t=(ru:string,en:string)=>isRu?ru:en;
  const commercial=(r:Observation)=>r.hasRetail&&(r.hasNet||r.commissionKnown);
  const missing=(r:Observation)=>!!r.missing.trim()||!commercial(r);
  const apply=(q:string,f:typeof filter)=>{
    const needle=q.trim().toLowerCase();
    onFilter(rows.filter(r=>(!needle||[r.title,r.category,r.id].some(s=>s.toLowerCase().includes(needle)))&&(f==='all'||(f==='missing'?missing(r):commercial(r)))).map(r=>r.id));
  };
  return <div className="space-y-3 rounded-lg border p-3">
    <p className="font-semibold">{t('Заполненность исходных данных','Source data completeness')}</p>
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {[[t('Всего','Total'),rows.length],[t('Есть цена и нетто / комиссия','Retail and net / commission present'),rows.filter(commercial).length],[t('Есть явные пробелы','Known gaps'),rows.filter(missing).length]].map(([label,count])=><div className="rounded border p-2" key={label}><p className="text-xs">{label}</p><strong className="text-xl">{count}</strong></div>)}
    </div>
    <p className="text-sm">{t('Наличие данных не означает проверку. Готовность к утверждению определяется только нативной проверкой версии.','Data presence is not verification. Only native version review establishes approval readiness.')}</p>
    <div className="flex flex-wrap gap-2">
      <input className="rounded border bg-transparent p-2" aria-label={t('Поиск предложений','Search offers')} value={query} onChange={e=>{setQuery(e.target.value);apply(e.target.value,filter)}} placeholder={t('Название, категория, ID','Title, category, ID')}/>
      <select className="rounded border bg-transparent p-2" aria-label={t('Фильтр предложений','Filter offers')} value={filter} onChange={e=>{const f=e.target.value as typeof filter;setFilter(f);apply(query,f)}}>
        <option value="all">{t('Все','All')}</option><option value="missing">{t('С пробелами','Known gaps')}</option><option value="commercial">{t('Есть коммерческие данные','Commercial data present')}</option>
      </select>
    </div>
  </div>;
}

export function CatalogueObservationChecklist({row,isRu=true}:{row:Observation;isRu?:boolean}) {
  const t=(ru:string,en:string)=>isRu?ru:en;
  const fields:[string,boolean][]=[[t('Название','Title'),!!row.title.trim()],[t('Категория','Category'),!!row.category.trim()],[t('Тарифы','Tariffs'),row.tariffCount>0],[t('Розничная цена','Retail price'),row.hasRetail],[t('Нетто или комиссия','Net or commission'),row.hasNet||row.commissionKnown]];
  return <div className="my-2 rounded border p-2 space-y-1">
    <p className="font-medium">{t('Получено из CRM (не проверено)','Received from CRM (not verified)')} · {fields.filter(([,ok])=>ok).length}/{fields.length}</p>
    <ul className="text-sm">{fields.map(([label,ok])=><li key={label}>{ok?'✓':'○'} {label} — {ok?t('есть данные','present'):t('нет данных','missing')}</li>)}</ul>
    <p className="text-sm">{t('Геолокация, права на медиа, документы, условия оплаты и отмены: этот снимок не подтверждает их.','Location, media rights, documents, payment and cancellation: this snapshot does not verify them.')}</p>
  </div>;
}
