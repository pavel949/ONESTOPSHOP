import {useState} from 'react'
import {db} from '../firebase'
import {useLanguage} from '../i18n'
import {useCurrency} from '../currency'
import type {DeskRow,ListingRow} from '../domain/listingDesk'
import {editFields,editListing} from '../services/listingDesk'
import {askConfirm} from './ConfirmDialog'

type Change={row:ListingRow;field:string;amount:number;before:number}
export default function ListingPriceBatch({rows,refresh}:{rows:DeskRow[];refresh:()=>Promise<void>}){
  const {t}=useLanguage()
  const {ratesPerUsd}=useCurrency()
  const [changes,set]=useState<Record<string,Change>>({})
  const [message,say]=useState('')
  const [busy,wait]=useState(false)
  const [expanded,show]=useState(false)
  const entries=Object.values<Change>(changes)
  const labels:Record<string,string>={priceAmount:t('За единицу','Per unit'),purchasePrice:t('Продажа','Sale'),pricePerDay:t('За день','Per day'),pricePerWeek:t('За неделю','Per week'),pricePerNight:t('За ночь','Per night'),pricePerMonth:t('За месяц','Per month')}
  async function commit(){
    if(!entries.length||busy)return
    wait(true)
    try{
      if(!await askConfirm(t('Изменить цены в USD? Изменения опубликованных карточек сразу увидят гости.','Change USD prices? Published prices will change immediately.')+'\n'+entries.map(x=>x.row.title+' · '+labels[x.field]+' '+x.before+' → '+x.amount).join('\n')))return
      const failed:string[]=[]
      for(const change of entries){
        try{await editListing(db,change.row,{[change.field]:String(change.amount)})}
        catch{failed.push(change.row.title+' ('+change.row.id+')')}
      }
      set({})
      let result=t('Сохранено','Saved')+' '+(entries.length-failed.length)+' / '+entries.length
      if(failed.length)result+=' · '+t('Перепроверьте изменения и права','Recheck changes and permissions')+': '+failed.join(', ')
      try{await refresh()}catch{result+=' · '+t('Обновите страницу','Reload the page')}
      say(result)
    }finally{wait(false)}
  }
  return <details onToggle={e=>show(e.currentTarget.open)} className="rounded-ctl border border-line px-3">
    <summary className="py-3 cursor-pointer font-semibold">{t('Групповое изменение цен','Bulk price changes')} · USD ({entries.length})</summary>
    {expanded&&<fieldset disabled={busy} className="space-y-3 pb-3 min-w-0">
      <p className="text-sm">{t('По текущей выборке. До 20 карточек, один тариф на карточку. Тарифы комплексов меняются в редакторе жилья.','Current selection. Up to 20 listings, one rate each. Change complex rates in the property editor.')}</p>
      <div className="max-h-80 overflow-auto divide-y divide-line">
        {rows.map(row=>{
          if(row.collection==='properties'||row.collection==='site'||row.state==='trash')return null
          return editFields[row.collection].filter(f=>f.kind==='price').map(f=>{
            const before=Number((row.doc as unknown as Record<string,unknown>)[f.key]||0)
            const entry=changes[row.key]
            const amount=entry?.field===f.key?entry.amount:0
            return <label key={row.key+f.key} className="flex flex-wrap gap-2 items-center py-2 text-sm">
              <span className="flex-1 min-w-32 break-words">{row.title} · {row.area} · {labels[f.key]} · {before} USD</span>
              <input type="number" min={1} max={f.max} disabled={entry?entry.field!==f.key:entries.length>=20}
                className="border border-line min-h-11 rounded-ctl w-32 px-2" placeholder="USD" value={amount||''}
                onChange={e=>{const next={...changes},v=Number(e.target.value);if(v)next[row.key]={row:entry?.row||row,field:f.key,amount:v,before:entry?.before??before};else delete next[row.key];set(next);say('')}}/>
              {!!amount&&ratesPerUsd.THB>0&&<span>≈ ฿{Math.round(amount*ratesPerUsd.THB)}</span>}
            </label>
          })
        })}
      </div>
      {entries.map(({row,field,amount,before})=><p className="text-sm break-words" key={row.key}>{row.title} · {row.id} · {labels[field]} · {before} → {amount} USD</p>)}
      <button type="button" className="min-h-11 px-4 rounded-ctl bg-brand text-white disabled:opacity-50" disabled={!entries.length||entries.some(x=>x.row.collection==='properties'||x.amount===x.before||!Number.isSafeInteger(x.amount)||x.amount<1||!editFields[x.row.collection].some(f=>f.key===x.field&&x.amount<=f.max))} onClick={()=>void commit()}>{t('Проверить изменения','Review changes')}</button>
      <button type="button" className="min-h-11 px-4" onClick={()=>set({})}>{t('Очистить','Clear')}</button>
      <p role="status">{message}</p>
    </fieldset>}
  </details>
}
