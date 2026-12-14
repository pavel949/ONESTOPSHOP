import {TeamContact} from './TeamContact';
import {usePage} from './Storefront'
import {PhuketHelp} from './PhuketHelp';
import {CategoryArt} from './CategoryArt';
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
  buildAdminTelegramUrl,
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
    labelRu: 'Подготовка к поездке',
    labelEn: 'Plan your arrival',
    subtitleRu: 'Жильё на время отпуска, аренда авто, трансфер, Fast Track и консультации по въезду',
    subtitleEn: 'Vacation stays, car rental, transfers, Fast Track, entry advice and first days',
    icon: Home,
  },
  {
    id: 'family_kids',
    labelRu: 'Семья и дети',
    labelEn: 'Family & Kids',
    subtitleRu: 'Школы, детские сады, няни, педиатр на дом и безопасность детей',
    subtitleEn: 'International schools, vetted nannies, on-call pediatricians & pool safety',
    icon: Baby,
  },
  {
    id: 'events_celebrations',
    labelRu: 'События и праздники',
    labelEn: 'Events & Celebrations',
    subtitleRu: 'Дни рождения, ужины с шеф-поваром, вечеринки на яхте, свадьбы и VIP-билеты',
    subtitleEn: 'Birthdays, private villa chef dinners, yacht celebrations & VIP event access',
    icon: PartyPopper,
  },
  {
    id: 'relocation_pmzh',
    labelRu: 'Переезд за границу',
    labelEn: 'Relocation & Long-Stay',
    subtitleRu: 'Визы DTV и LTR, разрешение KITAS, уведомление TM30, банковский счёт и водительские права',
    subtitleEn: 'DTV/LTR/KITAS visas, TM30 filing, local bank accounts, driver licenses & setup',
    icon: Compass,
  },
  {
    id: 'health_safety',
    labelRu: 'Здоровье и страховка',
    labelEn: 'Health & Insurance',
    subtitleRu: 'Врач на дом, переводчик в клинике, медицинская страховка и консультация по замене лекарств',
    subtitleEn: 'Doctor house calls, bilingual hospital escort, insurance selection & pharmacy',
    icon: HeartPulse,
  },
  {
    id: 'legal_property_protection',
    labelRu: 'Юридическая помощь',
    labelEn: 'Legal Protection',
    subtitleRu: 'Возврат залога, проверка договоров и документов на землю (Chanote), помощь при ДТП',
    subtitleEn: 'Deposit disputes, lease & title audits, traffic/police support & passport loss',
    icon: Scale,
  },
  {
    id: 'business_finance',
    labelRu: 'Бизнес и финансы',
    labelEn: 'Business & Finance',
    subtitleRu: 'Открытие компании (Co. Ltd, PMA), программа BOI, ВНЖ, налоги и расчёты',
    subtitleEn: 'Company setup (Co. Ltd/BOI/PMA), work permits, tax residency & cross-border',
    icon: Briefcase,
  },
  {
    id: 'emergency_24_7',
    labelRu: 'Срочная помощь',
    labelEn: 'Urgent help',
    subtitleRu: 'Переводчик на границе или в больнице, помощь юриста и срочный ремонт',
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
    titleRu: 'Как выбрать международную школу и записать ребёнка',
    titleEn: 'International School Matching & Admission Tour',
    problemRu:
      'Укажите возраст ребёнка и программу, которая вас интересует (IB, британская или Монтессори). Можно запросить экскурсию по школе, вступительное тестирование и перевод документов.',
    problemEn:
      'Match IB, British or Montessori schools, schedule campus tours, coordinate assessments, and handle admissions paperwork.',
    deliverablesRu: [
      'Подбор 3–4 школ рядом с домом',
      'Экскурсии по школам и встреча с приёмной комиссией',
      'Школьный трансфер и помощь с оформлением учебной визы ED',
    ],
    deliverablesEn: [
      'Shortlist 3–4 vetted schools matching curriculum & commute',
      'Accompanied campus tours and admissions interviews',
      'Dedicated school-run driver & student visa guidance',
    ],
    responseTimeRu: 'План примерно за 24 часа',
    responseTimeEn: '24h school shortlist',
    priceGuideRu: 'от 180 $ за пакет',
    priceGuideEn: 'from $180 package',
    actionType: 'enquiry',
    linkedMarketplace: {
      labelRu: 'Найти жильё рядом со школой',
      labelEn: 'Homes Near Schools',
      tab: 'stays',
      staysDealIntent: 'rent_long',
    },
  },
  {
    id: 'sit_nanny_care',
    category: 'family_kids',
    urgency: 'planned',
    titleRu: 'Няня и безопасность детей на вилле',
    titleEn: 'Vetted Nanny, Babysitter & Child-Safe Villa Setup',
    problemRu:
      'Укажите, на какой срок нужна няня — на вечер, неделю или месяц. Попросите рекомендации и медкнижку. Можно отдельно заказать ограждение для бассейна и детские автокресла.',
    problemEn:
      'Background-checked nannies (hourly, vacation, or monthly), temporary pool safety fences, cribs, and ISOFIX car seats.',
    deliverablesRu: [
      'Подбор няни, которая говорит по-русски или по-английски',
      'Доставка кроватки, стульчика, коляски и автокресла к вашему приезду',
      'Временное ограждение для бассейна на срок аренды',
    ],
    deliverablesEn: [
      'Screened bilingual nanny matching & interview',
      'Rental crib, stroller, high chair & ISOFIX seat delivery',
      'Removable pool safety fence installation',
    ],
    responseTimeRu: 'Подбор — 2–4 часа',
    responseTimeEn: '2–4h dispatch',
    priceGuideRu: 'от 45 $ за смену',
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
    titleRu: 'Педиатр на дом или приём в клинике',
    titleEn: 'In-Villa Pediatrician & Bilingual Clinic Escort',
    problemRu:
      'Если у ребёнка температура, аллергия или нужна справка для школы, уточните, может ли педиатр приехать домой и когда есть свободная запись в клинику.',
    problemEn:
      'When your child has a fever, rash, or needs school immunization clearance — fast doctor dispatch or VIP hospital escort.',
    deliverablesRu: [
      'Помощь со звонком педиатру и переводчику',
      'Запись в Bangkok Hospital или другую международную клинику',
      'Оформление документов для страховой компании',
    ],
    deliverablesEn: [
      'Doctor & bilingual coordinator connected within 15 min',
      'Priority pediatric appointment without lobby queues',
      'Insurance claim & medical invoice support',
    ],
    responseTimeRu: 'Ответ примерно за 15 мин',
    responseTimeEn: '15 min response',
    priceGuideRu: 'от 90 $ за выезд',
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
      'Расскажите, сколько будет гостей и что хотите заказать. Можно пригласить шеф-повара, бармена, фотографа и детского аниматора, заказать цветы, шары и торт.',
    problemEn:
      'Turnkey villa celebration: Michelin-trained chef, mixologist, floral/balloon decor, custom cake, kids entertainer & photographer.',
    deliverablesRu: [
      'Ужин от шеф-повара с барбекю из морепродуктов и детским меню',
      'Декор, музыка, фотосъёмка и уборка после мероприятия',
      'Согласование времени праздника и режима тишины с управляющим виллой',
    ],
    deliverablesEn: [
      'Custom 5-course chef menu or seafood grill + kids menu',
      'Full decor, photographer, sound setup & next-morning cleanup',
      'Estate noise/visitor clearance handled for you',
    ],
    responseTimeRu: 'Смета примерно за 2 часа',
    responseTimeEn: '2h custom quote',
    priceGuideRu: 'от 320 $ за ужин',
    priceGuideEn: 'from $320 dinner',
    actionType: 'enquiry',
    linkedMarketplace: {
      labelRu: 'Шеф-повара в разделе «Впечатления»',
      labelEn: 'View Culinary & Chefs',
      tab: 'experiences',
      experienceVerticalId: 'food_culture',
    },
  },
  {
    id: 'sit_yacht_celebration',
    category: 'events_celebrations',
    urgency: 'planned',
    titleRu: 'Свадьба, помолвка или праздник на яхте',
    titleEn: 'Yacht Celebration, Proposal or Intimate Sunset Ceremony',
    problemRu:
      'Для праздника можно арендовать яхту или катамаран, выбрать бухту для встречи заката и заказать шампанское, живую музыку и трансфер для гостей.',
    problemEn:
      'Private catamaran or motor yacht to secluded sunset coves, floral setup, champagne catering, photographer & door-to-pier transfers.',
    deliverablesRu: [
      'Яхта с капитаном и стюардом для компании от 4 до 30 человек',
      'Украшение яхты, кейтеринг и снаряжение для отдыха на воде (Seabob, SUP)',
      'Трансфер от виллы до причала и обратно на минивэне Alphard или V-Class',
    ],
    deliverablesEn: [
      'Private yacht matched for 4–30 guests with full crew',
      'Custom floral styling, catering, champagne & water toys',
      'Roundtrip VIP MPV transfers from villas to marina',
    ],
    responseTimeRu: 'Подбор примерно за час',
    responseTimeEn: '1h yacht match',
    priceGuideRu: 'от 1 450 $ за яхту',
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
    titleRu: 'Долгосрочные визы, разрешение KITAS и уведомление TM30',
    titleEn: 'Long-Term Visas (DTV, LTR, Family, KITAS) & TM30 Compliance',
    problemRu:
      'Укажите страну, цель поездки и срок пребывания. Специалист поможет разобраться, какие документы нужны для въезда и продления пребывания.',
    problemEn:
      'Choose the right multi-year visa, prepare financials, file mandatory landlord TM30 registration, and handle 90-day / renewal filings.',
    deliverablesRu: [
      'Проверка требований к визам DTV, LTR, семейной, пенсионной и деловой визам',
      'Помощь с подачей уведомления TM30 через владельца жилья в Таиланде',
      'Сопровождение в иммиграционной службе и помощь с переводом',
    ],
    deliverablesEn: [
      'Eligibility audit across DTV, LTR, Family Non-O or Investor KITAS',
      'Verified landlord TM30 filing for every rental',
      'Bilingual officer escort at local Immigration Bureau',
    ],
    responseTimeRu: 'Уточните время консультации',
    responseTimeEn: 'Same-day review',
    priceGuideRu: 'от 240 $ за пакет',
    priceGuideEn: 'from $240 package',
    actionType: 'enquiry',
    linkedMarketplace: {
      labelRu: 'План переезда и ИИ-помощник',
      labelEn: 'Open Relocation Checklist',
      tab: 'relocation',
    },
  },
  {
    id: 'sit_soft_landing',
    category: 'relocation_pmzh',
    urgency: 'relocation',
    titleRu: 'Первая неделя после переезда',
    titleEn: '7-Day Soft Landing: Banking, Local License, SIM & Car',
    problemRu:
      'Уточните, что вам нужно в первую очередь — счёт в банке, оплата по QR-коду, права на автомобиль или байк, интернет или страховка.',
    problemEn:
      'Complete in week one what takes expats months: local bank + PromptPay QR, Thai/Bali driver license, fiber Wi-Fi, and family vehicle.',
    deliverablesRu: [
      'Встреча в аэропорту, трансфер, местная eSIM и продукты на первые дни',
      'Сопровождение в банк для открытия счёта и подключения оплаты по QR-коду',
      'Помощь с документами на местные права и подбор авто для долгосрочной аренды',
    ],
    deliverablesEn: [
      'Airport fast-track, executive pickup, local eSIM & villa welcome pack',
      'Bank branch escort for local account & QR payments',
      'Local driver license conversion & monthly car lease',
    ],
    responseTimeRu: 'Можно запросить в день прилёта',
    responseTimeEn: 'Starts on arrival',
    priceGuideRu: 'от 290 $ за сопровождение',
    priceGuideEn: 'from $290 bundle',
    actionType: 'enquiry',
    linkedMarketplace: {
      labelRu: 'Юристы и визовые услуги',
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
    titleRu: 'Ремонт и уборка на вилле',
    titleEn: 'Same-Day Villa Rescue: AC Wash, Plumbing, Power & Deep Clean',
    problemRu:
      'Протёк кондиционер, сломался насос в бассейне или засорился слив? Опишите поломку и укажите район. Здесь же можно запросить генеральную уборку.',
    problemEn:
      'AC leaking, pump failure, Wi-Fi outage, or urgent post-arrival deep clean — dispatch our salaried engineering & housekeeping crew.',
    deliverablesRu: [
      'Выезд мастера с инструментами и запчастями',
      'Фотоотчёт для владельца и уточнение условий гарантии на 90 дней',
      'Обработка от комаров и термитов с инструкцией по безопасности для детей и животных',
    ],
    deliverablesEn: [
      'Salaried MEP technicians with parts on hand',
      '90-day repair warranty & photo sign-off report',
      'Child & pet-safe mosquito and termite barrier',
    ],
    responseTimeRu: 'Выезд от 45 мин',
    responseTimeEn: '45 min dispatch',
    priceGuideRu: 'от 75 $ за визит',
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
      'Сравните местные и международные полисы. Уточните, может ли клиника выставить счёт напрямую страховой и покрывает ли полис поездки на байке и занятия водным спортом.',
    problemEn:
      'Compare international and local policies with direct hospital cashless billing, covering scooter travel, water sports, and maternity.',
    deliverablesRu: [
      'Проверка исключений в действующем полисе',
      'Подбор полиса с прямой оплатой лечения в Bangkok Hospital или BIMC',
      'Уточнение языка и часов работы службы поддержки страховщика',
    ],
    deliverablesEn: [
      'Audit exclusions in existing travel/expat policies',
      'Cashless direct-billing hospital network setup',
      'Check medical assistance languages and hours',
    ],
    responseTimeRu: 'Подбор примерно за 3 часа',
    responseTimeEn: '3h comparison',
    priceGuideRu: 'Консультация — 60 $',
    priceGuideEn: '$60 audit / free with policy',
    actionType: 'enquiry',
  },

  // 6. Правовая защита и споры
  {
    id: 'sit_deposit_dispute',
    category: 'legal_property_protection',
    urgency: 'urgent',
    titleRu: 'Как вернуть залог и решить спор с арендодателем',
    titleEn: 'Security Deposit Recovery & Landlord Dispute Resolution',
    problemRu:
      'Если владелец или агентство удерживают залог, завышают счёт за электричество или требуют доплату при выезде, можно обратиться к юристу.',
    problemEn:
      'Landlord withholding security deposit, overcharging utilities, or claiming pre-existing wear — our bilingual counsel intervenes immediately.',
    deliverablesRu: [
      'Проверка договора аренды и описание состояния жилья',
      'Досудебная претензия на английском и местном языке — тайском или индонезийском',
      'Переговоры с собственником или управляющей компанией о возврате денег',
    ],
    deliverablesEn: [
      'Bilingual lease review & photographic condition audit',
      'Formal Thai/Indonesian demand notice to landlord',
      'Mediated settlement & deposit recovery representation',
    ],
    responseTimeRu: 'Ответ примерно за 30 мин',
    responseTimeEn: '30 min legal intake',
    priceGuideRu: 'от 150 $ за дело',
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
    titleRu: 'Проверка договора и прав на недвижимость перед покупкой',
    titleEn: 'Pre-Purchase Title Deed (Chanote / PBG) & Contract Due Diligence',
    problemRu:
      'До внесения задатка попросите юриста проверить право собственности, обременения, экологическое согласование EIA и квоту для иностранных покупателей.',
    problemEn:
      'Before wiring a deposit on a condo or villa, verify Chanote title, encumbrances, EIA permit, developer track record, and Freehold quota.',
    deliverablesRu: [
      'Проверка истории объекта, выписки из Земельного департамента и документа на землю (Chanote)',
      'Правки к договору на случай, если застройщик задержит сдачу',
      'Консультация о праве собственности (freehold), долгосрочной аренде (leasehold) и законных условиях сделки через компанию',
    ],
    deliverablesEn: [
      'Land Department title & encumbrance verification',
      'Redline SPA amendments protecting against handover delays',
      'Optimal ownership structure (Freehold / Leasehold / Co.)',
    ],
    responseTimeRu: 'Отчёт примерно за 48 часов',
    responseTimeEn: '48h legal memo',
    priceGuideRu: 'от 180 $ за проверку',
    priceGuideEn: 'from $180 audit',
    actionType: 'enquiry',
    linkedMarketplace: {
      labelRu: 'Новостройки и застройщики',
      labelEn: 'Browse New Builds & Developers',
      tab: 'investments',
    },
  },

  // 7. Бизнес и финансы
  {
    id: 'sit_company_tax',
    category: 'business_finance',
    urgency: 'relocation',
    titleRu: 'Регистрация компании, разрешение на работу и налоги',
    titleEn: 'Company Incorporation (Co. Ltd / BOI / PT PMA) & Tax Residency',
    problemRu:
      'Расскажите, чем планируете заниматься — вести бизнес, сдавать виллы или работать на фрилансе. Уточните, нужны ли вам компания, банковский счёт, лицензия и бухгалтер.',
    problemEn:
      'Compliant business launch, villa management structure, BOI/PT PMA licensing, corporate banking, work permits, and monthly CPA tax.',
    deliverablesRu: [
      'Регистрация Thai Co. Ltd в Таиланде или PT PMA на Бали (ориентир — 14–21 день), консультация по программе BOI',
      'Консультация по налоговому резидентству, декларациям PND 90/91 и доходам из-за рубежа',
      'Помощь основателям компании с оформлением разрешения на работу (Work Permit) и ВНЖ на год',
    ],
    deliverablesEn: [
      'Turnkey DBD / BOI / OSS incorporation in 14–21 days',
      'Cross-border tax residency & remittance structuring',
      'Non-B Work Permit or Investor KITAS processing',
    ],
    responseTimeRu: 'Консультация примерно через день',
    responseTimeEn: 'Same-day consult',
    priceGuideRu: 'Консультация — от 280 $, сопровождение — 1 450 $',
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
    titleRu: 'Больница, ДТП, полиция или потеря паспорта',
    titleEn: 'Hospital, Traffic Accident, Police or Lost Passport',
    problemRu:
      'Если есть угроза жизни, сначала позвоните в местную экстренную службу. Координатору можно оставить запрос на помощь переводчика или юриста.',
    problemEn:
      'In immediate danger call local emergency services first. You can request an interpreter or lawyer through the coordinator.',
    deliverablesRu: [
      'Проверка, кто из специалистов сейчас свободен',
      'Выезд переводчика в больницу, полицию или на место ДТП',
      'Оформление справок для консульства и страховой компании',
    ],
    deliverablesEn: [
      'Check coordinator availability',
      'On-site translator & counsel at ER or police station',
      'Consulate & insurer documentation coordination',
    ],
    responseTimeRu: 'Время ответа уточняйте',
    responseTimeEn: 'Subject to availability',
    priceGuideRu: 'Срочный выезд по запросу',
    priceGuideEn: 'Urgent assistance on request',
    actionType: 'sos',
  },
  {
    id: 'sit_sos_night_villa',
    category: 'emergency_24_7',
    urgency: 'urgent',
    titleRu: 'Авария дома, потеря ключей или заблокированный сейф',
    titleEn: 'After-Hours Villa Emergency: Leak, Power Outage or Lockout',
    problemRu:
      'Если прорвало трубу, пропал свет или не открывается дверь, уточните, кто из мастеров может приехать сейчас.',
    problemEn:
      'Midnight water leak, power outage, broken smart-lock or lockout — check technician availability.',
    deliverablesRu: [
      'Вызов мастера, чтобы перекрыть воду, вернуть электричество или открыть замок',
      'Поиск временного жилья на время ремонта',
      'Фотографии повреждений на случай спора с владельцем',
    ],
    deliverablesEn: [
      'Emergency shutoff, electrical restore & locksmith',
      'Help finding temporary accommodation during repairs',
      'Timestamped photo log protecting guest liability',
    ],
    responseTimeRu: 'Время ответа уточняйте',
    responseTimeEn: 'Subject to availability',
    priceGuideRu: 'Запрос через службу SOS',
    priceGuideEn: 'Check availability',
    actionType: 'sos',
  },
];

