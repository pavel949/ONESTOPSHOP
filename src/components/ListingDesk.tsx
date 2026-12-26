import ListingPriceBatch from './ListingPriceBatch'
import EditorialListings from './EditorialListings'
import {useCallback, useContext, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode} from 'react'
import {CalendarDays, ChevronRight, Copy, ExternalLink, Eye, EyeOff, Image as ImageIcon, Link2, Pencil, Plus, RotateCcw, Trash2, UtensilsCrossed, X} from 'lucide-react'
import {db} from '../firebase'
import {useCurrency} from '../currency'
import {useLanguage} from '../i18n'
import {deskGaps, filterListings, listingKey, listingLink, type DeskRow, type ListingFilter, type ListingGap, type ListingRequest, type ListingGroup, type ListingRow, type ListingState} from '../domain/listingDesk'
import {areaLabel} from '../domain/areaNames'
import {siteListings, type SiteRow} from '../domain/siteListings'
import {isPriced, stayPrice, type Stock} from '../domain/managedStock'
import {destinationDay} from '../domain/destinationClock'
import {stockApi} from './StockEditor'
import {WorkMode} from './BusinessDesk'
import {CatalogState} from '../domain/catalogState'
import type {OfferEdit} from '../domain/offerEdits'
import type {PropertyComplex} from '../types'
import {refreshOfferEdits} from '../services/offerEditsLive'
import {materializeSiteCards} from '../services/materializeSiteCards'
import {siteCardRecord} from '../domain/siteCards'
import {useProjects} from './ProjectDirectory'
import SiteCardEditor from './SiteCardEditor'
import {baht, thb} from '../domain/thb'
import HotelCardEditor from './HotelCardEditor'
import {resortId} from '../domain/resortSearch'
import {isHotel} from '../domain/hotelCard'
import {copyListing, editFields, editListing, listingTrash, restoreListing, setListingLive, trashListing} from '../services/listingDesk'
import {askConfirm} from './ConfirmDialog'

export type AddOption = {label: string; hint: string; run: () => void}
const page = 50
const chip = 'min-h-11 shrink-0 rounded-full border px-4 text-sm font-semibold '

