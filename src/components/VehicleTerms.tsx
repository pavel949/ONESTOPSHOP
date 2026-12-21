import {saveTerms,migrateTerms} from '../domain/vehicleInventory'
import {useState,useEffect} from 'react'
import {doc,onSnapshot,runTransaction,serverTimestamp} from 'firebase/firestore'
import {db} from '../firebase'
import {useLanguage} from '../i18n'
import {type VehicleTerms,validTerms} from '../domain/vehicleTerms'

type Registry=Record<string,VehicleTerms>
const path=(region:string)=>doc(db,'platformRegistries','vehicles_'+region)
export function useVehicleTerms(region:string){
 const [snapshot,set]=useState({region:'',terms:{} as Registry})
 useEffect(()=>onSnapshot(path(region),s=>set({region,terms:s.data()?.payload?.terms||{}}),()=>set({region,terms:{}})),[region])
 return snapshot.region===region?snapshot.terms:{}
}
const fields=[
 ['insurance','Страховка','Insurance'],['excess','Франшиза','Excess'],['deposit','Залог и способ оплаты','Deposit and accepted payment'],
 ['driver','Возраст и права','Age and licence'],['mileage','Пробег','Mileage'],['fuel','Топливо','Fuel'],
 ['delivery','Выдача и возврат','Pickup and return'],['engine','Двигатель','Engine'],['cancel','Отмена','Cancellation']
] as const
const input='w-full min-h-11 border rounded-ctl px-2 text-sm bg-white'
export function VehicleDetails({id,legacy,region,data,admin,capacity}:{legacy:string[];key?:string;id:string;region:string;data?:VehicleTerms;admin:boolean;capacity?:number}){
 const {t}=useLanguage()
 const [edit,set]=useState<VehicleTerms|null>(null)
 const [pending,busy]=useState(false)
 const [error,fail]=useState(false)
 const [base,remember]=useState('')
 if(!id)return null
 const gear=(v?:string)=>v==='auto'?t('Автомат','Automatic'):v==='manual'?t('Механика','Manual'):''
 async function save(){
  if(!edit||!validTerms(edit)){fail(true);return}
  busy(true)
  try{
   await runTransaction(db,async tx=>{
    const ref=path(region)
    const terms=(await tx.get(ref)).data()?.payload?.terms||{}

    tx.set(ref,{id:ref.id,registryType:'taxonomies',payload:{terms:saveTerms(terms,id,legacy,base,edit)},updatedAt:serverTimestamp()})
   })
   set(null);fail(false)
  }catch{fail(true)}finally{busy(false)}
 }
 const seats=capacity||data?.seats
 return <div className="text-sm space-y-1 break-words w-full">
 <p>{[gear(data?.gear),seats?t('Мест','Seats')+' · '+seats:''].filter(Boolean).join(' · ')}</p>
 <details><summary className="py-2 text-brand cursor-pointer font-semibold">{t('Условия аренды','Rental terms')}</summary>
 {fields.map(([key,ru,en])=><p key={key}><b>{t(ru,en)}</b> · {data?.[key]||t('Уточнить у поставщика','Ask supplier')}</p>)}
 {data?.lateHourThb!==undefined&&validTerms(data)&&<p>
   {t('За каждый начатый час опоздания','Per started hour of late return')} · {data.lateHourThb} THB
   {data.lateGraceMinutes?' · '+t('Льготный период, мин.','Grace period, min')+' '+data.lateGraceMinutes:''}
 </p>}
 {admin&&!edit&&<button type="button" className={input} onClick={()=>{remember(JSON.stringify(data||{}));set(data||{});fail(false)}}>{t('Изменить условия','Edit terms')}</button>}
 {admin&&edit&&<fieldset disabled={pending} className="space-y-2">
 <label>{t('Коробка','Transmission')}<select className={input} value={edit.gear||''} onChange={e=>set({...edit,gear:e.target.value as VehicleTerms['gear']})}><option value="">—</option>{['auto','manual'].map(g=><option key={g} value={g}>{gear(g)}</option>)}</select></label>
 {!capacity&&<label>{t('Мест','Seats')}<input className={input} type="number" min={1} max={99} value={edit.seats??''} onChange={e=>{const next={...edit};if(e.target.value)next.seats=Number(e.target.value);else delete next.seats;set(next)}}/></label>}
 {fields.map(([key,ru,en])=><label key={key}>{t(ru,en)}<input className={input} maxLength={220} value={edit[key]||''} onChange={e=>set({...edit,[key]:e.target.value.trimStart()})}/></label>)}
 <label className="block">{t('Тариф поставщика за начатый час опоздания (THB), пусто — по запросу','Supplier fee per started late hour (THB), blank for on request')}
   <input type="number" className={input} min={0} max={1000000} step={1} value={edit.lateHourThb??''}
     onChange={e=>{const next={...edit};if(e.target.value)next.lateHourThb=Number(e.target.value);else {delete next.lateHourThb;delete next.lateGraceMinutes}set(next)}}/>
 </label>
 {edit.lateHourThb!==undefined&&<label className="block">{t('Льготный период, минут (по умолчанию 0)','Grace period in minutes (default 0)')}
   <input type="number" className={input} min={0} max={1439} step={1} value={edit.lateGraceMinutes??''}
     onChange={e=>{const next={...edit};if(e.target.value)next.lateGraceMinutes=Number(e.target.value);else delete next.lateGraceMinutes;set(next)}}/>
 </label>}
 {error&&<p role="alert">{t('Проверьте поля и обновите данные перед повторным сохранением.','Check fields and reload before saving again.')}</p>}
 <button type="button" className={input} onClick={save}>{t('Опубликовать','Publish')}</button>
 <button type="button" className={input} onClick={()=>set(null)}>{t('Отмена','Cancel')}</button>
 </fieldset>}
 </details>
 {!data?.insurance||!data?.deposit||!data?.driver?<p className="text-xs text-muted">{t('До оплаты уточните страховку, залог и требования к водителю.','Confirm insurance, deposit and licence requirements before payment.')}</p>:null}
 </div>
}

export function MigrateVehicleTerms({region,registry,bindings}:{region:string;registry:Registry;bindings:Parameters<typeof migrateTerms>[1]}){
 const {t}=useLanguage()
 const [busy,setBusy]=useState(false)
 const [error,setError]=useState(false)
 const plan=migrateTerms(registry,bindings)
 if(!plan.moved&&!plan.conflicts.length)return null
 async function migrate(){
   setBusy(true);setError(false)
   try{
     await runTransaction(db,async tx=>{
       const ref=path(region)
       const snap=await tx.get(ref)
       if(!snap.exists()||JSON.stringify(snap.data().payload?.terms)!==JSON.stringify(registry))throw Error('Registry changed')
       tx.update(ref,{'payload.terms':plan.terms,updatedAt:serverTimestamp()})
     })
   }catch{setError(true)}finally{setBusy(false)}
 }
 return <section className="rounded-card bg-mist p-3 text-sm break-words">
   {plan.moved>0&&<button type="button" className="min-h-11 font-semibold text-brand" disabled={busy} onClick={migrate}>
    {t('Перенести совпадающие условия аренды','Migrate matching rental terms')} ({plan.moved})
   </button>}
   {!!plan.conflicts.length&&<p>{t('Оставлены без изменений из-за разных условий','Skipped due to conflicting terms')} · {plan.conflicts.join(', ')}</p>}
   {error&&<p role="alert">{t('Обновите страницу и проверьте доступ','Refresh and check permissions')}</p>}
 </section>
}
