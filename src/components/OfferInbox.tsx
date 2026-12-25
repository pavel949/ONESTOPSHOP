import {useCallback, useEffect, useState, type FormEvent, type ReactNode} from 'react'
import {ArrowLeft, Copy, ExternalLink, FileText, Image as ImageIcon, Mail, Trash2} from 'lucide-react'
import {useLanguage} from '../i18n'
import {subcategoryLabel} from '../domain/catalogTaxonomy'
import {districts} from '../domain/areaNames'
import {mailLabels, mailScript} from '../domain/mailScript'
import {homeClasses, offerCategories, offerGaps, ownerships, unitsFor, type OfferFields, type OfferGap, type Supplier, type SupplierDraft, type SupplierFile} from '../domain/supplierOffer'
import {answerUpdate, connectMail, deleteOffer, disconnectMail, loadOffers, OfferError, publishOffer, saveOffer, saveSupplier, supplierFile, type OfferDesk} from '../services/supplierOffers'
import {askConfirm} from './ConfirmDialog'

const input = 'mt-1 block min-h-11 w-full min-w-0 rounded-ctl border border-line bg-white px-3 py-2 text-base font-normal'
const quiet = 'inline-flex min-h-11 items-center gap-2 rounded-ctl border border-line px-4 font-semibold disabled:opacity-50'
const solid = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-ctl bg-brand px-4 font-semibold text-white disabled:opacity-50'
const link = 'inline-flex min-h-11 items-center gap-1.5 font-semibold text-brand underline'
type T = (ru: string, en: string) => string
type Notify = (text: string, kind?: 'error' | 'success') => void

function words(t: T) {
  return {
    gap: {category: t('раздел', 'section'), title: t('название', 'title'), area: t('район', 'area'), description: t('описание', 'description'), guestPrice: t('цена для гостя', 'guest price'),
      unit: t('за что цена', 'price unit'), details: t('длительность или характеристики', 'duration or specification'), capacity: t('число гостей', 'number of guests'), propertyClass: t('тип жилья', 'home type'),
      ownership: t('форма владения', 'tenure'), bedrooms: t('спальни', 'bedrooms'), bathrooms: t('ванные', 'bathrooms'), areaSqm: t('площадь', 'size'), photo: t('фото', 'photo'),
      private: t('контакты, ссылки или закрытые коммерческие условия в тексте для гостя', 'contacts, links or private commercial terms in the guest text')} as Record<OfferGap, string>,
    unit: {per_trip: t('за поездку', 'per trip'), per_day: t('за день', 'per day'), per_hour: t('за час', 'per hour'), per_person: t('с человека', 'per person'), per_visit: t('за визит', 'per visit'),
      monthly: t('за месяц', 'per month'), per_night: t('за ночь', 'per night'), total: t('вся стоимость', 'full price')} as Record<string, string>,
    home: {villa: t('Вилла', 'Villa'), condo: t('Квартира', 'Apartment'), serviced_apartment: t('Апартаменты с сервисом', 'Serviced apartment'), townhouse: t('Таунхаус', 'Townhouse'), land: t('Земля', 'Land'),
      freehold: t('Фрихолд', 'Freehold'), leasehold: t('Лизхолд', 'Leasehold'), mixed_quota: t('По квоте', 'By quota')} as Record<string, string>,
    file: {photo: t('Фото', 'Photo'), contract: t('Договор', 'Contract'), price: t('Прайс', 'Price list'), other: t('Файл', 'File')},
    category: {'home:rent': t('Аренда жилья', 'Homes to rent'), 'home:resale': t('Продажа: вторичное жильё', 'Sale: resale homes'), 'home:new': t('Продажа: от застройщика', 'Sale: from a developer'),
      'charter:yacht': t('Аренда яхты с командой', 'Yacht charter'), 'charter:car': t('Аренда автомобиля', 'Car rental')} as Record<string, string>,
  }
}
function explain(error: unknown, t: T) {
  const code = error instanceof OfferError ? error.code : ''
  if (code === 'incomplete') return t('Не хватает:', 'Missing:') + ' ' + (error as OfferError).gaps.map(g => words(t).gap[g]).join(', ') + '.'
  if (code === 'stale') return t('Предложение уже изменилось. Откройте его заново и повторите.', 'The offer has changed. Open it again and repeat.')
  if (code === 'inactive') return t('Раздел выключен. Включите его в «Разделы каталога» или выберите другой.', 'This section is switched off. Turn it on in Catalogue sections or choose another.')
  if (code === 'gone') return t('Объявление удалено, менять цену негде.', 'The listing was removed, so there is no price to change.')
  if (code === 'studio') return t('Эту цену нужно изменить в разделе «Объявления»: у объекта несколько цен.', 'Change this price in Listings: the home has several prices.')
  if (code === 'http-401' || code === 'http-403') return t('Нужен вход с правами администратора.', 'Sign in as an administrator.')
  return t('Не получилось. Проверьте связь и повторите.', 'It did not work. Check the connection and try again.')
}
const money = (amount: number | null | undefined, currency: string | undefined, locale: string) => amount ? new Intl.NumberFormat(locale).format(amount) + ' ' + (currency ?? '') : '—'

