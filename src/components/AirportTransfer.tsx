import {ScheduleDraft} from './RequestReview'
import {BookingDate} from './RequestFields'
import {consumeArrival} from '../domain/arrivalTransfer'
import {useEffect,useState} from 'react'
import {useLanguage} from '../i18n'
import {transferFeeRange,revalidateTransfer,type ReviewedTransfer,type TransferLeg,validTransferSchedule,routes,secondLeg,roundTripPrice,type TransferEstimate} from '../domain/airportTransfer'

function loadEstimate(key:string,signal:AbortSignal):Promise<TransferEstimate>{
 return fetch('/api/transfers/estimate',{method:'POST',headers:{'Content-Type':'application/json'},body:key,signal:signal})
    .then(async r=>{
      if(!r.ok)throw Error()
      const quote=await r.json()
      if(typeof quote?.night!=='boolean')throw Error()
      if(quote.price!==null)transferFeeRange(quote.price)
      return quote
    })
}

export function verifyTransferReview(review:ReviewedTransfer){
 return revalidateTransfer(review,leg=>loadEstimate(JSON.stringify(leg),AbortSignal.timeout(10000)))
}

function useLegEstimate(key:string,retry:number){
 const [result,save]=useState<{key:string;quote:TransferEstimate|null}>()
 const q=result?.key===key?result.quote:undefined
 useEffect(()=>{
   if(!key){save(undefined);return}
   const c=new AbortController()
   const timer=setTimeout(()=>c.abort(),10000)
   let active=true
   save(undefined)
   loadEstimate(key,c.signal).then(quote=>{
      if(active)save({key,quote})
    }).catch(()=>{if(active)save({key,quote:null})})
   return ()=>{active=false;c.abort();clearTimeout(timer)}
 },[key,retry])
 return q
}

