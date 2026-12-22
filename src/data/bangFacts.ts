import type { ProjectFacts } from './bangTypes';

// Residential buildings and published floor plans only. These are project specifications,
// not available rental units, occupancy limits or confirmation of access for a specific stay.
export const title = {
  developerId: 'rhom-bho-property',
  developerOrBrand: 'Rhom Bho Property Public Company Limited',
  developerWebsite: 'https://thetitleresidence.com/',
  developerDescription:
    'Rhom Bho Property строит жилые комплексы The Title на Пхукете. Первый комплекс появился на пляже Раваи. Среди других проектов компании — Heritage и Legendary в Банг-Тао и Serenity в Най-Янге.',
  developerDescriptionEn:
    'Rhom Bho Property develops The Title condominiums in Phuket. The brand started at Rawai Beach. Other developments include Legendary and Heritage in Bang Tao and Serenity in Nai Yang.',
};
const titleReport =
  'https://investor.rhombho.co.th/storage/document/shareholder-meetings/agm2026/title-agm2026-minutes-en.pdf';
const heritageMedia =
  'https://thetitleresidence.com/wp-content/uploads/2024/02/';
const legendaryMedia =
  'https://thetitleresidence.com/wp-content/uploads/2023/10/';
const baseMedia =
  'https://s3.ap-southeast-1.amazonaws.com/o77site/webproject-source/condominium/the-base-cherngtalay/';