export default function OfferInbox({destination, notify, refresh}: {key?: string, destination: string, notify: Notify, refresh: () => Promise<void>}) {
  const {t, lang, locale} = useLanguage()
  const [desk, setDesk] = useState<OfferDesk>()
  const [error, setError] = useState('')
  const [view, setView] = useState<'draft' | 'published' | 'suppliers'>('draft')
  const [openId, open] = useState('')
  const load = useCallback(async () => {
    try { setDesk(await loadOffers(destination)); setError('') } catch (e) { setError(explain(e, t)) }
  }, [destination, t])
  useEffect(() => { void load() }, [load])

  const w = words(t)
  if (!desk) return error
    ? <p role="alert" className="rounded-ctl bg-ochre-50 p-3 text-sm">{error} <button type="button" className="min-h-11 font-semibold text-brand underline" onClick={() => void load()}>{t('Повторить', 'Retry')}</button></p>
    : <p role="status" className="text-sm text-muted">{t('Загружаем предложения…', 'Loading offers…')}</p>
  const supplierOf = (id: string) => desk.suppliers.find(s => s.id === id)
  const categoryName = (key: string) => {
    if (!key) return t('Раздел не определён', 'Section unknown')
    const [kind, section, sub] = key.split(':'), row = kind === 'offer' && desk.sections.find(s => s.id === section)
    return row ? (lang === 'ru' && row.titleRu || row.title) + ' · ' + subcategoryLabel(sub, lang) + (row.isActive ? '' : t(' (раздел выключен)', ' (section off)')) : w.category[key] ?? key
  }
  const draft = desk.drafts.find(d => d.id === openId)
  const changed = async () => { await load(); await refresh().catch(() => {}) }
  if (draft) return <Offer key={draft.id + draft.revision} {...{draft, desk, notify, categoryName, load, changed}} supplier={supplierOf(draft.supplierId)} back={() => open('')}/>

  const rows = desk.drafts.filter(d => d.status === view).sort((a, b) => Number(!!b.update) - Number(!!a.update) || b.receivedAt - a.receivedAt)
  const count = (s: string) => desk.drafts.filter(d => d.status === s).length
  const tabs = [['draft', t('Черновики', 'Drafts'), count('draft')], ['published', t('Опубликованы', 'Published'), count('published')], ['suppliers', t('Поставщики', 'Suppliers'), desk.suppliers.length]] as const
  return <section data-offer-inbox className="min-w-0 space-y-4">
    <Connection {...{desk, destination, notify, load}}/>
    <div role="group" aria-label={t('Что показать', 'Show')} className="flex flex-wrap gap-2">
      {tabs.map(([id, label, n]) => <button key={id} type="button" aria-pressed={view === id} onClick={() => setView(id)}
        className={'min-h-11 rounded-full border px-4 text-sm font-semibold ' + (view === id ? 'border-brand bg-brand text-white' : 'border-line text-ink')}>{label} · <span className="tabular-nums">{n}</span></button>)}
    </div>
    {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    {view === 'suppliers' ? <Suppliers {...{desk, notify, load}}/> : <>
      {!rows.length && <p role="status" className="rounded-card border border-dashed border-line p-6 text-center text-muted">{view === 'draft'
        ? t('Черновиков нет. Поставьте письму поставщика ярлык «myUNO» в Gmail.', 'No drafts. Add the “myUNO” label to a supplier email in Gmail.') : t('Из писем пока ничего не опубликовано.', 'Nothing from emails has been published yet.')}</p>}
      <ul className="divide-y divide-line-soft rounded-card border border-line empty:hidden">
        {rows.map(d => {
          const gaps = offerGaps(d.fields, d.photos.length, offerCategories(desk.sections)), s = supplierOf(d.supplierId)
          return <li key={d.id} data-offer={d.id}><button type="button" onClick={() => open(d.id)} className="block w-full min-w-0 p-3 text-left">
            <span className="block break-words font-semibold text-ink">{lang === 'ru' && d.fields.titleRu || d.fields.title || t('Без названия', 'Untitled')}</span>
            <span className="block break-words text-sm text-muted">{[categoryName(d.fields.category), s?.company, new Date(d.receivedAt).toLocaleDateString(locale)].filter(Boolean).join(' · ')}</span>
            <span className="mt-1 block text-sm tabular-nums">{t('Цена поставщика', 'Supplier price')}: {money(d.fields.supplierPrice, d.fields.supplierCurrency, locale)}</span>
            {d.update && <span className="mt-1 block text-sm font-semibold text-brand">{t('Поставщик прислал новые условия', 'The supplier sent new terms')}</span>}
            {d.status === 'draft' && <span className={'mt-1 block break-words text-sm ' + (gaps.length ? 'text-ochre' : 'text-confirmed')}>{gaps.length ? t('Не хватает', 'Missing') + ': ' + gaps.map(g => w.gap[g]).join(', ') : t('Готово к публикации', 'Ready to publish')}</span>}
          </button></li>
        })}
      </ul>
    </>}
  </section>
}

function Connection({desk, destination, notify, load}: {desk: OfferDesk, destination: string, notify: Notify, load: () => Promise<void>}) {
  const {t, locale} = useLanguage()
  const [script, setScript] = useState('')
  const [busy, setBusy] = useState(false)
  const {mail} = desk, seen = mail.lastSeenAt
  const quietFor = seen ? Date.now() - seen : 0
  async function connect() {
    if (mail.connected && !await askConfirm(t('Создать новый скрипт? Старый перестанет работать, его нужно будет заменить в Google.', 'Create a new script? The old one will stop working and must be replaced in Google.'))) return
    setBusy(true)
    try { setScript(mailScript(location.origin, (await connectMail(destination)).token)); await load() } catch (e) { notify(explain(e, t)) }
    setBusy(false)
  }
  async function disconnect() {
    if (!await askConfirm(t('Отключить приём писем? Черновики и поставщики останутся.', 'Stop receiving emails? Drafts and suppliers stay.'))) return
    setBusy(true)
    try { await disconnectMail(); setScript(''); await load() } catch (e) { notify(explain(e, t)) }
    setBusy(false)
  }
  const trouble = !mail.connected ? '' : !mail.aiReady ? t('Разбор писем не работает: на сервере не задан ключ Gemini. Письма ждут в Gmail.', 'Emails are not being read: the Gemini key is not set on the server. They are waiting in Gmail.')
    : mail.lastError === 'storage' ? t('Файлы из письма не сохранились в хранилище. Система попробует ещё раз.', 'Files from an email were not stored. The system will try again.')
    : mail.lastError ? t('Последнее письмо не удалось разобрать. Система попробует ещё раз.', 'The last email could not be read. The system will try again.')
    : seen && quietFor > 3600000 ? t('Почта молчит больше часа. Проверьте скрипт в Google.', 'No contact with the mailbox for over an hour. Check the script in Google.') : ''
  return <div data-mail-connection className="rounded-card border border-line p-4">
    <div className="flex flex-wrap items-center gap-3">
      <Mail className="size-5 shrink-0 text-brand" aria-hidden/>
      <p className="min-w-0 flex-1 basis-48 text-sm">{!mail.connected ? t('Почта не подключена. Письма поставщиков можно забирать автоматически.', 'The mailbox is not connected. Supplier emails can be collected automatically.')
        : seen ? t('Почта подключена. Последняя проверка:', 'Mailbox connected. Last check:') + ' ' + new Date(seen).toLocaleString(locale) : t('Скрипт создан, но почта ещё не выходила на связь.', 'The script is ready, but the mailbox has not made contact yet.')}</p>
      <button type="button" disabled={busy} onClick={() => void connect()} className={mail.connected ? quiet : solid}>{mail.connected ? t('Новый скрипт', 'New script') : t('Подключить почту', 'Connect mailbox')}</button>
      {mail.connected && <button type="button" disabled={busy} onClick={() => void disconnect()} className={quiet}>{t('Отключить', 'Disconnect')}</button>}
    </div>
    {trouble && <p role="alert" className="mt-3 rounded-ctl bg-ochre-50 p-3 text-sm">{trouble}</p>}
    {script && <div className="mt-4 space-y-3 text-sm">
      <ol className="list-decimal space-y-2 pl-5">
        <li>{t('Скопируйте скрипт. В нём личный ключ: он показан один раз, никому его не отправляйте.', 'Copy the script. It holds a private key shown only once; do not send it to anyone.')}<br/>
          <button type="button" className={solid + ' mt-2'} onClick={() => void navigator.clipboard.writeText(script).then(() => notify(t('Скрипт скопирован.', 'Script copied.'), 'success'), () => notify(t('Не удалось скопировать. Выделите текст ниже.', 'Could not copy. Select the text below.')))}><Copy className="size-5" aria-hidden/>{t('Скопировать скрипт', 'Copy the script')}</button></li>
        <li>{t('Откройте Google Apps Script в том же аккаунте, куда приходят письма, и вставьте скрипт вместо пустой функции.', 'Open Google Apps Script in the account that receives the emails and paste the script over the empty function.')}<br/>
          <a className={link} href="https://script.google.com/create" target="_blank" rel="noopener noreferrer">{t('Открыть Google Apps Script', 'Open Google Apps Script')}<ExternalLink className="size-4" aria-hidden/></a></li>
        <li>{t('Сохраните, выберите функцию setup, нажмите «Выполнить» и разрешите доступ к почте.', 'Save, choose the setup function, press Run and allow access to the mailbox.')}</li>
        <li>{t('Ставьте письмам поставщиков ярлык', 'Add this label to supplier emails:')} «{mailLabels.inbox}». {t('После разбора он сменится на', 'Once read it changes to')} «{mailLabels.done}».</li>
      </ol>
      <p className="text-muted">{t('Google спросит полный доступ к Gmail: другого разрешения для скриптов с ярлыками нет. Скрипт читает только переписки с этими ярлыками, ничего не удаляет и не отвечает.', 'Google asks for full Gmail access because label scripts have no narrower permission. The script reads only conversations with these labels and never deletes or replies.')}</p>
      <textarea readOnly rows={4} value={script} aria-label={t('Скрипт', 'Script')} onFocus={e => e.target.select()} className={input + ' font-mono text-xs'}/>
    </div>}
  </div>
}

function FileButton({file, notify}: {key?: string, file: SupplierFile, notify: Notify}) {
  const {t} = useLanguage()
  const [busy, setBusy] = useState(false)
  async function save() {
    setBusy(true)
    try {
      const url = URL.createObjectURL(await supplierFile(file.id)), a = document.createElement('a')
      a.href = url; a.download = file.name; a.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 10000)
    } catch (e) { notify(explain(e, t)) }
    setBusy(false)
  }
  return <button type="button" disabled={busy} onClick={() => void save()} className="flex min-h-11 w-full min-w-0 items-center gap-2 text-left text-sm disabled:opacity-50">
    <FileText className="size-5 shrink-0 text-brand" aria-hidden/><span className="min-w-0 break-words"><b>{words(t).file[file.kind]}</b> · {file.name}</span></button>
}

