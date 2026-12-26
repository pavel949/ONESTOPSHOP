import {useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode} from 'react'
import {useLanguage} from '../i18n'
import {thb} from '../domain/thb'
import {openRules, seatings, wording, type BookingRules} from '../domain/hotelCard'
import {addDays, datesText, dayText, eventNeeds, eventTypes, guestsText, isLinkToken, localNow, mapsLink, momentOf, momentText, offerTotal, onDay, placeName, prepayment, requestLimits, venueLine, whenText,
  type GuestView, type PlaceView, type Words} from '../domain/placeRequest'
import type {BankAccount} from '../domain/bankAccount'
import {calendarFile, saveCalendar} from '../services/calendarFile'
import {buildAdminWhatsAppUrl} from '../utils/contactRouting'
import {askConfirm, default as ConfirmHost} from './ConfirmDialog'
import {Brand} from './Brand'
import {DatePicker} from './DatePicker'
import {useAskReason, WhenFields, type When} from './PlaceRequestForm'
import {button, control, Rows, StatusCard} from './kit'

type GuestAnswer = {role: 'guest'; reference: string; request: GuestView; account: boolean; channel: string; replies: {open: string; close: string}; venue: {rules: BookingRules} | null; expired: boolean; bank: BankAccount | null}
type PlaceAnswer = {role: 'place'; reference: string; speaks: Words; request: PlaceView}
type Act = (body: Record<string, unknown>) => Promise<string>
const url = (token: string) => '/api/places/link/' + token

/** The private page of one request. The link is the key: no account and no password. */
export default function PlaceRequestPage() {
  const token = location.pathname.split('/')[2] ?? ''
  const {t, locale, setLang} = useLanguage()
  const [data, set] = useState<GuestAnswer | PlaceAnswer>(), [failed, fail] = useState<'' | 'missing' | 'network'>('')
  const [busy, lock] = useState(false)
  const load = useCallback(async () => {
    if (!isLinkToken(token)) return fail('missing')
    try {
      const response = await fetch(url(token), {cache: 'no-store'})
      if (response.status === 404 || response.status === 400) return fail('missing')
      if (!response.ok) throw Error()
      set(await response.json()); fail('')
    } catch { fail(now => now || 'network') }
  }, [token])
  useEffect(() => {
    void load()
    // A person has opened the page: the team no longer needs to pass the answer on.
    if (isLinkToken(token)) void fetch(url(token), {method: 'POST', headers: {'Content-Type': 'application/json'}, body: '{"type":"seen"}'}).catch(() => {})
    const again = () => { if (document.visibilityState === 'visible') void load() }
    const timer = setInterval(again, 60000)
    document.addEventListener('visibilitychange', again)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', again) }
  }, [load, token])
  const state = data?.role === 'guest' ? data.request.state : ''
  useEffect(() => {
    if (state && state !== 'asked') void fetch(url(token), {method: 'POST', headers: {'Content-Type': 'application/json'}, body: '{"type":"seen"}'}).catch(() => {})
  }, [state, token])
  const act: Act = async body => {
    if (busy || !data) return ''
    lock(true)
    try {
      const response = await fetch(url(token), {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({...body, revision: data.request.revision})})
      const code = response.ok ? '' : String((await response.json().catch(() => null))?.code ?? 'network')
      if (!code || ['changed', 'state', 'past', 'expired'].includes(code)) await load()
      return code
    } catch { return 'network' } finally { lock(false) }
  }
  const place = data?.role === 'place'
  return <div className="min-h-dvh bg-cream text-ink print:bg-white">
    <header className="border-b border-line bg-white print:hidden">
      <div className="mx-auto flex min-h-14 max-w-xl items-center justify-between gap-3 px-4">
        <a href={'/?lang=' + locale} className="inline-flex min-h-11 items-center text-xl font-extrabold tracking-tight"><Brand/></a>
        {!place && <span className="flex gap-1">{(['ru', 'en'] as const).map(x => <button key={x} type="button" lang={x} aria-pressed={locale === x} onClick={() => setLang(x)}
          className="min-h-11 min-w-11 cursor-pointer rounded-ctl px-2 text-sm font-semibold text-muted aria-pressed:bg-mist aria-pressed:text-ink">{x.toUpperCase()}</button>)}</span>}
      </div>
    </header>
    <main className="mx-auto max-w-xl space-y-4 px-4 py-4 sm:py-8">
      {failed === 'missing' ? <StatusCard tone="off" title={t('Ссылка не открывается', 'This link does not work')}>
          <p>{t('Проверьте, что скопировали её целиком, или напишите нам.', 'Check that you copied all of it, or message us.')}</p>
        </StatusCard>
        : !data ? failed ? <StatusCard tone="off" title={t('Нет связи', 'No connection')}><button type="button" className="min-h-11 font-semibold text-brand underline" onClick={() => void load()}>{t('Повторить', 'Retry')}</button></StatusCard>
          : <p role="status" className="py-10 text-center text-muted">{t('Загружаем…', 'Loading…')}</p>
        : data.role === 'guest' ? <GuestSide key={data.request.state + data.request.revision} data={data} act={act} busy={busy}/>
        : <PlaceSide key={data.request.state + data.request.revision} data={data} act={act} busy={busy}/>}
      {failed === 'missing' && <a className={button.secondary + ' w-full'} href={buildAdminWhatsAppUrl(t('Здравствуйте. Не открывается ссылка на мой запрос.', 'Hello. The link to my request does not open.'))}>{t('Написать в WhatsApp', 'Message on WhatsApp')}</a>}
    </main>
    <DatePicker/><ConfirmHost/>
  </div>
}

