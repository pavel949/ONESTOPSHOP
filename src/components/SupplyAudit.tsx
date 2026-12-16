import {useState,useContext} from 'react'
import {supplyAudit,type SupplyInput} from '../domain/supplyAudit'
import {CatalogState} from '../domain/catalogState'
import {useLanguage} from '../i18n'
import {enumLabel} from '../utils/enumLabels'

export function SupplyAudit(data:SupplyInput){
 const {t,lang}=useLanguage()
 const [area,setArea]=useState('')
 const [risk,setRisk]=useState(true)
 const ready=useContext(CatalogState)==='ready'
 if(!ready)return <p role="status" className="lg:col-span-3">{t('Для оценки ассортимента дождитесь полной загрузки каталога.','Coverage requires a loaded catalogue.')}</p>
 const {rows,areas}=supplyAudit(data,area)
 const labels:Record<string,string>={'housing:rent':t('Аренда жилья','Rentals'),'housing:sale':t('Продажа жилья','Homes for sale'),'fleet:yacht':t('Яхты','Yachts'),'fleet:car':t('Автомобили','Cars')}
 for(const v of data.catalogVerticals)labels['catalog:'+v.id]=(lang==='ru'&&v.titleRu)||v.title
 const list=rows.filter(r=>!risk||r.owners<2||r.unassigned)
 return <details className="min-w-0 lg:col-span-3 rounded-2xl border bg-white p-4">
  <summary className="cursor-pointer font-semibold">{t('Ассортимент и партнёры','Catalogue coverage')} · {enumLabel(data.destinationId,t)}</summary>
  <p className="text-sm my-3">{t('По загруженным карточкам. Аккаунт может управлять несколькими поставщиками. Одобрение не подтверждает наличие. Аренда и продажа одного объекта учитываются отдельно.','Loaded records only. One account may manage multiple suppliers. Approval does not imply availability. Rental and sale are counted separately.')}</p>
  <div className="flex flex-wrap items-center gap-3">
   <select className="border rounded-lg min-h-11 max-w-full px-2" value={area} aria-label={t('Район','Area')} onChange={e=>setArea(e.target.value)}>
    <option value="">{t('Все районы','All areas')}</option>
    {areas.map(a=><option key={a} value={a}>{enumLabel(a,t)}</option>)}
   </select>
   <label className="flex gap-2 items-center min-h-11"><input type="checkbox" checked={risk} onChange={e=>setRisk(e.target.checked)}/>{t('Только без резерва или владельца','Only missing backup or owner')}</label>
  </div>
  {!list.length&&<p>{t('Нет строк по этим условиям','No matching rows')}</p>}
  <ul className="divide-y">{list.map(r=><li key={r.key} className="py-3 text-sm">
   <strong>{labels[r.key]||enumLabel(r.key.slice(8),t)}</strong> · {t('Одобрено','Approved')} {r.approved} · {t('На проверке','Pending')} {r.pending} · {t('Аккаунты','Accounts')} {r.owners}
   <p className="text-amber-900">{!r.approved?r.pending?t('Завершить проверку','Finish review'):t('Найти партнёра','Recruit a partner'):r.unassigned?t('Проверить владельца','Check ownership'):r.owners<2?t('Проверить резервного исполнителя','Check backup coverage'):null}</p>
  </li>)}</ul>
 </details>
}