function Photo({file, chosen, toggle}: {key?: string, file: SupplierFile, chosen: number, toggle?: () => void}) {
  const {t} = useLanguage()
  const [src, setSrc] = useState('')
  useEffect(() => {
    let url = '', off = false
    supplierFile(file.id).then(blob => { if (!off) setSrc(url = URL.createObjectURL(blob)) }, () => {})
    return () => { off = true; if (url) URL.revokeObjectURL(url) }
  }, [file.id])
  return <button type="button" disabled={!toggle} aria-pressed={chosen >= 0} aria-label={file.name} onClick={toggle} className={'relative aspect-square overflow-hidden rounded-ctl border-2 bg-mist ' + (chosen >= 0 ? 'border-brand' : 'border-line')}>
    {src ? <img src={src} alt="" className="size-full object-cover"/> : <ImageIcon className="m-auto size-6 text-muted" aria-hidden/>}
    {chosen >= 0 && <span className="absolute left-1 top-1 rounded-full bg-brand px-2 py-0.5 text-xs font-semibold text-white">{chosen === 0 ? t('Главное', 'Main') : chosen + 1}</span>}
  </button>
}

function Offer({draft, desk, supplier, notify, categoryName, back, load, changed}: {
  key?: string, draft: SupplierDraft, desk: OfferDesk, supplier?: Supplier, notify: Notify
  categoryName: (key: string) => string, back: () => void, load: () => Promise<void>, changed: () => Promise<void>
}) {
  const {t, locale} = useLanguage()
  const w = words(t)
  const [f, set] = useState<OfferFields>(draft.fields)
  const [photos, setPhotos] = useState(draft.photos)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const live = draft.status === 'published', home = f.category.startsWith('home:'), charter = f.category.startsWith('charter:')
  const categories = offerCategories(desk.sections), gaps = offerGaps(f, photos.length, categories)
  const files = desk.files.filter(x => x.supplierId === draft.supplierId), pictures = files.filter(x => x.contentType.startsWith('image/') && x.kind !== 'contract' && x.kind !== 'price'), papers = files.filter(x => !pictures.includes(x))
  const edit = (patch: Partial<OfferFields>) => set(now => ({...now, ...patch}))
  const dirty = JSON.stringify([f, photos]) !== JSON.stringify([draft.fields, draft.photos])

  async function act(run: () => Promise<unknown>, done: string, after: () => Promise<void>, leave = false) {
    if (busy) return
    setBusy(true); setError('')
    try { await run() } catch (e) { setError(explain(e, t)); notify(explain(e, t)); setBusy(false); return }
    notify(done, 'success')
    if (leave) back()
    await after()
    setBusy(false)
  }
  const store = async () => dirty ? (await saveOffer(draft, f, photos)).draft : draft
  const save = (e: FormEvent) => { e.preventDefault(); void act(store, t('Черновик сохранён.', 'Draft saved.'), load) }
  // Saving first means the operator publishes exactly what is on the screen.
  const publish = () => act(async () => { const now = await store(); try { await publishOffer(now) } catch (e) { await load(); throw e } }, t('Карточка опубликована.', 'The card is published.'), changed, true)
  async function remove() {
    if (await askConfirm(t('Удалить черновик? Поставщик и его файлы останутся, письмо повторно не загрузится.', 'Delete this draft? The supplier and files stay; the email will not be loaded again.')))
      void act(() => deleteOffer(draft.id), t('Черновик удалён.', 'Draft deleted.'), load, true)
  }
  const label = (text: string, child: ReactNode, wide = false) => <label className={'block min-w-0 text-sm font-medium ' + (wide ? 'sm:col-span-2' : '')}>{text}{child}</label>
  const line = (key: 'title' | 'titleRu' | 'details', max: number) => <input maxLength={max} value={f[key]} onChange={e => edit({[key]: e.target.value})} className={input}/>
  const area = (key: 'description' | 'descriptionRu' | 'terms', max: number) => <textarea rows={4} maxLength={max} value={f[key]} onChange={e => edit({[key]: e.target.value})} className={input}/>
  const number = (key: 'guestPrice' | 'supplierPrice' | 'capacity' | 'bedrooms' | 'bathrooms' | 'areaSqm') =>
    <input type="number" min={0} step="any" inputMode="decimal" value={f[key] ?? ''} onChange={e => edit({[key]: e.target.value === '' ? null : Number(e.target.value)})} className={input}/>
  const choice = (key: 'propertyClass' | 'ownership', list: string[]) => <select value={f[key]} onChange={e => edit({[key]: e.target.value})} className={input}><option value="">—</option>{list.map(x => <option key={x} value={x}>{w.home[x]}</option>)}</select>

  return <form data-offer-editor onSubmit={save} className="min-w-0 space-y-4">
    <button type="button" onClick={back} className={link}><ArrowLeft className="size-5" aria-hidden/>{t('Все предложения', 'All offers')}</button>
    <div className="rounded-card border border-line p-4 text-sm">
      <p className="break-words text-base font-semibold">{supplier?.company}</p>
      <p className="break-words text-muted">{[supplier?.contactName, supplier?.phone, supplier?.whatsapp, supplier?.email].filter(Boolean).join(' · ')}</p>
      <a href={draft.threadUrl} target="_blank" rel="noopener noreferrer" className={link}>{t('Открыть переписку', 'Open the conversation')}<ExternalLink className="size-4" aria-hidden/></a>
      <span className="ml-3 text-muted">{new Date(draft.receivedAt).toLocaleDateString(locale)}</span>
      {!draft.parsed && <p role="alert" className="mt-2 rounded-ctl bg-ochre-50 p-3">{t('Письмо не удалось разобрать. Откройте переписку и заполните карточку вручную.', 'The email could not be read. Open the conversation and fill in the card by hand.')}</p>}
      {!!draft.unread.length && <p className="mt-2 break-words rounded-ctl bg-ochre-50 p-3">{t('Прочитаны не полностью, проверьте сами:', 'Not fully read, please check:')} {draft.unread.join(', ')}</p>}
    </div>
    {draft.update && <Update draft={draft} busy={busy} answer={(accept, price) => void act(() => answerUpdate(draft, accept, price), accept ? t('Новые условия приняты.', 'New terms accepted.') : t('Новые условия отклонены.', 'New terms declined.'), changed)}/>}
    {error && <p role="alert" className="rounded-ctl bg-danger/5 p-3 text-sm text-danger">{error}</p>}
    {live && <p className="rounded-ctl bg-mist p-3 text-sm">{t('Карточка опубликована. Тексты, фото и цену теперь меняйте в разделе «Объявления».', 'The card is published. Change its texts, photos and price in Listings.')}</p>}
    <fieldset disabled={busy || live} className="grid min-w-0 gap-3 sm:grid-cols-2">
      {label(t('Раздел на сайте', 'Section on the site'), <select value={f.category} onChange={e => edit({category: e.target.value, unit: unitsFor(e.target.value).length === 1 ? unitsFor(e.target.value)[0] : unitsFor(e.target.value).includes(f.unit as never) ? f.unit : ''})} className={input}>
        <option value="">{t('Выберите раздел', 'Choose a section')}</option>{categories.map(c => <option key={c} value={c}>{categoryName(c)}</option>)}</select>, true)}
      {label(t('Название на русском', 'Title in Russian'), line('titleRu', 160))}
      {label(t('Название на английском', 'Title in English'), line('title', 160))}
      {label(t('Цена для гостя', 'Guest price'), <span className="flex gap-2">{number('guestPrice')}<select aria-label={t('Валюта', 'Currency')} value={f.guestCurrency} onChange={e => edit({guestCurrency: e.target.value as 'THB'})} className={input + ' !w-24 shrink-0'}><option>THB</option><option>USD</option></select></span>)}
      {label(t('За что цена', 'Price unit'), <select value={f.unit} onChange={e => edit({unit: e.target.value as OfferFields['unit']})} className={input}><option value="">—</option>{unitsFor(f.category).map(u => <option key={u} value={u}>{w.unit[u]}</option>)}</select>)}
      {label(t('Район', 'Area'), <><input list="offer-areas" maxLength={80} value={f.area} onChange={e => edit({area: e.target.value})} className={input}/><datalist id="offer-areas">{districts.map(d => <option key={d.id} value={d.id}>{t(d.ru, d.en)}</option>)}</datalist></>)}
      {!home && label(charter ? t('Характеристики', 'Specification') : t('Длительность', 'Duration'), line('details', charter ? 200 : 60))}
      {(!home || f.category === 'home:rent') && label(t('Сколько гостей', 'Number of guests'), number('capacity'))}
      {home && <>{label(t('Тип жилья', 'Home type'), choice('propertyClass', homeClasses))}
        {f.category !== 'home:rent' && label(t('Форма владения', 'Tenure'), choice('ownership', ownerships))}
        {label(t('Спальни', 'Bedrooms'), number('bedrooms'))}{label(t('Ванные', 'Bathrooms'), number('bathrooms'))}{label(t('Площадь, м²', 'Size, sq m'), number('areaSqm'))}</>}
      {label(t('Описание на русском', 'Description in Russian'), area('descriptionRu', 2000), true)}
      {label(t('Описание на английском', 'Description in English'), area('description', 2000), true)}
      <div className="min-w-0 sm:col-span-2"><p className="text-sm font-medium">{t('Выберите только разрешённые к публикации фото: первое станет главным', 'Select only photos permitted for publication: the first one becomes the main one')}</p>
        {pictures.length ? <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-5">{pictures.map(x => <Photo key={x.id} file={x} chosen={photos.indexOf(x.id)} toggle={live ? undefined : () => setPhotos(now => now.includes(x.id) ? now.filter(id => id !== x.id) : [...now, x.id].slice(0, 16))}/>)}</div>
          : <p className="mt-1 text-sm text-muted">{t('В письмах этого поставщика фото нет. Попросите прислать их в той же переписке: они появятся здесь.', 'This supplier has sent no photos. Ask for them in the same conversation and they will appear here.')}</p>}</div>
      <div className="grid min-w-0 gap-3 rounded-card bg-mist p-3 sm:col-span-2 sm:grid-cols-2">
        <p className="text-sm font-semibold sm:col-span-2">{t('Только для вас: гость этого не видит', 'For you only: guests never see this')}</p>
        {label(t('Цена поставщика', 'Supplier price'), number('supplierPrice'))}
        {label(t('Валюта поставщика', 'Supplier currency'), <input maxLength={3} value={f.supplierCurrency} onChange={e => edit({supplierCurrency: e.target.value.toUpperCase()})} className={input}/>)}
        {label(t('Условия: комиссия, оплата, сезоны', 'Terms: commission, payment, seasons'), area('terms', 3000), true)}
      </div>
    </fieldset>
    {!!papers.length && <div className="rounded-card border border-line p-4"><p className="text-sm font-semibold">{t('Файлы поставщика', 'Supplier files')}</p>{papers.map(x => <FileButton key={x.id} file={x} notify={notify}/>)}</div>}
    {!live && <div className="space-y-3">
      <p role="status" className={'break-words text-sm ' + (gaps.length ? 'text-ochre' : 'text-confirmed')}>{gaps.length ? t('До публикации заполните:', 'Before publishing, fill in:') + ' ' + gaps.map(g => w.gap[g]).join(', ') : t('Всё заполнено, карточку можно публиковать.', 'Everything is filled in. The card can be published.')}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy || !!gaps.length} onClick={() => void publish()} className={solid}>{t('Опубликовать', 'Publish')}</button>
        <button type="submit" disabled={busy || !dirty} className={quiet}>{t('Сохранить черновик', 'Save draft')}</button>
        <button type="button" disabled={busy} onClick={() => void remove()} className={quiet + ' text-danger'}><Trash2 className="size-5" aria-hidden/>{t('Удалить', 'Delete')}</button>
      </div>
    </div>}
  </form>
}

