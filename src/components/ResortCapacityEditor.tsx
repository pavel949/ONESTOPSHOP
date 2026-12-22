import {useState} from 'react'
import {useLanguage} from '../i18n'
import villas from '../data/layantara.json'
import {parseCapacity,editCapacity,type CapacityDraft} from '../domain/resortCapacity'

const input='block min-h-11 w-full min-w-0 px-3 rounded-ctl bg-white border border-line'
const secondary='px-3 min-h-11 text-brand font-semibold rounded-ctl border border-line'
const primary='px-4 min-h-11 rounded-card bg-brand text-white font-semibold disabled:opacity-50'
const blank:CapacityDraft={key:'',start:'',end:'',people:'',adults:'',children:'',source:''}
type Props={csv:string;saved:string;busy:boolean;change:(next:string)=>void;save:()=>void}

export function ResortCapacityEditor({csv,saved,busy,change,save}:Props){
 const {t}=useLanguage()
 const [draft,setDraft]=useState<CapacityDraft|null>(null)
 const [index,select]=useState(0)
 let rules:ReturnType<typeof parseCapacity>|null=null
 let candidate:string|null=null
 try{rules=parseCapacity(csv)}catch{}
 if(draft)try{candidate=editCapacity(csv,index,draft)}catch{}
 const warning=t('Проверьте код, даты, лимиты, источник и пересечения периодов.','Check code, dates, limits, source and overlapping periods.')
 const affected=villas.find(v=>v.id===draft?.key||v.units.includes(draft?.key||''))
 const controls=[
  ['start','date',t('С даты','Starting on')],
  ['end','date',t('До даты (исключая)','End (exclusive)')],
  ['people','number',t('Всего гостей','Total guests')],
  ['adults','number',t('Максимум взрослых','Adult limit')],
  ['children','number',t('Максимум детей','Child limit')],
  ['source','text',t('Источник без запятых и персональных данных','Source without commas or personal data')]
 ] as const
 return <details className="space-y-3">
  <summary className="cursor-pointer">{t('Подтверждённая вместимость','Verified occupancy limits')}</summary>
  <p>{t('Правила виллы могут только снизить лимиты категории. Без подтверждённых данных принимаем запросы.','Villa rules can only lower category limits. Missing limits require resort review.')}</p>
  <fieldset disabled={busy} className="space-y-3 min-w-0">
   {draft?<div className="space-y-3 bg-mist rounded-card p-3">
    <label className="block">{t('Категория или вилла','Category or villa')}
     <select className={input} value={draft.key} onChange={e=>setDraft({...draft,key:e.target.value})}>
      <option value="">{t('Выбрать','Select')}</option>
      {villas.map(v=><optgroup key={v.id} label={v.name}>
       <option value={v.id}>{t('Вся категория','Whole category')} · {v.name}</option>
       {v.units.map(code=><option key={code} value={code}>{code}</option>)}
      </optgroup>)}
     </select>
    </label>
    {affected&&<p>{t('Виллы','Villas')} · {affected.id===draft.key?affected.units.join(', '):draft.key}</p>}
    <div className="grid sm:grid-cols-2 gap-2">{controls.map(([key,type,label])=>
     <label key={key} className="min-w-0">{label}
      <input className={input} type={type} value={draft[key]} min={type==='number'?(key==='children'?0:1):undefined}
       max={type==='number'?500:undefined} onChange={e=>setDraft({...draft,[key]:e.target.value})}/>
     </label>)}</div>
    {candidate===null&&Object.values(draft).every(Boolean)&&<p role="alert">{warning}</p>}
    <div className="flex flex-wrap gap-2">
     <button type="button" className={primary} disabled={candidate===null} onClick={()=>{if(candidate!==null){change(candidate);setDraft(null)}}}>{t('Применить к черновику','Apply to draft')}</button>
     <button type="button" className={secondary} onClick={()=>setDraft(null)}>{t('Отмена','Cancel')}</button>
    </div>
   </div>:<>
    {rules?.map((r,i)=><div key={r.key+r.start} className="rounded-card border border-line p-3 space-y-1 break-words">
     <strong>{villas.find(v=>v.id===r.key)?.name||r.key} · {r.start} – {r.end}</strong>
     <p>{t('Всего','Total')} {r.people} · {t('Взрослые','Adults')} {r.adults} · {t('Дети','Children')} {r.children}</p>
     <p>{r.source}</p>
     <div className="flex flex-wrap gap-2">
      <button type="button" className={secondary} onClick={()=>{select(i);setDraft({...r,people:String(r.people),adults:String(r.adults),children:String(r.children)})}}>{t('Изменить','Edit')}</button>
      <button type="button" className={secondary} onClick={()=>change(editCapacity(csv,i,null))}>{t('Удалить из черновика','Remove from draft')}</button>
     </div>
    </div>)}
    {rules&&<button type="button" className={secondary} onClick={()=>{select(rules.length);setDraft(blank)}}>{t('Добавить период','Add period')}</button>}
    <details open={rules===null}>
     <summary className="cursor-pointer min-h-11">{t('Массовый ввод CSV','Bulk CSV entry')}</summary>
     <label>{t('Код, начало, конец без последней даты, всего, взрослые, дети, источник. Формат дат ГГГГ-ММ-ДД.','Code, start, exclusive end, total, adults, children, source. Use YYYY-MM-DD.')}
      <textarea className={input} rows={6} value={csv} onChange={e=>change(e.target.value)}/>
     </label>
    </details>
    {!rules&&<p role="alert">{warning}</p>}
    {csv!==saved&&<p role="status">{t('Сохранение заменит весь список. Периодов в черновике','Saving replaces the full list. Draft periods')} · {rules?.length??'—'}</p>}
    <div className="flex flex-wrap gap-2">
     <button type="button" className={primary} disabled={!rules||csv===saved} onClick={save}>{t('Сохранить вместимость','Save occupancy limits')}</button>
     {csv!==saved&&<button type="button" className={secondary} onClick={()=>change(saved)}>{t('Отменить изменения','Discard changes')}</button>}
    </div>
   </>}
  </fieldset>
 </details>
}
