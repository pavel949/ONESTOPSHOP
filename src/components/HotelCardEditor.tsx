import {useEffect, useState, type FormEvent} from 'react'
import {Trash2} from 'lucide-react'
import {useLanguage} from '../i18n'
import {bookable, defaultHotelCard, largestSeating, limits, newDesk, newPlace, openRules, parseHotelCard, placeKind, placeKinds, propertyFacts, seatings, strengthOptions, suggestedKinds,
  type BookingRules, type HotelCard, type HotelPlace, type PlaceAction, type PlaceDesk, type PlaceKind, type Treatment} from '../domain/hotelCard'
import {loadHotelCard, saveHotelCard} from '../services/hotelCard'
import {uploadFile, validateUpload} from '../services/uploads'

const field = 'mt-1 block min-h-11 w-full min-w-0 rounded-ctl border border-line bg-white px-3 py-2 text-base'
const add = 'min-h-11 rounded-ctl border border-line bg-white px-3 text-sm font-semibold text-brand disabled:opacity-50'

export default function HotelCardEditor({id, amenities, saved}: {key?: string, id: string, amenities: string[], saved: () => void}) {
  const {t, lang} = useLanguage()
  const [card, setCard] = useState<HotelCard>()
  const [version, setVersion] = useState(0)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [open, setOpen] = useState('')
  const load = () => {
    setFailed(false)
    loadHotelCard(id).then(r => { setCard(r.card ?? defaultHotelCard(id)); setVersion(r.version) }).catch(() => setFailed(true))
  }
  useEffect(load, [id])
  if (failed) return <p role="alert" className="rounded-ctl bg-ochre-50 p-3 text-sm">{t('Карточка отеля не загрузилась.', 'The hotel card did not load.')}{' '}
    <button type="button" className="min-h-11 font-semibold text-brand underline" onClick={load}>{t('Повторить', 'Retry')}</button></p>
  if (!card) return <p role="status" className="p-3 text-muted">{t('Загружаем…', 'Loading…')}</p>

  const facts = strengthOptions(card, propertyFacts(id, amenities))
  const actionName: Record<PlaceAction, string> = {table: t('Запросить стол', 'Request a table'), event: t('Запросить мероприятие', 'Request an event'), time: t('Запросить время', 'Request a time'),
    included: t('Пользоваться, входит в проживание', 'Use it, included in the stay'), paid: t('Пользоваться за отдельную плату', 'Use it for an extra charge'), none: t('Просто прийти', 'Just walk in')}
  const change = (index: number, patch: Partial<HotelPlace>) => setCard({...card, places: card.places.map((p, i) => i === index ? {...p, ...patch} : p)})
  const create = (kind: PlaceKind) => {
    const place = newPlace(crypto.randomUUID(), kind)
    setCard({...card, places: [...card.places, place]}); setOpen(place.id)
  }
  function explain(code: string) {
    const [what, index] = code.split(':'), place = card!.places[Number(index)]
    if (what === 'stale') return t('Карточку уже изменили в другом окне. Скопируйте свои правки и откройте её заново.', 'The card was changed in another window. Copy your edits and open it again.')
    if (index === undefined || !place) return t('Не удалось сохранить. Проверьте связь и повторите.', 'Not saved. Check the connection and try again.')
    setOpen(place.id)
    const reason: Record<string, string> = {name: t('укажите название', 'add a name'), photo: t('проверьте ссылку на фото', 'check the photo link'),
      seats: t('вместимость должна быть целым числом от 1 до 5000', 'capacity must be a whole number from 1 to 5000'), area: t('проверьте площадь', 'check the area'),
      booking: t('укажите, с какого и до какого часа принимаете запросы', 'set the hours for requests'), step: t('выберите шаг времени', 'choose the time step'), notice: t('срок должен быть от 0 до 168 часов', 'the notice must be 0 to 168 hours'),
      max: t('число гостей должно быть от 1 до 100', 'the number of guests must be 1 to 100'), treatments: t('у каждой процедуры должно быть название', 'every treatment needs a name'), minutes: t('длительность процедуры: от 5 до 720 минут', 'a treatment takes 5 to 720 minutes'),
      thb: t('цена должна быть целым числом', 'the price must be a whole number'), whatsapp: t('проверьте номер WhatsApp, нужен код страны', 'check the WhatsApp number, with the country code')}
    return (place.name || place.nameEn || t(placeKind(place.kind).ru, placeKind(place.kind).en)) + ': ' + (reason[what] ?? t('проверьте поля', 'check the fields'))
  }
  async function save(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy('save'); setError('')
    try {
      await saveHotelCard(id, parseHotelCard({...card, strengths: card!.strengths.filter(s => facts.some(f => f.id === s))}), version)
      saved()
    } catch (e) { setError(explain((e as Error).message)) }
    finally { setBusy('') }
  }
  async function upload(index: number, file?: File) {
    if (!file) return
    const problem = validateUpload('listing', file, lang === 'ru'), place = card!.places[index].id
    if (problem) return setError(problem)
    setBusy(place); setError('')
    try {
      const {downloadUrl} = await uploadFile('listing', id, file)
      // Fields may have been edited, or places removed, while the photo was travelling.
      setCard(now => now && {...now, places: now.places.map(p => p.id === place ? {...p, photo: downloadUrl} : p)})
    } catch { setError(t('Фото не загрузилось. Повторите.', 'The photo did not upload. Try again.')) }
    finally { setBusy('') }
  }
  const number = (raw: string) => raw === '' ? undefined : Number(raw)
  const where = (p: HotelPlace) => p.kind === 'hall'
    ? largestSeating(p) ? t('На странице отеля, раздел «Мероприятия»', 'On the hotel page, under Events') : t('Укажите вместимость: без неё гость не поймёт, подходит ли зал', 'Add capacity: without it guests cannot tell if the space fits')
    : t('На странице отеля, раздел «Отель»', 'On the hotel page, under Hotel')
  const suggested = suggestedKinds(amenities, card.places)

  return <form onSubmit={save} data-hotel-card className="space-y-5">
    <p className="text-sm text-muted">{t('Рестораны, залы и услуги появятся на странице отеля. Пустые разделы гости не увидят.', 'Restaurants, event spaces and services appear on the hotel page. Guests never see empty sections.')}</p>
    {!!suggested.length && <div className="space-y-2 rounded-ctl bg-mist p-3">
      <p className="text-sm">{t('Есть в удобствах объекта. Добавить с часами и фото?', 'Listed in the amenities. Add with hours and a photo?')}</p>
      <div className="flex flex-wrap gap-2">{suggested.map(kind => <button key={kind} type="button" className={add} onClick={() => create(kind)}>+ {t(placeKind(kind).ru, placeKind(kind).en)}</button>)}</div>
    </div>}
    <ul className="space-y-3">
      {card.places.map((p, i) => <li key={p.id} data-place className="rounded-card border border-line">
        <button type="button" aria-expanded={open === p.id} onClick={() => setOpen(open === p.id ? '' : p.id)} className="flex min-h-14 w-full items-center gap-3 p-3 text-left">
          {p.photo && <img src={p.photo} alt="" className="size-12 shrink-0 rounded-ctl bg-mist object-cover"/>}
          <span className="min-w-0 flex-1"><span className="block break-words font-semibold">{(lang === 'ru' ? p.name || p.nameEn : p.nameEn || p.name) || t('Новое место', 'New place')}</span>
            <span className={'block text-sm ' + (p.kind === 'hall' && !largestSeating(p) ? 'text-ochre' : 'text-muted')}>{t(placeKind(p.kind).ru, placeKind(p.kind).en)} · {where(p)}</span></span>
        </button>
        {open === p.id && <fieldset disabled={!!busy} className="grid gap-3 border-t border-line p-3 sm:grid-cols-2">
          <label className="text-sm font-medium">{t('Название на русском', 'Name in Russian')}<input className={field} maxLength={limits.name} value={p.name} onChange={e => change(i, {name: e.target.value})}/></label>
          <label className="text-sm font-medium">{t('Название на английском', 'Name in English')}<input className={field} maxLength={limits.name} value={p.nameEn} onChange={e => change(i, {nameEn: e.target.value})}/></label>
          <label className="text-sm font-medium">{t('Описание на русском', 'Description in Russian')}<textarea rows={3} className={field} maxLength={limits.about} value={p.about} onChange={e => change(i, {about: e.target.value})}/></label>
          <label className="text-sm font-medium">{t('Описание на английском', 'Description in English')}<textarea rows={3} className={field} maxLength={limits.about} value={p.aboutEn} onChange={e => change(i, {aboutEn: e.target.value})}/></label>
          {p.kind !== 'hall' && <>
            <label className="text-sm font-medium">{t('Часы работы', 'Opening hours')}<input className={field} maxLength={limits.hours} placeholder="7:00–22:00" value={p.hours} onChange={e => change(i, {hours: e.target.value})}/></label>
            <label className="text-sm font-medium">{t('Что может гость', 'What a guest can do')}<select className={field} value={p.action} onChange={e => change(i, {action: e.target.value as PlaceAction})}>
              {placeKind(p.kind).actions.map(a => <option key={a} value={a}>{actionName[a]}</option>)}</select></label>
            <label className="flex min-h-11 items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" className="size-5 accent-brand" checked={p.outsiders} onChange={e => change(i, {outsiders: e.target.checked})}/>{t('Открыто и для тех, кто не живёт в отеле', 'Also open to people not staying at the hotel')}</label>
          </>}
          {p.kind === 'hall' && <div className="space-y-2 sm:col-span-2">
            <p className="text-sm font-medium">{t('Сколько человек вмещает', 'How many people it seats')}</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {seatings.map(s => <label key={s.id} className="text-sm">{t(s.ru, s.en)}<input type="number" min={1} max={5000} step={1} inputMode="numeric" className={field} value={p.seats[s.id] ?? ''} onChange={e => change(i, {seats: {...p.seats, [s.id]: number(e.target.value)}})}/></label>)}
              <label className="text-sm">{t('Площадь, м²', 'Area, m²')}<input type="number" min={1} step="any" inputMode="decimal" className={field} value={p.areaSqm ?? ''} onChange={e => change(i, {areaSqm: number(e.target.value) ?? null})}/></label>
            </div>
          </div>}
          {bookable(p) && <Requests place={p} change={patch => change(i, patch)}/>}
          <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
            <label className={add + ' inline-flex cursor-pointer items-center'}>{busy === p.id ? t('Загружаем фото…', 'Uploading…') : p.photo ? t('Заменить фото', 'Replace photo') : t('Добавить фото', 'Add photo')}
              <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={e => { void upload(i, e.target.files?.[0]); e.target.value = '' }}/></label>
            {p.photo && <button type="button" className={add} onClick={() => change(i, {photo: ''})}>{t('Убрать фото', 'Remove photo')}</button>}
            <button type="button" className="ml-auto inline-flex min-h-11 items-center gap-1.5 px-2 text-sm font-semibold text-danger"
              onClick={() => setCard({places: card.places.filter(x => x.id !== p.id), strengths: card.strengths.filter(s => s !== 'place:' + p.id)})}><Trash2 className="size-4" aria-hidden/>{t('Удалить место', 'Remove place')}</button>
          </div>
        </fieldset>}
      </li>)}
    </ul>
    <div role="group" aria-label={t('Добавить место', 'Add a place')} className="flex flex-wrap gap-2">
      {placeKinds.map(k => <button key={k.id} type="button" disabled={!!busy || card.places.length >= limits.places} className={add} onClick={() => create(k.id)}>+ {t(k.ru, k.en)}</button>)}
    </div>
    {facts.length > 0 && <fieldset disabled={!!busy} className="space-y-1 rounded-card bg-mist p-3">
      <legend className="float-left mb-1 w-full font-semibold">{t('Сильные стороны, до трёх', 'Strengths, up to three')}</legend>
      <p className="clear-both text-sm text-muted">{t('Гость увидит их первыми. Выбрать можно только то, что заполнено.', 'Guests see them first. Only filled facts can be chosen.')}</p>
      {facts.map(f => { const on = card.strengths.includes(f.id)
        return <label key={f.id} className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" className="size-5 accent-brand" checked={on} disabled={!on && card.strengths.filter(s => facts.some(x => x.id === s)).length >= limits.strengths}
          onChange={() => setCard({...card, strengths: on ? card.strengths.filter(s => s !== f.id) : [...card.strengths, f.id]})}/>{t(f.ru, f.en)}</label> })}
    </fieldset>}
    {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    <button type="submit" disabled={!!busy} className="min-h-12 w-full rounded-ctl bg-brand font-semibold text-white disabled:opacity-50">{busy === 'save' ? t('Сохраняем…', 'Saving…') : t('Сохранить', 'Save')}</button>
  </form>
}

/** How the place takes requests: hours, treatments, and who answers. The private part never reaches a guest. */
function Requests({place: p, change}: {place: HotelPlace; change: (patch: Partial<HotelPlace>) => void}) {
  const {t} = useLanguage()
  const rules = p.booking ?? openRules, desk = p.desk ?? newDesk, treatments = p.treatments ?? [], timed = p.action !== 'event'
  const rule = (patch: Partial<BookingRules>) => change({booking: {...rules, ...patch}}), answer = (patch: Partial<PlaceDesk>) => change({desk: {...desk, ...patch}})
  const line = (i: number, patch: Partial<Treatment>) => change({treatments: treatments.map((x, j) => j === i ? {...x, ...patch} : x)})
  const number = (raw: string) => raw === '' ? 0 : Number(raw), label = 'text-sm font-medium', box = '@container space-y-3 rounded-card bg-mist p-3 sm:col-span-2'
  const tick = (title: string, about: string, checked: boolean, on: (value: boolean) => void) => <label className="flex min-h-11 items-start gap-3 py-1"><input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-brand" checked={checked} onChange={e => on(e.target.checked)}/>
    <span className="text-base">{title}<span className="block text-sm text-muted">{about}</span></span></label>
  return <>
    {timed && <div className={box}>
      <h4 className="text-card">{t('Как принимаем запросы', 'How requests are taken')}</h4>
      <div className="grid grid-cols-2 items-end gap-3 @md:grid-cols-3">
        <label className={label}>{t('Открыто с', 'Open from')}<input type="time" className={field} value={rules.from} onChange={e => rule({from: e.target.value})}/></label>
        <label className={label}>{t('до', 'until')}<input type="time" className={field} value={rules.to} onChange={e => rule({to: e.target.value})}/></label>
        <label className={label}>{t('Время через каждые', 'Times every')}<select className={field} value={rules.step} onChange={e => rule({step: Number(e.target.value)})}>{[15, 30, 60, 90, 120].map(x => <option key={x} value={x}>{x} {t('мин', 'min')}</option>)}</select></label>
        <label className={label}>{t('Не позже чем за, ч', 'Notice, hours')}<input type="number" min={0} max={168} inputMode="numeric" className={field} value={rules.notice} onChange={e => rule({notice: number(e.target.value)})}/></label>
        <label className={label}>{t('Гостей не больше', 'Guests at most')}<input type="number" min={1} max={100} inputMode="numeric" placeholder={t('без ограничения', 'no limit')} className={field} value={rules.max || ''} onChange={e => rule({max: number(e.target.value)})}/></label>
      </div>
      {!rules.from && <p className="text-sm text-ochre">{t('Пока часы не заданы, гость пишет время сам.', 'Until the hours are set, the guest types the time.')}</p>}
    </div>}
    {p.action === 'time' && <div className={box}>
      <h4 className="text-card">{t('Процедуры и цены', 'Treatments and prices')}</h4>
      <ul className="space-y-3">{treatments.map((x, i) => <li key={x.id} className="grid grid-cols-2 gap-2 items-end @lg:grid-cols-[1.4fr_1.4fr_5rem_7rem_2.75rem]">
        <label className={label + ' col-span-2 @lg:col-span-1'}><span className={i ? '@lg:sr-only' : ''}>{t('Процедура', 'Treatment')}</span><input className={field} maxLength={limits.name} value={x.name} onChange={e => line(i, {name: e.target.value})}/></label>
        <label className={label + ' col-span-2 @lg:col-span-1'}><span className={i ? '@lg:sr-only' : ''}>{t('На английском', 'In English')}</span><input className={field} maxLength={limits.name} value={x.nameEn} onChange={e => line(i, {nameEn: e.target.value})}/></label>
        <label className={label}><span className={i ? '@lg:sr-only' : ''}>{t('Минут', 'Minutes')}</span><input type="number" min={5} max={720} inputMode="numeric" className={field} value={x.minutes || ''} onChange={e => line(i, {minutes: number(e.target.value)})}/></label>
        <label className={label}><span className={i ? '@lg:sr-only' : ''}>{t('Цена, ฿', 'Price, ฿')}</span><input type="number" min={1} inputMode="numeric" placeholder={t('по запросу', 'on request')} className={field} value={x.thb ?? ''} onChange={e => line(i, {thb: e.target.value === '' ? null : Number(e.target.value)})}/></label>
        <button type="button" className="grid size-11 cursor-pointer place-items-center rounded-ctl text-muted hover:text-danger col-span-2 justify-self-end @lg:col-span-1" aria-label={t('Убрать процедуру', 'Remove treatment') + ' ' + (i + 1)} onClick={() => change({treatments: treatments.filter((_, j) => j !== i)})}><Trash2 className="size-5" aria-hidden/></button></li>)}</ul>
      <button type="button" className={add} disabled={treatments.length >= limits.treatments} onClick={() => change({treatments: [...treatments, {id: crypto.randomUUID(), name: '', nameEn: '', minutes: 60, thb: null}]})}>+ {t('Процедура', 'Treatment')}</button>
    </div>}
    <div className={box}>
      <h4 className="text-card">{t('Кто отвечает', 'Who answers')}</h4>
      <div className="grid items-end gap-3 @md:grid-cols-2">
        <label className={label}>{t('WhatsApp места, гость его не видит', 'WhatsApp of the place, hidden from guests')}<input type="tel" className={field} placeholder="+66" value={desk.whatsapp} onChange={e => answer({whatsapp: e.target.value})}/></label>
        <label className={label}>{t('Язык сообщений', 'Language of messages')}<select className={field} value={desk.lang} onChange={e => answer({lang: e.target.value as PlaceDesk['lang']})}><option value="en">{t('Английский', 'English')}</option><option value="th">{t('Тайский', 'Thai')}</option><option value="ru">{t('Русский', 'Russian')}</option></select></label>
      </div>
      {tick(t('Место отвечает само по ссылке', 'The place answers by link'), t('Вам приходит готовый ответ, остаётся сообщить гостю.', 'You get a ready answer and only tell the guest.'), desk.answers, answers => answer({answers}))}
      {p.outsiders && timed && tick(t('Показывать в каталоге', 'Show in the catalogue'), t('Место появится среди ресторанов или спа, не только на странице отеля.', 'The place appears among restaurants or spas, not only on the hotel page.'), !!p.listed, listed => change({listed}))}
    </div>
  </>
}
