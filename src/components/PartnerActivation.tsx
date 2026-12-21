import React, {useState} from 'react'
import {useLanguage} from '../i18n'
import {enumLabel} from '../utils/enumLabels'
import {activationTasks, canLink, type ActivationTask, type PartnerActivation, type PartnerListing} from '../domain/partnerActivation'
import type {partnerCapability} from '../domain/partnerQueue'

type Capability = ReturnType<typeof partnerCapability>
export type ActivationFilter = {task: ActivationTask|'all'; capability: Capability|'all'; region: string}
export const allActivations: ActivationFilter = {task:'all', capability:'all', region:''}

export function PartnerActivationFilters({rows, regions, filter, onChange}: {
  rows: PartnerActivation[]
  regions: string[]
  filter: ActivationFilter
  onChange: (next: ActivationFilter) => void
}) {
  const {t} = useLanguage()
  const labels = {
    review: t('Разобрать заявки','Review applications'),
    create: t('Нет предложений','No listings'),
    link: t('Проверить привязку','Review unlinked'),
    moderate: t('На модерации','Awaiting moderation'),
    repair: t('Требуют исправления','Needs correction'),
    approved: t('Есть одобренные карточки','Has approved listings'),
  }
  const groups = (['all',...activationTasks] as const).map(task=>({
    task,
    count:task==='all' ? rows.length : rows.filter(row=>row.tasks.includes(task)).length,
    label:task==='all' ? t('Все задачи','All tasks') : labels[task],
  }))
  return <div className="space-y-3 text-sm">
    <div className="grid grid-cols-2 md:flex md:flex-wrap gap-2">
      <select className="min-h-11 rounded-lg border bg-white px-2 max-w-full" value={filter.capability}
        aria-label={t('Тип партнёра','Partner type')}
        onChange={e=>onChange({...filter,capability:e.target.value as ActivationFilter['capability']})}>
        <option value="all">{t('Все типы партнёров','All partner types')}</option>
        <option value="property_owner">{enumLabel('property_owner',t)}</option>
        <option value="management_company">{t('Управляющая компания','Property management company')}</option>
        <option value="service_provider">{enumLabel('service_provider',t)}</option>
        <option value="experience_operator">{enumLabel('experience_operator',t)}</option>
      </select>
      <select className="min-h-11 rounded-lg border bg-white px-2 max-w-full" value={filter.region}
        aria-label={t('Направление','Destination')} onChange={e=>onChange({...filter,region:e.target.value})}>
        <option value="">{t('Все направления','All destinations')}</option>
        {regions.map(region=><option key={region} value={region}>{enumLabel(region,t)}</option>)}
      </select>
    </div>
    <select className="min-h-11 w-full bg-white rounded-lg border px-2 md:hidden" value={filter.task}
      aria-label={t('Следующий шаг','Next step')} onChange={e=>onChange({...filter,task:e.target.value as ActivationFilter['task']})}>
      {groups.map(({task,label,count})=><option key={task} value={task}>{label} · {count}</option>)}
    </select>
    <div className="hidden md:flex flex-wrap gap-2" role="group" aria-label={t('Следующий шаг','Next step')}>
      {groups.map(({task,label,count})=><button key={task} type="button"
        className="min-h-11 rounded-xl border border-line px-3 text-left aria-pressed:bg-brand aria-pressed:text-white"
        aria-pressed={filter.task===task} onClick={()=>onChange({...filter,task:task===filter.task?'all':task})}>
        {label} · {count}
      </button>)}
    </div>
    <p className="text-xs text-muted">{t('Сначала самые старые заявки на проверку. У одного партнёра может быть несколько задач. Одобрение карточки не гарантирует доступность.',
      'Oldest pending applications first. A partner can have several tasks. Approved listings do not guarantee availability.')}</p>
  </div>
}

