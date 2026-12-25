import {useState} from 'react'
import {useLanguage} from '../i18n'
import {authHeaders} from '../services/ledgerClient'
import {button} from './kit'

/** A table, a spa time or an event is answered on its own page, so the thread only leads there. */
export function OpenPlaceRequest({id, open}: {id: string; open?: () => void}) {
  const {t, locale} = useLanguage()
  const [busy, lock] = useState(false), [failed, fail] = useState(false)
  async function go() {
    if (open) return open()
    lock(true); fail(false)
    try {
      const response = await fetch(`/api/places/requests/${id}/link`, {method: 'POST', headers: await authHeaders()})
      if (!response.ok) throw Error()
      location.assign((await response.json()).link + '?lang=' + locale)
    } catch { fail(true); lock(false) }
  }
  return <div className="space-y-2">
    <button type="button" className={button.primary} disabled={busy} onClick={() => void go()}>{t('Открыть запрос', 'Open the request')}</button>
    {failed && <p role="alert" className="text-danger">{t('Не удалось открыть. Проверьте связь и повторите.', 'Could not open it. Check the connection and try again.')}</p>}
  </div>
}
