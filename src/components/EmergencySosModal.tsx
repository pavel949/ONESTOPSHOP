import {PhuketHelp} from './PhuketHelp';
import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  AlertTriangle,
  X,
  CheckCircle,
  PhoneCall,
  Clock,
  ShieldCheck,
  MapPin,
  MessageCircle,
} from 'lucide-react';
import { EmergencyRequest, EmergencyCategory, StaffMember } from '../types';
import { useLanguage, AppLang } from '../i18n';
import GooglePlacesSearchInput from './GooglePlacesSearchInput';
import { ADMIN_WHATSAPP_DISPLAY, buildAdminWhatsAppUrl } from '../utils/contactRouting';
import { enumLabel } from '../utils/enumLabels';

interface EmergencySosModalProps {
  isOpen: boolean;
  onGuide?:()=>void;
  onClose: () => void;
  destinationId: string;
  destinationName: string;
  isAuthenticated: boolean;
  userName: string;
  userPhone: string;
  staffRoster: StaffMember[];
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

export default function EmergencySosModal({
  isOpen,
  onGuide,
  onClose,
  destinationId,
  destinationName,
  isAuthenticated,
  userName,
  userPhone,
  staffRoster,
  myRequests,
  onRequireAuth,
  onSubmitEmergency,
  onCancelRequest,
}: EmergencySosModalProps) {
  const { lang, t } = useLanguage();
  const [category, setCategory] = useState<EmergencyCategory>('medical');
  const [urgency, setUrgency] = useState<EmergencyRequest['urgency']>('critical');
  const [contactPhone, setContactPhone] = useState(userPhone || '');
  const [locationText, setLocationText] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedOk, setSubmittedOk] = useState(false);
  const [submitErr, setSubmitErr] = useState<string | null>(null);

  useEffect(() => {
    if (userPhone) {
      setContactPhone((prev) => prev || userPhone);
    }
  }, [userPhone, isOpen]);

  const activeOnDutyCount = staffRoster.filter(
    (s) => s.destinationId === destinationId && s.shiftStatus === 'on_duty'
  ).length;

