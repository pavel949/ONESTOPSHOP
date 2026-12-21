import React from 'react'
import { useLanguage } from '../i18n'
import { buildAdminWhatsAppUrl } from '../utils/contactRouting'

// Guest hosting is independent of ownership, management and settlement.
// Compact labels can sit inside a card link without nesting another control.
export function StayHost(props: { compact: true } | { compact?: false; property: string }) {
  const { t } = useLanguage()
  const label = <span className="block text-sm text-muted">{t('Ваш хост', 'Your host')} · <strong className="font-semibold text-brand">myUNO</strong></span>
  if (!('property' in props)) return label
  return (
    <div className="rounded-card border border-line bg-mist p-4">
      {label}
      <p className="mt-1 text-sm text-ink">
        {t('Команда myUNO отвечает на вопросы о бронировании и проживании.', 'Contact myUNO about your booking or stay.')}
      </p>
      <a className="inline-flex min-h-11 items-center text-sm font-semibold text-brand underline underline-offset-4"
        href={buildAdminWhatsAppUrl(props.property)} target="_blank" rel="noopener noreferrer">
        {t('Связаться с хостом', 'Contact your host')} · WhatsApp
      </a>
    </div>
  )
}