function GuestSide({data, act, busy}: {key?: string; data: GuestAnswer; act: Act; busy: boolean}) {
  const {t, lang, locale} = useLanguage()
  const {request: r, reference} = data, words: Words = lang === 'ru' ? 'ru' : locale === 'th' ? 'th' : 'en'
  const reason = useAskReason(), rules = data.venue?.rules ?? openRules
  const [problem, warn] = useState(''), [choosing, choose] = useState(false), [asking, ask] = useState(false), [text, write] = useState('')
  const [when, setWhen] = useState<When>({date: r.date, time: '', guests: r.guests})
  const event = r.kind === 'event', where = venueLine(r, words), over = (r.until || r.date) < localNow(r.destinationId).day
  async function run(body: Record<string, unknown>) {
    warn('')
    const code = await act(body)
    if (code) warn(code === 'changed' || code === 'state' ? t('Запрос уже изменился, мы обновили страницу.', 'The request has changed, the page is refreshed.')
      : code === 'expired' ? t('Срок предложения истёк. Напишите нам, и мы обновим его.', 'The offer has expired. Message us and we will renew it.') : reason(code, rules.max, rules.notice))
    return !code
  }
  const cancel = async () => {
    const terms = r.offer && (r.state === 'accepted' || r.state === 'confirmed') ? '\n' + t('Условия отмены:', 'Cancellation terms:') + ' ' + r.offer.cancellation : ''
    if (await askConfirm(t('Отменить?', 'Cancel?') + ' ' + where + ', ' + whenText(r, words) + '.' + terms)) await run({type: 'cancel'})
  }
  const contact = data.account ? t('Ответ придёт в личный кабинет и появится здесь.', 'The answer comes to your account and appears here.')
    : (data.channel === 'phone' ? t('Позвоним Вам.', 'We will call you.') : t('Напишем Вам в', 'We will message you on') + ' ' + (data.channel === 'telegram' ? 'Telegram.' : 'WhatsApp.'))
      + ' ' + t('Отвечаем с', 'We reply from') + ' ' + data.replies.open + ' ' + t('до', 'to') + ' ' + data.replies.close + '.'
  // Other languages come from the dictionaries, option by option.
  const names = (list: readonly {id: string; ru: string; en: string}[], ids: readonly string[]) => list.filter(x => ids.includes(x.id)).map((x, i) => { const name = t(x.ru, x.en); return i && locale !== 'de' ? name[0].toLowerCase() + name.slice(1) : name }).join(', ')
  const facts = (moment = whenText(r, words)) => <div className="rounded-card border border-line-soft bg-white p-4"><Rows rows={[
    [t('Где', 'Where'), where], [t('Когда', 'When'), moment], [event ? t('Участников', 'People') : t('Гостей', 'Guests'), r.guests],
    [t('Процедура', 'Treatment'), r.treatment && wording(r.treatment.name, r.treatment.nameEn, lang) + ', ' + r.treatment.minutes + ' ' + t('мин', 'min')],
    [t('Тип', 'Type'), r.event && names(eventTypes, [r.event.type])], [t('Рассадка', 'Seating'), r.event && names(seatings, [r.event.seating])],
    [t('Номеров', 'Rooms'), r.event?.rooms || ''], [t('Понадобится', 'Needed'), r.event && names(eventNeeds, r.event.needs)],
    [t('Пожелания', 'Wishes'), r.wishes], [t('Номер запроса', 'Request number'), reference],
  ]}/></div>
  const again = !event && (r.state === 'offered' || r.state === 'declined') && !over
  const map = r.map && <a className={(r.state === 'confirmed' ? button.primary : button.secondary) + ' w-full'} href={mapsLink(r.map)} target="_blank" rel="noopener noreferrer">{r.state === 'confirmed' ? t('Проложить маршрут', 'Get directions') : t('Показать на карте', 'Show on the map')}</a>
  const stop = (label: string) => <button type="button" className={button.danger + ' w-full'} disabled={busy} onClick={() => void cancel()}>{label}</button>
  const toCalendar = () => {
    const start = event ? r.date : momentOf(r.destinationId, r.date, r.time).toISOString()
    const end = event ? addDays(r.until || r.date, 1) : new Date(Date.parse(start) + (r.treatment?.minutes ?? 120) * 60000).toISOString()
    saveCalendar('myuno-' + reference, calendarFile({id: reference, title: placeName(r, words), place: r.map || where, url: location.origin + location.pathname, start, end}))
  }
  const offer = r.offer && <OfferCard offer={r.offer} paid={r.state === 'confirmed'} t={t} words={words}/>
  const answered = r.reply && !r.question && <div className="rounded-card border border-line-soft bg-white p-4"><p className="text-sm text-muted">{t('Вы спросили:', 'You asked:')} {r.reply.question}</p><p className="mt-2 whitespace-pre-line">{r.reply.text}</p></div>
  const question = r.question ? <p role="status" className="rounded-card bg-mist p-4 text-base">{t('Ваш вопрос отправлен:', 'Your question is sent:')} «{r.question}». {t('Ответим там же, где договорились.', 'We will answer where you asked us to.')}</p>
    : asking ? <form className="space-y-3" onSubmit={async (e: FormEvent) => { e.preventDefault(); if (text.trim().length > 1 && await run({type: 'question', text})) ask(false) }}>
        <label className="block font-semibold">{t('Ваш вопрос', 'Your question')}<textarea autoFocus required rows={3} maxLength={requestLimits.question} className={control + ' py-3 font-normal'} value={text} onChange={e => write(e.target.value)}/></label>
        <button type="submit" className={button.primary + ' w-full'} disabled={busy}>{t('Отправить вопрос', 'Send the question')}</button>
      </form> : <button type="button" className={button.secondary + ' w-full print:hidden'} onClick={() => ask(true)}>{t('Задать вопрос', 'Ask a question')}</button>
  const other = choosing && <form className="space-y-5 rounded-card border border-line bg-white p-4" onSubmit={async e => { e.preventDefault()
      if (!when.time) return warn(reason('time')); if (await run({type: 'again', ...when})) choose(false) }}>
    <WhenFields value={when} onChange={patch => setWhen(now => ({...now, ...patch}))} destinationId={r.destinationId} rules={rules} minutes={r.treatment?.minutes} name="again"/>
    <button type="submit" className={button.primary + ' w-full'} disabled={busy}>{t('Запросить это время', 'Request this time')}</button>
  </form>
  const pick = (kind: 'primary' | 'secondary') => again && !choosing && <button type="button" className={button[kind] + ' w-full'} onClick={() => choose(true)}>{t('Выбрать другое время', 'Choose another time')}</button>
  const who = r.kind === 'table' ? t('ресторана', 'the restaurant') : r.kind === 'time' ? t('спа', 'the spa') : ''
  const table = r.kind === 'table'

  let view: ReactNode
  if (over && r.state !== 'cancelled' && r.state !== 'declined') view = <><StatusCard tone="off" title={t('Этот день уже прошёл', 'This day has passed')}/>{facts()}{offer}</>
  else if (r.state === 'asked') view = <>
    <StatusCard tone="wait" title={event ? t('Готовим предложение', 'We are preparing an offer') : t('Ждём ответа', 'Waiting for') + ' ' + who}><p>{contact}</p></StatusCard>
    {facts()}
    <p className="text-base text-muted">{t('Сохраните эту страницу: здесь появится ответ. Вход не нужен, ссылка только у Вас.', 'Keep this page: the answer appears here. No login needed, only you have the link.')}</p>
    {map}{question}{stop(t('Отменить запрос', 'Cancel the request'))}
  </>
  else if (r.state === 'offered' && r.alt) view = <>
    <StatusCard tone="info" title={(table ? t('Есть стол', 'There is a table') : t('Есть время', 'There is a time')) + ' ' + (r.alt.date === r.date ? t('в', 'at') + ' ' + r.alt.time : onDay(r.alt.date, lang) + ', ' + t('в', 'at') + ' ' + r.alt.time)}>
      <p>{t('На', 'There is no availability at')} {r.time} {t('мест уже нет.', 'any more.')}</p></StatusCard>
    {facts(whenText({...r, ...r.alt}, words))}
    {!choosing && <button type="button" className={button.primary + ' w-full'} disabled={busy} onClick={() => void run({type: 'accept'})}>{t('Подходит', 'That works')}</button>}
    {pick('secondary')}{other}{stop(t('Отменить запрос', 'Cancel the request'))}
  </>
  else if (r.state === 'offered') view = <>
    <div><h1 className="text-section">{offerTitle(r.event?.type, t)}</h1><p className="mt-1 text-base text-muted">{where} · {datesText(r.date, r.until, words)} · {guestsText(r.guests, words, true)}</p></div>
    {data.expired && <StatusCard tone="wait" title={t('Срок предложения истёк', 'The offer has expired')}><p>{t('Задайте вопрос, и мы обновим цены и даты.', 'Ask a question and we will renew the prices and dates.')}</p></StatusCard>}
    {offer}
    {!data.expired && <button type="button" className={button.primary + ' w-full print:hidden'} disabled={busy} onClick={() => void run({type: 'agree'})}>{t('Согласен с предложением', 'I agree with the offer')}</button>}
    {question}
    <p className="text-sm text-muted print:hidden">{prepayment(r.offer!) ? t('После согласия покажем, как внести предоплату. Зал закрепим, когда она поступит.', 'After you agree we show how to prepay. The space is yours once the payment arrives.') : t('Согласие закрепляет зал за Вами.', 'Your consent reserves the space.')}</p>
    <span className="block print:hidden">{stop(t('Отменить запрос', 'Cancel the request'))}</span>
  </>
  else if (r.state === 'accepted') view = <>
    <StatusCard tone="wait" title={data.expired ? t('Срок предоплаты истёк', 'The prepayment deadline has passed') : t('Осталась предоплата', 'The prepayment is left')}>
      <p>{data.expired ? t('Напишите нам: проверим, свободен ли зал.', 'Message us: we will check if the space is still free.') : t('Внесите до', 'Pay by') + ' ' + momentText(r.offer!.holdUntil, words) + ', ' + t('и зал закрепим за Вами.', 'and the space is yours.')}</p></StatusCard>
    <div className="rounded-card border border-line-soft bg-white p-4"><h2 className="text-panel">{t('Как оплатить', 'How to pay')}</h2><p className="my-2 text-section tabular-nums">{thb(prepayment(r.offer!))}</p>
      {r.offer!.payee === 'hotel' ? <p>{t('Счёт на предоплату пришлёт отель, мы передадим его Вам.', 'The hotel issues the prepayment invoice and we pass it on to you.')}</p>
        : data.bank ? <Rows rows={[[t('Получатель', 'Beneficiary'), data.bank.accountName], [t('Банк', 'Bank'), data.bank.bankName], [t('Счёт', 'Account'), data.bank.accountNumber], ['SWIFT', data.bank.swiftCode], [t('Код в назначении', 'Payment reference'), reference]]}/>
        : <p>{t('Реквизиты пришлём Вам отдельным сообщением.', 'We will send you the payment details in a separate message.')}</p>}</div>
    <a className={button.primary + ' w-full print:hidden'} target="_blank" rel="noopener noreferrer" href={buildAdminWhatsAppUrl([t('Предоплата по запросу', 'Prepayment for request') + ' ' + reference, where + ', ' + datesText(r.date, r.until, words), t('Чек прикладываю.', 'The receipt is attached.')].join('\n'))}>{t('Отправить чек в WhatsApp', 'Send the receipt on WhatsApp')}</a>
    <button type="button" className={button.secondary + ' w-full print:hidden'} onClick={() => print()}>{t('Сохранить предложение в PDF', 'Save the offer as PDF')}</button>
    <p className="text-sm text-muted print:hidden">{t('Мы сверим поступление и подтвердим мероприятие на этой же странице.', 'We check the payment and confirm the event on this page.')}</p>
    {offer}<span className="block space-y-4 print:hidden">{question}{stop(t('Отменить мероприятие', 'Cancel the event'))}</span>
  </>
  else if (r.state === 'confirmed') view = <>
    <StatusCard tone="done" title={event ? t('Мероприятие подтверждено', 'The event is confirmed') : table ? t('Стол подтверждён', 'The table is confirmed') : t('Время подтверждено', 'The time is confirmed')}>
      <p>{event ? t('Ждём Вас', 'See you') + ' ' + datesText(r.date, r.until, words) + '.' : t('Ждём Вас', 'See you') + ' ' + onDay(r.date, lang) + ', ' + t('в', 'at') + ' ' + r.time + '.'}</p></StatusCard>
    {facts()}{map}
    <button type="button" className={button.secondary + ' w-full'} onClick={toCalendar}>{t('Добавить в календарь', 'Add to calendar')}</button>
    {offer}{question}{stop(event ? t('Отменить мероприятие', 'Cancel the event') : t('Отменить бронь', 'Cancel the booking'))}
    {data.account && <p className="text-sm text-muted">{t('Бронь уже в Вашем плане поездки.', 'The booking is already in your trip plan.')}</p>}
  </>
  else if (r.state === 'declined') view = <>
    <StatusCard tone="off" title={event ? t('В эти даты зал занят', 'The space is taken on these dates') : t('Мест нет', 'Fully booked')}><p>{event ? t('Напишите нам: подберём другую площадку или даты.', 'Message us: we will find another space or dates.') : t('Можно выбрать другое время.', 'You can choose another time.')}</p></StatusCard>
    {facts()}{pick('primary')}{other}
    {event && <a className={button.primary + ' w-full'} target="_blank" rel="noopener noreferrer" href={buildAdminWhatsAppUrl(t('Запрос', 'Request') + ' ' + reference + ': ' + where + ', ' + datesText(r.date, r.until, words))}>{t('Написать в WhatsApp', 'Message on WhatsApp')}</a>}
  </>
  else view = <><StatusCard tone="off" title={event ? t('Мероприятие отменено', 'The event is cancelled') : t('Запрос отменён', 'The request is cancelled')}/>{facts()}
    <a className={button.secondary + ' w-full'} href={'/?lang=' + locale}>{t('Вернуться на myUNO', 'Back to myUNO')}</a></>
  return <>{problem && <p role="alert" className="rounded-card bg-danger-50 p-4 text-danger">{problem}</p>}{answered}{view}</>
}

