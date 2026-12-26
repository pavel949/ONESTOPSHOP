import {useState, type ReactNode} from 'react'
import {useLanguage} from '../i18n'

const page = 50
/**
 * The first rows of a long list and the button for more. A record opened from an alert is always
 * included, however far down it stands.
 */
export function useFirst<T extends {id: string}>(rows: T[], focus = ''): [rows: T[], more: ReactNode] {
  const {t} = useLanguage()
  const [limit, setLimit] = useState(page)
  const far = focus ? rows.findIndex(r => r.id === focus) : -1
  return [far >= limit ? [rows[far], ...rows.slice(0, limit)] : rows.slice(0, limit), rows.length > limit && <div className="space-y-2 pt-3 text-center">
    <p role="status" className="text-sm tabular-nums text-muted">{t('Показано', 'Showing')} {limit} {t('из', 'of')} {rows.length}</p>
    <button type="button" onClick={() => setLimit(limit + page)} className="min-h-11 w-full rounded-ctl border border-line text-sm font-semibold text-brand">{t('Показать ещё', 'Show more')}</button>
  </div>]
}