export const facts: Record<string, ProjectFacts> = {
  'the-title-heritage-bang-tao': {
    ...title,
    specifications: { totalUnits: 789, floors: 7, buildings: 7 },
    // The master plan assigns A to the clubhouse and I/J to the two parking buildings.
    buildingLabels: ['B', 'C', 'D', 'E', 'F', 'G', 'H'],
    minAreaSqm: 32,
    // Ultimate Luxury floor plan explicitly says 174 m². Older render filenames mention 190.
    maxAreaSqm: 174,
    bedroomRange: [1, 3],
    amenities: [
      'Бассейн с дорожками',
      'Детский бассейн',
      'Бассейн для гидротерапии',
      'Онсэн на крыше',
      'Фитнес-зал',
      'Площадка для йоги',
      'Коворкинг',
      'Бизнес-лаунж',
      'Кинозал',
      'Детская игровая зона',
      'Зона барбекю',
      'Два парковочных корпуса',
    ],
    amenitiesEn: [
      'Lap pool',
      'Children’s pool',
      'Hydrotherapy pool',
      'Rooftop onsen',
      'Fitness centre',
      'Yoga deck',
      'Coworking space',
      'Business lounge',
      'Cinema',
      'Children’s play area',
      'Barbecue area',
      'Two parking buildings',
    ],
    nearby: [
      'Магазины и рестораны Boat Avenue',
      'Торговый центр Porto de Phuket',
      'Супермаркет Villa Market',
      'Клиника Bangkok Hospital Bang Tao',
      'Пляж Банг-Тао',
    ],
    nearbyEn: [
      'Boat Avenue shops and restaurants',
      'Porto de Phuket shopping centre',
      'Villa Market supermarket',
      'Bangkok Hospital Bang Tao Clinic',
      'Bang Tao Beach',
    ],
    sources: [
      'https://thetitleresidence.com/condominium/heritagebang-tao/',
      heritageMedia + 'factsheet.png',
      heritageMedia + 'The-Title-Heritage_Master-Plan.jpg',
      heritageMedia + 'The-Title_Heritage_E-Brochure_47_Unit-Plan_ULTI-LUX.jpg',
      heritageMedia + 'hrt-faci-d-1.png',
      heritageMedia + 'Title_Heritage_Maps-1.jpg',
      titleReport,
    ],
  },
  'the-title-legendary-bang-tao': {
    ...title,
    specifications: { totalUnits: 637, floors: 7, buildings: 9 },
    buildingLabels: ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'],
    minAreaSqm: 31,
    maxAreaSqm: 94,
    bedroomRange: [0, 2],
    amenities: [
      'Бассейн',
      'Онсэн и сауна',
      'Фитнес-зал',
      'Зал для бокса',
      'Зал для йоги',
      'Детская комната',
      'Кинозал',
      'Симулятор гольфа',
      'Коворкинг и переговорная',
      'Общая кухня',
      'Зона барбекю',
      'Отдельный парковочный корпус',
    ],
    amenitiesEn: [
      'Pool',
      'Onsen and sauna',
      'Fitness centre',
      'Boxing gym',
      'Yoga room',
      'Kids’ room',
      'Cinema',
      'Golf simulator',
      'Coworking space and meeting room',
      'Shared kitchen',
      'Barbecue area',
      'Parking building',
    ],
    nearby: [
      'Пляж Банг-Тао — около 700 м',
      'Пляжный клуб Catch',
      'Магазины и рестораны Boat Avenue',
      'Торговый центр Porto de Phuket',
      'Клиника Bangkok Hospital Bang Tao',
    ],
    nearbyEn: [
      'Bang Tao Beach — about 700 m',
      'Catch Beach Club',
      'Boat Avenue shops and restaurants',
      'Porto de Phuket shopping centre',
      'Bangkok Hospital Bang Tao Clinic',
    ],
    sources: [
      'https://thetitleresidence.com/condominium/legendarybang-tao/',
      legendaryMedia + 'The-Title-Bangtao-Master-Plan.jpg',
      legendaryMedia + 'The-Title-Bangtao-faci.png',
      legendaryMedia + 'legend-bangtao_map-v3.jpg',
      titleReport,
    ],
  },
  'the-base-cherngtalay': {
    developerRole: 'brand',
    developerId: 'sansiri',
    developerOrBrand: 'Sansiri',
    developerWebsite: 'https://www.sansiri.com/',
    developerDescription:
      'Sansiri Public Company Limited работает с 1984 года. С 1996 года акции компании торгуются на фондовой бирже Таиланда. На Пхукете Sansiri представляет проект THE BASE Cherngtalay. В официальной брошюре владельцем проекта указана Yossapak Co., Ltd.',
    developerDescriptionEn:
      'Sansiri Public Company Limited traces its roots to 1984 and listed on the Stock Exchange of Thailand in 1996. Sansiri presents the condominium under its THE BASE brand. The official brochure identifies Yossapak Co., Ltd. as the project owner.',
    specifications: { totalUnits: 341, floors: 8, buildings: 2 },
    buildingLabels: ['A', 'B'],
    minAreaSqm: 27,
    maxAreaSqm: 63,
    bedroomRange: [1, 2],
    amenities: [
      'Бассейн и гидромассажная ванна',
      'Онсэн',
      'Фитнес-зал',
      'Коворкинг',
      'Общая кухня',
      'Площадка для питомцев',
      'Общий сад',
      'Зарядная станция для электромобилей',
      'Круглосуточная охрана',
    ],
    amenitiesEn: [
      'Pool and hot tub',
      'Onsen',
      'Fitness centre',
      'Coworking space',
      'Shared kitchen',
      'Pet park',
      'Communal garden',
      'EV charging station',
      '24-hour security',
    ],
    nearby: [
      'Boat Avenue — 700 м',
      'Супермаркет Villa Market Laguna Phuket — 700 м',
      'Пляж Банг-Тао — 2,6 км',
      'Гольф-клуб Laguna Phuket — 3,6 км',
      'Международная школа HeadStart — 4,8 км',
    ],
    nearbyEn: [
      'Boat Avenue — 700 m',
      'Villa Market Laguna Phuket — 700 m',
      'Bang Tao Beach — 2.6 km',
      'Laguna Phuket Golf Club — 3.6 km',
      'HeadStart International School — 4.8 km',
    ],
    sources: [
      'https://www.sansiri.com/condominium/thebase-cherng-talay/en',
      baseMedia + 'pdf/e-brochure-the-base-cherngtalay-en.pdf',
      baseMedia + 'img/plan/THE-BASE-Cherngtalay-condo-floorplan-1st.webp',
    ],
  },
};
