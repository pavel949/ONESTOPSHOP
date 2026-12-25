import {useEffect, useState, type FormEvent} from 'react'
import {Trash2} from 'lucide-react'
import {seatings} from '../domain/hotelCard'
import {addDays, datesBetween, eventNeeds, localNow, offerTotal, readOffer, requestLimits, type Offer} from '../domain/placeRequest'
import {thb} from '../domain/thb'
import {useLanguage} from '../i18n'
import type {Act, RequestRow} from './AnswerDesk'
import {button, control} from './kit'
import {OfferCard} from './PlaceRequestPage'

type Line = {title: string; details: string; sum: string}
type Draft = {lines: Line[]; prepay: string; day: string; time: string; payee: Offer['payee']; cancellation: string}
const read = <T,>(key: string): T | null => { try { return JSON.parse(localStorage.getItem(key) || 'null') } catch { return null } }
const keep = (key: string, value: unknown) => { try { value === null ? localStorage.removeItem(key) : localStorage.setItem(key, JSON.stringify(value)) } catch {} }
const TERMS = 'myuno_offer_terms'

/** One priced offer for an event. The lines start from what the guest asked for; the draft survives a closed tab. */
export function OfferBuilder({row, act, busy}: {row: RequestRow; act: Act; busy: boolean}) {
  const {t} = useLanguage()
  const r = row.request, key = 'myuno_offer_' + row.id, english = r.lang === 'en', say = (ru: string, en: string) => english ? en : ru
  const [draft, set] = useState<Draft>(() => {
    const saved = read<Draft>(key)
    if (saved?.lines) return saved
    if (r.offer) { const [day, time] = r.offer.holdUntil.split('T'); return {lines: r.offer.lines.map(x => ({title: x.title, details: x.details, sum: String(x.thb)})), prepay: String(r.offer.prepayPct), day, time, payee: r.offer.payee, cancellation: r.offer.cancellation} }
    const days = datesBetween(r.date, r.until).length, seating = seatings.find(x => x.id === r.event?.seating), hold = addDays(localNow(r.destinationId).day, 3)
    return {prepay: '50', day: hold < r.date ? hold : localNow(r.destinationId).day, time: '18:00', payee: 'myuno', cancellation: read<string>(TERMS) ?? '', lines: [
      {title: say('Зал', 'Event space') + (days > 1 ? ', ' + say('дней: ', 'days: ') + days : ''), details: [say(r.place || r.placeEn, r.placeEn || r.place), seating && say(seating.ru, seating.en).toLowerCase()].filter(Boolean).join(', '), sum: ''},
      ...(r.event?.rooms ? [{title: say('Номера', 'Rooms'), details: say('номеров: ', 'rooms: ') + r.event.rooms, sum: ''}] : []),
      ...eventNeeds.filter(x => r.event?.needs.includes(x.id)).map(x => ({title: say(x.ru, x.en), details: '', sum: ''}))]}
  })
  const [problem, warn] = useState<{code: string; text: string}>(), [preview, show] = useState(false)
  const change = (patch: Partial<Draft>) => { set(now => ({...now, ...patch})); warn(undefined); show(false) }
  useEffect(() => keep(key, draft), [draft])
  const line = (i: number, patch: Partial<Line>) => change({lines: draft.lines.map((x, j) => j === i ? {...x, ...patch} : x)})
  const sum = (raw: string) => raw.trim() === '' ? 0 : Number(raw.replace(/[\s,]/g, ''))
  const offer = {lines: draft.lines.map(x => ({title: x.title, details: x.details, thb: sum(x.sum)})), prepayPct: draft.prepay === '' ? NaN : Number(draft.prepay), holdUntil: draft.day + 'T' + draft.time, payee: draft.payee, cancellation: draft.cancellation}
  const total = offerTotal(offer as Offer)
  function check(): Offer | null {
    try { return readOffer(offer, r.destinationId) } catch (error) {
      const code = (error as Error).message, [field, index] = code.split(':'), n = index === undefined ? '' : ' ' + t('в строке', 'in line') + ' ' + (Number(index) + 1)
      const text: Record<string, string> = {lines: t('Добавьте хотя бы одну строку.', 'Add at least one line.'), title: t('Напишите, что входит', 'Write what is included') + n + '.', thb: t('Укажите сумму целым числом', 'Enter a whole amount') + n + '.',
        prepayPct: t('Предоплата: от 0 до 100.', 'Prepayment: 0 to 100.'), holdUntil: t('Срок должен быть в будущем.', 'The deadline must be in the future.'), cancellation: t('Напишите условия отмены: гость соглашается с ними.', 'Write the cancellation terms: the guest agrees to them.')}
      warn({code, text: text[field] ?? t('Проверьте поля.', 'Check the fields.')})
      return null
    }
  }
  async function send(event: FormEvent) {
    event.preventDefault()
    const ready = check()
    if (ready && await act({type: 'offer', offer: ready})) { keep(key, null); keep(TERMS, ready.cancellation) }
  }
  const wrong = (code: string) => problem?.code === code || undefined, small = 'block text-sm text-muted', cell = control + ' text-ink aria-[invalid]:border-danger'
  return <form onSubmit={send} noValidate className="@container space-y-4 border-t border-line-soft pt-5">
    <div><h4 className="text-panel">{t('Предложение', 'Offer')}</h4>{english && <p className="text-sm text-ochre">{t('Гость читает по-английски: пишите строки и условия на английском.', 'The guest reads English: write the lines and terms in English.')}</p>}</div>
    <ul className="space-y-3">{draft.lines.map((x, i) => <li key={i} className="grid grid-cols-[minmax(0,1fr)_2.75rem] items-end gap-x-3 gap-y-2 rounded-card border border-line-soft p-3 @2xl:grid-cols-[1fr_1.3fr_8rem_2.75rem] @2xl:border-0 @2xl:p-0">
      <label className={small + ' col-span-2 @2xl:col-span-1'}><span className={i ? '@2xl:sr-only' : ''}>{t('Что входит', 'What is included')}</span><input className={cell} maxLength={120} aria-invalid={wrong('title:' + i)} value={x.title} onChange={e => line(i, {title: e.target.value})}/></label>
      <label className={small + ' col-span-2 @2xl:col-span-1'}><span className={i ? '@2xl:sr-only' : ''}>{t('Подробности', 'Details')}</span><input className={cell} maxLength={300} value={x.details} onChange={e => line(i, {details: e.target.value})}/></label>
      <label className={small}><span className={i ? '@2xl:sr-only' : ''}>{t('Сумма, ฿', 'Amount, ฿')}</span><input className={cell + ' text-right tabular-nums'} inputMode="numeric" placeholder={t('включено', 'included')} aria-invalid={wrong('thb:' + i)} value={x.sum} onChange={e => line(i, {sum: e.target.value})}/></label>
      <button type="button" className="grid size-11 cursor-pointer place-items-center rounded-ctl text-muted hover:bg-mist hover:text-danger" aria-label={t('Убрать строку', 'Remove line') + ' ' + (i + 1)} onClick={() => change({lines: draft.lines.filter((_, j) => j !== i)})}><Trash2 className="size-5" aria-hidden/></button></li>)}</ul>
    <button type="button" className={button.secondary} disabled={draft.lines.length >= requestLimits.lines} onClick={() => change({lines: [...draft.lines, {title: '', details: '', sum: ''}]})}>+ {t('Строка', 'Line')}</button>
    <p className="flex justify-between gap-3 border-t border-line-soft pt-4 text-panel"><span>{t('Итого', 'Total')}</span><output className="tabular-nums">{Number.isFinite(total) ? thb(total) : '—'}</output></p>
    <div className="grid grid-cols-2 items-end gap-3 @3xl:grid-cols-4">
      <label className={small}>{t('Предоплата, %', 'Prepayment, %')}<input type="number" min={0} max={100} inputMode="numeric" className={cell} aria-invalid={wrong('prepayPct')} value={draft.prepay} onChange={e => change({prepay: e.target.value})}/></label>
      <label className={small}>{t('Держим зал до', 'Hold the space until')}<input type="date" className={cell} aria-invalid={wrong('holdUntil')} min={localNow(r.destinationId).day} value={draft.day} onChange={e => change({day: e.target.value})}/></label>
      <label className={small}>{t('Время', 'Time')}<input type="time" className={cell} aria-invalid={wrong('holdUntil')} value={draft.time} onChange={e => change({time: e.target.value})}/></label>
      <label className={small}>{t('Кому платит гость', 'Who the guest pays')}<select className={cell} value={draft.payee} onChange={e => change({payee: e.target.value as Offer['payee']})}><option value="myuno">myUNO</option><option value="hotel">{t('Отелю', 'The hotel')}</option></select></label>
    </div>
    <label className={small}>{t('Условия отмены', 'Cancellation terms')}<textarea rows={3} maxLength={2000} className={cell + ' py-3'} aria-invalid={wrong('cancellation')} placeholder={t('Что вернётся и до какого дня', 'What is refunded and until which day')} value={draft.cancellation} onChange={e => change({cancellation: e.target.value})}/></label>
    {problem && <p role="alert" className="text-danger">{problem.text}</p>}
    <div className="flex flex-wrap gap-2.5 max-sm:[&>*]:w-full"><button type="submit" className={button.primary} disabled={busy}>{busy ? t('Сохраняем…', 'Saving…') : t('Предложение готово', 'The offer is ready')}</button>
      <button type="button" className={button.secondary} aria-expanded={preview} onClick={() => show(!preview && !!check())}>{t('Посмотреть как гость', 'See it as the guest')}</button></div>
    <p className="text-sm text-muted">{t('После этого сообщите гостю: текст и ссылка будут готовы.', 'Then tell the guest: the text and the link will be ready.')}</p>
    {preview && <div className="rounded-card bg-cream p-4"><OfferCard offer={offer as Offer} t={say} words={r.lang}/></div>}
  </form>
}
