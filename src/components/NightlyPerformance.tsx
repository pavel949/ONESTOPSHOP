import {useState} from 'react'
import {useLanguage} from '../i18n'
import {invoiceUsd} from '../domain/financialSummary'
import {nightlyPerformance} from '../domain/nightlyPerformance'
import type {BookingRecord,Invoice} from '../types'

export function NightlyPerformance({region,ready,bookings,invoices}:{key?:string;region:string;ready:boolean;bookings:BookingRecord[];invoices:Invoice[]}){
 const {t}=useLanguage()
 const [month,setMonth]=useState('')
 const [property,setProperty]=useState('')
 if(!ready)return <p role="status">{t('Аренда · ожидаем синхронизации','Stays · waiting for sync')}</p>
 const a=nightlyPerformance(bookings,invoices,region,month,property)
 const names=new Map(bookings.filter(b=>b.destinationId===region).map(b=>[b.stayId,b.stayTitle]))
 const field='block bg-white border border-line min-h-11 rounded-ctl p-2 max-w-full text-base'
 return <section className="rounded-card border border-line p-4 space-y-3">
  <h3 className="font-semibold text-lg">{t('Посуточная аренда','Nightly stays')} · {region}</h3>
  <div className="flex flex-wrap gap-3">
   <label>{t('Месяц заезда','Arrival month')}<input className={field} type="month" value={month} onChange={e=>setMonth(e.target.value)}/></label>
   <label className="min-w-0">{t('Объект','Property')}<select className={field} value={property} onChange={e=>setProperty(e.target.value)}>
    <option value="">{t('Все объекты','All properties')}</option>
    {a.properties.map(id=><option key={id} value={id}>{names.get(id)||id} · {id}</option>)}
   </select></label>
   <button className="min-h-11 underline" onClick={()=>{setMonth('');setProperty('')}}>{t('Сбросить','Reset')}</button>
  </div>
  <dl className="grid sm:grid-cols-2 xl:grid-cols-4 gap-3">
   {[[t('Подтверждены, включая завершённые','Confirmed incl. completed'),a.confirmed],
   [t('Ожидают решения','Pending'),a.pending],[t('Отменены','Cancelled'),a.cancelled],
   [t('Ночей в бронях','Booked nights'),a.nights],[t('Средний срок, ночей','Average stay, nights'),a.averageStay?.toFixed(1)??'—'],
   [t('Стоимость броней до возвратов','Gross booking value'),invoiceUsd(a.gross)],
   [t('Оплаченные счета','Paid invoices'),a.paid],[t('Комиссия по оплаченным счетам','Commission on paid invoices'),a.paid?invoiceUsd(a.commission):'—']
   ].map(([k,v])=><div key={k} className="rounded-card bg-mist p-3"><dt className="text-sm">{k}</dt><dd className="font-semibold text-lg">{v}</dd></div>)}
  </dl>
  <p className="text-sm">{t('В выборке только бронирования. Заявки и запросы в WhatsApp не учтены. Для группы вилл срок считается один раз.','Only bookings are counted. Enquiries and WhatsApp requests are excluded. Group stays count once.')}</p>
  {!!a.invalid&&<p role="alert">{t('Исключено до сверки','Excluded pending review')} · {a.invalid}</p>}
 </section>
}
