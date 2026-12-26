import {useContext, useEffect, useId, useRef, useState, type ReactNode} from 'react'
import {ArrowUpDown, ChevronDown, MapPin, SlidersHorizontal} from 'lucide-react'
import {CatalogState} from '../domain/catalogState'
import {useLanguage} from '../i18n'
import {FilterSheet} from './FilterSheet'
import {MARKET_CHIP_CLASS} from './UnifiedMarketCard'

/** Keeps the chosen chip in sight: on a phone the row is wider than the screen. */
function useChosenInView(chosen?: string) {
  const row = useRef<HTMLElement>(null)
  useEffect(() => {
    const nav = row.current
    const chip = nav?.querySelector<HTMLElement>('[aria-pressed=true]')
    if (nav && chip) nav.scrollLeft += chip.getBoundingClientRect().left - nav.getBoundingClientRect().left - (nav.clientWidth - chip.offsetWidth) / 2
  }, [chosen])
  return row
}

export type BarChip = {id: string; title: string; active: boolean; open: () => void}
const tool = 'inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-ctl text-sm font-medium text-ink hover:text-ocean'

/**
 * The row under the search, the same in every section: filters first, then the choices of the section;
 * below it the number of offers, the order and the map.
 */
export function MarketBar({label, chips, children, count = 0, total, status, reset, sort, map, resultsId, noFilters}: {
  label: string
  chips: (BarChip | false | null | undefined)[]
  /** Questions of the filter window. Without them the button is left out. */
  children?: ReactNode
  /** Conditions chosen inside the window. */
  count?: number
  total: number
  /** Said instead of «Найдено · N», for example while dates are checked. */
  status?: ReactNode
  /** Present only while something is chosen. */
  reset?: () => void
  sort?: {value: string; options: readonly (readonly [string, string])[]; change: (value: string) => void}
  map?: {open: boolean; toggle: () => void} | null
  resultsId?: string
  noFilters?: boolean
}) {
  const {t} = useLanguage()
  const [open, setOpen] = useState(false)
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const ready = useContext(CatalogState) === 'ready'
  const rows = chips.filter((chip): chip is BarChip => !!chip)
  const row = useChosenInView(rows.find((chip) => chip.active)?.id)
  const close = () => { setOpen(false); trigger.current?.focus() }
  return <>
    <div data-market-bar="" className="sticky top-[60px] z-20 -mx-4 mb-0 flex items-center gap-2 bg-cream/95 px-4 py-1 backdrop-blur-md sm:top-16 sm:mx-0 sm:px-0 lg:top-[68px]">
      {!noFilters && <button ref={trigger} type="button" aria-haspopup="dialog" aria-expanded={open} aria-controls={id} onClick={() => setOpen(true)}
        className={MARKET_CHIP_CLASS + ' font-semibold' + (count ? ' !border-ocean !bg-ocean-50 !text-ocean-ink' : '')}>
        <SlidersHorizontal className="size-4 shrink-0" strokeWidth={1.75} aria-hidden="true"/>
        <span>{t('Фильтры', 'Filters')}{count > 0 && ' · ' + count}</span>
      </button>}
      {rows.length > 0 && <nav ref={row} aria-label={label} className="-mr-4 flex min-w-0 flex-1 gap-2 overflow-x-auto py-0.5 pr-4 [scrollbar-width:none] sm:mr-0 sm:pr-0">
        {rows.map((chip) => <button key={chip.id} type="button" aria-pressed={chip.active} onClick={chip.open} className={MARKET_CHIP_CLASS}>{chip.title}</button>)}
      </nav>}
    </div>
    <div id={resultsId} data-market-results="" aria-busy={!ready} className="-mt-1 mb-0 flex min-h-11 scroll-mt-32 flex-wrap items-center gap-x-4 sm:mt-0 sm:mb-2 text-sm text-ink">
      <span role="status" className="font-semibold tabular-nums">
        {status ?? (!ready && !total ? t('Наличие уточняется', 'Availability pending') : t('Найдено', 'Results') + ' · ' + total)}
      </span>
      {reset && <button type="button" onClick={reset} className={tool + ' font-semibold text-brand underline underline-offset-4'}>{t('Сбросить', 'Clear')}</button>}
      <span className="ml-auto flex items-center gap-x-4">
        {sort && <label className={tool + ' relative px-2.5 hover:bg-mist transition-colors'}>
          <ArrowUpDown className="size-4 shrink-0 text-ocean" strokeWidth={1.75} aria-hidden="true"/>
          <span aria-hidden="true">{sort.options.find(([value]) => value === sort.value)?.[1]}</span>
          <ChevronDown className="size-3.5 shrink-0 text-muted" aria-hidden="true"/>
          <select aria-label={t('Сортировка', 'Sort by')} value={sort.value} onChange={(e) => sort.change(e.target.value)} className="absolute inset-0 size-full cursor-pointer opacity-0">
            {sort.options.map(([value, title]) => <option key={value} value={value}>{title}</option>)}
          </select>
        </label>}
        {map && <button type="button" aria-pressed={map.open} onClick={map.toggle} className={tool + ' aria-pressed:text-ocean aria-pressed:font-semibold'}
          aria-label={map.open ? t('Скрыть карту', 'Hide map') : t('На карте', 'Map')}>
          <MapPin className="size-4 shrink-0 text-ocean" strokeWidth={1.75} aria-hidden="true"/>
          <span className={reset ? 'max-sm:sr-only' : 'max-[359px]:sr-only'}>{map.open ? t('Скрыть карту', 'Hide map') : t('На карте', 'Map')}</span>
        </button>}
      </span>
    </div>
    <FilterSheet id={id} open={open} close={close} reset={reset} total={total}>{children}</FilterSheet>
  </>
}
/** The usual three orders. */
export const useSortOptions = () => {
  const {t} = useLanguage()
  return [['featured', t('Рекомендуем', 'Recommended')], ['price_asc', t('Сначала дешевле', 'Price: low to high')], ['price_desc', t('Сначала дороже', 'Price: high to low')]] as const
}
