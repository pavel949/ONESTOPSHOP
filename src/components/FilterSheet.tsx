import {useLayoutEffect, useRef, type ReactNode} from 'react'
import {X} from 'lucide-react'
import {useLanguage} from '../i18n'
import {control} from './kit'

/**
 * The one filter window for every section: full screen on a phone, a drawer at the side on wide screens
 * so the results stay in view. Choices apply at once; the button only closes the window and names what is left.
 */
export function FilterSheet({id, open, close, reset, total, children}: {
  id: string; open: boolean; close: () => void; reset?: () => void; total?: number; children: ReactNode
}) {
  const {t} = useLanguage()
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = ref.current
    if (!open || !dialog) return
    const previous = document.body.style.overflow
    dialog.showModal()
    document.body.style.overflow = 'hidden'
    return () => { dialog.close(); document.body.style.overflow = previous }
  }, [open])
  return <dialog ref={ref} id={id} className="filter-sheet" aria-labelledby={id + '-title'}
    onCancel={(e) => { e.preventDefault(); close() }}
    onClick={(e) => { if (e.target === ref.current) close() }}>
    {open && <div className="flex h-full flex-col">
      <header className="flex items-center justify-between border-b border-line py-1.5 pl-4 pr-2">
        <h2 id={id + '-title'} className="text-panel">{t('Фильтры', 'Filters')}</h2>
        <button type="button" onClick={close} aria-label={t('Закрыть', 'Close')} className="grid size-11 cursor-pointer place-items-center rounded-full text-ink hover:bg-mist">
          <X className="size-5" aria-hidden="true"/>
        </button>
      </header>
      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain p-4">{children}</div>
      <footer className="flex items-center gap-3 border-t border-line px-4 pt-3 pb-[max(.75rem,env(safe-area-inset-bottom))]">
        {reset && <button type="button" onClick={reset} className="min-h-12 cursor-pointer px-2 font-semibold text-brand underline underline-offset-4">{t('Сбросить', 'Reset')}</button>}
        <button type="button" onClick={close} className="min-h-12 flex-1 cursor-pointer rounded-ctl bg-brand px-4 font-semibold text-white hover:bg-brand-hover">
          <span aria-live="polite" aria-atomic="true" className="tabular-nums">
            {total === undefined ? t('Показать', 'Show results') : total ? t('Показать', 'Show') + ' ' + total : t('Ничего не найдено', 'Nothing found')}
          </span>
        </button>
      </footer>
    </div>}
  </dialog>
}

export function PriceRange({label, from, until, onFrom, onUntil}: {
  label: string; from?: string; until: string; onFrom?: (value: string) => void; onUntil: (value: string) => void
}) {
  const {t} = useLanguage()
  const box = (value: string, set: (value: string) => void, name: string, hint: string) =>
    <input type="number" inputMode="decimal" min="0" step="any" aria-label={label + ' ' + name} placeholder={hint} className={control + ' tabular-nums'} value={value}
      onChange={(e) => { if (!(e.target.valueAsNumber < 0)) set(e.target.value) }}/>
  return <fieldset className="min-w-0">
    <legend className="mb-1 text-base font-semibold text-ink">{label}</legend>
    <div className="flex gap-2.5">
      {onFrom && box(from ?? '', onFrom, t('от', 'from'), t('от', 'from'))}
      {box(until, onUntil, t('до', 'up to'), t('до', 'up to'))}
    </div>
  </fieldset>
}