  const activeUserTickets = myRequests.filter(
    (r) => r.status !== 'cancelled' && r.status !== 'resolved'
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitErr(null);
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    if (!locationText.trim() || !description.trim()) return;
    setSubmitting(true);
    try {
      await onSubmitEmergency({
        category,
        urgency,
        contactPhone: contactPhone.trim() || userPhone || 'Account Contact',
        locationText: locationText.trim(),
        description: description.trim(),
      });
      setSubmittedOk(true);
      setLocationText('');
      setDescription('');
      setTimeout(() => setSubmittedOk(false), 3000);
    } catch (err: unknown) {
      setSubmitErr(
        err instanceof Error
          ? err.message
          : t('Не удалось отправить запрос. Позвоните или напишите нам в WhatsApp.', 'Failed to send SOS request.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-start justify-center p-4 z-50 overflow-y-auto"
        >
          <motion.div
            initial={{ scale: 0.97, y: 10 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.97, y: 10 }}
            transition={{ duration: 0.16 }}
            className="bg-white border border-rose-500/30 rounded-xl max-w-xl w-full overflow-hidden my-6 text-xs"
          >
            {/* Header */}
            <div className="px-6 py-4 bg-[#FDECEC] border-b border-rose-500/20 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="w-5 h-5 text-danger shrink-0" />
                <div>
                  <h2 className="text-panel text-ink">
                    {t(
                      `Срочная помощь · ${destinationName}`,
                      `Urgent help · ${destinationName}`
                    )}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="text-muted hover:text-ink cursor-pointer"
                aria-label={t('Закрыть окно SOS', 'Close SOS Dialog')}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              {destinationId==='phuket'&&<><PhuketHelp/>{onGuide&&<button type="button" className="text-brand font-semibold underline min-h-11" onClick={onGuide}>{t('Инструкции при ДТП, болезни и других происшествиях','Guides for accidents, illness and other emergencies')} →</button>}</>}
              {/* Active SOS Tickets for Current User */}
              {activeUserTickets.length > 0 && (
                <div className="space-y-2.5">
                  <span className="text-xs font-semibold text-brand block">
                    {t('Ваши активные обращения', 'Your Active Dispatch Requests')}
                  </span>
                  {activeUserTickets.map((req) => (
                    <div
                      key={req.id}
                      className="p-3.5 rounded-lg border border-ink/[0.1] bg-mist space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-ink">
                          {getCategoryLabel(req.category, lang)}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-rose-500/15 text-danger font-medium capitalize">
                          {enumLabel(req.status, t)}
                        </span>
                      </div>
                      <p className="text-muted">{req.description}</p>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted pt-1 border-t border-ink/[0.06]">
                        <span>
                          {req.assignedStaffName
                            ? t(`Ваш координатор: ${req.assignedStaffName}`, `Assigned: ${req.assignedStaffName}`)
                            : t(
                                `Обращение принято. Ориентировочное время ответа — ${req.slaTargetMinutes} мин`,
                                `Routing to ${destinationName} Duty Lead (${req.slaTargetMinutes}m SLA)`
                              )}
                        </span>
                        {req.status === 'new' && (
                          <button
                            type="button"
                            onClick={() => void onCancelRequest(req.id)}
                            className="text-danger hover:underline cursor-pointer"
                          >
                            {t('Отменить', 'Cancel Request')}
                          </button>
                        )}
                      </div>
                      {req.dispatchNotes && (
                        <p className="text-xs text-confirmed">
                          {t('Комментарий координатора:', 'Dispatcher note:')} {req.dispatchNotes}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {submittedOk && (
                <div className="p-4 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center gap-2.5 text-confirmed">
                  <CheckCircle className="w-5 h-5 text-confirmed shrink-0" />
                  <span>
                    {t(
                      `Обращение отправлено. Если есть угроза жизни, сразу звоните в экстренную службу. Не ждите ответа в чате.`,
                      `Request recorded. For life-threatening emergencies, call local emergency services immediately.`
                    )}
                  </span>
                </div>
              )}

              {submitErr && (
                <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-danger">
                  {submitErr}
                </div>
              )}

              {!isAuthenticated ? (
                <div className="p-6 rounded-lg border border-ink/[0.1] bg-mist text-center space-y-3">
                  <ShieldCheck className="w-8 h-8 text-brand mx-auto" />
                  <h3 className="text-subhead text-ink">
                    {t(
                      'Войдите, чтобы отправить обращение',
                      'Sign in to send the team a request'
                    )}
                  </h3>
                  <p className="text-muted leading-relaxed">
                    {t(
                      'Для звонка и WhatsApp вход не нужен.',
                      'Calls and WhatsApp do not require sign-in.'
                    )}
                  </p>
                  <div className="flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      onClick={onRequireAuth}
                      className="px-5 py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-semibold rounded-md cursor-pointer"
                    >
                      {t('Войти и продолжить', 'Sign in for a request')}
                    </button>
                    <a
                      href={buildAdminWhatsAppUrl(`URGENT SOS (${destinationName}): Please contact me immediately.`)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-md inline-flex items-center gap-1.5"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>WhatsApp {ADMIN_WHATSAPP_DISPLAY}</span>
                    </a>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-muted block mb-1">
                        {t('Какая помощь нужна?', 'Incident Type')}
                      </label>
                      <select
                        value={category}
                        onChange={(e) => setCategory(e.target.value as EmergencyCategory)}
                        className="w-full px-3 py-2 bg-mist border border-ink/[0.1] rounded-md text-ink"
                      >
                        {(
                          ['medical', 'legal', 'property_emergency', 'airport_crisis', 'general_sos'] as EmergencyCategory[]
                        ).map((k) => (
                          <option key={k} value={k}>
                            {getCategoryLabel(k, lang)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-muted block mb-1">
                        {t('Насколько срочно?', 'Urgency & Response SLA')}
                      </label>
                      <select
                        value={urgency}
                        onChange={(e) =>
                          setUrgency(e.target.value as EmergencyRequest['urgency'])
                        }
                        className="w-full px-3 py-2 bg-mist border border-ink/[0.1] rounded-md text-ink"
                      >
                        <option value="critical">
                          {t('Очень срочно · желательно в течение 10 минут', 'Critical (10-min callback)')}
                        </option>
                        <option value="high">
                          {t('Срочно · желательно в течение 15 минут', 'High (15-min callback)')}
                        </option>
                        <option value="standard">
                          {t('Могу подождать до 30 минут', 'Standard (30-min callback)')}
                        </option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-muted block mb-1 flex items-center gap-1">
                        <PhoneCall className="w-3.5 h-3.5" />{' '}
                        {t('WhatsApp, Telegram или телефон *', 'WhatsApp / Direct Phone *')}
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="+66 8X XXX XXXX"
                        value={contactPhone}
                        onChange={(e) => setContactPhone(e.target.value)}
                        className="w-full px-3 py-2 bg-mist border border-ink/[0.1] rounded-md text-ink font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-muted block mb-1 flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5" />{' '}
                        {t('Где вы находитесь? *', 'Exact Location / Villa *')}
                      </label>
                      <GooglePlacesSearchInput
                        destinationId={destinationId}
                        required
                        enableGps
                        placeholder={t('Адрес, название отеля или ближайший ориентир', 'Address, villa or “use my location”')}
                        value={locationText}
                        onChange={setLocationText}
                        onSelectPlace={(place) => setLocationText(place.formattedAddress || place.name)}
                        inputClassName="w-full px-3 py-2 pl-9 bg-mist border border-ink/[0.1] rounded-md text-ink"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-muted block mb-1">
                      {t(
                        'Что произошло и какая помощь нужна? *',
                        'What happened & immediate assistance needed *'
                      )}
                    </label>
                    <textarea
                      required
                      rows={3}
                      maxLength={1400}
                      placeholder={t(
                        `Коротко опишите, что случилось. Не указывайте паспортные данные и реквизиты карты.`,
                        `Describe situation for ${userName || 'our team'} (symptoms, police/lease issue, or urgent villa failure)...`
                      )}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      className="w-full px-3 py-2 bg-mist border border-ink/[0.1] rounded-md text-ink"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-line">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="text-muted inline-flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-danger" />
                        {t('Обращение получит наша команда. Чтобы вызвать скорую, полицию или пожарных, позвоните им напрямую.','Requests do not dispatch emergency services')}
                      </span>
                      <a
                        href={buildAdminWhatsAppUrl(
                          t('Нужна срочная помощь','I need urgent assistance')
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-confirmed hover:underline inline-flex items-center gap-1 font-medium"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>WA {ADMIN_WHATSAPP_DISPLAY}</span>
                      </a>
                    </div>
                    <button
                      type="submit"
                      disabled={submitting}
                      className="px-5 py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-semibold rounded-md cursor-pointer disabled:opacity-60"
                    >
                      {submitting
                        ? t('Отправляем…', 'Dispatching...')
                        : t('Отправить заявку команде', 'Send team request')}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
