import {useCallback, useEffect, useState} from 'react'
import {useLanguage} from '../i18n'
import type {DeskSettings, Lead, Operator} from '../domain/leadDesk'

type Desk = {
  settings: DeskSettings; revision: number; waiting: Lead[]; channels: {telegram: boolean; email: boolean}
  stats: {total: number; answered: number; waiting: number; medianMinutes: number | null; onTimePct: number | null}
}
async function call(action = '', body?: unknown) {
  const {authHeaders} = await import('../services/ledgerClient')
  const response = await fetch('/api/admin/lead-desk' + action, {
    method: body ? 'POST' : 'GET', cache: 'no-store', headers: {...await authHeaders(), 'Content-Type': 'application/json'},
    ...(body ? {body: JSON.stringify(body)} : {}),
  })
  if (!response.ok) throw Error(String(response.status))
  return response.json()
}
const field = 'mt-1 block w-full min-w-0 min-h-11 rounded-ctl border bg-white px-3 text-base'
const small = 'min-h-11 rounded-ctl border border-line px-3 text-sm font-semibold text-brand disabled:opacity-50'

function FindGroup() {
  const {t} = useLanguage()
  const [groups, set] = useState<{id: string; title: string}[]>()
  const [note, say] = useState('')
  const [busy, lock] = useState(false)
  async function find() {
    lock(true); say(''); set(undefined)
    try {
      const found = (await call('/telegram-groups', {})).groups
      set(found)
      if (!found.length) say(t('Бот пока не видит групп. Удалите его из группы, добавьте снова и повторите поиск.', 'The bot sees no groups yet. Remove it from the group, add it again and repeat the search.'))
    } catch (error) {
      say((error as Error).message === '422'
        ? t('Сначала добавьте на сервер ключ бота RESORT_TELEGRAM_TOKEN.', 'First add the bot token RESORT_TELEGRAM_TOKEN on the server.')
        : t('Telegram не ответил. Проверьте ключ бота. Бот также не должен работать в другом приложении.', 'Telegram did not answer. Check the bot token. The bot must not be used by another app.'))
    } finally { lock(false) }
  }
  return <div data-find-group="" className="space-y-2">
    <button type="button" disabled={busy} className={small} onClick={() => void find()}>{t('Найти группу', 'Find the group')}</button>
    {!!groups?.length && <>
      <p>{t('Скопируйте номер вместе с минусом в RESORT_TELEGRAM_CHAT на сервере.', 'Copy the number with the minus into RESORT_TELEGRAM_CHAT on the server.')}</p>
      <ul>{groups.map(g => <li key={g.id} className="break-words">{g.title}: <code className="select-all font-semibold">{g.id}</code></li>)}</ul>
    </>}
    {note && <p role="status">{note}</p>}
  </div>
}