export default function ListingDesk({initialState,build, refresh, notify, supplier, requests, editHome, calendar, add, destination, projects, uid}: {
  /** Rows depend on the removed set, which only this desk loads. */
  key?: string
  initialState?:ListingFilter['state']
  build: (trash: ReadonlySet<string>) => ListingRow[]
  refresh: () => Promise<void>
  notify: (text: string, kind?: 'error' | 'success') => void
  /** Nothing when no supplier account stands behind the listing. */
  supplier: (row: ListingRow) => string | undefined
  requests: (row: DeskRow) => (ListingRequest & {go: () => void})[]
  editHome: (id: string) => void
  calendar: (row: DeskRow) => void
  add: AddOption[]
  destination: string
  projects: PropertyComplex[]
  uid: string
}) {
  const {t, lang} = useLanguage()
  const {formatPrice} = useCurrency()
  const catalog = useContext(CatalogState)
  const showcase = useProjects(destination, projects)
  const [edits, setEdits] = useState<Record<string, OfferEdit>>({})
  const [editsDown, setEditsDown] = useState(false)
  const [editsReady, setEditsReady] = useState(false)
  const [card, openCard] = useState<{id: string, title: string}>()
  const [trash, setTrash] = useState<ReadonlySet<string>>(new Set())
  const [trashDown, setTrashDown] = useState(false)
  const [text, setText] = useState('')
  const [group, setGroup] = useState<ListingGroup | ''>('')
  const [state, setState] = useState<ListingFilter['state']>(initialState||'')
  const [limit, setLimit] = useState(page)
  const [busy, setBusy] = useState('')
  const [pickedKey, pick] = useState('')
  const [stock, setStock] = useState<Stock>()
  const [editing, edit] = useState<ListingRow>()
  const [hotel, openHotel] = useState<{id: string, title: string, amenities: string[]}>()
  const hotelEditor = useRef<HTMLDialogElement>(null)
  const menu = useRef<HTMLDialogElement>(null)
  const adder = useRef<HTMLDialogElement>(null)
  const editor = useRef<HTMLDialogElement>(null)
  const cardEditor = useRef<HTMLDialogElement>(null)

  const loadTrash = useCallback(async () => {
    try { setTrash(new Set((await listingTrash()).map(r => listingKey(r.collection, r.id)))); setTrashDown(false) }
    catch { setTrashDown(true) }
  }, [])
  const loadEdits = useCallback(async () => {
    const next = await refreshOfferEdits()
    setEditsDown(!next)
    if (next) {setEdits(next); setEditsReady(true)}
  }, [])
  useEffect(() => { void loadTrash(); void loadEdits() }, [loadTrash, loadEdits])
  useEffect(() => { if (card) cardEditor.current?.showModal() }, [card])
  useEffect(() => { if (hotel) hotelEditor.current?.showModal() }, [hotel])
  useEffect(() => { if (pickedKey) menu.current?.showModal() }, [pickedKey])
  // Prices and busy dates of managed apartments. Without them the list simply does not judge these fields.
  useEffect(() => { if (destination === 'phuket') stockApi().then(d => setStock(d.stock), () => {}) }, [destination])
  useEffect(() => { if (editing) editor.current?.showModal() }, [editing])
  useEffect(() => setLimit(page), [text, group, state])

  const stored = useMemo(() => build(trash), [build, trash])
  const site = useMemo(() => siteListings(destination, showcase, edits), [destination, showcase, edits])
  const today = destinationDay(destination)
  const rows = useMemo<DeskRow[]>(() => [...stored, ...site].map(row => ({...row, gaps: deskGaps(row, {supplier: row.collection === 'site' ? undefined : supplier(row), stock, today})})),
    [stored, site, stock, today, supplier])
  const picked = rows.find(row => row.key === pickedKey)
  const editableIds = useMemo(() => [...new Set(site.flatMap(row => [row.editId, row.saleId].filter((id): id is string => !!id)))], [site])
  const missingIds = editableIds.filter(id => !Object.prototype.hasOwnProperty.call(edits, id) && !!siteCardRecord(id))
  const unsupportedIds = editableIds.filter(id => !Object.prototype.hasOwnProperty.call(edits, id) && !siteCardRecord(id))
  const savedCount = editableIds.length - missingIds.length - unsupportedIds.length

  async function createSiteRecords() {
    if (busy || !editsReady || editsDown || !uid || !missingIds.length) return
    if (!await askConfirm(t(
      'Создать записи для существующих карточек сайта? Цены, показ, ссылки, бронирования и уже сохранённые изменения останутся без изменений.',
      'Create records for existing site cards? Prices, visibility, links, bookings and already saved edits remain unchanged.'
    ))) return
    setBusy('site-records')
    try {
      const result = await materializeSiteCards(db, missingIds, uid)
      const next = await refreshOfferEdits()
      if (!next) {setEditsDown(true); throw Error('readback')}
      setEdits(next)
      setEditsReady(true)
      setEditsDown(false)
      const verified = missingIds.filter(id => Object.prototype.hasOwnProperty.call(next, id)).length
      if (verified !== missingIds.length || result.skipped.length) throw Error('incomplete')
      notify(t('Записи подтверждены в базе: ', 'Records verified in the database: ') + verified, 'success')
    } catch {
      await loadEdits()
      notify(t('Не все записи подтверждены. Проверьте счётчик и повторите: существующие записи не перезаписываются.',
        'Not all records were confirmed. Check the count and retry: existing records are never overwritten.'), 'error')
    } finally {setBusy('')}
  }
  const source = (row: DeskRow) => row.collection === 'site' ? 'myUNO' : supplier(row) ?? ''
  const shown = filterListings(rows, {text, group, state}, source)
  const name = (row: DeskRow) => lang === 'ru' && row.titleRu || row.title
  const groups: [ListingGroup | '', string][] = [['', t('Все разделы', 'All sections')], ['rent', t('Аренда', 'Rent')], ['sale', t('Продажа', 'Sale')], ['services', t('Услуги', 'Services')], ['experiences', t('Впечатления', 'Experiences')]]
  const views: [ListingFilter['state'], string][] = [['', t('Всё', 'All')], ['gaps', t('Не хватает данных', 'Missing data')], ['review', t('На проверке', 'In review')], ['off', t('Снято', 'Withdrawn')], ['trash', t('Корзина', 'Bin')]]
  const stateName: Record<ListingState, string> = {live: t('На витрине', 'On sale'), review: t('На проверке', 'In review'), off: t('Снято', 'Withdrawn'), trash: t('Корзина', 'Bin')}
  const tone: Record<ListingState, string> = {live: 'bg-confirmed/10 text-confirmed', review: 'bg-ochre-50 text-ochre', off: 'bg-mist text-muted', trash: 'bg-mist text-muted'}
  const gapName: Record<ListingGap, string> = {photo: t('Нет фото', 'No photo'), russian: t('Нет русского названия', 'No Russian title'), price: t('Нет цены', 'No price'),
    agreement: t('Нет договора', 'No agreement'), calendar: t('Нет календаря', 'No calendar')}
  const unit = {night: '/' + t('ночь', 'night'), month: '/' + t('мес', 'mo'), day: '/' + t('день', 'day'), sale: '', service: ''}
  const rent = (row: DeskRow) => {
    if (row.collection !== 'site' || !row.unit || !stock) return ''
    const p = stayPrice(stock, row.id, today)
    return isPriced(p) && 'satang' in p ? baht(p.satang) + (p.kind === 'night' ? unit.night : unit.month) : ''
  }
  const price = (row: DeskRow) => row.collection !== 'site' ? row.prices.slice(0, 2).map(([amount, u]) => formatPrice(amount) + unit[u]).join(' · ')
    : row.priceThb === null ? rent(row) || (row.directory ? t('Комплекс в справочнике', 'Project in the directory') : t('Цена по запросу', 'Price on request'))
    : [rent(row), (row.priceUnit ? t('от', 'from') + ' ' : '') + thb(row.priceThb) + (row.priceUnit ? unit.night : '')].filter(Boolean).join(' · ')
  const close = () => menu.current?.close()

  function explain(error: unknown) {
    const code = error instanceof Error ? error.message : ''
    if (code === 'stale') return t('Объявление уже изменилось. Список обновлён, проверьте его и повторите.', 'The listing has changed. The list is updated, please check it and try again.')
    if (code === 'inactive') return t('Раздел каталога выключен. Включите его в «Разделы каталога», затем опубликуйте объявление.', 'The catalogue section is off. Turn it on in Catalogue sections, then publish the listing.')
    if (code === 'active_orders') return t('Удалить нельзя: незавершённых заказов', 'Cannot be removed: unfinished orders') + ' · ' + (error as {active?: number}).active + '. ' +
      t('Снимите объявление с витрины, заказы сохранятся.', 'Withdraw the listing instead; the orders stay.')
    if (code === 'project') return t('Проект с корпусами или лотами копировать нельзя: у копии появились бы чужие лоты и сделки.', 'A development with buildings or sale units cannot be copied: the copy would repeat real units and deals.')
    if (code === 'rate') return t('Цена записана в нестандартном виде. Измените её в кабинете поставщика.', 'The price is stored in an unusual form. Change it in the supplier workspace.')
    if ((error as {code?: string})?.code === 'permission-denied') return t('База данных не приняла изменение. Проверьте фото, цену и статус партнёра.', 'The database rejected the change. Check the photo, price and partner status.')
    return t('Не удалось сохранить. Проверьте связь и повторите.', 'Not saved. Check the connection and try again.')
  }
  async function act(row: ListingRow, run: () => Promise<unknown>, done: string, removed = false) {
    if (busy) return
    setBusy(row.key)
    try {
      await run()
      notify(done, 'success')
    } catch (error) { notify(explain(error)) }
    finally {
      await Promise.all([refresh().catch(() => notify(t('Изменение могло сохраниться, но список не обновился. Перезагрузите страницу.', 'The change may be saved, but the list did not update. Reload the page.'))), removed ? loadTrash() : null])
      setBusy('')
    }
  }
  const open = (row: ListingRow) => row.collection === 'properties' ? editHome(row.id) : edit(row)
  const guestPage = (row: DeskRow) => window.open(listingLink(row, location.origin), '_blank', 'noopener')
  // The site's own offers are edited where their data lives: card texts and asking prices here, dates in the calendar.
  const placesLabel = t('Места в отеле', 'Hotel places')
  const siteActions = (row: SiteRow): [label: string, run: () => void][] => [
    ...(row.editId ? [[t('Изменить карточку', 'Edit card'), () => openCard({id: row.editId!, title: name(row)})] as [string, () => void]] : []),
    ...(row.calendar ? [[t('Цены и календарь', 'Prices and calendar'), () => calendar(row)] as [string, () => void]] : []),
    ...(row.query.project === resortId ? [[placesLabel, () => openHotel({id: resortId, title: 'Layantara Villa Resort', amenities: []})] as [string, () => void]] : []),
    ...(row.saleId ? [[t('Цена продажи', 'Sale price'), () => openCard({id: row.saleId!, title: name(row)})] as [string, () => void]] : []),
    ...(row.directory ? [[t('Показ в справочнике', 'Directory visibility'), () => window.open('/?tab=investments&inv=directory&dest=' + destination, '_blank', 'noopener')] as [string, () => void]] : []),
  ]
  async function publish(row: ListingRow, live: boolean) {
    close()
    if (!await askConfirm((live ? t('Показать объявление гостям?', 'Show this listing to guests?') : t('Снять объявление с витрины? Заказы и переписка сохранятся.', 'Withdraw this listing? Orders and messages stay.')) + '\n' + name(row) +
      (live && row.gaps.length ? '\n' + t('Гость увидит карточку с пробелами: ', 'Guests will see an incomplete card: ') + row.gaps.map(gap => gapName[gap].toLowerCase()).join(', ') + '.' : ''))) return
    await act(row, () => setListingLive(db, row, live), live ? t('Объявление на витрине.', 'The listing is on sale.') : t('Объявление снято.', 'The listing is withdrawn.'))
  }
  async function remove(row: ListingRow) {
    close()
    if (!await askConfirm(t('Переместить в корзину? Гости перестанут видеть объявление. Вернуть его можно в любое время.', 'Move to the bin? Guests will no longer see the listing. You can restore it at any time.') + '\n' + name(row))) return
    await act(row, () => trashListing(row), t('Объявление в корзине.', 'The listing is in the bin.'), true)
  }
  async function share(row: DeskRow) {
    close()
    const url = listingLink(row, location.origin)
    try {
      if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({title: name(row), url})
      else { await navigator.clipboard.writeText(url); notify(t('Ссылка скопирована.', 'Link copied.'), 'success') }
    } catch (error) { if ((error as Error)?.name !== 'AbortError') notify(t('Скопируйте ссылку вручную:', 'Copy the link by hand:') + ' ' + url) }
  }
  const photo = (row: DeskRow, size: string) => row.image ? <img src={row.image} alt="" loading="lazy" className={size + ' shrink-0 rounded-ctl bg-mist object-cover'}/>
    : <span className={size + ' grid shrink-0 place-items-center rounded-ctl bg-mist text-muted'}><ImageIcon className="size-6" aria-hidden/></span>
  const badges = (row: DeskRow) => <>
    <span className={'rounded-full px-2.5 py-0.5 text-xs font-semibold ' + tone[row.state]}>{stateName[row.state]}</span>
    {row.gaps.map(gap => <span key={gap} className="rounded-full bg-ochre-50 px-2.5 py-0.5 text-xs font-medium text-ochre">{gapName[gap]}</span>)}
  </>
  const action = 'flex min-h-12 w-full items-center gap-3 rounded-ctl px-3 text-left text-base disabled:opacity-50'
  const sheet = 'm-0 mt-auto w-full max-w-none max-h-[88dvh] overflow-y-auto overscroll-contain rounded-t-sheet bg-white p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] text-ink backdrop:bg-ink/45 sm:m-auto sm:max-w-md sm:rounded-sheet'
  const head = (label: string, shut: () => void) => <div className="mb-2 flex items-start gap-2">
    <strong className="min-w-0 flex-1 break-words pt-2.5 text-lg">{label}</strong>
    <button type="button" onClick={shut} aria-label={t('Закрыть', 'Close')} className="grid size-11 shrink-0 place-items-center text-muted"><X className="size-5" aria-hidden/></button>
  </div>

  return <section data-listing-desk className="min-w-0 space-y-4">
    <div className="flex gap-2">
      <input type="search" value={text} onChange={e => setText(e.target.value)} aria-label={t('Поиск объявлений', 'Search listings')} placeholder={t('Название, район, поставщик', 'Name, area, supplier')}
        className="min-h-11 min-w-0 flex-1 rounded-ctl border border-line bg-white px-3 text-base"/>
      <button type="button" onClick={() => adder.current?.showModal()} aria-haspopup="dialog" className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-ctl bg-brand px-4 font-semibold text-white"><Plus className="size-5" aria-hidden/>{t('Добавить', 'Add')}</button>
    </div>
    {(destination==='phuket'||destination==='bali')&&<EditorialListings dest={destination} query={text}/>}
    <ListingPriceBatch rows={shown} refresh={refresh}/>
    <div role="group" aria-label={t('Показать', 'Show')} className="flex flex-wrap gap-2">
      {views.map(([id, label]) => ({id, label, count: filterListings(rows, {text, group, state: id}, source).length}))
        // Empty side views only take room.
        .filter(v => v.count || v.id === state || !['off', 'trash'].includes(v.id)).map(({id, label, count}) => <button key={id} type="button" aria-pressed={state === id} onClick={() => setState(id)}
        className={chip + (state === id ? 'border-brand bg-brand text-white' : 'border-line text-ink')}>{label} · <span className="tabular-nums">{count}</span></button>)}
      <select aria-label={t('Раздел', 'Section')} value={group} onChange={e => setGroup(e.target.value as ListingGroup | '')}
        className={chip + 'max-w-full bg-white ' + (group ? 'border-brand text-brand' : 'border-line text-ink')}>
        {groups.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </select>
    </div>
    {trashDown && <p role="alert" className="rounded-ctl bg-ochre-50 p-3 text-sm">{t('Корзина не загрузилась: удалённые объявления показаны среди снятых.', 'The bin did not load: removed listings appear among withdrawn ones.')}{' '}
      <button type="button" className="min-h-11 font-semibold text-brand underline" onClick={() => void loadTrash()}>{t('Повторить', 'Retry')}</button></p>}
    {editsDown && <p role="alert" className="rounded-ctl bg-ochre-50 p-3 text-sm">{t('Правки карточек сайта не загрузились: показаны исходные тексты и цены.', 'Changes to site cards did not load: original texts and prices are shown.')}{' '}
      <button type="button" className="min-h-11 font-semibold text-brand underline" onClick={() => void loadEdits()}>{t('Повторить', 'Retry')}</button></p>}
    {catalog === 'error' ? <p role="alert" className="rounded-ctl bg-ochre-50 p-3 text-sm">{t('База объявлений не загрузилась. Это не значит, что она пуста.', 'The listing database did not load. That does not mean it is empty.')}{' '}
        <button type="button" className="min-h-11 font-semibold text-brand underline" onClick={() => void refresh().catch(() => {})}>{t('Повторить', 'Retry')}</button></p>
      : catalog === 'loading' && <p role="status" className="text-sm text-muted">{t('Загружаем базу объявлений…', 'Loading the listing database…')}</p>}
    {!shown.length && catalog !== 'loading' && <p role="status" className="rounded-card border border-dashed border-line p-6 text-center text-muted">{rows.length ? t('Ничего не найдено. Измените запрос или фильтр.', 'Nothing found. Change the search or filter.') : catalog === 'error' ? t('Список появится, когда база ответит.', 'The list will appear once the database responds.') : t('Объявлений пока нет. Нажмите «Добавить».', 'No listings yet. Choose Add.')}</p>}
    <ul className="divide-y divide-line-soft rounded-card border border-line">
      {shown.slice(0, limit).map(row => <li key={row.key} data-record={row.id} data-state={row.state} aria-busy={busy === row.key} className={busy === row.key ? 'opacity-60' : ''}>
        <button type="button" disabled={!!busy} onClick={() => pick(row.key)} aria-haspopup="dialog" className="flex w-full items-start gap-3 p-3 text-left hover:bg-mist">
          {photo(row, 'size-16')}
          <span className="min-w-0 flex-1 lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)] lg:items-center lg:gap-4">
            <span className="block min-w-0">
              <span className="block break-words font-semibold text-ink">{name(row)}</span>
              <span className="block break-words text-sm text-muted">{[areaLabel(row.area, t), row.groups.map(g => groups.find(([id]) => id === g)![1]).join(', '), source(row)].filter(Boolean).join(' · ')}</span>
            </span>
            <span className="block break-words font-semibold tabular-nums">{price(row)}</span>
            <span className="mt-1 flex flex-wrap gap-1.5 lg:mt-0 lg:justify-end">{badges(row)}</span>
          </span>
          <ChevronRight className="mt-6 size-4 shrink-0 text-muted" aria-hidden/>
        </button>
      </li>)}
    </ul>
    {shown.length > 0 && <p role="status" className="text-center text-sm tabular-nums text-muted">{t('Показано', 'Showing')} {Math.min(limit, shown.length)} {t('из', 'of')} {shown.length}</p>}
    {shown.length > limit && <button type="button" onClick={() => setLimit(limit + page)} className="min-h-11 w-full rounded-ctl border border-line font-semibold text-brand">{t('Показать ещё', 'Show more')}</button>}

    {catalog !== 'loading' && catalog !== 'error' && <p data-listing-sources className="text-sm text-muted">
      {t('Из базы', 'From the database')}: <b className="tabular-nums text-ink">{stored.filter(r => r.state !== 'trash').length}</b> · {t('Карточки сайта', 'Site cards')}: <b className="tabular-nums text-ink">{site.length}</b></p>}
    {destination === 'phuket' && editsReady && !editsDown && editableIds.length > 0 &&
      <div className="rounded-card border border-line p-3 flex flex-wrap items-center gap-3">
        <p className="flex-1 text-sm text-muted">
          {t('Карточки с записями в базе', 'Site cards with database records')}: <b className="text-ink tabular-nums">{savedCount} / {editableIds.length}</b>
          {unsupportedIds.length > 0 && <> · {t('Требуют ручной проверки', 'Need manual review')}: {unsupportedIds.length}</>}
        </p>
        {missingIds.length > 0 && <button type="button" disabled={!!busy || !uid} onClick={() => void createSiteRecords()}
          className="min-h-11 rounded-ctl border border-line px-3 font-semibold text-brand disabled:opacity-50">
          {busy === 'site-records' ? t('Сохраняем…', 'Saving…') : t('Создать записи существующих карточек', 'Create existing card records')} · {missingIds.length}
        </button>}
      </div>}

    <dialog ref={menu} onClose={() => pick('')} onClick={e => { if (e.target === e.currentTarget) close() }} aria-label={t('Объект', 'Listing')} data-listing-window className={sheet + ' sm:!max-w-2xl'}>
      {picked && <>
        {head(name(picked), close)}
        <div className="flex items-start gap-3">
          {photo(picked, 'size-24 sm:size-32')}
          <div className="min-w-0 flex-1 space-y-1.5">
            <p className="break-words font-semibold tabular-nums">{price(picked)}</p>
            <p className="break-words text-sm text-muted">{[areaLabel(picked.area, t), 'doc' in picked && 'propertyCode' in picked.doc ? picked.doc.propertyCode : ''].filter(Boolean).join(' · ')}</p>
            <p className="break-words text-sm text-muted">{t('Поставщик', 'Supplier')}: {source(picked) || t('без договора', 'no agreement')}</p>
            <p className="flex flex-wrap gap-1.5">{badges(picked)}</p>
          </div>
        </div>
        <Requests rows={requests(picked)} close={close}/>
        {picked.collection !== 'site' && ['stays', 'properties', 'charters', 'investmentProperties'].includes(picked.collection) &&
          <div className="border-t border-line-soft py-3"><WorkMode key={picked.key} source={picked.collection} id={picked.id} title={name(picked)} destination={destination} uid={uid}/></div>}
        <div className="border-t border-line-soft pt-2">
        {picked.collection === 'site' ? <>
          {siteActions(picked).map(([label, run]) => <button key={label} type="button" className={action} onClick={() => { close(); run() }}><Pencil className="size-5 text-brand" aria-hidden/>{label}</button>)}
          <button type="button" className={action} onClick={() => { close(); guestPage(picked) }}><ExternalLink className="size-5 text-brand" aria-hidden/>{t('Открыть на сайте', 'Open on the site')}</button>
          {picked.state === 'live' && <button type="button" className={action} onClick={() => void share(picked)}><Link2 className="size-5 text-brand" aria-hidden/>{t('Отправить ссылку гостю', 'Send a link to a guest')}</button>}
        </> : picked.state === 'trash' ? <button type="button" className={action} onClick={() => { close(); void act(picked, () => restoreListing(picked), t('Объявление возвращено в «Снято».', 'The listing is back among withdrawn ones.'), true) }}><RotateCcw className="size-5 text-brand" aria-hidden/>{t('Вернуть из корзины', 'Restore from the bin')}</button> : <>
          <button type="button" className={action} onClick={() => { close(); open(picked) }}><Pencil className="size-5 text-brand" aria-hidden/>{t('Изменить', 'Edit')}</button>
          {picked.collection === 'properties' && isHotel(picked.doc as PropertyComplex) && <button type="button" className={action} onClick={() => { const home = picked.doc as PropertyComplex; close(); openHotel({id: picked.id, title: name(picked), amenities: home.amenities ?? []}) }}><UtensilsCrossed className="size-5 text-brand" aria-hidden/>{placesLabel}</button>}
          {(picked.groups.some(g => g !== 'sale')) && <button type="button" className={action} onClick={() => { close(); calendar(picked) }}><CalendarDays className="size-5 text-brand" aria-hidden/>{t('Цены и свободные даты', 'Prices and availability')}</button>}
          <button type="button" className={action} onClick={() => { close(); void act(picked, () => copyListing(picked, crypto.randomUUID()), t('Копия создана в «Снято». Проверьте её и опубликуйте.', 'A copy is in Withdrawn. Check it, then publish.')) }}><Copy className="size-5 text-brand" aria-hidden/>{t('Сделать копию', 'Make a copy')}</button>
          {picked.state === 'live' && <button type="button" className={action} onClick={() => void share(picked)}><Link2 className="size-5 text-brand" aria-hidden/>{t('Отправить ссылку гостю', 'Send a link to a guest')}</button>}
          {picked.state !== 'live' && <button type="button" className={action} onClick={() => void publish(picked, true)}><Eye className="size-5 text-brand" aria-hidden/>{t('Опубликовать', 'Publish')}</button>}
          {picked.state !== 'off' && <button type="button" className={action} onClick={() => void publish(picked, false)}><EyeOff className="size-5 text-brand" aria-hidden/>{picked.state === 'review' ? t('Отклонить', 'Decline') : t('Снять с витрины', 'Withdraw')}</button>}
          <button type="button" className={action + ' text-danger'} onClick={() => void remove(picked)}><Trash2 className="size-5" aria-hidden/>{t('Удалить', 'Remove')}</button>
        </>}
        </div>
      </>}
    </dialog>

    <dialog ref={adder} onClick={e => { if (e.target === e.currentTarget) adder.current?.close() }} aria-label={t('Новое объявление', 'New listing')} className={sheet}>
      {head(t('Новое объявление', 'New listing'), () => adder.current?.close())}
      {add.map(o => <button key={o.label} type="button" className={action + ' py-2'} onClick={() => { adder.current?.close(); o.run() }}>
        <span><span className="block font-semibold">{o.label}</span><span className="block text-sm text-muted">{o.hint}</span></span>
      </button>)}
    </dialog>

    <dialog ref={editor} onClose={() => edit(undefined)} aria-label={t('Правка объявления', 'Edit listing')} className={sheet + ' sm:max-w-lg'}>
      {editing && editing.collection !== 'properties' && <Editor key={editing.key} row={editing} explain={explain} head={head} shut={() => editor.current?.close()}
        saved={async () => {
          editor.current?.close()
          notify(t('Правки сохранены.', 'Changes saved.'), 'success')
          await refresh().catch(() => {})
        }}/>}
    </dialog>

    <dialog ref={hotelEditor} onClose={() => openHotel(undefined)} aria-label={placesLabel} className={sheet + ' sm:!max-w-2xl'}>
      {hotel && <>
        {head(placesLabel + ' · ' + hotel.title, () => hotelEditor.current?.close())}
        <HotelCardEditor key={hotel.id} id={hotel.id} amenities={hotel.amenities} saved={() => { hotelEditor.current?.close(); notify(t('Карточка отеля сохранена.', 'Hotel card saved.'), 'success') }}/>
      </>}
    </dialog>

    <dialog ref={cardEditor} onClose={() => openCard(undefined)} aria-label={t('Правка карточки сайта', 'Edit site card')} className={sheet + ' sm:max-w-lg'}>
      {card && <>
        {head(card.title, () => cardEditor.current?.close())}
        <SiteCardEditor key={card.id} id={card.id} currentUid={uid} saved={next => { setEdits(next); setEditsDown(false); cardEditor.current?.close(); notify(t('Правки сохранены.', 'Changes saved.'), 'success') }}/>
      </>}
    </dialog>
  </section>
}

function Editor({row, explain, head, shut, saved}: {
  key?: string
  row: ListingRow
  explain: (error: unknown) => string
  head: (label: string, shut: () => void) => ReactNode
  shut: () => void
  saved: () => Promise<void>
}) {
  const {t} = useLanguage()
  const fields = editFields[row.collection as Exclude<ListingRow['collection'], 'properties'>]
  const source = row.doc as unknown as Record<string, unknown>
  const [values, set] = useState<Record<string, string>>(() => Object.fromEntries(fields.map(f => [f.key, String(source[f.key] ?? '')])))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const labels: Record<string, string> = {
    title: t('Название на английском', 'Title in English'), titleRu: t('Название на русском', 'Title in Russian'),
    description: t('Описание на английском', 'Description in English'), descriptionRu: t('Описание на русском', 'Description in Russian'),
    image: t('Ссылка на фото (https)', 'Photo link (https)'), pricePerNight: t('Цена за ночь, USD', 'Price per night, USD'), pricePerMonth: t('Цена за месяц, USD', 'Price per month, USD'),
    purchasePrice: t('Цена продажи, USD', 'Sale price, USD'), pricePerDay: t('Цена за день, USD', 'Price per day, USD'), pricePerWeek: t('Цена за неделю, USD', 'Price per week, USD'), priceAmount: t('Цена, USD', 'Price, USD'),
  }
  async function save(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true); setError('')
    try { await editListing(db, row, values) }
    catch (e) {
      const code = e instanceof Error ? e.message : '', field = fields.find(f => 'invalid:' + f.key === code)
      setBusy(false)
      setError(code === 'unchanged' ? t('Вы ничего не изменили.', 'You have not changed anything.') : field ? t('Проверьте поле:', 'Check this field:') + ' ' + labels[field.label] : explain(e))
      return
    }
    await saved()
  }
  const input = 'mt-1 block w-full rounded-ctl border border-line bg-white px-3 py-2 text-base'
  return <form onSubmit={save}>
    {head(t('Правка объявления', 'Edit listing'), shut)}
    {row.state === 'live' && <p className="mb-3 rounded-ctl bg-mist p-3 text-sm text-muted">{t('Гости увидят правки сразу. Цена в принятых заказах не изменится.', 'Guests will see the changes at once. Prices in accepted orders stay the same.')}</p>}
    <fieldset disabled={busy} className="grid gap-3">
      {fields.map(f => <label key={f.key} className="block text-sm font-medium">{labels[f.label]}
        {f.kind === 'text' || f.kind === 'textRu'
          ? <textarea rows={4} maxLength={f.max} value={values[f.key]} onChange={e => set({...values, [f.key]: e.target.value})} className={input}/>
          : <input type={f.kind === 'photo' ? 'url' : 'text'} inputMode={f.kind === 'price' ? 'numeric' : undefined} maxLength={f.kind === 'price' ? 12 : f.max} value={values[f.key]} onChange={e => set({...values, [f.key]: e.target.value})} className={input + ' min-h-11'}/>}
      </label>)}
    </fieldset>
    {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
    <button type="submit" disabled={busy} className="mt-4 min-h-12 w-full rounded-ctl bg-brand font-semibold text-white disabled:opacity-50">{busy ? t('Сохраняем…', 'Saving…') : t('Сохранить', 'Save')}</button>
  </form>
}

/** Guests' requests about the open listing: the three that need an answer first, the rest on demand. */
function Requests({rows, close}: {rows: (ListingRequest & {go: () => void})[], close: () => void}) {
  const {t} = useLanguage()
  const [all, showAll] = useState(false)
  const kind = {enquiry: t('Вопрос', 'Question'), booking: t('Бронь', 'Booking'), purchase: t('Покупка', 'Purchase')}
  const waiting = rows.filter(r => r.open).length
  return <section className="mt-3 border-t border-line-soft py-3">
    <h3 className="font-semibold">{t('Заявки', 'Requests')} · <span className="tabular-nums">{rows.length}</span>{waiting > 0 && <span className="font-normal text-muted"> · {t('в работе', 'open')} {waiting}</span>}</h3>
    {rows.slice(0, all ? undefined : 3).map(r => <button key={r.kind + r.id} type="button" onClick={() => { close(); r.go() }} className="flex min-h-11 w-full items-center gap-2 text-left text-sm">
      <span className="min-w-0 flex-1 break-words"><b className="font-semibold">{kind[r.kind]}</b> · {[r.client, r.dates].filter(Boolean).join(' · ')}</span>
      <span className={r.open ? 'text-ochre' : 'text-muted'}>{r.open ? t('в работе', 'open') : t('закрыто', 'closed')}</span>
      <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden/>
    </button>)}
    {rows.length > 3 && !all && <button type="button" onClick={() => showAll(true)} className="min-h-11 font-semibold text-brand underline">{t('Показать все', 'Show all')}</button>}
  </section>
}