export function PartnerActivationCard({row, now, onOpenModeration}: {
  row: PartnerActivation
  now: number
  onOpenModeration?: () => void
}) {
  const {t}=useLanguage()
  const {account, milestone, appliedAt, tasks, pending, mismatched, corrections}=row
  if (account.status!=='pending' && account.status!=='approved') return null
  const age=appliedAt && now>=appliedAt ? Math.floor((now-appliedAt)/60_000) : undefined
  return <section className="rounded-lg bg-white p-3 text-sm space-y-1">
    {account.status==='pending' ? <strong>{t('Проверьте заявку и условия сотрудничества','Review application and terms')}</strong> :
      <p>{t('По договору','Linked listings')} · {milestone.linked} · {t('Одобрено','Approved')} · {milestone.live} · {t('На проверке','Pending review')} · {milestone.pending}</p>}
    {!milestone.live && <p className="text-muted">{t('С момента заявки','Since application')} · {age===undefined
      ? t('Время неизвестно','Time unknown')
      : age<60 ? age+' '+t('мин','min') : age<1440 ? Math.floor(age/60)+' '+t('ч','h') : Math.floor(age/1440)+' '+t('дн.','days')}</p>}
    {account.status==='approved' && <>
      {milestone.minutes!==undefined&&<p>{t('От заявки до создания первого связанного предложения, мин','Application to first linked listing creation, minutes')} · {milestone.minutes}</p>}
      {tasks.includes('create')&&<p>{t('Пригласите партнёра создать первое предложение в кабинете.','Invite the partner to create a first listing in their workspace.')}</p>}
      {milestone.unlinked>0&&<p className="text-amber-900">{t('Предложения заявителя без привязки к договору. Проверьте компанию перед назначением.','Applicant listings without an agreement. Check the company before linking.')} · {milestone.unlinked}</p>}
      {mismatched.length>0&&<div className="text-amber-900">
        <p>{t('Проверьте владельца, регион и активную категорию. Эти карточки исключены из подсчёта.','Check owner, region and active category. These listings are excluded from totals.')}</p>
        {mismatched.map(item=><p key={item.key}>{item.title} · {item.key}</p>)}
      </div>}
      {corrections.length>0&&<p className="text-amber-900">{t('Уточните замечания к карточкам','Check listing feedback')} · {corrections.map(r=>r.title).join(', ')}</p>}
      {pending.length>0&&<div>
        <p>{t('Ожидают модерации','Awaiting moderation')} · {pending.map(r=>r.title).join(', ')}</p>
        {onOpenModeration&&<button type="button" className="min-h-11 text-brand font-semibold underline" onClick={onOpenModeration}>{t('Открыть очередь модерации','Open moderation queue')} →</button>}
      </div>}
    </>}
  </section>
}

export function PartnerListingPicker({listings, transfers, selected, onChange}: {
  listings: PartnerListing[]
  transfers: () => PartnerListing[]
  selected: string[]
  onChange: (key: string, checked: boolean) => void
}) {
  const {t} = useLanguage()
  const [includeTransfers, setIncludeTransfers] = useState(false)
  const [search, setSearch] = useState('')
  const term=search.trim().toLowerCase()
  const other=includeTransfers||selected.length ? transfers() : []
  const picked = new Set(selected)
  const eligible = new Set([...listings,...other].filter(canLink).map(r=>r.key))
  const missing = selected.filter(key=>!eligible.has(key))
  const visible = (item: PartnerListing) => picked.has(item.key) || (item.title+' '+item.key).toLowerCase().includes(term)
  const option = (item: PartnerListing, foreign: boolean) => (
    <label key={item.key} className="flex min-h-11 items-center gap-2 px-2.5 py-1.5 cursor-pointer">
      <input type="checkbox" checked={!!item.partnerId || picked.has(item.key)}
        disabled={!canLink(item) || (!picked.has(item.key) && selected.length >= 100)}
        onChange={e=>onChange(item.key,e.target.checked)}/>
      <span className="min-w-0">{item.title} · {item.key} · {enumLabel(item.approvalStatus,t)}
        {foreign&&<span className="block text-amber-800">{t('Смена владельца','Owner transfer')} · {item.ownerId}</span>}
        {!item.partnerId&&!canLink(item)&&<span className="block">{t('Сначала одобрите карточку','Approve this listing first')}</span>}
      </span>
      {item.partnerId&&<span className="ml-auto text-xs text-confirmed">{t('Уже у партнёра','Assigned')}</span>}
    </label>
  )
  return <div className="space-y-1 sm:col-span-2">
    <p>{t('После сохранения выбранные предложения перейдут партнёру. Его условия начнут действовать только для новых заказов.', 'Link to agreement. Saving transfers selected listings to this partner and applies their terms to future orders.')}</p>
    <label className="flex items-center gap-2 min-h-11">
      <input type="checkbox" checked={includeTransfers} onChange={e=>setIncludeTransfers(e.target.checked)}/>
      {t('Показать карточки других владельцев без договора','Show unlinked listings from other owners')}
    </label>
    {(includeTransfers || listings.length>5 || search) && <input type="search" className="bg-white rounded-lg border min-h-11 w-full px-2"
      placeholder={t('Название или ID предложения','Listing name or ID')} aria-label={t('Найти предложение','Find listing')}
      value={search} onChange={e=>setSearch(e.target.value)}/>}
    {(listings.length>0 || includeTransfers || selected.length>0)&&<div className="max-h-48 overflow-y-auto rounded-md border border-line divide-y">
      {listings.filter(visible).map(item=>option(item,false))}
      {other.filter(item=>includeTransfers?visible(item):picked.has(item.key)).map(item=>option(item,true))}
      {includeTransfers&&!other.some(visible)&&<p className="p-2">{t('Нет подходящих карточек других владельцев','No matching listings from other owners')}</p>}
    </div>}
    {selected.length>0&&<p>{t('Выбрано','Selected')} · {selected.length} / 100</p>}
    {missing.map(key=><button key={key} type="button" className="min-h-11 underline text-danger" onClick={()=>onChange(key,false)}>
      {t('Данные изменились. Убрать из выбора','Listing changed. Remove selection')} · {key}
    </button>)}
  </div>
}
