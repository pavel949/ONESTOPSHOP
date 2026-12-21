/**
 * One-tap contact links for a project or a unit. No sign-in and no form: the message
 * already names the project code and unit, so the manager knows what the visitor is looking at.
 */
export interface ContactTopic {
  projectCode: string;
  projectTitle: string;
  unitName?: string;
  /** Current page address, so the manager can open the same page. */
  url?: string;
  lang: 'ru' | 'en';
  /** 'buy': a guest asks about buying in the residence they stay in or look at. */
  intent?: 'buy';
}

export interface ContactChannels {
  /** Digits only, with country code, e.g. 66954243332. */
  whatsappNumber: string;
  email: string;
  /** Telegram username without @; the channel is left out when empty. */
  telegramHandle?: string;
}

export interface ContactLinks {
  whatsapp: string;
  call: string;
  email: string;
  telegram?: string;
  message: string;
}

export function buildContactMessage(topic: ContactTopic): string {
  const what = `[${topic.projectCode}] ${topic.projectTitle}${topic.unitName ? ` — ${topic.unitName}` : ''}`;
  const head =
    topic.intent === 'buy'
      ? topic.lang === 'ru'
        ? `Здравствуйте. Смотрю аренду: ${what}. Хочу узнать о покупке в этом комплексе: цены, старты продаж, скидки.`
        : `Hello! I am looking at a stay: ${what}. I would like to know about buying in this residence: prices, sales launches, discounts.`
      : topic.lang === 'ru'
        ? `Здравствуйте. Хочу узнать подробнее: ${what}.`
        : `Hello! I would like to know more about ${what}.`;
  return topic.url ? `${head}\n${topic.url}` : head;
}

export function buildContactLinks(topic: ContactTopic, ch: ContactChannels): ContactLinks {
  const message = buildContactMessage(topic);
  const digits = ch.whatsappNumber.replace(/\D/g, '');
  const subject = topic.lang === 'ru' ? `Вопрос по проекту ${topic.projectCode}` : `Question about ${topic.projectCode}`;
  const handle = (ch.telegramHandle || '').replace(/^@/, '').trim();
  return {
    message,
    whatsapp: `https://wa.me/${digits}?text=${encodeURIComponent(message)}`,
    call: `tel:+${digits}`,
    email: `mailto:${ch.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`,
    ...(handle ? { telegram: `https://t.me/${handle}?text=${encodeURIComponent(message)}` } : {}),
  };
}
