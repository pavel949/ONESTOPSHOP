import { MessageCircle, Phone, Mail, Send } from 'lucide-react';
import { buildContactLinks, type ContactTopic } from '../domain/contactLinks';
import { PUBLIC_CONTACT_EMAIL, ADMIN_WHATSAPP_NUMBER, HAS_PUBLIC_CONTACT_EMAIL, TELEGRAM_HANDLE } from '../utils/contactRouting';
import { useLanguage } from '../i18n';
import { track } from '../utils/analytics';


/** One-tap WhatsApp / Telegram / call / email, prefilled with the project and unit. Works without signing in. */
export default function ContactActions({
  topic,
  compact = false,
  bar = false,
  publicEmailOnly = false,
}: {
  topic: Omit<ContactTopic, 'lang' | 'url'>;
  compact?: boolean;
  /** Phone bar pinned to the bottom edge: one row, never two. */
  bar?: boolean;
  publicEmailOnly?: boolean;
}) {
  const { lang, t } = useLanguage();
  const links = buildContactLinks(
    { ...topic, lang, url: typeof window !== 'undefined' ? window.location.href : undefined },
    { whatsappNumber: ADMIN_WHATSAPP_NUMBER, email: PUBLIC_CONTACT_EMAIL, telegramHandle: TELEGRAM_HANDLE }
  );
  const base = `inline-flex items-center gap-1.5 rounded-card font-semibold transition-colors ${bar ? 'min-h-11 min-w-0 flex-1 justify-center px-2 text-xs max-[430px]:[&_svg]:hidden' : compact ? 'px-3 py-2 text-xs' : 'px-4 py-2.5 text-sm'}`;
  return (
    <div className={`flex items-center gap-2 ${bar ? '' : 'flex-wrap'}`} aria-label={t('Связаться с нами', 'Contact us')}>
      <a href={links.whatsapp} onClick={() => track('contact_click', { channel: 'whatsapp', project: topic.projectCode, ...(topic.intent ? { kind: topic.intent } : {}) })} target="_blank" rel="noopener noreferrer" className={`${base} bg-confirmed text-white hover:bg-confirmed-hover`}>
        <MessageCircle className="w-4 h-4" />
        WhatsApp
      </a>
      {links.telegram && (
        <a href={links.telegram} onClick={() => track('contact_click', { channel: 'telegram', project: topic.projectCode, ...(topic.intent ? { kind: topic.intent } : {}) })} target="_blank" rel="noopener noreferrer" className={`${base} bg-telegram text-white hover:bg-telegram-hover`}>
          <Send className="w-4 h-4" />
          Telegram
        </a>
      )}
      <a href={links.call} onClick={() => track('contact_click', { channel: 'call', project: topic.projectCode, ...(topic.intent ? { kind: topic.intent } : {}) })} className={`${base} border border-ink/[0.14] bg-white text-ink hover:bg-wash`}>
        <Phone className="w-4 h-4" />
        {t('Позвонить', 'Call')}
      </a>
      {(!publicEmailOnly || HAS_PUBLIC_CONTACT_EMAIL) && <a href={links.email} onClick={() => track('contact_click', { channel: 'email', project: topic.projectCode, ...(topic.intent ? { kind: topic.intent } : {}) })} className={`${base} border border-ink/[0.14] bg-white text-ink hover:bg-wash`}>
        <Mail className="w-4 h-4" />
        Email
      </a>}
    </div>
  );
}
