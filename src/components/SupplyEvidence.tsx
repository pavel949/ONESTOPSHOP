import {useState, useEffect} from 'react'
import {auth, db} from '../firebase'
import {useLanguage} from '../i18n'
import {enumLabel} from '../utils/enumLabels'
import {destinationDay} from '../domain/destinationClock'
import type {AuditedListing, CoverageIssue} from '../domain/supplyAudit'
import {
  evidenceDraft, evidenceId, evidenceProblems, sameEvidenceScope, unchangedEvidence, validEvidence,
  type EvidenceDraft, type EvidenceRecord, type EvidenceProblem, type EvidenceScope,
} from '../domain/supplyEvidence'
import {loadEvidence, recentEvidence, saveEvidence} from '../services/supplyEvidence'

const inputClass='mt-1 min-w-0 w-full min-h-11 rounded-lg bg-white border p-2'
const buttonClass='min-h-11 rounded-lg border px-3 py-2 font-medium disabled:opacity-50'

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
    <summary className="font-semibold cursor-pointer text-brand py-2">
      {t('Источники и разрешения','Sources and permissions')} · {props.listings.length}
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
  const [filter,choose]=useState<'all'|'attention'|EvidenceProblem>('attention')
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

  const checks=listings.map(row=>{
    const id=evidenceId(row.scope),record=records.get(id)
    const problems=evidenceProblems(row.scope,record,today)
    const attention=!!(problems.length||row.problems.length||row.link)
    const category=labels[row.key]||enumLabel(row.key.slice(8),t)
    return {row,id,record,problems,attention,category}
  })
  const visible=checks.filter(({row,id,record,problems,attention,category})=>
    (filter==='all'||(filter==='attention'?attention:problems.includes(filter)))&&
    [row.title,id,category,record?.responsible].join(' ').toLowerCase().includes(search.trim().toLowerCase()))
  const selected=checks.find(c=>c.id===active)
  return <section className="space-y-3 text-sm">
    <p>{t('Только для администраторов. Указывайте ссылки или номера документов без личных данных. Проверка не меняет статус публикации.','Admins only. Enter document links or references without personal data. Reviews do not change publication status.')}</p>
    {saved&&<p role="status" className="text-teal-900">{t('Проверка сохранена.','Review saved.')}</p>}
    {selected?<div key={JSON.stringify([selected.id,selected.row.scope.listingUpdatedAt,selected.record?.rev])}><ReviewForm
      uid={uid} title={selected.row.title+' · '+selected.category} scope={selected.row.scope} record={selected.record} today={today}
      close={()=>edit('')} saved={()=>{success(true);refresh()}} refresh={refresh}/></div>:
    <>
      <div className="flex flex-wrap gap-2">
        <input type="search" className={inputClass+' flex-1 basis-48'} value={search} onChange={e=>find(e.target.value)}
          aria-label={t('Поиск по карточке или сотруднику','Search listing or reviewer')}
          placeholder={t('Название, ID или ответственный','Title, ID or reviewer')}/>
        <select aria-label={t('Статус проверки','Review status')} className={inputClass+' flex-1 basis-48 max-w-full'}
          value={filter} onChange={e=>choose(e.target.value as typeof filter)}>
          <option value="attention">{t('Требуют внимания','Needs attention')} · {checks.filter(c=>c.attention).length}</option>
          <option value="all">{t('Все карточки','All listings')} · {checks.length}</option>
          {Object.entries(issues).map(([key,label])=><option key={key} value={key}>{label}</option>)}
        </select>
        <button type="button" className={buttonClass} onClick={refresh}>{t('Обновить','Refresh')}</button>
      </div>
      {!visible.length&&<p>{t('Нет карточек по этим условиям.','No matching listings.')}</p>}
      <ul className="divide-y max-h-[56vh] overflow-y-auto">{visible.map(({row,id,record,problems,category})=>
        <li key={id} className="py-3 break-words">
          <strong>{row.title}</strong> · {category} · {enumLabel(row.approvalStatus,t)}
          <p className="text-xs text-muted break-all">{row.scope.source}/{row.scope.listingId}</p>
          {record&&<p>{record.responsible} · {record.verifiedOn} → {record.reviewBy}</p>}
          {row.link&&<p className="text-amber-900">{t('Сверить привязку партнёра','Review partner link')}</p>}
          {row.problems.map(p=><p key={p} className="text-amber-900">{problemLabels[p]}</p>)}
          {problems.map(p=><p key={p} className="text-amber-900">{issues[p]}</p>)}
          {!problems.length&&<p>{t('Разрешение зафиксировано','Permission recorded')} {record?.validUntil}</p>}
          {!row.scope.ownerId||!row.scope.listingUpdatedAt?
            <p>{t('Сначала укажите владельца и сохраните карточку.','Set the listing owner and save the listing first.')}</p>:
            <button type="button" className={buttonClass+' mt-1'} onClick={()=>{success(false);edit(id)}}>
              {record?t('Проверка и история','Review and history'):t('Добавить проверку','Add review')}
            </button>}
        </li>
      )}</ul>
    </>}
  </section>
}

function ReviewForm({uid,title,scope,record,today,close,saved,refresh}:{
  uid:string;title:string;scope:EvidenceScope;record?:EvidenceRecord;today:string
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
    <strong className="break-words">{title} · {scope.listingId}</strong>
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
    <p className="text-xs">{t('Укажите минимум 3 символа для каждой ссылки. При подтверждении и отзыве нужен документ.','Use at least 3 characters per reference. Confirmation and revocation require evidence.')}</p>
    <div className="flex flex-wrap gap-2">
      <button className={buttonClass+' bg-teal-900 text-white'} disabled={busy||!ready}>{t('Сохранить проверку','Save review')}</button>
      <button className={buttonClass} type="button" disabled={busy} onClick={close}>{t('Назад','Back')}</button>
      {record&&<button type="button" className={buttonClass} onClick={async()=>{
        try{setHistory(await recentEvidence(db,scope))}
        catch{report(t('История недоступна.','History unavailable.'))}
      }}>{t('Последние 10 проверок','Last 10 reviews')}</button>}
    </div>
    {error&&<p role="alert">{error} <button type="button" className={buttonClass} onClick={refresh}>{t('Обновить журнал','Refresh records')}</button></p>}
    {history?.map(r=><article key={r.event} className="break-words border-t py-2">
      <strong>#{r.rev} · {r.verifiedOn} · {r.responsible}</strong>
      <p>{r.sourceRef}</p>
      <p>{states[r.permission]} · {r.permissionRef} {r.validUntil}</p>
    </article>)}
  </form>
}