interface LifeSituationsHubProps {
  destinationId?: string;
  destinationName: string;
  onCategoryChange?:(id:LifeSituationCategoryId|'all')=>void;
  initialQuery?:string;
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
  onCategoryChange,
  initialQuery='',
  initialCategory = 'all',
  isAuthenticated,
  profile,
  userBookings: bookings = [],
  onRequireAuth,
  onOpenSos,
  onNavigateMarketplace,
  onCreateEnquiry,
}: LifeSituationsHubProps) {
  const { lang, t, locale } = useLanguage();
  const quickIds=usePage('situations').enabled;
  const userBookings = bookings.filter(b => b.userId === profile?.userId && b.status !== 'cancelled'
    && b.status !== 'completed' && b.verticalKey !== 'experience_charter'
    && (!destinationId || b.destinationId === destinationId));
  const [selectedCategory, selectCategory] = useState<LifeSituationCategoryId | 'all'>(
    initialCategory
  );
  const [topics,setTopics]=useState<LifeSituationCategoryId[]>([]);
  function setSelectedCategory(id:LifeSituationCategoryId|'all'){
    setTopics([]);selectCategory(id);
    onCategoryChange?.(id);
  }
  const [urgencyFilter, setUrgencyFilter] = useState<'all' | SituationUrgency>('all');
  const [searchQuery, setSearchQuery] = useState(initialQuery);
  useEffect(()=>setSearchQuery(initialQuery),[initialQuery]);

  useEffect(() => {
    if(initialCategory!=='all')setTopics([]);selectCategory(initialCategory || 'all');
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

  const matchingSituations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return LIFE_SITUATIONS_CATALOG.filter((item) => {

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
  }, [urgencyFilter, searchQuery]);
  const filteredSituations=matchingSituations.filter(item=>topics.length?topics.includes(item.category):selectedCategory==='all'||item.category===selectedCategory);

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
          'Расскажите в 1–2 предложениях, с чем нужна помощь.',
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
        message: activeSituation.id.startsWith('sit_entry_') ? t(activeSituation.titleRu, activeSituation.titleEn) : reqDetails.trim(),
      });
      setSentSuccess(true);
    } catch (err) {
      console.error('LifeSituationsHub operation failed');
      setReqError(
        t(
          'Не удалось сохранить заявку. Попробуйте ещё раз или напишите нам в WhatsApp.',
          'Could not save enquiry. Please message us directly via WhatsApp below.'
        )
      );
    } finally {
      setSubmitting(false);
    }
  };

  const emergencyContext = topics.includes('emergency_24_7') || selectedCategory==='emergency_24_7' ||
    urgencyFilter==='urgent' || !!searchQuery.trim() && filteredSituations.some(item=>item.actionType==='sos');
  const activeCategoryMeta = LIFE_SITUATION_CATEGORIES.find((c) => c.id === selectedCategory);

  // Never include enquiry details or client contact information in third-party URLs.
  const contactText = t(`Нужна помощь. Место — ${destinationName}.`, `I need help in ${destinationName}.`);
  const whatsappUrl = buildAdminWhatsAppUrl(contactText);
  const mailtoUrl = buildAdminMailtoUrl(t('Помощь','Help'),contactText);
  const call = <a href={`tel:+${ADMIN_WHATSAPP_NUMBER}`} className="inline-flex items-center px-4 py-3 rounded-xl text-xs font-semibold bg-teal-900 text-white">
    {t('Позвонить нам','Call us')}
  </a>;

  return (
    <section className="space-y-4 text-ink" aria-label={t('Особенные ситуации', 'Life situations')}>
      {destinationId==='phuket'&&emergencyContext&&<PhuketHelp/>}
      {destinationId!=='phuket' && emergencyContext && <p role="alert" className="rounded-xl p-4 bg-red-50 text-red-900 font-semibold">
        {t('При опасности немедленно обратитесь в местные экстренные службы. Не ждите ответа команды.', 'In immediate danger contact local emergency services now. Do not wait for our team.')}
      </p>}
      <MarketplacePageHeader
        eyebrow={<>{destinationName}{activeCategoryMeta&&' · '}
            {t(
              activeCategoryMeta?'Особенные ситуации':'',
              activeCategoryMeta?'Special situations':''
            )}</>}
        title={<>{activeCategoryMeta
              ? lang === 'ru'
                ? activeCategoryMeta.labelRu
                : activeCategoryMeta.labelEn
              : t(
                  'Особенные ситуации',
                  'Planning, local services and urgent help'
                )}</>}
        description={<>{activeCategoryMeta
              ? lang === 'ru'
                ? activeCategoryMeta.subtitleRu
                : activeCategoryMeta.subtitleEn
              : t(
                  'Выберите тему или свяжитесь с координатором. Уточните стоимость и сроки до заказа.',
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
</>}
      />

      {!(destinationId==='phuket'&&emergencyContext)&&<TeamContact locale={locale}/>}
      {/* Search & Urgency Filter Bar */}
      <div className="bg-white border border-line p-3.5 rounded-2xl shadow-[0_2px_12px_rgba(20,23,26,0.03)] flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#8A929A] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            aria-label={t('Поиск по ситуациям', 'Find a situation')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t(
              'Школа, няня, день рождения, TM30, кондиционер, залог…',
              'Search situation: school, nanny, birthday, TM30, AC leak, deposit...'
            )}
            className="w-full min-h-12 pl-9 pr-3 py-2 bg-mist border border-line rounded-xl text-base text-ink placeholder-muted focus:outline-none focus:border-brand"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex flex-wrap bg-wash p-1 rounded-xl border border-line text-xs">
            {(
              [
                { id: 'all', ru: 'Все ситуации', en: 'All Situations' },
                { id: 'urgent', ru: 'Срочно или сегодня', en: 'Urgent / Today' },
                { id: 'planned', ru: 'По плану', en: 'Planned / Event' },
                { id: 'relocation', ru: 'Переезд', en: 'Relocation / Long' },
              ] as const
            ).filter(opt=>opt.id==="all"||quickIds.includes(opt.id)||urgencyFilter===opt.id).map((opt) => (
              <button
                key={opt.id}
                aria-pressed={urgencyFilter===opt.id}
                type="button"
                onClick={() => setUrgencyFilter(opt.id)}
                className={`px-3 min-h-11 rounded-lg font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  urgencyFilter === opt.id
                    ? 'bg-brand text-white font-semibold shadow-xs'
                    : 'text-muted hover:text-ink'
                }`}
              >
                {t(opt.ru, opt.en)}
              </button>
            ))}
          </div>

          {(topics.length>0||selectedCategory !== 'all') && (
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className="px-3 py-1.5 rounded-xl bg-[#FDF6E9] border border-[#C89B3C]/35 text-xs font-semibold text-[#9A6B17] cursor-pointer hover:bg-[#FAECD2]"
            >
              {t('Все темы', 'All topics')}
            </button>
          )}
        </div>
      </div>

      {(urgencyFilter==='relocation'||selectedCategory==='relocation_pmzh'||topics.includes('relocation_pmzh')) && (
          <button
            type="button"
            onClick={() => onNavigateMarketplace({ tab: 'relocation' })}
            className="px-4 py-2.5 bg-white border border-ink/[0.14] hover:border-brand text-ink hover:text-brand rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Compass className="w-3.5 h-3.5 text-brand" />
            <span>{t('План переезда и ИИ-помощник', 'Relocation Checklist & AI')}</span>
          </button>
      )}
      {/* Situations Cards Grid */}
      <div className="flex items-center justify-between gap-2 text-sm">
        <span role="status">{t('Найдено', 'Results')} · {filteredSituations.length}</span>
        {filteredSituations.length>0&&(topics.length>0||selectedCategory!=='all'||urgencyFilter!=='all'||searchQuery.trim()) && <button type="button" className="min-h-11 text-brand underline" onClick={()=>{setSearchQuery('');setUrgencyFilter('all');setSelectedCategory('all')}}>{t('Сбросить поиск и фильтры','Clear search and filters')}</button>}
      </div>
      {((topics.includes('emergency_24_7')||selectedCategory==='emergency_24_7')||(!topics.length && selectedCategory==='all' && !searchQuery.trim() && (urgencyFilter==='all'||urgencyFilter==='urgent'))) && <aside className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-teal-50 p-4 text-teal-950">
        <div className="max-w-xl space-y-1">
          <h2 className="font-semibold">{t('Возникли вопросы на границе?', 'At the border?')}</h2>
          <p className="text-xs">{t('Можно запросить переводчика или контакты юриста. Решение о въезде принимает пограничная служба. Мы не гарантируем въезд или быстрый ответ. Не отправляйте паспорт и его копии.', 'Request interpreting or legal contacts. Admission and immediate response are not guaranteed. Do not send your passport.')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {call}
          <a className="p-3 rounded-xl bg-white border border-teal-900/20 text-xs font-semibold" href={buildAdminWhatsAppUrl(t('Нужна помощь с переводом на границе.', 'I need an interpreter at the border.'))} target="_blank" rel="noreferrer">WhatsApp</a>
        </div>
      </aside>}
      <div role="group" aria-label={t('Все темы','All topics')} className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {renderCategories()}
      </div>

      {filteredSituations.length === 0 ? (
        <div className="bg-white border border-dashed border-ink/[0.14] rounded-2xl p-10 text-center space-y-3">
          <p className="text-sm font-semibold text-ink">
            {t(
              'По вашему запросу ничего не нашли. Измените фильтры или опишите задачу координатору.',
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
              className="px-4 py-2 bg-wash text-ink rounded-xl text-xs font-medium cursor-pointer"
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
                  titleRu: 'Другой вопрос',
                  titleEn: 'Custom Situation Request',
                  problemRu: 'Расскажите, что нужно организовать и где.',
                  problemEn: 'Custom on-site coordination request.',
                  deliverablesRu: ['Личный координатор на русском языке', 'План решения'],
                  deliverablesEn: ['Dedicated bilingual coordinator', 'Action plan'],
                  responseTimeRu: 'Ответ примерно за 30 мин',
                  responseTimeEn: '30 min response',
                  priceGuideRu: 'Стоимость по запросу',
                  priceGuideEn: 'Custom quote',
                  actionType: 'enquiry',
                })
              }
              className="px-4 py-2 bg-brand text-white rounded-xl text-xs font-semibold cursor-pointer"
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
              <article data-offer-card="" data-urgent={isEmergency}
                key={sit.id}
                className={`bg-white border rounded-2xl p-4 sm:p-5 flex flex-col justify-between gap-4 transition-all shadow-[0_2px_12px_rgba(20,23,26,0.03)] ${
                  isEmergency
                    ? 'border-[#C53030]/30 hover:border-[#C53030]/60'
                    : 'border-line hover:border-brand/35'
                }`}
              >
                <div className="space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span
                      className={`inline-flex items-center gap-1.5 font-semibold ${
                        isEmergency ? 'text-[#C53030]' : 'text-ochre'
                      }`}
                    >
                      <CatIcon className="w-3.5 h-3.5" />
                      <span>{lang === 'ru' ? catMeta.labelRu : catMeta.labelEn}</span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-brand">
                      <Clock className="w-3.5 h-3.5" />
                      <span>{t(sit.responseTimeRu, sit.responseTimeEn)}</span>
                    </span>
                  </div>

                  <h3 className="text-card text-ink">
                    {t(sit.titleRu, sit.titleEn)}
                  </h3>

                  <p className="text-xs text-muted leading-relaxed">
                    {t(sit.problemRu, sit.problemEn)}
                  </p>

                  <div className="bg-mist border border-ink/[0.07] rounded-xl p-3.5 space-y-1.5">
                    <span className="text-[11px] font-semibold text-ink block">
                      {t('Что можно запросить', 'What you can request')}
                    </span>
                    <ul className="space-y-1.5 text-xs text-[#424950]">
                      {(lang === 'ru' ? sit.deliverablesRu : sit.deliverablesEn).map((line) => (
                        <li key={line} className="flex items-start gap-2">
                          <CheckCircle className="w-3.5 h-3.5 text-confirmed shrink-0 mt-0.5" />
                          <span>{line}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-line">
                  <div className="text-xs">
                    <span className="text-[11px] text-muted block">
                      {t('Ориентир', 'Guide')}
                    </span>
                    <span className="font-mono font-bold text-ink">
                      {t(sit.priceGuideRu, sit.priceGuideEn)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {sit.linkedMarketplace && (
                      <button
                        type="button"
                        data-offer-action="" onClick={() => onNavigateMarketplace(sit.linkedMarketplace!)}
                        className="px-3.5 py-2 bg-mist border border-line hover:border-brand text-ink hover:text-brand rounded-xl text-xs font-medium inline-flex items-center gap-1 cursor-pointer transition-colors"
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
                        data-offer-action="" onClick={onOpenSos}
                        className="px-4 py-2 bg-[#C53030] hover:bg-[#A62424] text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>{t('Открыть SOS', 'Open SOS')}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => openRequestModal(sit)}
                        className="px-4 py-2 bg-brand hover:bg-brand-hover text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{t('Запросить помощь', 'Request Help')}</span>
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
      <div className="bg-wash border border-line rounded-2xl p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 max-w-2xl">
          <div className="w-10 h-10 rounded-xl bg-white border border-line flex items-center justify-center shrink-0 text-brand">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h3 className="text-card text-ink">
              {t(
                `Не нашли подходящую услугу?`,
                `Need help with a unique situation in ${destinationName}?`
              )}
            </h3>
            <p className="text-xs text-muted leading-relaxed">
              {t(
                'Опишите задачу координатору. Например, вам нужно найти лекарство, перевести документы, проверить сделку или организовать праздник.',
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
            className="px-4 py-2.5 bg-confirmed hover:bg-[#116846] text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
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
                titleRu: `Другой вопрос · ${destinationName}`,
                titleEn: `Custom Expat Request in ${destinationName}`,
                problemRu: 'Расскажите, с чем нужна помощь.',
                problemEn: 'Tell us what you need arranged on the ground.',
                deliverablesRu: ['Личный русскоязычный координатор', 'Смета до начала работы'],
                deliverablesEn: ['Bilingual coordinator', 'Clear upfront quote'],
                responseTimeRu: 'Ответ примерно за 30 мин',
                responseTimeEn: 'Within 30 min',
                priceGuideRu: 'Стоимость по запросу',
                priceGuideEn: 'Custom quote',
                actionType: 'enquiry',
              })
            }
            className="px-4 py-2.5 bg-brand hover:bg-brand-hover text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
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
            className="fixed inset-0 bg-ink/55 backdrop-blur-sm flex items-center justify-center p-4 z-50 overflow-y-auto"
          >
            <motion.div
              initial={{ scale: 0.97, y: 10 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.97, y: 10 }}
              role="dialog" aria-modal="true" aria-label={t(activeSituation.titleRu,activeSituation.titleEn)}
              onKeyDown={e=>{if(e.key==='Escape'&&!submitting)setActiveSituation(null)}}
              className="bg-white text-ink border border-line rounded-2xl max-w-md w-full max-h-[90dvh] overflow-y-auto overscroll-contain shadow-2xl"
            >
              <div className="px-6 py-4 bg-mist border-b border-line flex items-center justify-between gap-3">
                <span className="font-display font-semibold text-sm text-ink line-clamp-1">
                  {t(activeSituation.titleRu, activeSituation.titleEn)}
                </span>
                <button
                  type="button"
                  aria-label={t('Закрыть','Close')} disabled={submitting}
                  onClick={() => setActiveSituation(null)}
                  className="text-muted hover:text-ink cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {sentSuccess ? (
                <div className="p-6 text-center space-y-4">
                  <CheckCircle className="w-9 h-9 text-confirmed mx-auto" />
                  <div className="space-y-1">
                    <p className="font-display font-semibold text-base text-ink">
                      {t('Заявка отправлена', 'Request Received')}
                    </p>
                    <p className="text-xs text-muted leading-relaxed">
                      {t(
                        'Если вопрос срочный, свяжитесь с нами напрямую.',
                        'Your request was saved. For urgent questions contact us directly.'
                      )}
                    </p>
                  </div>
                  <div className="flex flex-col gap-2">
                    <a
                      href={whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2.5 px-3 bg-confirmed hover:bg-[#116846] text-white font-semibold rounded-xl text-xs inline-flex items-center justify-center gap-1.5"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>WhatsApp {ADMIN_WHATSAPP_DISPLAY}</span>
                    </a>
                    <a className="min-h-11 flex items-center justify-center gap-2 rounded-xl border border-line font-semibold text-brand" href={buildAdminTelegramUrl(contactText)} target="_blank" rel="noopener noreferrer"><Send size={16}/>Telegram</a>
                    {HAS_PUBLIC_CONTACT_EMAIL && <a
                      href={mailtoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-2.5 px-3 bg-mist border border-ink/[0.14] text-ink font-semibold rounded-xl text-xs inline-flex items-center justify-center gap-1.5"
                    >
                      <Mail className="w-3.5 h-3.5 text-brand" />
                      <span>{ADMIN_CONTACT_EMAIL}</span>
                    </a>}
                    <button
                      type="button"
                      onClick={() => setActiveSituation(null)}
                      className="w-full py-2 text-xs text-muted hover:text-ink cursor-pointer"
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

                  <div className="bg-mist border border-line rounded-xl p-3 text-[11px] text-[#424950]">
                    {t(activeSituation.problemRu, activeSituation.problemEn)}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="situationName" className="text-muted block mb-1">
                        {t('Ваше имя', 'Your name')}
                      </label>
                      <input
                        type="text"
                        required
                        id="situationName" value={reqName}
                        onChange={(e) => setReqName(e.target.value)}
                        className="w-full px-3 py-2 bg-mist border border-ink/[0.14] rounded-xl text-ink outline-none focus:border-brand"
                      />
                    </div>
                    <div>
                      <label htmlFor="situationDate" className="text-muted block mb-1">
                        {t('Когда нужна помощь', 'Target date')}
                      </label>
                      <input
                        type="date" min={today}
                        id="situationDate" value={reqDate}
                        onChange={(e) => setReqDate(e.target.value)}
                        className="w-full px-3 py-2 bg-mist border border-ink/[0.14] rounded-xl text-ink font-mono [color-scheme:light]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="situationEmail" className="text-muted block mb-1">{t('Электронная почта', 'Email')}</label>
                      <input
                        type="email"
                        required
                        id="situationEmail" value={reqEmail}
                        onChange={(e) => setReqEmail(e.target.value)}
                        className="w-full px-3 py-2 bg-mist border border-ink/[0.14] rounded-xl text-ink outline-none focus:border-brand"
                      />
                    </div>
                    <div>
                      <label htmlFor="situationPhone" className="text-muted block mb-1">
                        {t('Телефон или WhatsApp', 'Phone / WhatsApp')}
                      </label>
                      <input
                        type="text"
                        placeholder="+66 ..."
                        id="situationPhone" value={reqPhone}
                        onChange={(e) => setReqPhone(e.target.value)}
                        className="w-full px-3 py-2 bg-mist border border-ink/[0.14] rounded-xl text-ink font-mono outline-none focus:border-brand"
                      />
                    </div>
                  </div>

                  {!activeSituation.id.startsWith('sit_entry_') && userBookings.length > 0 && (
                    <div>
                      <label className="text-muted block mb-1">
                        {t('Бронирование жилья (необязательно)', 'Link to an active stay booking (optional)')}
                      </label>
                      <select
                        value={selectedBookingId}
                        onChange={(e) => setSelectedBookingId(e.target.value)}
                        className="w-full px-3 py-2 bg-mist border border-ink/[0.14] rounded-xl text-ink outline-none focus:border-brand"
                      >
                        <option value="">{t('Без бронирования', 'Standalone request')}</option>
                        {userBookings.map((bk) => (
                          <option key={bk.id} value={bk.id}>
                            {bk.stayTitle} ({bk.checkInDate})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {activeSituation.id.startsWith('sit_entry_') ?
                    <p>{t('Для связи достаточно ваших контактов. Не указывайте паспортные данные и историю поездок.', 'Only your contact details are needed. Do not share passport details or travel history.')}</p>
                    : <div>
                    <label htmlFor="situationDetails" className="text-muted block mb-1">
                      {t('С чем нужна помощь? *', 'Details of your situation *')}
                    </label>
                    <textarea
                      required
                      rows={3} maxLength={1000}
                      id="situationDetails" value={reqDetails}
                      onChange={(e) => setReqDetails(e.target.value)}
                      placeholder={t(
                        'Укажите район, опишите задачу и напишите, насколько срочно нужна помощь.',
                        'Specify area, ages/guests, or details of what you need resolved...'
                      )}
                      className="w-full px-3 py-2 bg-mist border border-ink/[0.14] rounded-xl text-ink outline-none focus:border-brand"
                    />
                  </div>}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-2.5 bg-brand hover:bg-brand-hover text-white font-semibold rounded-xl cursor-pointer disabled:opacity-60"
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
      const isActive = topics.includes(cat.id)||selectedCategory === cat.id;
      const count = matchingSituations.filter((s) => s.category === cat.id).length;
      const isSosCat = cat.id === 'emergency_24_7';
      return (
        <button
          key={cat.id}
          aria-pressed={isActive}
          type="button"
          onClick={() => {
            const current=selectedCategory==='all'?topics:[selectedCategory];
            const next=isActive?current.filter(v=>v!==cat.id):[...current,cat.id];
            setSelectedCategory(next.length===1?next[0]:'all');
            if(next.length>1)setTopics(next);
          }}
          className={`p-4 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
            isActive
              ? isSosCat
                ? 'bg-[#C53030] border-[#C53030] text-white shadow-sm'
                : 'bg-brand border-brand text-white shadow-sm'
              : isSosCat
                ? 'bg-[#FDECEC]/60 border-[#C53030]/25 hover:border-[#C53030]/55 text-ink'
                : 'bg-white border-line hover:border-brand/40 text-ink'
          }`}
        >
          <div className="flex items-center justify-between">
            <CategoryArt id={cat.id} small/>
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
                isActive ? 'text-white/80' : 'text-muted'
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
