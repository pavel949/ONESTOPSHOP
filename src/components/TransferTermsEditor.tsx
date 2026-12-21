import {useEffect,useState} from 'react'
import {doc,getDocFromServer,type DocumentSnapshot} from 'firebase/firestore'
import {saveCommercialTerms} from '../services/commercialTerms'
import {db} from '../firebase'
import {useLanguage} from '../i18n'
import {routes} from '../domain/airportTransfer'
import {guestFare,readTransferTerms,TRANSFER_TERMS_ID,type TransferTariff,type TransferTerms} from '../domain/transferTerms'

// Staff editor for airport transfer nets, markup and supplements. The document is readable by staff
// only; guests see the computed price from the server and never the net, the markup or the supplier.
type Pair={sedan:string;van:string}
type Form={supplier:string;source:string;verifiedAt:string;markup:string;seatMin:string;seatMax:string;night:Pair;zones:Pair[];tariffs:TransferTariff[]}
const ref=()=>doc(db,'commercialTerms',TRANSFER_TERMS_ID)
const str=(n:number|null|undefined)=>n==null?'':String(n)
const emptyForm=():Form=>({supplier:'',source:'',verifiedAt:'',markup:'',seatMin:'',seatMax:'',night:{sedan:'',van:''},zones:routes.map(()=>({sedan:'',van:''})),tariffs:[]})
const toForm=(v:TransferTerms):Form=>({
 supplier:v.supplier,source:v.source,verifiedAt:v.verifiedAt,markup:String(v.markupPercent),
 seatMin:str(v.childSeatNet?.min),seatMax:str(v.childSeatNet?.max),
 night:{sedan:str(v.nightNet.sedan),van:str(v.nightNet.van)},
 zones:v.zones.map(z=>({sedan:str(z.sedan),van:str(z.van)})),tariffs:v.tariffs,
})
// Empty means "price on request". Anything else must be a whole number; the strict reader decides.
const num=(s:string)=>s.trim()===''?null:Number(s.trim())
const fromForm=(f:Form)=>readTransferTerms({
 supplier:f.supplier,source:f.source,verifiedAt:f.verifiedAt,markupPercent:Number(f.markup),
 zones:f.zones.map(z=>({sedan:num(z.sedan),van:num(z.van)})),
 nightNet:{sedan:num(f.night.sedan),van:num(f.night.van)},
 childSeatNet:f.seatMin.trim()===''&&f.seatMax.trim()===''?null:{min:num(f.seatMin),max:num(f.seatMax)},
 tariffs:f.tariffs,
})
const cell='w-24 min-h-11 rounded-ctl border bg-white px-2 text-sm'
const wide='w-full min-h-11 rounded-ctl border bg-white px-2 text-sm'

