import {consumeArrival} from '../domain/arrivalTransfer'
import {useEffect,useState} from 'react'
import {useLanguage} from '../i18n'
import {routes,type TransferEstimate} from '../domain/airportTransfer'

export function AirportTransfer({today,request}:{today:string;request:(title:string,date:string,message:string)=>void}){
 const {t}=useLanguage()
 const [zone,setZone]=useState(-1),[van,setVan]=useState(false),[people,count]=useState(1),[seats,chairs]=useState(0)
 const [date,day]=useState(''),[time,hour]=useState(''),[back,reverse]=useState(false),[domestic,terminal]=useState(false)
 const [address,place]=useState(''),[flight,code]=useState(''),[error,warn]=useState(false)
 useEffect(()=>{
   const draft=consumeArrival()
   if(draft){day(draft.arrival);count(draft.people);setVan(draft.people>3);place('Layantara Villa Resort')}
 },[])
 const key=zone>=0&&time?JSON.stringify({zone,van,people,seats,time,returning:back}):''
 const [result,save]=useState<{key:string;quote:TransferEstimate|null}>()
 const [retry,again]=useState(0)
 const q=result?.key===key?result.quote:undefined
 useEffect(()=>{
   if(!key){save(undefined);return}
   const c=new AbortController()
   const timer=setTimeout(()=>c.abort(),10000)
   let active=true
   save(undefined)
   fetch('/api/transfers/estimate',{method:'POST',headers:{'Content-Type':'application/json'},body:key,signal:c.signal})
    .then(async r=>{
      if(!r.ok)throw Error()
      const quote=await r.json()
      if(typeof quote?.night!=='boolean'||(quote.price!==null&&(!Number.isSafeInteger(quote.price?.min)||!Number.isSafeInteger(quote.price?.max)||quote.price.min<=0||quote.price.max<quote.price.min)))throw Error()
      if(active)save({key,quote})
    }).catch(()=>{if(active)save({key,quote:null})})
   return ()=>{active=false;c.abort();clearTimeout(timer)}
 },[key,retry])
 const airport=domestic?t('HKT · Внутренний терминал','HKT · Domestic'):t('HKT · Международный терминал','HKT · International')
 const route=routes[zone]
 const area=route?t(route[0],route[1]):''
 const title=back?area+' → '+airport:airport+' → '+area
 const car=van?t('Минивэн','Van'):t('Седан','Sedan')
 const amount=q?.price
 const price=amount?(amount.min===amount.max?amount.min:amount.min+'–'+amount.max)+' ฿':t('Цена по запросу','Price on request')
 const field='block w-full min-w-0 rounded-xl border border-line px-3 min-h-11 mt-1 bg-white text-base'
 const opts=(n:number,start:number)=>Array.from({length:n},(_,i)=><option key={i} value={i+start}>{i+start}</option>)
 return <form data-transfer="" className="rounded-2xl border border-line bg-mist p-4 space-y-4 text-sm" onSubmit={e=>{
   e.preventDefault()
   if(!key||q===undefined||!address.trim()||!date||Date.parse(date+'T'+time+':00+07:00')<=Date.now()){warn(true);return}
   warn(false)
   request(t('Трансфер','Transfer')+' · '+title,date,[title,address.trim(),date+' '+time+' (UTC+7)',flight.trim(),car+' · '+t('Пассажиров','Passengers')+': '+people,t('Детских кресел','Child seats')+': '+seats,q?.night?t('Ночной возврат, тариф 8 ч','Night return, 8h rate'):'',t('Предварительная цена','Estimated fare')+' · '+price].filter(Boolean).join('\n'))
 }}>
 <h2 className="font-semibold text-xl">{t('Трансфер в аэропорт Пхукета и обратно','Phuket airport transfers')}</h2>
 <p>{t('Одна поездка в одну сторону. Топливо включено. Время местное.','One-way trip including fuel. All times are local.')}</p>
 <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 [&>label]:min-w-0">
 <label>{t('Направление','Direction')}<select className={field} value={Number(back)} onChange={e=>reverse(e.target.value==='1')}><option value="0">{t('Из аэропорта','From airport')}</option><option value="1">{t('В аэропорт','To airport')}</option></select></label>
 <label>{t('Терминал HKT','HKT terminal')}<select className={field} onChange={e=>terminal(e.target.value==='1')}><option value="0">{t('Международный','International')}</option><option value="1">{t('Внутренний','Domestic')}</option></select></label>
 <label>{back?t('Откуда','Pickup area'):t('Куда','Destination')}<select required className={field} value={zone<0?'':zone} onChange={e=>setZone(Number(e.target.value))}><option disabled value="">{t('Выберите район','Choose area')}</option>{routes.map(([ru,en],i)=><option key={en} value={i}>{t(ru,en)}</option>)}</select></label>
 <label>{t('Дата поездки','Pickup date')}<input required type="date" min={today} className={field} value={date} onChange={e=>day(e.target.value)}/></label>
 <label>{t('Время подачи','Pickup time')}<input required type="time" className={field} value={time} onChange={e=>hour(e.target.value)}/></label>
 <label>{t('Номер рейса, если известен','Flight number if known')}<input className={field} value={flight} maxLength={20} onChange={e=>code(e.target.value)}/></label>
 <label>{t('Пассажиры, включая детей','Passengers including children')}<select className={field} value={people} onChange={e=>{const n=Number(e.target.value);count(n);if(n>3)setVan(true);chairs(Math.min(seats,n))}}>{opts(8,1)}</select></label>
 <label>{t('Автомобиль','Vehicle')}<select className={field} value={Number(van)} onChange={e=>setVan(e.target.value==='1')}><option value="0" disabled={people>3}>{t('Седан','Sedan')} · 1–3</option><option value="1">{t('Минивэн','Van')} · 1–8</option></select></label>
 <label>{t('Детские кресла','Child seats')}<select className={field} value={seats} onChange={e=>chairs(Number(e.target.value))}>{opts(people+1,0)}</select></label>
 <label className="sm:col-span-2">{t('Отель, вилла, пирс или адрес','Hotel, villa, pier or address')}<input required className={field} value={address} maxLength={240} onChange={e=>place(e.target.value)}/></label>
 </div>
 <p>{t('Для детей до 6 лет заранее закажите кресло. Стоимость за каждое','Please reserve seats for children under 6 in advance. Each seat costs')} 280–420 ฿.</p>
 {q?.night&&<p>{t('Возврат в аэропорт с 22:00 до 06:00 рассчитан по тарифу за 8 часов. Уточним условия до подтверждения.','Airport returns from 22:00 to 06:00 use the 8-hour rate. We will verify terms before confirmation.')}</p>}
 <div role="status" className="font-semibold text-lg text-brand">{q?t('Ориентир за поездку','Estimated trip total')+' · '+price:q===null?t('Цена по запросу','Price on request'):key?t('Рассчитываем стоимость…','Calculating fare…'):t('Выберите район и время для расчёта','Choose an area and time for a quote')}</div>
 {error&&<p role="alert">{t('Проверьте адрес и укажите будущее время подачи.','Check the address and choose a future pickup time.')}</p>}
 {q===null&&<button type="button" className="min-h-11 underline" onClick={()=>again(i=>i+1)}>{t('Повторить расчёт','Retry quote')}</button>}
 <button disabled={!!key&&q===undefined} type="submit"  className="bg-brand text-white font-semibold rounded-xl px-5 min-h-12">{t('Перейти к заявке','Continue to request')} →</button>
 <p>{t('На следующем шаге проверьте контакты и отправьте заявку. Поездку подтвердит менеджер.','Review contact details and send your request next. A manager will confirm the trip.')}</p>
 </form>
}
