import {completePreview,materialChange} from '../domain/developerSources'
import {homes} from '../data/bangGuide'
import {useEffect,useRef,useState} from 'react'
import {useLanguage} from '../i18n'
import {authHeaders} from '../services/ledgerClient'
import {reviewedFacts,type ProjectFact,fields,kinds,publicLink,safeMaterials,type DeveloperSources,type DeveloperPreview} from '../domain/developerSources'

function useLabels(){
 const {t}=useLanguage()
 return {website:t('Сайт проекта','Project website'),salesKit:'Sales Kit',pricing:t('Цены и наличие','Prices and availability'),construction:t('Ход строительства','Construction updates'),media:t('Фото и видео','Photos and videos'),overview:t('О проекте','Overview'),legal:t('Документы','Documents'),terms:t('Условия покупки','Purchase terms'),plans:t('Планировки','Floor plans')}
}
const btn='inline-flex items-center min-h-11 text-brand font-semibold underline break-words'
export function DeveloperMaterials({data}:{data:DeveloperSources}){
 const labels=useLabels()
 const {t}=useLanguage()
 const {locale}=useLanguage()
 const facts=reviewedFacts(data.facts)
 const materials=safeMaterials(data.materials)
 if(!facts.length&&!materials.length&&!fields.some(k=>publicLink(data[k])))return null
 return <section className="space-y-2 text-sm">
  <h3 className="font-semibold">{t('Материалы застройщика','Developer materials')}</h3>
  <div className="flex flex-wrap gap-x-4">{fields.map(k=>publicLink(data[k])&&<a className={btn} key={k} href={publicLink(data[k])} target="_blank" rel="noreferrer">{labels[k]} ↗</a>)}</div>
  {kinds.map(k=>{
   const rows=materials.filter(m=>m.kind===k)
   const notes=facts.filter(f=>f.kind===k)
   return rows.length+notes.length?<details key={k}><summary className="cursor-pointer py-3 font-semibold">{labels[k]} · {rows.length+notes.length}</summary>
    {notes.map(f=><p key={f.url+f.quote} className="py-2">{f.text[locale]} <a className={btn} href={f.url+'#page='+f.page} target="_blank" rel="noreferrer">PDF · {f.page} ↗</a></p>)}
    {rows.map(m=><p key={m.url}><a href={publicLink(m.url)} className={btn} target="_blank" rel="noreferrer">{m.title} ↗</a></p>)}</details>:null
  })}
 </section>
}