export default function TransferTermsEditor(){
 const {t,lang}=useLanguage()
 const [form,setForm]=useState<Form|null>(null)
 const [state,setState]=useState<'loading'|'ready'|'failed'>('loading')
 const [message,setMessage]=useState('')
 const [paste,setPaste]=useState('')
 const [busy,setBusy]=useState(false)
 const [reviewed,setReviewed]=useState<DocumentSnapshot>()
 useEffect(()=>{
  let live=true
  getDocFromServer(ref()).then(s=>{
   if(!live)return
   let next=emptyForm()
   try{if(s.exists())next=toForm(readTransferTerms(s.get('terms')))}catch{setMessage(t('Сохранённые условия не прошли проверку. Исправьте и сохраните заново.','Stored terms failed validation. Correct and save them again.'))}
   setReviewed(s);setForm(next);setState('ready')
  },()=>live&&setState('failed'))
  return()=>{live=false}
 },[])
 if(state==='loading')return <p role="status" className="text-sm text-muted">{t('Загружаем условия трансфера…','Loading transfer terms…')}</p>
 if(state==='failed'||!form)return <p role="alert" className="text-sm text-danger">{t('Не удалось загрузить условия трансфера.','Could not load transfer terms.')}</p>
 const markup=Number(form.markup)
 const preview=(s:string)=>{const n=num(s);return n!==null&&Number.isSafeInteger(n)&&n>0&&Number.isInteger(markup)&&markup>=0?guestFare({markupPercent:markup},n):null}
 const guest=(s:string)=>{const p=preview(s);return p===null?t('по запросу','on request'):p.toLocaleString('ru-RU')+' ฿'}
 const pair=(value:Pair,label:string,change:(v:Pair)=>void)=>(['sedan','van'] as const).map(kind=>
  <td key={kind} className="py-1 pr-2 align-top">
   <input aria-label={label+' · '+(kind==='van'?t('минивэн','van'):t('седан','sedan'))} inputMode="numeric" className={cell} value={value[kind]} onChange={e=>change({...value,[kind]:e.target.value})}/>
   <div className="text-xs text-muted">{t('гостю','guest')}: {guest(value[kind])}</div>
  </td>)
 async function save(){
  if(busy||!reviewed)return
  setMessage('')
  let terms:TransferTerms
  try{
   if(form!.markup.trim()==='')throw Error(t('Укажите наценку.','Enter a markup.'))
   terms=fromForm(form!)
  }catch(e){setMessage(t('Не сохранено: ','Not saved: ')+(e as Error).message);return}
  setBusy(true)
  try{
   await saveCommercialTerms(db,reviewed,terms)
   setReviewed(undefined)
   try{
    const latest=await getDocFromServer(ref())
    setForm(toForm(readTransferTerms(latest.get('terms'))))
    setReviewed(latest)
   }catch{
    setMessage(t('Условия сохранены. Обновите страницу перед следующей правкой.','Terms saved. Reload the page before editing again.'))
    return
   }
   setMessage(t('Сохранено. Гости увидят новые цены примерно через минуту.','Saved. Guests see the new prices within about a minute.'))
  }catch(error){
   if(error instanceof Error&&error.message==='stale-terms'){
    setReviewed(undefined)
    setMessage(t('Условия уже изменены. Скопируйте свои правки и обновите страницу перед сохранением.','Terms have changed. Copy your edits and reload the page before saving.'))
   }else setMessage(t('Не сохранено: нет доступа или нет связи.','Not saved: no access or no connection.'))
  }
  finally{setBusy(false)}
 }
 function load(){
  setMessage('')
  try{setForm(toForm(readTransferTerms(JSON.parse(paste))));setPaste('');setMessage(t('Данные подставлены в форму. Проверьте и сохраните.','Loaded into the form. Review and save.'))}
  catch(e){setMessage(t('Файл не подошёл: ','File rejected: ')+(e as Error).message)}
 }
 return <details data-transfer-terms className="mt-4 rounded-card border bg-mist p-4">
  <summary className="cursor-pointer font-semibold">{t('Тарифы трансфера (только для команды)','Transfer tariffs (staff only)')}</summary>
  <fieldset disabled={busy} className="min-w-0">
  <p className="mt-2 text-sm text-muted">{t('Нетто поставщика, наша наценка и доплаты. Гость видит только итоговую цену. Пустое поле означает «цена по запросу».','Supplier nets, our markup and supplements. Guests see only the final price. An empty field means price on request.')}</p>
  <div className="mt-3 grid gap-2 sm:grid-cols-2">
   <label className="text-sm">{t('Поставщик','Supplier')}<input className={wide} value={form.supplier} onChange={e=>setForm({...form,supplier:e.target.value})}/></label>
   <label className="text-sm">{t('Источник цен (договор, письмо)','Price source (contract, email)')}<input className={wide} value={form.source} onChange={e=>setForm({...form,source:e.target.value})}/></label>
   <label className="text-sm">{t('Сверено с поставщиком','Confirmed with supplier')}<input type="date" className={wide} value={form.verifiedAt} onChange={e=>setForm({...form,verifiedAt:e.target.value})}/></label>
   <label className="text-sm">{t('Наценка платформы, %','Platform markup, %')}<input inputMode="numeric" className={wide} value={form.markup} onChange={e=>setForm({...form,markup:e.target.value})}/></label>
   <label className="text-sm">{t('Детское кресло, нетто от, ฿','Child seat net from, ฿')}<input inputMode="numeric" className={wide} value={form.seatMin} onChange={e=>setForm({...form,seatMin:e.target.value})}/></label>
   <label className="text-sm">{t('Детское кресло, нетто до, ฿','Child seat net up to, ฿')}<input inputMode="numeric" className={wide} value={form.seatMax} onChange={e=>setForm({...form,seatMax:e.target.value})}/></label>
  </div>
  <div className="mt-3 overflow-x-auto">
   <table className="text-sm">
    <thead><tr><th className="pr-2 text-left">{t('Зона','Zone')}</th><th className="text-left">{t('Седан, нетто ฿','Sedan net ฿')}</th><th className="text-left">{t('Минивэн, нетто ฿','Van net ฿')}</th></tr></thead>
    <tbody>
     {routes.map((route,i)=><tr key={i}><td className="py-1 pr-2 align-top">{lang==='ru'?route[0]:route[1]}</td>
      {pair(form.zones[i],lang==='ru'?route[0]:route[1],v=>setForm({...form,zones:form.zones.map((z,j)=>j===i?v:z)}))}</tr>)}
     <tr><td className="py-1 pr-2 align-top">{t('Ночью в аэропорт, 22:00–06:00','Night to the airport, 22:00–06:00')}</td>
      {pair(form.night,t('Ночной тариф','Night rate'),v=>setForm({...form,night:v}))}</tr>
    </tbody>
   </table>
  </div>
  {form.tariffs.length>0&&<p className="mt-2 text-sm text-ochre">{t(`Действует реестр по датам (${form.tariffs.length} строк). Он заменяет таблицу зон и сохраняется без изменений.`,`A dated register is active (${form.tariffs.length} rows). It replaces the zone table and is kept as is.`)}</p>}
  <details className="mt-3"><summary className="cursor-pointer text-sm">{t('Загрузить из файла JSON','Load from a JSON file')}</summary>
   <textarea aria-label={t('Условия в формате JSON','Terms as JSON')} className="mt-2 h-28 w-full rounded-ctl border bg-white p-2 font-mono text-xs" value={paste} onChange={e=>setPaste(e.target.value)}/>
   <button type="button" className="min-h-11 rounded-ctl border px-3 text-sm" onClick={load} disabled={!paste.trim()}>{t('Подставить в форму','Load into form')}</button>
  </details>
  <div className="mt-3 flex items-center gap-3">
   <button type="button" className="min-h-11 rounded-ctl bg-ink px-4 text-sm text-white disabled:opacity-50" onClick={save} disabled={busy||!reviewed}>{busy?t('Сохраняем…','Saving…'):t('Сохранить условия','Save terms')}</button>
   {message&&<p role="status" className="text-sm">{message}</p>}
  </div>
  </fieldset>
 </details>
}
