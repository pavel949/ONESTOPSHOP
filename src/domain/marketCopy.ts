// Shared by search, navigation, metadata and storefronts. Stable route IDs stay untranslated.
export const marketNames = {
  stays: { ru: 'Аренда', en: 'Rent' },
  experiences: { ru: 'Впечатления', en: 'Experiences' },
  services: { ru: 'Услуги', en: 'Services' },
  situations: { ru: 'Жизнь на острове', en: 'Island life' },
} as const;
/** Property for sale is a hub, not a storefront market, so it is kept out of marketNames. */
export const salesName = { ru: 'Покупка', en: 'Buy' } as const;
/** Descriptive full labels used in dropdown headings where extra context helps while keeping the canonical lead word. */
export const marketHeadingNames = {
  stays: { ru: 'Аренда жилья', en: 'Rent · Stays' },
  investments: { ru: 'Покупка недвижимости', en: 'Buy · Property' },
  experiences: { ru: 'Впечатления', en: 'Experiences' },
  services: { ru: 'Услуги', en: 'Services' },
  situations: { ru: 'Жизнь на острове', en: 'Island life' },
} as const;

export type SectionFormat = 'marketplace' | 'showcase';
export const nicheFormats: Record<string, SectionFormat> = {
  rentals: 'marketplace',
  monthly: 'marketplace',
  'new-developments': 'marketplace',
  resale: 'marketplace',
  projects: 'showcase',
  developers: 'showcase',
  events: 'showcase',
  tours: 'marketplace',
  yachts: 'marketplace',
  restaurants: 'showcase',
  shows: 'marketplace',
  wellness: 'showcase',
  transfers: 'marketplace',
  'car-rental': 'marketplace',
  'fast-track': 'marketplace',
  cleaning: 'marketplace',
  flowers: 'marketplace',
  visas: 'showcase',
  legal: 'showcase',
};

/** t() pair for a section name, so menus, headings and page titles never drift apart. */
export const marketLabel = (t: (ru: string, en: string) => string, id: keyof typeof marketNames | 'investments') => {
  const name = id === 'investments' ? salesName : marketNames[id];
  return t(name.ru, name.en);
};

const footers: Record<string, [string, string]> = {
  stays: [
    'Сравните квартиры, виллы и отели по датам, району и условиям проживания.',
    'Compare apartments, villas and hotels by date, area and stay terms.',
  ],
  services: [
    'Найдите исполнителя в своём районе. Уточните время визита и стоимость работ до заказа.',
    'Find a local provider. Confirm the visit time and cost before ordering.',
  ],
  experiences: [
    'Афиша событий, экскурсии, яхты, рестораны, шоу и велнес под ваши даты и формат отдыха.',
    'Events, tours, yachts, restaurants, shows and wellness matched to your dates.',
  ],
  situations: [
    'Выберите тему обращения или опишите свою задачу координатору.',
    'Choose a topic or explain your needs to a coordinator.',
  ],
  investments: [
    'Сравните застройщиков, сроки сдачи и условия покупки.',
    'Compare developers, completion dates and purchase terms.',
  ],
};
export function marketFooter(tab: string): [string, string] {
  return Object.hasOwn(footers, tab)
    ? footers[tab]
    : [
        'Аренда, покупка, впечатления и услуги на месте для поездки или переезда.',
        'Rent, buy, experiences and local services for travel or relocation.',
      ];
}
