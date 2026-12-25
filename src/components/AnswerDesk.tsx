import {useCallback, useEffect, useRef, useState, type ReactNode} from 'react'
import {ArrowLeft, ChevronLeft, ChevronRight} from 'lucide-react'
import {useCurrency} from '../currency'
import type {BookingRules, PlaceDesk} from '../domain/hotelCard'
import {seatings} from '../domain/hotelCard'
import type {Lead} from '../domain/leadDesk'
import {addDays, canAct, dayText, eventNeeds, eventTypes, guestMessage, guestsText, headline, holdExpired, isTime, kindText, localNow, momentText, optionNames, placeMessage, prepayment, teamTodo, venueLine, whenText,
  type PlaceRequest} from '../domain/placeRequest'
import {thb} from '../domain/thb'
import {useWide} from '../hooks/useWide'
import {useLanguage} from '../i18n'
import {authHeaders} from '../services/ledgerClient'
import {askConfirm} from './ConfirmDialog'
import {button, control, Rows, StatusCard} from './kit'
import {LeadClock, type Desk} from './LeadDesk'
import {OfferBuilder} from './OfferBuilder'
import {WhenFields, type When} from './PlaceRequestForm'

export type RequestRow = {
  id: string; reference: string; name: string; phone: string; email: string; channel: string; account: boolean; createdAt: number; request: PlaceRequest
  guestLink: string; placeLink: string; load: {atTime: number; sameDay: number; events: number}; desk: PlaceDesk; rules: BookingRules; capacity: number
}
type Board = {requests: RequestRow[]; day: string; confirmed: {id: string; name: string; request: PlaceRequest}[]}
export type Act = (body: Record<string, unknown>) => Promise<boolean>

async function call(path: string, body?: unknown) {
  const response = await fetch('/api/admin/' + path, {method: body ? 'POST' : 'GET', cache: 'no-store', headers: {...await authHeaders(), 'Content-Type': 'application/json'},
    ...(body ? {body: JSON.stringify(body)} : {})})
  const answer = await response.json().catch(() => null)
  if (!response.ok || !answer) throw Error(answer?.code || String(response.status))
  return answer
}
const card = 'rounded-card border border-line-soft bg-white'
const digits = (phone: string) => phone.replace(/\D/g, '')
const isPast = (r: PlaceRequest) => (r.until || r.date) < localNow(r.destinationId).day

