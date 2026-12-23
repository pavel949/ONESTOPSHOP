import {revisionFields} from '../domain/partnerJourney';
import {askConfirm} from './ConfirmDialog';
import {partnerCapability,normalizedCompany} from '../domain/partnerQueue';
import React, { useMemo, useState, useRef, useEffect } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  CalendarCheck2,
  Clock,
  ArrowRight,
  MessageCircle,
  Mail,
  Sparkles,
} from 'lucide-react';
import {
  CalendarOwnership,
  DestinationConfig,
  PartnerAccount,
  PartnerTrack,
  PlatformRegistriesState,
  UnifiedUserProfile,
} from '../types';
import { useLanguage, localizeDestinationName } from '../i18n';
import {
  ADMIN_CONTACT_EMAIL,
  ADMIN_WHATSAPP_DISPLAY,
  buildMailtoUrl,
  buildWhatsAppUrl,
} from '../utils/contactRouting';
import { enumLabel } from '../utils/enumLabels';

import { track } from '../utils/analytics';
import { partnerLanes } from './PartnerLanes';
import { manualConfirmation, revisionLane, supplyIntent, supplyPrefix, supplyTrack,
  type ApplicationPath, type SupplyLane } from '../domain/supplyIntent';
import { discardPartnerDraft, readPartnerDraft, savePartnerDraft, type PartnerDraft } from '../domain/partnerDraft';

const managerPrefix = '[management_company] ';
export function partnerDetails(path:ApplicationPath, summary:string){
  const text=summary.trim().replace(/^(?:\[management_company\]\s*)+/i,'');
  return {track:path==='management_company'?'property_owner' as const:path,
    portfolioSummary:(path==='management_company'?managerPrefix:'')+text};
}

interface BecomePartnerPortalProps {
  destinations: DestinationConfig[];
  activeDestinationId: string;
  registries: PlatformRegistriesState;
  myPartnerAccounts: PartnerAccount[];
  profile: UnifiedUserProfile | null;
  isAuthenticated: boolean;
  currentUid?: string | null;
  accountsReady: boolean;
  onRequireAuth: () => void;
  onOpenPartnerConsole: (account: PartnerAccount) => void;
  onSubmitApplication: (input: {
    companyName: string;
    contactName: string;
    email: string;
    phone: string;
    whatsapp?: string;
    destinationId: string;
    districtsServed: string[];
    track: PartnerTrack;
    calendarPreference: CalendarOwnership;
    portfolioSummary: string;
    unitOrServiceCount: number;
  }) => Promise<void>;
}

function currentIntent() {
  const params = new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search);
  return supplyIntent(params.get('track'), params.get('supply'));
}

export default function BecomePartnerPortal(props: BecomePartnerPortalProps) {
  // Carry an anonymous in-progress form through a sign-in popup in memory only.
  // Every identity change gets a fresh form, even if the previous profile is still loading.
  const handoff = useRef<PartnerDraft | undefined>(undefined);
  const uid = props.isAuthenticated ? props.currentUid || '' : '';
  return <PartnerForm key={uid ? 'user:' + uid : 'guest'} {...props} uid={uid} handoff={handoff} />;
}

