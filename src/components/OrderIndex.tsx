import React from 'react'
import {useLanguage} from '../i18n'

export type HistoryRow={key:string;group:string;title:string;status:string;date?:string}
export function OrderIndex({rows,open}:{rows:HistoryRow[];open:(key:string)=>void}){
 const {t}=useLanguage()
 const [query,search]=React.useState('')
 const [group,select]=React.useState('')
 const [limit,more]=React.useState(5)
 const groups=[...new Set(rows.map(r=>r.group))]
 const current=groups.includes(group)?group:''
 const filtered=rows.filter(r=>(!current||r.group===current)&&[r.title,r.date,r.status,r.key].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
 .sort((a,b)=>(b.date||'').localeCompare(a.date||''))
 if(!rows.length)return null
 return <section className="min-w-0 rounded-card border border-line bg-white p-4 space-y-3">
 <h2 className="text-lg font-semibold">{t('Все заказы и заявки','Orders and requests')} · {filtered.length}</h2>
 <div className="grid sm:grid-cols-2 gap-2">
 <input type="search" className="min-w-0 w-full rounded-ctl border px-3 min-h-11 text-base" aria-label={t('Найти заказ','Find order')} placeholder={t('Название или номер','Name or reference')} value={query} onChange={e=>{search(e.target.value);more(5)}}/>
 <select aria-label={t('Тип записи','Record type')} className="min-w-0 w-full rounded-ctl border px-3 min-h-11 text-base" value={current} onChange={e=>{select(e.target.value);more(5)}}>
 <option value="">{t('Все категории','All categories')}</option>
 {groups.map(g=><option key={g}>{g}</option>)}</select></div>
 {!filtered.length&&<p role="status">{t('Нет совпадений','No matches')}</p>}
 <div className="divide-y divide-line">{filtered.slice(0,limit).map(r=><button key={r.key} type="button" onClick={()=>open(r.key)} className="flex items-center justify-between text-left w-full min-h-12 py-3 gap-2 hover:bg-mist">
 <span className="break-words min-w-0"><span className="block text-sm text-muted">{r.group} {r.date}</span><strong>{r.title}</strong>
 <span className="block text-sm text-brand">{r.status}</span></span><span aria-hidden>→</span></button>)}</div>
 {filtered.length>limit&&<button type="button" className="text-brand min-h-11 underline" onClick={()=>more(n=>n+10)}>{t('Показать ещё','Show more')}</button>}
 </section>
}
