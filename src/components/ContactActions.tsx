import { MessageCircle, Phone, Mail, Send } from 'lucide-react';
import { buildContactLinks, type ContactTopic } from '../domain/contactLinks';
import { ADMIN_CONTACT_EMAIL, ADMIN_WHATSAPP_NUMBER, HAS_PUBLIC_CONTACT_EMAIL } from '../utils/contactRouting';
import { useLanguage } from '../i18n';
import { track } from '../utils/analytics';

/** Telegram stays hidden until a handle is configured (VITE_TELEGRAM_HANDLE). */
const TELEGRAM_HANDLE = (import.meta.env?.VITE_TELEGRAM_HANDLE as string | undefined) || '';

/** One-tap WhatsApp / Telegram / call / email, prefilled with the project and unit. Works without signing in. */
export default function ContactActions({
  topic,
  compact = false,
  publicEmailOnly = false,
}: {
  topic: Omit<ContactTopic, 'lang' | 'url'>;
  compact?: boolean;
  publicEmailOnly?: boolean;
}) {
  const { lang, t } = useLanguage();
  const links = buildContactLinks(
    { ...topic, lang, url: typeof window !== 'undefined' ? window.location.href : undefined },
    { whatsappNumber: ADMIN_WHATSAPP_NUMBER, email: ADMIN_CONTACT_EMAIL, telegramHandle: TELEGRAM_HANDLE }
  );
  const base = `inline-flex items-center gap-1.5 rounded-xl font-semibold transition-colors ${compact ? 'px-3 py-2 text-xs' : 'px-4 py-2.5 text-sm'}`;
  return (
    <div className="flex flex-wrap items-center gap-2" aria-label={t('Связаться с нами', 'Contact us')}>
      <a href={links.whatsapp} onClick={() => track('contact_click', { channel: 'whatsapp', project: topic.projectCode, ...(topic.intent ? { kind: topic.intent } : {}) })} target="_blank" rel="noopener noreferrer" className={`${base} bg-confirmed text-white hover:bg-[#0F6544]`}>
        <MessageCircle className="w-4 h-4" />
        WhatsApp
      </a>
      {links.telegram && (
        <a href={links.telegram} onClick={() => track('contact_click', { channel: 'telegram', project: topic.projectCode, ...(topic.intent ? { kind: topic.intent } : {}) })} target="_blank" rel="noopener noreferrer" className={`${base} bg-[#229ED9] text-white hover:bg-[#1B86B8]`}>
          <Send className="w-4 h-4" />
          Telegram
        </a>
      )}
      <a href={links.call} onClick={() => track('contact_click', { channel: 'call', project: topic.projectCode, ...(topic.intent ? { kind: topic.intent } : {}) })} className={`${base} border border-ink/[0.14] bg-white text-ink hover:bg-[#F2F4F5]`}>
        <Phone className="w-4 h-4" />
        {t('Позвонить', 'Call')}
      </a>
      {(!publicEmailOnly || HAS_PUBLIC_CONTACT_EMAIL) && <a href={links.email} onClick={() => track('contact_click', { channel: 'email', project: topic.projectCode, ...(topic.intent ? { kind: topic.intent } : {}) })} className={`${base} border border-ink/[0.14] bg-white text-ink hover:bg-[#F2F4F5]`}>
        <Mail className="w-4 h-4" />
        Email
      </a>}
    </div>
  );
}
