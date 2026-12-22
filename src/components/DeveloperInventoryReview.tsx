import {useMemo,useState} from 'react'
import {applyInventoryReview,inventoryColumns,stageDeveloperInventory,type StudioInventory} from '../domain/developerInventory'
import {useLanguage} from '../i18n'

export function DeveloperInventoryReview<T extends StudioInventory>({units,modes,change,blocked}:{units:T[];key?:string;modes:string[];change:(next:T[])=>void;blocked:boolean}){
 const {t}=useLanguage()
 const [input,set]=useState('')
 const [selection,choose]=useState<{units:T[],rows:number[]}>()
 const [revision,remember]=useState<{before:T[],after:T[]}>()
 const editable=!blocked&&modes.length===1&&modes[0]==='buy_new'
 const rows=editable&&selection?.units===units?selection.rows:[]
 const update=(value:string)=>{set(value);choose(undefined)}
 const preview=useMemo(()=>{
   try{return stageDeveloperInventory(input,units)}
   catch{return null}
 },[input,units])
 const labels:Record<string,string>={
   invalid:t('Проверьте формат','Invalid row'),duplicate:t('Дубликат','Duplicate code'),
   unmatched:t('Нет точного совпадения','No exact match'),unknown:t('Цена неизвестна','Price unknown'),
   currency:t('Нужна сверка валют','Different currency'),area:t('Площадь отличается','Area mismatch'),
   changed:t('Есть изменения','Changed'),same:t('Без изменений','Unchanged'),
 }
 return <details className="rounded-card border border-line p-3 text-sm">
   <summary className="cursor-pointer min-h-11 font-semibold">{t('Сверка остатков застройщика','Compare developer inventory')}</summary>
   <p>{t('Вставьте до 600 строк из таблицы с заголовком ниже. Используйте запятые или табуляцию, десятичную точку, THB или USD. Отметьте изменения для черновика. Исходные строки не сохраняются.','Paste up to 600 rows with the header below. Use commas or tabs, decimal points and THB or USD. Select changes for the draft. Pasted rows are never saved.')}</p>
   <code className="block break-all py-2">{inventoryColumns}</code>
   <textarea value={input} onChange={e=>update(e.target.value)} className="w-full border rounded-ctl p-2" rows={4} autoComplete="off" spellCheck={false} aria-label={t('Остатки застройщика','Developer inventory')}/>
   {input&&!preview&&<p role="alert">{t('Проверьте заголовок и размер таблицы','Check the header and sheet size')}</p>}
   {preview&&<>
     <p>{t('Коды, которых нет в выгрузке, остаются без изменений','Missing codes remain unchanged')} · {preview.missing.join(', ')||'—'}</p>
     <p>{t('Без кода','Uncoded units')} · {preview.uncoded}</p>
     <div className="max-h-80 overflow-auto">
      <table className="w-full text-left text-xs"><thead><tr>
       <th>#</th><th>{t('Код','Code')}</th><th>{t('Сейчас · цена / остаток','Current · price / stock')}</th>
       <th>{t('Источник · цена / остаток','Source · price / stock')}</th><th>{t('Статус','Status')}</th>
      </tr></thead>
      <tbody>{preview.rows.map(r=><tr key={r.row} className="border-t border-line">
       <td>{editable&&r.state==='changed'&&<input type="checkbox" aria-label={t('Проверено','Reviewed')+' '+r.code}
          checked={rows.includes(r.row)} onChange={e=>choose({units,rows:e.target.checked?[...rows,r.row]:rows.filter(n=>n!==r.row)})}/>}{r.row}</td><td>{r.state==='invalid'?'—':r.code}</td>
       <td>{r.previous?.salePrice?r.previous.salePrice+' USD':'—'} / {r.previous?.availableCount??'—'}</td>
       <td>{r.state==='invalid'?'—':(Number(r.price)?r.price+' '+r.currency:'—')+' / '+r.available}</td>
       <td>{labels[r.state]}</td>
      </tr>)}</tbody></table>
     </div>
   </>}
   {preview&&!editable&&<p>{t('Сравнение без изменений. Импорт доступен только для комплексов с единственным режимом продажи от застройщика.','Comparison only. Imports require a developer-only project with no other offer modes.')}</p>}
   {editable&&preview&&<button type="button" className="min-h-11 text-brand font-semibold disabled:opacity-50 mr-4" disabled={!rows.length}
     onClick={()=>{
       const edit=applyInventoryReview(input,units,rows,modes)
       remember(edit);change(edit.after);choose(undefined)
     }}>{t('Применить проверенные строки к черновику','Apply reviewed rows to draft')} · {rows.length}</button>}
   {revision&&revision.after===units&&!blocked&&<button type="button" className="min-h-11 text-brand underline mr-4" onClick={()=>{
     change(revision.before);remember(undefined);choose(undefined)
   }}>{t('Отменить последний импорт','Undo last import')}</button>}
   {preview&&<p>{t('Отмена доступна до следующего изменения квартир или выхода из раздела. Публикация — при сохранении объекта.','Undo before editing units or leaving this section. Changes publish through the regular property save.')}</p>}
   {input&&<button type="button" className="min-h-11 text-brand" onClick={()=>update('')}>{t('Очистить','Clear')}</button>}
 </details>
}
