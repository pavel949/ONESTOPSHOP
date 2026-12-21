import {useEffect,useState} from 'react'
import {doc,getDocFromServer,type DocumentSnapshot} from 'firebase/firestore'
import {saveCommercialTerms} from '../services/commercialTerms'
import {db} from '../firebase'
import {useLanguage} from '../i18n'
import {LAYANTARA_TERMS_ID,RATE_COLUMNS,guestNight,readLayantaraTerms,type LayantaraTerms,type RateWindow} from '../domain/layantaraTerms'

// Staff editor for the Layantara markup, source and rate windows. The document is readable by staff
// only; guests see the computed price from the server and never the net, the markup or the supplier.
type Form={supplier:string;source:string;verifiedAt:string;markup:string;useWindows:boolean;windows:RateWindow[]}
const ref=()=>doc(db,'commercialTerms',LAYANTARA_TERMS_ID)
const emptyForm=():Form=>({supplier:'',source:'',verifiedAt:'',markup:'',useWindows:false,windows:[]})
const toForm=(v:LayantaraTerms):Form=>({supplier:v.supplier,source:v.source,verifiedAt:v.verifiedAt,markup:String(v.markupPercent),useWindows:v.ratePeriods!==null,windows:v.ratePeriods??[]})
const num=(s:string)=>s.trim()===''?null:Number(s.trim())
const fromForm=(f:Form)=>readLayantaraTerms({
 supplier:f.supplier,source:f.source,verifiedAt:f.verifiedAt,markupPercent:Number(f.markup),
 ratePeriods:f.useWindows?f.windows:null,
})
const wide='w-full min-h-11 rounded-ctl border bg-white px-2 text-sm'
const cell='min-h-11 rounded-ctl border bg-white px-2 text-sm'
const button='min-h-11 rounded-ctl border px-3 text-sm'

