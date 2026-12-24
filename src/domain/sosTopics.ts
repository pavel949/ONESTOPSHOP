import type { EmergencyCategory, EmergencyRequest } from '../types';

export type SosTopicId =
  | 'accident'
  | 'medical'
  | 'border'
  | 'police'
  | 'passport'
  | 'property'
  | 'safety';

export interface SosTopic {
  id: SosTopicId;
  emergencyCategory: EmergencyCategory;
  urgency: EmergencyRequest['urgency'];
  titleRu: string;
  titleEn: string;
  shortRu: string;
  shortEn: string;
  hotline: '1669' | '1155' | '1178' | '191' | '199';
  hotlineLabelRu: string;
  hotlineLabelEn: string;
  secondaryHotline?: {
    number: '1669' | '1155' | '1178' | '191' | '199';
    labelRu: string;
    labelEn: string;
  };
  stepsRu: readonly [string, string, string];
  stepsEn: readonly [string, string, string];
  thaiPhrase?: {
    th: string;
    noteRu: string;
    noteEn: string;
  };
  whatsappRu: string;
  whatsappEn: string;
  keywords: RegExp;
}

export const SOS_TOPICS: readonly SosTopic[] = [
  {
    id: 'accident',
    emergencyCategory: 'medical',
    urgency: 'critical',
    titleRu: 'ДТП (байк / авто)',
    titleEn: 'Road accident (bike / car)',
    shortRu: 'Скорая 1669 · турполиция 1155 · переводчик и прокат',
    shortEn: 'Ambulance 1669 · Tourist Police 1155 · interpreter',
    hotline: '1669',
    hotlineLabelRu: 'Скорая помощь',
    hotlineLabelEn: 'Ambulance',
    secondaryHotline: {
      number: '1155',
      labelRu: 'Туристическая полиция',
      labelEn: 'Tourist Police',
    },
    stepsRu: [
      'Отойдите с проезжей части в безопасное место. Если есть пострадавшие — сразу звоните 1669.',
      'Сфотографируйте положение транспорта, номера и повреждения до перемещения байка или автомобиля.',
      'Не отдавайте оригинал паспорта и не подписывайте документы на тайском без переводчика. Позвоните 1155 и напишите нам: подскажем, как действовать, и поможем найти переводчика.',
    ],
    stepsEn: [
      'Move clear of traffic if safe. If anyone is injured, call 1669 immediately.',
      'Photograph vehicle positions, plates and damage before moving the bike or car.',
      'Do not hand over your passport or sign Thai documents without translation. Call 1155, then message us: we will explain next steps and help find an interpreter.',
    ],
    thaiPhrase: {
      th: 'เกิดอุบัติเหตุ ขอความช่วยเหลือและล่ามภาษาอังกฤษ',
      noteRu: 'Покажите на экране: «Произошло ДТП, нужна помощь и переводчик»',
      noteEn: 'Show on screen: “There was an accident, please help and call an interpreter”',
    },
    whatsappRu: 'SOS Пхукет · ДТП (байк / авто). Нужен совет и помощь с переводчиком.',
    whatsappEn: 'SOS Phuket · Road accident (bike / car). Need advice and help with an interpreter.',
    keywords: /(?:^|\s)(дтп|авари[яиюей]|упал\s+с\s+байка|сбил[аи]?|столкновен|bike\s*crash|car\s*crash|road\s*accident|accident)(?:\s|$|[,.!?])/i,
  },
  {
    id: 'medical',
    emergencyCategory: 'medical',
    urgency: 'critical',
    titleRu: 'Медицинская помощь',
    titleEn: 'Medical emergency',
    shortRu: 'Вызов 1669 · госпиталь · перевод с врачом и страховая',
    shortEn: 'Call 1669 · hospital routing · medical translation',
    hotline: '1669',
    hotlineLabelRu: 'Скорая помощь Таиланда',
    hotlineLabelEn: 'Thailand Ambulance',
    secondaryHotline: {
      number: '1155',
      labelRu: 'Туристическая полиция',
      labelEn: 'Tourist Police',
    },
    stepsRu: [
      'При угрозе жизни, сильной травме, одышке или высокой температуре у ребёнка сразу звоните 1669.',
      'Назовите район, название отеля или кондо и ближайший ориентир; подготовьте номер страхового полиса.',
      'Напишите нам: подскажем подходящий госпиталь на Пхукете и поможем объясниться с врачом.',
    ],
    stepsEn: [
      'In life-threatening danger, severe injury or acute child fever, dial 1669 immediately.',
      'State your district, hotel or villa name and nearest landmark; keep your insurance policy number ready.',
      'Message us: we will suggest a suitable Phuket hospital and help you talk to the doctor.',
    ],
    thaiPhrase: {
      th: 'ต้องการรถพยาบาลด่วน กรุณาช่วยโทร 1669',
      noteRu: 'Покажите персоналу рядом: «Срочно нужна скорая помощь, пожалуйста, позвоните 1669»',
      noteEn: 'Show nearby staff: “Urgent ambulance needed, please call 1669”',
    },
    whatsappRu: 'SOS Пхукет · Медицинская помощь. Нужен совет по госпиталю и помощь с переводом.',
    whatsappEn: 'SOS Phuket · Medical emergency. Need hospital advice and help with translation.',
    keywords: /(?:^|\s)(скорая|вызвать\s+врача|срочно\s+врач|больниц[ауе]|госпитал[ьейю]|отравлен|травм[ауы]|перелом|высокая\s+температура|ambulance|emergency\s*doctor|hospital)(?:\s|$|[,.!?])/i,
  },
  {
    id: 'border',
    emergencyCategory: 'airport_crisis',
    urgency: 'critical',
    titleRu: 'Не пропускают на границе',
    titleEn: 'Held at border control (HKT)',
    shortRu: 'Аэропорт Пхукета · фраза офицеру · линия 1178 и юрист',
    shortEn: 'HKT immigration · Thai officer card · 1178 & lawyer',
    hotline: '1178',
    hotlineLabelRu: 'Иммиграционная служба',
    hotlineLabelEn: 'Immigration Hotline',
    secondaryHotline: {
      number: '1155',
      labelRu: 'Туристическая полиция',
      labelEn: 'Tourist Police',
    },
    stepsRu: [
      'Сохраняйте спокойствие и вежливый тон: не спорьте с офицером (Fast Track не влияет на решение о въезде).',
      'Покажите офицеру вежливую фразу на тайском ниже — попросите переводчика и уточните причину ожидания; держите под рукой обратный билет и бронь жилья.',
      'Напишите нам в WhatsApp: поможем найти переводчика и дадим контакт юриста или консульства. Не отправляйте фото паспорта в чат.',
    ],
    stepsEn: [
      'Stay calm and polite with immigration officers (Fast Track cannot override admission decisions).',
      'Show the polite Thai phrase below to ask for an interpreter and the reason for the hold; keep your return ticket and hotel booking ready.',
      'Message us on WhatsApp: we will help find an interpreter and share lawyer or consulate contacts. Never send passport photos in chat.',
    ],
    thaiPhrase: {
      th: 'ขอล่ามและขอทราบเหตุผลที่ต้องรอได้ไหม',
      noteRu: 'Покажите офицеру на паспортном контроле: «Можно пригласить переводчика и узнать причину ожидания?»',
      noteEn: 'Show immigration officer: “May I request an interpreter and know the reason for waiting?”',
    },
    whatsappRu: 'SOS Пхукет · Не пропускают на границе (аэропорт HKT). Нужна помощь с переводчиком и юристом.',
    whatsappEn: 'SOS Phuket · Held at HKT border control. Need help with an interpreter and a lawyer.',
    keywords: /(не\s+пропускают|не\s+пускают|задержали\s+на\s+границе|паспортн\w*\s+контрол|проблем\w*\s+на\s+границе|депортац|отказ\s+во?\s+въезд|held\s+at\s+immigration|denied\s+entry|border\s+control|immigration\s+hold)/i,
  },
  {
    id: 'police',
    emergencyCategory: 'legal',
    urgency: 'critical',
    titleRu: 'Полиция и острые споры',
    titleEn: 'Police, detention or dispute',
    shortRu: 'Удержание паспорта или залога · 1155 / 191 · юрист',
    shortEn: 'Passport / deposit dispute · 1155 / 191 · lawyer',
    hotline: '1155',
    hotlineLabelRu: 'Туристическая полиция',
    hotlineLabelEn: 'Tourist Police',
    secondaryHotline: {
      number: '191',
      labelRu: 'Полиция Таиланда',
      labelEn: 'National Police',
    },
    stepsRu: [
      'Сохраняйте спокойный тон, не повышайте голос и попросите пригласить туристическую полицию 1155.',
      'Не подписывайте протоколы и расписки на тайском языке без понятного официального перевода.',
      'Напишите нам: дадим контакт лицензированного юриста и поможем найти переводчика.',
    ],
    stepsEn: [
      'Keep a calm, respectful tone and request Tourist Police 1155 attendance.',
      'Do not sign Thai-language statements or settlement papers without verified translation.',
      'Message us: we will share a licensed local lawyer and help find an interpreter.',
    ],
    thaiPhrase: {
      th: 'ขอติดต่อตำรวจท่องเที่ยว 1155 และล่ามก่อนเซ็นเอกสาร',
      noteRu: 'Покажите на экране: «Прошу связаться с туристической полицией 1155 и переводчиком до подписания бумаг»',
      noteEn: 'Show on screen: “I request Tourist Police 1155 and an interpreter before signing documents”',
    },
    whatsappRu: 'SOS Пхукет · Полиция / острый спор. Нужны переводчик и юрист.',
    whatsappEn: 'SOS Phuket · Police / urgent dispute. Need an interpreter and a lawyer.',
    keywords: /(?:^|\s)(полици[яиюей]|задержали|арест|удерживают\s+паспорт|не\s+отдают\s+паспорт|вымогают|шантаж|police\s+station|detained|arrested)(?:\s|$|[,.!?])/i,
  },
  {
    id: 'passport',
    emergencyCategory: 'legal',
    urgency: 'high',
    titleRu: 'Утеря паспорта и документов',
    titleEn: 'Lost passport or cards',
    shortRu: 'Полицейский рапорт · консульство · восстановление штампа',
    shortEn: 'Police report · consulate · visa stamp transfer',
    hotline: '1155',
    hotlineLabelRu: 'Туристическая полиция',
    hotlineLabelEn: 'Tourist Police',
    stepsRu: [
      'Сразу заморозьте утерянные банковские карты в мобильном приложении вашего банка.',
      'Получите официальный полицейский рапорт (Police Report) в участке того района Пхукета, где произошла утрата.',
      'Напишите нам: подскажем порядок получения свидетельства на возвращение в консульстве и переноса визового штампа.',
    ],
    stepsEn: [
      'Freeze any lost or stolen bank cards immediately in your banking app.',
      'Obtain an official Police Report at the police station covering the district where the loss occurred.',
      'Message us for the steps to get an emergency travel document at your consulate and move your visa stamp.',
    ],
    whatsappRu: 'SOS Пхукет · Утеря паспорта / документов. Нужна инструкция по рапорту и консульству.',
    whatsappEn: 'SOS Phuket · Lost passport / documents. Need police report and consular guidance.',
    keywords: /(потерял\w*\s+паспорт|украли\s+паспорт|утер[яи]\s+паспорт|потерял\w*\s+документ|украли\s+сумку|lost\s+passport|stolen\s+passport)/i,
  },
  {
    id: 'property',
    emergencyCategory: 'property_emergency',
    urgency: 'high',
    titleRu: 'Авария в жилье (свет, вода, замок)',
    titleEn: 'Home emergency (power, water, lock)',
    shortRu: 'Прорыв воды · отключение света · заклинило замок',
    shortEn: 'Water burst · power outage · locked out of villa/condo',
    hotline: '199',
    hotlineLabelRu: 'Пожарные и спасатели',
    hotlineLabelEn: 'Fire & Rescue',
    stepsRu: [
      'При протечке перекройте вводной кран воды; при искрении или запахе гари отключите автомат электрощита (при дыме звоните 199).',
      'Сообщите на ресепшен или охране комплекса (Juristic Office) номер корпуса и квартиры или название виллы.',
      'Напишите нам: поможем связаться с управляющей компанией или найти мастера.',
    ],
    stepsEn: [
      'Shut off the main water valve for leaks or breaker switch for electrical sparks (for smoke or fire, call 199 immediately).',
      'Alert your building juristic office or villa security gate with your unit number.',
      'Message us: we will help reach property management or find a technician.',
    ],
    whatsappRu: 'SOS Пхукет · Авария в жилье (вода / электричество / замок). Нужна помощь с мастером или управляющей компанией.',
    whatsappEn: 'SOS Phuket · Property emergency (water / power / lock). Need help with a technician or property management.',
    keywords: /(прорвало\s+трубу|затопило|нет\s+света|отключили\s+электричество|заклинило\s+замок|закрылась\s+дверь|power\s+outage|water\s+leak|locked\s+out)/i,
  },
  {
    id: 'safety',
    emergencyCategory: 'general_sos',
    urgency: 'critical',
    titleRu: 'Угроза безопасности и пожар',
    titleEn: 'Safety threat or fire',
    shortRu: 'Экстренный вызов полиции 191 · пожарные и спасатели 199',
    shortEn: 'Immediate police 191 · fire & rescue 199',
    hotline: '191',
    hotlineLabelRu: 'Полиция (экстренно)',
    hotlineLabelEn: 'Emergency Police',
    secondaryHotline: {
      number: '199',
      labelRu: 'Пожарные и спасатели',
      labelEn: 'Fire & Rescue',
    },
    stepsRu: [
      'Немедленно перейдите в безопасное освещённое место с людьми (лобби отеля, магазин 7-Eleven, пост охраны).',
      'Сразу звоните 191 (полиция) или 199 (пожарные) — при языковом барьере передайте трубку сотруднику отеля или магазина рядом.',
      'Когда вы в безопасности и служба вызвана, напишите нам в WhatsApp: поможем с дальнейшими шагами.',
    ],
    stepsEn: [
      'Move immediately to a well-lit public place (hotel lobby, 7-Eleven, security post).',
      'Dial 191 (Police) or 199 (Fire & Rescue) right away — ask local staff nearby to state the address if needed.',
      'Once you are safe and services are called, message us on WhatsApp for help with next steps.',
    ],
    whatsappRu: 'SOS Пхукет · Экстренная ситуация. Нужна помощь команды.',
    whatsappEn: 'SOS Phuket · Urgent safety situation. Need help from your team.',
    keywords: /(?:^|\s)(пожар|горит|угроз\w*\s+жизн|нападен|грабят|помогите\s+срочно|sos\b|fire\s+emergency)(?:\s|$|[,.!?])/i,
  },
] as const;

