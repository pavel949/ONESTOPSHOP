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
      ru: 'Медицина / Сопровождение в госпиталь',
      en: 'Medical / Hospital Liaison',
    },
    legal: {
      ru: 'Юристы / Полиция / Иммиграция',
      en: 'Legal / Police / Immigration',
    },
    property_emergency: {
      ru: 'Авария на вилле / в кондо (свет, вода, AC)',
      en: 'Villa / Condo Emergency (Power, Water, AC)',
    },
    airport_crisis: {
      ru: 'Аэропорт / Проблема на границе',
      en: 'Airport / Visa Border Issue',
    },
    general_sos: {
      ru: 'Срочная координация на месте',
      en: 'General Urgent Coordination',
    },
  };
  return map[cat][lang];
}

export default function EmergencySosModal({
  isOpen,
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
          : t('Не удалось отправить SOS-запрос.', 'Failed to send SOS request.')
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
          className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50 overflow-y-auto"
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
                <AlertTriangle className="w-5 h-5 text-[#C53030] shrink-0" />
                <div>
                  <h2 className="text-panel text-[#14171A]">
                    {t(
                      `Экстренная линия 24/7 · ${destinationName}`,
                      `24/7 Emergency Support Line · ${destinationName}`
                    )}
                  </h2>
                  <p className="text-[11px] text-[#C53030]/80">
                    {t(
                      `Команда 40+ на острове · ${activeOnDutyCount} дежурных координаторов на смене`,
                      `40+ On-Island Team · ${activeOnDutyCount} active dispatch leads on shift now`
                    )}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="text-[#5E666E] hover:text-[#14171A] cursor-pointer"
                aria-label={t('Закрыть окно SOS', 'Close SOS Dialog')}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              {/* Active SOS Tickets for Current User */}
              {activeUserTickets.length > 0 && (
                <div className="space-y-2.5">
                  <span className="text-[11px] font-semibold text-[#0F4C4C] block">
                    {t('Ваши активные обращения', 'Your Active Dispatch Requests')}
                  </span>
                  {activeUserTickets.map((req) => (
                    <div
                      key={req.id}
                      className="p-3.5 rounded-lg border border-[#14171A]/[0.1] bg-[#FAF8F4] space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#14171A]">
                          {getCategoryLabel(req.category, lang)}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-rose-500/15 text-[#C53030] font-medium capitalize">
                          {enumLabel(req.status, t)}
                        </span>
                      </div>
                      <p className="text-[#5E666E]">{req.description}</p>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5E666E] pt-1 border-t border-[#14171A]/[0.06]">
                        <span>
                          {req.assignedStaffName
                            ? t(`Назначен: ${req.assignedStaffName}`, `Assigned: ${req.assignedStaffName}`)
                            : t(
                                `Направлено дежурному (${req.slaTargetMinutes} мин SLA)`,
                                `Routing to ${destinationName} Duty Lead (${req.slaTargetMinutes}m SLA)`
                              )}
                        </span>
                        {req.status === 'new' && (
                          <button
                            type="button"
                            onClick={() => void onCancelRequest(req.id)}
                            className="text-[#C53030] hover:underline cursor-pointer"
                          >
                            {t('Отменить', 'Cancel Request')}
                          </button>
                        )}
                      </div>
                      {req.dispatchNotes && (
                        <p className="text-[11px] text-[#157F56]">
                          {t('Комментарий координатора:', 'Dispatcher note:')} {req.dispatchNotes}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {submittedOk && (
                <div className="p-4 rounded-lg bg-emerald-500/10 border border-emerald-500/30 flex items-center gap-2.5 text-[#157F56]">
                  <CheckCircle className="w-5 h-5 text-[#157F56] shrink-0" />
                  <span>
                    {t(
                      `Сигнал SOS принят! Дежурный координатор (${destinationName}) уже получил данные и свяжется с вами.`,
                      `SOS alert received. Our ${destinationName} duty dispatcher has been alerted for immediate callback.`
                    )}
                  </span>
                </div>
              )}

              {submitErr && (
                <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-[#C53030]">
                  {submitErr}
                </div>
              )}

              {!isAuthenticated ? (
                <div className="p-6 rounded-lg border border-[#14171A]/[0.1] bg-[#FAF8F4] text-center space-y-3">
                  <ShieldCheck className="w-8 h-8 text-[#0F4C4C] mx-auto" />
                  <h3 className="text-subhead text-[#14171A]">
                    {t(
                      'Войдите через Google для вызова помощи 24/7',
                      'Sign in with Google for Instant 24/7 Dispatch'
                    )}
                  </h3>
                  <p className="text-[#5E666E] leading-relaxed">
                    {t(
                      'Авторизация нужна, чтобы медики, юристы и дежурные координаторы мгновенно получили ваши контакты и адрес объекта.',
                      'Emergency tickets require verified account authentication so medical, legal, and property responders can verify your location and villa records immediately.'
                    )}
                  </p>
                  <div className="flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      onClick={onRequireAuth}
                      className="px-5 py-2.5 bg-rose-600 hover:bg-rose-500 text-white font-semibold rounded-md cursor-pointer"
                    >
                      {t('Войти и вызвать помощь 24/7', 'Sign In to Dispatch 24/7 Help')}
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
                      <label className="text-[#5E666E] block mb-1">
                        {t('Тип ситуации', 'Incident Type')}
                      </label>
                      <select
                        value={category}
                        onChange={(e) => setCategory(e.target.value as EmergencyCategory)}
                        className="w-full px-3 py-2 bg-[#FAF8F4] border border-[#14171A]/[0.1] rounded-md text-[#14171A]"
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
                      <label className="text-[#5E666E] block mb-1">
                        {t('Срочность и время отклика', 'Urgency & Response SLA')}
                      </label>
                      <select
                        value={urgency}
                        onChange={(e) =>
                          setUrgency(e.target.value as EmergencyRequest['urgency'])
                        }
                        className="w-full px-3 py-2 bg-[#FAF8F4] border border-[#14171A]/[0.1] rounded-md text-[#14171A]"
                      >
                        <option value="critical">
                          {t('Критическая (звонок за 10 мин)', 'Critical (10-min callback)')}
                        </option>
                        <option value="high">
                          {t('Высокая (звонок за 15 мин)', 'High (15-min callback)')}
                        </option>
                        <option value="standard">
                          {t('Стандартная (до 30 мин)', 'Standard (30-min callback)')}
                        </option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-[#5E666E] block mb-1 flex items-center gap-1">
                        <PhoneCall className="w-3.5 h-3.5" />{' '}
                        {t('WhatsApp / Telegram / Телефон *', 'WhatsApp / Direct Phone *')}
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="+66 8X XXX XXXX"
                        value={contactPhone}
                        onChange={(e) => setContactPhone(e.target.value)}
                        className="w-full px-3 py-2 bg-[#FAF8F4] border border-[#14171A]/[0.1] rounded-md text-[#14171A] font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-[#5E666E] block mb-1 flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5" />{' '}
                        {t('Точный адрес / Название виллы *', 'Exact Location / Villa *')}
                      </label>
                      <GooglePlacesSearchInput
                        destinationId={destinationId}
                        required
                        enableGps
                        placeholder={t('Адрес, вилла или «моё местоположение»', 'Address, villa or “use my location”')}
                        value={locationText}
                        onChange={setLocationText}
                        onSelectPlace={(place) => setLocationText(place.formattedAddress || place.name)}
                        inputClassName="w-full px-3 py-2 pl-9 bg-[#FAF8F4] border border-[#14171A]/[0.1] rounded-md text-[#14171A]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-[#5E666E] block mb-1">
                      {t(
                        'Что произошло и какая помощь нужна прямо сейчас *',
                        'What happened & immediate assistance needed *'
                      )}
                    </label>
                    <textarea
                      required
                      rows={3}
                      maxLength={1400}
                      placeholder={t(
                        `Опишите ситуацию для команды (${userName || 'координаторов'}): симптомы, вопрос с полицией/договором или авария на вилле...`,
                        `Describe situation for ${userName || 'our team'} (symptoms, police/lease issue, or urgent villa failure)...`
                      )}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      className="w-full px-3 py-2 bg-[#FAF8F4] border border-[#14171A]/[0.1] rounded-md text-[#14171A]"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#14171A]/[0.08]">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="text-[#5E666E] inline-flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-[#C53030]" />
                        {t('Время ответа:', 'Target dispatch SLA:')}{' '}
                        {urgency === 'critical'
                          ? t('10 мин', '10 min')
                          : urgency === 'high'
                            ? t('15 мин', '15 min')
                            : t('30 мин', '30 min')}
                      </span>
                      <a
                        href={buildAdminWhatsAppUrl(
                          `URGENT SOS (${destinationName}) - ${category}: ${locationText || 'Location pending'}. ${description || 'Immediate help requested.'}`
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#157F56] hover:underline inline-flex items-center gap-1 font-medium"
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
                        ? t('Отправка...', 'Dispatching...')
                        : t('Отправить сигнал SOS 24/7', 'Send 24/7 SOS Alert')}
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