const offerTitle = (type: string | undefined, t: (ru: string, en: string) => string) => type === 'conference' ? t('Предложение для Вашей конференции', 'An offer for your conference')
  : type === 'team' ? t('Предложение для встречи команды', 'An offer for your team meeting') : type === 'wedding' ? t('Предложение для Вашей свадьбы', 'An offer for your wedding')
  : type === 'party' ? t('Предложение для Вашего праздника', 'An offer for your celebration') : t('Предложение для Вашего мероприятия', 'An offer for your event')

/** Exactly what the guest agrees to. The owner sees the same card before sending. */
export function OfferCard({offer, paid, t, words}: {offer: NonNullable<GuestView['offer']>; paid?: boolean; t: (ru: string, en: string) => string; words: Words}) {
  return <div className="space-y-4">
    <div className="rounded-card border border-line-soft bg-white px-4">
      <ul className="divide-y divide-line-soft">{offer.lines.map((line, i) => <li key={i} className="flex items-baseline justify-between gap-4 py-3">
        <span className="min-w-0"><strong className="block font-semibold">{line.title}</strong>{line.details && <span className="block text-sm text-muted">{line.details}</span>}</span>
        <span className="shrink-0 font-semibold tabular-nums">{line.thb ? thb(line.thb) : t('Включено', 'Included')}</span></li>)}</ul>
      <p className="flex justify-between gap-4 border-t border-line py-3 text-panel"><span>{t('Итого', 'Total')}</span><span className="tabular-nums">{thb(offerTotal(offer))}</span></p>
    </div>
    <div className="space-y-3 rounded-card border border-line-soft bg-white p-4">
      <Rows rows={[[(paid && offer.prepayPct ? t('Предоплата получена', 'Prepayment received') : t('Предоплата', 'Prepayment')) + ' ' + offer.prepayPct + '%', offer.prepayPct ? thb(prepayment(offer)) : t('не нужна', 'not needed')], ...(paid ? [[t('Осталось оплатить', 'Left to pay'), thb(offerTotal(offer) - prepayment(offer))] as const] : [[t('Держим зал до', 'We hold the space until'), momentText(offer.holdUntil, words)] as const])]}/>
      <div><h2 className="text-card">{t('Условия отмены', 'Cancellation terms')}</h2><p className="mt-1 whitespace-pre-line text-body">{offer.cancellation}</p></div>
    </div>
  </div>
}

