import {useLayoutEffect, useMemo, useRef, useState} from 'react'
import {CalendarDays, X} from 'lucide-react'
import {useLanguage} from '../i18n'
import {firstTaken, nightsBetween, pickDay, shiftDay} from '../domain/dateRange'

const at = (day: string) => new Date(day + 'T12:00:00Z')
const DAY = /^\d{4}-\d{2}-\d{2}$/

export type RangeKind = 'stay' | 'hire'
function useWords(kind: RangeKind) {
  const {t} = useLanguage()
  const count = (n: number) => {
    const form = n % 10 === 1 && n % 100 !== 11 ? 0 : n % 10 > 1 && n % 10 < 5 && (n % 100 < 10 || n % 100 > 20) ? 1 : 2
    return n + ' ' + (kind === 'stay' ? t(['ночь', 'ночи', 'ночей'][form], n === 1 ? 'night' : 'nights') : t(['сутки', 'суток', 'суток'][form], n === 1 ? 'day' : 'days'))
  }
  return kind === 'stay'
    ? {title: t('Заезд и выезд', 'Check-in and check-out'), from: t('Заезд', 'Check-in'), until: t('Выезд', 'Check-out'), next: t('Выберите день выезда', 'Choose the check-out day'), count}
    : {title: t('Получение и возврат', 'Pick-up and return'), from: t('Получение', 'Pick-up'), until: t('Возврат', 'Return'), next: t('Выберите день возврата', 'Choose the return day'), count}
}

/**
 * Both dates in one window: months one under another, taken nights struck out, one button that names the length.
 * Nothing changes on the page until that button is pressed.
 */