function Update({draft, busy, answer}: {draft: SupplierDraft, busy: boolean, answer: (accept: boolean, price?: Pick<OfferFields, 'guestPrice' | 'guestCurrency'>) => void}) {
  const {t, locale} = useLanguage()
  const u = draft.update!, f = draft.fields
  const [price, setPrice] = useState(String(u.guestPrice ?? f.guestPrice ?? ''))
  const currency = u.guestCurrency ?? f.guestCurrency
  return <div data-offer-update className="space-y-2 rounded-card border border-brand p-4 text-sm">
    <p className="text-base font-semibold">{t('Поставщик прислал новые условия', 'The supplier sent new terms')}</p>
    {u.supplierPrice !== undefined && <p className="tabular-nums">{t('Цена поставщика', 'Supplier price')}: {money(f.supplierPrice, f.supplierCurrency, locale)} → <b>{money(u.supplierPrice, u.supplierCurrency ?? f.supplierCurrency, locale)}</b></p>}
    {u.unit && <p>{t('За что цена', 'Price unit')}: {words(t).unit[f.unit] ?? '—'} → <b>{words(t).unit[u.unit]}</b></p>}
    {u.terms && <p className="whitespace-pre-line break-words">{u.terms}</p>}
    <a href={u.threadUrl} target="_blank" rel="noopener noreferrer" className={link}>{t('Открыть переписку', 'Open the conversation')}<ExternalLink className="size-4" aria-hidden/></a>
    <label className="block max-w-xs font-medium">{t('Цена для гостя', 'Guest price')}, {currency}<input type="number" min={0} step="any" inputMode="decimal" value={price} onChange={e => setPrice(e.target.value)} className={input}/></label>
    {draft.status === 'published' && <p className="text-muted">{t('Гости увидят новую цену сразу. Принятые заказы не изменятся.', 'Guests will see the new price at once. Accepted orders stay the same.')}</p>}
    <div className="flex flex-wrap gap-2">
      <button type="button" disabled={busy} onClick={() => answer(true, {guestPrice: price ? Number(price) : null, guestCurrency: currency})} className={solid}>{t('Принять', 'Accept')}</button>
      <button type="button" disabled={busy} onClick={() => answer(false)} className={quiet}>{t('Оставить как есть', 'Keep as is')}</button>
    </div>
  </div>
}

