import {useState} from 'react'
import {useLanguage} from '../i18n'
import type {DeskSettings, Lead, Operator} from '../domain/leadDesk'

export type Desk = {
  settings: DeskSettings; revision: number; waiting: Lead[]; channels: {telegram: boolean; email: boolean}
  stats: {total: number; answered: number; waiting: number; medianMinutes: number | null; onTimePct: number | null}
}
const field = 'mt-1 block w-full min-w-0 min-h-11 rounded-ctl border border-line bg-white px-3 text-base'
const small = 'min-h-11 rounded-ctl border border-line px-3 text-sm font-semibold text-brand disabled:opacity-50'

async function post(action: string, body: unknown) {
  const {authHeaders} = await import('../services/ledgerClient')
  const response = await fetch('/api/admin/lead-desk' + action, {method: 'POST', cache: 'no-store', headers: {...await authHeaders(), 'Content-Type': 'application/json'}, body: JSON.stringify(body)})
  if (!response.ok) throw Error(String(response.status))
  return response.json()
}

function FindGroup() {
  const {t} = useLanguage()
  const [groups, set] = useState<{id: string; title: string}[]>()
  const [note, say] = useState('')
  const [busy, lock] = useState(false)
  async function find() {
    lock(true); say(''); set(undefined)
    try {
      const found = (await post('/telegram-groups', {})).groups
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

/** How fast the team answers, and the rules of that clock. The requests themselves are in the answer desk. */
export function LeadClock({desk, reload}: {desk: Desk; reload: () => Promise<void>}) {
  const {t} = useLanguage()
  const [busy, lock] = useState(false), [note, say] = useState('')
  async function run(action: string, body: unknown, done: string) {
    if (busy) return
    lock(true); say('')
    try {
      const {authHeaders} = await import('../services/ledgerClient')
      const response = await fetch('/api/admin/lead-desk' + action, {method: 'POST', headers: {...await authHeaders(), 'Content-Type': 'application/json'}, body: JSON.stringify(body)})
      if (!response.ok) throw Error(String(response.status))
      say(done)
      await reload()
    } catch (error) {
      const code = (error as Error).message
      say(code === '409' ? t('Данные уже изменились. Обновите страницу.', 'This was already changed. Refresh the page.')
        : code === '422' ? t('Сначала задайте на сервере RESORT_TELEGRAM_TOKEN, RESORT_TELEGRAM_CHAT и APP_URL.', 'Set RESORT_TELEGRAM_TOKEN, RESORT_TELEGRAM_CHAT and APP_URL on the server first.')
        : code === '400' ? t('Проверьте часы, минуты, адреса и ID операторов.', 'Check the hours, minutes, addresses and operator IDs.')
        : t('Не удалось сохранить. Повторите попытку.', 'Could not save. Please retry.'))
    } finally { lock(false) }
  }
  const {stats, channels} = desk
  const pace = stats.total ? [t('Заявок за 30 дней:', 'Requests in 30 days:') + ' ' + stats.total, stats.medianMinutes !== null && t('обычно отвечаем за', 'usual answer in') + ' ' + Math.max(1, stats.medianMinutes) + ' ' + t('мин', 'min'), stats.onTimePct !== null && t('в срок', 'on time') + ' ' + stats.onTimePct + '%'].filter(Boolean).join(', ') : ''
  return <div data-lead-desk="" className="space-y-2 text-sm">
    {pace && <p className="text-muted">{pace}. {t('Считаются рабочие минуты по Пхукету.', 'Working minutes, Phuket time.')}</p>}
    {!channels.telegram && <p>{t('Telegram не подключён: новые заявки приходят только сюда и на почту.', 'Telegram is not connected: new requests arrive only here and by email.')}</p>}
    {!channels.telegram && <FindGroup/>}
    {!channels.email && <p>{t('Почта не подключена.', 'Email is not connected.')}</p>}
    {note && <p role="status">{note}</p>}
    <div key={desk.revision}><Settings desk={desk} busy={busy} run={run}/></div>
  </div>
}

function Settings({desk, busy, run}: {desk: Desk; busy: boolean; run: (action: string, body: unknown, done: string) => Promise<void>}) {
  const {t} = useLanguage()
  const [form, edit] = useState(desk.settings)
  const [emails, setEmails] = useState(desk.settings.emails.join(', '))
  const person = (i: number, patch: Partial<Operator>) => edit({...form, operators: form.operators.map((o, j) => j === i ? {...o, ...patch} : o)})
  return <details>
    <summary className="min-h-11 cursor-pointer py-2 font-semibold text-brand">{t('Рабочие часы, сроки и уведомления', 'Working hours, deadlines and alerts')}</summary>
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
