import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Car,
  CheckCircle,
  Clock,
  FileWarning,
  Flame,
  HeartPulse,
  Home,
  MapPin,
  MessageCircle,
  PhoneCall,
  PlaneLanding,
  Scale,
  ShieldCheck,
} from 'lucide-react';
import type { EmergencyCategory, EmergencyRequest } from '../types';
import { useLanguage, type AppLang } from '../i18n';
import { guideHref } from '../domain/lifeRoute';
import { useGuides } from '../services/guidesLive';
import {
  SOS_TEAM_SCOPE,
  SOS_TOPICS,
  sosGuides,
  getSosTopic,
  type SosTopicId,
} from '../domain/sosTopics';
import {
  ADMIN_WHATSAPP_DISPLAY,
  buildAdminWhatsAppUrl,
} from '../utils/contactRouting';
import { track } from '../utils/analytics';
import { enumLabel } from '../utils/enumLabels';
import { EmergencyCalls, PhuketHelp } from './PhuketHelp';
import { TeamContact } from './TeamContact';

const GooglePlacesSearchInput = React.lazy(
  () => import('./GooglePlacesSearchInput')
);

const TOPIC_ICONS: Record<SosTopicId, React.ComponentType<{ className?: string; strokeWidth?: number }>> = {
  accident: Car,
  medical: HeartPulse,
  border: PlaneLanding,
  police: Scale,
  passport: FileWarning,
  property: Home,
  safety: Flame,
};

function getCategoryLabel(cat: EmergencyCategory, lang: AppLang): string {
  const map: Record<EmergencyCategory, { ru: string; en: string }> = {
    medical: {
      ru: 'Медицинская помощь и сопровождение в больницу',
      en: 'Medical / Hospital Liaison',
    },
    legal: {
      ru: 'Помощь юриста, вопросы с полицией или миграционной службой',
      en: 'Legal / Police / Immigration',
    },
    property_emergency: {
      ru: 'Проблемы с электричеством, водой или кондиционером',
      en: 'Villa / Condo Emergency (Power, Water, AC)',
    },
    airport_crisis: {
      ru: 'Аэропорт и граница',
      en: 'Airport / Visa Border Issue',
    },
    general_sos: {
      ru: 'Другая срочная помощь',
      en: 'General Urgent Coordination',
    },
  };
  return map[cat][lang];
}

export interface SosEmergencyHubProps {
  selectedTopicId: SosTopicId;
  onSelectTopic: (topicId: SosTopicId) => void;
  onBackHome: () => void;
  destinationId: string;
  destinationName: string;
  isAuthenticated: boolean;
  userName: string;
  userPhone: string;
  myRequests: EmergencyRequest[];
  onRequireAuth: () => void;
  onSubmitEmergency: (params: {
    category: EmergencyCategory;
    urgency: EmergencyRequest['urgency'];
    contactPhone: string;
    locationText: string;
    description: string;
  }) => Promise<void>;
  onCancelRequest: (sosId: string) => Promise<void>;
}