function Suppliers({desk, notify, load}: {desk: OfferDesk, notify: Notify, load: () => Promise<void>}) {
  const {t} = useLanguage()
  const [text, setText] = useState('')
  const rows = desk.suppliers.filter(s => [s.company, s.contactName, s.email, s.phone].join(' ').toLowerCase().includes(text.trim().toLowerCase())).sort((a, b) => b.lastMessageAt - a.lastMessageAt)
  return <div className="space-y-3">
    <input type="search" value={text} onChange={e => setText(e.target.value)} placeholder={t('Компания, имя или почта', 'Company, name or email')} aria-label={t('Поиск поставщика', 'Find a supplier')} className={input}/>
    {!rows.length && <p role="status" className="rounded-card border border-dashed border-line p-6 text-center text-muted">{t('Поставщиков нет. Они появятся из писем.', 'No suppliers. They appear from emails.')}</p>}
    {rows.map(s => <details key={s.id} data-supplier={s.id} className="rounded-card border border-line p-3">
      <summary className="min-h-11 cursor-pointer break-words"><b>{s.company}</b><span className="block text-sm text-muted">{[s.contactName, s.phone, s.email].filter(Boolean).join(' · ')}</span></summary>
      <SupplierCard row={s} files={desk.files.filter(x => x.supplierId === s.id)} {...{notify, load}}/>
    </details>)}
  </div>
}

