import {useEffect, useState} from 'react'
import {useLanguage} from '../i18n'
import {buildAdminWhatsAppUrl} from '../utils/contactRouting'

const KEY = 'oss-pilot'
/** The last answer is remembered, so a returning visitor does not see the full home page first. */
export function usePilot(): boolean {
  const [pilot, set] = useState(() => { try { return localStorage.getItem(KEY) === '1' } catch { return false } })
  useEffect(() => {
    let active = true
    fetch('/api/storefront', {cache: 'no-store'}).then(r => r.ok ? r.json() : Promise.reject()).then(value => {
      if (!active || typeof value?.pilot !== 'boolean') return
      set(value.pilot)
      try { localStorage.setItem(KEY, value.pilot ? '1' : '0') } catch { /* private mode */ }
    }).catch(() => undefined) // Keep the last known storefront while offline.
    return () => { active = false }
  }, [])
  return pilot
}

export function PilotHome({openResort, openTransfer}: {openResort: () => void; openTransfer: () => void}) {
  const {t} = useLanguage()
  const card = 'flex flex-col overflow-hidden rounded-card border border-line bg-white text-left hover:border-brand'
  return <div data-pilot-home="" className="space-y-6 py-4">
    <header className="max-w-2xl space-y-2">
      <h1 className="text-section">{t('Вилла и трансфер на Пхукете', 'A villa and a transfer in Phuket')}</h1>
      <p className="text-muted">{t('Выберите даты и отправьте запрос. Местная команда проверит наличие и ответит в мессенджере.', 'Choose your dates and send a request. Our local team checks availability and replies in your messenger.')}</p>
    </header>
    <div className="grid gap-4 md:grid-cols-2">
      <button type="button" className={card} onClick={openResort}>
        <img src="/bang/layantara/villas/V1/01-1200.webp" srcSet="/bang/layantara/villas/V1/01-600.webp 600w, /bang/layantara/villas/V1/01-1200.webp 1200w" sizes="(min-width: 768px) 50vw, 100vw" alt="" className="aspect-[3/2] w-full object-cover" onError={e => { e.currentTarget.hidden = true }}/>
        <span className="space-y-1 p-4">
          <strong className="block text-lg">Layantara Villa Resort</strong>
          <span className="block text-muted">{t('Виллы с 2 и 3 спальнями. Цена на ваши даты.', 'Villas with 2 and 3 bedrooms. Price for your dates.')}</span>
          <span className="block pt-2 font-semibold text-brand">{t('Выбрать даты', 'Choose dates')} →</span>
        </span>
      </button>
      <button type="button" className={card} onClick={openTransfer}>
        <span className="space-y-1 p-4">
          <strong className="block text-lg">{t('Трансфер из аэропорта и обратно', 'Airport transfer, both ways')}</strong>
          <span className="block text-muted">{t('Седан до 3 человек или минивэн до 8. Цена до отправки запроса.', 'A sedan for up to 3 people or a van for up to 8. See the fare before you send a request.')}</span>
          <span className="block pt-2 font-semibold text-brand">{t('Рассчитать поездку', 'Get a fare')} →</span>
        </span>
      </button>
    </div>
    <a className="inline-flex min-h-11 items-center font-semibold text-brand underline" target="_blank" rel="noopener noreferrer"
      href={buildAdminWhatsAppUrl(t('Здравствуйте. Есть вопрос по поездке на Пхукет.', 'Hello. I have a question about my trip to Phuket.'))}>
      {t('Задать вопрос в WhatsApp', 'Ask on WhatsApp')}
    </a>
  </div>
}