// The place reads its own language and has no account, so these words live here and not in the site dictionaries.
const say = {
  en: {request: 'Request for', table: 'Table for', time: 'Appointment for', event: 'Event for', guests: 'Guests', treatment: 'Treatment', wishes: 'Wishes', number: 'Request', confirm: 'Confirm', other: 'Offer another time', full: 'Fully booked', taken: 'Not available on these dates',
    note: 'No login needed. We tell the guest ourselves, so their name and phone are not shown here.', day: 'Day', at: 'Time', send: 'Send this time', sure: 'Tell us that there is no availability?', price: 'Is the space free? Please send your prices in our WhatsApp chat.',
    confirmed: 'Confirmed', confirmedNote: 'Thank you. Please keep the place for our guest.', offered: 'Time offered', offeredNote: 'Thank you. We will write to you once the guest decides.', declined: 'Marked as fully booked', declinedNote: 'Thank you. We will tell the guest.',
    cancelled: 'Cancelled', cancelledNote: 'The place is free again.', past: 'This day has passed', error: 'Not saved. Refresh the page and try again.', when: 'Choose a day and time in the future.'},
  th: {request: 'คำขอถึง', table: 'โต๊ะสำหรับ', time: 'นัดหมายสำหรับ', event: 'งานสำหรับ', guests: 'จำนวนลูกค้า', treatment: 'บริการ', wishes: 'คำขอพิเศษ', number: 'หมายเลขคำขอ', confirm: 'ยืนยัน', other: 'เสนอเวลาอื่น', full: 'เต็มแล้ว', taken: 'ไม่ว่างในวันดังกล่าว',
    note: 'ไม่ต้องเข้าสู่ระบบ เราจะแจ้งลูกค้าเอง จึงไม่แสดงชื่อและเบอร์โทรที่นี่', day: 'วันที่', at: 'เวลา', send: 'ส่งเวลานี้', sure: 'แจ้งว่าไม่มีที่ว่างใช่หรือไม่', price: 'พื้นที่ว่างหรือไม่ กรุณาส่งราคาในแชท WhatsApp ของเรา',
    confirmed: 'ยืนยันแล้ว', confirmedNote: 'ขอบคุณ กรุณาเก็บที่ไว้ให้ลูกค้าของเรา', offered: 'เสนอเวลาแล้ว', offeredNote: 'ขอบคุณ เราจะแจ้งเมื่อลูกค้าตัดสินใจ', declined: 'แจ้งว่าเต็มแล้ว', declinedNote: 'ขอบคุณ เราจะแจ้งลูกค้า',
    cancelled: 'ยกเลิกแล้ว', cancelledNote: 'ที่ว่างอีกครั้ง', past: 'วันดังกล่าวผ่านไปแล้ว', error: 'ไม่สามารถบันทึกได้ กรุณารีเฟรชหน้าและลองอีกครั้ง', when: 'กรุณาเลือกวันและเวลาในอนาคต'},
  ru: {request: 'Запрос:', table: 'Стол на', time: 'Запись на', event: 'Мероприятие на', guests: 'Гостей', treatment: 'Процедура', wishes: 'Пожелания', number: 'Номер запроса', confirm: 'Подтвердить', other: 'Предложить другое время', full: 'Мест нет', taken: 'В эти даты занято',
    note: 'Вход не нужен. Гостю ответим сами, поэтому имени и телефона здесь нет.', day: 'День', at: 'Время', send: 'Отправить это время', sure: 'Сообщить, что мест нет?', price: 'Свободен ли зал? Пришлите, пожалуйста, цены в наш чат WhatsApp.',
    confirmed: 'Подтверждено', confirmedNote: 'Спасибо. Сохраните, пожалуйста, место для нашего гостя.', offered: 'Время предложено', offeredNote: 'Спасибо. Напишем, когда гость решит.', declined: 'Отмечено: мест нет', declinedNote: 'Спасибо. Мы сообщим гостю.',
    cancelled: 'Отменено', cancelledNote: 'Место снова свободно.', past: 'Этот день уже прошёл', error: 'Не сохранилось. Обновите страницу и повторите.', when: 'Выберите день и время в будущем.'},
} as const