function SupplierCard({row, files, notify, load}: {row: Supplier, files: SupplierFile[], notify: Notify, load: () => Promise<void>}) {
  const {t} = useLanguage()
  const [v, set] = useState(row)
  const [busy, setBusy] = useState(false)
  const fields: [keyof Supplier, string, number][] = [['company', t('Компания', 'Company'), 160], ['contactName', t('Контактное лицо', 'Contact person'), 120], ['phone', t('Телефон', 'Phone'), 60], ['whatsapp', 'WhatsApp', 60], ['website', t('Сайт', 'Website'), 200]]
  async function save(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    try { await saveSupplier(v); notify(t('Контакты сохранены.', 'Contacts saved.'), 'success'); await load() } catch (x) { notify(explain(x, t)) }
    setBusy(false)
  }
  return <form onSubmit={save} className="mt-3 grid gap-3 sm:grid-cols-2">
    {fields.map(([key, name, max]) => <label key={key} className="block text-sm font-medium">{name}<input required={key === 'company'} maxLength={max} value={String(v[key])} onChange={e => set({...v, [key]: e.target.value})} className={input}/></label>)}
    <label className="block text-sm font-medium sm:col-span-2">{t('Заметки', 'Notes')}<textarea rows={3} maxLength={2000} value={v.notes} onChange={e => set({...v, notes: e.target.value})} className={input}/></label>
    <div className="flex flex-wrap items-center gap-3 sm:col-span-2"><button type="submit" disabled={busy} className={solid}>{t('Сохранить', 'Save')}</button>
      <a href={row.threadUrl} target="_blank" rel="noopener noreferrer" className={link}>{t('Открыть переписку', 'Open the conversation')}<ExternalLink className="size-4" aria-hidden/></a></div>
    {!!files.length && <div className="sm:col-span-2">{files.map(x => <FileButton key={x.id} file={x} notify={notify}/>)}</div>}
  </form>
}
