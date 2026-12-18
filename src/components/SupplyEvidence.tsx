import {useState, useEffect} from 'react'
import {auth, db} from '../firebase'
import {useLanguage} from '../i18n'
import {enumLabel} from '../utils/enumLabels'
import {destinationDay} from '../domain/destinationClock'
import {offerReviewAction, type AuditedListing, type CoverageIssue} from '../domain/supplyAudit'
import {
  evidenceDraft, evidenceId, evidenceProblems, sameEvidenceScope, unchangedEvidence, validEvidence,
  type EvidenceDraft, type EvidenceRecord, type EvidenceProblem, type EvidenceScope,
} from '../domain/supplyEvidence'
import {loadEvidence, recentEvidence, saveEvidence} from '../services/supplyEvidence'

const inputClass='mt-1 min-w-0 w-full min-h-11 rounded-lg bg-white border p-2'
const buttonClass='min-h-11 rounded-lg border px-3 py-2 font-medium disabled:opacity-50'

type ReviewAction=ReturnType<typeof offerReviewAction>

type Props={
  listings:AuditedListing[]
  region:string
  labels:Record<string,string>
  problemLabels:Record<CoverageIssue,string>
}

// Read private records only when an administrator opens the review desk.
export function SupplyEvidence(props:Props){
  const {t}=useLanguage()
  const [open,setOpen]=useState(false)
  const uid=auth.currentUser?.uid
  return <details className="border rounded-xl p-3 my-2" onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary className="min-h-11 font-semibold cursor-pointer text-brand py-2">
      {t('Предложения поставщиков','Supplier offers')}
    </summary>
    {open&&uid&&<div key={props.region+'~'+uid}><EvidenceQueue {...props} uid={uid}/></div>}
  </details>
}