function PlaceSide({data, act, busy}: {key?: string; data: PlaceAnswer; act: Act; busy: boolean}) {
  const {request: r, reference} = data
  const [lang, setLang] = useState<Words>(() => { try { const saved = sessionStorage.getItem('myuno_place_lang'); return saved && saved in say ? saved as Words : data.speaks } catch { return data.speaks } })
  const [other, propose] = useState(false), [day, setDay] = useState(r.date), [time, setTime] = useState(''), [problem, warn] = useState('')
  const s = say[lang], today = localNow(r.destinationId).day, first = useRef(true)
  useEffect(() => { document.documentElement.lang = lang; if (first.current) first.current = false; else try { sessionStorage.setItem('myuno_place_lang', lang) } catch {} }, [lang])
  const run = async (body: Record<string, unknown>) => { warn(''); const code = await act(body); if (code) warn(code === 'time' || code === 'past' ? s.when : s.error) }
  const people = guestsText(r.guests, lang, r.kind === 'event'), open = r.state === 'asked' || r.state === 'offered', past = (r.until || r.date) < today
  const title = lang === 'ru' ? s[r.kind] + ' ' + people + ', ' + whenText(r, lang) : s[r.kind] + ' ' + (lang === 'th' ? people : r.guests) + ', ' + whenText(r, lang)
  const answered = r.state === 'asked' ? null : r.state === 'offered' && !r.alt ? null : r.state === 'accepted' ? null : r.state
  return <>
    <div className="flex justify-end gap-1">{(['en', 'th', 'ru'] as const).map(x => <button key={x} type="button" lang={x} aria-pressed={lang === x} onClick={() => setLang(x)}
      className="min-h-11 min-w-11 cursor-pointer rounded-ctl px-2 text-base font-semibold text-muted aria-pressed:bg-mist aria-pressed:text-ink">{x === 'th' ? 'ไทย' : x.toUpperCase()}</button>)}</div>
    {answered && <StatusCard tone={answered === 'confirmed' ? 'done' : answered === 'offered' ? 'info' : 'off'} title={s[answered] + (r.alt ? ': ' + dayText(r.alt.date, lang) + ', ' + r.alt.time : '')}><p>{s[(answered + 'Note') as 'confirmedNote']}</p></StatusCard>}
    <div><p className="text-base text-muted">{s.request} {venueLine(r, lang)}</p><h1 className="mt-1 text-section">{title}</h1></div>
    <div className="rounded-card border border-line-soft bg-white p-4"><Rows rows={[[s.guests, r.guests], [s.treatment, r.treatment && wording(r.treatment.name, r.treatment.nameEn, lang) + ', ' + r.treatment.minutes + ' min'], [s.wishes, r.wishes], [s.number, reference]]}/></div>
    {past ? <p className="text-muted">{s.past}</p> : open && <>
      {r.kind === 'event' && <p>{s.price}</p>}
      {r.state === 'asked' && r.kind !== 'event' && <button type="button" className={button.primary + ' w-full'} disabled={busy} onClick={() => void run({type: 'confirm'})}>{s.confirm}</button>}
      {r.kind !== 'event' && (other ? <form className="space-y-3 rounded-card border border-line bg-white p-4" onSubmit={e => { e.preventDefault(); if (day && time) void run({type: 'other', date: day, time}); else warn(s.when) }}>
          <div className="grid grid-cols-2 gap-3">
            <label className="font-semibold">{s.day}<input type="date" className={control + ' font-normal'} min={today} value={day} onChange={e => setDay(e.target.value)}/></label>
            <label className="font-semibold">{s.at}<input type="time" className={control + ' font-normal'} value={time} onChange={e => setTime(e.target.value)}/></label>
          </div>
          <button type="submit" className={button.primary + ' w-full'} disabled={busy}>{s.send}</button>
        </form> : <button type="button" className={button.secondary + ' w-full'} onClick={() => propose(true)}>{s.other}</button>)}
      <button type="button" className={button.danger + ' w-full'} disabled={busy} onClick={async () => { if (await askConfirm(s.sure)) await run({type: 'full'}) }}>{r.kind === 'event' ? s.taken : s.full}</button>
      <p className="text-sm text-muted">{s.note}</p>
    </>}
    {problem && <p role="alert" className="text-danger">{problem}</p>}
  </>
}
