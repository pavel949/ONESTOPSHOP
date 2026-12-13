import {destinationDay} from '../domain/destinationClock';
import { arrivalSituations, matchesSituation } from '../domain/arrivalSituations';
import React, { useEffect, useMemo, useState } from 'react';
import MarketplacePageHeader from './MarketplacePageHeader';
import { motion, AnimatePresence } from 'motion/react';
import {
  AlertTriangle,
  ArrowRight,
  Baby,
  Briefcase,
  CheckCircle,
  Clock,
  Compass,
  HeartPulse,
  Home,
  Mail,
  MessageCircle,
  PartyPopper,
  Scale,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  X,
  AlertCircle,
} from 'lucide-react';
import {
  BookingRecord,
  EnquiryType,
  LifeSituationCategoryId,
  SituationUrgency,
  UnifiedUserProfile,
} from '../types';
import { useLanguage } from '../i18n';
import {
  ADMIN_CONTACT_EMAIL,
  HAS_PUBLIC_CONTACT_EMAIL,
  ADMIN_WHATSAPP_NUMBER,
  ADMIN_WHATSAPP_DISPLAY,
  buildAdminMailtoUrl,
  buildAdminWhatsAppUrl,
} from '../utils/contactRouting';
import type { ServicesFilterKey } from './ServicesMarketplace';

export interface LifeSituationCategoryMeta {
  id: LifeSituationCategoryId;
  labelRu: string;
  labelEn: string;
  subtitleRu: string;
  subtitleEn: string;
  icon: React.FC<{ className?: string; strokeWidth?: number }>;
}

export const LIFE_SITUATION_CATEGORIES: LifeSituationCategoryMeta[] = [
  {
    id: 'arrival_everyday',
    labelRu: 'Планирование приезда',
    labelEn: 'Plan your arrival',
    subtitleRu: 'Жильё на отпуск, авто, трансфер, Fast Track, вопросы въезда и первые дни',
    subtitleEn: 'Vacation stays, car rental, transfers, Fast Track, entry advice and first days',
    icon: Home,
  },
  {
    id: 'family_kids',
    labelRu: 'Семья и дети',
    labelEn: 'Family & Kids',
    subtitleRu: 'Школы и детсады, проверенные няни, педиатр на виллу и безопасность дома',
    subtitleEn: 'International schools, vetted nannies, on-call pediatricians & pool safety',
    icon: Baby,
  },
  {
    id: 'events_celebrations',
    labelRu: 'События и праздники',
    labelEn: 'Events & Celebrations',
    subtitleRu: 'Дни рождения, ужины с шефом на вилле, яхтенные вечеринки, свадьбы и VIP-билеты',
    subtitleEn: 'Birthdays, private villa chef dinners, yacht celebrations & VIP event access',
    icon: PartyPopper,
  },
  {
    id: 'relocation_pmzh',
    labelRu: 'Переезд на ПМЖ',
    labelEn: 'Relocation & Long-Stay',
    subtitleRu: 'Визы DTV, LTR и KITAS, регистрация TM30, банк, права и спокойный старт',
    subtitleEn: 'DTV/LTR/KITAS visas, TM30 filing, local bank accounts, driver licenses & setup',
    icon: Compass,
  },
  {
    id: 'health_safety',
    labelRu: 'Здоровье и страховка',
    labelEn: 'Health & Insurance',
    subtitleRu: 'Врач на дом, переводчик в клинике, подбор страховки и аналоги лекарств',
    subtitleEn: 'Doctor house calls, bilingual hospital escort, insurance selection & pharmacy',
    icon: HeartPulse,
  },
  {
    id: 'legal_property_protection',
    labelRu: 'Правовая защита',
    labelEn: 'Legal Protection',
    subtitleRu: 'Споры по депозиту, проверка договоров и Chanote, помощь при ДТП и с документами',
    subtitleEn: 'Deposit disputes, lease & title audits, traffic/police support & passport loss',
    icon: Scale,
  },
  {
    id: 'business_finance',
    labelRu: 'Бизнес и финансы',
    labelEn: 'Business & Finance',
    subtitleRu: 'Компании Co. Ltd / BOI / PMA, ВНЖ, налоговое резидентство и расчёты',
    subtitleEn: 'Company setup (Co. Ltd/BOI/PMA), work permits, tax residency & cross-border',
    icon: Briefcase,
  },
  {
    id: 'emergency_24_7',
    labelRu: 'Срочная помощь',
    labelEn: 'Urgent help',
    subtitleRu: 'Помощь на границе, переводчик в больницу, юрист и бытовые аварии',
    subtitleEn: 'Border assistance, medical interpreting, legal contacts and home emergencies',
    icon: AlertTriangle,
  },
];


interface LifeSituationItem {
  id: string;
  category: LifeSituationCategoryId;
  urgency: SituationUrgency;
  titleRu: string;
  titleEn: string;
  problemRu: string;
  problemEn: string;
  deliverablesRu: string[];
  deliverablesEn: string[];
  responseTimeRu: string;
  responseTimeEn: string;
  priceGuideRu: string;
  priceGuideEn: string;
  actionType: 'enquiry' | 'sos';
  linkedMarketplace?: {
    labelRu: string;
    labelEn: string;
    tab: 'stays' | 'experiences' | 'services' | 'investments' | 'relocation';
    serviceFilter?: ServicesFilterKey;
    experienceVerticalId?: string;
    staysDealIntent?: 'rent_short' | 'rent_long';
  };
}