/** Everything that waits for the team, oldest first, whatever part of the site it came from. The owner answers from here. */
export default function AnswerDesk({openLead, focus = '', shown}: {openLead: (lead: Lead) => void; focus?: string; shown?: () => void}) {
  const {t, locale} = useLanguage()
  const {formatPrice} = useCurrency()
  const wide = useWide(), section = useRef<HTMLElement>(null)
  const [loaded, setBoard] = useState<Board>(), [desk, setDesk] = useState<Desk>()
  const [failed, fail] = useState(false), [busy, lock] = useState(false), [problem, warn] = useState(''), [note, say] = useState(''), [all, showAll] = useState(false)
  const [day, setDay] = useState(() => addDays(localNow('phuket').day, 0)), [picked, pick] = useState(focus)
  const turn = useRef(0)
  const load = useCallback(async () => {
    const mine = ++turn.current
    const [places, leads] = await Promise.allSettled([call(`places/requests?day=${day}&id=${encodeURIComponent(picked)}`) as Promise<Board>, call('lead-desk') as Promise<Desk>])
    if (mine !== turn.current) return
    if (places.status === 'fulfilled') setBoard(places.value)
    if (leads.status === 'fulfilled') setDesk(leads.value)
    fail(places.status === 'rejected' || leads.status === 'rejected')
  }, [day, picked])
  useEffect(() => {
    void load()
    const again = () => { if (document.visibilityState === 'visible') void load() }
    const timer = setInterval(again, 60000)
    addEventListener('focus', again)
    return () => { clearInterval(timer); removeEventListener('focus', again) }
  }, [load])
  useEffect(() => { if (focus) { pick(focus); section.current?.scrollIntoView({block: 'start'}); shown?.() } }, [focus])

  // Either half is worth showing on its own: the alert below says that the other one is missing.
  if (!loaded && !desk) return failed ? <section className={card + ' p-4'}><p role="alert">{t('Заявки не загрузились.', 'Requests did not load.')}{' '}
      <button type="button" className="min-h-11 font-semibold text-brand underline" onClick={() => void load()}>{t('Повторить', 'Retry')}</button></p></section>
    : <p role="status" className="p-3 text-muted">{t('Загружаем заявки…', 'Loading requests…')}</p>

  const board: Board = loaded ?? {requests: [], day, confirmed: []}, waiting = desk?.waiting ?? []
  const since = (at: number) => { const min = Math.max(1, Math.round((Date.now() - at) / 60000)); return min < 60 ? min + ' ' + t('мин', 'min') : min < 2880 ? Math.round(min / 60) + ' ' + t('ч', 'h') : Math.round(min / 1440) + ' ' + t('дн.', 'd') }
  const kinds: Record<Lead['kind'], string> = {stay: t('Жильё', 'Stay'), service: t('Услуга', 'Service'), experience: t('Впечатление', 'Experience'), purchase: t('Покупка', 'Purchase'), help: t('Помощь', 'Help'), partner: t('Партнёр', 'Partner'),
    table: t('Стол', 'Table'), time: t('Спа', 'Spa'), event: t('Мероприятие', 'Event')}
  const todo = (row: RequestRow) => isPast(row.request) && row.request.state !== 'confirmed' ? 'answer' : teamTodo(row.request)
  const ours = board.requests.filter(x => !['', 'guest'].includes(todo(x))), theirs = board.requests.filter(x => todo(x) === 'guest')
  const queue: ({id: string; at: number; row: RequestRow; lead?: undefined} | {id: string; at: number; lead: Lead; row?: undefined})[] = [
    ...ours.map(row => ({id: row.id, at: row.request.changedAt || row.createdAt, row})),
    ...waiting.filter(lead => !['table', 'time', 'event'].includes(lead.kind)).map(lead => ({id: lead.id, at: lead.createdAt, lead})),
  ].sort((a, b) => a.at - b.at)
  const current = picked || (wide ? queue[0]?.id ?? theirs[0]?.id ?? '' : '')
  const row = board.requests.find(x => x.id === current), lead = row ? undefined : waiting.find(x => x.id === current)

  const reasons: Record<string, string> = {changed: t('Запрос уже изменился. Показываем свежие данные.', 'The request has changed. Fresh details are shown.'), state: t('Этот шаг уже сделан. Показываем свежие данные.', 'This step is already done. Fresh details are shown.'),
    past: t('Этот день уже прошёл.', 'This day has passed.'), time: t('Выберите время в будущем.', 'Choose a time in the future.'), reply: t('Напишите ответ гостю.', 'Write an answer for the guest.')}
  const act = (item: RequestRow): Act => async body => {
    if (busy) return false
    lock(true); warn(''); say('')
    try {
      const next = await call('places/requests/' + item.id, {revision: item.request.revision, ...body})
      if (body.type === 'told' || (item.account && !next.untold && ['confirm', 'other', 'full', 'offer'].includes(String(body.type)))) say(item.name + ': ' + t('гость знает ответ.', 'the guest knows the answer.'))
      return true
    }
    catch (error) { warn(reasons[(error as Error).message] ?? t('Не сохранилось. Проверьте связь и повторите.', 'Not saved. Check the connection and try again.')); return false }
    finally { await load(); lock(false) }
  }
  async function settle(item: Lead, action: 'take' | 'answered') {
    if (busy) return
    lock(true); warn('')
    try { await call('lead-desk/' + action, {id: item.id}) } catch { warn(reasons.changed) }
    finally { await load(); lock(false) }
  }
  const leadLine = (item: Lead) => item.title ? item.title + (item.amountUsd ? ' · ' + formatPrice(item.amountUsd) : '') : t('Новая заявка', 'New request')
  const leadActions = (item: Lead) => <div className="flex flex-wrap gap-2">
    <button type="button" className={button.primary} onClick={() => openLead(item)}>{t('Открыть и ответить', 'Open and answer')}</button>
    {item.state === 'open' ? <button type="button" className={button.secondary} disabled={busy} onClick={() => void settle(item, 'take')}>{t('Беру', 'Take')}</button>
      : <button type="button" className={button.secondary} disabled={busy} onClick={() => void settle(item, 'answered')}>{t('Гостю ответили', 'The guest is answered')}</button>}
  </div>

  const line = (id: string, kind: string, title: string, where: string, wait?: number) => <li key={id}><button type="button" aria-current={current === id || undefined} data-request={id} onClick={() => pick(id)}
    className="block w-full cursor-pointer rounded-ctl border border-transparent px-4 py-3 text-left hover:bg-mist aria-[current]:border-line aria-[current]:bg-mist">
    <span className="flex justify-between gap-3 text-sm text-muted"><span className="font-semibold">{kind}</span>{wait !== undefined && <span className="tabular-nums">{since(wait)}</span>}</span>
    <span className="block font-semibold text-ink [overflow-wrap:anywhere]">{title}</span>{where && <span className="block text-sm text-muted">{where}</span>}</button></li>
  const requestLine = (item: {id: string; request: PlaceRequest}, wait?: number) => line(item.id, kindText(item.request.kind, 'ru'), item.request.kind === 'event' || wait !== undefined ? headline(item.request, 'ru') : item.request.time + ' · ' + guestsText(item.request.guests, 'ru'), venueLine(item.request, 'ru'), wait)

  const today = localNow('phuket').day
  const dayName = day === today ? t('сегодня', 'today') : day === addDays(today, 1) ? t('завтра', 'tomorrow') : dayText(day, 'ru').toLowerCase()
  const step = 'grid size-11 cursor-pointer place-items-center rounded-ctl hover:bg-mist'
  const agenda = <div>
    <div className="flex items-center justify-between gap-2 pl-4"><h3 className="text-card">{t('Подтверждено на', 'Confirmed for')} {dayName}</h3>
      <span className="flex"><button type="button" className={step} aria-label={t('Предыдущий день', 'Previous day')} onClick={() => setDay(addDays(day, -1))}><ChevronLeft className="size-5" aria-hidden/></button>
        <button type="button" className={step} aria-label={t('Следующий день', 'Next day')} onClick={() => setDay(addDays(day, 1))}><ChevronRight className="size-5" aria-hidden/></button></span></div>
    {board.confirmed.length ? <ul>{board.confirmed.map(x => requestLine(x))}</ul> : <p className="px-4 pb-2 text-muted">{t('Пока ничего.', 'Nothing yet.')}</p>}
  </div>
  const guestTurn = !!theirs.length && <div><h3 className="px-4 pb-1 text-card">{t('Ждём гостя', 'Waiting for the guest')} · {theirs.length}</h3><ul>{theirs.map(x => requestLine(x, x.request.changedAt))}</ul></div>
  const heading = <h2 className={wide ? 'px-4 text-panel' : 'text-section'}>{t('Ждут ответа', 'Waiting for an answer')} · {queue.length}</h2>
  const empty = !queue.length && !failed && <p className={wide ? 'px-4 text-muted' : card + ' p-4 text-muted'}>{t('Все ответы отправлены.', 'Everything is answered.')}</p>
  const alert = <>{failed && <p role="alert" className="rounded-card bg-ochre-50 p-3 text-ochre">{loaded && desk ? t('Нет связи: список мог устареть.', 'No connection: the list may be out of date.') : t('Часть заявок не загрузилась.', 'Some requests did not load.')}{' '}
      <button type="button" className="min-h-11 font-semibold text-brand underline" onClick={() => void load()}>{t('Повторить', 'Retry')}</button></p>}
    {problem && <p role="alert" className="rounded-card bg-danger-50 p-3 text-danger">{problem}</p>}{note && <p role="status" className="rounded-card bg-confirmed-50 p-3 text-confirmed">{note}</p>}</>
  const first = all ? queue : queue.slice(0, 8)
  const more = queue.length > first.length && <button type="button" className={button.secondary + ' w-full'} onClick={() => showAll(true)}>{t('Показать ещё', 'Show more')} · {queue.length - first.length}</button>
  const clock = desk && <LeadClock desk={desk} reload={load}/>
  const full = row ? <Request key={row.id + ':' + row.request.revision} row={row} act={act(row)} busy={busy} since={since} wide={wide}/>
    : lead ? <div className="space-y-4"><div><p className="text-sm text-muted">{kinds[lead.kind]} · {new Date(lead.createdAt).toLocaleString(locale, {timeZone: 'Asia/Bangkok', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit'})}</p>
        <h3 className="text-section [overflow-wrap:anywhere]">{leadLine(lead)}</h3></div>
        <p>{lead.state === 'taken' ? t('Взял(а) ', 'Taken by ') + lead.takenBy : t('Ждёт ответа', 'Waiting for') + ' ' + since(lead.createdAt)}</p>{leadActions(lead)}</div> : null

  if (wide) return <section ref={section} data-answer-desk className="space-y-3">{alert}
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(250px,330px)_minmax(0,1fr)]">
      <div className={card + ' space-y-5 px-2 py-4'}>{heading}{empty}
        {!!queue.length && <ul className="!mt-2 space-y-1">{first.map(x => x.row ? requestLine(x.row, x.at) : line(x.id, kinds[x.lead.kind], leadLine(x.lead), x.lead.state === 'taken' ? t('Взял(а) ', 'Taken by ') + x.lead.takenBy : '', x.at))}</ul>}{more}
        {guestTurn}{agenda}</div>
      <div className={card + ' min-h-40 p-6'}>{full ?? <p className="text-muted">{t('Выберите заявку слева.', 'Choose a request on the left.')}</p>}</div>
    </div>{clock}</section>
  if (picked && full) return <section ref={section} data-answer-desk className="space-y-3">
    <button type="button" className="inline-flex min-h-11 cursor-pointer items-center gap-2 font-semibold text-brand" onClick={() => pick('')}><ArrowLeft className="size-5" aria-hidden/>{t('Все заявки', 'All requests')}</button>
    {alert}<div className={card + ' p-4'}>{full}</div></section>
  return <section ref={section} data-answer-desk className="space-y-3">{heading}{alert}{empty}
    <ul className="space-y-3">{first.map(x => <li key={x.id} data-request={x.id} className={card + ' p-4'}>
      {x.row ? <Request key={x.row.request.revision} row={x.row} act={act(x.row)} busy={busy} since={since} open={() => pick(x.id)}/>
        : <div className="space-y-3"><Top kind={kinds[x.lead.kind]} wait={t('ждёт', 'waiting') + ' ' + since(x.at)}/><p className="text-card [overflow-wrap:anywhere]">{leadLine(x.lead)}</p>{leadActions(x.lead)}</div>}</li>)}</ul>{more}
    {(guestTurn || agenda) && <div className={card + ' space-y-5 px-1 py-4'}>{guestTurn}{agenda}</div>}{clock}</section>
}

function Top({kind, wait}: {kind: string; wait: string}) {
  return <p className="flex items-center justify-between gap-3 text-sm"><span className="text-muted">{kind}</span><span className="rounded-ctl bg-ochre-50 px-2.5 py-1 font-semibold text-ochre">{wait}</span></p>
}

/** One request with the single next step. `open` is given on a phone card, where long steps open on their own screen. */
function Request({row, act, busy, since, open, wide}: {key?: string | number; row: RequestRow; act: Act; busy: boolean; since: (at: number) => string; open?: () => void; wide?: boolean}) {
  const {t, lang} = useLanguage()
  const {request: r, desk} = row, event = r.kind === 'event', past = isPast(r), todo = past && r.state !== 'confirmed' ? 'answer' : teamTodo(r)
  const [other, propose] = useState(!!wide), [when, setWhen] = useState<When>({date: r.date, time: '', guests: r.guests}), [building, build] = useState(false), [reply, write] = useState('')
  const place = r.kind === 'table' ? t('ресторан', 'the restaurant') : r.kind === 'time' ? t('спа', 'the spa') : t('отель', 'the hotel')
  const where = r.kind === 'table' ? t('ресторану', 'the restaurant') : r.kind === 'time' ? t('спа', 'the spa') : t('отелю', 'the hotel')
  const reach = row.channel === 'telegram' ? 'Telegram' : row.channel === 'phone' ? t('звонок', 'call') : row.channel === 'whatsapp' ? 'WhatsApp' : row.account ? t('кабинет', 'account') : ''
  const toPlace = (purpose: 'ask' | 'tell') => `https://wa.me/${digits(desk.whatsapp)}?text=` + encodeURIComponent(placeMessage(r, row.reference, desk.answers && purpose === 'ask' && row.placeLink ? location.origin + row.placeLink : '', desk.lang, purpose))
  const askPlace = <a className={button.secondary} href={toPlace('ask')} target="_blank" rel="noopener noreferrer" onClick={() => void act({type: 'place-asked'})}>{r.askedPlace ? t('Спросить ещё раз', 'Ask again') : t('Спросить', 'Ask') + ' ' + place}</a>
  const cancel = canAct(r, 'cancel', 'team') && !past && <button type="button" className={button.danger} disabled={busy}
    onClick={async () => { if (await askConfirm(t('Отменить?', 'Cancel?') + ' ' + venueLine(r, 'ru') + ', ' + whenText(r, 'ru') + '.')) await act({type: 'cancel'}) }}>{t('Отменить', 'Cancel')}</button>
  const link = row.guestLink ? location.origin + row.guestLink : ''

  const guest: readonly (readonly [string, ReactNode])[] = [[t('Гость', 'Guest'), row.name], [t('Ответить', 'Reply to'), <>{reach && reach + ' '}<span className="whitespace-nowrap">{row.phone || row.email}</span></>],
    [t('Процедура', 'Treatment'), r.treatment && r.treatment.name + ', ' + r.treatment.minutes + ' ' + t('мин', 'min')], [t('Тип', 'Type'), r.event && optionNames(eventTypes, [r.event.type], lang)], [t('Рассадка', 'Seating'), r.event && optionNames(seatings, [r.event.seating], lang)],
    [t('Номеров', 'Rooms'), r.event?.rooms || ''], [t('Понадобится', 'Needed'), r.event && optionNames(eventNeeds, r.event.needs, lang)], [t('Пожелания', 'Wishes'), r.wishes], [t('Номер', 'Number'), row.reference]]
  const checked: readonly (readonly [string, ReactNode])[] = event ? [[t('Вместимость', 'Capacity'), row.capacity ? t('до', 'up to') + ' ' + row.capacity : t('не указана', 'not set')], [t('Заявки myUNO на эти даты', 'myUNO events on these dates'), row.load.events || t('нет', 'none')]]
    : [[t('Подтверждено на', 'Confirmed for') + ' ' + r.time, guestsText(row.load.atTime, 'ru')], [t('За весь день', 'The whole day'), guestsText(row.load.sameDay, 'ru')]]

  const pastStep = <><StatusCard tone="off" title={t('Этот день уже прошёл', 'This day has passed')}/>
    <button type="button" className={button.secondary} disabled={busy} onClick={() => void act({type: canAct(r, 'full', 'team') ? 'full' : 'cancel'})}>{t('Убрать из списка', 'Remove from the list')}</button></>
  const steps = past && r.state !== 'confirmed' ? pastStep
    : todo === 'tell' ? <Tell row={row} act={act} busy={busy} text={guestMessage(r, row.name, link)} title={r.state === 'confirmed' ? t('Подтверждено', 'Confirmed') : r.state === 'declined' ? t('Мест нет', 'Fully booked') : r.state === 'cancelled' ? t('Отменено', 'Cancelled') : event ? t('Предложение готово', 'The offer is ready') : t('Предложено', 'Offered') + ' ' + (r.alt?.time ?? '')} done={r.state === 'confirmed'}/>
    : todo === 'question' ? <form className="space-y-3" onSubmit={e => { e.preventDefault(); void act({type: 'reply', text: reply}) }}>
        <blockquote className="rounded-card bg-ocean-50 p-4"><p className="text-sm text-muted">{t('Гость спрашивает', 'The guest asks')}</p><p className="mt-1 whitespace-pre-line">{r.question}</p></blockquote>
        <label className="block font-semibold">{t('Ваш ответ', 'Your answer')}<textarea required rows={3} maxLength={1000} className={control + ' py-3 font-normal'} value={reply} onChange={e => write(e.target.value)}/></label>
        <p className="text-sm text-muted">{t('Ответ появится на странице гостя.', 'The answer appears on the guest’s page.')}</p>
        {row.account || !row.phone ? <button type="submit" className={button.primary} disabled={busy}>{t('Ответить', 'Answer')}</button>
          : <Send row={row} text={[row.name + ', ' + reply.trim(), link].join('\n\n')} disabled={busy || reply.trim().length < 2} sent={() => void act({type: 'reply', text: reply})}/>}
      </form>
    : todo === 'place' ? <><StatusCard tone={r.state === 'cancelled' ? 'off' : 'done'} title={r.state === 'cancelled' ? t('Гость отменил', 'The guest cancelled') : t('Гость подтвердил', 'The guest confirmed')}><p>{t('Осталось сообщить', 'Now tell')} {where}.</p></StatusCard>
        <p className="whitespace-pre-line rounded-card border border-line p-4">{placeMessage(r, row.reference, '', desk.lang, 'tell')}</p>
        <div className="flex flex-wrap gap-2"><a className={button.primary} href={toPlace('tell')} target="_blank" rel="noopener noreferrer" onClick={() => void act({type: 'place-told'})}>{t('Отправить в WhatsApp', 'Send on WhatsApp')}</a>
          <button type="button" className={button.secondary} disabled={busy} onClick={() => void act({type: 'place-told'})}>{t('Уже знают', 'They know')}</button></div></>
    : todo === 'answer' && event ? open ? <button type="button" className={button.primary + ' w-full'} onClick={open}>{t('Составить предложение', 'Write an offer')}</button>
        : <OfferBuilder row={row} act={act} busy={busy}/>
    : todo === 'answer' ? <>
        {r.askedPlace && <p className="text-sm text-muted">{t('Спросили', 'Asked')} {place}. {desk.answers ? t('Ответ появится здесь сам.', 'The answer appears here by itself.') : t('Отметьте ответ, когда напишут.', 'Mark the answer when they write.')}</p>}
        <div className={wide ? 'flex flex-wrap gap-2.5' : 'grid grid-cols-2 gap-2.5 [&>*:first-child]:col-span-2'}>
          <button type="button" className={button.primary} disabled={busy} onClick={() => void act({type: 'confirm'})}>{t('Подтвердить', 'Confirm')} {r.time}</button>
          {!wide && <button type="button" className={button.secondary} aria-expanded={other} onClick={() => propose(!other)}>{t('Другое время', 'Another time')}</button>}
          <button type="button" className={button.danger} disabled={busy} onClick={async () => { if (await askConfirm(t('Ответить гостю, что мест нет?', 'Tell the guest there is no availability?'))) await act({type: 'full'}) }}>{t('Мест нет', 'Fully booked')}</button>
          {wide ? askPlace : <span className="col-span-2 grid">{askPlace}</span>}
        </div>
        {other && <form className="space-y-4 border-t border-line-soft pt-4" onSubmit={e => { e.preventDefault(); if (isTime(when.time)) void act({type: 'other', date: when.date, time: when.time}) }}>
          <h4 className="text-card">{t('Предложить другое время', 'Offer another time')}</h4>
          <WhenFields value={when} onChange={patch => setWhen(now => ({...now, ...patch}))} destinationId={r.destinationId} rules={{...row.rules, notice: 0}} minutes={r.treatment?.minutes} name={'other-' + row.id} fixed={r}/>
          {when.time && <button type="submit" className={button.primary} disabled={busy}>{t('Предложить', 'Offer')} {when.time}</button>}
        </form>}
      </>
    : r.state === 'accepted' ? <><StatusCard tone="wait" title={t('Ждём предоплату', 'Waiting for the prepayment')}><p>{thb(prepayment(r.offer!))}, {t('до', 'by')} {momentText(r.offer!.holdUntil, 'ru')}. {holdExpired(r) && t('Срок прошёл: зал больше не держим.', 'The deadline has passed: the space is no longer held.')}</p></StatusCard>
        <div className="flex flex-wrap gap-2"><button type="button" className={button.primary} disabled={busy} onClick={async () => { if (await askConfirm(t('Предоплата поступила на счёт?', 'Has the prepayment arrived?') + ' ' + thb(prepayment(r.offer!)))) await act({type: 'paid'}) }}>{t('Предоплата пришла', 'Prepayment received')}</button>{cancel}</div></>
    : r.state === 'offered' ? <><StatusCard tone="info" title={t('Ждём ответа гостя', 'Waiting for the guest')}>{r.alt ? <p>{t('Предложили', 'Offered')} {whenText({...r, ...r.alt}, 'ru')}.</p> : <p>{t('Предложение действует до', 'The offer is valid until')} {momentText(r.offer!.holdUntil, 'ru')}.</p>}</StatusCard>
        {building ? <OfferBuilder row={row} act={act} busy={busy}/> : <Again row={row} text={guestMessage(r, row.name, link)}>{event && <button type="button" className={button.secondary} onClick={() => build(true)}>{t('Изменить предложение', 'Change the offer')}</button>}{cancel}</Again>}</>
    : <><StatusCard tone={r.state === 'confirmed' ? 'done' : 'off'} title={r.state === 'confirmed' ? t('Подтверждено', 'Confirmed') : r.state === 'declined' ? t('Мест нет', 'Fully booked') : t('Отменено', 'Cancelled')}/>
        {r.state === 'confirmed' && !past && <Again row={row} text={guestMessage(r, row.name, link)}>{cancel}</Again>}</>

  if (open) return <div className="space-y-3">
    <Top kind={kindText(r.kind, 'ru')} wait={t('ждёт', 'waiting') + ' ' + since(r.changedAt || row.createdAt)}/>
    <div><p className="text-card">{headline(r, 'ru')}</p><p className="text-body">{venueLine(r, 'ru')}</p>
      <p className="text-body [overflow-wrap:anywhere]">{[r.event && optionNames(eventTypes, [r.event.type], lang), r.treatment?.name, r.wishes, row.name, reach].filter(Boolean).join(' · ')}</p></div>
    {todo === 'answer' && !past && <p className="text-sm text-muted">{event ? row.load.events ? t('На эти даты уже есть мероприятие', 'There is already an event on these dates') : t('По заявкам myUNO зал свободен', 'Free by myUNO requests') : t('На это время уже подтверждено:', 'Already confirmed for this time:') + ' ' + guestsText(row.load.atTime, 'ru')}</p>}
    {steps}
  </div>
  const title = <div><p className="text-sm text-muted">{kindText(r.kind, 'ru')} · {venueLine(r, 'ru')}</p>
    <h3 className="text-section">{whenText(r, 'ru', true)}, {guestsText(r.guests, 'ru', event)}</h3></div>
  return <div className="@container space-y-5">{title}
    <div className="grid gap-3 @2xl:grid-cols-2"><div className="rounded-card bg-mist p-4"><Rows rows={guest}/></div>
      {!past && ['asked', 'offered'].includes(r.state) && <div className="space-y-3 rounded-card bg-mist p-4"><Rows rows={[...checked, ...(todo === 'answer' ? [[t('Ждёт ответа', 'Waiting'), since(r.changedAt || row.createdAt)] as const] : [])]}/>
        {event && <><p className="text-sm text-muted">{t('Календарь отеля платформа не видит. Спросите отель до отправки.', 'The platform does not see the hotel’s calendar. Ask the hotel before sending.')}</p>{askPlace}</>}</div>}</div>
    {steps}
    {todo === 'answer' && !event && !past && wide && <p className="text-sm text-muted">{t('«Спросить» открывает WhatsApp с готовым текстом', '“Ask” opens WhatsApp with a ready message')}{desk.whatsapp ? '' : t('. Номер места не указан: выберите чат сами или добавьте номер в карточке отеля', '. The place has no number: choose the chat yourself or add it in the hotel card')}. {t('Имя и телефон гостя в текст не попадают.', 'The guest’s name and phone are not in it.')}</p>}
  </div>
}

/** Opens the guest's own channel with the text already written. */
function Send({row, text, sent, disabled, again}: {row: RequestRow; text: string; sent?: () => void; disabled?: boolean; again?: boolean}) {
  const {t} = useLanguage(), phone = digits(row.phone)
  const [label, href] = phone && row.channel === 'telegram' ? [t('Отправить в Telegram', 'Send on Telegram'), `https://t.me/+${phone}?text=` + encodeURIComponent(text)]
    : phone && row.channel === 'phone' ? [t('Позвонить', 'Call'), 'tel:+' + phone]
    : phone ? [t('Отправить в WhatsApp', 'Send on WhatsApp'), `https://wa.me/${phone}?text=` + encodeURIComponent(text)]
    : [t('Отправить письмо', 'Send an email'), `mailto:${row.email}?subject=myUNO%20${row.reference}&body=` + encodeURIComponent(text)]
  return <a className={(again ? button.secondary : button.primary) + (disabled ? ' pointer-events-none opacity-50' : '')} aria-disabled={disabled || undefined} href={href} target="_blank" rel="noopener noreferrer" onClick={e => disabled ? e.preventDefault() : sent?.()}>{label}</a>
}
function Again({row, text, children}: {row: RequestRow; text: string; children?: ReactNode}) {
  const {t} = useLanguage()
  return <div className="space-y-2"><p className="whitespace-pre-line rounded-card border border-line p-4 [overflow-wrap:anywhere]">{text}</p>
    <p className="text-sm text-muted">{t('Гость это уже знает. Можно отправить ещё раз.', 'The guest knows this. You can send it again.')}</p>
    <div className="flex flex-wrap gap-2"><Send row={row} text={text} again/>{children}</div></div>
}
function Tell({row, act, busy, text: ready, title, done}: {row: RequestRow; act: Act; busy: boolean; text: string; title: string; done: boolean}) {
  const {t} = useLanguage()
  const [text, write] = useState(ready), [editing, edit] = useState(false), [copied, copy] = useState(false)
  return <div className="space-y-3"><StatusCard tone={done ? 'done' : 'info'} title={title}><p>{t('Осталось сообщить гостю.', 'Now tell the guest.')}</p></StatusCard>
    {editing ? <label className="block font-semibold">{t('Сообщение', 'Message')}<textarea autoFocus rows={6} maxLength={1500} className={control + ' py-3 font-normal'} value={text} onChange={e => write(e.target.value)}/></label>
      : <p className="whitespace-pre-line rounded-card border border-line p-4 [overflow-wrap:anywhere]">{text}</p>}
    <div className="flex flex-wrap gap-2 max-sm:[&>*]:w-full"><Send row={row} text={text} disabled={busy} sent={() => void act({type: 'told'})}/>
      {!editing && <button type="button" className={button.secondary} onClick={() => edit(true)}>{t('Изменить текст', 'Change the text')}</button>}
      <button type="button" className={button.secondary} onClick={() => void navigator.clipboard.writeText(text).then(() => copy(true), () => edit(true))}>{copied ? t('Скопировано', 'Copied') : t('Скопировать', 'Copy')}</button>
      <button type="button" className={button.secondary} disabled={busy} onClick={() => void act({type: 'told'})}>{t('Гость уже знает', 'The guest knows')}</button></div>
  </div>
}
