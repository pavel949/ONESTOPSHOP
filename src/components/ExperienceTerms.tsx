import {useState} from 'react'
import type {CustomerEnquiry} from '../types'
import {destinationDay, destinationZone} from '../domain/destinationClock'
import {fareCents, fareText, proposalTotal, validProposalWindow, type ExperienceRates} from '../domain/experienceProposal'
import {useLanguage} from '../i18n'
import {askConfirm} from './ConfirmDialog'

type Props = {row:CustomerEnquiry; role:'guest'|'supplier'|'admin'}

export function ExperienceTerms({row,role}:Props) {
  if (row.enquiryType !== 'experience_enquiry' || !row.experienceParty || !row.targetOwnerId ||
      (!row.experienceProposal && role !== 'supplier')) return null
  const proposal = row.experienceProposal
  // A concurrent revision discards any editor based on obsolete terms.
  return <Terms key={[row.id,role,proposal?.version,proposal?.acceptedAt].join('-')} row={row} role={role}/>
}

function Terms({row,role}:Props & {key?:string}) {
  const {t} = useLanguage()
  const offer = row.experienceProposal
  const {children,departure} = row.experienceParty
  const adults = row.guests - children
  const [route,setRoute] = useState(offer?.route ?? '')
  const [adult,setAdult] = useState(offer ? (offer.adultCents / 100).toFixed(2) : '')
  const [child,setChild] = useState(offer ? (offer.childCents / 100).toFixed(2) : '')
  const [expires,setExpires] = useState(offer?.expires ?? '')
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState(false)
  const [sent,setSent] = useState(false)
  const adultCents = fareCents(adult)
  const childCents = children ? fareCents(child) : 0
  const total = proposalTotal(row.guests,children,adultCents,childCents)
  const open = row.status === 'new' || row.status === 'replied'
  const active = open && !offer?.acceptedAt
  const canPropose = role === 'supplier' && active && validProposalWindow(row,row.checkInDate)
  const expired = offer && !validProposalWindow(row,offer.expires)
  const canAccept = role === 'guest' && active && offer && !expired
  const zone = destinationZone(row.destinationId)
  const field = 'block bg-white border border-line rounded-ctl p-2 text-base min-h-11 w-full min-w-0'
  const button = 'px-3 py-2 min-h-11 rounded-ctl bg-brand text-white font-semibold disabled:opacity-50'
  if (!offer && !canPropose) return null

  async function submit(rates?:ExperienceRates) {
    if (busy || sent) return
    if (!rates && !await askConfirm([
      t('Согласовать маршрут и итоговую сумму?', 'Accept this route and total?')+' #'+offer.version,
      offer.route, row.checkInDate+' '+departure, fareText(offer.totalCents),
      t('Бронь и оплата оформляются отдельно.', 'Booking and payment are separate.')
    ].join('\n'))) return
    setBusy(true)
    setError(false)
    try {
      const {authHeaders} = await import('../services/ledgerClient')
      const response = await fetch('/api/experiences/proposal',{
        method:'POST',
        headers:{...await authHeaders(),'Content-Type':'application/json'},
        body:JSON.stringify({id:row.id,version:offer?.version ?? 0,action:rates ? 'propose' : 'accept',rates})
      })
      if (!response.ok || (await response.json()).ok !== true) throw Error()
      setSent(true)
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }

  return <section className="min-w-0 rounded-card bg-white border border-line p-3 space-y-2 text-sm text-ink">
    {offer && <div aria-live="polite" className="space-y-1">
      <strong className="text-brand">
        {offer.acceptedAt ? t('Гость согласовал условия','Guest accepted the terms')
          : !open || expired ? t('Предложение недействительно','Offer no longer valid')
          : offer.version > 1 ? t('Обновлённое предложение','Revised offer') : t('Предложение организатора','Operator offer')} #{offer.version}
      </strong>
      <p className="whitespace-pre-line font-semibold">{offer.route}</p>
      <p>{row.checkInDate} {departure} · {zone}</p>
      <p>{t('Взрослые','Adults')} · {adults} × {fareText(offer.adultCents)}</p>
      {children > 0 && <p>{t('Дети','Children')} · {children} × {fareText(offer.childCents)}</p>}
      <p className="font-semibold text-base">{t('Итого за группу','Group total')} · {fareText(offer.totalCents)}</p>
      {!offer.acceptedAt && <p>{t('Действует до','Valid through')} {offer.expires} · {zone}</p>}
      {offer.acceptedAt || canAccept ? <p>{t('Бронь и оплата оформляются отдельно.', 'Booking and payment are separate.')}</p>
        : expired && open && role === 'guest' && <p>{t('Запросите новые условия в переписке.','Ask for updated terms in this conversation.')}</p>}
    </div>}
    {canAccept && <button type="button" className={button} disabled={busy || sent} onClick={()=>void submit()}>
      {t('Согласовать маршрут и сумму','Accept route and total')} · {fareText(offer.totalCents)}
    </button>}
    {canPropose && <details>
      <summary className="cursor-pointer min-h-11 py-3 text-brand font-semibold">
        {offer ? t('Изменить предложение','Revise offer') : t('Предложить маршрут и цену','Propose route and price')}
      </summary>
      <form className="space-y-2" onSubmit={event=>{
        event.preventDefault()
        if (route.trim() && total && validProposalWindow(row,expires)) void submit({route,adultCents,childCents,expires})
      }}>
        <p>{row.checkInDate} {departure} · {zone}</p>
        <label className="block">{t('Маршрут и условия','Route and terms')}
          <textarea required maxLength={300} className={field} value={route} onChange={e=>setRoute(e.target.value)}/>
        </label>
        <label className="block">{t('За взрослого, USD','Per adult, USD')} × {adults}
          <input required inputMode="decimal" className={field} value={adult} onChange={e=>setAdult(e.target.value)}/>
        </label>
        {children > 0 && <label className="block">{t('За ребёнка, USD','Per child, USD')} × {children}
          <input required inputMode="decimal" className={field} value={child} onChange={e=>setChild(e.target.value)}/>
        </label>}
        <label className="block">{t('Действует до','Valid through')} · {zone}
          <input required type="date" min={destinationDay(row.destinationId)} max={row.checkInDate} className={field} value={expires} onChange={e=>setExpires(e.target.value)}/>
        </label>
        <p role="status">{total ? t('Итого за группу','Group total')+' · '+fareText(total)
          : t('Укажите цену за каждое место. Для бесплатного детского места введите 0.','Enter each fare. Use 0 for a free child seat.')}</p>
        <button type="submit" className={button} disabled={busy || sent || !route.trim() || !total || !validProposalWindow(row,expires)}>
          {t('Отправить предложение','Send offer')}
        </button>
      </form>
    </details>}
    {error && <p role="alert" className="text-danger">{t('Действие не подтверждено. Обновите переписку и проверьте условия перед повтором.',
      'Action unconfirmed. Refresh the conversation and review the terms before retrying.')}</p>}
    {sent && <p role="status">{t('Сохранено. Обновляем переписку…','Saved. Updating the conversation…')}</p>}
  </section>
}