export function SourceEditor({data,change,describe,projectId}:{projectId:string;data:DeveloperSources;change:(value:DeveloperSources)=>void;describe:(value:string)=>void}){
 const {t}=useLanguage()
 const labels=useLabels()
 const [draft,preview]=useState<DeveloperPreview>()
 const [busy,loading]=useState(false)
 const [failed,fail]=useState(false)
 const [selected,mark]=useState<string[]>([])
 const token=useRef(0)
 const signature=JSON.stringify(fields.map(k=>data[k]))
 const current=safeMaterials(data.materials)
 const valid=fields.some(k=>data[k])&&fields.every(k=>!data[k]||publicLink(data[k]))
 const refresh=async(cached=false)=>{
  const run=++token.current
  loading(true);fail(false);preview(undefined)
  try{
   const response=await fetch('/api/developments/preview'+(cached?'?cached=1':''),{method:'POST',headers:{...await authHeaders(),'Content-Type':'application/json'},body:JSON.stringify({projectId,...Object.fromEntries(fields.map(k=>[k,data[k]]))})})
   if(!response.ok)throw Error()
   const result:DeveloperPreview=await response.json()
   if(run!==token.current)return
   preview(result)
   mark(current.map(m=>m.url))
  }catch{if(run===token.current)fail(true)}
  finally{if(run===token.current)loading(false)}
 }
 useEffect(()=>{
  preview(undefined);loading(false);fail(false)
  const timer=setTimeout(()=>{if(data.watch&&valid&&(!data.checkedAt||Date.now()-Date.parse(data.checkedAt)>86400000))void refresh(true)},800)
  return ()=>{token.current++;clearTimeout(timer)}
 },[signature,data.watch,projectId])
 const rows=draft?[...new Map([...current,...draft.materials].map(m=>[m.url,m])).values()]:current
 return <section className="rounded-card border border-line p-4 space-y-3 text-sm bg-white">
  <h3 className="font-semibold">{t('Источники застройщика','Developer sources')}</h3>
  <p>{t('Только общедоступные ссылки. После сохранения их увидят покупатели.','Use public links only. Buyers will see them after saving.')}</p>
  {!fields.some(k=>data[k])&&<label className="block">{t('Взять ссылки из справочника','Use directory links')}
   <select className="block rounded-ctl p-2 w-full border" defaultValue="" onChange={e=>{
    const preset=homes.find(h=>h.id===e.target.value)?.sourceDefaults
    if(preset)change({...data,...preset})
   }}><option value="">{t('Выберите проект','Select a project')}</option>{homes.filter(h=>h.sourceDefaults).map(h=><option key={h.id} value={h.id}>{h.name}</option>)}</select>
  </label>}
  <div className="grid gap-3 sm:grid-cols-2">{fields.map(k=><label key={k}>{labels[k]}
   <input type="url" maxLength={1500} placeholder="https://" className="mt-1 w-full rounded-ctl border p-3" value={data[k]||''} onChange={e=>change({...data,[k]:e.target.value.trim(),digest:'',checkedAt:''})}/>
  </label>)}</div>
  <label className="flex gap-2"><input type="checkbox" checked={!!data.watch} onChange={e=>change({...data,watch:e.target.checked})}/>{t('Проверять при открытии редактора, если прошли сутки','Check on opening the editor after 24 hours')}</label>
  <button className="bg-brand text-white rounded-ctl min-h-11 px-4 disabled:opacity-50" type="button" disabled={!valid||busy} onClick={()=>refresh()}>{busy?t('Проверяем…','Checking…'):t('Проверить источники','Check sources')}</button>
  <FactReview data={data} change={change}/>
  {data.checkedAt&&<p>{t('Последняя сверка','Last reviewed')} · {data.checkedAt.slice(0,10)}</p>}
  {failed&&<p role="alert">{t('Не удалось прочитать источники. Проверьте публичный доступ. Сохранённые данные остались без изменений.','Sources unavailable. Check public access. Saved data is unchanged.')}</p>}
  {draft&&<>
   <p>{completePreview(draft)&&draft.digest===data.digest?t('Изменений нет','No changes'):t('Проверьте материалы перед сохранением. Цены и остатки не изменятся.','Review before saving. Prices and stock will not change.')}</p>
   {draft.truncated&&<p role="alert">{t('Превышен лимит проверки. Проверьте документы вручную.', 'Preview limit reached. Review remaining documents manually.')}</p>}
   {!!draft.conflicts?.length&&<p role="alert">{t('Исключены противоречивые документы', 'Conflicting documents excluded')} · {draft.conflicts.length}</p>}
   {!!draft.reports?.length&&<details><summary>{t('Проверенные источники', 'Source checks')} · {draft.checkedAt.slice(0,10)}</summary>
     {draft.reports.map(r=><p className="break-words text-xs" key={r.url}>{r.url} · {r.items} · SHA-256 {r.digest.slice(0,12)}</p>)}
   </details>}
   {!!draft.incomplete.length&&<p role="alert">{t('Не удалось проверить','Could not verify')} · {draft.incomplete.join(', ')}</p>}
   {draft.description&&<details><summary>{t('Описание с сайта','Website description')}</summary><p>{draft.description}</p><button type="button" className={btn} onClick={()=>describe(draft.description)}>{t('Заменить описание в форме','Replace form description')}</button></details>}
  </>}
  {!!rows.length&&<div className="max-h-80 overflow-auto">
   {rows.map(m=><div className="flex gap-2 items-center border-b py-2" key={m.url}>
    <label className="flex gap-2 items-center flex-1 min-w-0 break-words"><input type="checkbox" checked={(draft?selected:current.map(x=>x.url)).includes(m.url)} onChange={e=>draft?mark(e.target.checked?[...selected,m.url]:selected.filter(x=>x!==m.url)):change({...data,materials:current.filter(x=>x.url!==m.url)})}/>
    {draft&&<small className="font-medium text-brand">{materialChange(m,current,draft.materials)==='missing'?t('Не найдено при проверке','Not seen in refresh'):materialChange(m,current,draft.materials)==='added'?t('Новый материал','New material'):materialChange(m,current,draft.materials)==='changed'?t('Обновлено','Changed'):''}</small>}
    <span>{labels[m.kind]} · {m.title} {m.version}</span></label>
    <a className={btn} href={m.url} target="_blank" rel="noreferrer">{t('Открыть','Open')} ↗</a>
   </div>)}
  </div>}
  {draft&&<button type="button" className={btn} disabled={selected.length>100} onClick={()=>{
   change({...data,materials:rows.filter(m=>selected.includes(m.url)),...(completePreview(draft)?{checkedAt:draft.checkedAt,digest:draft.digest}:{})})
   preview(undefined)
  }}>{t('Перенести выбранное в форму','Apply selection to form')} · {selected.length}/100</button>}
 </section>
}

