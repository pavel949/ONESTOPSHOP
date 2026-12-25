import {useRef, type InputHTMLAttributes, type ReactNode} from 'react'
import {Search, X} from 'lucide-react'
import {useLanguage} from '../i18n'

export function StorefrontQuery({
  value,
  setValue,
  label,
  placeholder,
  fieldLabel,
  leadingIcon,
  fields,
  onSubmit,
  inputProps,
}: {
  value: string
  setValue: (value: string) => void
  label: string
  placeholder: string
  fieldLabel?: string
  leadingIcon?: ReactNode
  fields?: ReactNode
  onSubmit?: () => void
  inputProps?: Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'placeholder' | 'aria-label' | 'type'>
}) {
  const {t} = useLanguage()
  const field = useRef<HTMLInputElement>(null)
  function clear() {
    setValue('')
    field.current?.focus({preventScroll: true})
  }
  function submit() {
    field.current?.blur()
    onSubmit?.()
  }

  return (
    <div
      role="search"
      className="market-search rounded-card border border-line bg-white shadow-[0_2px_10px_rgba(20,23,26,0.04)] focus-within:border-brand transition-colors"
    >
      <div className="flex flex-col md:flex-row md:items-stretch">
        <div className="relative flex-1 min-w-0 flex items-center gap-2.5 px-3.5 py-2 min-h-12 md:min-h-[54px]">
          <span className="shrink-0 text-brand" aria-hidden="true">
            {leadingIcon ?? <Search className="w-4 h-4" strokeWidth={1.9} />}
          </span>
          <div className="min-w-0 flex-1">
            {fieldLabel && (
              <span className="hidden md:block text-xs font-semibold text-muted leading-tight">
                {fieldLabel}
              </span>
            )}
            <input
              {...inputProps}
              ref={field}
              type="search"
              enterKeyHint="search"
              aria-label={label}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder={placeholder}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return
                if (e.key === 'Escape' && value) {
                  e.preventDefault()
                  e.stopPropagation()
                  clear()
                } else if (e.key === 'Enter') {
                  e.preventDefault()
                  submit()
                }
              }}
              className={`w-full min-w-0 bg-transparent text-sm sm:text-base text-ink placeholder-subtle outline-none py-1 [&::-webkit-search-cancel-button]:hidden [&::-webkit-calendar-picker-indicator]:hidden! ${inputProps?.className || ''}`}
            />
          </div>
          {value && (
            <button
              type="button"
              aria-label={t('Очистить поисковый запрос', 'Clear search text')}
              onClick={clear}
              className="min-h-11 min-w-11 -mr-1.5 grid place-items-center rounded-full text-muted hover:text-ink hover:bg-mist focus-visible:ring-2 focus-visible:ring-brand cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            aria-label={t('Найти', 'Search')}
            onClick={submit}
            className="md:hidden min-h-10 min-w-10 -mr-1.5 grid place-items-center rounded-ctl bg-brand text-white hover:bg-brand-hover cursor-pointer shrink-0"
          >
            <Search className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {fields && (
          <div className="market-fields border-t border-line/80 md:border-t-0 md:border-l flex flex-wrap sm:flex-nowrap items-stretch md:items-center gap-0 md:gap-1 px-2 py-1.5 md:px-2.5 md:py-1.5">
            {fields}
            <button
              type="button"
              onClick={submit}
              className="hidden md:inline-flex items-center justify-center gap-1.5 min-h-11 px-5 ml-1 rounded-ctl bg-brand hover:bg-brand-hover text-white text-sm font-semibold transition-colors cursor-pointer shrink-0"
            >
              <Search className="w-4 h-4" aria-hidden="true" />
              <span>{t('Найти', 'Search')}</span>
            </button>
          </div>
        )}

        {!fields && (
          <div className="hidden md:flex items-center pr-2">
            <button
              type="button"
              onClick={submit}
              className="inline-flex items-center justify-center gap-1.5 min-h-10 px-4 rounded-ctl bg-brand hover:bg-brand-hover text-white text-sm font-semibold transition-colors cursor-pointer shrink-0"
            >
              <Search className="w-4 h-4" aria-hidden="true" />
              <span>{t('Найти', 'Search')}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