function EvidenceQueue({listings,region,labels,problemLabels,uid}:Props&{uid:string}){
  const {t}=useLanguage()
  const [records,setRecords]=useState<Map<string,EvidenceRecord>>()
  const [failed,fail]=useState(false)
  const [version,reload]=useState(0)
  const [search,find]=useState('')
  const [filter,choose]=useState<'all'|'attention'|'pending'|EvidenceProblem>('pending')
  const [active,edit]=useState('')
  const [saved,success]=useState(false)
  const [today,setDay]=useState(()=>destinationDay(region))
  useEffect(()=>{
    const timer=setInterval(()=>setDay(destinationDay(region)),60000)
    return ()=>clearInterval(timer)
  },[region])
  useEffect(()=>{
    let cancelled=false
    fail(false)
    setRecords(undefined)
    loadEvidence(db,region).then(next=>{
      if (!cancelled&&auth.currentUser?.uid===uid) setRecords(next)
    }).catch(()=>{if (!cancelled) fail(true)})
    return ()=>{cancelled=true}
  },[region,uid,version])
  const refresh=()=>{edit('');reload(v=>v+1)}
  const issues={
    missing:t('Нет записи','Missing record'),
    changed:t('Карточка или владелец изменились','Listing or owner changed'),
    invalid:t('Проверить поля','Check fields'),
    due:t('Пора сверить источник','Review due'),
    unknown:t('Разрешение не подтверждено','Permission unconfirmed'),
    revoked:t('Разрешение отозвано','Permission revoked'),
    expired:t('Срок разрешения истёк','Permission expired'),
  }
  if(failed)return <div role="alert">
    {t('Не удалось загрузить журнал. Проверьте доступ и соединение.','Could not load records. Check access and connection.')}
    <button type="button" className={buttonClass} onClick={refresh}>{t('Повторить','Retry')}</button>
  </div>
  if(!records)return <p role="status">{t('Загружаем журнал…','Loading records…')}</p>

  const actions:Record<ReviewAction,[string,string]>={
    draft:[t('Доработать','Needs work'),'bg-amber-50 text-amber-900'],
    request:[t('Только по запросу','Request only'),'bg-mist text-brand'],
    verify_instant:[t('Проверить мгновенную бронь','Verify instant booking'),'bg-mist text-brand'],
  }
  const checks=listings.map(row=>{
    const id=evidenceId(row.scope),record=records.get(id)
    const problems=evidenceProblems(row.scope,record,today)
    const attention=!!(problems.length||row.problems.length||row.link)
    const category=labels[row.key]||enumLabel(row.key.slice(8),t)
    return {row,id,record,problems,attention,category,action:offerReviewAction(row,problems)}
  })
  const visible=checks.filter(({row,id,record,problems,attention,category})=>
    (filter==='all'||(filter==='pending'?row.approvalStatus==='pending':filter==='attention'?attention:problems.includes(filter)))&&
    [row.title,id,category,record?.responsible].join(' ').toLowerCase().includes(search.trim().toLowerCase()))
  const selected=checks.find(c=>c.id===active)
  return <section className="space-y-3 text-sm">
    {saved&&<p role="status" className="text-teal-900">{t('Проверка сохранена.','Review saved.')}</p>}
    {selected?<div key={JSON.stringify([selected.id,selected.row.scope.listingUpdatedAt,selected.record?.rev])}><ReviewForm
      uid={uid} title={selected.row.title} category={selected.category} scope={selected.row.scope} record={selected.record} today={today}
      close={()=>edit('')} saved={()=>{success(true);refresh()}} refresh={refresh}/></div>:
    <>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
        <input type="search" className={inputClass+' col-span-2 mt-0'} value={search} onChange={e=>find(e.target.value)}
          aria-label={t('Поиск по карточке или сотруднику','Search listing or reviewer')}
          placeholder={t('Название, ID или ответственный','Title, ID or reviewer')}/>
        <select aria-label={t('Статус проверки','Review status')} className={inputClass+' mt-0'}
          value={filter} onChange={e=>choose(e.target.value as typeof filter)}>
          <option value="pending">{t('На модерации','Pending moderation')} · {checks.filter(c=>c.row.approvalStatus==='pending').length}</option>
          <option value="attention">{t('Требуют внимания','Needs attention')} · {checks.filter(c=>c.attention).length}</option>
          <option value="all">{t('Все карточки','All listings')} · {checks.length}</option>
          {Object.entries(issues).map(([key,label])=><option key={key} value={key}>{label}</option>)}
        </select>
        <button type="button" className={buttonClass} onClick={refresh}>{t('Обновить','Refresh')}</button>
      </div>
      {!visible.length&&<p role="status">{t('Нет карточек по этим условиям.','No matching listings.')}</p>}
      {visible.length>0&&<ul className="max-h-[min(62vh,36rem)] divide-y overflow-y-auto rounded-xl border border-line">{visible.map(({row,id,record,problems,category,action})=>{
        const blockers=[
          ...(row.link?[t('Сверить партнёра','Check partner link')]:[]),
          ...row.problems.filter(p=>p!=='onRequest'||action==='draft').map(p=>problemLabels[p]),
          ...problems.map(p=>issues[p]),
        ]
        return <li key={id} className="space-y-2 p-3 break-words">
          <div>
            <strong className="block text-base">{row.title}</strong>
            <span className="text-xs text-muted">{category}{filter!=='pending'&&' · '+enumLabel(row.approvalStatus,t)}</span>
          </div>
          <p className={'inline-flex rounded-full px-2.5 py-1 text-xs font-semibold '+actions[action][1]}>{actions[action][0]}</p>
          {blockers.length>0&&<ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-amber-900">
            {blockers.map(text=><li key={text}>{text}</li>)}
          </ul>}
          {action==='request'&&<p className="text-xs text-muted">{t('Уточнить цену и доступность','Check price and availability')}</p>}
          {action==='verify_instant'&&<p className="text-xs text-muted">{t('Сверить доступность и подтверждение заказа','Check availability and order confirmation')}</p>}
          {!row.scope.ownerId||!row.scope.listingUpdatedAt?
            <p className="text-xs">{t('Сначала укажите владельца и сохраните карточку.','Set the listing owner and save the listing first.')}</p>:
            <button type="button" className={buttonClass} onClick={()=>{success(false);edit(id)}}>
              {record?t('Проверка и история','Review and history'):t('Добавить проверку','Add review')}
            </button>}
        </li>
      })}</ul>}
      <details className="rounded-lg bg-mist px-3">
        <summary className="min-h-11 cursor-pointer py-3 font-medium">{t('Как проверять предложения','How to review offers')}</summary>
        <div className="space-y-2 pb-3 text-xs">
          <p><strong>{t('Для гостя','Guest-facing')}:</strong> {t('описание, фото с разрешением, розничная цена и условия.','description, approved photos, retail price and terms.')}</p>
          <p><strong>{t('Только для команды','Internal only')}:</strong> {t('источник, разрешения, нетто-тариф и срок ответа поставщика. Не добавляйте личные данные.','source, permissions, net rate and supplier response time. Do not include personal data.')}</p>
          <p>{t('Проверка не публикует карточку и не меняет бронирование.','A review does not publish the listing or change booking settings.')}</p>
        </div>
      </details>
    </>}
  </section>
}