function FactReview({data,change}:{data:DeveloperSources;change:(value:DeveloperSources)=>void}){
 const {locale,t}=useLanguage()
 const labels=useLabels()
 const [url,set]=useState('')
 const [pending,busy]=useState(false)
 const [error,fail]=useState(false)
 const [results,show]=useState<ProjectFact[]>([])
 const facts=reviewedFacts(data.facts)
 const files=safeMaterials(data.materials).filter(v=>v.url.startsWith('https://drive.google.com/file/d/'))
 async function read(){
  busy(true);fail(false);show([])
  try{
   const response=await fetch('/api/gemini/development-pdf',{method:'POST',headers:{...await authHeaders(),'Content-Type':'application/json'},body:JSON.stringify({url})})
   if(!response.ok)throw Error()
   show(reviewedFacts(await response.json(),url))
  }catch{fail(true)}finally{busy(false)}
 }
 return <details className="border-t pt-2"><summary className="cursor-pointer font-semibold py-2">{t('Факты из PDF','Facts from PDF')} · {facts.length}/30</summary>
  <p>{t('Отправьте публичный PDF из Google Drive до 5 МБ в Gemini. Сверьте цифры и переводы с оригиналом.','Send a public Google Drive PDF up to 5 MB to Gemini. Check figures and translations against the original.')}</p>
  {!!files.length&&<select disabled={pending} className="max-w-full border p-2" value={url} onChange={e=>{set(e.target.value);show([])}}><option value="">Google Drive</option>{files.map(f=><option key={f.url} value={f.url}>{f.title}</option>)}</select>}
  <input aria-label="Google Drive PDF" placeholder="https://drive.google.com/file/d/…" className="w-full rounded-ctl border p-3" disabled={pending} value={url} onChange={e=>{set(e.target.value.trim());show([])}}/>
  <button type="button" disabled={pending||!publicLink(url).startsWith('https://drive.google.com/file/d/')} className={btn+' disabled:opacity-50'} onClick={read}>{pending?t('Читаем документ…','Reading document…'):t('Разобрать PDF в Gemini','Analyze PDF with Gemini')}</button>
  {error&&<p role="alert">{t('Не удалось прочитать PDF. Проверьте доступ, размер и настройку Gemini.','Cannot read PDF. Check permissions, size and Gemini configuration.')}</p>}
  {[...facts,...results].map((f,i)=>{
   const saved=i<facts.length
   const duplicate=!saved&&facts.some(r=>r.url===f.url&&r.page===f.page&&r.quote===f.quote)
   if(duplicate)return null
   return <details key={i+f.url+f.quote} className="border-t py-2"><summary className="cursor-pointer">{saved?'✓ ':''}{labels[f.kind]} · {f.text[locale]}</summary>
    <a className={btn} target="_blank" rel="noreferrer" href={f.url+'#page='+f.page}>PDF · {f.page} ↗</a>
    <blockquote className="p-2 bg-mist">{f.quote}</blockquote>
    {Object.entries(f.text).map(([lang,translation])=><p lang={lang} key={lang}>{lang} · {translation}</p>)}
    <button type="button" disabled={!saved&&facts.length>=30} className={btn} onClick={()=>change({...data,facts:saved?facts.filter((_,j)=>i!==j):[...facts,f]})}>{saved?t('Убрать из формы','Remove from form'):t('Добавить в форму','Add to form')}</button>
   </details>
  })}
 </details>
}