export function RangeDialog({kind = 'stay', from, until, min, max = 180, taken, clear, apply, close}: {
  kind?: RangeKind; from: string; until: string; min: string
  /** Longest period, in nights. */
  max?: number
  /** A night that is already booked. */
  taken?: (night: string) => boolean
  /** Without it the dates are required and cannot be removed. */
  clear?: () => void
  apply: (from: string, until: string) => void; close: () => void
}) {
  const {t, locale} = useLanguage()
  const words = useWords(kind)
  const dialog = useRef<HTMLDialogElement>(null)
  const start = DAY.test(from) && from >= min ? from : ''
  const [range, setRange] = useState({from: start, until: start && until > start ? until : ''})
  const [cursor, setCursor] = useState(start || min)
  const [shown, setShown] = useState(() => {
    const months = (day: string) => Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7))
    return Math.min(24, Math.max(6, months(until > min ? until : min) - months(min) + 3))
  })
  const last = shiftDay(min.slice(0, 7) + '-01', 0, shown)
  const months = useMemo(() => Array.from({length: shown}, (_, i) => shiftDay(min.slice(0, 7) + '-01', 0, i)), [min, shown])
  const format = (day: string, options: Intl.DateTimeFormatOptions) => at(day).toLocaleDateString(locale, {...options, timeZone: 'UTC', calendar: 'gregory'})
  const weekdays = Array.from({length: 7}, (_, i) => format('2024-01-0' + (i + 1), {weekday: 'short'}))
  const closing = range.from && !range.until
  // The day a booking starts can still be somebody's check-out day.
  const edge = closing ? firstTaken(range.from, max, taken) : ''
  const open = (day: string) => day >= min && (!taken?.(day) || day === edge)
  const nights = range.from && range.until ? nightsBetween(range.from, range.until) : 0

  useLayoutEffect(() => {
    const el = dialog.current!, back = document.activeElement
    const overflow = document.body.style.overflow
    el.showModal()
    document.body.style.overflow = 'hidden'
    const day = el.querySelector<HTMLButtonElement>('[data-cursor]')
    day?.closest('section')?.scrollIntoView({block: 'start'})
    day?.focus({preventScroll: true})
    return () => {
      el.close()
      document.body.style.overflow = overflow
      if (back instanceof HTMLElement && back.isConnected) back.focus({preventScroll: true})
    }
  }, [])
  function move(day: string) {
    const next = day < min ? min : day
    if (next >= last) setShown((n) => Math.min(24, n + 3))
    setCursor(next)
    requestAnimationFrame(() => dialog.current?.querySelector<HTMLButtonElement>('[data-cursor]')?.focus())
  }
  const box = (label: string, day: string, active: boolean) => <div className={'min-w-0 flex-1 rounded-ctl border bg-white px-3.5 py-2 ' + (active ? 'border-brand ring-1 ring-brand' : 'border-line')}>
    <span className="block text-xs text-muted">{label}</span>
    <strong className="block truncate text-base font-semibold text-ink">{day ? format(day, {weekday: 'short', day: 'numeric', month: 'long'}) : '—'}</strong>
  </div>

  return <dialog ref={dialog} className="range-panel" aria-label={words.title}
    onCancel={(e) => { e.preventDefault(); close() }} onClick={(e) => { if (e.target === dialog.current) close() }}
    onKeyDown={(e) => {
      if (e.key === 'Escape') { e.stopPropagation(); return }
      if (!(e.target as HTMLElement).dataset.day) return
      const step = ({ArrowRight: 1, ArrowLeft: -1, ArrowUp: -7, ArrowDown: 7} as Record<string, number>)[e.key]
      if (step) { e.preventDefault(); move(shiftDay(cursor, step)) }
      if (e.key === 'PageUp' || e.key === 'PageDown') { e.preventDefault(); move(shiftDay(cursor, 0, e.key === 'PageUp' ? -1 : 1)) }
    }}>
    <div className="flex h-full max-h-[inherit] flex-col">
      <header className="flex items-center justify-between border-b border-line py-1.5 pl-4 pr-2">
        <h2 className="text-panel">{words.title}</h2>
        <button type="button" onClick={close} aria-label={t('Закрыть', 'Close')} className="grid size-11 cursor-pointer place-items-center rounded-full text-ink hover:bg-mist"><X className="size-5" aria-hidden="true"/></button>
      </header>
      <div className="flex gap-2.5 px-4 pt-3">{box(words.from, range.from, !closing)}{box(words.until, range.until, !!closing)}</div>
      {taken && <p className="px-4 pt-2 text-sm text-muted">{t('Зачёркнутые дни заняты.', 'Struck-out days are taken.')}</p>}
      <div className="grid min-h-0 flex-1 content-start gap-x-8 gap-y-5 overflow-y-auto overscroll-contain px-4 py-4 sm:grid-cols-2">
        {months.map((first) => {
          const length = nightsBetween(first, shiftDay(first, 0, 1))
          return <section key={first} className="scroll-mt-1">
            <h3 className="mb-1.5 text-lg font-semibold text-ink first-letter:uppercase">{format(first, {month: 'long', year: 'numeric'}).replace(/\s?г\.$/, '')}</h3>
            <div className="grid grid-cols-7 text-center">
              {weekdays.map((name) => <span key={name} aria-hidden="true" className="pb-1 text-xs text-muted">{name}</span>)}
              {Array.from({length}, (_, i) => {
                const day = shiftDay(first, i)
                const busy = !!taken?.(day)
                const inside = !!range.until && day > range.from && day < range.until
                const end = day === range.from || day === range.until
                return <button key={day} type="button" data-day={day} data-cursor={day === cursor ? '' : undefined} tabIndex={day === cursor ? 0 : -1}
                  style={i ? undefined : {gridColumnStart: (at(first).getUTCDay() + 6) % 7 + 1}}
                  disabled={!open(day)} data-inside={inside || undefined} data-taken={busy || undefined} aria-pressed={end}
                  aria-label={format(day, {weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'}) + (busy ? ' · ' + t('занято', 'taken') : '')}
                  onClick={() => { setCursor(day); setRange(pickDay(range, day, max, taken)) }}>{i + 1}</button>
              })}
            </div>
          </section>
        })}
        {shown < 24 && <button type="button" onClick={() => setShown(Math.min(24, shown + 6))} className="min-h-11 cursor-pointer font-semibold text-brand underline underline-offset-4 sm:col-span-2">{t('Ещё месяцы', 'More months')}</button>}
      </div>
      <footer className="flex items-center gap-3 border-t border-line px-4 pt-3 pb-[max(.75rem,env(safe-area-inset-bottom))]">
        {clear && <button type="button" onClick={() => { clear(); close() }} className="min-h-12 cursor-pointer px-2 font-semibold text-brand underline underline-offset-4">{t('Сбросить', 'Reset')}</button>}
        <button type="button" disabled={!nights} onClick={() => { apply(range.from, range.until); close() }}
          className="min-h-12 flex-1 cursor-pointer rounded-ctl bg-brand px-4 font-semibold text-white hover:bg-brand-hover disabled:cursor-default disabled:bg-mist disabled:text-muted">
          <span aria-live="polite">{nights ? t('Выбрать ', 'Choose ') + words.count(nights) : words.next}</span>
        </button>
      </footer>
    </div>
  </dialog>
}

/** «8–15 января»: the month once when both dates share it. */
export function useRangeText() {
  const {locale} = useLanguage()
  return (from: string, until: string) => {
    const parts = {day: 'numeric', month: 'short', timeZone: 'UTC', calendar: 'gregory'} as const
    const format = new Intl.DateTimeFormat(locale, parts)
    return format.formatRange(at(from), at(until)).replace(/\u2009/g, '')
  }
}

/** The dates in a search: one field that says the period and opens the calendar. */
export function DateRangeField({kind = 'stay', from, until, chosen, empty, ...dialog}: {
  kind?: RangeKind; from: string; until: string; min: string; max?: number; taken?: (night: string) => boolean
  /** Whether the dates take part in the search. */
  chosen: boolean; empty: string; clear?: () => void; apply: (from: string, until: string) => void
}) {
  const words = useWords(kind), text = useRangeText()
  const [open, setOpen] = useState(false)
  const value = chosen ? text(from, until) : empty
  return <>
    <button type="button" data-search-dates="" aria-haspopup="dialog" aria-label={words.title + ': ' + value} onClick={() => setOpen(true)} className="market-field">
      <CalendarDays className="size-4 shrink-0 text-ocean" strokeWidth={1.75} aria-hidden="true"/>
      <span className="truncate tabular-nums">{value}</span>
    </button>
    {open && <RangeDialog kind={kind} from={from} until={until} {...dialog} clear={chosen ? dialog.clear : undefined} close={() => setOpen(false)}/>}
  </>
}
