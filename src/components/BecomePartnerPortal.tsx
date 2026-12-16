import {revisionFields} from '../domain/partnerJourney';
import {askConfirm} from './ConfirmDialog';
import {partnerCapability,normalizedCompany} from '../domain/partnerQueue';
import React, { useMemo, useState, useRef } from 'react';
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
import { enumLabel } from '../utils/enumLabels';

type ApplicationPath = PartnerTrack | 'management_company';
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
  const { lang, locale, t } = useLanguage();
  const [selectedTrack, selectTrack] = useState<ApplicationPath>(() => {
    const track = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('track');
    return track === 'management_company' || track === 'experience_operator' || track === 'service_provider' ? track : 'property_owner';
  });
  function setSelectedTrack(path:ApplicationPath){
    const url=new URL(window.location.href);
    url.searchParams.set('track',path);
    window.history.replaceState(window.history.state,'',url);
    if(emptyOutline)setPortfolioSummary('');
    setErrorMsg(null);
    setSubmittedNotice(null);
    selectTrack(path);
  }
  const [destinationId, setDestinationId] = useState<string>(activeDestinationId);
  const [selectedDistricts, setSelectedDistricts] = useState<string[]>([]);
  const [calendarPreference, setCalendarPreference] =
    useState<CalendarOwnership>('platform_owned');
  const [companyName, setCompanyName] = useState('');
  const [contactName, setContactName] = useState(profile?.name || '');
  const [email, setEmail] = useState(profile?.email || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [unitOrServiceCount, setUnitOrServiceCount] = useState(1);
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
    id: ApplicationPath;
    icon: React.ReactNode;
    title: string;
    subtitle: string;
    rateSummary: string;
    benefits: string[];
  }[] = [
    {
      id: 'property_owner',
      icon: <Building2 className="w-5 h-5 text-brand" />,
      title: t('Собственник недвижимости', 'Property owner'),
      subtitle: t(
        'Квартиры, виллы, отели, жилые и курортные комплексы для аренды и продажи',
        'Villas, condominiums, hotels, projects & resorts for short-term rent, long-term rent & sales'
      ),
      rateSummary: t(
        `Краткосрочная аренда ${vDefaults.short_term_rental}% · Долгосрочная аренда ${vDefaults.long_term_rental}% · Продажа ${vDefaults.property_sale}%`,
        locale==='th'? `เช่าระยะสั้น ${vDefaults.short_term_rental}% · ระยะยาว ${vDefaults.long_term_rental}% · ขาย ${vDefaults.property_sale}%` : `Short-Term ${vDefaults.short_term_rental}% · Long-Term ${vDefaults.long_term_rental}% · Sales ${vDefaults.property_sale}%`
      ),
      benefits: [
        t(
          'Карточка объекта с картой и фотографиями, отдельный календарь для каждой квартиры',
          'Unified asset profile with Google Maps sync, unit media & canonical calendar'
        ),
        t(
          'Заявки от туристов, арендаторов и покупателей',
          'Direct demand from international travelers, expats & property buyers'
        ),
        t(
          'Для эксклюзивных объектов можно согласовать отдельную комиссию',
          'Negotiable custom commission tier for multi-unit or exclusive portfolios'
        ),
      ],
    },
    {
      id:'management_company',
      icon:<Briefcase className="w-5 h-5 text-brand"/>,
      title:t('Управляющая компания','Property management company'),
      subtitle:t('Для команд, которые ведут квартиры, виллы или отели от имени собственников.','For teams managing homes, villas or hotels on behalf of owners.'),
      rateSummary:t('Согласуем условия для вашего портфеля до публикации.','We will agree portfolio terms before publication.'),
      benefits:[
        t('Укажите комплексы и число объектов под управлением.','List the projects and units you manage.'),
        t('Уточните, кто обновляет цены и подтверждает даты.','Tell us who updates rates and confirms availability.'),
      ],
    },
    {
      id: 'service_provider',
      icon: <Briefcase className="w-5 h-5 text-brand" />,
      title: t('Поставщик услуг', 'Service provider'),
      subtitle: t(
        'Помощь с визами, юридические консультации, уборка, ремонт и трансферы',
        'Visas, legal conveyancing, transfers, villa care, drivers, tutors & repairs'
      ),
      rateSummary: t(
        `Комиссия ${vDefaults.local_service}% · Выплата после выполнения работы`,
        locale==='th'? `ค่าคอมมิชชัน ${vDefaults.local_service}% · รับเงินหลังให้บริการ` : `Standard ${vDefaults.local_service}% commission · Payout after completion`
      ),
      benefits: [
        t(
          'Принимайте заявки и проверяйте, оплачен ли заказ',
          'Receive enquiries and check payment status for each order'
        ),
        t(
          'Сроки ответа и отзывы видны в кабинете',
          'Verified Partner badge with SLA tracking and repeat client retention'
        ),
        t(
          'Цены в разных валютах, учёт в долларах США',
          'Display prices in multiple currencies with USD accounting'
        ),
      ],
    },
    {
      id: 'experience_operator',
      icon: <Compass className="w-5 h-5 text-brand" />,
      title: t('Организатор впечатлений', 'Experience operator'),
      subtitle: t(
        'Аренда яхт, морские прогулки, спа, гастрономические туры и индивидуальные экскурсии',
        'Private yacht charters, island expeditions, wellness retreats & curated tours'
      ),
      rateSummary: t(
        `Комиссия ${vDefaults.experience_charter}% · Бронирование сразу или по запросу`,
        locale==='th'? `ค่าคอมมิชชัน ${vDefaults.experience_charter}% · จองทันทีหรือรอยืนยัน` : `Standard ${vDefaults.experience_charter}% commission · Instant or SLA-confirmed booking`
      ),
      benefits: [
        t(
          'Предложения могут попасть в подборку на главной странице',
          'Eligible for Hero Spotlight merchandising & seasonal member deals'
        ),
        t(
          'Условия отмены и бронирования',
          'Transparent cancellation terms'
        ),
        t(
          'Клиенты могут найти программу через общий поиск',
          'Guests can discover your offers through marketplace search'
        ),
      ],
    },
  ];

  const sending = useRef(false);
  const guide = {
    management_company:t('Опишите портфель и ваши полномочия. Не прикладывайте документы или персональные данные владельцев.','Describe your portfolio and authority. Do not include documents or owner personal data.'),
    property_owner: t('Укажите комплекс, корпус и номер объекта, сроки аренды или продажи, цену и залог. Если объект уже есть в реестре, выберите его при размещении.', 'List the project, building, unit, rental or sale terms, price and deposit. Reuse the existing unit when listing.'),
    service_provider: t('Укажите услугу, районы выезда, длительность и цену. Что входит в стоимость и за что нужно доплатить?', 'Include coverage, duration, price, inclusions and extra charges.'),
    experience_operator: t('Опишите маршрут, место встречи, расписание и размер группы. Уточните, за что указана цена — за человека или за всю группу.', 'Include the route, meeting point, times and group size. Specify whether the price is per guest or per group.')
  }[selectedTrack];
  const templates = {
    management_company:t('Комплексы и количество объектов — \nПолномочия — \nКалендарь и тарифы — \nПодтверждение заявок — ','Projects and unit count — \nManagement authority — \nCalendar and rates — \nRequest confirmation — '),
    property_owner: t('Комплекс и объект — \nАренда или продажа — \nЦена и валюта — \nЗалог и условия — ', 'Project and unit — \nRent or sale — \nPrice and currency — \nDeposit and terms — '),
    service_provider: t('Услуга — \nРайоны и часы работы — \nЦена и валюта — \nЧто входит в стоимость — ', 'Service — \nArea and hours — \nPrice and currency — \nInclusions — '),
    experience_operator: t('Программа и место встречи — \nРасписание и длительность — \nРазмер группы — \nЦена и валюта — ', 'Activity and meeting point — \nSchedule and duration — \nGroup size — \nPrice and currency — ')
  };
  const template = templates[selectedTrack];
  const emptyOutline = Object.values(templates).some(text => text.trim() === portfolioSummary.trim());
  const details=partnerDetails(selectedTrack,portfolioSummary);
  const same = myPartnerAccounts.find(a =>
    partnerCapability(a) === selectedTrack && a.destinationId === destinationId &&
    normalizedCompany(a.companyName) === normalizedCompany(companyName) &&
    a.status !== 'rejected'
  );
  const toggleDistrict = (name: string) => {
    setSelectedDistricts((prev) =>
      prev.includes(name) ? prev.filter((item) => item !== name) : [...prev, name]
    );
  };

  async function revise(fields:NonNullable<ReturnType<typeof revisionFields>>){
    if(sending.current)return
    if((companyName.trim()||portfolioSummary.trim()||selectedDistricts.length)&&
      !await askConfirm(t('Заменить текущий черновик данными из заявки?','Replace the current draft with this application?')))return
    setSelectedTrack(fields.path)
    setCompanyName(fields.companyName)
    setContactName(fields.contactName)
    setEmail(fields.email)
    setPhone(fields.phone)
    setDestinationId(fields.destinationId)
    setCalendarPreference(fields.calendarPreference)
    setSelectedDistricts(fields.districts)
    setUnitOrServiceCount(fields.count)
    setPortfolioSummary(fields.summary)
    document.getElementById('partner-form')?.scrollIntoView({block:'start'})
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmittedNotice(null);

    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }

    if (sending.current) return;
    if (same || !selectedDest || selectedDest.id !== destinationId || emptyOutline || !/^[+]?[(0-9][0-9 .()/-]*$/.test(phone.trim()) || !/^\d{7,15}$/.test(phone.replace(/\D/g,''))) {
      setErrorMsg(same ? t('Анкета уже есть. Проверьте её статус в списке заявок.', 'An application already exists. Check your applications.')
        : !selectedDest || selectedDest.id !== destinationId ? t('Выберите регион работы.', 'Select a destination.')
        : emptyOutline ? t('Заполните шаблон описания.', 'Complete the outline.')
        : t('Проверьте телефон. Укажите от 7 до 15 цифр, включая код страны.', 'Use 7 to 15 digits including the country code.'));
      document.getElementById('partner-form')?.scrollIntoView({block:'start'});
      return;
    }
    if(!Number.isSafeInteger(unitOrServiceCount)||unitOrServiceCount<1||unitOrServiceCount>5000){
      setErrorMsg(t('Укажите целое количество от 1 до 5000.','Enter a whole number from 1 to 5000.'))
      return
    }
    if (companyName.trim().length < 2 || !contactName.trim() || !email.trim() || phone.trim().length < 3 || details.portfolioSummary.replace(/^\[management_company\] /,'').length < 2 || details.portfolioSummary.length>1500) {
      document.getElementById('partner-form')?.scrollIntoView({block:'start'});
      setErrorMsg(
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
        calendarPreference,
        portfolioSummary: details.portfolioSummary,
        unitOrServiceCount,
      });
      setSubmittedNotice(
        t(
          'Заявка отправлена. Мы проверим данные. Если заявку одобрят, вы сможете открыть кабинет партнёра.',
          'Application sent for review. If approved, you can open your partner workspace.'
        )
      );
      document.getElementById('partner-form')?.scrollIntoView({block:'start'});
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

  const market = localizeDestinationName(destinationId, selectedDest?.name || destinationId, lang);
  const subject = tracks.find(track => track.id === selectedTrack)?.title;
  const enquiry = t(
    `Здравствуйте! Хочу обсудить условия сотрудничества. Направление — ${subject}. Регион — ${market}.`,
    locale==='th'? `สนใจสมัครเป็นพาร์ทเนอร์ ประเภท ${subject} พื้นที่ ${market}` : `Hello! I'd like to discuss joining as a partner. Track — ${subject}. Region — ${market}.`
  );
  const waDirectUrl = buildWhatsAppUrl(enquiry);

  return (
    <div className="space-y-6 text-ink">
      {/* Editorial Hero */}
      <div className="border-b border-line pb-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
        <div className="lg:col-span-8 space-y-3">
          <p className="text-sm font-semibold text-brand">
            {t('Партнёрам OneStopShop', 'Partner with OneStopShop')}
          </p>
          <h1 className="text-page text-ink">
            {selectedTrack==='management_company'?t('Подключите объекты под управлением','List your managed properties'):t(
              'Разместите своё предложение',
              'List your property, service or experience'
            )}
          </h1>
          <p className="text-sm text-muted max-w-2xl leading-relaxed">
            {selectedTrack==='management_company'?t('Укажите комплексы, количество квартир или вилл и способ ведения календаря. После проверки заявки команда согласует с вами условия размещения.','Tell us which properties you manage, how many units you have and how you track availability. Our team will review your application and discuss listing terms.'):t(
              'Выберите направление и заполните анкету. Когда заявку одобрят, добавьте предложение в кабинете партнёра и отправьте его на проверку. После публикации клиенты смогут найти его в поиске.',
              'Choose a category and apply. Once approved, open your workspace, add a listing and submit it for review. Published listings appear in search.'
            )}
          </p>
          <div className="flex flex-wrap gap-2">
            {!isAuthenticated && <button type="button" onClick={onRequireAuth} className="min-h-11 px-4 rounded-xl bg-teal-900 text-white text-sm">
              {t('Войти через Google','Sign in with Google')}
            </button>}
            <button type="button" className="min-h-11 px-4 rounded-xl border border-teal-800 text-teal-900 text-sm"
              onClick={()=>document.getElementById('partner-form')?.scrollIntoView({block:'start'})}>
              {t('Перейти к анкете','Go to application')}
            </button>
          </div>
        </div>

        <div className="lg:col-span-4 bg-white border border-line rounded-2xl p-5 space-y-3 shadow-[0_2px_12px_rgba(20,23,26,0.04)]">
          <div className="flex items-center gap-2 text-xs font-semibold text-brand">
            <ShieldCheck className="w-4 h-4 shrink-0 text-confirmed" />
            <span>{t('Как подтверждать бронирования', 'How bookings work')}</span>
          </div>
          <p className="text-xs text-muted leading-relaxed">
            {t(
              `Если вы ведёте календарь на платформе, гости могут сразу забронировать свободные даты. Если используете свой календарь, ответьте на запрос в течение ${registries.commissions.defaultPartnerSlaHours} ч.`,
              locale==='th'? `ใช้ปฏิทินแพลตฟอร์มสำหรับจองทันที หรือยืนยันเองภายใน ${registries.commissions.defaultPartnerSlaHours} ชั่วโมง` : `Supports both Platform-Owned Calendars (Instant Book) and Partner-Managed Calendars (${registries.commissions.defaultPartnerSlaHours}h confirmation SLA).`
            )}
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
            <a
              href={waDirectUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-confirmed hover:text-brand font-semibold transition-colors"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>{ADMIN_WHATSAPP_DISPLAY}</span>
            </a>
            <span className="text-ink/20">·</span>
            <a
              href={buildMailtoUrl(t('Условия сотрудничества', 'Partner onboarding'), enquiry)}
              className="inline-flex items-center gap-1.5 text-ink hover:text-brand font-medium transition-colors"
            >
              <Mail className="w-3.5 h-3.5 text-brand" />
              <span>{ADMIN_CONTACT_EMAIL}</span>
            </a>
          </div>
        </div>
      </div>

      {/* Existing Partner Applications Status (if any) */}
      {myPartnerAccounts.length > 0 && (
        <div className="bg-white border border-gold/35 rounded-2xl p-5 space-y-4 shadow-[0_2px_12px_rgba(20,23,26,0.04)]">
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
                className="bg-mist border border-line rounded-xl p-4 space-y-2 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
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
                    : t('Свой календарь (по запросу)', 'Partner Calendar (SLA)')}
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-line font-mono tabular-nums">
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
              <button type="button" disabled={submitting} className="min-h-11 rounded-xl border border-brand px-4 text-brand font-semibold" onClick={()=>void revise(fields)}>
                {t('Исправить заявку','Revise application')}
              </button></>}
            {acc.status==='suspended'&&<p>{t('Доступ приостановлен. Свяжитесь с командой платформы.','Access paused. Contact our team.')}</p>}
            {acc.status === 'approved' && (
              <button
                type="button"
                onClick={() => onOpenPartnerConsole(acc)}
                className="px-4 py-2 bg-brand hover:bg-brand-hover text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer transition-colors"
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

      {/* 3 Partner Tracks Selector */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        {tracks.map((track) => {
          const isSelected = selectedTrack === track.id;
          return (
            <button
              key={track.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => {
                setSelectedTrack(track.id);
                setErrorMsg(null);
                setSubmittedNotice(null);
                document.getElementById('partner-form')?.scrollIntoView({block:'start'});
              }}
              className={`text-left overflow-hidden rounded-2xl border transition-colors cursor-pointer flex flex-col ${
                isSelected
                  ? 'bg-teal-50 border-brand'
                  : 'bg-white border-line hover:border-brand'
              }`}
            >
              <img alt="" loading="lazy" className="w-full h-28 sm:h-40 object-cover"
                src={{management_company:'/demo/c16.webp',property_owner:'/demo/c16.webp',service_provider:'/demo/c03.webp',experience_operator:'/demo/p08.webp'}[track.id]} />
              <div className="space-y-3 p-4 w-full">
                <div className="flex items-center justify-between">
                  {track.icon}
                  <span
                    className={`text-sm font-semibold ${
                      isSelected ? 'text-brand' : 'text-muted'
                    }`}
                  >
                    {isSelected ? t('Выбрано', 'Selected') : t('Выбрать', 'Select track')}
                  </span>
                </div>
                <div>
                  <h3 className="text-card text-ink">
                    {track.title}
                  </h3>
                  <p className="text-sm text-muted mt-1">{track.subtitle}</p>
                </div>
                <div className="text-sm font-semibold text-brand tabular-nums pt-2 border-t border-line">
                  {track.rateSummary}
                </div>
              </div>

              <ul className="space-y-2 text-sm text-muted px-4 pb-4">
                {track.benefits.map((b, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-confirmed shrink-0 mt-0.5" />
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
          id="partner-form" style={{scrollMarginTop:150}}
          onSubmit={handleSubmit}
          className="lg:col-span-8 bg-white border border-line rounded-2xl p-4 sm:p-6 space-y-6 [&_input]:text-base [&_select]:text-base [&_textarea]:text-base [&_input]:min-h-11 [&_select]:min-h-11 [&_label]:text-sm [&_button[type=submit]]:min-h-12 [&_button[type=submit]]:text-base"
        >
          <div className="border-b border-line pb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-panel text-ink">
                {t('Анкета партнёра', 'Partner Onboarding Application')}
              </h2>
              <p className="text-xs text-muted mt-0.5">
                {t(
                  'Администратор проверит заявку. Если её одобрят, вы сможете согласовать условия.',
                  'We’ll review your application. Once approved, you can add your first listing.'
                )}
              </p>
            </div>
            <label className="text-xs font-semibold text-teal-900 w-full">
              {t('Направление партнёрства','Partner category')}
              <select className="block mt-1 w-full rounded-xl border p-3" value={selectedTrack}
                onChange={e=>setSelectedTrack(e.target.value as ApplicationPath)}>
                {tracks.map(track=><option key={track.id} value={track.id}>{track.title}</option>)}
              </select>
              <span className="block mt-2">{tracks.find(track=>track.id===selectedTrack)?.rateSummary}</span>
            </label>
          </div>

          <aside className="rounded-xl bg-teal-50 p-3 text-sm leading-relaxed text-teal-950">
            <strong>{t('Что подготовить','What to prepare')}</strong>
            <p>{guide}</p>
            <p>{t('Не прикладывайте паспортные и банковские данные.', 'Leave out identity documents and bank details.')}</p>
          </aside>
          {submittedNotice && (
            <div role="status" className="p-3.5 rounded-xl bg-[#ECF7F2] border border-confirmed/25 text-xs text-confirmed flex items-center gap-2 font-medium">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{submittedNotice}</span>
            </div>
          )}

          {same && <p role="status" className="text-teal-900 text-sm">{same.status === 'pending'
            ? t('Мы уже получили вашу заявку по этому направлению. Повторно отправлять её не нужно.', 'We have your application for this category. No need to reapply.')
            : same.status==='suspended'?t('Доступ приостановлен. Свяжитесь с командой платформы.','Access paused. Contact our team.'): t('Заявка уже одобрена. Откройте кабинет партнёра в списке заявок выше.', 'Already approved. Open the partner workspace above.')}</p>}
          {errorMsg && (
            <div role="alert" className="p-3.5 rounded-xl bg-[#FDECEC] border border-danger/25 text-xs text-danger font-medium">
              {errorMsg}
            </div>
          )}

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
                placeholder={t('Например, Andaman Luxury Villas', 'e.g. Andaman Luxury Villas')}
                className="w-full bg-mist border border-ink/[0.14] rounded-xl px-3 py-2 text-ink placeholder:text-[#7C848D] focus:border-brand outline-none"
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
                className="w-full bg-mist border border-ink/[0.14] rounded-xl px-3 py-2 text-ink placeholder:text-[#7C848D] focus:border-brand outline-none"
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
                className="w-full bg-mist border border-ink/[0.14] rounded-xl px-3 py-2 text-ink placeholder:text-[#7C848D] focus:border-brand outline-none"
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
                className="w-full bg-mist border border-ink/[0.14] rounded-xl px-3 py-2 text-ink placeholder:text-[#7C848D] font-mono focus:border-brand outline-none"
              />
            </label>

            <label className="space-y-1.5">
              <span className="text-muted font-medium block">
                {t('Регион работы', 'Destination Market')}
              </span>
              <select
                value={destinationId}
                onChange={(e) => {
                  setDestinationId(e.target.value);
                  setSelectedDistricts([]);
                }}
                className="w-full bg-mist border border-ink/[0.14] rounded-xl px-3 py-2 text-ink focus:border-brand outline-none"
              >
                {destinations.map((dest) => (
                  <option key={dest.id} value={dest.id} className="bg-white text-ink">
                    {localizeDestinationName(dest.id, dest.name, lang)} ({dest.country})
                  </option>
                ))}
              </select>
            </label>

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
                className="w-full bg-mist border border-ink/[0.14] rounded-xl px-3 py-2 text-ink font-mono tabular-nums focus:border-brand outline-none"
              />
            </label>
          </div>

          {/* Canonical Districts Selector */}
          {selectedDest && selectedDest.neighborhoods.length > 0 && (
            <div className="space-y-2 text-xs">
              <span className="text-muted font-medium block">
                {t('Районы работы (необязательно)', 'Districts served (optional)')}
              </span>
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
                      className={`px-3 py-1.5 rounded-lg border text-xs transition-colors cursor-pointer ${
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
            </div>
          )}

          {/* Calendar Ownership Model Selection */}
          <div className="space-y-2.5 text-xs">
            <span className="text-muted font-medium block">
              {t('Как вы будете подтверждать бронирования', 'Calendar Ownership & Booking Model')}
            </span>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <button
                type="button"
                aria-pressed={calendarPreference === 'platform_owned'}
                onClick={() => setCalendarPreference('platform_owned')}
                className={`p-3.5 rounded-xl border text-left space-y-1 transition-colors cursor-pointer ${
                  calendarPreference === 'platform_owned'
                    ? 'bg-[#ECF7F2]/60 border-brand text-ink'
                    : 'bg-mist border-ink/[0.1] text-muted hover:border-brand/35'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold text-ink">
                  <CalendarCheck2 className="w-4 h-4 text-confirmed" />
                  <span>{t('Календарь платформы', 'Platform calendar')}</span>
                </div>
                <p className="text-xs text-muted">
                  {t(
                    'Обновляйте свободные даты на платформе. Возможность мгновенной брони зависит от настроек предложения.',
                    'Manage availability on the platform. Instant booking depends on the listing settings.'
                  )}
                </p>
              </button>

              <button
                type="button"
                aria-pressed={calendarPreference === 'partner_external'}
                onClick={() => setCalendarPreference('partner_external')}
                className={`p-3.5 rounded-xl border text-left space-y-1 transition-colors cursor-pointer ${
                  calendarPreference === 'partner_external'
                    ? 'bg-[#FDF6E9]/70 border-ochre text-ink'
                    : 'bg-mist border-ink/[0.1] text-muted hover:border-ochre/40'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold text-ink">
                  <Clock className="w-4 h-4 text-ochre" />
                  <span>
                    {t(
                      `Свой календарь · срок ответа до ${registries.commissions.defaultPartnerSlaHours} ч`,
                      locale==='th'? `ปฏิทินพาร์ทเนอร์ · ตอบภายใน ${registries.commissions.defaultPartnerSlaHours} ชั่วโมง` : `Partner Calendar · ${registries.commissions.defaultPartnerSlaHours}h Verified SLA`
                    )}
                  </span>
                </div>
                <p className="text-xs text-muted">
                  {t(
                    'Проверяйте даты в своём календаре и отвечайте на каждый запрос. Если даты заняты, сообщите об этом гостю.',
                    'You confirm availability on request; if the dates are taken, we find the guest a replacement.'
                  )}
                </p>
              </button>
            </div>
          </div>

          {!portfolioSummary.trim() && <button className="min-h-11 text-sm text-teal-900 underline" type="button" onClick={()=>{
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
              id="partner-description" minLength={2} maxLength={selectedTrack==='management_company'?1500-managerPrefix.length:1500} value={portfolioSummary}
              onChange={(e) => setPortfolioSummary(e.target.value)}
              placeholder={guide}
              className="w-full bg-mist border border-ink/[0.14] rounded-xl px-3 py-2 text-ink placeholder:text-[#7C848D] focus:border-brand outline-none"
            />
          </label>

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
              disabled={submitting || !!same}
              className="px-5 py-2.5 bg-brand hover:bg-brand-hover disabled:opacity-50 text-white text-xs font-semibold rounded-xl inline-flex items-center gap-2 cursor-pointer transition-colors"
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
        </form>

        {/* Right Column: Commercial Terms & Guest Protection Preview */}
        <div className="lg:col-span-4 space-y-5">
          <div className="bg-white border border-line rounded-2xl p-5 space-y-4 shadow-[0_2px_12px_rgba(20,23,26,0.04)]">
            <h3 className="text-subhead text-ink">
              {t('Комиссии', 'Canonical Commission Schedule')}
            </h3>
            <div className="space-y-2 text-xs">
              {(
                [
                  ['short_term_rental', t('Краткосрочная аренда', 'Short-Term Rentals')],
                  ['long_term_rental', t('Долгосрочная аренда', 'Long-Term Rentals')],
                  ['property_sale', t('Продажа недвижимости', 'Property Sales')],
                  ['local_service', t('Услуги', 'Local Services')],
                  ['experience_charter', t('Впечатления', 'Experiences & Charters')],
                ] as const
              ).map(([key, label]) => (
                <div
                  key={key}
                  className="flex items-center justify-between py-2 border-b border-ink/[0.06] last:border-none"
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

          <div className="bg-white border border-line rounded-2xl p-5 space-y-3 shadow-[0_2px_12px_rgba(20,23,26,0.04)]">
            <div className="flex items-center gap-2 text-sm font-display font-semibold text-ink">
              <ShieldCheck className="w-4 h-4 text-confirmed" />
              <span>{t('Как защищаем интересы клиентов', 'Customer Protection Standard')}</span>
            </div>
            <div className="space-y-3 text-xs">
              {registries.taxonomies.protectionHighlights.map((item, idx) => (
                <div key={idx} className="space-y-0.5">
                  <div className="font-semibold text-ink">{t(item.titleRu, item.titleEn)}</div>
                  <div className="text-muted leading-relaxed">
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