export const LIFE_SITUATIONS_CATALOG: LifeSituationItem[] = [
  ...arrivalSituations,
  // 1. Семья и дети
  {
    id: 'sit_school_admission',
    category: 'family_kids',
    urgency: 'relocation',
    titleRu: 'Подбор международной школы и зачисление ребёнка',
    titleEn: 'International School Matching & Admission Tour',
    problemRu:
      'Поможем выбрать школу под возраст и программу (IB, British, Montessori), организуем просмотр кампусов, тестирование и перевод документов.',
    problemEn:
      'Match IB, British or Montessori schools, schedule campus tours, coordinate assessments, and handle admissions paperwork.',
    deliverablesRu: [
      'Подбор 3–4 школ рядом с вашим районом проживания',
      'Сопровождение на турах по кампусам и встреча с приёмной комиссией',
      'Школьный трансфер с проверенным водителем и оформление Ed-визы',
    ],
    deliverablesEn: [
      'Shortlist 3–4 vetted schools matching curriculum & commute',
      'Accompanied campus tours and admissions interviews',
      'Dedicated school-run driver & student visa guidance',
    ],
    responseTimeRu: 'План за 24 часа',
    responseTimeEn: '24h school shortlist',
    priceGuideRu: 'от $180 за пакет',
    priceGuideEn: 'from $180 package',
    actionType: 'enquiry',
    linkedMarketplace: {
      labelRu: 'Подобрать жильё у школ',
      labelEn: 'Homes Near Schools',
      tab: 'stays',
      staysDealIntent: 'rent_long',
    },
  },
  {
    id: 'sit_nanny_care',
    category: 'family_kids',
    urgency: 'planned',
    titleRu: 'Проверенная няня, бебиситтер и безопасность на вилле',
    titleEn: 'Vetted Nanny, Babysitter & Child-Safe Villa Setup',
    problemRu:
      'Няни с рекомендациями и медкнижкой — на вечер, неделю или месяц. Поставим ограждение у бассейна и детские автокресла.',
    problemEn:
      'Background-checked nannies (hourly, vacation, or monthly), temporary pool safety fences, cribs, and ISOFIX car seats.',
    deliverablesRu: [
      'Подбор няни с опытом и знанием русского или английского языка',
      'Доставка кроватки, стульчика, коляски и автокресла к заезду',
      'Временное ограждение бассейна для малышей на период аренды',
    ],
    deliverablesEn: [
      'Screened bilingual nanny matching & interview',
      'Rental crib, stroller, high chair & ISOFIX seat delivery',
      'Removable pool safety fence installation',
    ],
    responseTimeRu: 'Подбор за 2–4 часа',
    responseTimeEn: '2–4h dispatch',
    priceGuideRu: 'от $45 за смену',
    priceGuideEn: 'from $45 / session',
    actionType: 'enquiry',
    linkedMarketplace: {
      labelRu: 'Раздел «Дом и быт»',
      labelEn: 'Home & Care Catalog',
      tab: 'services',
      serviceFilter: 'group:home_care',
    },
  },
  {
    id: 'sit_pediatrician',
    category: 'family_kids',
    urgency: 'urgent',
    titleRu: 'Педиатр на виллу и сопровождение в клинике',
    titleEn: 'In-Villa Pediatrician & Bilingual Clinic Escort',
    problemRu:
      'Температура, аллергия или нужна справка в школу — врач приедет на виллу, или мы запишем вас в клинику без очереди.',
    problemEn:
      'When your child has a fever, rash, or needs school immunization clearance — fast doctor dispatch or VIP hospital escort.',
    deliverablesRu: [
      'Связь с педиатром и переводчиком в течение 15 минут',
      'Запись в Bangkok Hospital или другую международную клинику без ожидания',
      'Оформление документов для страховой компании',
    ],
    deliverablesEn: [
      'Doctor & bilingual coordinator connected within 15 min',
      'Priority pediatric appointment without lobby queues',
      'Insurance claim & medical invoice support',
    ],
    responseTimeRu: 'Ответ за 15 мин',
    responseTimeEn: '15 min response',
    priceGuideRu: 'от $90 за выезд',
    priceGuideEn: 'from $90 visit',
    actionType: 'enquiry',
  },

  // 2. Особые события и праздники
  {
    id: 'sit_birthday_villa',
    category: 'events_celebrations',
    urgency: 'planned',
    titleRu: 'День рождения, юбилей или вечеринка на вилле',
    titleEn: 'Private Villa Birthday, Anniversary or Celebration',
    problemRu:
      'Возьмём организацию на себя: шеф-повар, бармен, цветы и шары, торт, аниматор для детей и фотограф.',
    problemEn:
      'Turnkey villa celebration: Michelin-trained chef, mixologist, floral/balloon decor, custom cake, kids entertainer & photographer.',
    deliverablesRu: [
      'Меню от личного шеф-повара (барбекю из морепродуктов, детское меню)',
      'Декор, музыка, фотосъёмка и уборка после мероприятия',
      'Согласование времени и правил тишины с управляющей компанией виллы',
    ],
    deliverablesEn: [
      'Custom 5-course chef menu or seafood grill + kids menu',
      'Full decor, photographer, sound setup & next-morning cleanup',
      'Estate noise/visitor clearance handled for you',
    ],
    responseTimeRu: 'Смета за 2 часа',
    responseTimeEn: '2h custom quote',
    priceGuideRu: 'от $320 за ужин',
    priceGuideEn: 'from $320 dinner',
    actionType: 'enquiry',
    linkedMarketplace: {
      labelRu: 'Шеф-повара во Впечатлениях',
      labelEn: 'View Culinary & Chefs',
      tab: 'experiences',
      experienceVerticalId: 'food_culture',
    },
  },
  {
    id: 'sit_yacht_celebration',
    category: 'events_celebrations',
    urgency: 'planned',
    titleRu: 'Свадьба, предложение руки или праздник на частной яхте',
    titleEn: 'Yacht Celebration, Proposal or Intimate Sunset Ceremony',
    problemRu:
      'Катамаран или яхта только для вас, тихие бухты на закате, шампанское, живая музыка и трансфер гостей от виллы.',
    problemEn:
      'Private catamaran or motor yacht to secluded sunset coves, floral setup, champagne catering, photographer & door-to-pier transfers.',
    deliverablesRu: [
      'Подбор яхты от 4 до 30 гостей с капитаном и стюардом',
      'Праздничный декор, кейтеринг, водные игрушки (Seabob, SUP)',
      'Минивэны Alphard или V-Class от виллы до марины и обратно',
    ],
    deliverablesEn: [
      'Private yacht matched for 4–30 guests with full crew',
      'Custom floral styling, catering, champagne & water toys',
      'Roundtrip VIP MPV transfers from villas to marina',
    ],
    responseTimeRu: 'Подберём яхту за час',
    responseTimeEn: '1h yacht match',
    priceGuideRu: 'от $1,450 за яхту',
    priceGuideEn: 'from $1,450 charter',
    actionType: 'enquiry',
    linkedMarketplace: {
      labelRu: 'Все яхты и морские программы',
      labelEn: 'Explore Sea Programs',
      tab: 'experiences',
      experienceVerticalId: 'sea_programs',
    },
  },

  // 3. Переезд на ПМЖ
  {
    id: 'sit_visa_tm30',
    category: 'relocation_pmzh',
    urgency: 'relocation',
    titleRu: 'Долгосрочные визы (DTV, LTR, Family, KITAS) и отчёт TM30',
    titleEn: 'Long-Term Visas (DTV, LTR, Family, KITAS) & TM30 Compliance',
    problemRu:
      'Подберём визу, с которой не придётся делать визаран, соберём документы, подадим уведомление TM30 и вовремя продлим срок.',
    problemEn:
      'Choose the right multi-year visa, prepare financials, file mandatory landlord TM30 registration, and handle 90-day / renewal filings.',
    deliverablesRu: [
      'Проверим, на какую визу вы можете подать: DTV, LTR, пенсионную, семейную или бизнес',
      'Договоримся с владельцем жилья о регистрации TM30',
      'Сходим с вами в иммиграционный офис и поможем с переводом',
    ],
    deliverablesEn: [
      'Eligibility audit across DTV, LTR, Family Non-O or Investor KITAS',
      'Verified landlord TM30 filing for every rental',
      'Bilingual officer escort at local Immigration Bureau',
    ],
    responseTimeRu: 'Консультация сегодня',
    responseTimeEn: 'Same-day review',
    priceGuideRu: 'от $240 за пакет',
    priceGuideEn: 'from $240 package',
    actionType: 'enquiry',
    linkedMarketplace: {
      labelRu: 'Чек-лист переезда и AI-гид',
      labelEn: 'Open Relocation Checklist',
      tab: 'relocation',
    },
  },
  {
    id: 'sit_soft_landing',
    category: 'relocation_pmzh',
    urgency: 'relocation',
    titleRu: 'Первая неделя после переезда: банк, права, связь и авто',
    titleEn: '7-Day Soft Landing: Banking, Local License, SIM & Car',
    problemRu:
      'За первую неделю сделаем то, на что обычно уходят месяцы: счёт в банке и QR-оплата, права на авто или байк, интернет и страховка.',
    problemEn:
      'Complete in week one what takes expats months: local bank + PromptPay QR, Thai/Bali driver license, fiber Wi-Fi, and family vehicle.',
    deliverablesRu: [
      'Встреча в аэропорту, трансфер, местная eSIM и продукты на первые дни',
      'Сопровождение в банк для открытия счёта и подключения QR-платежей',
      'Получение местных водительских прав и подбор авто на долгий срок',
    ],
    deliverablesEn: [
      'Airport fast-track, executive pickup, local eSIM & villa welcome pack',
      'Bank branch escort for local account & QR payments',
      'Local driver license conversion & monthly car lease',
    ],
    responseTimeRu: 'Старт со дня прилёта',
    responseTimeEn: 'Starts on arrival',
    priceGuideRu: 'от $290 за сопровождение',
    priceGuideEn: 'from $290 bundle',
    actionType: 'enquiry',
    linkedMarketplace: {
      labelRu: 'Юристы и визы в Сервисах',
      labelEn: 'Legal & Visa Services',
      tab: 'services',
      serviceFilter: 'group:legal_tax',
    },
  },

  // 4. Планирование приезда
  {
    id: 'sit_villa_repair',
    category: 'arrival_everyday',
    urgency: 'urgent',
    titleRu: 'Авария или поломка на вилле: кондиционер, вода, электрика, клининг',
    titleEn: 'Same-Day Villa Rescue: AC Wash, Plumbing, Power & Deep Clean',
    problemRu:
      'Протёк кондиционер, сломался насос в бассейне, засорился слив или нужна генеральная уборка — приедет наша бригада.',
    problemEn:
      'AC leaking, pump failure, Wi-Fi outage, or urgent post-arrival deep clean — dispatch our salaried engineering & housekeeping crew.',
    deliverablesRu: [
      'Наши техники приезжают с инструментом и запчастями',
      'Гарантия на выполненные работы 90 дней и фотоотчёт владельцу',
      'Обработка от комаров и термитов, безопасная для детей и животных',
    ],
    deliverablesEn: [
      'Salaried MEP technicians with parts on hand',
      '90-day repair warranty & photo sign-off report',
      'Child & pet-safe mosquito and termite barrier',
    ],
    responseTimeRu: 'Выезд от 45 мин',
    responseTimeEn: '45 min dispatch',
    priceGuideRu: 'от $75 за визит',
    priceGuideEn: 'from $75 / visit',
    actionType: 'enquiry',
    linkedMarketplace: {
      labelRu: 'Открыть «Дом и быт»',
      labelEn: 'Open Home Care',
      tab: 'services',
      serviceFilter: 'group:home_care',
    },
  },
  // 5. Здоровье и страховка
  {
    id: 'sit_insurance_check',
    category: 'health_safety',
    urgency: 'planned',
    titleRu: 'Медицинская страховка для жизни и спорта за рубежом',
    titleEn: 'Expat Health Insurance Selection & Hospital Pre-Check',
    problemRu:
      'Подберём международный или местный полис, по которому клиника выставляет счёт страховой напрямую. С покрытием байка и водного спорта.',
    problemEn:
      'Compare international and local policies with direct hospital cashless billing, covering scooter travel, water sports, and maternity.',
    deliverablesRu: [
      'Заранее разберём исключения в вашем текущем полисе',
      'Оформление полиса с прямым расчётом с Bangkok Hospital / BIMC',
      'Линия медицинской помощи 24/7 на русском языке',
    ],
    deliverablesEn: [
      'Audit exclusions in existing travel/expat policies',
      'Cashless direct-billing hospital network setup',
      '24/7 bilingual medical desk access',
    ],
    responseTimeRu: 'Подбор за 3 часа',
    responseTimeEn: '3h comparison',
    priceGuideRu: 'Консультация $60',
    priceGuideEn: '$60 audit / free with policy',
    actionType: 'enquiry',
  },

  // 6. Правовая защита и споры
  {
    id: 'sit_deposit_dispute',
    category: 'legal_property_protection',
    urgency: 'urgent',
    titleRu: 'Защита депозита и споры с арендодателем или агентством',
    titleEn: 'Security Deposit Recovery & Landlord Dispute Resolution',
    problemRu:
      'Не возвращают залог, завышают счёт за электричество или требуют доплату при выезде — подключим юриста.',
    problemEn:
      'Landlord withholding security deposit, overcharging utilities, or claiming pre-existing wear — our bilingual counsel intervenes immediately.',
    deliverablesRu: [
      'Юридический разбор договора аренды и фиксация состояния объекта',
      'Досудебная претензия на тайском или индонезийском и английском',
      'Переговоры с владельцем или управляющей компанией до возврата денег',
    ],
    deliverablesEn: [
      'Bilingual lease review & photographic condition audit',
      'Formal Thai/Indonesian demand notice to landlord',
      'Mediated settlement & deposit recovery representation',
    ],
    responseTimeRu: 'Включаемся за 30 мин',
    responseTimeEn: '30 min legal intake',
    priceGuideRu: 'от $150 за дело',
    priceGuideEn: 'from $150 case',
    actionType: 'enquiry',
    linkedMarketplace: {
      labelRu: 'Юридические услуги',
      labelEn: 'Legal & Tax Desk',
      tab: 'services',
      serviceFilter: 'group:legal_tax',
    },
  },
  {
    id: 'sit_deal_audit',
    category: 'legal_property_protection',
    urgency: 'planned',
    titleRu: 'Проверка договора и титула (Chanote / Freehold) перед покупкой',
    titleEn: 'Pre-Purchase Title Deed (Chanote / PBG) & Contract Due Diligence',
    problemRu:
      'До того как вы внесёте задаток, проверим право собственности, обременения, разрешение EIA и квоту для иностранцев.',
    problemEn:
      'Before wiring a deposit on a condo or villa, verify Chanote title, encumbrances, EIA permit, developer track record, and Freehold quota.',
    deliverablesRu: [
      'Выписка из Земельного департамента и проверка истории объекта',
      'Правка договора в интересах покупателя (защита от задержки сдачи)',
      'Подскажем, как безопаснее оформить владение: Freehold, Leasehold или через компанию',
    ],
    deliverablesEn: [
      'Land Department title & encumbrance verification',
      'Redline SPA amendments protecting against handover delays',
      'Optimal ownership structure (Freehold / Leasehold / Co.)',
    ],
    responseTimeRu: 'Отчёт за 48 часов',
    responseTimeEn: '48h legal memo',
    priceGuideRu: 'от $180 за проверку',
    priceGuideEn: 'from $180 audit',
    actionType: 'enquiry',
    linkedMarketplace: {
      labelRu: 'Смотреть новостройки и застройщиков',
      labelEn: 'Browse New Builds & Developers',
      tab: 'investments',
    },
  },

  // 7. Бизнес и финансы
  {
    id: 'sit_company_tax',
    category: 'business_finance',
    urgency: 'relocation',
    titleRu: 'Открытие компании, Work Permit и налоговое резидентство',
    titleEn: 'Company Incorporation (Co. Ltd / BOI / PT PMA) & Tax Residency',
    problemRu:
      'Поможем легально вести бизнес, сдавать виллы или работать на фрилансе: компания, счёт, лицензия и бухгалтерия.',
    problemEn:
      'Compliant business launch, villa management structure, BOI/PT PMA licensing, corporate banking, work permits, and monthly CPA tax.',
    deliverablesRu: [
      'Регистрация Thai Co. Ltd, BOI или PT PMA на Бали за 14–21 день',
      'Налоговое планирование (PND 90/91, правила зачисления зарубежного дохода)',
      'Оформление рабочего разрешения и годового ВНЖ для основателей',
    ],
    deliverablesEn: [
      'Turnkey DBD / BOI / OSS incorporation in 14–21 days',
      'Cross-border tax residency & remittance structuring',
      'Non-B Work Permit or Investor KITAS processing',
    ],
    responseTimeRu: 'Разбор за день',
    responseTimeEn: 'Same-day consult',
    priceGuideRu: 'от $280 разбор / $1,450 полное сопровождение',
    priceGuideEn: '$280 tax / $1,450 setup',
    actionType: 'enquiry',
    linkedMarketplace: {
      labelRu: 'Раздел «Услуги для бизнеса»',
      labelEn: 'Open Business Services',
      tab: 'services',
      serviceFilter: 'group:business',
    },
  },

  // 8. Экстренные ситуации SOS 24/7
  {
    id: 'sit_sos_medical_police',
    category: 'emergency_24_7',
    urgency: 'urgent',
    titleRu: 'Больница, ДТП, полиция или утеря паспорта',
    titleEn: 'Hospital, Traffic Accident, Police or Lost Passport',
    problemRu:
      'При угрозе жизни сначала позвоните в местную экстренную службу. У координатора можно запросить помощь переводчика или юриста.',
    problemEn:
      'In immediate danger call local emergency services first. You can request an interpreter or lawyer through the coordinator.',
    deliverablesRu: [
      'Уточнение доступности координатора',
      'Выезд переводчика в приёмный покой или к месту ДТП / в полицию',
      'Оформление справок для консульства и страховой компании',
    ],
    deliverablesEn: [
      'Check coordinator availability',
      'On-site translator & counsel at ER or police station',
      'Consulate & insurer documentation coordination',
    ],
    responseTimeRu: 'По доступности',
    responseTimeEn: 'Subject to availability',
    priceGuideRu: 'Приоритетный выезд SOS',
    priceGuideEn: 'Priority SOS dispatch',
    actionType: 'sos',
  },
  {
    id: 'sit_sos_night_villa',
    category: 'emergency_24_7',
    urgency: 'urgent',
    titleRu: 'Ночная авария в доме или потеря ключей / заблокирован сейф',
    titleEn: 'After-Hours Villa Emergency: Leak, Power Outage or Lockout',
    problemRu:
      'Прорвало трубу, выбило электричество, захлопнулась дверь или сломался замок — уточните возможность выезда бригады.',
    problemEn:
      'Midnight water leak, power outage, broken smart-lock or lockout — check technician availability.',
    deliverablesRu: [
      'Аварийное перекрытие воды, восстановление электричества и вскрытие замков',
      'Если жить там пока нельзя, найдём временное жильё',
      'Фотофиксация инцидента для защиты от претензий владельца',
    ],
    deliverablesEn: [
      'Emergency shutoff, electrical restore & locksmith',
      'Immediate backup stay coordination if uninhabitable',
      'Timestamped photo log protecting guest liability',
    ],
    responseTimeRu: 'По доступности',
    responseTimeEn: 'Subject to availability',
    priceGuideRu: 'Через экстренную линию SOS',
    priceGuideEn: 'Immediate SOS line',
    actionType: 'sos',
  },
];

