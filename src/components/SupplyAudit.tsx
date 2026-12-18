import {SupplyEvidence} from './SupplyEvidence'
import {useState,useContext} from 'react'
import {supplyAudit,type SupplyInput} from '../domain/supplyAudit'
import {CatalogState} from '../domain/catalogState'
import {useLanguage} from '../i18n'
import {enumLabel} from '../utils/enumLabels'

export function SupplyAudit({openPartners,...data}:SupplyInput & {openPartners:()=>void}){
 const {t,lang}=useLanguage()
 const [area,setArea]=useState('')
 const [risk,setRisk]=useState(true)
 const ready=useContext(CatalogState)==='ready'
 if(!ready)return <p role="status" className="lg:col-span-3">{t('Для оценки ассортимента дождитесь полной загрузки каталога.','Coverage requires a loaded catalogue.')}</p>
 const {listings,review,quality,rows,areas}=supplyAudit(data,area)
 const labels:Record<string,string>={'housing:rent':t('Аренда жилья','Rentals'),'housing:sale':t('Продажа жилья','Homes for sale'),'fleet:yacht':t('Яхты','Yachts'),'fleet:car':t('Автомобили','Cars')}
 for(const v of data.catalogVerticals)labels['catalog:'+v.id]=(lang==='ru'&&v.titleRu)||v.title
 const problemLabels={
  owner:t('Указать ответственного','Assign an owner'),title:t('Добавить название','Add a title'),
  image:t('Добавить фотографию','Add a photo'),amount:t('Исправить цену','Correct the price'),
  capacity:t('Проверить вместимость','Check capacity'),onRequest:t('Запросить цену у поставщика','Request a supplier quote'),
  assignment:t('Проверить стадию строительства','Check construction stage')
 }
 const list=rows.filter(r=>!risk||quality.has(r.key)||review.has(r.key)||r.owners<2||r.unassigned)
 return <details className="min-w-0 lg:col-span-3 rounded-2xl border bg-white p-4">
  <summary className="cursor-pointer font-semibold">{t('Ассортимент и партнёры','Catalogue coverage')} · {enumLabel(data.destinationId,t)}{area&&' · '+enumLabel(area,t)}</summary>
  <SupplyEvidence region={data.destinationId} {...{listings,labels,problemLabels}}/>
  <section aria-label={t('Покрытие каталога','Coverage metrics')} className="mt-3 space-y-2 border-t border-line pt-3">
  <h3 className="text-sm font-semibold">{t('Покрытие каталога','Coverage metrics')}</h3>
  <div className="flex flex-wrap items-center gap-3">
   <select className="border rounded-lg min-h-11 max-w-full px-2" value={area} aria-label={t('Район','Area')} onChange={e=>setArea(e.target.value)}>
    <option value="">{t('Все районы','All areas')}</option>
    {areas.map(a=><option key={a} value={a}>{enumLabel(a,t)}</option>)}
   </select>
   <label className="flex gap-2 items-center min-h-11"><input type="checkbox" checked={risk} onChange={e=>setRisk(e.target.checked)}/>{t('Требуют внимания','Needs attention')}</label>
  </div>
  <details className="text-xs text-muted">
   <summary className="min-h-11 cursor-pointer py-3">{t('Как считаются показатели','How coverage is counted')}</summary>
   <p>{t('Считаем загруженные карточки. Один аккаунт может управлять несколькими поставщиками. Аренда и продажа считаются отдельно.','Counts cover loaded listings. An account can manage multiple suppliers. Rentals and sales are counted separately.')}</p>
   <p className="my-2">{t('Демо и неподтверждённые привязки не входят в одобренные. Одобрение не подтверждает наличие.','Demos and unverified links are excluded from approved totals. Approval does not imply availability.')}</p>
  </details>
  {review.size>0&&<button type="button" onClick={openPartners} className="min-h-11 font-semibold text-brand underline">{t('Проверить договоры в CRM партнёров','Review agreements in partner CRM')} →</button>}
  {!list.length&&<p>{t('Нет строк по этим условиям','No matching rows')}</p>}
  <ul className="divide-y">{list.map(r=><li key={r.key} className="py-3 text-sm">
   <strong>{labels[r.key]||enumLabel(r.key.slice(8),t)}</strong> · {t('Одобрено','Approved')} {r.approved} · {t('На проверке','Pending')} {r.pending} · {t('Аккаунты','Accounts')} {r.owners}
   {quality.has(r.key)&&<details className="my-1">
     <summary className="min-h-11 py-3 font-semibold text-brand cursor-pointer">{t('Проверка карточек','Listing checks')} · {quality.get(r.key)?.length}</summary>
     {quality.get(r.key)?.map(x=><div key={x.id} className="my-2 p-3 rounded-xl bg-mist break-words">
       <strong>{x.title}</strong>
       <p className="text-xs text-muted break-all">{x.source}/{x.id}</p>
       <ul>{x.problems.map(problem=><li key={problem} className={problem==='onRequest'?'text-muted':'text-amber-900'}>{problemLabels[problem]}</li>)}</ul>
     </div>)}
   </details>}
   {review.has(r.key)?<details className="mt-2 text-amber-900">
     <summary className="cursor-pointer py-2">{t('Сверить привязку','Review links')} · {review.get(r.key)?.length}</summary>
     {review.get(r.key)?.map(x=><p className="break-words" key={x.id}>{x.title} · {x.reason==='unknown'?t('Договор не загружен','Agreement not loaded'):x.reason==='inactive'?t('Нет действующего одобрения','No current approval'):t('Другой аккаунт, регион или направление','Account, region or track mismatch')}</p>)}
   </details>:<p className="text-amber-900">{!r.approved?r.pending?t('Завершить проверку','Finish review'):t('Найти партнёра','Recruit a partner'):r.unassigned?t('Проверить владельца','Check ownership'):r.owners<2?t('Проверить резервного исполнителя','Check backup coverage'):null}</p>}
  </li>)}</ul>
  </section>
 </details>
}
