import React, { useEffect, useMemo, useState } from 'react';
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
    subtitleRu: 'Визы DTV/LTR/KITAS, регистрация TM30, банки, права и мягкая адаптация',
    subtitleEn: 'DTV/LTR/KITAS visas, TM30 filing, local bank accounts, driver licenses & setup',
    icon: Compass,
  },
  {
    id: 'arrival_everyday',
    labelRu: 'Прилёт и быт дома',
    labelEn: 'Arrival & Home Life',
    subtitleRu: 'Быстрый ремонт на вилле, клининг, приёмка жилья по депозиту, авто с доставкой',
    subtitleEn: 'Same-day AC & plumbing rescue, deep clean, deposit inspection & car delivery',
    icon: Home,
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
    labelRu: 'Экстренно SOS 24/7',
    labelEn: 'Emergency SOS 24/7',
    subtitleRu: 'Немедленный выезд переводчика в больницу, юриста в полицию или аварийной бригады',
    subtitleEn: 'Immediate hospital liaison, police/legal dispatch & 24/7 villa engineering rescue',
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

const LIFE_SITUATIONS_CATALOG: LifeSituationItem[] = [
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
      'Проверенные няни с рекомендациями и медкнижками (на вечер, неделю или помесячно), установка бортиков на бассейн и детских автокресел.',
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
      'Если у ребёнка температура, аллергия или нужна плановая справка в школу — врач приедет на виллу или организуем приём без очередей.',
    problemEn:
      'When your child has a fever, rash, or needs school immunization clearance — fast doctor dispatch or VIP hospital escort.',
    deliverablesRu: [
      'Связь с педиатром и переводчиком в течение 15 минут',
      'Запись в Bangkok Hospital / международную клинику без ожидания',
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
    titleRu: 'День рождения, юбилей или вечеринка на вилле под ключ',
    titleEn: 'Private Villa Birthday, Anniversary or Celebration',
    problemRu:
      'Организуем праздник без суеты: шеф-повар, бармен, оформление шарами и цветами, торт на заказ, аниматор для детей и фотограф.',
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
      'Закрытый борт катамарана или суперъяхты, маршрут в безлюдные бухты на закате, шампанское, живая музыка и трансфер гостей от виллы.',
    problemEn:
      'Private catamaran or motor yacht to secluded sunset coves, floral setup, champagne catering, photographer & door-to-pier transfers.',
    deliverablesRu: [
      'Подбор яхты от 4 до 30 гостей с капитаном и стюардом',
      'Праздничный декор, кейтеринг, водные игрушки (Seabob, SUP)',
      'VIP-минивэны Alphard/V-Class от виллы до марины и обратно',
    ],
    deliverablesEn: [
      'Private yacht matched for 4–30 guests with full crew',
      'Custom floral styling, catering, champagne & water toys',
      'Roundtrip VIP MPV transfers from villas to marina',
    ],
    responseTimeRu: 'Подбор борта за 1 час',
    responseTimeEn: '1h yacht match',
    priceGuideRu: 'от $1,450 за борт',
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
      'Поможем выбрать оптимальный тип визы без визаранов, соберём пакет документов, подадим уведомление о проживании TM30 и продлим срок без штрафов.',
    problemEn:
      'Choose the right multi-year visa, prepare financials, file mandatory landlord TM30 registration, and handle 90-day / renewal filings.',
    deliverablesRu: [
      'Аудит оснований под DTV, LTR, пенсионную, семейную или бизнес-визу',
      'Гарантия регистрации адреса TM30 от владельца жилья',
      'Личное сопровождение в иммиграционном офисе без языкового барьера',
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
    titleRu: '«Мягкая посадка» при переезде: банк, права, связь и авто',
    titleEn: '7-Day Soft Landing: Banking, Local License, SIM & Car',
    problemRu:
      'За первую неделю после прилёта закроем всё, на что у экспатов уходят месяцы: местный счёт и QR-оплата, права на авто/байк, оптоволокно и страховка.',
    problemEn:
      'Complete in week one what takes expats months: local bank + PromptPay QR, Thai/Bali driver license, fiber Wi-Fi, and family vehicle.',
    deliverablesRu: [
      'VIP-встреча в аэропорту, трансфер, местные eSIM и стартовый набор продуктов',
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

  // 4. Прилёт и быт дома
  {
    id: 'sit_villa_repair',
    category: 'arrival_everyday',
    urgency: 'urgent',
    titleRu: 'Авария или поломка на вилле: кондиционер, вода, электрика, клининг',
    titleEn: 'Same-Day Villa Rescue: AC Wash, Plumbing, Power & Deep Clean',
    problemRu:
      'Протёк кондиционер, сломался насос бассейна, не уходит вода или нужна генеральная уборка после переезда — выезд нашей штатной инженерной бригады.',
    problemEn:
      'AC leaking, pump failure, Wi-Fi outage, or urgent post-arrival deep clean — dispatch our salaried engineering & housekeeping crew.',
    deliverablesRu: [
      'Штатные техники с инструментом и запчастями, а не случайные мастера',
      'Гарантия на выполненные работы 90 дней и фотоотчёт владельцу',
      'Эко-обработка от комаров и термитов безопасная для детей и животных',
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
  {
    id: 'sit_arrival_fasttrack',
    category: 'arrival_everyday',
    urgency: 'planned',
    titleRu: 'Комфортный прилёт всей семьёй: VIP Fast-Track + Alphard + заезд',
    titleEn: 'Stress-Free Family Arrival: Airport Fast-Track + Alphard',
    problemRu:
      'Проход границы за 10 минут без очереди после долгого перелёта, встреча с табличкой, помощь с багажом и доставка прямо к дверям виллы.',
    problemEn:
      'Skip 90-minute immigration lines after a long-haul flight with tarmac/gate meet-and-greet, luggage escort, and lounge MPV transfer.',
    deliverablesRu: [
      'Ускоренный проход паспортного контроля и помощь с визой по прилёту',
      'Просторная машина (Toyota Alphard / Mercedes V-Class) с детскими креслами',
      'Координация с принимающим менеджером виллы по времени заселения',
    ],
    deliverablesEn: [
      'Priority immigration lane & visa-on-arrival escort',
      'Executive MPV with chilled towels, Wi-Fi & child seats',
      'Direct handover with your villa check-in coordinator',
    ],
    responseTimeRu: 'За 15 мин до рейса',
    responseTimeEn: 'Tracked to flight',
    priceGuideRu: 'от $65 трансфер / $95 VIP',
    priceGuideEn: 'from $65 transfer / $95 VIP',
    actionType: 'enquiry',
    linkedMarketplace: {
      labelRu: 'Аренда авто и трансферы',
      labelEn: 'Auto Rental & Transfers',
      tab: 'services',
      serviceFilter: 'group:auto_rental',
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
      'Поможем выбрать международный или локальный полис с прямым биллингом в госпитали (без оплаты из своего кармана), включая байк и водный спорт.',
    problemEn:
      'Compare international and local policies with direct hospital cashless billing, covering scooter travel, water sports, and maternity.',
    deliverablesRu: [
      'Разбор скрытых исключений в вашем текущем полисе до наступления случая',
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
      'Арендодатель задерживает возврат залога, выставляет завышенные счета за электричество или требует лишнюю оплату при выезде — подключим юриста.',
    problemEn:
      'Landlord withholding security deposit, overcharging utilities, or claiming pre-existing wear — our bilingual counsel intervenes immediately.',
    deliverablesRu: [
      'Юридический разбор договора аренды и фиксация состояния объекта',
      'Официальная досудебная претензия на тайском/индонезийском и английском',
      'Ведение переговоров с владельцем/управляющей компанией до возврата средств',
    ],
    deliverablesEn: [
      'Bilingual lease review & photographic condition audit',
      'Formal Thai/Indonesian demand notice to landlord',
      'Mediated settlement & deposit recovery representation',
    ],
    responseTimeRu: 'Включаемся за 30 мин',
    responseTimeEn: '30 min legal intake',
    priceGuideRu: 'от $150 за кейс',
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
      'Перед тем как переводить задаток за виллу или квартиру, проверим право собственности, обременения, EIA-разрешение и квоту иностранцев.',
    problemEn:
      'Before wiring a deposit on a condo or villa, verify Chanote title, encumbrances, EIA permit, developer track record, and Freehold quota.',
    deliverablesRu: [
      'Выписка из Земельного департамента и проверка чистоты титула',
      'Правка договора в интересах покупателя (защита от задержки сдачи)',
      'Рекомендация безопасной структуры владения (Freehold vs Leasehold vs Co.)',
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
      'Легальный запуск бизнеса, управление арендными виллами или фриланс-структура с открытием корпоративного счёта, лицензией и бухгалтерией.',
    problemEn:
      'Compliant business launch, villa management structure, BOI/PT PMA licensing, corporate banking, work permits, and monthly CPA tax.',
    deliverablesRu: [
      'Регистрация Thai Co. Ltd / BOI или Bali PT PMA под ключ за 14–21 день',
      'Налоговое планирование (PND 90/91, правила зачисления зарубежного дохода)',
      'Оформление рабочего разрешения и годового ВНЖ для основателей',
    ],
    deliverablesEn: [
      'Turnkey DBD / BOI / OSS incorporation in 14–21 days',
      'Cross-border tax residency & remittance structuring',
      'Non-B Work Permit or Investor KITAS processing',
    ],
    responseTimeRu: 'Аудит в течение дня',
    responseTimeEn: 'Same-day consult',
    priceGuideRu: 'от $280 аудит / $1,450 под ключ',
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
    titleRu: 'Срочная помощь 24/7: больница, ДТП, полиция или утеря паспорта',
    titleEn: '24/7 Urgent Dispatch: Hospital, Traffic Accident, Police or Lost Passport',
    problemRu:
      'Экстренный инцидент в любое время суток: дежурный медицинский координатор или юрист-переводчик выезжает на место и защищает ваши интересы.',
    problemEn:
      'Critical incident any hour: our on-duty medical liaison or bilingual legal counsel dispatches directly to the hospital or police station.',
    deliverablesRu: [
      'Мгновенная реакция дежурного координатора за 10–15 минут 24/7',
      'Выезд переводчика в приёмный покой или к месту ДТП / в полицию',
      'Оформление справок для консульства и страховой компании',
    ],
    deliverablesEn: [
      '10–15 min 24/7 emergency desk dispatch',
      'On-site translator & counsel at ER or police station',
      'Consulate & insurer documentation coordination',
    ],
    responseTimeRu: 'Реакция 10–15 мин 24/7',
    responseTimeEn: '10–15 min 24/7 SOS',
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
      'Прорыв трубы ночью, короткое замыкание, захлопнулась дверь или сломался электронный замок — дежурная команда на месте круглосуточно.',
    problemEn:
      'Midnight water leak, power outage, broken smart-lock or lockout — our 24/7 island engineering team handles it immediately.',
    deliverablesRu: [
      'Аварийное перекрытие воды, восстановление электричества и вскрытие замков',
      'Если жильё временно непригодно — подменный номер через команду платформы',
      'Фотофиксация инцидента для защиты от претензий владельца',
    ],
    deliverablesEn: [
      'Emergency shutoff, electrical restore & locksmith',
      'Immediate backup stay coordination if uninhabitable',
      'Timestamped photo log protecting guest liability',
    ],
    responseTimeRu: 'Выезд 25–45 мин 24/7',
    responseTimeEn: '25–45 min 24/7',
    priceGuideRu: 'Через экстренную линию SOS',
    priceGuideEn: 'Immediate SOS line',
    actionType: 'sos',
  },
];

interface LifeSituationsHubProps {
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
  destinationName,
  initialCategory = 'all',
  isAuthenticated,
  profile,
  userBookings = [],
  onRequireAuth,
  onOpenSos,
  onNavigateMarketplace,
  onCreateEnquiry,
}: LifeSituationsHubProps) {
  const { lang, t } = useLanguage();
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
  const [reqDate, setReqDate] = useState(new Date().toISOString().split('T')[0]);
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
        ...item.deliverablesRu,
        ...item.deliverablesEn,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [selectedCategory, urgencyFilter, searchQuery]);

  const openRequestModal = (item: LifeSituationItem) => {
    setActiveSituation(item);
    setReqDetails('');
    setSelectedBookingId('');
    setReqError(null);
    setSentSuccess(false);
  };

  const handleSubmitSituationRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSituation) return;
    setReqError(null);
    if (!reqDetails.trim()) {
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
        ...(selectedBookingId ? { relatedBookingId: selectedBookingId } : {}),
        clientName: reqName.trim() || profile?.name || 'Guest',
        clientEmail: reqEmail.trim() || profile?.email || '',
        clientPhone: reqPhone.trim() || profile?.phone || '',
        checkInDate: reqDate,
        message: reqDetails.trim(),
      });
      setSentSuccess(true);
    } catch (err) {
      console.error(err);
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

  const whatsappUrl = activeSituation
    ? buildAdminWhatsAppUrl(
        `Ситуация (${destinationName}): ${activeSituation.titleRu}\nДата: ${reqDate}\nКлиент: ${
          reqName || 'Гость'
        } (${reqPhone || reqEmail || 'без контакта'})\nДетали: ${reqDetails || 'Нужна помощь команды'}`
      )
    : '#';

  const mailtoUrl = activeSituation
    ? buildAdminMailtoUrl(
        `Жизненная ситуация (${destinationName}): ${activeSituation.titleRu}`,
        `Ситуация: ${activeSituation.titleRu}\nЛокация: ${destinationName}\nДата: ${reqDate}\nКлиент: ${
          reqName || 'Гость'
        }\nEmail: ${reqEmail}\nТелефон: ${reqPhone}\n\nОписание:\n${reqDetails}`
      )
    : '#';

  return (
    <section className="space-y-8 text-[#14171A]" aria-label="Особенные ситуации иностранца">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-[#14171A]/[0.08] pb-6">
        <div className="space-y-2 max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#A57A22]">
            {destinationName} ·{' '}
            {t(
              'Маркетплейс жизненных ситуаций иностранца за рубежом',
              'Expat Life Situations Marketplace'
            )}
          </p>
          <h1 className="font-display font-bold text-3xl md:text-4xl tracking-tight text-[#14171A]">
            {activeCategoryMeta
              ? lang === 'ru'
                ? activeCategoryMeta.labelRu
                : activeCategoryMeta.labelEn
              : t(
                  'Особенные ситуации иностранца — от семьи и праздников до экстренной помощи',
                  'Real-Life Situations Abroad — from Family & Celebrations to 24/7 Rescue'
                )}
          </h1>
          <p className="text-sm text-[#5E666E] leading-relaxed">
            {activeCategoryMeta
              ? lang === 'ru'
                ? activeCategoryMeta.subtitleRu
                : activeCategoryMeta.subtitleEn
              : t(
                  'Не нужно искать десятки подрядчиков по чатам. Выберите вашу ситуацию — подберём готовое решение с командой на месте: школы и няни, дни рождения, ПМЖ и визы, споры по залогу, медицина и выезд SOS 24/7.',
                  'Stop searching random chats. Pick your real-life situation — our local team handles school admissions, nannies, villa birthdays, DTV/LTR relocation, deposit disputes, medical care, and 24/7 SOS.'
                )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenSos}
            className="px-4 py-2.5 bg-[#C53030] hover:bg-[#A62424] text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>{t('Экстренная кнопка SOS 24/7', '24/7 Emergency SOS')}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateMarketplace({ tab: 'relocation' })}
            className="px-4 py-2.5 bg-white border border-[#14171A]/[0.14] hover:border-[#0F4C4C] text-[#14171A] hover:text-[#0F4C4C] rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Compass className="w-3.5 h-3.5 text-[#0F4C4C]" />
            <span>{t('Чек-лист переезда и AI-гид', 'Relocation Checklist & AI')}</span>
          </button>
        </div>
      </div>

      {/* Category Tiles Grid (8 clear real-life scenarios) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {LIFE_SITUUATION_CATEGORIES_SAFE_RENDER()}
      </div>

      {/* Search & Urgency Filter Bar */}
      <div className="bg-white border border-[#14171A]/[0.08] p-3.5 rounded-2xl shadow-[0_2px_12px_rgba(20,23,26,0.03)] flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#8A929A] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t(
              'Опишите задачу: школа, няня, день рождения, TM30, кондиционер, депозит...',
              'Search situation: school, nanny, birthday, TM30, AC leak, deposit...'
            )}
            className="w-full pl-9 pr-3 py-2 bg-[#FAF8F4] border border-[#14171A]/[0.12] rounded-xl text-xs text-[#14171A] placeholder-[#8A929A] focus:outline-none focus:border-[#0F4C4C]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex bg-[#F2EFE9] p-1 rounded-xl border border-[#14171A]/[0.08] text-xs">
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
              'По вашему запросу готовый шаблон не найден — но наша команда решит любую нестандартную задачу.',
              'No exact preset matched — our on-island team handles custom requests anytime.'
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
                  category: 'arrival_everyday',
                  urgency: 'planned',
                  titleRu: searchQuery || 'Индивидуальная ситуация за рубежом',
                  titleEn: searchQuery || 'Custom Situation Request',
                  problemRu: 'Нестандартная задача на месте — опишите, что нужно организовать.',
                  problemEn: 'Custom on-site coordination request.',
                  deliverablesRu: ['Личный координатор на русском языке', 'План решения за 30 минут'],
                  deliverablesEn: ['Dedicated bilingual coordinator', 'Action plan within 30 min'],
                  responseTimeRu: 'Ответ за 30 мин',
                  responseTimeEn: '30 min response',
                  priceGuideRu: 'Индивидуальный расчёт',
                  priceGuideEn: 'Custom quote',
                  actionType: 'enquiry',
                })
              }
              className="px-4 py-2 bg-[#0F4C4C] text-white rounded-xl text-xs font-semibold cursor-pointer"
            >
              {t('Описать свою ситуацию команде', 'Send Custom Situation')}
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

                  <h3 className="font-display font-bold text-lg text-[#14171A] leading-snug">
                    {t(sit.titleRu, sit.titleEn)}
                  </h3>

                  <p className="text-xs text-[#5E666E] leading-relaxed">
                    {t(sit.problemRu, sit.problemEn)}
                  </p>

                  <div className="bg-[#FAF8F4] border border-[#14171A]/[0.07] rounded-xl p-3.5 space-y-1.5">
                    <span className="text-[11px] font-semibold text-[#14171A] block">
                      {t('Что делаем на месте:', 'What we handle on site:')}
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

                    {isEmergency ? (
                      <button
                        type="button"
                        onClick={onOpenSos}
                        className="px-4 py-2 bg-[#C53030] hover:bg-[#A62424] text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>{t('Вызвать SOS сейчас', 'Dispatch SOS Now')}</span>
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
            <h3 className="font-display font-bold text-base text-[#14171A]">
              {t(
                `Не нашли нужную ситуацию в ${destinationName}?`,
                `Need help with a unique situation in ${destinationName}?`
              )}
            </h3>
            <p className="text-xs text-[#5E666E] leading-relaxed">
              {t(
                'Напишите задачу консьерж-команде: от поиска редкого лекарства или перевода документов до сопровождения сделки и организации семейного события.',
                'Message our local team directly — from sourcing specific medications and document translations to event staging or urgent legal support.'
              )}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          <a
            href={buildAdminWhatsAppUrl(`Здравствуйте! Нужна помощь по ситуации в ${destinationName}.`)}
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
                category: 'arrival_everyday',
                urgency: 'planned',
                titleRu: `Индивидуальная ситуация в локации ${destinationName}`,
                titleEn: `Custom Expat Request in ${destinationName}`,
                problemRu: 'Расскажите, с чем нужна помощь прямо сейчас.',
                problemEn: 'Tell us what you need arranged on the ground.',
                deliverablesRu: ['Личный русскоязычный координатор', 'Прозрачная смета до старта'],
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
              className="bg-white text-[#14171A] border border-[#14171A]/[0.12] rounded-2xl max-w-md w-full overflow-hidden my-6 shadow-2xl"
            >
              <div className="px-6 py-4 bg-[#FAF8F4] border-b border-[#14171A]/[0.08] flex items-center justify-between gap-3">
                <span className="font-display font-semibold text-sm text-[#14171A] line-clamp-1">
                  {t(activeSituation.titleRu, activeSituation.titleEn)}
                </span>
                <button
                  type="button"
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
                        `Заявка сохранена в разделе «Мой хаб» и передана дежурному координатору (${ADMIN_CONTACT_EMAIL}). Для мгновенного ответа напишите в WhatsApp:`,
                        `Tracked in My Hub and routed to ${ADMIN_CONTACT_EMAIL}. Message us directly for fastest response:`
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
                    <a
                      href={mailtoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2.5 px-3 bg-[#FAF8F4] border border-[#14171A]/[0.14] text-[#14171A] font-semibold rounded-xl text-xs inline-flex items-center justify-center gap-1.5"
                    >
                      <Mail className="w-3.5 h-3.5 text-[#0F4C4C]" />
                      <span>{ADMIN_CONTACT_EMAIL}</span>
                    </a>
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
                      <span>{reqError}</span>
                    </div>
                  )}

                  <div className="bg-[#FAF8F4] border border-[#14171A]/[0.08] rounded-xl p-3 text-[11px] text-[#424950]">
                    {t(activeSituation.problemRu, activeSituation.problemEn)}
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-[#5E666E] block mb-1">
                        {t('Ваше имя', 'Your name')}
                      </label>
                      <input
                        type="text"
                        required
                        value={reqName}
                        onChange={(e) => setReqName(e.target.value)}
                        className="w-full px-3 py-2 bg-[#FAF8F4] border border-[#14171A]/[0.14] rounded-xl text-[#14171A] outline-none focus:border-[#0F4C4C]"
                      />
                    </div>
                    <div>
                      <label className="text-[#5E666E] block mb-1">
                        {t('Когда нужно', 'Target date')}
                      </label>
                      <input
                        type="date"
                        value={reqDate}
                        onChange={(e) => setReqDate(e.target.value)}
                        className="w-full px-3 py-2 bg-[#FAF8F4] border border-[#14171A]/[0.14] rounded-xl text-[#14171A] font-mono [color-scheme:light]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-[#5E666E] block mb-1">Email</label>
                      <input
                        type="email"
                        required
                        value={reqEmail}
                        onChange={(e) => setReqEmail(e.target.value)}
                        className="w-full px-3 py-2 bg-[#FAF8F4] border border-[#14171A]/[0.14] rounded-xl text-[#14171A] outline-none focus:border-[#0F4C4C]"
                      />
                    </div>
                    <div>
                      <label className="text-[#5E666E] block mb-1">
                        {t('Телефон / WhatsApp', 'Phone / WhatsApp')}
                      </label>
                      <input
                        type="text"
                        placeholder="+66 ..."
                        value={reqPhone}
                        onChange={(e) => setReqPhone(e.target.value)}
                        className="w-full px-3 py-2 bg-[#FAF8F4] border border-[#14171A]/[0.14] rounded-xl text-[#14171A] font-mono outline-none focus:border-[#0F4C4C]"
                      />
                    </div>
                  </div>

                  {userBookings.length > 0 && (
                    <div>
                      <label className="text-[#5E666E] block mb-1">
                        {t('Привязать к брони жилья (опционально)', 'Link to an active stay booking (optional)')}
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

                  <div>
                    <label className="text-[#5E666E] block mb-1">
                      {t('Детали вашей ситуации *', 'Details of your situation *')}
                    </label>
                    <textarea
                      required
                      rows={3}
                      value={reqDetails}
                      onChange={(e) => setReqDetails(e.target.value)}
                      placeholder={t(
                        'Укажите район, возраст детей/количество гостей, суть вопроса или срочность...',
                        'Specify area, ages/guests, or details of what you need resolved...'
                      )}
                      className="w-full px-3 py-2 bg-[#FAF8F4] border border-[#14171A]/[0.14] rounded-xl text-[#14171A] outline-none focus:border-[#0F4C4C]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-2.5 bg-[#0F4C4C] hover:bg-[#0B3A3A] text-white font-semibold rounded-xl cursor-pointer disabled:opacity-60"
                  >
                    {submitting
                      ? t('Отправляем заявку...', 'Submitting...')
                      : isAuthenticated
                        ? t('Отправить заявку координатору', 'Send Request to Coordinator')
                        : t('Войти через Google для отправки', 'Sign in with Google to Send')}
                  </button>
                </form>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );

  function LIFE_SITUUATION_CATEGORIES_SAFE_RENDER() {
    return LIFE_SITUATIONS_CATEGORY_ORDER.map((cat) => {
      const Icon = cat.icon;
      const isActive = selectedCategory === cat.id;
      const count = LIFE_SITUATIONS_CATALOG.filter((s) => s.category === cat.id).length;
      const isSosCat = cat.id === 'emergency_24_7';
      return (
        <button
          key={cat.id}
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
              className={`w-5 h-5 ${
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
