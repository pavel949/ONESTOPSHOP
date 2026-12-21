import { niches, type Niche } from '../domain/marketHubs';
import { marketNames } from '../domain/marketCopy';

type Guide = {
  title: [string, string];
  points: [string, string][];
  extras: Niche[1][];
};

export const guides: Record<Exclude<keyof typeof marketNames, 'investments'>, Guide> = {
  stays: {
    title: ['Перед бронированием жилья', 'Before booking a stay'],
    points: [
      [
        'Укажите даты и число гостей. Сравните стоимость за весь срок, включая уборку, залог и коммунальные расходы.',
        'Enter dates and guests. Compare the full stay cost, including cleaning, deposit and utilities.',
      ],
      [
        'Для отеля проверьте категорию номера и питание. Для виллы или квартиры уточните правила комплекса, время заезда и условия отмены.',
        'Check room type and meals for hotels. For villas and apartments, check property rules, check-in and cancellation terms.',
      ],
    ],
    extras: ['transfers', 'car-rental', 'tours'],
  },
  experiences: {
    title: ['Перед выбором программы', 'Before choosing an experience'],
    points: [
      [
        'Проверьте, за кого указана цена. Для частной прогулки уточните вместимость, для экскурсии — стоимость детских билетов.',
        'Check whether pricing is per person or group. Confirm capacity for private trips and child tickets for tours.',
      ],
      [
        'Сверьте место встречи, время возвращения и трансфер. Для морских прогулок уточните условия переноса из-за погоды.',
        'Check meeting point, return time and pickup. Ask how weather changes affect boat trips.',
      ],
    ],
    extras: ['transfers', 'restaurants', 'flowers'],
  },
  services: {
    title: [
      'Что согласовать с исполнителем',
      'What to confirm with the provider',
    ],
    points: [
      [
        'Укажите район, удобное время и объём работ. Уточните, включены ли выезд, материалы и доставка.',
        'Share the area, time and scope. Check travel, materials and delivery charges.',
      ],
      [
        'Для регулярной услуги сравните цену за месяц и число визитов. Перед оплатой согласуйте итоговую сумму и правила переноса.',
        'For recurring services compare monthly price and visits. Confirm the total and rescheduling terms before paying.',
      ],
    ],
    extras: ['restaurants', 'tours'],
  },
  situations: {
    title: ['Как подготовить обращение', 'Preparing a request'],
    points: [
      [
        'Опишите, что произошло, где вы находитесь и когда нужна помощь. Не отправляйте коды из СМС и банковские данные.',
        'Describe what happened, your location and deadline. Never send verification codes or bank details.',
      ],
      [
        'При угрозе жизни сначала обратитесь в местные экстренные службы. Не ждите ответа на заявку.',
        'For immediate danger, call local emergency services first. Do not wait for a reply.',
      ],
    ],
    extras: [],
  },
};
import { marketFooter } from './marketCopy';
export type Market = keyof typeof guides;
export const filters = {
  stays: { pool: 'Бассейн', bedrooms: '2+ спальни' },
  experiences: { today: 'Сегодня', near: 'Район', price: 'Цена до' },
  services: { today: 'Сегодня', near: 'Район', price: 'Цена до' },
  situations: {
    urgent: 'Срочно или сегодня',
    planned: 'По плану',
    relocation: 'Переезд',
  },
};
export const blocks = {
  tips: 'Советы',
  catalog: 'Каталог',
  extras: 'Дополнительные предложения',
};
export const fields = {
  title: 'Заголовок советов',
  first: 'Первый совет',
  second: 'Второй совет',
  footer: 'Описание внизу страницы',
  heading: 'Заголовок предложений',
};
const pair = ([ru, en]: string[]) => ({ ru, en });
export function defaults(m: Market) {
  const g = guides[m];
  return {
    title: pair(g.title),
    first: pair(g.points[0]),
    second: pair(g.points[1]),
    footer: pair(marketFooter(m)),
    heading: pair(['Может пригодиться', 'You may also need']),
    order: ['catalog', 'tips', 'extras'],
    enabled: Object.keys(filters[m]),
    targets: [...g.extras] as string[],
    source: '',
    limit: 3,
    tips: true,
  };
}
export type Settings = ReturnType<typeof defaults>;
export function normalize(
  m: Market,
  input: Partial<Settings> | null | undefined,
) {
  const d = defaults(m);
  if (!input) return d;
  for (const k of Object.keys(fields) as (keyof typeof fields)[]) {
    for (const l of ['ru', 'en'] as const) {
      const s = input[k]?.[l];
      if (typeof s === 'string' && s.trim()) d[k][l] = s.trim().slice(0, 600);
    }
  }
  if (
    Array.isArray(input.order) &&
    input.order.length === 3 &&
    Object.keys(blocks).every((k) => input.order?.includes(k))
  )
    d.order = input.order;
  if (Array.isArray(input.enabled))
    d.enabled = d.enabled.filter((k) => input.enabled?.includes(k));
  if (Array.isArray(input.targets))
    d.targets = [
      ...new Set(input.targets.filter((k) => niches.some((n) => n[1] === k))),
    ];
  if (input.source && niches.some((n) => n[0] === m && n[1] === input.source))
    d.source = input.source;
  if (
    input.limit &&
    Number.isInteger(input.limit) &&
    input.limit >= 1 &&
    input.limit <= 6
  )
    d.limit = input.limit;
  d.tips = input.tips !== false;
  if (m === 'situations') {
    d.targets = [];
    d.tips = true;
  }
  return d;
}
export function recommendations(s: Settings, current?: string) {
  return s.source && s.source !== current
    ? []
    : s.targets.filter((k) => k !== current).slice(0, s.limit);
}