function PartnerForm({
  destinations,
  activeDestinationId,
  registries,
  uid, accountsReady, handoff,
  myPartnerAccounts: accounts, profile: candidate,
  onRequireAuth,
  onOpenPartnerConsole,
  onSubmitApplication,
 }: BecomePartnerPortalProps & {key?: string, uid: string, handoff: React.MutableRefObject<PartnerDraft | undefined>}) {
  const { locale, t } = useLanguage();
  const isAuthenticated = !!uid;
  const profile = uid && candidate?.userId === uid ? candidate : undefined;
  const myPartnerAccounts = uid && accountsReady ? accounts.filter(a => a.userId === uid) : [];
  const [initial] = useState(() => uid ? handoff.current : undefined);
  useEffect(() => { if (uid) handoff.current = undefined; }, [uid, handoff]);
  const [saved, setSaved] = useState(() => readPartnerDraft(uid));
  const [draftNotice, setDraftNotice] = useState('');
  const [lane, setLane] = useState<SupplyLane>(() => initial?.lane || currentIntent().supply);
  const selectedTrack = supplyTrack[lane];
  const [destinationId, setDestinationId] = useState(initial?.destinationId || activeDestinationId);
  const [selectedDistricts, setSelectedDistricts] = useState<string[]>(initial?.districts || []);
  const [calendarPreference, setCalendarPreference] = useState<CalendarOwnership>(initial?.calendarPreference || 'partner_external');
  const [companyName, setCompanyName] = useState(initial?.companyName || '');
  const [typedName, setContactName] = useState(initial?.contactName || undefined);
  const [typedEmail, setEmail] = useState(initial?.email || undefined);
  const [typedPhone, setPhone] = useState(initial?.phone || undefined);
  const contactName = typedName ?? profile?.name ?? '';
  const email = typedEmail ?? profile?.email ?? '';
  const phone = typedPhone ?? profile?.phone ?? '';
  const [unitOrServiceCount, setUnitOrServiceCount] = useState(initial?.count ?? 1);
  const [portfolioSummary, setPortfolioSummary] = useState(initial?.summary || '');
  const [submitting, setSubmitting] = useState(false);
  const [submittedNotice, setSubmittedNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const sending = useRef(false);
  const selectedDest = destinations.find(d => d.id === destinationId);
  const vDefaults = registries.commissions.verticalDefaults;
  const tracks: {id: ApplicationPath, title: string}[] = [
    {id: 'property_owner', title: t('Собственник, брокер или застройщик', 'Property owner, broker or developer')},
    {id: 'management_company', title: t('Управляющая компания', 'Property management company')},
    {id: 'service_provider', title: t('Поставщик услуг', 'Service provider')},
    {id: 'experience_operator', title: t('Организатор впечатлений', 'Experience operator')},
  ];
  const lanes = useMemo(() => partnerLanes(t), [t]);
  const laneKeys = Object.keys(lanes) as SupplyLane[];
  const options = laneKeys.filter(key => supplyTrack[key] === selectedTrack);
  const listing = lanes[lane];
  const template = listing.prompts.map(label => label + ' — ').join('\n');
  const emptyOutline = portfolioSummary.trim() === template.trim() ||
    (portfolioSummary.split('\n').length === 3 && portfolioSummary.split('\n').every(line => line.trim().endsWith('—')));
  const prefix = supplyPrefix(lane);
  const details = partnerDetails(selectedTrack, portfolioSummary);
  const same = myPartnerAccounts.find(a =>
    partnerCapability(a) === selectedTrack && a.destinationId === destinationId &&
    normalizedCompany(a.companyName) === normalizedCompany(companyName) &&
    a.status !== 'rejected'
  );

  function signal(value: 'intent' | 'auth_gate' | 'blocked' | 'resume', kind = selectedTrack, destination = destinationId, channel = lane) {
    if (value === 'intent') {
      const key = 'oss:partner:intent:' + channel + ':' + destination;
      try {
        if (sessionStorage.getItem(key)) return;
        sessionStorage.setItem(key, '1');
      } catch { /* Analytics stays optional in embedded views. */ }
    }
    track('onboarding', {kind, value, destination, channel});
  }

  function choose(next: SupplyLane) {
    const url = new URL(window.location.href);
    url.searchParams.set('track', supplyTrack[next]);
    url.searchParams.set('supply', next);
    window.history.replaceState(window.history.state, '', url);
    if (emptyOutline) setPortfolioSummary('');
    setErrorMsg(null);
    setSubmittedNotice(null);
    setDraftNotice('');
    setLane(next);
    signal('intent', supplyTrack[next], destinationId, next);
  }

  function draft(): PartnerDraft {
    return {lane, destinationId, companyName, contactName, email, phone, districts: selectedDistricts,
      calendarPreference, count: unitOrServiceCount, summary: emptyOutline ? '' : portfolioSummary};
  }
  function requireAuth() {
    handoff.current = draft();
    signal('intent');
    signal('auth_gate');
    onRequireAuth();
  }
  function discard() {
    discardPartnerDraft(uid);
    setSaved(undefined);
    setDraftNotice('');
  }
  async function save() {
    if (saved && !await askConfirm(t('Заменить сохранённый черновик?', 'Replace your saved draft?'))) return;
    const data = draft();
    if (!savePartnerDraft(uid, data)) {
      setDraftNotice(t('Не удалось сохранить. Проверьте поля и доступ к хранилищу браузера.', 'Could not save. Check the fields and browser storage permissions.'));
      return;
    }
    setSaved(data);
    setDraftNotice(t('Черновик сохранён в этой вкладке.', 'Draft saved in this tab.'));
  }
  const toggleDistrict = (name: string) => {
    setSelectedDistricts((prev) =>
      prev.includes(name) ? prev.filter((item) => item !== name) : [...prev, name]
    );
  };

  async function restore(fields: PartnerDraft) {
    if (sending.current) return;
    if ((companyName.trim() || portfolioSummary.trim() || selectedDistricts.length || typedName || typedEmail || typedPhone) &&
      !await askConfirm(t('Заменить данные анкеты?', 'Replace the current form details?'))) return;
    const area = destinations.find(d => d.id === fields.destinationId);
    if (!area) {
      setDraftNotice(t('Этот регион больше не доступен.', 'This destination is no longer available.'));
      return;
    }
    choose(fields.lane);
    setCompanyName(fields.companyName);
    setContactName(fields.contactName);
    setEmail(fields.email);
    setPhone(fields.phone);
    setDestinationId(fields.destinationId);
    setCalendarPreference(fields.calendarPreference);
    setSelectedDistricts(fields.districts.filter(d => area.neighborhoods.some(n => n.name === d)));
    setUnitOrServiceCount(fields.count);
    setPortfolioSummary(fields.summary);
    signal('resume', supplyTrack[fields.lane], fields.destinationId, fields.lane);
    document.getElementById('partner-form')?.scrollIntoView({block: 'start'});
  }

  function blocked(message: string) {
    signal('blocked');
    setErrorMsg(message);
    requestAnimationFrame(() => document.getElementById('partner-error')?.focus());
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    signal('intent');
    setErrorMsg(null);
    setSubmittedNotice(null);

    if (!isAuthenticated) {
      requireAuth();
      return;
    }

    if (sending.current || !accountsReady) return;
    if (same || !selectedDest || selectedDest.id !== destinationId || emptyOutline || !/^[+]?[(0-9][0-9 .()/-]*$/.test(phone.trim()) || !/^\d{7,15}$/.test(phone.replace(/\D/g,''))) {
      blocked(same ? t('Анкета уже есть. Проверьте её статус в списке заявок.', 'An application already exists. Check your applications.')
        : !selectedDest || selectedDest.id !== destinationId ? t('Выберите регион работы.', 'Select a destination.')
        : emptyOutline ? t('Заполните шаблон описания.', 'Complete the outline.')
        : t('Проверьте телефон. Укажите от 7 до 15 цифр, включая код страны.', 'Use 7 to 15 digits including the country code.'));
      document.getElementById('partner-form')?.scrollIntoView({block:'start'});
      return;
    }
    if(!Number.isSafeInteger(unitOrServiceCount)||unitOrServiceCount<1||unitOrServiceCount>5000){
      blocked(t('Укажите целое количество от 1 до 5000.','Enter a whole number from 1 to 5000.'))
      return
    }
    if (companyName.trim().length < 2 || !contactName.trim() || !email.trim() || phone.trim().length < 3 || details.portfolioSummary.replace(/^\[management_company\] /,'').length < 2 || details.portfolioSummary.length + prefix.length>1500) {
      document.getElementById('partner-form')?.scrollIntoView({block:'start'});
      blocked(
        t(
          'Укажите название, контактные данные и кратко опишите объекты или услуги.',
          'Please complete company/brand name, contact details, and portfolio summary.'
        )
      );
      return;
    }

    sending.current = true;
    setSubmitting(true);
    try {
      await onSubmitApplication({
        companyName: companyName.trim(),
        contactName: contactName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        whatsapp: phone.trim(),
        destinationId,
        districtsServed: selectedDistricts,
        track: details.track,
        calendarPreference: manualConfirmation(lane) ? 'partner_external' : calendarPreference,
        portfolioSummary: prefix + details.portfolioSummary,
        unitOrServiceCount,
      });
      if (saved?.lane === lane && saved.destinationId === destinationId &&
        (!saved.companyName.trim() || normalizedCompany(saved.companyName) === normalizedCompany(companyName))) discard();
      setSubmittedNotice(
        t(
          'Заявка отправлена. Мы проверим данные. Если заявку одобрят, вы сможете открыть кабинет партнёра.',
          'Application sent for review. If approved, you can open your partner workspace.'
        )
      );
      document.getElementById('partner-form')?.scrollIntoView({block:'start'});
      setSelectedDistricts([]);
      setUnitOrServiceCount(1);
      setCompanyName('');
      setPortfolioSummary('');
    } catch (err) {
      document.getElementById('partner-form')?.scrollIntoView({block:'start'});
      setErrorMsg(
        err instanceof Error && err.message === 'partner-already-reviewed'
          ? t('Заявка уже рассмотрена. Проверьте статус или напишите нам.', 'Application already reviewed. Check its status or contact us.')
          : t('Не удалось подтвердить отправку. Проверьте список заявок и повторите попытку.', 'Submission unconfirmed. Check your applications and try again.')
      );
    } finally {
      sending.current = false;
      setSubmitting(false);
    }
  };

  const market = localizeDestinationName(destinationId, selectedDest?.name || destinationId, locale);
  const subject = listing.title;
  const enquiry = t(
    `Здравствуйте. Хочу обсудить условия сотрудничества. Направление — ${subject}. Регион — ${market}.`,
    locale==='th'? `สนใจสมัครเป็นพาร์ทเนอร์ ประเภท ${subject} พื้นที่ ${market}` : `Hello! I'd like to discuss joining as a partner. Track — ${subject}. Region — ${market}.`
  );
  const waDirectUrl = buildWhatsAppUrl(enquiry);

  return (
    <div className="space-y-5 text-ink [overflow-wrap:anywhere]">
      <header data-page-band="" className="bg-field py-5 sm:py-6 space-y-3">
        <p className="text-sm font-semibold text-brand">
          {t('Партнёрам myUNO', 'Partner with myUNO')} · {market}
          {lane!=='stays' && lane!=='managed' && <span className="block sm:inline sm:before:content-['·_'] sm:ml-1">{subject}</span>}
        </p>
        <h1 className="text-section text-ink">
          {lane === 'managed' ? t('Подключите объекты под управлением','List your managed properties')
            : t('Разместите своё предложение', 'List your property, service or experience')}
        </h1>
        <p className="text-sm text-muted max-w-2xl leading-relaxed">
          {t('Подайте заявку и согласуйте условия с командой. После одобрения вы сможете добавить первое предложение и отправить его на проверку.',
            'Apply and agree terms with our team. Once approved, add your first listing and submit it for review.')}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="min-h-11 px-4 rounded-ctl bg-brand hover:bg-brand-hover text-white font-semibold text-sm"
            onClick={() => {signal('intent'); document.getElementById('partner-form')?.scrollIntoView({block:'start'});}}>
            {t('Перейти к анкете','Go to application')}
          </button>
          {!isAuthenticated && <button type="button" onClick={requireAuth} className="min-h-11 px-4 rounded-ctl border border-brand text-brand text-sm">
            {t('Войти через Google','Sign in with Google')}
          </button>}
          <a href={waDirectUrl} target="_blank" rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-2 px-2 text-brand text-sm font-medium hover:underline">
            <MessageCircle className="w-4 h-4" /> WhatsApp
          </a>
        </div>
      </header>

      {saved && (
        <aside className="flex flex-wrap items-center gap-3 rounded-card bg-mist p-4 text-sm">
          <span className="grow font-semibold">{t('Сохранённый черновик', 'Saved draft')} · {lanes[saved.lane].title}</span>
          <button type="button" disabled={submitting} className="min-h-11 px-3 rounded-ctl border border-brand text-brand"
            onClick={() => void restore(saved)}>{t('Продолжить', 'Resume draft')}</button>
          <button type="button" disabled={submitting} className="min-h-11 px-3 text-danger"
            onClick={discard}>{t('Удалить черновик', 'Discard saved draft')}</button>
        </aside>
      )}

      {/* Existing Partner Applications Status (if any) */}
      {myPartnerAccounts.length > 0 && (
        <div className="bg-white border border-gold/35 rounded-card p-5 space-y-4 shadow-[0_2px_12px_rgba(20,23,26,0.04)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-panel text-ink">
                {t('Ваши профили и заявки', 'Your Partner Applications & Accounts')}
              </h2>
              <p className="text-xs text-muted">
                {t(
                  'Здесь указаны статус заявки, уровень проверки и размер комиссии.',
                  'Live approval status, verification tier, and agreed commission terms.'
                )}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {myPartnerAccounts.map((acc) => {
              const destination=destinations.find(d=>d.id===acc.destinationId)
              const fields=destination&&revisionFields(acc,myPartnerAccounts,destination.neighborhoods.map(n=>n.name))
              return (
              <div
                key={acc.id}
                className="bg-mist border border-line rounded-card p-4 space-y-2 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-sm text-ink">{acc.companyName}</span>
                  <span
                    className={`font-mono uppercase text-xs font-semibold ${
                      acc.status === 'approved'
                        ? 'text-confirmed'
                        : acc.status === 'rejected' || acc.status === 'suspended'
                          ? 'text-danger'
                          : 'text-ochre'
                    }`}
                  >
                    {enumLabel(acc.status, t)}
                  </span>
                </div>
                <div className="text-muted">
                  {partnerCapability(acc)==='management_company'?t('Управляющая компания','Property management company'):enumLabel(acc.track,t)} · {acc.destinationId} ·{' '}
                  {acc.calendarPreference === 'platform_owned'
                    ? t('Календарь платформы', 'Platform calendar')
                    : t('Свой календарь (по запросу)', 'Partner calendar on request')}
                </div>
                <div className="flex flex-wrap gap-2 items-center justify-between pt-2 border-t border-line font-mono tabular-nums">
                  <span className="text-muted">
                    {t('Уровень', 'Tier')}: {enumLabel(acc.verificationTier, t)}
                  </span>
                  <span className="text-ochre font-semibold">
                    {typeof acc.commissionOverridePct === 'number'
                      ? t(
                          `Ваша комиссия ${acc.commissionOverridePct}%`,
                          locale==='th'? `อัตราพิเศษ ${acc.commissionOverridePct}%` : `Custom Rate: ${acc.commissionOverridePct}%`
                        )
                      : t('Стандартная комиссия', 'Standard vertical rate')}
                  </span>
                </div>
            {acc.status==='pending'&&<p>{t('Заявка на проверке. Повторно отправлять её не нужно.','Under review. No need to resubmit.')}</p>}
            {fields&&<><p>{t('Исправьте данные и отправьте заявку на повторную проверку.','Review your details and submit a revised application.')}</p>
              <button type="button" disabled={submitting} className="min-h-11 rounded-ctl border border-brand px-4 text-brand font-semibold" onClick={()=>void restore({...fields,...revisionLane(fields.path, fields.summary)})}>
                {t('Исправить заявку','Revise application')}
              </button></>}
            {acc.status==='suspended'&&<p>{t('Доступ приостановлен. Свяжитесь с командой платформы.','Access paused. Contact our team.')}</p>}
            {acc.status === 'approved' && (
              <button
                type="button"
                onClick={() => onOpenPartnerConsole(acc)}
                className="min-h-11 px-4 py-2 bg-brand hover:bg-brand-hover text-white text-sm font-semibold rounded-ctl inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <span>{t('Открыть кабинет партнёра', 'Open Partner Console')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
                {acc.adminNotes && (
                  <p className="text-xs text-body pt-1">
                    {t('Ответ по вашей заявке', 'Application feedback')}: {acc.adminNotes}
                  </p>
                )}
              </div>
            )})}
          </div>
        </div>
      )}

      {/* 3-Step Partner Onboarding Overview */}
      <ol
        aria-label={t('Как подключиться к myUNO', 'How onboarding works')}
        className="grid grid-cols-1 sm:grid-cols-3 gap-4"
      >
        {[
          {
            step: '1',
            ru: 'Выберите направление',
            en: 'Choose your track',
            descRu: 'Укажите объект, услуги или туры без лишних документов.',
            descEn: 'Share your property, service, or experience details.',
          },
          {
            step: '2',
            ru: 'Проверка командой Пхукета',
            en: 'Local team review',
            descRu: 'Уточняем тарифы, доступность и формат подтверждения.',
            descEn: 'We verify pricing, availability, and booking flow.',
          },
          {
            step: '3',
            ru: 'Запуск и первые заявки',
            en: 'Go live & receive requests',
            descRu: 'Публикуем карточку и передаём проверенные запросы.',
            descEn: 'Listings go live and verified requests arrive directly.',
          },
        ].map((item) => (
          <li
            key={item.step}
            className="flex items-start gap-3 rounded-card border border-line bg-field p-4 shadow-card"
          >
            <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-ocean text-white font-mono text-sm font-bold tabular-nums">
              {item.step}
            </span>
            <div className="min-w-0 space-y-0.5">
              <p className="font-display text-sm font-semibold text-ink">
                {t(item.ru, item.en)}
              </p>
              <p className="text-xs leading-relaxed text-muted">
                {t(item.descRu, item.descEn)}
              </p>
            </div>
          </li>
        ))}
      </ol>

      {/* Structured Partner Application Form */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <form
          id="partner-form" style={{scrollMarginTop:150}}
          onSubmit={handleSubmit}
          onChange={event => {
            if (!(event.target instanceof HTMLSelectElement)) signal('intent');
            setSubmittedNotice(null);
            setErrorMsg(null);
            setDraftNotice('');
          }}
          onInvalid={event => {
            const first = event.currentTarget.querySelector('input:invalid, textarea:invalid, select:invalid');
            if (first === event.target) signal('blocked');
          }}
          className="lg:col-span-8 min-w-0 bg-field border border-line rounded-card p-4 sm:p-6 shadow-card space-y-6 [&_input]:text-base [&_select]:text-base [&_textarea]:text-base [&_input]:min-h-11 [&_select]:min-h-11 [&_label]:text-sm [&_button[type=submit]]:min-h-12 [&_button[type=submit]]:text-base"
        >
          <fieldset className="min-w-0 space-y-4" disabled={submitting}>
            <legend className="text-panel text-ink">1 · {t('Ваше предложение', 'Your offer')}</legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="min-w-0 sm:col-span-2">
                <p className="text-sm font-medium text-body">{t('Направление партнёрства','Partner category')}</p>
                {/* The select is the control for keyboards and screen readers; the tiles are the same choice for a pointer. */}
                <div className="relative mt-2 grid grid-cols-1 gap-2 rounded-card sm:grid-cols-3 focus-within:ring-2 focus-within:ring-ocean focus-within:ring-offset-2">
                  <select aria-label={t('Направление партнёрства','Partner category')} className="sr-only" value={selectedTrack}
                    onChange={e => choose(supplyIntent(e.target.value, undefined).supply)}>
                    {tracks.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
                  </select>
                  {tracks.map(item => <button key={item.id} type="button" aria-hidden="true" tabIndex={-1} data-track={item.id}
                    onClick={() => choose(supplyIntent(item.id, undefined).supply)}
                    className={'min-h-14 rounded-card border px-4 py-3 text-left text-sm font-semibold cursor-pointer transition-colors ' + (item.id === selectedTrack
                      ? 'border-navy-surface bg-navy-surface text-white' : 'border-line bg-mist text-ink hover:border-ocean')}>
                    {item.title}
                  </button>)}
                </div>
              </div>
              {options.length > 1 && <label className="text-sm font-medium text-body min-w-0">
                {t('Специализация', 'Speciality')}
                <span className="relative mt-1 flex items-center justify-between gap-2 rounded-card border p-3 text-base text-ink focus-within:ring-2 focus-within:ring-brand">
                  <span aria-hidden="true">{listing.title}</span>
                  <ChevronDown aria-hidden="true" size={16} className="shrink-0 text-brand" />
                  <select className="absolute inset-0 w-full h-full cursor-pointer opacity-0" value={lane}
                    onChange={e => choose(e.target.value as SupplyLane)}>
                    {options.map(key => <option key={key} value={key}>{lanes[key].title}</option>)}
                  </select>
                </span>
              </label>}
            </div>
            <aside aria-live="polite" className="rounded-card bg-ocean-50/70 border border-ocean/20 p-4 text-sm leading-relaxed text-ink">
              {details.track==='property_owner' && <p className="mb-3" data-property-host="myUNO">
                {lane==='sales' || lane==='developer' ? t('Команда myUNO проверяет объявления и отвечает на вопросы покупателей. Для сдачи в аренду myUNO остаётся принимающей стороной.', 'Our myUNO team reviews listings and handles buyer enquiries. For properties also offered for rent, myUNO hosts every stay.')
                  : t('myUNO принимает гостей во всех объектах. Вы указываете точные сведения о жилье, тарифы и доступность. Наша команда проверяет каждое объявление перед публикацией.',
                  'myUNO hosts every stay. You provide accurate property details, rates and availability. Our team reviews each listing before publication.')}
              </p>}
              <strong>{t('Что подготовить','What to prepare')} · {listing.title}</strong>
              <ul className="my-2 space-y-1">
                {listing.prompts.map(prompt => <li key={prompt} className="flex gap-2 items-start">
                  <Check aria-hidden className="size-4 shrink-0 mt-1 text-brand" />{prompt}
                </li>)}
              </ul>
              <p>{t('Не прикладывайте паспортные и банковские данные.', 'Leave out identity documents and bank details.')}</p>
            </aside>
          </fieldset>
          {isAuthenticated && !accountsReady &&
            <p role="status" className="text-sm text-brand">{t('Проверяем ваши заявки. До окончания проверки можно сохранить черновик.', 'Checking your existing applications. You can save a draft while we check.')}</p>}
          {submittedNotice && (
            <div role="status" className="p-3.5 rounded-card bg-confirmed-50 border border-confirmed/25 text-xs text-confirmed flex items-center gap-2 font-medium">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{submittedNotice}</span>
            </div>
          )}

          {same && <p role="status" className="text-brand text-sm">{same.status === 'pending'
            ? t('Мы уже получили вашу заявку по этому направлению. Повторно отправлять её не нужно.', 'We have your application for this category. No need to reapply.')
            : same.status==='suspended'?t('Доступ приостановлен. Свяжитесь с командой платформы.','Access paused. Contact our team.'): t('Заявка уже одобрена. Откройте кабинет партнёра в списке заявок выше.', 'Already approved. Open the partner workspace above.')}</p>}
          {errorMsg && (
            <div id="partner-error" tabIndex={-1} role="alert" className="p-3.5 rounded-card bg-danger-50 border border-danger/25 text-xs text-danger font-medium">
              {errorMsg}
            </div>
          )}

          <fieldset disabled={submitting} className="min-w-0 space-y-4">
          <legend className="text-panel text-ink">2 · {t('Контакты и регион', 'Contact and area')}</legend>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <label className="space-y-1.5">
              <span className="text-muted font-medium block">
                {t('Название компании, бренд или имя собственника *', 'Company / Brand / Owner Name *')}
              </span>
              <input
                type="text"
                required
                autoComplete="organization" minLength={2} maxLength={160} value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="w-full bg-mist border border-ink/[0.14] rounded-ctl px-3 py-2 text-ink placeholder:text-subtle focus:border-brand"
              />
            </label>

            <label className="space-y-1.5">
              <span className="text-muted font-medium block">
                {t('Контактное лицо *', 'Primary Contact Name *')}
              </span>
              <input
                type="text"
                required
                autoComplete="name" maxLength={120} value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder={t('Имя и фамилия', 'Full name')}
                className="w-full bg-mist border border-ink/[0.14] rounded-ctl px-3 py-2 text-ink placeholder:text-subtle focus:border-brand"
              />
            </label>

            <label className="space-y-1.5">
              <span className="text-muted font-medium block">{t('Электронная почта *','Email *')}</span>
              <input
                type="email"
                required
                autoComplete="email" maxLength={160} value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="partner@domain.com"
                className="w-full bg-mist border border-ink/[0.14] rounded-ctl px-3 py-2 text-ink placeholder:text-subtle focus:border-brand"
              />
            </label>

            <label className="space-y-1.5">
              <span className="text-muted font-medium block">
                {t('Телефон или номер WhatsApp *', 'Phone / WhatsApp *')}
              </span>
              <input
                type="text"
                required
                inputMode="tel" autoComplete="tel" maxLength={60} value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);

                }}
                placeholder="+66 80 000 0000"
                className="w-full bg-mist border border-ink/[0.14] rounded-ctl px-3 py-2 text-ink placeholder:text-subtle font-mono focus:border-brand"
              />
            </label>

            {destinations.filter((d) => d.id === 'phuket').length === 1 && destinations.length <= 3 ? (
              <div className="space-y-1.5">
                <span className="text-muted font-medium block">
                  {t('Регион работы', 'Destination Market')}
                </span>
                <div className="w-full min-h-11 bg-mist border border-ink/[0.14] rounded-ctl px-3 py-2 text-ink font-medium flex items-center">
                  {localizeDestinationName('phuket', 'Phuket', locale)} ({t('Таиланд', 'Thailand')})
                </div>
              </div>
            ) : (
              <label className="space-y-1.5">
                <span className="text-muted font-medium block">
                  {t('Регион работы', 'Destination Market')}
                </span>
                <select
                  value={destinationId}
                  onChange={(e) => {
                    signal('intent', selectedTrack, e.target.value);
                    setDestinationId(e.target.value);
                    setSelectedDistricts([]);
                  }}
                  className="w-full bg-mist border border-ink/[0.14] rounded-ctl px-3 py-2 text-ink focus:border-brand"
                >
                  {destinations.map((dest) => (
                    <option key={dest.id} value={dest.id} className="bg-white text-ink">
                      {localizeDestinationName(dest.id, dest.name, locale)} ({dest.country})
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="space-y-1.5">
              <span className="text-muted font-medium block">
                {details.track === 'property_owner'
                  ? t('Количество объектов недвижимости', 'Number of Properties / Units')
                  : t('Количество услуг или программ', 'Number of Services / Experiences')}
              </span>
              <input
                type="number"
                min={1}
                max={5000}
                required step={1} value={Number.isNaN(unitOrServiceCount)?'':unitOrServiceCount}
                onChange={(e) => setUnitOrServiceCount(e.target.valueAsNumber)}
                className="w-full bg-mist border border-ink/[0.14] rounded-ctl px-3 py-2 text-ink font-mono tabular-nums focus:border-brand"
              />
            </label>
          </div>

          {/* Canonical Districts Selector */}
          {selectedDest && selectedDest.neighborhoods.length > 0 && (
            <details className="space-y-2 text-sm">
              <summary className="min-h-11 pt-3 cursor-pointer text-brand font-medium">
                {t('Районы работы (необязательно)', 'Districts served (optional)')} · {selectedDistricts.length}/15
              </summary>
              <div className="flex flex-wrap gap-2">
                {selectedDest.neighborhoods.map((n) => {
                  const active = selectedDistricts.includes(n.name);
                  return (
                    <button
                      key={n.name}
                      type="button"
                      disabled={!active && selectedDistricts.length >= 15}
                      aria-pressed={active}
                      onClick={() => toggleDistrict(n.name)}
                      className={`min-h-11 px-3 py-1.5 rounded-ctl border text-sm transition-colors cursor-pointer ${
                        active
                          ? 'bg-brand/10 border-brand text-brand font-semibold'
                          : 'bg-mist border-ink/[0.1] text-muted hover:text-ink hover:border-brand/40'
                      }`}
                    >
                      {n.name}
                    </button>
                  );
                })}
              </div>
            </details>
          )}
          </fieldset>

          <fieldset disabled={submitting} className="min-w-0 space-y-3">
          <legend className="text-panel text-ink">3 · {t('Условия и отправка', 'Terms and submission')}</legend>
          {manualConfirmation(lane) ?
            <p className="text-sm text-muted">{t('Запросы согласуются с вами индивидуально.', 'You review and confirm each enquiry individually.')}</p>
            :
          <div className="space-y-2.5 text-xs">
            <span className="text-muted font-medium block">
              {t('Как вы будете подтверждать бронирования', 'How will you confirm requests?')}
            </span>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <button
                type="button"
                aria-pressed={calendarPreference === 'platform_owned'}
                onClick={() => setCalendarPreference('platform_owned')}
                className={`p-3.5 rounded-ctl border text-left space-y-1 transition-colors cursor-pointer ${
                  calendarPreference === 'platform_owned'
                    ? 'bg-confirmed-50/60 border-brand text-ink'
                    : 'bg-mist border-ink/[0.1] text-muted hover:border-brand/35'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold text-ink">
                  <CalendarCheck2 className="w-4 h-4 text-confirmed" />
                  <span>{t('Календарь платформы', 'Platform calendar')}</span>
                </div>
                <p className="text-xs text-muted">
                  {t(
                    'Ведите свободные даты на платформе. Условия подтверждения определяются для каждого предложения.',
                    'Manage availability here. Set confirmation terms for each listing.'
                  )}
                </p>
              </button>

              <button
                type="button"
                aria-pressed={calendarPreference === 'partner_external'}
                onClick={() => setCalendarPreference('partner_external')}
                className={`p-3.5 rounded-ctl border text-left space-y-1 transition-colors cursor-pointer ${
                  calendarPreference === 'partner_external'
                    ? 'bg-ochre-50/70 border-ochre text-ink'
                    : 'bg-mist border-ink/[0.1] text-muted hover:border-ochre/40'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold text-ink">
                  <Clock className="w-4 h-4 text-ochre" />
                  <span>
                    {t('Свой календарь', 'My own calendar')}
                  </span>
                </div>
                <p className="text-xs text-muted">
                  {t(
                    'Проверяйте даты в своём календаре и отвечайте на каждый запрос. Если даты заняты, сообщите об этом гостю.',
                    'Check your calendar and reply to each request. Let the guest know if the dates are taken.'
                  )}
                </p>
              </button>
            </div>
          </div>

          }
          {!portfolioSummary.trim() && <button className="min-h-11 text-sm text-brand underline" type="button" onClick={()=>{
            setPortfolioSummary(template);
            document.getElementById('partner-description')?.focus();
          }}>{t('Вставить шаблон описания', 'Use an outline')}</button>}
          <label className="space-y-1.5 text-xs block">
            <span className="text-muted font-medium block">
              {t('Предложения, цены и условия *', 'Portfolio Details, Rates & Key Highlights *')}
            </span>
            <textarea
              required
              rows={4}
              id="partner-description" minLength={2} maxLength={1500 - prefix.length - (selectedTrack==='management_company' ? managerPrefix.length : 0)} value={portfolioSummary}
              onChange={(e) => setPortfolioSummary(e.target.value)}
              placeholder={template}
              className="w-full bg-mist border border-ink/[0.14] rounded-ctl px-3 py-2 text-ink placeholder:text-subtle focus:border-brand"
            />
          </label>

          {isAuthenticated && <div className="flex flex-wrap items-center gap-2 text-sm">
            <button type="button" className="min-h-11 border border-brand text-brand px-4 rounded-ctl" onClick={() => void save()}>
              {t('Сохранить черновик', 'Save draft')}
            </button>
            <p className="text-muted">{t('С контактами, только в этой вкладке до 24 часов или выхода из аккаунта.', 'Includes contact details. Kept in this tab for up to 24 hours or until sign-out.')}</p>
            {draftNotice && <p role="status" className="text-brand">{draftNotice}</p>}
          </div>}
          <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-line">
            <div className="text-xs text-muted">
              {!isAuthenticated
                ? t(
                    'Для сохранения заявки в личном кабинете потребуется вход через Google.',
                    'Google Sign-In is required to link your partner application to your account.'
                  )
                : t(
                    'После одобрения заявки вы сможете открыть кабинет партнёра и согласовать комиссию.',
                    'Once approved, your account unlocks the Partner Console and agreed commission rate.'
                  )}
            </div>
            <button
              type="submit"
              disabled={submitting || !!same || (isAuthenticated && !accountsReady)}
              className="px-5 py-2.5 bg-brand hover:bg-brand-hover disabled:opacity-50 text-white text-xs font-semibold rounded-ctl inline-flex items-center gap-2 cursor-pointer transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                {submitting
                  ? t('Отправляем…', 'Submitting...')
                  : !isAuthenticated
                    ? t('Войти и вернуться к заявке', 'Sign in, then confirm application')
                    : t('Отправить заявку партнёра', 'Submit Partner Application')}
              </span>
            </button>
          </div>
          </fieldset>
        </form>

        {/* Right Column: Commercial terms and operator contact */}
        <div className="lg:col-span-4 min-w-0 space-y-5">
          <div className="rounded-card bg-mist p-5 text-sm">
            <h3 className="text-subhead">{t('Условия сотрудничества', 'Partner onboarding')}</h3>
            <a href={waDirectUrl} target="_blank" rel="noopener noreferrer"
              className="flex items-center gap-2 text-brand min-h-11 hover:underline">
              <MessageCircle size={16} />{ADMIN_WHATSAPP_DISPLAY}
            </a>
            <a href={buildMailtoUrl(t('Условия сотрудничества', 'Partner onboarding'), enquiry)}
              className="flex items-center gap-2 text-brand min-h-11 hover:underline">
              <Mail size={16} />{ADMIN_CONTACT_EMAIL}
            </a>
          </div>
          <div className="bg-field border border-line rounded-card p-5 space-y-4 shadow-card lg:sticky lg:top-28">
            <h3 className="text-subhead text-ink">
              {t('Комиссии', 'Standard commissions')}
            </h3>
            <div className="space-y-2 text-xs">
              {(
                [
                  ['short_term_rental', t('Краткосрочная аренда', 'Short-Term Rentals')],
                  ['long_term_rental', t('Долгосрочная аренда', 'Long-Term Rentals')],
                  ['property_sale', t('Продажа недвижимости', 'Property Sales')],
                  ['local_service', t('Услуги на месте', 'Local services')],
                  ['experience_charter', t('Досуг, экскурсии и чартеры', 'Tours, activities and charters')],
                ] as const
              ).map(([key, label]) => (
                <div
                  key={key}
                  className="flex items-center justify-between py-2 border-b border-line-soft last:border-none"
                >
                  <span className="text-body">{label}</span>
                  <span className="font-mono font-semibold text-ochre tabular-nums">
                    {vDefaults[key]}%
                  </span>
                </div>
              ))}
            </div>
            <p className="text-xs text-muted leading-relaxed">
              {t(
                'Для эксклюзивных объектов, застройщиков и крупных операторов можем согласовать особую комиссию.',
                'Exclusive portfolios, developers, and volume operators can receive custom partner-level or listing-level commission overrides.'
              )}
            </p>
          </div>

        </div>
      </div>
    </div>
  );
}
