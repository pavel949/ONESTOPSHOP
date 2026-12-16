import { useRef } from 'react';
import { ChevronRight, Headset, MessageCircle, Phone, Send, X } from 'lucide-react';
import { useLanguage } from '../i18n';
import { ADMIN_WHATSAPP_NUMBER } from '../utils/contactRouting';
import { track } from '../utils/analytics';

const TELEGRAM_HANDLE = (((import.meta as {env?:Record<string,string|undefined>}).env?.VITE_TELEGRAM_HANDLE) || '').replace(/^@/, '').trim();

/** The existing contact channels, prefilled with where the guest started. No sign-in. */
export function teamLinks(message: string) {
  const text = encodeURIComponent(message + (typeof location !== 'undefined' ? '\n' + location.href : ''));
  return {
    whatsapp: `https://wa.me/${ADMIN_WHATSAPP_NUMBER}?text=${text}`,
    telegram: TELEGRAM_HANDLE ? `https://t.me/${TELEGRAM_HANDLE}?text=${text}` : '',
    call: `tel:+${ADMIN_WHATSAPP_NUMBER}`,
  };
}

/**
 * One entry point to the local team on every marketplace screen.
 * `variant="pill"` sits in the title row; `variant="panel"` is the
 * recommendation block shown after the first offers.
 */
export function AskPhuketTeam({ subject, place = 'Phuket', variant = 'pill', label }: {
  subject: string; place?: string; variant?: 'pill' | 'quiet'; label?: string;
}) {
  const { t } = useLanguage();
  const dialog = useRef<HTMLDialogElement>(null);
  const name = label || t(`Спросить команду · ${place}`, `Ask our ${place} team`);
  const links = teamLinks(t(`Здравствуйте! Вопрос по разделу «${subject}» · ${place}.`, `Hello! A question about ${subject} in ${place}.`));
  const open = () => { track('contact_click', { channel: 'team_open', tab: subject }); dialog.current?.showModal(); };
  const row = 'flex w-full items-center gap-3 min-h-14 border-b border-line text-base text-ink hover:text-brand';
  return <>
    <button type="button" className={variant === 'pill' ? 'mk-ask' : undefined} onClick={open} aria-label={name} aria-haspopup="dialog">
      <Headset aria-hidden size={variant === 'pill' ? 20 : 18} />
      <span>{name}</span>
    </button>
    <dialog ref={dialog} className="mk-dialog" aria-labelledby="mk-ask-title"
      onClick={e => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
      <div className="flex items-center justify-between gap-3 mb-3">
        <h2 id="mk-ask-title" className="text-2xl font-semibold tracking-tight">{name}</h2>
        <button type="button" className="w-11 h-11 grid place-items-center rounded-full bg-mist" aria-label={t('Закрыть', 'Close')}
          onClick={() => dialog.current?.close()}><X aria-hidden size={20} /></button>
      </div>
      <p className="text-muted leading-relaxed mb-2">{t(
        'Напишите, что нужно, где и когда. Местная команда проверит варианты до того, как вы примете решение.',
        'Tell us what you need, where and when. Our local team can check options before you commit.')}</p>
      <a className={row} href={links.whatsapp} target="_blank" rel="noopener noreferrer" onClick={() => track('contact_click', { channel: 'whatsapp', tab: subject })}>
        <MessageCircle aria-hidden size={19} className="text-brand" />WhatsApp<ChevronRight aria-hidden size={18} className="ml-auto" /></a>
      {links.telegram && <a className={row} href={links.telegram} target="_blank" rel="noopener noreferrer" onClick={() => track('contact_click', { channel: 'telegram', tab: subject })}>
        <Send aria-hidden size={19} className="text-brand" />Telegram<ChevronRight aria-hidden size={18} className="ml-auto" /></a>}
      <a className={row} href={links.call} onClick={() => track('contact_click', { channel: 'call', tab: subject })}>
        <Phone aria-hidden size={19} className="text-brand" />{t('Позвонить команде', 'Call our team')}<ChevronRight aria-hidden size={18} className="ml-auto" /></a>
      <p className="text-xs text-muted mt-4">{t('При угрозе жизни сначала звоните 1669 (скорая) или 191 (полиция).', 'In immediate danger, call 1669 (ambulance) or 191 (police) first.')}</p>
    </dialog>
  </>;
}

/** Recommendation block placed right after the first row of offers. */
export function LocalAssist({ title, body, subject, action, place }: {
  title: string; body: string; subject: string; action?: string; place?: string;
}) {
  return <aside className="mk-local" aria-label={title}>
    <div><strong>{title}</strong><p>{body}</p></div>
    <AskPhuketTeam subject={subject} place={place} variant="quiet" label={action} />
  </aside>;
}
