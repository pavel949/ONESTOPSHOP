import type React from 'react';
import {
  AlertTriangle,
  Baby,
  Briefcase,
  Compass,
  HeartPulse,
  Home,
  PartyPopper,
  Scale,
} from 'lucide-react';
import type {
  LifeSituationCategoryId,
  SituationUrgency,
} from '../types';
import { arrivalSituations } from '../domain/arrivalSituations';
import type { ServicesFilterKey } from '../components/ServicesMarketplace';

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


export interface LifeSituationItem {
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

  // 8. Экстренные ситуации SOS (справка и связь с командой, не круглосуточно)
  {
    id: 'sit_sos_medical_police',
    category: 'emergency_24_7',
    urgency: 'urgent',
    titleRu: 'Больница, ДТП, полиция или потеря паспорта',
    titleEn: 'Hospital, Traffic Accident, Police or Lost Passport',
    problemRu:
      'Если есть угроза жизни, сначала позвоните в местную экстренную службу. Потом напишите нам: поможем найти переводчика или юриста.',
    problemEn:
      'In immediate danger call local emergency services first. Then message us for help finding an interpreter or lawyer.',
    deliverablesRu: [
      'Подскажем, что делать и куда обращаться',
      'Поможем найти переводчика или юриста, если они свободны',
      'Подскажем, какие справки нужны консульству и страховой',
    ],
    deliverablesEn: [
      'Advice on what to do and where to go',
      'Help finding an interpreter or lawyer, subject to availability',
      'Which papers your consulate and insurer need',
    ],
    responseTimeRu: 'Время ответа уточняйте',
    responseTimeEn: 'Subject to availability',
    priceGuideRu: 'Услуги специалистов — по их тарифу, назовём заранее',
    priceGuideEn: 'Specialists charge their own rates, quoted upfront',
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

