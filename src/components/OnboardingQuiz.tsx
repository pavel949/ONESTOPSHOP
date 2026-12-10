import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Compass,
  Sparkles,
  CheckCircle,
  ArrowLeft,
  Briefcase,
  Coins,
  Building,
  ChevronRight,
  Info,
  AlertCircle,
} from 'lucide-react';
import { PlatformRole, VisaType } from '../types';
import { useLanguage } from '../i18n';

interface OnboardingQuizProps {
  destinations: Array<{ id: string; name: string }>;
  activeDestinationId: string;
  isAuthenticated: boolean;
  initialName?: string;
  initialEmail?: string;
  initialNationality?: string;
  onRequireAuth: () => void;
  onDestinationSelect: (id: string) => void;
  onSaveOnboardingProfile: (params: {
    name: string;
    email: string;
    nationality: string;
    role: PlatformRole;
  }) => Promise<void>;
  onQuizComplete: (results: {
    role: PlatformRole;
    visaType: VisaType;
    budget: number;
    withKids: boolean;
    servicesNeeded: string[];
  }) => void;
  onClose: () => void;
}

export default function OnboardingQuiz({
  destinations,
  activeDestinationId,
  isAuthenticated,
  initialName = '',
  initialEmail = '',
  initialNationality = '',
  onRequireAuth,
  onDestinationSelect,
  onSaveOnboardingProfile,
  onQuizComplete,
  onClose,
}: OnboardingQuizProps) {
  const { t } = useLanguage();
  const [step, setStep] = useState(1);

  const [role, setRole] = useState<PlatformRole>('expat');
  const [name, setName] = useState(initialName);
  const [email, setEmail] = useState(initialEmail);
  const [nationality, setNationality] = useState(initialNationality);
  const [companions, setCompanions] = useState<'solo' | 'couple' | 'family'>('solo');
  const [budgetRange, setBudgetRange] = useState<number>(3500);
  const [services, setServices] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (initialName && !name) setName(initialName);
    if (initialEmail && !email) setEmail(initialEmail);
    if (initialNationality && !nationality) setNationality(initialNationality);
  }, [initialName, initialEmail, initialNationality]);

  const handleServiceToggle = (service: string) => {
    if (services.includes(service)) {
      setServices(services.filter((s) => s !== service));
    } else {
      setServices([...services, service]);
    }
  };

  const handleSaveProfile = async () => {
    setFormError(null);
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    setIsSubmitting(true);
    try {
      await onSaveOnboardingProfile({
        name: name.trim() || initialName || 'Member',
        email: email.trim() || initialEmail,
        nationality: nationality.trim(),
        role,
      });
      setStep(4);
    } catch (err) {
      console.error('Failed to sync profile during onboarding:', err);
      setFormError('Could not save your profile right now. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleNext = () => {
    setFormError(null);
    if (step === 1) {
      setStep(2);
    } else if (step === 2) {
      const trimmedName = name.trim();
      const trimmedEmail = email.trim();
      if (!trimmedName) {
        setFormError('Please enter your full name to continue.');
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
        setFormError('Please enter a valid email address.');
        return;
      }
      setStep(3);
    } else if (step === 3) {
      void handleSaveProfile();
    } else if (step === 4) {
      let calculatedVisa: VisaType = 'nomad';
      if (role === 'expat') {
        calculatedVisa = companions === 'family' ? 'family' : 'nomad';
      }
      onQuizComplete({
        role,
        visaType: calculatedVisa,
        budget: budgetRange,
        withKids: companions === 'family',
        servicesNeeded: services,
      });
    }
  };

  const handleBack = () => {
    if (step > 1) {
      setStep(step - 1);
    } else {
      onClose();
    }
  };

  const getDestinationName = () => {
    const dest = destinations.find((d) => d.id === activeDestinationId);
    return dest ? dest.name : 'Phuket';
  };

  const getTourConfig = () => {
    switch (role) {
      case 'tourist':
        return {
          title: t('Маршрут для краткосрочного отдыха готов', 'Short-Stay Explore Path Ready'),
          tagline: t('Проверенные виллы у моря, быстрый проход в аэропорту и гибкие сроки аренды.', 'Vetted coastal villas, airport fast-track, and flexible leases.'),
          points: [
            {
              title: t('Отобранные объекты', 'Curated Residences'),
              text: t('Виллы у пляжа и апартаменты с сервисом, которые мы проверили сами. Цены за месяц — без скрытых доплат.', 'Direct access to vetted beachfront villas and serviced apartments with transparent monthly rates.'),
            },
            {
              title: t('Встреча в аэропорту', 'VIP Arrival Logistics'),
              text: t('Паспортный контроль без очереди и водитель, который ждёт вас у выхода.', 'Schedule fast-track immigration and private chauffeur transfers from arrival.'),
            },
            {
              title: t('Защита платежей', 'Payment Protection'),
              text: t('Каждая бронь оформлена договором, а наша команда на месте на связи круглосуточно.', 'All bookings are covered by verified lease protection and 24/7 local support.'),
            },
          ],
        };
      case 'investor':
        return {
          title: t('Маршрут инвестора готов', 'Property Investor Path Ready'),
          tagline: t('Расчёт доходности, проверка квоты для иностранцев и управление объектом после покупки.', 'Yield modeling, foreign-quota verification, and turnkey management.'),
          points: [
            {
              title: t('Калькулятор сценариев доходности', 'Scenario Yield Calculator'),
              text: t('Загрузка и цены за ночь по реальным данным района.', 'Stress-test occupancy rates and daily pricing against realistic neighborhood benchmarks.'),
            },
            {
              title: t('Юридическая проверка', 'Legal Due Diligence'),
              text: t('Юристы проверят квоту Freehold и условия лизхолда на 30 лет.', 'Verify foreign freehold quotas and 30-year registered leasehold structures with vetted counsel.'),
            },
            {
              title: t('Управление объектом', 'Turnkey Management'),
              text: t('После сделки возьмём объект в управление за фиксированные 15%.', 'Transition directly into a 15% flat-rate property management setup post-closing.'),
            },
          ],
        };
      case 'owner':
        return {
          title: t('Кабинет владельца готов', 'Property Owner Portal Ready'),
          tagline: t('Загрузка, календари площадок и вызов мастеров — в одном кабинете.', 'Track occupancy, sync booking channels, and dispatch repairs.'),
          points: [
            {
              title: t('Календари площадок', 'Channel Synchronization'),
              text: t('Свободные даты для Airbnb, Booking.com и Expedia — из одного кабинета.', 'Manage availability across Airbnb, Booking.com, and Expedia from one workspace.'),
            },
            {
              title: t('Вызов мастеров', 'Maintenance Dispatch'),
              text: t('Уборка и ремонт силами проверенных местных мастеров.', 'Log cleaning and repair work orders with vetted local contractors.'),
            },
            {
              title: t('Прозрачные выплаты', 'Transparent Payouts'),
              text: t('Каждый месяц — отчёт о доходе и комиссиях.', 'Review monthly revenue and commission statements in the Finance Console.'),
            },
          ],
        };
      case 'expat':
      default:
        return {
          title: t('Маршрут переезда готов', 'Resident Relocation Path Ready'),
          tagline: t('Визы по шагам, международные школы, банки и регистрация TM30.', 'Visa checklists, international schools, banking, and TM30 compliance.'),
          points: [
            {
              title: t('Визы и иммиграция', 'Visa & Immigration Track'),
              text: t('Пошаговые требования для DTV, семейной и пенсионной визы.', 'Step-by-step requirements for DTV, family, and retirement visas.'),
            },
            {
              title: t('Школа и банк', 'School & Banking Prep'),
              text: t('Договоримся о визитах в школы и подготовим документы для банка.', 'Coordinate admissions tours and documentation for local bank accounts.'),
            },
            {
              title: t('Проверенные местные юристы', 'Protected Local Counsel'),
              text: t('Проверенные юристы и визовые специалисты. Оплата — после результата.', 'Book vetted legal and visa specialists with payment released on completion.'),
            },
          ],
        };
    }
  };

  const tourData = getTourConfig();

  return (
    <div
      id="onboarding-wizard"
      className="bg-white border border-[#14171A]/[0.12] rounded-xl shadow-2xl overflow-hidden max-w-2xl mx-auto text-[#14171A]"
    >
      {/* HEADER */}
      <div className="bg-[#F5F2EC] border-b border-[#14171A]/[0.08] px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <Compass className="w-5 h-5 text-[#0F4C4C]" />
          <div>
            <span className="font-display font-semibold text-sm text-[#14171A] block">
              Relocation &amp; Stay Planner
            </span>
            <span className="text-xs text-[#5E666E]">{t('Настройте свой кабинет', 'Personalize your workspace')}</span>
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs text-[#5E666E]">
          <span className="font-mono tabular-nums">Step {step} / 4</span>
          <div className="flex gap-1">
            {[1, 2, 3, 4].map((s) => (
              <div
                key={s}
                className={`h-1 rounded-full transition-all ${
                  s === step ? 'bg-[#0F4C4C] w-7' : s < step ? 'bg-[#14171A]/40 w-4' : 'bg-[#14171A]/10 w-4'
                }`}
              />
            ))}
          </div>
        </div>
      </div>

      {/* BODY */}
      <div className="p-6 md:p-8 min-h-[380px] flex flex-col justify-between">
        {formError && (
          <div className="mb-4 p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-[#C53030] text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{formError}</span>
          </div>
        )}
        <AnimatePresence mode="wait">
          {step === 1 && (
            <motion.div
              key="stage1"
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              transition={{ duration: 0.16 }}
              className="space-y-5"
            >
              <div>
                <h3 className="text-card text-[#14171A]">
                  Choose your destination &amp; primary goal
                </h3>
                <p className="text-sm text-[#5E666E] mt-1">
                  We will tailor residence inventory, compliance steps, and partner services.
                </p>
              </div>

              <div className="bg-[#FAF8F4] p-4 rounded-lg border border-[#14171A]/[0.06] space-y-2">
                <label className="text-xs text-[#5E666E] block">{t('Направление', 'Destination hub')}</label>
                <div className="grid grid-cols-3 gap-2">
                  {destinations.map((dest) => (
                    <button
                      key={dest.id}
                      type="button"
                      onClick={() => onDestinationSelect(dest.id)}
                      className={`py-2 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                        activeDestinationId === dest.id
                          ? 'bg-[#F2EFE9] text-[#14171A] border-[#14171A]/25'
                          : 'bg-white text-[#5E666E] border-[#14171A]/[0.08] hover:text-[#14171A]'
                      }`}
                    >
                      {dest.name}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  {
                    id: 'expat' as PlatformRole,
                    icon: Briefcase,
                    title: t('Живу здесь', 'Resident Expat'),
                    desc: t('Визы, местный банк, долгосрочная аренда и школы.', 'Visa filings, local banking, long leases & schooling.'),
                  },
                  {
                    id: 'investor' as PlatformRole,
                    icon: Coins,
                    title: t('Инвестор', 'Property Investor'),
                    desc: t('Доходность, квартиры во Freehold и юридическая проверка.', 'Yield modeling, freehold condos & due diligence.'),
                  },
                  {
                    id: 'tourist' as PlatformRole,
                    icon: Sparkles,
                    title: t('Приезжаю на отдых', 'Short-Stay Visitor'),
                    desc: t('Проверенные виллы у пляжа и трансферы.', 'Vetted beachfront villas & arrival transfers.'),
                  },
                  {
                    id: 'owner' as PlatformRole,
                    icon: Building,
                    title: t('Владелец недвижимости', 'Property Owner'),
                    desc: t('Загрузка, ремонт и выплаты каждый месяц.', 'Occupancy sync, repairs & monthly payouts.'),
                  },
                ].map((item) => {
                  const Icon = item.icon;
                  const active = role === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setRole(item.id)}
                      className={`p-3.5 text-left rounded-lg border transition-colors flex items-start gap-3 cursor-pointer ${
                        active
                          ? 'border-[#0F4C4C] bg-[#0F4C4C]/10 text-[#14171A]'
                          : 'border-[#14171A]/[0.08] hover:border-[#14171A]/20 bg-[#FAF8F4] text-[#5E666E]'
                      }`}
                    >
                      <div
                        className={`p-2 rounded-md shrink-0 ${
                          active ? 'bg-[#0F4C4C] text-white' : 'bg-white text-[#5E666E]'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div>
                        <h4 className="text-subhead text-[#14171A]">{item.title}</h4>
                        <p className="text-xs text-[#5E666E] mt-0.5 leading-snug">{item.desc}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </motion.div>
          )}

          {step === 2 && (
            <motion.div
              key="stage2"
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              transition={{ duration: 0.16 }}
              className="space-y-5"
            >
              <div>
                <h3 className="text-card text-[#14171A]">
                  Client profile details
                </h3>
                <p className="text-sm text-[#5E666E] mt-1">
                  Saved to your personal abroad hub for visa checklists and stays in {getDestinationName()}.
                </p>
              </div>

              <div className="bg-[#FAF8F4] p-5 rounded-lg border border-[#14171A]/[0.06] space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="text-[#5E666E] block text-xs mb-1">{t('Полное имя (как в паспорте)', 'Full legal name')}</label>
                    <input
                      type="text"
                      required
                      placeholder={t('Ваше полное имя', 'Your full name')}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full bg-white text-[#14171A] border border-[#14171A]/[0.1] p-2.5 text-sm focus:border-[#0F4C4C] outline-none rounded-md"
                    />
                  </div>
                  <div>
                    <label className="text-[#5E666E] block text-xs mb-1">{t('Гражданство', 'Nationality')}</label>
                    <input
                      type="text"
                      required
                      placeholder={t('напр. Россия', 'e.g. United Kingdom')}
                      value={nationality}
                      onChange={(e) => setNationality(e.target.value)}
                      className="w-full bg-white text-[#14171A] border border-[#14171A]/[0.1] p-2.5 text-sm focus:border-[#0F4C4C] outline-none rounded-md"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[#5E666E] block text-xs mb-1">{t('Email', 'Email address')}</label>
                  <input
                    type="email"
                    required
                    placeholder="you@domain.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full bg-white text-[#14171A] border border-[#14171A]/[0.1] p-2.5 text-sm focus:border-[#0F4C4C] outline-none rounded-md"
                  />
                </div>

                <div className="bg-white p-3.5 rounded-md border border-[#14171A]/[0.06] text-xs text-[#5E666E] flex gap-2.5 items-start">
                  <Info className="w-4 h-4 text-[#0F4C4C] shrink-0 mt-0.5" />
                  <p className="leading-relaxed">
                    {isAuthenticated
                      ? 'Saving this plan updates your tailored checklist and stay preferences.'
                      : 'Sign in with Google on the final step to save your plan to your account.'}
                  </p>
                </div>
              </div>
            </motion.div>
          )}

          {step === 3 && (
            <motion.div
              key="stage3"
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              transition={{ duration: 0.16 }}
              className="space-y-5"
            >
              <div>
                <h3 className="text-card text-[#14171A]">
                  Household, budget &amp; priority services
                </h3>
                <p className="text-sm text-[#5E666E] mt-1">
                  Helps configure your monthly stay budget and recommended local partners.
                </p>
              </div>

              <div className="space-y-4">
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'solo' as const, label: 'Solo' },
                    { id: 'couple' as const, label: t('Пара', 'Couple') },
                    { id: 'family' as const, label: t('Семья', 'Family') },
                  ].map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setCompanions(item.id)}
                      className={`py-2.5 px-2 rounded-md border text-xs font-medium text-center transition-colors cursor-pointer ${
                        companions === item.id
                          ? 'bg-[#0F4C4C] text-white border-[#0F4C4C] font-semibold'
                          : 'bg-[#FAF8F4] text-[#5E666E] border-[#14171A]/[0.08] hover:text-[#14171A]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>

                <div className="bg-[#FAF8F4] p-4 rounded-lg border border-[#14171A]/[0.06] text-center space-y-2">
                  <span className="text-xs text-[#5E666E] block">{t('Месячный бюджет на жильё', 'Monthly accommodation budget')}</span>
                  <span className="text-2xl font-display font-bold text-[#0F4C4C] font-mono tabular-nums block">
                    ${budgetRange.toLocaleString()} USD
                  </span>
                  <input
                    type="range"
                    min={800}
                    max={15000}
                    step={250}
                    value={budgetRange}
                    onChange={(e) => setBudgetRange(Number(e.target.value))}
                    className="w-full accent-[#0F4C4C] h-1.5 bg-white cursor-pointer"
                  />
                  <div className="flex justify-between text-[11px] font-mono text-[#5E666E] tabular-nums px-1">
                    <span>$800</span>
                    <span>$7,500</span>
                    <span>$15,000+</span>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-xs text-[#5E666E] block">{t('Приоритетные услуги', 'Priority services to coordinate')}</label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {[
                      { id: 'visa', label: 'DTV / Immigration Visa Filing' },
                      { id: 'banking', label: t('Открытие местного счёта', 'Local Bank Account Setup') },
                      { id: 'escrow', label: t('Проверка договора и депозита', 'Protected Lease & Deposit Check') },
                      { id: 'schools', label: t('Визиты в международные школы', 'International School Tours') },
                    ].map((serv) => {
                      const isSelected = services.includes(serv.id);
                      return (
                        <button
                          key={serv.id}
                          type="button"
                          onClick={() => handleServiceToggle(serv.id)}
                          className={`p-3 text-left rounded-md border text-xs transition-colors flex items-center justify-between cursor-pointer ${
                            isSelected
                              ? 'bg-[#0F4C4C]/10 border-[#0F4C4C] text-[#14171A]'
                              : 'bg-[#FAF8F4] border-[#14171A]/[0.08] text-[#5E666E] hover:text-[#14171A]'
                          }`}
                        >
                          <span>{serv.label}</span>
                          <CheckCircle
                            className={`w-4 h-4 shrink-0 ${
                              isSelected ? 'text-[#0F4C4C]' : 'text-[#14171A]/15'
                            }`}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {step === 4 && (
            <motion.div
              key="stage4"
              initial={{ opacity: 0, x: 12 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -12 }}
              transition={{ duration: 0.16 }}
              className="space-y-4 text-left"
            >
              <div>
                <span className="text-xs font-medium text-[#157F56] block mb-1">
                  Tailored plan saved to your hub
                </span>
                <h3 className="text-card text-[#14171A]">{tourData.title}</h3>
                <p className="text-sm text-[#5E666E] mt-1">{tourData.tagline}</p>
              </div>

              <div className="space-y-3 bg-[#FAF8F4] p-4 rounded-lg border border-[#14171A]/[0.06]">
                {tourData.points.map((pt, idx) => (
                  <div key={idx} className="flex gap-3 text-xs">
                    <div className="w-5 h-5 rounded-md bg-white border border-[#0F4C4C]/30 text-[#0F4C4C] font-mono text-[11px] font-semibold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </div>
                    <div>
                      <h4 className="text-subhead text-[#14171A]">{pt.title}</h4>
                      <p className="text-[#5E666E] mt-0.5 leading-relaxed">{pt.text}</p>
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* FOOTER ACTIONS */}
        <div className="flex justify-between items-center mt-8 pt-4 border-t border-[#14171A]/[0.08]">
          {step < 4 ? (
            <button
              type="button"
              onClick={handleBack}
              className="px-4 py-2 hover:bg-[#14171A]/[0.04] text-[#5E666E] hover:text-[#14171A] text-xs font-medium rounded-md transition-colors cursor-pointer inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{step === 1 ? 'Cancel' : 'Back'}</span>
            </button>
          ) : (
            <div />
          )}

          <button
            type="button"
            onClick={handleNext}
            disabled={isSubmitting}
            className="px-5 py-2.5 bg-[#0F4C4C] hover:bg-[#0B3A3A] text-white font-semibold text-xs rounded-md transition-colors inline-flex items-center gap-1.5 cursor-pointer"
          >
            <span>
              {isSubmitting
                ? 'Saving profile...'
                : step === 3
                ? isAuthenticated
                  ? 'Save & Build Plan'
                  : 'Sign in with Google to Save'
                : step === 4
                ? 'Open Workspace'
                : 'Continue'}
            </span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