/**
 * What the myUNO team does and does not do in an emergency. Shown on the SOS page so a
 * visitor never mistakes the team for an emergency service. Not a 24/7 service.
 */
export const SOS_TEAM_SCOPE = {
  notRu: 'Мы не экстренная служба и не работаем круглосуточно. Скорую, полицию и пожарных вызывайте сами по номерам выше.',
  notEn: 'We are not an emergency service and are not on call 24/7. Call the ambulance, police or fire service yourself using the numbers above.',
  canRu: [
    'Подскажем, что делать и куда обращаться',
    'Поможем найти переводчика, юриста или контакт консульства',
    'Свяжемся с управляющей компанией или владельцем жилья',
  ],
  canEn: [
    'Tell you what to do and where to go',
    'Help find an interpreter, a lawyer or your consulate',
    'Reach the property manager or owner for you',
  ],
  hoursRu: 'Отвечаем, как только видим сообщение. Быстрее всего — пн–пт, 9:00–18:00 по Пхукету.',
  hoursEn: 'We reply as soon as we see your message, fastest Mon–Fri 9:00–18:00 Phuket time.',
} as const;

export function isSosTopicId(value: unknown): value is SosTopicId {
  return typeof value === 'string' && SOS_TOPICS.some((t) => t.id === value);
}

