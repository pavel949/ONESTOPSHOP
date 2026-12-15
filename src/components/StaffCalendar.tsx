import React,{useState} from 'react'
import {destinationDay} from '../domain/destinationClock'
import {addDaysToIso} from '../utils/pricingCalendar'
import {useLanguage} from '../i18n'
import {ManagedCalendar} from './ManagedCalendar'

export function StaffCalendar(){
 const {t}=useLanguage()
 const [day,set]=useState(destinationDay('phuket'))
 const [search,find]=useState('')
 const days=Array.from({length:7},(_,i)=>addDaysToIso(day,i))
 return <main className="max-w-6xl mx-auto p-4 space-y-4">
  <a href="/" className="underline">← OneStopShop</a>
  <h1 className="text-xl font-semibold">{t('Управление фондом','Inventory management')}</h1>
  <div className="flex gap-3 flex-wrap">
   <button className="min-h-11" onClick={()=>set(addDaysToIso(day,-7))}>{t('← Неделя','← Week')}</button>
   <input type="date" value={day} aria-label={t('Начало недели','Week start')} onChange={e=>{if(e.target.value)set(e.target.value)}}/>
   <button className="min-h-11" onClick={()=>set(addDaysToIso(day,7))}>{t('Неделя →','Week →')}</button>
   <input type="search" className="border rounded-lg p-2" placeholder={t('Комплекс или номер','Residence or unit')} value={search} onChange={e=>find(e.target.value)}/>
  </div>
  <ManagedCalendar days={days} orders={[]} properties={[]} search={search}/>
 </main>
}
