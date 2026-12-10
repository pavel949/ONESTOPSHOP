import React, { useMemo, useState } from 'react';
import {
  Building2,
  Briefcase,
  Compass,
  ShieldCheck,
  CheckCircle2,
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

interface BecomePartnerPortalProps {
  destinations: DestinationConfig[];
  activeDestinationId: string;
  registries: PlatformRegistriesState;
  myPartnerAccounts: PartnerAccount[];
  profile: UnifiedUserProfile | null;
  isAuthenticated: boolean;
  onRequireAuth: () => void;
  onOpenPartnerConsole: () => void;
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

export default function BecomePartnerPortal({
  destinations,
  activeDestinationId,
  registries,
  myPartnerAccounts,
  profile,
  isAuthenticated,
  onRequireAuth,
  onOpenPartnerConsole,
  onSubmitApplication,
}: BecomePartnerPortalProps) {
  const { lang, t } = useLanguage();
  const [selectedTrack, setSelectedTrack] = useState<PartnerTrack>('property_owner');
  const [destinationId, setDestinationId] = useState<string>(activeDestinationId);
  const [selectedDistricts, setSelectedDistricts] = useState<string[]>([]);
  const [calendarPreference, setCalendarPreference] =
    useState<CalendarOwnership>('platform_owned');
  const [companyName, setCompanyName] = useState('');
  const [contactName, setContactName] = useState(profile?.name || '');
  const [email, setEmail] = useState(profile?.email || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [whatsapp, setWhatsapp] = useState(profile?.phone || '');
  const [unitOrServiceCount, setUnitOrServiceCount] = useState(3);
  const [portfolioSummary, setPortfolioSummary] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedNotice, setSubmittedNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedDest = useMemo(
    () => destinations.find((d) => d.id === destinationId) || destinations[0],
    [destinations, destinationId]
  );

  const vDefaults = registries.commissions.verticalDefaults;

  const tracks: {
    id: PartnerTrack;
    icon: React.ReactNode;
    title: string;
    subtitle: string;
    rateSummary: string;
    benefits: string[];
  }[] = [
    {
      id: 'property_owner',
      icon: <Building2 className="w-5 h-5 text-[#0F4C4C]" />,
      title: t('Владельцы и застройщики', 'Property Owners & Developers'),
      subtitle: t(
        'Виллы, апартаменты, комплексы и резорты для аренды и продажи',
        'Villas, condominiums, projects & resorts for short-term rent, long-term rent & sales'
      ),
      rateSummary: t(
        `Краткосрочн. ${vDefaults.short_term_rental}% · Долгосрочн. ${vDefaults.long_term_rental}% · Продажа ${vDefaults.property_sale}%`,
        `Short-Term ${vDefaults.short_term_rental}% · Long-Term ${vDefaults.long_term_rental}% · Sales ${vDefaults.property_sale}%`
      ),
      benefits: [
        t(
          'Единая карточка объекта с Google Maps, медиа и поюнитовым календарём',
          'Unified asset profile with Google Maps sync, unit media & canonical calendar'
        ),
        t(
          'Прямой трафик платёжеспособных экспатов и инвесторов',
          'Direct demand from international travelers, expats & property buyers'
        ),
        t(
          'Индивидуальная ставка комиссии для эксклюзивных портфелей',
          'Negotiable custom commission tier for multi-unit or exclusive portfolios'
        ),
      ],
    },
    {
      id: 'service_provider',
      icon: <Briefcase className="w-5 h-5 text-[#0F4C4C]" />,
      title: t('Локальные сервисы', 'Local Service Providers'),
      subtitle: t(
        'Визы, юристы, клининг, трансферы, водители, инженеры и быт',
        'Visas, legal conveyancing, transfers, villa care, drivers, tutors & repairs'
      ),
      rateSummary: t(
        `Базовая комиссия ${vDefaults.local_service}% · Escrow-выплата после выполнения`,
        `Standard ${vDefaults.local_service}% commission · Escrow payout on completion`
      ),
      benefits: [
        t(
          'Предоплаченные заявки через эскроу без холодного привлечения',
          'Pre-qualified escrow-backed orders with zero ad spend'
        ),
        t(
          'Встроенный SLA-трекер и репутация верифицированного партнёра',
          'Verified Partner badge with SLA tracking and repeat client retention'
        ),
        t(
          'Поддержка по расчётам в USD, THB, EUR и RUB',
          'Multi-currency pricing visibility across USD, THB, EUR & RUB'
        ),
      ],
    },
    {
      id: 'experience_operator',
      icon: <Compass className="w-5 h-5 text-[#0F4C4C]" />,
      title: t('Впечатления и яхты', 'Experiences & Charter Operators'),
      subtitle: t(
        'Чартеры яхт, морские маршруты, велнес, гастрономия и VIP-активности',
        'Private yacht charters, island expeditions, wellness retreats & curated tours'
      ),
      rateSummary: t(
        `Базовая комиссия ${vDefaults.experience_charter}% · Мгновенная или SLA-бронь`,
        `Standard ${vDefaults.experience_charter}% commission · Instant or SLA-confirmed booking`
      ),
      benefits: [
        t(
          'Продвижение в Hero Spotlight и сезонных подборках платформы',
          'Eligible for Hero Spotlight merchandising & seasonal member deals'
        ),
        t(
          'Защита от отмен через эскроу и прозрачные условия бронирования',
          'Escrow deposit protection with transparent cancellation terms'
        ),
        t(
          'Прямая интеграция с жильём — допродажа вашим гостям на месте',
          'Cross-sold directly to confirmed villa & resort guests on-island'
        ),
      ],
    },
  ];

  const toggleDistrict = (name: string) => {
    setSelectedDistricts((prev) =>
      prev.includes(name) ? prev.filter((item) => item !== name) : [...prev, name]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmittedNotice(null);

    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }

    if (!companyName.trim() || !contactName.trim() || !email.trim() || !phone.trim() || !portfolioSummary.trim()) {
      setErrorMsg(
        t(
          'Пожалуйста, заполните название, контактные данные и описание вашего портфеля.',
          'Please complete company/brand name, contact details, and portfolio summary.'
        )
      );
      return;
    }

    setSubmitting(true);
    try {
      await onSubmitApplication({
        companyName: companyName.trim(),
        contactName: contactName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        whatsapp: whatsapp.trim() || phone.trim(),
        destinationId,
        districtsServed:
          selectedDistricts.length > 0
            ? selectedDistricts
            : [selectedDest?.neighborhoods?.[0]?.name || 'Island-wide'],
        track: selectedTrack,
        calendarPreference,
        portfolioSummary: portfolioSummary.trim(),
        unitOrServiceCount: Math.max(1, Number(unitOrServiceCount) || 1),
      });
      setSubmittedNotice(
        t(
          'Заявка партнёра отправлена на модерацию. Мы рассмотрим условия и активируем ваш кабинет партнёра.',
          'Partner application submitted for Admin review. We will confirm your commission terms and activate your Partner Console.'
        )
      );
      setCompanyName('');
      setPortfolioSummary('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : t('Не удалось отправить заявку.', 'Failed to submit partner application.')
      );
    } finally {
      setSubmitting(false);
    }
  };

  const waDirectUrl = buildWhatsAppUrl(
    `Hello Pavel, I would like to join One-Stop Abroad as a ${selectedTrack.replace('_', ' ')} partner in ${selectedDest?.name || destinationId}. Company: ${companyName || 'New Partner'}, Portfolio: ${unitOrServiceCount} listings.`
  );

  return (
    <div className="space-y-10 text-[#14171A]">
      {/* Editorial Hero */}
      <div className="border-b border-[#14171A]/[0.08] pb-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
        <div className="lg:col-span-8 space-y-3">
          <p className="text-xs font-semibold text-[#A57A22] uppercase tracking-[0.14em]">
            {t('Партнёрская экосистема One-Stop Abroad', 'One-Stop Abroad Supply Ecosystem')}
          </p>
          <h1 className="font-display font-bold text-3xl md:text-4xl tracking-tight text-[#14171A]">
            {t(
              'Станьте партнёром платформы — привлекайте международных клиентов с гарантией доверия',
              'Become a Partner — reach international visitors under one trusted marketplace'
            )}
          </h1>
          <p className="text-sm text-[#5E666E] max-w-2xl leading-relaxed">
            {t(
              'Размещайте виллы и апартаменты в аренду и продажу, предлагайте локальные сервисы или морские чартеры. Мы управляем витриной, мультивалютными расчётами, промо-кампаниями и защитой сделок.',
              'List villas and condos for short-term rent, long-term lease, or sale, or offer verified local services and sea experiences. We manage storefront demand, multi-currency conversion, promotions, and escrow-backed booking reliability.'
            )}
          </p>
        </div>

        <div className="lg:col-span-4 bg-white border border-[#14171A]/[0.08] rounded-2xl p-5 space-y-3 shadow-[0_2px_12px_rgba(20,23,26,0.04)]">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#0F4C4C]">
            <ShieldCheck className="w-4 h-4 shrink-0 text-[#157F56]" />
            <span>{t('Гарантия надёжности платформы', 'Platform Reliability Layer')}</span>
          </div>
          <p className="text-xs text-[#5E666E] leading-relaxed">
            {t(
              `Поддерживаем как собственный канонический календарь (Instant Book), так и внешний календарь партнёра (подтверждение за ${registries.commissions.defaultPartnerSlaHours} ч + защита эскроу).`,
              `Supports both Platform-Owned Calendars (Instant Book) and Partner-Managed Calendars (${registries.commissions.defaultPartnerSlaHours}h confirmation SLA + escrow protection).`
            )}
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
            <a
              href={waDirectUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-[#157F56] hover:text-[#0F4C4C] font-semibold transition-colors"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>{ADMIN_WHATSAPP_DISPLAY}</span>
            </a>
            <span className="text-[#14171A]/20">·</span>
            <a
              href={buildMailtoUrl('Partner Onboarding — One-Stop Abroad', 'Hello Pavel, I would like to discuss partner terms.')}
              className="inline-flex items-center gap-1.5 text-[#14171A] hover:text-[#0F4C4C] font-medium transition-colors"
            >
              <Mail className="w-3.5 h-3.5 text-[#0F4C4C]" />
              <span>{ADMIN_CONTACT_EMAIL}</span>
            </a>
          </div>
        </div>
      </div>

      {/* Existing Partner Applications Status (if any) */}
      {myPartnerAccounts.length > 0 && (
        <div className="bg-white border border-[#C89B3C]/35 rounded-2xl p-5 space-y-4 shadow-[0_2px_12px_rgba(20,23,26,0.04)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-semibold text-base text-[#14171A]">
                {t('Ваши партнёрские аккаунты и заявки', 'Your Partner Applications & Accounts')}
              </h2>
              <p className="text-xs text-[#5E666E]">
                {t(
                  'Статус модерации, уровень верификации и индивидуальные условия комиссии.',
                  'Live approval status, verification tier, and agreed commission terms.'
                )}
              </p>
            </div>
            {myPartnerAccounts.some((p) => p.status === 'approved') && (
              <button
                type="button"
                onClick={onOpenPartnerConsole}
                className="px-4 py-2 bg-[#0F4C4C] hover:bg-[#0B3A3A] text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <span>{t('Открыть кабинет партнёра', 'Open Partner Console')}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {myPartnerAccounts.map((acc) => (
              <div
                key={acc.id}
                className="bg-[#FAF8F4] border border-[#14171A]/[0.08] rounded-xl p-4 space-y-2 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-sm text-[#14171A]">{acc.companyName}</span>
                  <span
                    className={`font-mono uppercase text-[11px] font-semibold ${
                      acc.status === 'approved'
                        ? 'text-[#157F56]'
                        : acc.status === 'rejected' || acc.status === 'suspended'
                          ? 'text-[#C53030]'
                          : 'text-[#A57A22]'
                    }`}
                  >
                    {acc.status}
                  </span>
                </div>
                <div className="text-[#5E666E]">
                  {acc.track.replace('_', ' ')} · {acc.destinationId} ·{' '}
                  {acc.calendarPreference === 'platform_owned'
                    ? t('Календарь платформы (Instant Book)', 'Platform Calendar (Instant Book)')
                    : t('Внешний календарь (SLA)', 'Partner Calendar (SLA)')}
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-[#14171A]/[0.08] font-mono tabular-nums">
                  <span className="text-[#5E666E]">
                    {t('Уровень', 'Tier')}: {acc.verificationTier.replace('_', ' ')}
                  </span>
                  <span className="text-[#A57A22] font-semibold">
                    {typeof acc.commissionOverridePct === 'number'
                      ? t(
                          `Инд. комиссия: ${acc.commissionOverridePct}%`,
                          `Custom Rate: ${acc.commissionOverridePct}%`
                        )
                      : t('Стандартная ставка вертикали', 'Standard vertical rate')}
                  </span>
                </div>
                {acc.adminNotes && (
                  <p className="text-[11px] text-[#424950] pt-1">
                    {t('Комментарий админа', 'Admin note')}: {acc.adminNotes}
                  </p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3 Partner Tracks Selector */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {tracks.map((track) => {
          const isSelected = selectedTrack === track.id;
          return (
            <button
              key={track.id}
              type="button"
              onClick={() => setSelectedTrack(track.id)}
              className={`text-left p-6 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between gap-5 ${
                isSelected
                  ? 'bg-white border-[#0F4C4C] ring-2 ring-[#0F4C4C]/15 shadow-[0_6px_22px_rgba(15,76,76,0.08)]'
                  : 'bg-white/90 border-[#14171A]/[0.08] hover:border-[#0F4C4C]/40 shadow-[0_2px_10px_rgba(20,23,26,0.03)]'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  {track.icon}
                  <span
                    className={`text-[11px] font-mono uppercase tracking-wider font-semibold ${
                      isSelected ? 'text-[#0F4C4C]' : 'text-[#5E666E]'
                    }`}
                  >
                    {isSelected ? t('Выбрано', 'Selected') : t('Выбрать трек', 'Select track')}
                  </span>
                </div>
                <div>
                  <h3 className="font-display font-semibold text-lg text-[#14171A]">
                    {track.title}
                  </h3>
                  <p className="text-xs text-[#5E666E] mt-1">{track.subtitle}</p>
                </div>
                <div className="text-xs font-mono font-semibold text-[#A57A22] tabular-nums pt-2 border-t border-[#14171A]/[0.08]">
                  {track.rateSummary}
                </div>
              </div>

              <ul className="space-y-2 text-xs text-[#424950]">
                {track.benefits.map((b, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#157F56] shrink-0 mt-0.5" />
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            </button>
          );
        })}
      </div>

      {/* Structured Partner Application Form */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-8 bg-white border border-[#14171A]/[0.08] rounded-2xl p-6 space-y-6 shadow-[0_2px_14px_rgba(20,23,26,0.04)]"
        >
          <div className="border-b border-[#14171A]/[0.08] pb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-semibold text-lg text-[#14171A]">
                {t('Анкета подключения партнёра', 'Partner Onboarding Application')}
              </h2>
              <p className="text-xs text-[#5E666E] mt-0.5">
                {t(
                  'Заявка попадает в Partner CRM администратора для утверждения статуса и комиссии.',
                  'Applications route directly into the Admin Partner CRM for tier verification and commission terms.'
                )}
              </p>
            </div>
            <span className="text-xs font-mono font-semibold text-[#0F4C4C]">
              {tracks.find((tr) => tr.id === selectedTrack)?.title}
            </span>
          </div>

          {submittedNotice && (
            <div className="p-3.5 rounded-xl bg-[#ECF7F2] border border-[#157F56]/25 text-xs text-[#157F56] flex items-center gap-2 font-medium">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{submittedNotice}</span>
            </div>
          )}

          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-[#FDECEC] border border-[#C53030]/25 text-xs text-[#C53030] font-medium">
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <label className="space-y-1.5">
              <span className="text-[#5E666E] font-medium block">
                {t('Компания / бренд / имя собственника *', 'Company / Brand / Owner Name *')}
              </span>
              <input
                type="text"
                required
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                placeholder={t('Напр., Andaman Luxury Villas', 'e.g. Andaman Luxury Villas')}
                className="w-full bg-[#FAF8F4] border border-[#14171A]/[0.14] rounded-xl px-3 py-2 text-[#14171A] placeholder:text-[#7C848D] focus:border-[#0F4C4C] outline-none"
              />
            </label>

            <label className="space-y-1.5">
              <span className="text-[#5E666E] font-medium block">
                {t('Контактное лицо *', 'Primary Contact Name *')}
              </span>
              <input
                type="text"
                required
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder={t('Имя и фамилия', 'Full name')}
                className="w-full bg-[#FAF8F4] border border-[#14171A]/[0.14] rounded-xl px-3 py-2 text-[#14171A] placeholder:text-[#7C848D] focus:border-[#0F4C4C] outline-none"
              />
            </label>

            <label className="space-y-1.5">
              <span className="text-[#5E666E] font-medium block">Email *</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="partner@domain.com"
                className="w-full bg-[#FAF8F4] border border-[#14171A]/[0.14] rounded-xl px-3 py-2 text-[#14171A] placeholder:text-[#7C848D] focus:border-[#0F4C4C] outline-none"
              />
            </label>

            <label className="space-y-1.5">
              <span className="text-[#5E666E] font-medium block">
                {t('Телефон / WhatsApp *', 'Phone / WhatsApp *')}
              </span>
              <input
                type="text"
                required
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  if (!whatsapp) setWhatsapp(e.target.value);
                }}
                placeholder="+66 80 000 0000"
                className="w-full bg-[#FAF8F4] border border-[#14171A]/[0.14] rounded-xl px-3 py-2 text-[#14171A] placeholder:text-[#7C848D] font-mono focus:border-[#0F4C4C] outline-none"
              />
            </label>

            <label className="space-y-1.5">
              <span className="text-[#5E666E] font-medium block">
                {t('Локация / рынок', 'Destination Market')}
              </span>
              <select
                value={destinationId}
                onChange={(e) => {
                  setDestinationId(e.target.value);
                  setSelectedDistricts([]);
                }}
                className="w-full bg-[#FAF8F4] border border-[#14171A]/[0.14] rounded-xl px-3 py-2 text-[#14171A] focus:border-[#0F4C4C] outline-none"
              >
                {destinations.map((dest) => (
                  <option key={dest.id} value={dest.id} className="bg-white text-[#14171A]">
                    {localizeDestinationName(dest.id, dest.name, lang)} ({dest.country})
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1.5">
              <span className="text-[#5E666E] font-medium block">
                {selectedTrack === 'property_owner'
                  ? t('Количество объектов / юнитов', 'Number of Properties / Units')
                  : t('Количество услуг / программ', 'Number of Services / Experiences')}
              </span>
              <input
                type="number"
                min={1}
                max={5000}
                value={unitOrServiceCount}
                onChange={(e) => setUnitOrServiceCount(Math.max(1, Number(e.target.value) || 1))}
                className="w-full bg-[#FAF8F4] border border-[#14171A]/[0.14] rounded-xl px-3 py-2 text-[#14171A] font-mono tabular-nums focus:border-[#0F4C4C] outline-none"
              />
            </label>
          </div>

          {/* Canonical Districts Selector */}
          {selectedDest && selectedDest.neighborhoods.length > 0 && (
            <div className="space-y-2 text-xs">
              <span className="text-[#5E666E] font-medium block">
                {t('Районы покрытия (из канонического реестра)', 'Districts Served (Canonical Registry)')}
              </span>
              <div className="flex flex-wrap gap-2">
                {selectedDest.neighborhoods.map((n) => {
                  const active = selectedDistricts.includes(n.name);
                  return (
                    <button
                      key={n.name}
                      type="button"
                      onClick={() => toggleDistrict(n.name)}
                      className={`px-3 py-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#0F4C4C]/10 border-[#0F4C4C] text-[#0F4C4C] font-semibold'
                          : 'bg-[#FAF8F4] border-[#14171A]/[0.1] text-[#5E666E] hover:text-[#14171A] hover:border-[#0F4C4C]/40'
                      }`}
                    >
                      {n.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Calendar Ownership Model Selection */}
          <div className="space-y-2.5 text-xs">
            <span className="text-[#5E666E] font-medium block">
              {t('Модель управления календарём и бронями', 'Calendar Ownership & Booking Model')}
            </span>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setCalendarPreference('platform_owned')}
                className={`p-3.5 rounded-xl border text-left space-y-1 transition-colors cursor-pointer ${
                  calendarPreference === 'platform_owned'
                    ? 'bg-[#ECF7F2]/60 border-[#0F4C4C] text-[#14171A]'
                    : 'bg-[#FAF8F4] border-[#14171A]/[0.1] text-[#5E666E] hover:border-[#0F4C4C]/35'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold text-[#14171A]">
                  <CalendarCheck2 className="w-4 h-4 text-[#157F56]" />
                  <span>{t('Календарь платформы · Instant Book', 'Platform-Owned Calendar · Instant Book')}</span>
                </div>
                <p className="text-[11px] text-[#5E666E]">
                  {t(
                    'Живой календарь синхронизирован с One-Stop Abroad. Максимальная конверсия и приоритет в выдаче.',
                    'Live availability managed directly on One-Stop Abroad for instant booking and top grid ranking.'
                  )}
                </p>
              </button>

              <button
                type="button"
                onClick={() => setCalendarPreference('partner_external')}
                className={`p-3.5 rounded-xl border text-left space-y-1 transition-colors cursor-pointer ${
                  calendarPreference === 'partner_external'
                    ? 'bg-[#FDF6E9]/70 border-[#A57A22] text-[#14171A]'
                    : 'bg-[#FAF8F4] border-[#14171A]/[0.1] text-[#5E666E] hover:border-[#A57A22]/40'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold text-[#14171A]">
                  <Clock className="w-4 h-4 text-[#A57A22]" />
                  <span>
                    {t(
                      `Календарь партнёра · SLA ${registries.commissions.defaultPartnerSlaHours} ч`,
                      `Partner Calendar · ${registries.commissions.defaultPartnerSlaHours}h Verified SLA`
                    )}
                  </span>
                </div>
                <p className="text-[11px] text-[#5E666E]">
                  {t(
                    'Вы подтверждаете даты по запросу; платформа защищает клиента через эскроу и гарантию замены.',
                    'You confirm availability on request while the platform safeguards the guest with escrow & backup protection.'
                  )}
                </p>
              </button>
            </div>
          </div>

          <label className="space-y-1.5 text-xs block">
            <span className="text-[#5E666E] font-medium block">
              {t('Описание портфеля, цен и условий *', 'Portfolio Details, Rates & Key Highlights *')}
            </span>
            <textarea
              required
              rows={4}
              value={portfolioSummary}
              onChange={(e) => setPortfolioSummary(e.target.value)}
              placeholder={t(
                'Опишите ваши объекты, типы юнитов, доступность для аренды/продажи, ссылки на фото или лицензии...',
                'Describe your properties, unit types, rental/sales availability, service licenses, or fleet details...'
              )}
              className="w-full bg-[#FAF8F4] border border-[#14171A]/[0.14] rounded-xl px-3 py-2 text-[#14171A] placeholder:text-[#7C848D] focus:border-[#0F4C4C] outline-none"
            />
          </label>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-[#14171A]/[0.08]">
            <div className="text-[11px] text-[#5E666E]">
              {!isAuthenticated
                ? t(
                    'Для сохранения заявки в личном кабинете потребуется вход через Google.',
                    'Google Sign-In is required to link your partner application to your account.'
                  )
                : t(
                    'После одобрения вы получите доступ к Partner Portal и индивидуальной ставке комиссии.',
                    'Once approved, your account unlocks the Partner Console and agreed commission rate.'
                  )}
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 bg-[#0F4C4C] hover:bg-[#0B3A3A] disabled:opacity-50 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-2 cursor-pointer transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                {submitting
                  ? t('Отправляем...', 'Submitting...')
                  : !isAuthenticated
                    ? t('Войти и отправить заявку', 'Sign In & Submit Application')
                    : t('Отправить заявку партнёра', 'Submit Partner Application')}
              </span>
            </button>
          </div>
        </form>

        {/* Right Column: Commercial Terms & Guest Protection Preview */}
        <div className="lg:col-span-4 space-y-5">
          <div className="bg-white border border-[#14171A]/[0.08] rounded-2xl p-5 space-y-4 shadow-[0_2px_12px_rgba(20,23,26,0.04)]">
            <h3 className="font-display font-semibold text-sm text-[#14171A]">
              {t('Каноническая сетка комиссий', 'Canonical Commission Schedule')}
            </h3>
            <div className="space-y-2 text-xs">
              {(
                [
                  ['short_term_rental', t('Краткосрочная аренда', 'Short-Term Rentals')],
                  ['long_term_rental', t('Долгосрочная аренда', 'Long-Term Rentals')],
                  ['property_sale', t('Продажа недвижимости', 'Property Sales')],
                  ['local_service', t('Локальные сервисы', 'Local Services')],
                  ['experience_charter', t('Впечатления и яхты', 'Experiences & Charters')],
                ] as const
              ).map(([key, label]) => (
                <div
                  key={key}
                  className="flex items-center justify-between py-2 border-b border-[#14171A]/[0.06] last:border-none"
                >
                  <span className="text-[#424950]">{label}</span>
                  <span className="font-mono font-semibold text-[#A57A22] tabular-nums">
                    {vDefaults[key]}%
                  </span>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-[#5E666E] leading-relaxed">
              {t(
                'Для эксклюзивных портфелей, прямых застройщиков и крупных операторов администратор может назначить индивидуальную ставку на уровне партнёра или конкретного объекта.',
                'Exclusive portfolios, developers, and volume operators can receive custom partner-level or listing-level commission overrides.'
              )}
            </p>
          </div>

          <div className="bg-white border border-[#14171A]/[0.08] rounded-2xl p-5 space-y-3 shadow-[0_2px_12px_rgba(20,23,26,0.04)]">
            <div className="flex items-center gap-2 text-sm font-display font-semibold text-[#14171A]">
              <ShieldCheck className="w-4 h-4 text-[#157F56]" />
              <span>{t('Стандарт защиты клиента', 'Customer Protection Standard')}</span>
            </div>
            <div className="space-y-3 text-xs">
              {registries.taxonomies.protectionHighlights.map((item, idx) => (
                <div key={idx} className="space-y-0.5">
                  <div className="font-semibold text-[#14171A]">{t(item.titleRu, item.titleEn)}</div>
                  <div className="text-[#5E666E] leading-relaxed">
                    {t(item.detailRu, item.detailEn)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
