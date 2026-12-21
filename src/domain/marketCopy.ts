// Shared by search, navigation, metadata and storefronts. Stable route IDs stay untranslated.
export const marketNames = {
  stays: { ru: 'Аренда жилья', en: 'Places to stay' },
  experiences: { ru: 'Досуг и экскурсии', en: 'Tours and activities' },
  services: { ru: 'Услуги на месте', en: 'Local services' },
  situations: { ru: 'Помощь и безопасность', en: 'Help and safety' },
} as const;
/** Property for sale is a hub, not a storefront market, so it is kept out of marketNames. */
export const salesName = { ru: 'Покупка недвижимости', en: 'Homes for sale' } as const;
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
    'Выберите маршрут, ресторан или морскую прогулку под размер вашей группы.',
    'Choose a tour, restaurant or boat trip for your group.',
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
        'Жильё, впечатления и местные услуги для поездки или переезда.',
        'Stays, experiences and local services for travel or relocation.',
      ];
}
