import {useMemo,useState} from 'react'
import {inventoryColumns,stageDeveloperInventory,type StudioInventory} from '../domain/developerInventory'
import {useLanguage} from '../i18n'

export function DeveloperInventoryReview({units}:{units:StudioInventory[];key?:string}){
 const {t}=useLanguage()
 const [input,set]=useState('')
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
 return <details className="rounded-xl border border-line p-3 text-sm">
   <summary className="cursor-pointer min-h-11 font-semibold">{t('Сверка остатков застройщика','Compare developer inventory')}</summary>
   <p>{t('Вставьте до 600 строк из таблицы с заголовком ниже. Используйте запятые или табуляцию, десятичную точку, THB или USD. Данные не сохраняются и не меняют цены.','Paste up to 600 rows with the header below. Use commas or tabs, decimal points and THB or USD. This local preview never updates prices or saves pasted data.')}</p>
   <code className="block break-all py-2">{inventoryColumns}</code>
   <textarea value={input} onChange={e=>set(e.target.value)} className="w-full border rounded-xl p-2" rows={4} autoComplete="off" spellCheck={false} aria-label={t('Остатки застройщика','Developer inventory')}/>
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
       <td>{r.row}</td><td>{r.state==='invalid'?'—':r.code}</td>
       <td>{r.previous?.salePrice?r.previous.salePrice+' USD':'—'} / {r.previous?.availableCount??'—'}</td>
       <td>{r.state==='invalid'?'—':(Number(r.price)?r.price+' '+r.currency:'—')+' / '+r.available}</td>
       <td>{labels[r.state]}</td>
      </tr>)}</tbody></table>
     </div>
   </>}
   {input&&<button type="button" className="min-h-11 text-brand" onClick={()=>set('')}>{t('Очистить','Clear')}</button>}
 </details>
}
