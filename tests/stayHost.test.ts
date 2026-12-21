import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { StayHost } from '../src/components/StayHost'
import { LanguageContext } from '../src/i18n'
import { ADMIN_WHATSAPP_NUMBER } from '../src/utils/contactRouting'

for (const lang of ['en', 'ru'] as const) {
  const value = {
    lang, locale: lang, setLang() {},
    t: (ru: string, en: string) => lang === 'ru' ? ru : en,
  }
  test('Hosted by myUNO in ' + lang + ', with only the configured public WhatsApp destination', () => {
    const untrusted = {
      property: 'Ocean Stone · B & C',
      owner: 'Private owner', host: 'Listed by management',
      email: 'owner@example.org', whatsappNumber: '123456',
    }
    const detail = renderToStaticMarkup(createElement(LanguageContext.Provider, { value },
      createElement(StayHost, untrusted)))
    assert.match(detail, lang === 'ru' ? /Ваш хост/ : /Your host/)
    assert.match(detail, /myUNO/)
    assert.doesNotMatch(detail, /Private owner|Listed by management|owner@example|123456|24\/7|TM30/)
    const link = new URL(detail.match(/href="([^"]+)"/)![1])
    assert.equal(link.origin + link.pathname, 'https://wa.me/' + ADMIN_WHATSAPP_NUMBER)
    assert.equal(link.searchParams.get('text'), untrusted.property)
    const card = renderToStaticMarkup(createElement(LanguageContext.Provider, { value },
      createElement(StayHost, { compact: true })))
    assert.match(card, /myUNO/)
    assert.doesNotMatch(card, /<a |<button/)
  })
}