export default function LayantaraTermsEditor(){
 const {t}=useLanguage()
 const [form,setForm]=useState<Form|null>(null)
 const [state,setState]=useState<'loading'|'ready'|'failed'>('loading')
 const [message,setMessage]=useState('')
 const [paste,setPaste]=useState('')
 const [net,setNet]=useState('')
 const [busy,setBusy]=useState(false)
 const [reviewed,setReviewed]=useState<DocumentSnapshot>()
 useEffect(()=>{
  let live=true
  getDocFromServer(ref()).then(s=>{
   if(!live)return
   let next=emptyForm()
   try{if(s.exists())next=toForm(readLayantaraTerms(s.get('terms')))}catch{setMessage(t('Сохранённые условия не прошли проверку. Исправьте и сохраните заново.','Stored terms failed validation. Correct and save them again.'))}
   setReviewed(s);setForm(next);setState('ready')
  },()=>live&&setState('failed'))
  return()=>{live=false}
 },[])
 if(state==='loading')return <p role="status" className="text-sm text-muted">{t('Загружаем условия Layantara…','Loading Layantara terms…')}</p>
 if(state==='failed'||!form)return <p role="alert" className="text-sm text-danger">{t('Не удалось загрузить условия Layantara.','Could not load Layantara terms.')}</p>
 const markup=Number(form.markup)
 const validMarkup=form.markup.trim()!==''&&Number.isInteger(markup)&&markup>=0
 const n=num(net)
 const guest=!validMarkup||n===null||!Number.isSafeInteger(n)||n<=0?t('по запросу','on request'):(guestNight(markup,n*100)??0).toLocaleString('ru-RU')+' ฿'
 const change=(i:number,v:RateWindow)=>setForm({...form,windows:form.windows.map((w,j)=>j===i?v:w)})
 async function save(){
  if(busy||!reviewed)return
  setMessage('')
  let terms:LayantaraTerms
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
    setForm(toForm(readLayantaraTerms(latest.get('terms'))))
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
  try{setForm(toForm(readLayantaraTerms(JSON.parse(paste))));setPaste('');setMessage(t('Данные подставлены в форму. Проверьте и сохраните.','Loaded into the form. Review and save.'))}
  catch(e){setMessage(t('Файл не подошёл: ','File rejected: ')+(e as Error).message)}
 }
 return <details data-layantara-terms className="mt-4 rounded-card border border-line p-4">
  <summary className="cursor-pointer font-semibold">{t('Наценка и периоды Layantara (только для команды)','Layantara markup and rate periods (staff only)')}</summary>
  <fieldset disabled={busy} className="min-w-0">
  <p className="mt-2 text-sm text-muted">{t('Наценка платформы к нетто из Daily Net Rates и, при необходимости, свои периоды. Гость видит только итоговую цену. Без сохранённых условий цены показываются «по запросу».','The platform markup on the Daily Net Rates and, if needed, your own periods. Guests see only the final price. Without saved terms all prices show "on request".')}</p>
  <div className="mt-3 grid gap-2 sm:grid-cols-2">
   <label className="text-sm">{t('Поставщик','Supplier')}<input className={wide} value={form.supplier} onChange={e=>setForm({...form,supplier:e.target.value})}/></label>
   <label className="text-sm">{t('Источник цен (договор, письмо)','Price source (contract, email)')}<input className={wide} value={form.source} onChange={e=>setForm({...form,source:e.target.value})}/></label>
   <label className="text-sm">{t('Сверено с поставщиком','Confirmed with supplier')}<input type="date" className={wide} value={form.verifiedAt} onChange={e=>setForm({...form,verifiedAt:e.target.value})}/></label>
   <label className="text-sm">{t('Наценка платформы, %','Platform markup, %')}<input inputMode="numeric" className={wide} value={form.markup} onChange={e=>setForm({...form,markup:e.target.value})}/></label>
  </div>
  <div className="mt-3">
   <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" className="h-5 w-5" checked={form.useWindows} onChange={e=>setForm({...form,useWindows:e.target.checked})}/>{t('Свои периоды вместо встроенного графика','Own periods instead of the built-in schedule')}</label>
   {form.useWindows&&<>
    <p className="text-sm text-muted">{t('Каждый период ссылается на колонку Daily Net Rates. Периоды не пересекаются и заменяют встроенный график целиком; ночи вне периодов — «по запросу».','Each period names a Daily Net Rates column. Periods never overlap and replace the built-in schedule in full; nights outside them are quoted on request.')}</p>
    <div className="mt-2 overflow-x-auto">
     <table className="text-sm">
      <thead><tr><th className="pr-2 text-left">{t('С','From')}</th><th className="pr-2 text-left">{t('До (без этого дня)','Until (exclusive)')}</th><th className="pr-2 text-left">{t('Колонка','Column')}</th><th/></tr></thead>
      <tbody>
       {form.windows.map((w,i)=><tr key={i}>
        <td className="py-1 pr-2"><input type="date" aria-label={t('Начало периода ','Period start ')+(i+1)} className={cell} value={w.from} onChange={e=>change(i,{...w,from:e.target.value})}/></td>
        <td className="py-1 pr-2"><input type="date" aria-label={t('Конец периода ','Period end ')+(i+1)} className={cell} value={w.until} onChange={e=>change(i,{...w,until:e.target.value})}/></td>
        <td className="py-1 pr-2"><select aria-label={t('Колонка периода ','Period column ')+(i+1)} className={cell} value={w.column} onChange={e=>change(i,{...w,column:e.target.value})}>{RATE_COLUMNS.map(c=><option key={c} value={c}>{c}</option>)}</select></td>
        <td className="py-1"><button type="button" className={button} onClick={()=>setForm({...form,windows:form.windows.filter((_,j)=>j!==i)})}>{t('Удалить','Remove')}</button></td>
       </tr>)}
      </tbody>
     </table>
    </div>
    <button type="button" className={button+' mt-2'} onClick={()=>setForm({...form,windows:[...form.windows,{from:'',until:'',column:RATE_COLUMNS[1]}]})}>{t('Добавить период','Add a period')}</button>
   </>}
  </div>
  <div className="mt-3 flex flex-wrap items-end gap-2">
   <label className="text-sm">{t('Проверка: нетто за ночь, ฿','Check: net per night, ฿')}<input inputMode="numeric" className={cell+' w-32'} value={net} onChange={e=>setNet(e.target.value)}/></label>
   <p className="min-h-11 py-3 text-sm">{t('гостю','guest')}: {guest}</p>
  </div>
  <details className="mt-3"><summary className="cursor-pointer text-sm">{t('Загрузить из файла JSON','Load from a JSON file')}</summary>
   <textarea aria-label={t('Условия в формате JSON','Terms as JSON')} className="mt-2 h-28 w-full rounded-ctl border bg-white p-2 font-mono text-xs" value={paste} onChange={e=>setPaste(e.target.value)}/>
   <button type="button" className={button} onClick={load} disabled={!paste.trim()}>{t('Подставить в форму','Load into form')}</button>
  </details>
  <div className="mt-3 flex items-center gap-3">
   <button type="button" className="min-h-11 rounded-ctl bg-ink px-4 text-sm text-white disabled:opacity-50" onClick={save} disabled={busy||!reviewed}>{busy?t('Сохраняем…','Saving…'):t('Сохранить условия','Save terms')}</button>
   {message&&<p role="status" className="text-sm">{message}</p>}
  </div>
  </fieldset>
 </details>
}