export function getSosTopic(id?: string | null): SosTopic {
  return SOS_TOPICS.find((t) => t.id === id) ?? SOS_TOPICS[0];
}

export function matchSosTopics(rawQuery: string): SosTopic[] {
  const q = rawQuery.trim();
  if (q.length < 2) return [];
  return SOS_TOPICS.filter((topic) => topic.keywords.test(q));
}

/** The one address of emergency help. Older links (/phuket/safety, ?tab=situations&sit=emergency_24_7) lead here. */
export function sosHref(topic?: SosTopicId | null, lang?: string, destination = 'phuket'): string {
  const params = new URLSearchParams();
  if (topic) params.set('topic', topic);
  if (lang) params.set('lang', lang);
  const qs = params.toString();
  return `/${destination}/sos${qs ? `?${qs}` : ''}`;
}

/** Guides with first steps for each topic. A guide taken off the site disappears here too. */
export const sosGuides: Record<SosTopicId, string[]> = {
  accident: ['road-crash'],
  medical: ['medical-dispatch', 'animal-bite', 'snake'],
  border: ['border-help'],
  police: ['tourist-police', 'police-dispatch'],
  passport: ['russian-consulate'],
  property: ['fire-dispatch'],
  safety: ['beach-safety', 'tsunami', 'snake'],
};