function ReviewForm({uid,title,category,scope,record,today,close,saved,refresh}:{
  uid:string;title:string;category:string;scope:EvidenceScope;record?:EvidenceRecord;today:string
  close:()=>void;saved:()=>void;refresh:()=>void
}){
  const {t}=useLanguage()
  const current=record&&sameEvidenceScope(scope,record)
  const [draft,set]=useState(()=>evidenceDraft(current?record:undefined))
  const [attested,attest]=useState(false)
  const unchanged=unchangedEvidence(scope,record,draft)
  const ready=validEvidence(draft,today)&&!unchanged&&(draft.permission!=='confirmed'||attested)
  const [history,setHistory]=useState<EvidenceRecord[]>()
  const [busy,wait]=useState(false)
  const [error,report]=useState('')
  const states={unknown:t('Не подтверждено','Unconfirmed'),confirmed:t('Подтверждено','Confirmed'),revoked:t('Отозвано','Revoked')}
  const field=(key:Exclude<keyof EvidenceDraft,'permission'>,label:string,maxLength?:number)=>
    <label className="min-w-0">{label}
      <input className={inputClass} type={maxLength?'text':'date'} maxLength={maxLength}
        required={key!=='validUntil'&&(key!=='permissionRef'||draft.permission!=='unknown')}
        min={key==='reviewBy'?draft.verifiedOn:undefined} max={key==='verifiedOn'?today:undefined}
        value={draft[key]} onChange={e=>{attest(false);set({...draft,[key]:e.target.value})}}/>
    </label>
  return <form className="space-y-3" onSubmit={async e=>{
    e.preventDefault()
    if(busy||!ready)return
    wait(true);report('')
    try{
      await saveEvidence(db,uid,scope,draft,record?.rev??0)
      saved()
    }catch{
      report(t('Сохранить не удалось. Проверьте соединение и обновите карточку и журнал перед повтором.',
        'Save failed. Check the connection and reload the listing and review before retrying.'))
    }finally{wait(false)}
  }}>
    <button className="min-h-11 font-medium text-brand" type="button" disabled={busy} onClick={close}>{t('← К предложениям','← Back to offers')}</button>
    <div className="break-words">
      <h3 className="text-base font-semibold">{title}</h3>
      <p className="text-xs text-muted">{category} · {t('Внутренняя проверка','Internal review')}</p>
    </div>
    {record&&!current&&<p className="text-amber-900">{t('Карточка изменилась. Заново сверьте документы.','Listing changed. Check the documents again.')}</p>}
    <fieldset disabled={busy} className="grid min-w-0 gap-3 md:grid-cols-2">
      {field('sourceRef',t('Источник цены и условий','Source for price and terms'),300)}
      {field('responsible',t('Ответственный сотрудник','Responsible staff member'),100)}
      {field('verifiedOn',t('Дата проверки','Verified on'))}
      {field('reviewBy',t('Следующая проверка','Next review'))}
      <label>{t('Разрешение на публикацию','Publication permission')}
        <select className={inputClass} value={draft.permission}
          onChange={e=>{
            attest(false)
            set({...draft,permission:e.target.value as EvidenceDraft['permission'],permissionRef:'',validUntil:''})
          }}>
          {Object.entries(states).map(([key,label])=><option key={key} value={key}>{label}</option>)}
        </select>
      </label>
      {field('validUntil',t('Действует по дату включительно, если есть срок','Valid through, if time-limited'))}
      {field('permissionRef',t('Документ о разрешении или отзыве','Permission or revocation reference'),300)}
      {draft.permission==='confirmed'&&<label className="flex items-start gap-2 md:col-span-2">
        <input type="checkbox" required checked={attested} className="mt-1"
          onChange={e=>attest(e.target.checked)}/>
        {draft.validUntil?t('Я сверил разрешение для этой карточки и срок его действия.','I checked the permission and expiry date for this listing.'):
          t('Я проверил разрешение для этой карточки. Срок действия не ограничен.','I checked the permission for this listing. It has no expiry date.')}
      </label>}
    </fieldset>
    {unchanged&&<p>{t('Эта проверка уже записана.','This review is already recorded.')}</p>}
    {!validEvidence(draft,today)&&<p className="text-xs text-muted">{t('Ссылки: от 3 символов. Подтверждение или отзыв требуют документа.','References: at least 3 characters. Confirmation or revocation needs evidence.')}</p>}
    <div className="flex flex-wrap gap-2">
      <button className={buttonClass+' bg-teal-900 text-white'} disabled={busy||!ready}>{t('Сохранить проверку','Save review')}</button>
      {record&&<button type="button" className={buttonClass} onClick={async()=>{
        try{setHistory(await recentEvidence(db,scope))}
        catch{report(t('История недоступна.','History unavailable.'))}
      }}>{t('Последние 10 проверок','Last 10 reviews')}</button>}
    </div>
    <details className="text-xs text-muted">
      <summary className="cursor-pointer py-3">{t('ID карточки','Listing ID')}</summary>
      <p className="break-all">{scope.source}/{scope.listingId}</p>
    </details>
    {error&&<p role="alert">{error} <button type="button" className={buttonClass} onClick={refresh}>{t('Обновить журнал','Refresh records')}</button></p>}
    {history?.map(r=><article key={r.event} className="break-words border-t py-2">
      <strong>#{r.rev} · {r.verifiedOn} · {r.responsible}</strong>
      <p>{r.sourceRef}</p>
      <p>{states[r.permission]} · {r.permissionRef} {r.validUntil}</p>
    </article>)}
  </form>
}