/** Who is waiting for a first answer, how fast the team answers, and the rules of that clock. */
export function LeadDesk({open}: {open: () => void}) {
  const {t, locale} = useLanguage()
  const [desk, set] = useState<Desk>()
  const [failed, fail] = useState(false)
  const [busy, lock] = useState(false)
  const [note, say] = useState('')
  const load = useCallback(() => call().then((value: Desk) => {set(value); fail(false)}).catch(() => fail(true)), [])
  useEffect(() => {
    void load()
    const timer = setInterval(() => void load(), 5 * 60000)
    return () => clearInterval(timer)
  }, [load])
  async function run(action: string, body: unknown, done: string) {
    if (busy) return
    lock(true); say('')
    try {
      await call(action, body)
      say(done)
      await load()
    } catch (error) {
      const code = (error as Error).message
      say(code === '409' ? t('Данные уже изменились. Обновите список.', 'This was already changed. Refresh the list.')
        : code === '422' ? t('Сначала задайте на сервере RESORT_TELEGRAM_TOKEN, RESORT_TELEGRAM_CHAT и APP_URL.', 'Set RESORT_TELEGRAM_TOKEN, RESORT_TELEGRAM_CHAT and APP_URL on the server first.')
        : code === '400' ? t('Проверьте часы, минуты, адреса и ID операторов.', 'Check the hours, minutes, addresses and operator IDs.')
        : t('Не удалось сохранить. Повторите попытку.', 'Could not save. Please retry.'))
      if (code === '409') await load()
    } finally { lock(false) }
  }
  if (failed && !desk) return <section className="rounded-card border border-line p-3 text-sm">
    <p role="status">{t('Скорость ответа недоступна.', 'Response times are unavailable.')} <button type="button" className={small} onClick={() => void load()}>{t('Повторить', 'Retry')}</button></p>
  </section>
  if (!desk) return null
  const {stats, channels} = desk
  const kinds = {stay: t('Жильё', 'Stay'), service: t('Услуга', 'Service'), experience: t('Впечатление', 'Experience'), purchase: t('Покупка', 'Purchase'), help: t('Помощь', 'Help'), partner: t('Партнёр', 'Partner')}
  const when = (at: number) => new Date(at).toLocaleString(locale, {timeZone: 'Asia/Bangkok', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'})
  const figure = (label: string, value: string) => <div className="min-w-0"><dt className="text-xs text-muted">{label}</dt><dd className="text-lg font-semibold tabular-nums">{value}</dd></div>
  return <section data-lead-desk="" className="rounded-card border border-line p-4 space-y-3 text-sm">
    <h3 className="font-semibold text-base">{t('Ответы на заявки', 'Request response')}</h3>
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {figure(t('Ждут ответа', 'Waiting'), String(stats.waiting))}
      {figure(t('Заявок за 30 дней', 'Requests, 30 days'), String(stats.total))}
      {figure(t('Медиана первого ответа', 'Median first answer'), stats.medianMinutes === null ? '—' : stats.medianMinutes + ' ' + t('мин', 'min'))}
      {figure(t('Ответ в срок', 'Answered on time'), stats.onTimePct === null ? '—' : stats.onTimePct + '%')}
    </dl>
    <p className="text-xs text-muted">{t('Считаются только рабочие минуты по времени Пхукета.', 'Only working minutes count, Phuket time.')}</p>
    {!channels.telegram && <p role="status">{t('Telegram не подключён: новые заявки приходят только в CRM и на почту.', 'Telegram is not connected: new requests reach only CRM and email.')}</p>}
    {!channels.telegram && <FindGroup/>}
    {!channels.email && <p role="status">{t('Почта не подключена.', 'Email is not connected.')}</p>}
    {desk.waiting.length > 0 && <ul className="divide-y divide-line">
      {desk.waiting.map(lead => <li key={lead.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
        <button type="button" className="min-h-11 text-left font-semibold text-brand underline" onClick={open}>
          {kinds[lead.kind]} · {when(lead.createdAt)}
        </button>
        <span>{lead.state === 'taken' ? t('Взял(а) ', 'Taken by ') + lead.takenBy : t('Никто не взял', 'Nobody has taken it')}</span>
        {lead.state === 'open'
          ? <button type="button" className={small} disabled={busy} onClick={() => void run('/take', {id: lead.id}, t('Заявка ваша.', 'The request is yours.'))}>{t('Беру', 'Take')}</button>
          : <button type="button" className={small} disabled={busy} onClick={() => void run('/answered', {id: lead.id}, t('Время ответа записано.', 'Answer time saved.'))}>{t('Ответил гостю', 'I answered the guest')}</button>}
      </li>)}
    </ul>}
    {note && <p role="status">{note}</p>}
    <div key={desk.revision}><Settings desk={desk} busy={busy} run={run}/></div>
  </section>
}

function Settings({desk, busy, run}: {desk: Desk; busy: boolean; run: (action: string, body: unknown, done: string) => Promise<void>}) {
  const {t} = useLanguage()
  const [form, edit] = useState(desk.settings)
  const [emails, setEmails] = useState(desk.settings.emails.join(', '))
  const person = (i: number, patch: Partial<Operator>) => edit({...form, operators: form.operators.map((o, j) => j === i ? {...o, ...patch} : o)})
  return <details>
    <summary className="min-h-11 cursor-pointer py-2 font-semibold text-brand">{t('Настройки ответов', 'Response settings')}</summary>
    <form className="space-y-4 pt-2" onSubmit={e => {
      e.preventDefault()
      void run('/settings', {revision: desk.revision, value: {...form, emails: emails.split(/[\s,;]+/).filter(Boolean)}}, t('Настройки сохранены.', 'Settings saved.'))
    }}>
      <div className="grid gap-3 sm:grid-cols-2">
        <label>{t('Взять заявку за, мин', 'Take a request within, min')}<input type="number" required min={1} max={1440} className={field} value={form.takeMinutes || ''} onChange={e => edit({...form, takeMinutes: e.target.valueAsNumber})}/></label>
        <label>{t('Ответить гостю за, мин', 'Answer the guest within, min')}<input type="number" required min={1} max={1440} className={field} value={form.replyMinutes || ''} onChange={e => edit({...form, replyMinutes: e.target.valueAsNumber})}/></label>
        <label>{t('Начало работы', 'Opening time')}<input type="time" required className={field} value={form.open} onChange={e => edit({...form, open: e.target.value})}/></label>
        <label>{t('Конец работы', 'Closing time')}<input type="time" required className={field} value={form.close} onChange={e => edit({...form, close: e.target.value})}/></label>
      </div>
      <label className="block">{t('Кому писать о заявках (почта через запятую)', 'Who gets request emails (comma separated)')}<input required className={field} value={emails} onChange={e => setEmails(e.target.value)}/></label>
      <fieldset className="space-y-2">
        <legend className="font-semibold">{t('Операторы в Telegram', 'Telegram operators')}</legend>
        <p className="text-xs text-muted">{t('Укажите UID администратора, чтобы карточка в CRM переходила на того, кто нажал «Беру».', 'Add an administrator UID to move the CRM card to whoever taps “Take”.')}</p>
        {form.operators.map((o, i) => <div key={i} className="grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
          <input aria-label={t('Имя', 'Name')} placeholder={t('Имя', 'Name')} required maxLength={60} className={field} value={o.name} onChange={e => person(i, {name: e.target.value})}/>
          <input aria-label="Telegram ID" placeholder="Telegram ID" required inputMode="numeric" pattern="[0-9]{3,20}" className={field} value={o.telegramId} onChange={e => person(i, {telegramId: e.target.value})}/>
          <input aria-label={t('UID администратора', 'Administrator UID')} placeholder={t('UID администратора', 'Administrator UID')} className={field} value={o.uid} onChange={e => person(i, {uid: e.target.value.trim()})}/>
          <button type="button" className={small} onClick={() => edit({...form, operators: form.operators.filter((_, j) => j !== i)})}>{t('Убрать', 'Remove')}</button>
        </div>)}
        <button type="button" className={small} onClick={() => edit({...form, operators: [...form.operators, {name: '', telegramId: '', uid: ''}]})}>{t('Добавить оператора', 'Add an operator')}</button>
      </fieldset>
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={busy} className="min-h-11 rounded-ctl bg-brand px-4 font-semibold text-white disabled:opacity-50">{t('Сохранить', 'Save')}</button>
        <button type="button" disabled={busy} className={small} onClick={() => void run('/telegram', {}, t('Кнопки в Telegram подключены.', 'Telegram buttons connected.'))}>{t('Подключить кнопки Telegram', 'Connect Telegram buttons')}</button>
      </div>
    </form>
  </details>
}
