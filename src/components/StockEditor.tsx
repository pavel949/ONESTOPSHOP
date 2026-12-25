import {portfolioSales} from '../data/managedPortfolio'
import {permission,type Scope} from '../domain/stockAccess'
import React,{useState,useEffect} from 'react'
import {authHeaders} from '../services/ledgerClient'
import {type Stock,type Change,type Profile,changeStock,villaIds} from '../domain/managedStock'
import {destinationDay} from '../domain/destinationClock'
import {addDaysToIso} from '../utils/pricingCalendar'
import {useLanguage} from '../i18n'
import apartments from '../data/managedHomes.json'
import {refreshStock} from './StockStore'
import {doc,getDoc} from 'firebase/firestore'
import {db} from '../firebase'
import {LAYANTARA_TERMS_ID,guestNight,readLayantaraTerms} from '../domain/layantaraTerms'

export async function stockApi(body?:{revision:number;change:Change}):Promise<{stock:Stock;revision:number;scope?:Scope}>{
 const response=await fetch('/api/layantara/'+(body?'stock-save':'stock'),{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json',...await authHeaders()},body:JSON.stringify(body??{})})
 if(!response.ok)throw Error(String(response.status))
 const data=await response.json()
 if(!Number.isInteger(data.revision)||!data.stock)throw Error()
 return data
}
export function StockEditor({ids,start,data,reload,saved}:{ids:string[];start:string;data?:{stock:Stock;revision:number;scope?:Scope};reload:()=>void;saved:(d:{stock:Stock;revision:number;scope?:Scope})=>void}){
 const {t,locale}=useLanguage()
 const allowed=(action:string)=>!data?.scope||data.scope.rights.includes(permission(action))
 const initial=allowed('rate')?'rate':allowed('block')?'block':'profile'
 const [calendar,setCalendar]=useState('')
 const [action,setAction]=useState<Change['action']>(initial)
 const [from,setFrom]=useState(start)
 const [until,setUntil]=useState(addDaysToIso(start,1))
 const [long,setLong]=useState(false)
 const [minimum,setMinimum]=useState('')
 const [price,setPrice]=useState('')
 const [busy,setBusy]=useState(false)
 const [message,report]=useState('')
 const [profile,edit]=useState<Profile>({})
 const [villaMarkup,setVillaMarkup]=useState<number|null|undefined>(undefined)
 const unit=ids.length===1?apartments.find(a=>a.id===ids[0]):undefined
 const sale=unit&&portfolioSales.find(s=>s.id===unit.id)
 const villa=ids.some(id=>villaIds.has(id))
 const mixed=villa&&ids.some(id=>!villaIds.has(id))
 const isAdmin=Boolean(data?.scope?.admin)
 const months=[...new Set(ids.map(id=>data?.stock[id]?.monthly??0))]
 const monthly=months.length===1&&months[0]?String(months[0]/100):''
 useEffect(()=>{edit(data?.stock[ids[0]]?.profile??{});setAction(initial);report('')},[ids.join(','),data?.revision])
 useEffect(()=>{setFrom(start);setUntil(addDaysToIso(start,1))},[start])
 useEffect(()=>{
  if(!isAdmin||!villa||mixed){setVillaMarkup(undefined);return}
  let live=true
  getDoc(doc(db,'commercialTerms',LAYANTARA_TERMS_ID)).then(snap=>{
   if(!live)return
   try{setVillaMarkup(snap.exists()?readLayantaraTerms(snap.get('terms')).markupPercent:null)}
   catch{setVillaMarkup(null)}
  },()=>live&&setVillaMarkup(null))
  return()=>{live=false}
 },[isAdmin,villa,mixed])
 const today=destinationDay('phuket')
 const field='min-h-11 rounded-ctl bg-white border border-line px-3 w-full min-w-0'
 if(!data)return <button type="button" className="text-brand underline py-2" onClick={reload}>{t('Загрузить настройки фонда','Load inventory settings')}</button>
 if(!ids.length)return <p className="text-sm">{t('Выберите объекты для изменения цен или блокировки дат. Для редактирования карточки выберите одну квартиру.','Select units to change rates or close dates. Select one apartment to edit its listing.')}</p>
 const villaRate=villa&&!mixed&&(action==='rate'||action==='reset')
 const longStay=villaRate&&long
 const change={longStay,calendar,minimum:Number(minimum),action,from,until,ids,price:price.replace(/\s/g,''),profile}
 const options=[['rate',t('Назначить тариф','Set rate')],...(!villa&&ids.length?[['monthly',t('Цена за месяц','Monthly price')]]:[]),['reset',t('Снять свой тариф','Clear override')],['block',t('Закрыть даты','Block dates')],['release',t('Снять свою блокировку','Remove local block')],...(villa&&!mixed?[['minimum',t('Минимум ночей при заезде','Minimum stay on arrival')],['clearMinimum',t('Снять свой минимум','Clear minimum override')]]:[]),...(unit?[['import',t('Заменить внешнюю занятость','Replace imported occupancy')],['profile',t('Редактировать квартиру','Edit apartment')]]:[])]
 const permitted=options.filter(([v])=>allowed(v))
 if(!permitted.length)return <p>{t('Нет прав для изменения выбранных объектов','No edit access for this selection')}</p>
 async function save(){
   if(!data||busy)return
   try{changeStock(data.stock,change,today)}catch{report(t('Проверьте значения, даты и тип объектов.','Check values, dates and property types.'));return}
   const summary=options.find(o=>o[0]===action)?.[1]+' · '+ids.join(', ')+(action==='monthly'?'\n'+(price.trim()?price.trim()+' ฿ '+t('за месяц','per month'):t('убрать цену за месяц','remove the monthly price')):action==='import'?' '+(calendar.trim()==='CLEAR'?t('Очистить','Clear'):calendar.trim().split('\n').length):action==='profile'?'':'\n'+from+' → '+until)+(action==='rate'?' · '+price+' THB '+(villa?'NET':t('за ночь','per night')):'')
   if(!window.confirm(summary+(villaRate?(longStay?' · 30–365':' · 1–29')+t(' ночей',' nights'):'')+(action==='minimum'?' · '+minimum+t(' ночей',' nights'):'')))return
   setBusy(true)
   try{const updated=await stockApi({revision:data.revision,change});saved(updated);void refreshStock();setPrice('')}
   catch(e){report((e as Error).message==='409'?t('Данные изменены другим сотрудником. Обновите перед повтором.','Inventory changed. Reload before retrying.'):t('Сохранение не подтверждено. Обновите данные.','Save not confirmed. Please refresh.'))}
   finally{setBusy(false)}
 }
 return <fieldset disabled={busy} className="space-y-3 rounded-card p-3 bg-mist min-w-0">
  <legend className="font-semibold">{t('Выбрано','Selected')} · {ids.length}</legend>
  <p className="text-sm break-words">{ids.join(', ')}</p>
  {unit?.ownershipType==='leasehold'&&<p className="text-sm">{t('Форма владения · Лизхолд','Tenure · Leasehold')}
    {sale&&<strong className="block">{t('Цена продажи','Sale price')} · {sale.salePriceTHB.toLocaleString(locale)} ฿</strong>}
  </p>}
  <select aria-label={t('Действие','Action')} className={field} value={action} onChange={e=>{const next=e.target.value as Change['action'];setAction(next);setPrice(next==='monthly'?monthly:'');report('')}}>{permitted.map(([v,label])=><option key={v} value={v}>{label}</option>)}</select>
  {action==='monthly'?<label className="block">{t('Цена гостю за месяц, ฿','Monthly guest price, ฿')}<input inputMode="decimal" className={field} value={price} onChange={e=>setPrice(e.target.value)}/>
   <span className="block text-sm">{t('Гость увидит её на карточке и при поиске от 28 ночей. Пустое поле убирает цену.','Guests see it on the card and in searches of 28 nights or more. An empty field removes the price.')}</span>
  </label>:action==='import'?<label className="block">{t('Только занятые периоды. Одна строка на период, заезд,выезд в формате ГГГГ-ММ-ДД. Заменит весь предыдущий импорт этой квартиры. CLEAR очищает импорт.','One occupied period per line, YYYY-MM-DD,YYYY-MM-DD. Replaces this apartment’s previous import. CLEAR removes imported periods.')}<textarea className={field} rows={5} value={calendar} onChange={e=>setCalendar(e.target.value)}/></label>:action==='profile'&&unit?<div className="grid sm:grid-cols-2 gap-3">
   {(['sqm','floor','bedrooms','bathrooms','capacity'] as const).map((key,i)=><label key={key}>{t(['Площадь, м²','Этаж','Спальни','Санузлы','Максимум гостей'][i],['Area, m²','Floor','Bedrooms','Bathrooms','Guest limit'][i])}
    <input className={field} type="number" value={profile[key]??unit[key]??''} onChange={e=>edit({...profile,[key]:e.target.value===''?undefined:Number(e.target.value)})}/></label>)}
   {(['ru','en'] as const).map(key=><label key={key}>{t('Описание','Description')} · {key.toUpperCase()}<textarea className={field} maxLength={1500} value={profile[key]??''} onChange={e=>edit({...profile,[key]:e.target.value})}/></label>)}
   <div className="col-span-full"><p>{t('Обложка','Cover photo')}</p><div className="flex gap-2 overflow-x-auto">{unit.images.map((image,i)=><button type="button" className="shrink-0 border-4 rounded-ctl aria-pressed:border-brand" key={image} aria-pressed={(profile.cover??unit.images[0])===image} onClick={()=>edit({...profile,cover:image})}><img src={'/bang/apartments/'+image+'.webp'} alt={String(i+1)} className="w-20 h-24 object-cover"/></button>)}</div></div>
  </div>:<>
   <div className="grid sm:grid-cols-2 gap-2">{[from,until].map((v,i)=><label key={i}>{i?t('Выезд · не включён','Check-out · excluded'):t('Первая ночь','First night')}<input className={field} type="date" min={i?addDaysToIso(from||today,1):today} value={v} onChange={e=>{const day=e.target.value;if(i)setUntil(day);else{setFrom(day);if(day>=until&&day)setUntil(addDaysToIso(day,1))}}}/></label>)}</div>
   <div className="flex flex-wrap gap-2">{[[30,t('30 ночей','30 nights')],[90,t('90 ночей','90 nights')],[365,t('Год','One year')]].map(([n,label])=><button key={n} type="button" className="min-h-11 rounded-ctl border border-line bg-white px-3 text-sm aria-pressed:border-brand aria-pressed:text-brand" aria-pressed={until===addDaysToIso(from||today,Number(n))} onClick={()=>setUntil(addDaysToIso(from||today,Number(n)))}>{label}</button>)}</div>
   {villaRate&&<label className="block">{t('Срок проживания','Length of stay')}
    <select className={field} value={long?'long':'short'} onChange={e=>{setLong(e.target.value==='long');setPrice('')}}>
      <option value="short">{t('1–29 ночей','1–29 nights')}</option>
      <option value="long">{t('30–365 ночей','30–365 nights')}</option>
    </select>
    {long&&<span className="block text-sm">{t('Ставка за одну ночь. Для расчёта нужны цены на все ночи проживания.','Nightly rate. Every night of the stay must be priced.')}</span>}
   </label>}
   {action==='minimum'&&<label className="block">{t('Минимум ночей для заездов в этот период (1–29). Более строгие условия курорта сохраняются.','Minimum nights for arrivals in this period (1–29). Stricter resort rules still apply.')}<input className={field} type="number" min={1} max={29} value={minimum} onChange={e=>setMinimum(e.target.value)}/></label>}
   {action==='rate'&&villa&&!mixed&&typeof villaMarkup==='number'&&Number(price.replace(',','.'))>0&&<p>{t('Цена гостю','Guest rate')+' '+(guestNight(villaMarkup,Math.round(Number(price.replace(',','.'))*100))!/100)+' THB'}</p>}
   {action==='rate'&&(mixed?<p>{t('Назначайте нетто вилл и цены квартир отдельно.','Set villa net rates separately from apartment prices.')}</p>:<label className="block">{villa?(isAdmin?(typeof villaMarkup==='number'?t(`Нетто за ночь, THB · гостю +${villaMarkup}%`,`Nightly net THB · guest pays +${villaMarkup}%`):villaMarkup===null?t('Нетто за ночь, THB · условия Layantara не заданы (по запросу)','Nightly net THB · Layantara terms unset (on request)'):t('Нетто за ночь, THB · наценка по условиям Layantara','Nightly net THB · per Layantara terms')):t('Нетто за ночь, THB','Nightly net THB')):t('Цена гостю за ночь, THB','Nightly guest price, THB')}<input inputMode="decimal" className={field} value={price} onChange={e=>setPrice(e.target.value)}/></label>)}
   <p className="text-sm">{t('Изменения не отменяют бронирования. Снятие блокировки не открывает даты, закрытые курортом.','Existing bookings remain intact. Removing a local block cannot reopen resort closures.')}</p>
  </>}
  <button type="button" disabled={busy||action==='rate'&&mixed} className="bg-brand rounded-ctl text-white px-4 min-h-11 disabled:opacity-50" onClick={save}>{t('Проверить и сохранить','Review and save')}</button>
  {message&&<p role="alert">{message} <button type="button" className="underline" onClick={reload}>{t('Обновить','Refresh')}</button></p>}
 </fieldset>
}