export function AirportTransfer({today,request,submitted,searchDate=''}:{searchDate?:string;submitted?:boolean;today:string;request:(title:string,date:string,message:string,review:ReviewedTransfer,relatedBookingId?:string)=>void}){
 const {t}=useLanguage()
 const [zone,setZone]=useState(-1),[van,setVan]=useState(false),[people,count]=useState(1),[seats,chairs]=useState(0)
 const [date,day]=useState(searchDate),[time,hour]=useState(''),[back,reverse]=useState(false),[domestic,terminal]=useState(false)
 const [bags,setBags]=useState(''),[round,setRound]=useState(false)
 const [returnDate,setReturnDate]=useState(''),[returnTime,setReturnTime]=useState('')
 const [address,place]=useState(''),[flight,code]=useState(''),[error,warn]=useState(false)
 const [arrivalBookingId,linkArrival]=useState<string>()
 useEffect(()=>{
   const draft=consumeArrival()
   if(draft){day(draft.arrival);count(draft.people);setVan(draft.people>3);place('Layantara Villa Resort');linkArrival(draft.relatedBookingId)}
 },[])
 // A restored trip or an edited pickup date takes precedence over later search changes.
 useEffect(()=>{if(searchDate)day(current=>current||searchDate)},[searchDate])
 const first={zone,van,people,seats,time,returning:back}
 const luggage=bags===''?undefined:bags==='16+'?bags:Number(bags)
 const outbound:TransferLeg={...first,date,bags:luggage}
 const inbound:TransferLeg={...secondLeg(first,returnTime),date:returnDate,bags:luggage}
 const key=zone>=0&&time?JSON.stringify(outbound):''
 const secondKey=key&&round&&returnTime?JSON.stringify(inbound):''
 const [retry,again]=useState(0)
 const q=useLegEstimate(key,retry)
 const second=useLegEstimate(secondKey,retry)
 const pending=!!key&&q===undefined||!!secondKey&&second===undefined
 const airport=domestic?t('HKT · Внутренний терминал','HKT · Domestic'):t('HKT · Международный терминал','HKT · International')
 const route=routes[zone]
 const area=route?t(route[0],route[1]):''
 const title=back?area+' → '+airport:airport+' → '+area
 const car=van?t('Минивэн','Van'):t('Седан','Sedan')
 const format=(amount?:{min:number;max:number}|null)=>amount?(amount.min===amount.max?amount.min:amount.min+'–'+amount.max)+' ฿':t('Цена по запросу','Price on request')
 const legPrice=(leg?:TransferEstimate|null)=>{
   const price=leg?.price
   if(!price)return format(null)
   const fees=transferFeeRange(price)
   if(!fees.max)return format(price)
   return format(price)+' ('+t('проезд','fare')+' '+price.base+' ฿ + '+t('кресла','child seats')+' '+format(fees)+')'
 }
 const price=legPrice(q)
 const total=format(roundTripPrice(q,second))
 const bagNote=[q,secondKey?second:null].some(x=>x?.baggage==='review')
   ?t('Нужно подобрать автомобиль под объём багажа. Уточним стоимость по запросу.','We need to check which vehicle fits your bags. Request a quote.')
   :[q,secondKey?second:null].some(x=>x?.baggage==='unverified')
     ?t('Вместимость багажника подтвердит перевозчик.','The operator will confirm luggage space.'):''
 const bagInfo=t('Мест багажа','Bags')+' · '+(bags||t('Уточнить','To be confirmed'))
 const returnInfo=round?[back?airport+' → '+area:area+' → '+airport,returnDate+' '+returnTime+' (UTC+7)',legPrice(second),second?.night?t('Ночной возврат, тариф 8 ч','Night return, 8h rate'):'',t('Итого за обе поездки','Round-trip estimate')+' · '+total].filter(Boolean).join(' · '):''
 const field='block w-full min-w-0 rounded-ctl border border-line px-3 min-h-11 mt-1 bg-white text-base'
 const opts=(n:number,start:number)=>Array.from({length:n},(_,i)=><option key={i} value={i+start}>{i+start}</option>)
 const [checking,check]=useState(false)
 const [changed,notify]=useState(false)
 const [step,go]=useState(1)
 const move=(form:HTMLFormElement,next:number)=>{
   go(next);warn(false)
   requestAnimationFrame(()=>form.querySelector<HTMLElement>('[data-step]')?.focus())
 }
 return <form data-transfer="" className="rounded-card border border-line bg-mist p-4 space-y-4 text-sm" onSubmit={async e=>{
   e.preventDefault()
   if(checking)return
   const form=e.currentTarget
   if(zone<0||zone>=routes.length||!Number.isInteger(zone)||!validTransferSchedule(date,time,round?{date:returnDate,time:returnTime}:undefined)){
     move(e.currentTarget,1);warn(true);return
   }
   if(step<3){move(e.currentTarget,step+1);return}
   if(!key||pending||!address.trim()){warn(true);return}
   warn(false)
   check(true)
   const review:ReviewedTransfer={outbound,quote:q??null,...(round?{inbound:{leg:inbound,quote:second??null}}:{})}
   const verified=await verifyTransferReview(review)
   if(!form.isConnected)return
   check(false)
   if(!verified){
     notify(true)
     again(i=>i+1)
     return
   }
   if(!validTransferSchedule(date,time,round?{date:returnDate,time:returnTime}:undefined)){
     move(form,1);warn(true);return
   }
   notify(false)
   request(t('Трансфер','Transfer')+' · '+title,date,[title,address.trim(),date+' '+time+' (UTC+7)',flight.trim(),bagInfo,bagNote,car+' · '+t('Пассажиров','Passengers')+': '+people,t('Детских кресел','Child seats')+': '+seats,q?.night?t('Ночной возврат, тариф 8 ч','Night return, 8h rate'):'',t('Предварительная цена','Estimated fare')+' · '+price,returnInfo].filter(Boolean).join('\n'),review,arrivalBookingId)
 }}>
 <fieldset disabled={checking} className="min-w-0 space-y-4">
 <h2 className="font-semibold text-xl">{t('Трансфер в аэропорт Пхукета и обратно','Phuket airport transfers')}</h2>
 <p>{t('Топливо включено. Время местное.','Fuel included. All times are local.')}</p>
 {!submitted&&<ScheduleDraft id="airport-hkt" today={today} data={{date,start:time,zone:String(zone),van:String(+van),adults:String(people),seats:String(seats),bags,round:String(+round),back:String(+back),domestic:String(+domestic),...(round?{returnDate,end:returnTime}:{})}} apply={d=>{
   const n=Math.min(8,Number(d.adults)||1)
   setZone(d.zone!==undefined&&+d.zone<routes.length?+d.zone:-1)
   reverse(d.back==='1');terminal(d.domestic==='1');day(d.date||'');hour(d.start||'')
   setRound(d.round==='1');setReturnDate(d.returnDate||'');setReturnTime(d.end||'')
   count(n);chairs(Math.min(n,Number(d.seats)||0));setVan(n>3||d.van==='1');setBags(d.bags||'');go(1)
 }}/>}
 <h3 tabIndex={-1} data-step="" className="font-semibold text-base scroll-mt-32">{step}/3 · {step===1?t('Маршрут и время','Route and time'):step===2?t('Пассажиры и автомобиль','Passengers and vehicle'):t('Детали встречи','Meeting details')}</h3>
 {step>1&&<p>{title} · {date} · {time}</p>}
 <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 [&>label]:min-w-0">
 {step===1&&<>
 <label>{t('Направление','Direction')}<select className={field} value={Number(back)} onChange={e=>reverse(e.target.value==='1')}><option value="0">{t('Из аэропорта','From airport')}</option><option value="1">{t('В аэропорт','To airport')}</option></select></label>
 <label>{t('Терминал аэропорта Пхукета','HKT terminal')}<select className={field} value={Number(domestic)} onChange={e=>terminal(e.target.value==='1')}><option value="0">{t('Международный','International')}</option><option value="1">{t('Внутренний','Domestic')}</option></select></label>
 <label>{back?t('Откуда','Pickup area'):t('Куда','Destination')}<select required className={field} value={zone<0?'':zone} onChange={e=>setZone(Number(e.target.value))}><option disabled value="">{t('Выберите район','Choose area')}</option>{routes.map(([ru,en],i)=><option key={en} value={i}>{t(ru,en)}</option>)}</select></label>
 <label>{t('Дата поездки','Pickup date')}<BookingDate required type="date" min={today} className={field} value={date} onChange={e=>day(e.target.value)}/></label>
 {searchDate&&date!==searchDate&&<button type="button" className="min-h-11 underline text-brand" onClick={()=>day(searchDate)}>
  {t('Взять дату из поиска','Use search date')} · {searchDate}
 </button>}
 <label>{t('Время подачи','Pickup time')}<input required type="time" className={field} value={time} onChange={e=>hour(e.target.value)}/></label>
 <label className="flex gap-2 items-center min-h-11"><input type="checkbox" checked={round} onChange={e=>setRound(e.target.checked)}/>{t('Запросить и обратную поездку','Also request a return trip')}</label>
 {round&&<>
 <label>{t('Дата обратной поездки','Return date')}<BookingDate required type="date" min={date||today} className={field} value={returnDate} onChange={e=>setReturnDate(e.target.value)}/></label>
 <label>{t('Время обратной поездки','Return time')}<input required type="time" className={field} value={returnTime} onChange={e=>setReturnTime(e.target.value)}/></label>
 <p className="self-center">{t('Тот же маршрут в обратную сторону, тот же класс автомобиля и количество детских кресел.','Reverse route with the same vehicle class and number of child seats.')}</p>
 </>}
 </>}
 {step===2&&<>
 <label>{t('Пассажиры, включая детей','Passengers including children')}<select className={field} value={people} onChange={e=>{const n=Number(e.target.value);count(n);if(n>3)setVan(true);chairs(Math.min(seats,n))}}>{opts(8,1)}</select></label>
 <label>{t('Автомобиль','Vehicle')}<select className={field} value={Number(van)} onChange={e=>setVan(e.target.value==='1')}><option value="0" disabled={people>3}>{t('Седан','Sedan')} · 1–3</option><option value="1">{t('Минивэн','Van')} · 1–8</option></select></label>
 <label>{t('Детские кресла','Child seats')}<select className={field} value={seats} onChange={e=>chairs(Number(e.target.value))}>{opts(people+1,0)}</select></label>
 <label>{t('Мест багажа','Bags')}<select className={field} value={bags} onChange={e=>setBags(e.target.value)}><option value="">{t('Уточню позже','Confirm later')}</option>{opts(16,0)}<option value="16+">16+</option></select></label>
 </>}
 {step===3&&<>
 <label>{t('Номер рейса, если известен','Flight number if known')}<input className={field} value={flight} maxLength={20} onChange={e=>code(e.target.value)}/></label>
 <label className="sm:col-span-2">{t('Отель, вилла, пирс или адрес','Hotel, villa, pier or address')}<input required className={field} value={address} maxLength={240} onChange={e=>place(e.target.value)}/></label>
 </>}
 </div>
 {step===2&&<> <p>{t('Для детей до 6 лет заранее закажите кресло. Стоимость за каждое','Please reserve seats for children under 6 in advance. Each seat costs')} 280–420 ฿.</p>
 </>}
 {(q?.night||second?.night)&&<p>{t('Возврат в аэропорт с 22:00 до 06:00 рассчитан по тарифу за 8 часов. Уточним условия до подтверждения.','Airport returns from 22:00 to 06:00 use the 8-hour rate. We will verify terms before confirmation.')}</p>}
 <div role="status" className="font-semibold text-lg text-brand">
   {!key?t('Выберите район и время для расчёта','Choose an area and time for a quote'):
    pending?t('Рассчитываем стоимость…','Calculating fare…'):
    round?<><p>{t('Первая поездка','First leg')} · {price}</p>
      {secondKey?<><p>{t('Обратная поездка','Return leg')} · {legPrice(second)}</p>
        <p>{t('Итого за обе поездки','Round-trip estimate')} · {total}</p></>:
        <p>{t('Укажите время обратной поездки','Enter the return time')}</p>}</>:
    t('Ориентир за одну поездку','One-way estimate')+' · '+price}
 </div>
 {bagNote&&<p role="status">{bagNote}</p>}
 {error&&<p role="alert">{t('Проверьте адрес и время. Обратная поездка должна быть позже первой.','Check the address and future pickup time. Return must follow pickup.')}</p>}
 {(q===null||second===null)&&<button type="button" className="min-h-11 underline" onClick={()=>again(i=>i+1)}>{t('Повторить расчёт','Retry quote')}</button>}
 {step>1&&<button type="button" className="min-h-12 px-3 underline" onClick={e=>move(e.currentTarget.form!,step-1)}>{t('Назад','Back')}</button>}
 <button disabled={pending&&step===3} type="submit"   className="bg-brand text-white font-semibold rounded-ctl px-5 min-h-12">{step===1?t('Выбрать автомобиль','Choose vehicle'):step===2?t('Указать место встречи','Add meeting details'):t('Перейти к заявке','Continue to request')} →</button>
 {step===3&&<p>{t('На следующем шаге проверьте контакты и отправьте заявку. Поездку подтвердит специалист.','Review contact details and send your request next. A manager will confirm the trip.')}</p>}
 </fieldset>
 {checking&&<p role="status">{t('Проверяем тариф…','Checking fare…')}</p>}
 {changed&&!checking&&<p role="alert">{t('Не удалось подтвердить прежнюю цену. Проверьте обновлённый расчёт перед продолжением.','The previous fare could not be confirmed. Review the updated estimate before continuing.')}</p>}
 </form>
}
