import {useMemo,useState} from 'react'
import {settlement,financialCoverage,customerContribution,breakdown,economics,measures,summarize,verticalLabel,type Breakdown,type OrderRow} from '../domain/unitEconomics'
import type {Results,Model} from '../domain/businessResults'
import {displayStatus} from '../domain/ownerCustomers'

const dimensions={supplier:'Поставщики и партнёры',vertical:'Вертикали',customer:'Клиенты',asset:'Услуги и объекты',unit:'Юниты',channel:'Каналы оплаты'}
const metrics={orders:'Заказы',clients:'Клиенты',value:'Стоимость заказов',earned:'Начислено комиссии',refunds:'Возвраты',due:'Долг поставщиков',paidOut:'Выплачено',cost:'Прямые расходы',margin:'После прямых расходов',review:'Проверить'}
const channels={offline:'Оплата платформе',sale:'Продажа недвижимости',direct:'Оплата поставщику',unposted:'Без финансовой записи'}
const usd=new Intl.NumberFormat('ru-RU',{style:'currency',currency:'USD'})
const amount=(c:number)=>usd.format(c/100)
const field='border border-line rounded-ctl p-2 bg-white min-h-11 w-full text-base'
function title(row:OrderRow,by:Breakdown){
 switch(by){
 case 'supplier':return row.supplier||'Партнёр не определён'
 case 'vertical':return verticalLabel(row.vertical)
 case 'customer':return [row.name,row.customer].filter(Boolean).join(' · ')||'Без клиента'
 case 'channel':return channels[row.channel]
 case 'unit':return row.unit||'Без юнита'
 default:return [row.title,row.asset].filter(Boolean).join(' · ')||'Без объекта'
 }
}
export function UnitEconomics({data,month,model,go}:{key?:string;data:Results;month:string;model:Model|'';go:(page:'finance'|'costs'|'customers'|'crm')=>void}){
 const [by,group]=useState<Breakdown>('vertical')
 const [sort,rank]=useState<keyof typeof metrics>('earned')
 const [q,search]=useState(''),[vertical,choose]=useState('*'),[min,from]=useState(''),[max,to]=useState('')
 const [focus,select]=useState<string|null>(null),[limit,more]=useState(20)
 const {rows,unallocated}=useMemo(()=>economics(data,month,model),[data,month,model])
 const filters=Array.from(new Set<string>(rows.map(r=>r.vertical)))
 const [segment,setSegment]=useState('all')
 const filtered=rows.filter(r=>(vertical==='*'||r.vertical===vertical)&&
  ((!min&&!max)||(r.value!==null&&(!min||r.value>=Math.round(Number(min)*100))&&(!max||r.value<=Math.round(Number(max)*100))))&&
  [r.id,r.supplier,r.name,r.customer,r.asset,r.unit,r.title,verticalLabel(r.vertical),displayStatus(r.state)].join(' ').toLowerCase().includes(q.trim().toLowerCase()))
 const cohort=customerContribution(filtered)
 const matching=filtered.filter(r=>segment==='all'||(segment==='review'?r.review:
  segment==='missingCost'?!r.costRecorded:segment==='unposted'?r.channel==='unposted':segment==='due'?r.due>0:
  segment==='repeat'?cohort.repeat.has(r.customer)&&r.recognized&&r.earned>0:r.recognized&&r.earned>0))
 const contribution=customerContribution(matching)
 const groups=breakdown(matching,by).sort((a,b)=>b[sort]-a[sort])
 const selected=focus===null?matching:matching.filter(r=>r[by]===focus)
 const total=summarize(selected)
 const coverage=financialCoverage(selected)
 const cash=settlement(selected)
 const priced=summarize(selected.filter(row=>row.value!==null&&row.value>0))
 const incomplete=coverage.missing>0||!data.report.agents||data.report.agents.errors.length>0||total.review>0
 const show=(k:keyof typeof metrics,v:number)=>(k==='margin'&&incomplete||k==='cost'&&coverage.missing===selected.length)?'—':['orders','clients','review'].includes(k)?v:amount(v)
 function reset(){select(null);more(20)}
 return <section className="space-y-4 rounded-card border border-line p-4 min-w-0 bg-white" aria-label="Экономика заказов">
  <h3 className="text-xl font-semibold">Экономика заказов · {data.report.destination}</h3>
  <p>Период и модель бизнеса выбраны выше. Цены в USD. Стоимость заказа до возвратов и начисленная комиссия показаны отдельно.</p>
  {!data.orders&&<p role="alert">При превышении 20 000 исходных записей детализация отключается. Нет полной детализации по клиентам и услугам. Показаны только финансовые записи.</p>}
  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" onChangeCapture={reset}>
   <label className="min-w-0">Группировать по<select className={field} value={by} onChange={e=>group(e.target.value as Breakdown)}>{Object.entries(dimensions).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
   <label className="min-w-0">Вертикаль<select className={field} value={vertical} onChange={e=>choose(e.target.value)}><option value="*">Все вертикали</option>{filters.map(v=><option key={v} value={v}>{verticalLabel(v)}</option>)}</select></label>
   <label>Клиент, поставщик, заказ, услуга или объект<input className={field} type="search" value={q} onChange={e=>search(e.target.value)}/></label>
   <label>Стоимость от, USD<input className={field} type="number" min="0" step="0.01" value={min} onChange={e=>from(e.target.value)}/></label>
   <label>Стоимость до, USD<input className={field} type="number" min="0" step="0.01" value={max} onChange={e=>to(e.target.value)}/></label>
   <label>Состав заказов<select className={field} value={segment} onChange={e=>setSegment(e.target.value)}>
    <option value="all">Все заказы</option><option value="earned">Есть доход</option>
    <option value="repeat">Повторные клиенты с доходом</option><option value="due">Есть долг поставщика</option>
    <option value="missingCost">Нет записи расходов</option>
    <option value="review">Нужна сверка</option><option value="unposted">Без финансовой записи</option>
   </select></label>
   <label>По убыванию<select className={field} value={sort} onChange={e=>rank(e.target.value as keyof typeof metrics)}>{measures.map(k=><option key={k} value={k}>{metrics[k]}</option>)}</select></label>
  </div>
  <button className="min-h-11 underline" onClick={()=>{reset();setSegment('all');search('');choose('*');from('');to('')}}>Сбросить фильтры заказов</button>
  {min&&max&&Number(min)>Number(max)&&<p role="alert">Минимальная цена выше максимальной.</p>}
  <dl className="grid gap-2 grid-cols-2 xl:grid-cols-5">{measures.map(k=><div key={k} className="rounded-card bg-mist p-3 break-words"><dt>{metrics[k]}</dt><dd className="font-semibold text-base">{show(k,total[k])}</dd></div>)}</dl>
  {selected.length>0&&<div className="rounded-card bg-mist p-3 space-y-1">
   <p>Поступило платформе до возвратов · {coverage.received===null?'—':amount(coverage.received)}. Без данных о поступлениях · {coverage.unknownReceipts}.</p>
   {cash&&<details>
     <summary className="cursor-pointer min-h-11 font-semibold">Сверка поступлений и выплат</summary>
     <p>После возвратов и сторно · {amount(cash.netReceipts)}</p>
     <p>Выплачено партнёрам с учётом возвратов · {amount(cash.paidOut)}</p>
     <p>К выплате партнёрам · {amount(cash.payable)} · Удерживается · {amount(cash.held)}</p>
     <p>Остаток за вычетом выплат, обязательств и удержаний · {amount(cash.retained)}</p>
     <p>Остаток до расходов. Долги поставщиков в поступления не входят. Исключено заказов с неполными данными · {cash.excluded}.</p>
   </details>}
   <p>При оплате поставщику и продаже недвижимости учитывается только поступившая комиссия. Период определяется по заказу, а не по дате платежа.</p>
   {coverage.missing>0&&<p>Без записи прямых расходов · {coverage.missing}. В сумме учтены только зарегистрированные расходы.</p>}
  </div>}
  {focus===null&&contribution.average!==null&&<p>Клиенты с положительной комиссией · {contribution.customers}. Из них с двумя и более такими заказами в выборке · {contribution.repeat.size}. Средняя комиссия на клиента · {amount(contribution.average)}. Учитываются только заказы с идентификатором клиента.</p>}
  {priced.orders>0&&<p>По заказам с положительной стоимостью ({priced.orders}) · Средний чек {amount(priced.value/priced.orders)} · Начисленная комиссия на заказ {amount(priced.earned/priced.orders)} · Доля начисленной комиссии в стоимости {(100*priced.earned/priced.value).toLocaleString('ru-RU',{maximumFractionDigits:2})}%</p>}
  <p>Прямые расходы включают затраты с привязкой к заказу и вознаграждения посредников. Вне распределения за период по всей модели · {amount(unallocated)}. Это не чистая прибыль.</p>
  <p>Заказы без финансовой записи не увеличивают доход. Для них используется месяц создания, для финансовых записей — месяц признания. При выборе месяца строки без даты исключены. В продажах недвижимости возврат означает сторно комиссии.</p>
  {incomplete&&<p role="status">Результат после расходов недоступен до сверки.</p>}
  {!selected.length&&<p role="status">По выбранным условиям заказов нет.</p>}
  {focus===null?groups.slice(0,limit).map(g=><button key={g.id} className="w-full text-left rounded-ctl border border-line hover:border-brand p-3 break-words" onClick={()=>{select(g.id);more(20)}}>
   <strong>{title(g.example,by)} →</strong>
   <span className="block">Заказов · {g.orders} · Стоимость {amount(g.value)} · Комиссия {amount(g.earned)}{!['orders','value','earned'].includes(sort)&&<> · {metrics[sort]} {show(sort,g[sort])}</>}</span>
  </button>):<>
   <button className="min-h-11 underline" onClick={reset}>← Все группы</button>
   {selected.slice(0,limit).map(r=><div key={r.id} className="border-b py-3 break-words">
    <strong>{r.title||r.asset||r.id} · {r.date||'Без даты'}</strong>
    <p>{verticalLabel(r.vertical)} · {title(r,'customer')} · {channels[r.channel]} · {displayStatus(r.state)}</p>
    <p>{r.id} · Стоимость {r.value===null?'—':amount(r.value)} · Комиссия {r.review?'—':amount(r.earned)} · Расходы {r.costRecorded?amount(r.cost):'нет записи'}</p>
    <p>Партнёр · {r.supplier||'—'} · Поступило {r.received===null?'—':amount(r.received)}
     {r.posted&&<> · Возвраты {amount(r.refunds)} · Долг поставщика {amount(r.due)} · Выплачено {amount(r.paidOut)} · К выплате {r.payable===null?'—':amount(r.payable)} · Удерживается {r.held===null?'—':amount(r.held)}</>}
    </p>
    {r.customer&&<button type="button" className="min-h-11 underline" onClick={()=>{reset();group('customer');select(r.customer)}}>Заказы клиента в выборке →</button>}
   </div>)}
  </>}
  {(focus===null?groups:selected).length>limit&&<button className="home-tool" onClick={()=>more(n=>n+20)}>Показать ещё</button>}
  <div className="flex flex-wrap gap-2">{([['customers','Клиенты и заказы'],['crm','Открыть CRM'],['finance','Сверить счета'],['costs','Учесть расход']] as const).map(([page,label])=><button key={page} className="home-tool" onClick={()=>go(page)}>{label} →</button>)}</div>
 </section>
}