export default function SosEmergencyHub({
  selectedTopicId,
  onSelectTopic,
  onBackHome,
  destinationId,
  destinationName,
  isAuthenticated,
  userName,
  userPhone,
  myRequests,
  onRequireAuth,
  onSubmitEmergency,
  onCancelRequest,
}: SosEmergencyHubProps) {
  const { lang, locale, t } = useLanguage();
  const activeTopic = getSosTopic(selectedTopicId);
  // The numbers and steps below are Thai. Elsewhere the page says so and keeps the team contact.
  const thai = destinationId !== 'bali';

  const actions = useRef<HTMLElement>(null);
  const [category, setCategory] = useState<EmergencyCategory>(
    activeTopic.emergencyCategory
  );
  const [urgency, setUrgency] = useState<EmergencyRequest['urgency']>(
    activeTopic.urgency
  );
  const [contactPhone, setContactPhone] = useState(userPhone || '');
  const [locationText, setLocationText] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedOk, setSubmittedOk] = useState(false);
  const [submitErr, setSubmitErr] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState('');
  const [cancelError, setCancelError] = useState('');

  const feedbackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setCategory(activeTopic.emergencyCategory);
    setUrgency(activeTopic.urgency);
  }, [activeTopic.id, activeTopic.emergencyCategory, activeTopic.urgency]);

  useEffect(() => {
    if (userPhone && !contactPhone) setContactPhone(userPhone);
  }, [userPhone, contactPhone]);

  useEffect(() => {
    if (submittedOk || submitErr) feedbackRef.current?.focus();
  }, [submittedOk, submitErr]);

  const activeUserTickets = isAuthenticated
    ? myRequests.filter(
        (r) =>
          r.destinationId === destinationId &&
          r.status !== 'cancelled' &&
          r.status !== 'resolved'
      )
    : [];

  async function cancelTicket(id: string) {
    if (cancelling) return;
    setCancelling(id);
    setCancelError('');
    try {
      await onCancelRequest(id);
    } catch {
      setCancelError(
        t(
          'Не удалось подтвердить отмену. Напишите нам в WhatsApp.',
          'Cancellation not confirmed. Contact the team via WhatsApp.'
        )
      );
    } finally {
      setCancelling('');
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting || submittedOk) return;
    setSubmitErr(null);
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    if (!contactPhone.trim() || !locationText.trim() || !description.trim()) {
      setSubmitErr(
        t(
          'Укажите телефон, местоположение и краткое описание ситуации.',
          'Enter your contact phone, location and a brief description.'
        )
      );
      return;
    }
    if (locationText.trim().length > 240) {
      setSubmitErr(
        t(
          'Сократите адрес до 240 символов.',
          'Shorten the address to 240 characters.'
        )
      );
      return;
    }
    setSubmitting(true);
    try {
      const topicPrefix = `[${t(activeTopic.titleRu, activeTopic.titleEn)}] `;
      const rawDesc = description.trim();
      await onSubmitEmergency({
        category,
        urgency,
        contactPhone: contactPhone.trim(),
        locationText: locationText.trim(),
        description: rawDesc.startsWith('[') ? rawDesc : topicPrefix + rawDesc,
      });
      setSubmittedOk(true);
      setLocationText('');
      setDescription('');
    } catch {
      setSubmitErr(
        t(
          'Отправка не подтверждена. Напишите нам напрямую в WhatsApp выше.',
          'Delivery not confirmed. Message us directly on WhatsApp above.'
        )
      );
    } finally {
      setSubmitting(false);
    }
  }

  const teamMessage = lang === 'ru' ? activeTopic.whatsappRu : activeTopic.whatsappEn;
  const whatsappHref = buildAdminWhatsAppUrl(teamMessage);
  const teamCan = SOS_TEAM_SCOPE.canRu.map((ru, i) => t(ru, SOS_TEAM_SCOPE.canEn[i]));
  const clicked = (channel: string) => () =>
    track('contact_click', { channel, kind: 'sos', project: activeTopic.id });
  const { rows: library } = useGuides();
  const guides = destinationId === 'phuket' ? sosGuides[activeTopic.id].flatMap((id) => library.filter((g) => g.id === id)) : [];
  const steps = activeTopic.stepsRu.map((ru, i) => t(ru, activeTopic.stepsEn[i]));

  return (
    <section
      data-sos-route
      aria-labelledby="sos-page-heading"
      className="py-4 sm:py-6 space-y-6"
    >
      {/* Top navigation & calm reassurance header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackHome}
          className="min-h-11 inline-flex items-center gap-2 text-sm font-semibold text-brand hover:underline cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" />
          <span>{t('На главную и к поиску', 'Back to search & home')}</span>
        </button>
      </div>

      <div className="rounded-sheet bg-field border border-danger/25 p-5 sm:p-7 space-y-5 shadow-card">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5 max-w-2xl">
            <h1 id="sos-page-heading" className="text-page text-ink">
              {t('Экстренная помощь', 'Emergency help')} · {destinationName}
            </h1>
            <p className="text-sm text-muted">
              {thai ? t(
                'При угрозе жизни сначала звоните в службу Таиланда. Потом напишите нам: подскажем, что делать дальше. Вход в аккаунт не нужен.',
                'In immediate danger, call Thailand emergency services first. Then message us for help with next steps. No sign-in needed.'
              ) : t(
                'При угрозе жизни звоните в местные экстренные службы. Не ждите ответа команды.',
                'In immediate danger call local emergency services. Do not wait for our team.'
              )}
            </p>
          </div>

        </div>

        {thai && <EmergencyCalls />}

        <a
          href={whatsappHref}
          onClick={clicked('whatsapp')}
          target="_blank"
          rel="noopener noreferrer"
          data-sos-team-whatsapp
          className="w-full sm:w-auto min-h-12 px-5 py-3 rounded-card bg-confirmed hover:opacity-95 text-white text-sm font-semibold inline-flex items-center justify-center gap-2.5 shadow-xs transition-opacity shrink-0 whitespace-nowrap"
        >
          <MessageCircle className="w-4 h-4 shrink-0" />
          <span>
            {t('Написать команде · WhatsApp', 'Message our team · WhatsApp')}
          </span>
        </a>

        <h2 className="text-section text-ink">
          {t(
            'Что произошло? Выберите ситуацию в одно нажатие',
            'What happened? Choose your situation in one tap'
          )}
        </h2>
        <div
          role="group"
          aria-label={t('Категории экстренных ситуаций', 'Emergency categories')}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5"
        >
          {SOS_TOPICS.map((topic) => {
            const Icon = TOPIC_ICONS[topic.id];
            const selected = topic.id === activeTopic.id;
            return (
              <button
                key={topic.id}
                type="button"
                data-sos-topic={topic.id}
                aria-pressed={selected}
                onClick={() => {
                  onSelectTopic(topic.id);
                  // On a phone the steps are below the seven situations: without this a tap looks like nothing happened.
                  requestAnimationFrame(() => actions.current?.scrollIntoView({ block: 'start' }));
                }}
                className={`min-h-[68px] p-3.5 rounded-ctl border text-left flex items-start gap-3 transition-colors cursor-pointer ${
                  selected
                    ? 'bg-white border-danger ring-2 ring-danger/20 shadow-xs'
                    : 'bg-white/90 border-line hover:border-danger/45 hover:bg-white'
                }`}
              >
                <span
                  className={`w-10 h-10 rounded-card grid place-items-center shrink-0 ${
                    selected
                      ? 'bg-danger text-white'
                      : 'bg-danger-50 text-danger'
                  }`}
                >
                  <Icon className="w-5 h-5" strokeWidth={1.85} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-1.5">
                    <span className="text-sm font-semibold text-ink leading-snug">
                      {t(topic.titleRu, topic.titleEn)}
                    </span>
                    {thai && <span className="text-xs font-mono font-bold tabular-nums text-danger shrink-0">
                      {topic.hotline}
                    </span>}
                  </span>
                  {thai && <span className="block text-xs text-muted mt-0.5 leading-snug">
                    {t(topic.shortRu, topic.shortEn)}
                  </span>}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected SOS Topic Immediate Action & Guidance */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-5">
          {thai && <section
            ref={actions}
            aria-label={t('Немедленные действия', 'Immediate actions')}
            className="scroll-mt-20 rounded-sheet bg-white border border-line p-5 sm:p-6 space-y-5"
          >
            <div className="space-y-1">
              <p className="text-xs font-semibold text-danger">
                {t('Выбранная ситуация', 'Selected situation')}
              </p>
              <h2 className="text-section text-ink">
                {t(activeTopic.titleRu, activeTopic.titleEn)}
              </h2>
            </div>

            {/* Direct zero-barrier calls & team WhatsApp */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <a
                href={`tel:${activeTopic.hotline}`}
                className="min-h-13 px-4 py-3 rounded-card bg-danger hover:opacity-95 text-white font-semibold flex items-center justify-between gap-3 transition-opacity"
              >
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  <PhoneCall className="w-5 h-5 shrink-0" />
                  <span className="text-sm leading-tight">
                    <span className="block font-bold">
                      {t('Позвонить ', 'Call ')}
                      <span className="font-mono tabular-nums">{activeTopic.hotline}</span>
                    </span>
                    <span className="block text-xs text-white/90 font-normal">
                      {t(activeTopic.hotlineLabelRu, activeTopic.hotlineLabelEn)}
                    </span>
                  </span>
                </span>
                <span className="font-mono text-lg font-bold tabular-nums shrink-0">
                  {activeTopic.hotline}
                </span>
              </a>

              <a
                href={whatsappHref}
                onClick={clicked('whatsapp')}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-13 px-4 py-3 rounded-card bg-brand hover:bg-brand-hover text-white font-semibold flex items-center justify-between gap-3 transition-colors"
              >
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  <MessageCircle className="w-5 h-5 shrink-0" />
                  <span className="text-sm leading-tight">
                    <span className="block font-bold">
                      {t('Написать нашей команде', 'Message our team')}
                    </span>
                    <span className="block text-xs text-white/85 font-normal">
                      WhatsApp {ADMIN_WHATSAPP_DISPLAY}
                    </span>
                  </span>
                </span>
                <span aria-hidden="true" className="text-base shrink-0">→</span>
              </a>
            </div>

            {activeTopic.secondaryHotline && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-card bg-mist px-4 py-3 text-sm">
                <span className="text-muted">
                  {t('Дополнительная профильная линия Таиланда:', 'Secondary official hotline:')}
                </span>
                <a
                  href={`tel:${activeTopic.secondaryHotline.number}`}
                  className="min-h-11 inline-flex items-center gap-2 font-semibold text-danger hover:underline"
                >
                  <PhoneCall className="w-4 h-4 shrink-0" />
                  <span>
                    {t(
                      activeTopic.secondaryHotline.labelRu,
                      activeTopic.secondaryHotline.labelEn
                    )}{' '}
                    ·{' '}
                    <strong className="font-mono tabular-nums">
                      {activeTopic.secondaryHotline.number}
                    </strong>
                  </span>
                </a>
              </div>
            )}

            {/* Thai phrase card for officer / staff */}
            {activeTopic.thaiPhrase && (
              <div
                data-sos-thai-card
                className="rounded-card bg-brand-50/70 border border-brand/20 p-4 space-y-1.5"
              >
                <p className="text-xs font-semibold text-brand">
                  {t(
                    activeTopic.thaiPhrase.noteRu,
                    activeTopic.thaiPhrase.noteEn
                  )}
                </p>
                <p
                  lang="th"
                  className="text-lg sm:text-xl font-semibold text-ink leading-relaxed select-all"
                >
                  {activeTopic.thaiPhrase.th}
                </p>
              </div>
            )}

            {/* 3 clear steps */}
            <div className="space-y-2.5">
              <h3 className="text-subhead text-ink">
                {t('Что сделать прямо сейчас', 'Immediate steps right now')}
              </h3>
              <ol className="space-y-2.5 text-sm text-ink">
                {steps.map((step, idx) => (
                  <li
                    key={idx}
                    className="flex items-start gap-3 rounded-card bg-mist/80 p-3.5"
                  >
                    <span className="w-6 h-6 rounded-full bg-white border border-line text-xs font-bold tabular-nums text-brand grid place-items-center shrink-0 mt-0.5">
                      {idx + 1}
                    </span>
                    <span className="leading-relaxed">{step}</span>
                  </li>
                ))}
              </ol>
            </div>
            {guides.length > 0 && (
              <div data-sos-guides className="space-y-1">
                <h3 className="text-subhead text-ink">{t('Гиды', 'Guides')}</h3>
                {guides.map((g) => (
                  <a key={g.id} href={guideHref(g.id, locale)} className="flex min-h-11 items-center gap-2 text-sm font-semibold text-ocean hover:underline">
                    <span lang={lang === 'en' && !g.en ? 'ru' : undefined}>{lang === 'ru' ? g.title : g.en ? t(g.title, g.en.title) : g.title}</span>
                    {lang === 'en' && !g.en && <span className="text-xs font-normal text-muted">{t('На русском', 'In Russian')}</span>}
                  </a>
                ))}
              </div>
            )}
          </section>}

          {/* What our team does, honestly, and every way to reach it */}
          <section
            data-sos-team
            aria-labelledby="sos-team-heading"
            className="rounded-card bg-white border border-line p-5 sm:p-6 space-y-4"
          >
            <div className="space-y-1.5">
              <h2 id="sos-team-heading" className="text-panel text-ink">
                {t('Чем поможет наша команда', 'How our team can help')}
              </h2>
              <p data-sos-not-emergency className="text-sm font-semibold text-danger">
                {t(SOS_TEAM_SCOPE.notRu, SOS_TEAM_SCOPE.notEn)}
              </p>
            </div>
            <ul className="space-y-1.5 text-sm text-ink">
              {teamCan.map((line) => (
                <li key={line} className="flex items-start gap-2">
                  <CheckCircle className="w-4 h-4 text-confirmed shrink-0 mt-0.5" />
                  <span>{line}</span>
                </li>
              ))}
            </ul>
            <p className="text-xs text-muted inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 shrink-0" />
              {t(SOS_TEAM_SCOPE.hoursRu, SOS_TEAM_SCOPE.hoursEn)}
            </p>
            <TeamContact
              locale={locale}
              message={teamMessage}
              onChannel={(channel) => clicked(channel)()}
            />
          </section>

          {/* Written request to the team, tracked in the account */}
          <section
            aria-label={t('Заявка команде через сайт', 'Request to our team')}
            className="rounded-sheet bg-white border border-line p-5 sm:p-6 space-y-4"
          >
            <div className="space-y-1">
              <h2 className="text-panel text-ink">
                {t(
                  'Написать команде через сайт',
                  'Write to our team here'
                )}
              </h2>
              <p className="text-sm text-muted">
                {t(
                  'Удобно, если плохая связь или нужно передать подробности. Ответим в WhatsApp или по телефону, который вы укажете. Статус заявки виден в кабинете.',
                  'Useful on a weak connection or to share details. We reply on WhatsApp or the phone you give. The request status shows in your account.'
                )}
              </p>
            </div>

            {activeUserTickets.length > 0 && (
              <div className="space-y-2.5">
                <span className="text-xs font-semibold text-brand block">
                  {t('Ваши открытые заявки', 'Your open requests')}
                </span>
                {activeUserTickets.map((req) => (
                  <div
                    key={req.id}
                    className="p-3.5 rounded-card border border-line bg-mist space-y-2 text-sm"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-ink">
                        {getCategoryLabel(req.category, lang)}
                      </span>
                      <span className="text-xs text-danger font-semibold">
                        {enumLabel(req.status, t)}
                      </span>
                    </div>
                    <p className="text-muted text-xs">{req.description}</p>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted pt-1 border-t border-line">
                      <span>
                        {req.assignedStaffName
                          ? t(
                              `Отвечает: ${req.assignedStaffName}`,
                              `Handled by: ${req.assignedStaffName}`
                            )
                          : t(
                              'Ждём ответа команды',
                              'Waiting for our team to reply'
                            )}
                      </span>
                      {req.status === 'new' && (
                        <button
                          type="button"
                          disabled={!!cancelling}
                          onClick={() => void cancelTicket(req.id)}
                          className="min-h-11 text-danger hover:underline cursor-pointer"
                        >
                          {t('Отменить', 'Cancel')}
                        </button>
                      )}
                    </div>
                    {req.dispatchNotes && (
                      <p className="text-xs text-confirmed">
                        {t('Комментарий команды:', 'Team note:')} {req.dispatchNotes}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}

            {cancelError && (
              <p role="alert" className="text-sm text-danger">
                {cancelError}
              </p>
            )}

            {submittedOk && (
              <div
                role="status"
                tabIndex={-1}
                ref={feedbackRef}
                className="p-4 rounded-card bg-confirmed/10 border border-confirmed/30 flex items-center gap-2.5 text-sm text-confirmed"
              >
                <CheckCircle className="w-5 h-5 text-confirmed shrink-0" />
                <span>
                  {t(
                    'Заявка у команды. Ответим, как только увидим. При угрозе жизни звоните в экстренную службу сами.',
                    'Your request is with our team. We reply as soon as we see it. In danger, call emergency services yourself.'
                  )}
                </span>
              </div>
            )}

            {submittedOk && (
              <button
                type="button"
                className="min-h-11 text-sm font-semibold text-brand underline cursor-pointer"
                onClick={() => setSubmittedOk(false)}
              >
                {t('Отправить ещё одну заявку', 'Send another request')}
              </button>
            )}

            {submitErr && (
              <div
                role="alert"
                ref={feedbackRef}
                tabIndex={-1}
                className="p-3.5 rounded-card bg-danger-50 border border-danger/30 text-sm text-danger"
              >
                {submitErr}
              </div>
            )}

            {!isAuthenticated ? (
              <div className="p-5 rounded-card border border-line bg-mist space-y-3">
                <div className="flex items-start gap-3">
                  <ShieldCheck className="w-6 h-6 text-brand shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <h3 className="text-subhead text-ink">
                      {t(
                        'Звонок и WhatsApp работают без входа',
                        'Calls and WhatsApp work without sign-in'
                      )}
                    </h3>
                    <p className="text-xs text-muted leading-relaxed">
                      {t(
                        'Войдите, если хотите написать через сайт и видеть статус заявки в кабинете.',
                        'Sign in to write here and follow the request in your account.'
                      )}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={onRequireAuth}
                    className="min-h-11 px-4 py-2.5 rounded-ctl bg-white border border-line hover:border-brand text-ink text-sm font-semibold cursor-pointer"
                  >
                    {t('Войти и написать через сайт', 'Sign in to write here')}
                  </button>
                </div>
              </div>
            ) : (
              !submittedOk && (
                <form onSubmit={handleSubmit} className="space-y-4 text-sm">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="sos-hub-phone"
                        className="text-xs font-semibold text-muted block mb-1"
                      >
                        {t(
                          'WhatsApp, Telegram или телефон *',
                          'WhatsApp / Direct Phone *'
                        )}
                      </label>
                      <input
                        id="sos-hub-phone"
                        type="text"
                        maxLength={60}
                        autoComplete="tel"
                        required
                        placeholder="+66 8X XXX XXXX"
                        value={contactPhone}
                        onChange={(e) => setContactPhone(e.target.value)}
                        className="w-full min-h-11 px-3.5 py-2 bg-mist border border-line rounded-ctl text-ink font-mono text-base"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="sos-hub-location"
                        className="text-xs font-semibold text-muted block mb-1"
                      >
                        <MapPin className="w-3.5 h-3.5 inline mr-1" />
                        {t('Где вы находитесь? *', 'Where are you? *')}
                      </label>
                      <React.Suspense
                        fallback={
                          <input
                            id="sos-hub-location"
                            required
                            maxLength={240}
                            value={locationText}
                            onChange={(e) => setLocationText(e.target.value)}
                            className="w-full min-h-11 px-3.5 py-2 bg-mist border border-line rounded-ctl text-base"
                          />
                        }
                      >
                        <GooglePlacesSearchInput
                          id="sos-hub-location"
                          destinationId={destinationId}
                          required
                          enableGps
                          placeholder={t(
                            'Район, отель, аэропорт Пхукета или кнопка GPS',
                            'District, hotel, HKT airport or GPS pin'
                          )}
                          value={locationText}
                          onChange={setLocationText}
                          onSelectPlace={(place) =>
                            setLocationText(place.formattedAddress || place.name)
                          }
                          inputClassName="w-full min-h-11 text-base px-3 py-2 pl-9 bg-mist border border-line rounded-card text-ink"
                        />
                      </React.Suspense>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="sos-hub-description"
                      className="text-xs font-semibold text-muted block mb-1"
                    >
                      {t(
                        'Коротко опишите ситуацию *',
                        'Briefly describe what happened *'
                      )}
                    </label>
                    <textarea
                      id="sos-hub-description"
                      required
                      rows={3}
                      maxLength={1400}
                      placeholder={t(
                        'Что случилось и какая помощь нужна в первую очередь. Не указывайте паспортные данные и реквизиты карт.',
                        `Describe what happened for ${userName || 'our team'}. Do not include passport numbers or card details.`
                      )}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      className="w-full min-h-11 text-base px-3.5 py-2.5 bg-mist border border-line rounded-ctl text-ink"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-line">
                    <span className="text-xs text-muted inline-flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-danger shrink-0" />
                      {thai ? t(
                        'Заявка приходит нашей команде. Скорую и полицию она не вызывает: звоните 1669 / 191.',
                        'Goes to our team only. It does not call an ambulance or police: dial 1669 / 191.'
                      ) : t(
                        'Обращение получит наша команда. Чтобы вызвать скорую, полицию или пожарных, позвоните им напрямую.',
                        'Goes to our team only. Call emergency services directly.'
                      )}
                    </span>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="min-h-11 px-5 py-2.5 bg-danger hover:opacity-95 text-white font-semibold rounded-ctl cursor-pointer disabled:opacity-60"
                    >
                      {submitting
                        ? t('Отправляем…', 'Sending…')
                        : t('Отправить команде', 'Send to our team')}
                    </button>
                  </div>
                </form>
              )
            )}
          </section>
        </div>

        {/* Right column: Full Phuket Emergency Directory */}
        <div className="lg:col-span-5 space-y-4">
          {thai ? (
            <PhuketHelp />
          ) : (
            <p role="alert" className="p-4 rounded-card bg-danger-50 text-danger font-semibold text-sm">
              {t(
                `Экстренная помощь · ${destinationName}: при угрозе жизни звоните в местные экстренные службы.`,
                `Emergency help · ${destinationName}: in immediate danger call local emergency services.`
              )}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
