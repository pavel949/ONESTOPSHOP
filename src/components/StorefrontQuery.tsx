import {useRef, type InputHTMLAttributes, type ReactNode} from 'react'
import {Search, X} from 'lucide-react'
import {useLanguage} from '../i18n'

/** Search of a section: what or where on the first line, two conditions on the second. Results follow every change, so there is no «find» button. */
export function StorefrontQuery({value, setValue, label, placeholder, fields, inputProps}: {
  value: string
  setValue: (value: string) => void
  label: string
  placeholder: string
  fields?: ReactNode
  inputProps?: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'placeholder' | 'aria-label' | 'type'>
}) {
  const {t} = useLanguage()
  const field = useRef<HTMLInputElement>(null)
  function clear() {
    setValue('')
    field.current?.focus({preventScroll: true})
  }
  return <div role="search" className="market-search mb-1 sm:mb-2 rounded-card border border-line bg-white shadow-[0_2px_10px_rgba(20,23,26,0.04)] transition-colors focus-within:border-brand md:flex md:items-stretch">
    <div className="flex h-12 min-w-0 flex-1 items-center gap-2.5 pl-3.5 pr-1">
      <Search className="size-4 shrink-0 text-ocean" strokeWidth={1.9} aria-hidden="true"/>
      <input {...inputProps} ref={field} type="search" enterKeyHint="search" aria-label={label} value={value} placeholder={placeholder}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return
          if (e.key === 'Escape' && value) {
            e.preventDefault()
            e.stopPropagation()
            clear()
          } else if (e.key === 'Enter') {
            e.preventDefault()
            field.current?.blur()
          }
        }}
        className="h-full w-full min-w-0 bg-transparent text-base text-ink focus-visible:outline-none placeholder:text-muted [&::-webkit-calendar-picker-indicator]:hidden! [&::-webkit-search-cancel-button]:hidden"/>
      {value && <button type="button" aria-label={t('Очистить поисковый запрос', 'Clear search text')} onClick={clear}
        className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-muted hover:bg-mist hover:text-ink">
        <X className="size-4" aria-hidden="true"/>
      </button>}
    </div>
    {fields && <div className="market-fields grid grid-cols-2 divide-x divide-line border-t border-line md:border-l md:border-t-0">{fields}</div>}
  </div>
}

/** One condition of the search: an icon and the chosen value. */
export function SearchSelect({icon, label, value, change, options}: {
  icon: ReactNode; label: string; value: string | number; change: (value: string) => void; options: readonly (readonly [string | number, string])[]
}) {
  return <label className="market-field relative">
    <span className="shrink-0 text-ocean [&>svg]:size-4" aria-hidden="true">{icon}</span>
    <span className="truncate" aria-hidden="true">{options.find(([id]) => String(id) === String(value))?.[1]}</span>
    <select aria-label={label} value={value} onChange={(e) => change(e.target.value)} className="absolute inset-0 size-full cursor-pointer opacity-0">
      {options.map(([id, title]) => <option key={id} value={id}>{title}</option>)}
    </select>
  </label>
}

/** One day, not a period: a visit, a delivery, a tour. */
export function SearchDate({icon, label, empty, value, min, change}: {icon: ReactNode; label: string; empty: string; value: string; min: string; change: (value: string) => void}) {
  const {locale} = useLanguage()
  return <label className="market-field relative">
    <span className="shrink-0 text-ocean [&>svg]:size-4" aria-hidden="true">{icon}</span>
    <span className="truncate tabular-nums" aria-hidden="true">{value ? new Date(value + 'T12:00:00').toLocaleDateString(locale, {day: 'numeric', month: 'long', calendar: 'gregory'}) : empty}</span>
    <input type="date" aria-label={label} min={min} value={value} onChange={(e) => change(e.target.value)} className="absolute inset-0 size-full cursor-pointer opacity-0"/>
  </label>
}