interface LifeSituationsHubProps {
  destinationId?: string;
  destinationName: string;
  initialCategory?: LifeSituationCategoryId | 'all';
  isAuthenticated: boolean;
  profile: UnifiedUserProfile | null;
  userBookings?: BookingRecord[];
  onRequireAuth: () => void;
  onOpenSos: () => void;
  onNavigateMarketplace: (target: {
    tab: 'stays' | 'experiences' | 'services' | 'investments' | 'relocation';
    serviceFilter?: ServicesFilterKey;
    experienceVerticalId?: string;
    staysDealIntent?: 'rent_short' | 'rent_long';
  }) => void;
  onCreateEnquiry: (params: {
    enquiryType: EnquiryType;
    subjectTitle: string;
    situationCategory?: LifeSituationCategoryId;
    urgency?: SituationUrgency;
    relatedBookingId?: string;
    clientName?: string;
    clientEmail?: string;
    clientPhone?: string;
    checkInDate?: string;
    message: string;
  }) => Promise<void>;
}

export default function LifeSituationsHub({
  destinationId,
  destinationName,
  initialCategory = 'all',
  isAuthenticated,
  profile,
  userBookings: bookings = [],
  onRequireAuth,
  onOpenSos,
  onNavigateMarketplace,
  onCreateEnquiry,
}: LifeSituationsHubProps) {
  const { lang, t } = useLanguage();
  const userBookings = bookings.filter(b => b.userId === profile?.userId && b.status !== 'cancelled'
    && b.status !== 'completed' && b.verticalKey !== 'experience_charter'
    && (!destinationId || b.destinationId === destinationId));
  const [selectedCategory, setSelectedCategory] = useState<LifeSituationCategoryId | 'all'>(
    initialCategory
  );
  const [urgencyFilter, setUrgencyFilter] = useState<'all' | SituationUrgency>('all');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    setSelectedCategory(initialCategory || 'all');
  }, [initialCategory]);

  // Situation Request Modal
  const [activeSituation, setActiveSituation] = useState<LifeSituationItem | null>(null);
  const [reqName, setReqName] = useState(profile?.name || '');
  const [reqEmail, setReqEmail] = useState(profile?.email || '');
  const [reqPhone, setReqPhone] = useState(profile?.phone || '');
  const today=destinationDay(destinationId);
  const [reqDate, setReqDate] = useState(today);
  const [reqDetails, setReqDetails] = useState('');
  const [selectedBookingId, setSelectedBookingId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sentSuccess, setSentSuccess] = useState(false);
  const [reqError, setReqError] = useState<string | null>(null);

  useEffect(() => {
    if (profile) {
      setReqName((prev) => prev || profile.name || '');
      setReqEmail((prev) => prev || profile.email || '');
      setReqPhone((prev) => prev || profile.phone || '');
    }
  }, [profile]);

  const filteredSituations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return LIFE_SITUATIONS_CATALOG.filter((item) => {
      if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
      if (urgencyFilter !== 'all' && item.urgency !== urgencyFilter) return false;
      if (!q) return true;
      const haystack = [
        item.titleRu,
        item.titleEn,
        item.problemRu,
        item.problemEn,
        LIFE_SITUATIONS_CATEGORY_LOOKUP[item.category].labelRu,
        LIFE_SITUATIONS_CATEGORY_LOOKUP[item.category].labelEn,
        ...item.deliverablesRu,
        ...item.deliverablesEn,
      ]
        .join(' ')
        .toLowerCase();
      return matchesSituation(haystack, q);
    });
  }, [selectedCategory, urgencyFilter, searchQuery]);

  const openRequestModal = (item: LifeSituationItem) => {
    setActiveSituation(item);
    setReqDate(today);
    setReqDetails('');
    setSelectedBookingId('');
    setReqError(null);
    setSentSuccess(false);
  };

  const handleSubmitSituationRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSituation || submitting) return;
    setReqError(null);
    if (!reqDetails.trim() && !activeSituation.id.startsWith('sit_entry_')) {
      setReqError(
        t(
          'Опишите вашу ситуацию или задачу в 1–2 предложениях.',
          'Please briefly describe your situation.'
        )
      );
      return;
    }
    if (!isAuthenticated) {
      onRequireAuth();
      return;
    }
    setSubmitting(true);
    try {
      const catMeta = LIFE_SITUATIONS_CATALOG.find((s) => s.id === activeSituation.id);
      await onCreateEnquiry({
        enquiryType: 'life_situation',
        subjectTitle: `[Жизненная ситуация] ${catMeta?.titleRu || activeSituation.titleRu}`,
        situationCategory: activeSituation.category,
        urgency: activeSituation.urgency,
        ...(userBookings.some(b=>b.id===selectedBookingId) ? { relatedBookingId: selectedBookingId } : {}),
        clientName: reqName.trim() || profile?.name || 'Guest',
        clientEmail: reqEmail.trim() || profile?.email || '',
        clientPhone: reqPhone.trim() || profile?.phone || '',
        ...(reqDate ? {checkInDate: reqDate} : {}),
        message: activeSituation.id.startsWith('sit_entry_') ? activeSituation.titleRu : reqDetails.trim(),
      });
      setSentSuccess(true);
    } catch (err) {
      console.error('LifeSituationsHub operation failed');
      setReqError(
        t(
          'Не удалось сохранить заявку. Напишите нам сразу в WhatsApp ниже.',
          'Could not save enquiry. Please message us directly via WhatsApp below.'
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  const activeCategoryMeta = LIFE_SITUATION_CATEGORIES.find((c) => c.id === selectedCategory);

  // Never include enquiry details or client contact information in third-party URLs.
  const contactText = t(`Нужна помощь в локации ${destinationName}.`, `I need help in ${destinationName}.`);
  const whatsappUrl = buildAdminWhatsAppUrl(contactText);
  const mailtoUrl = buildAdminMailtoUrl(t('Помощь','Help'),contactText);
  const call = <a href={`tel:+${ADMIN_WHATSAPP_NUMBER}`} className="inline-flex items-center px-4 py-3 rounded-xl text-xs font-semibold bg-teal-900 text-white">
    {t('Позвонить нам','Call us')}
  </a>;

  return (
    <section className="space-y-8 text-[#14171A]" aria-label="Особые ситуации">
      <MarketplacePageHeader
        eyebrow={<>{destinationName} ·{' '}
            {t(
              'Помощь в жизненных ситуациях',
              'Expat Life Situations Marketplace'
            )}</>}
        title={<>{activeCategoryMeta
              ? lang === 'ru'
                ? activeCategoryMeta.labelRu
                : activeCategoryMeta.labelEn
              : t(
                  'Особые ситуации: от семьи и праздников до экстренной помощи',
                  'Planning, local services and urgent help'
                )}</>}
        description={<>{activeCategoryMeta
              ? lang === 'ru'
                ? activeCategoryMeta.subtitleRu
                : activeCategoryMeta.subtitleEn
              : t(
                  'Выберите задачу и перейдите к предложениям или оставьте запрос координатору. Сроки, цены и доступность уточняются до заказа.',
                  'Browse offers or contact a coordinator. Confirm availability, timing and prices before ordering.'
                )}</>}
        actions={<><button
            type="button"
            onClick={onOpenSos}
            className="px-4 py-2.5 bg-[#C53030] hover:bg-[#A62424] text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>{t('Срочная помощь', 'Urgent help')}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateMarketplace({ tab: 'relocation' })}
            className="px-4 py-2.5 bg-white border border-[#14171A]/[0.14] hover:border-[#0F4C4C] text-[#14171A] hover:text-[#0F4C4C] rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Compass className="w-3.5 h-3.5 text-[#0F4C4C]" />
            <span>{t('Чек-лист переезда и AI-гид', 'Relocation Checklist & AI')}</span>
          </button></>}
      />

      <aside className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-teal-50 p-4 text-teal-950">
        <div className="max-w-xl space-y-1">
          <h2 className="font-semibold">{t('Сложности на границе?', 'At the border?')}</h2>
          <p className="text-xs">{t('Запросите переводчика или контакт юриста. Мы не гарантируем въезд или немедленный ответ. Не отправляйте паспорт.', 'Request interpreting or legal contacts. Admission and immediate response are not guaranteed. Do not send your passport.')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {call}
          <a className="p-3 rounded-xl bg-white border border-teal-900/20 text-xs font-semibold" href={buildAdminWhatsAppUrl(t('Нужна помощь с переводом на границе.', 'I need an interpreter at the border.'))} target="_blank" rel="noreferrer">WhatsApp</a>
        </div>
      </aside>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {renderCategories()}
      </div>

      {/* Search & Urgency Filter Bar */}
      <div className="bg-white border border-[#14171A]/[0.08] p-3.5 rounded-2xl shadow-[0_2px_12px_rgba(20,23,26,0.03)] flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#8A929A] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            aria-label={t('Найти ситуацию', 'Find a situation')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t(
              'Школа, няня, день рождения, TM30, кондиционер, залог…',
              'Search situation: school, nanny, birthday, TM30, AC leak, deposit...'
            )}
            className="w-full pl-9 pr-3 py-2 bg-[#FAF8F4] border border-[#14171A]/[0.12] rounded-xl text-xs text-[#14171A] placeholder-[#8A929A] focus:outline-none focus:border-[#0F4C4C]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex flex-wrap bg-[#F2EFE9] p-1 rounded-xl border border-[#14171A]/[0.08] text-xs">
            {(
              [
                { id: 'all', ru: 'Все ситуации', en: 'All Situations' },
                { id: 'urgent', ru: 'Срочно / сегодня', en: 'Urgent / Today' },
                { id: 'planned', ru: 'Событие / визит', en: 'Planned / Event' },
                { id: 'relocation', ru: 'Переезд / ПМЖ', en: 'Relocation / Long' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                aria-pressed={urgencyFilter===opt.id}
                type="button"
                onClick={() => setUrgencyFilter(opt.id)}
                className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  urgencyFilter === opt.id
                    ? 'bg-[#0F4C4C] text-white font-semibold shadow-xs'
                    : 'text-[#5E666E] hover:text-[#14171A]'
                }`}
              >
                {t(opt.ru, opt.en)}
              </button>
            ))}
          </div>

          {selectedCategory !== 'all' && (
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className="px-3 py-1.5 rounded-xl bg-[#FDF6E9] border border-[#C89B3C]/35 text-xs font-semibold text-[#9A6B17] cursor-pointer hover:bg-[#FAECD2]"
            >
              {t('Показать все 8 тем', 'Show All 8 Topics')}
            </button>
          )}
        </div>
      </div>

      {/* Situations Cards Grid */}
      {filteredSituations.length === 0 ? (
        <div className="bg-white border border-dashed border-[#14171A]/[0.14] rounded-2xl p-10 text-center space-y-3">
          <p className="text-sm font-semibold text-[#14171A]">
            {t(
              'Готового решения под этот запрос нет, но мы поможем и с нестандартной задачей.',
              'No exact preset matched — you can send a custom request.'
            )}
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                setSelectedCategory('all');
                setUrgencyFilter('all');
                setSearchQuery('');
              }}
              className="px-4 py-2 bg-[#F2EFE9] text-[#14171A] rounded-xl text-xs font-medium cursor-pointer"
            >
              {t('Сбросить фильтры', 'Reset Filters')}
            </button>
            <button
              type="button"
              onClick={() =>
                openRequestModal({
                  id: 'sit_custom',
                  category: selectedCategory === 'all' ? 'arrival_everyday' : selectedCategory,
                  urgency: urgencyFilter === 'all' ? 'planned' : urgencyFilter,
                  titleRu: 'Своя ситуация',
                  titleEn: 'Custom Situation Request',
                  problemRu: 'Нестандартная задача на месте — опишите, что нужно организовать.',
                  problemEn: 'Custom on-site coordination request.',
                  deliverablesRu: ['Личный координатор на русском языке', 'План решения'],
                  deliverablesEn: ['Dedicated bilingual coordinator', 'Action plan'],
                  responseTimeRu: 'Ответ за 30 мин',
                  responseTimeEn: '30 min response',
                  priceGuideRu: 'Индивидуальный расчёт',
                  priceGuideEn: 'Custom quote',
                  actionType: 'enquiry',
                })
              }
              className="px-4 py-2 bg-[#0F4C4C] text-white rounded-xl text-xs font-semibold cursor-pointer"
            >
              {t('Описать ситуацию', 'Send Custom Situation')}
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {filteredSituations.map((sit) => {
            const catMeta = LIFE_SITUATIONS_CATEGORY_LOOKUP[sit.category];
            const CatIcon = catMeta.icon;
            const isEmergency = sit.actionType === 'sos';

            return (
              <article
                key={sit.id}
                className={`bg-white border rounded-2xl p-6 flex flex-col justify-between gap-5 transition-all shadow-[0_2px_12px_rgba(20,23,26,0.03)] ${
                  isEmergency
                    ? 'border-[#C53030]/30 hover:border-[#C53030]/60'
                    : 'border-[#14171A]/[0.08] hover:border-[#0F4C4C]/35'
                }`}
              >
                <div className="space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span
                      className={`inline-flex items-center gap-1.5 font-semibold ${
                        isEmergency ? 'text-[#C53030]' : 'text-[#A57A22]'
                      }`}
                    >
                      <CatIcon className="w-3.5 h-3.5" />
                      <span>{lang === 'ru' ? catMeta.labelRu : catMeta.labelEn}</span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0F4C4C]">
                      <Clock className="w-3.5 h-3.5" />
                      <span>{t(sit.responseTimeRu, sit.responseTimeEn)}</span>
                    </span>
                  </div>

                  <h3 className="text-card text-[#14171A]">
                    {t(sit.titleRu, sit.titleEn)}
                  </h3>

                  <p className="text-xs text-[#5E666E] leading-relaxed">
                    {t(sit.problemRu, sit.problemEn)}
                  </p>

                  <div className="bg-[#FAF8F4] border border-[#14171A]/[0.07] rounded-xl p-3.5 space-y-1.5">
                    <span className="text-[11px] font-semibold text-[#14171A] block">
                      {t('Что можно запросить', 'What you can request')}
                    </span>
                    <ul className="space-y-1.5 text-xs text-[#424950]">
                      {(lang === 'ru' ? sit.deliverablesRu : sit.deliverablesEn).map((line) => (
                        <li key={line} className="flex items-start gap-2">
                          <CheckCircle className="w-3.5 h-3.5 text-[#157F56] shrink-0 mt-0.5" />
                          <span>{line}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#14171A]/[0.08]">
                  <div className="text-xs">
                    <span className="text-[11px] text-[#5E666E] block">
                      {t('Ориентир', 'Guide')}
                    </span>
                    <span className="font-mono font-bold text-[#14171A]">
                      {t(sit.priceGuideRu, sit.priceGuideEn)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {sit.linkedMarketplace && (
                      <button
                        type="button"
                        onClick={() => onNavigateMarketplace(sit.linkedMarketplace!)}
                        className="px-3.5 py-2 bg-[#FAF8F4] border border-[#14171A]/[0.12] hover:border-[#0F4C4C] text-[#14171A] hover:text-[#0F4C4C] rounded-xl text-xs font-medium inline-flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <span>
                          {t(sit.linkedMarketplace.labelRu, sit.linkedMarketplace.labelEn)}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {sit.id === 'sit_entry_help' && call}
                    {isEmergency ? (
                      <button
                        type="button"
                        onClick={onOpenSos}
                        className="px-4 py-2 bg-[#C53030] hover:bg-[#A62424] text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>{t('Открыть SOS', 'Open SOS')}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openRequestModal(sit)}
                        className="px-4 py-2 bg-[#0F4C4C] hover:bg-[#0B3A3A] text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{t('Решить ситуацию', 'Request Help')}</span>
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Trust & Custom Situation CTA Strip */}
      <div className="bg-[#F2EFE9] border border-[#14171A]/[0.08] rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 max-w-2xl">
          <div className="w-10 h-10 rounded-xl bg-white border border-[#14171A]/[0.08] flex items-center justify-center shrink-0 text-[#0F4C4C]">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h3 className="text-card text-[#14171A]">
              {t(
                `Не нашли нужную ситуацию в ${destinationName}?`,
                `Need help with a unique situation in ${destinationName}?`
              )}
            </h3>
            <p className="text-xs text-[#5E666E] leading-relaxed">
              {t(
                'Опишите задачу консьержу — от редкого лекарства и перевода документов до сопровождения сделки или семейного праздника.',
                'Message our local team directly — from sourcing specific medications and document translations to event staging or urgent legal support.'
              )}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2.5 bg-[#157F56] hover:bg-[#116846] text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>WhatsApp {ADMIN_WHATSAPP_DISPLAY}</span>
          </a>
          <button
            type="button"
            onClick={() =>
              openRequestModal({
                id: 'sit_custom_desk',
                category: selectedCategory === 'all' ? 'arrival_everyday' : selectedCategory,
                urgency: urgencyFilter === 'all' ? 'planned' : urgencyFilter,
                titleRu: `Индивидуальная ситуация в локации ${destinationName}`,
                titleEn: `Custom Expat Request in ${destinationName}`,
                problemRu: 'Расскажите, с чем нужна помощь.',
                problemEn: 'Tell us what you need arranged on the ground.',
                deliverablesRu: ['Личный русскоязычный координатор', 'Смета до начала работы'],
                deliverablesEn: ['Bilingual coordinator', 'Clear upfront quote'],
                responseTimeRu: 'Ответ до 30 мин',
                responseTimeEn: 'Within 30 min',
                priceGuideRu: 'По задаче',
                priceGuideEn: 'Custom quote',
                actionType: 'enquiry',
              })
            }
            className="px-4 py-2.5 bg-[#0F4C4C] hover:bg-[#0B3A3A] text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{t('Оставить заявку', 'Submit Request')}</span>
          </button>
        </div>
      </div>

      {/* Modal: Request Help for Life Situation */}
      <AnimatePresence>
        {activeSituation && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-[#14171A]/55 backdrop-blur-sm flex items-center justify-center p-4 z-50 overflow-y-auto"
          >
            <motion.div
              initial={{ scale: 0.97, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.97, y: 10 }}
              role="dialog" aria-modal="true" aria-label={t(activeSituation.titleRu,activeSituation.titleEn)}
              onKeyDown={e=>{if(e.key==='Escape'&&!submitting)setActiveSituation(null)}}
              className="bg-white text-[#14171A] border border-[#14171A]/[0.12] rounded-2xl max-w-md w-full max-h-[90dvh] overflow-y-auto overscroll-contain shadow-2xl"
            >
              <div className="px-6 py-4 bg-[#FAF8F4] border-b border-[#14171A]/[0.08] flex items-center justify-between gap-3">
                <span className="font-display font-semibold text-sm text-[#14171A] line-clamp-1">
                  {t(activeSituation.titleRu, activeSituation.titleEn)}
                </span>
                <button
                  type="button"
                  aria-label={t('Закрыть','Close')} disabled={submitting}
                  onClick={() => setActiveSituation(null)}
                  className="text-[#5E666E] hover:text-[#14171A] cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {sentSuccess ? (
                <div className="p-6 text-center space-y-4">
                  <CheckCircle className="w-9 h-9 text-[#157F56] mx-auto" />
                  <div className="space-y-1">
                    <p className="font-display font-semibold text-base text-[#14171A]">
                      {t('Заявка принята в работу', 'Request Received')}
                    </p>
                    <p className="text-xs text-[#5E666E] leading-relaxed">
                      {t(
                        'Заявка сохранена. Если вопрос срочный, свяжитесь с нами напрямую.',
                        'Your request was saved. For urgent questions contact us directly.'
                      )}
                    </p>
                  </div>
                  <div className="flex flex-col gap-2">
                    <a
                      href={whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2.5 px-3 bg-[#157F56] hover:bg-[#116846] text-white font-semibold rounded-xl text-xs inline-flex items-center justify-center gap-1.5"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>WhatsApp {ADMIN_WHATSAPP_DISPLAY}</span>
                    </a>
                    {HAS_PUBLIC_CONTACT_EMAIL && <a
                      href={mailtoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2.5 px-3 bg-[#FAF8F4] border border-[#14171A]/[0.14] text-[#14171A] font-semibold rounded-xl text-xs inline-flex items-center justify-center gap-1.5"
                    >
                      <Mail className="w-3.5 h-3.5 text-[#0F4C4C]" />
                      <span>{ADMIN_CONTACT_EMAIL}</span>
                    </a>}
                    <button
                      type="button"
                      onClick={() => setActiveSituation(null)}
                      className="w-full py-2 text-xs text-[#5E666E] hover:text-[#14171A] cursor-pointer"
                    >
                      {t('Закрыть', 'Close')}
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmitSituationRequest} className="p-6 space-y-3.5 text-xs">
                  {reqError && (
                    <div className="p-2.5 rounded-lg bg-[#FDECEC] border border-[#C53030]/35 text-[#C53030] flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span role="alert">{reqError}</span><a className="underline" href={whatsappUrl} rel="noreferrer" target="_blank">WhatsApp</a>
                    </div>
                  )}

                  <div className="bg-[#FAF8F4] border border-[#14171A]/[0.08] rounded-xl p-3 text-[11px] text-[#424950]">
                    {t(activeSituation.problemRu, activeSituation.problemEn)}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="situationName" className="text-[#5E666E] block mb-1">
                        {t('Ваше имя', 'Your name')}
                      </label>
                      <input
                        type="text"
                        required
                        id="situationName" value={reqName}
                        onChange={(e) => setReqName(e.target.value)}
                        className="w-full px-3 py-2 bg-[#FAF8F4] border border-[#14171A]/[0.14] rounded-xl text-[#14171A] outline-none focus:border-[#0F4C4C]"
                      />
                    </div>
                    <div>
                      <label htmlFor="situationDate" className="text-[#5E666E] block mb-1">
                        {t('Когда нужно', 'Target date')}
                      </label>
                      <input
                        type="date" min={today}
                        id="situationDate" value={reqDate}
                        onChange={(e) => setReqDate(e.target.value)}
                        className="w-full px-3 py-2 bg-[#FAF8F4] border border-[#14171A]/[0.14] rounded-xl text-[#14171A] font-mono [color-scheme:light]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="situationEmail" className="text-[#5E666E] block mb-1">Email</label>
                      <input
                        type="email"
                        required
                        id="situationEmail" value={reqEmail}
                        onChange={(e) => setReqEmail(e.target.value)}
                        className="w-full px-3 py-2 bg-[#FAF8F4] border border-[#14171A]/[0.14] rounded-xl text-[#14171A] outline-none focus:border-[#0F4C4C]"
                      />
                    </div>
                    <div>
                      <label htmlFor="situationPhone" className="text-[#5E666E] block mb-1">
                        {t('Телефон / WhatsApp', 'Phone / WhatsApp')}
                      </label>
                      <input
                        type="text"
                        placeholder="+66 ..."
                        id="situationPhone" value={reqPhone}
                        onChange={(e) => setReqPhone(e.target.value)}
                        className="w-full px-3 py-2 bg-[#FAF8F4] border border-[#14171A]/[0.14] rounded-xl text-[#14171A] font-mono outline-none focus:border-[#0F4C4C]"
                      />
                    </div>
                  </div>

                  {!activeSituation.id.startsWith('sit_entry_') && userBookings.length > 0 && (
                    <div>
                      <label className="text-[#5E666E] block mb-1">
                        {t('Связать с бронью жилья (по желанию)', 'Link to an active stay booking (optional)')}
                      </label>
                      <select
                        value={selectedBookingId}
                        onChange={(e) => setSelectedBookingId(e.target.value)}
                        className="w-full px-3 py-2 bg-[#FAF8F4] border border-[#14171A]/[0.14] rounded-xl text-[#14171A] outline-none focus:border-[#0F4C4C]"
                      >
                        <option value="">{t('Без привязки к брони', 'Standalone request')}</option>
                        {userBookings.map((bk) => (
                          <option key={bk.id} value={bk.id}>
                            {bk.stayTitle} ({bk.checkInDate})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {activeSituation.id.startsWith('sit_entry_') ?
                    <p>{t('Для обратной связи нужны только контакты. Не передавайте данные паспорта или историю поездок.', 'Only your contact details are needed. Do not share passport details or travel history.')}</p>
                    : <div>
                    <label htmlFor="situationDetails" className="text-[#5E666E] block mb-1">
                      {t('Детали вашей ситуации *', 'Details of your situation *')}
                    </label>
                    <textarea
                      required
                      rows={3} maxLength={1000}
                      id="situationDetails" value={reqDetails}
                      onChange={(e) => setReqDetails(e.target.value)}
                      placeholder={t(
                        'Район, возраст детей или число гостей, суть вопроса, насколько срочно',
                        'Specify area, ages/guests, or details of what you need resolved...'
                      )}
                      className="w-full px-3 py-2 bg-[#FAF8F4] border border-[#14171A]/[0.14] rounded-xl text-[#14171A] outline-none focus:border-[#0F4C4C]"
                    />
                  </div>}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-2.5 bg-[#0F4C4C] hover:bg-[#0B3A3A] text-white font-semibold rounded-xl cursor-pointer disabled:opacity-60"
                  >
                    {submitting
                      ? t('Отправляем…', 'Submitting...')
                      : isAuthenticated
                        ? t('Отправить заявку', 'Send Request to Coordinator')
                        : t('Войти и продолжить', 'Sign in to continue')}
                  </button>
                </form>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );

  function renderCategories() {
    return LIFE_SITUATIONS_CATEGORY_ORDER.map((cat) => {
      const Icon = cat.icon;
      const isActive = selectedCategory === cat.id;
      const count = LIFE_SITUATIONS_CATALOG.filter((s) => s.category === cat.id).length;
      const isSosCat = cat.id === 'emergency_24_7';
      return (
        <button
          key={cat.id}
          aria-pressed={isActive}
          type="button"
          onClick={() => setSelectedCategory(isActive ? 'all' : cat.id)}
          className={`p-4 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
            isActive
              ? isSosCat
                ? 'bg-[#C53030] border-[#C53030] text-white shadow-sm'
                : 'bg-[#0F4C4C] border-[#0F4C4C] text-white shadow-sm'
              : isSosCat
                ? 'bg-[#FDECEC]/60 border-[#C53030]/25 hover:border-[#C53030]/55 text-[#14171A]'
                : 'bg-white border-[#14171A]/[0.08] hover:border-[#0F4C4C]/40 text-[#14171A]'
          }`}
        >
          <div className="flex items-center justify-between">
            <Icon
              className={`w-10 h-10 p-2 rounded-xl bg-gradient-to-br from-amber-200/30 via-teal-400/10 to-sky-200/25 ${
                isActive ? 'text-white' : isSosCat ? 'text-[#C53030]' : 'text-[#0F4C4C]'
              }`}
              strokeWidth={1.75}
            />
            <span
              className={`text-[11px] font-mono font-semibold ${
                isActive ? 'text-white/80' : 'text-[#7C848D]'
              }`}
            >
              {count}
            </span>
          </div>
          <div>
            <div className="font-display font-bold text-sm leading-snug">
              {lang === 'ru' ? cat.labelRu : cat.labelEn}
            </div>
            <div
              className={`text-[11px] mt-0.5 line-clamp-2 leading-snug ${
                isActive ? 'text-white/80' : 'text-[#5E666E]'
              }`}
            >
              {lang === 'ru' ? cat.subtitleRu : cat.subtitleEn}
            </div>
          </div>
        </button>
      );
    });
  }
}

const LIFE_SITUATIONS_CATEGORY_ORDER = LIFE_SITUATION_CATEGORIES;
const LIFE_SITUATIONS_CATEGORY_LOOKUP = Object.fromEntries(
  LIFE_SITUATION_CATEGORIES.map((c) => [c.id, c])
) as Record<LifeSituationCategoryId, LifeSituationCategoryMeta>;
