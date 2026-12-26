import type { MouseEvent } from 'react';
import { MessageCircle } from 'lucide-react';
import { aboutCopy, aboutHref, aboutLanguage } from '../domain/about';
import { marketPath, niches, type Hub, type Niche } from '../domain/marketHubs';
import { prioritizePhuketDemand } from '../domain/phuketDemand';
import { useLanguage } from '../i18n';
import { track } from '../utils/analytics';
import { buildAdminWhatsAppUrl } from '../utils/contactRouting';
import { FaqList } from './HomeFaq';
import { EXPERIENCE_CHIPS, SERVICE_CHIPS } from './HomePopularServices';

const plain = (e: MouseEvent) => e.button === 0 && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey;

/** The last word of the home: everything the team arranges, one way to ask, and the usual questions. */
export function HomeAsk({ open, openShop, openTrip, bookTransfer }: {
  open: (entry: Hub | Niche) => void;
  openShop: (category: string) => void;
  openTrip?: () => void;
  bookTransfer: () => void;
}) {
  const { t, locale } = useLanguage();
  const chips = [
    ...EXPERIENCE_CHIPS,
    ...prioritizePhuketDemand(true, SERVICE_CHIPS, (chip) => chip.slug),
  ];
  const link = 'inline-flex min-h-11 items-center text-ocean hover:underline cursor-pointer ';
  const transferUrl = marketPath(new URLSearchParams({ dest: 'phuket', tab: 'services', svc: 'transfer' })) + '?' + new URLSearchParams({ lang: locale });
  const tripUrl = '/?' + new URLSearchParams({ tab: 'trip', dest: 'phuket', lang: locale });
  const go = (action: () => void) => (e: MouseEvent) => {
    if (!plain(e)) return;
    e.preventDefault();
    action();
  };
  return (
    <section data-support aria-labelledby="home-ask" className="grid items-start gap-10 lg:grid-cols-2 lg:gap-16">
      <div className="space-y-5">
        <h2 id="home-ask" className="text-home text-ink text-balance">
          {t('Расскажите, что нужно. Ответит человек на острове.', 'Tell us the plan. A person on the island replies.')}
        </h2>
        <p className="max-w-[34em] text-base text-muted sm:text-lg">
          {t('Поможем с любым из этих дел. Условия вы видите до оплаты.', 'We can help with any of these. You see the terms before you pay.')}
        </p>
        <div data-home-popular-services className="flex flex-wrap gap-x-5 text-base font-medium">
          {chips.map((chip) => (
            <button
              key={chip.slug}
              type="button"
              data-shortcut={chip.slug}
              className={link}
              onClick={() => (chip.shop ? openShop(chip.shop) : open(niches.find((n) => n[1] === chip.slug) ?? 'services'))}
            >
              {t(chip.ru, chip.en)}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <a
            href={buildAdminWhatsAppUrl(t('Здравствуйте. Планирую поездку на Пхукет, нужна помощь.', 'Hello! I am planning a trip to Phuket and need help.'))}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => track('contact_click', { channel: 'whatsapp', kind: 'home' })}
            className="inline-flex min-h-13 items-center gap-2 rounded-full bg-navy-surface px-6 text-base font-semibold text-navy-ink hover:bg-navy-panel"
          >
            <MessageCircle className="size-5" aria-hidden="true" />
            {t('Написать в WhatsApp', 'Message on WhatsApp')}
          </a>
          <span data-home-trust>
            <a href={aboutHref('team', locale)} className={link + 'font-semibold'}>{aboutCopy[aboutLanguage(locale)].links.team}</a>
          </span>
        </div>
      </div>
      <div className="space-y-5">
        <FaqList />
        <p data-phuket-stay-entry className="flex flex-wrap items-center gap-x-5 text-base text-muted">
          <span>{t('Уже забронировали?', 'Already booked?')}</span>
          <a data-booked-stay href={transferUrl} onClick={go(bookTransfer)} className={link + 'font-semibold'}>
            {t('Заказать трансфер', 'Book a transfer')}
          </a>
          {openTrip && (
            <a data-open-my-trip href={tripUrl} onClick={go(openTrip)} className={link + 'font-semibold'}>
              {t('План поездки', 'Trip plan')}
            </a>
          )}
        </p>
      </div>
    </section>
  );
}
