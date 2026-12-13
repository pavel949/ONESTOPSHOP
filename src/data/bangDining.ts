import type { BangCard } from './bangTypes';

// Editorial preview only. Source photos are listed in display order above each record.
// Opening times are local to Phuket and do not indicate live availability.
export const dining: BangCard[] = [
  // https://www.catchbeachclub.com/wp-content/uploads/2024/03/0K9A1719-CBC.jpg
  // https://www.catchbeachclub.com/wp-content/uploads/2024/01/CATCH-37-1024x683.webp
  // https://www.catchbeachclub.com/wp-content/uploads/2024/02/0K9A2322-scaled.webp
  {
    id: 'dining-catch-beach-club',
    cuisine: ['Mediterranean', 'Thai', 'Fusion'],
    openingHours:
      'Daily 07:30–00:00 (club). Breakfast 07:30–10:30. Kitchen from 12:00, last orders 22:30. Special menus Fri and Sun.',
    businessPhone: '+66653482017',
    website: 'https://www.catchbeachclub.com/',
    menuUrl: 'https://menu.catchbeachclub.com/food-menu/',
    name: 'Catch Beach Club',
    address: '202/88 Bang Tao Beach, Choeng Thale, Thalang, Phuket 83110',
    description:
      'В пляжном ресторане подают блюда средиземноморской и тайской кухни. Завтрак — каждый день с 07:30 до 10:30. По пятницам с 19:00 до 22:00 готовят барбекю, по воскресеньям с 12:00 до 15:00 устраивают бранч.',
    en: 'Mediterranean and Thai dishes on the beach. Breakfast runs daily from 07:30 to 10:30. Join the Friday barbecue from 19:00 to 22:00 or Sunday brunch from 12:00 to 15:00.',
    tags: [
      'У моря',
      'Завтраки',
      'Средиземноморская кухня',
      'Тайская кухня',
      'Клуб открыт ежедневно с 07:30 до 00:00',
    ],
    tagsEn: [
      'Beachfront',
      'Breakfast',
      'Mediterranean',
      'Thai',
      'Club open daily 07:30–00:00',
    ],
    images: [
      '/bang/dining/catch-beach-club.webp',
      '/bang/dining/catch-beach-club-2.webp',
      '/bang/dining/catch-beach-club-3.webp',
    ],
    source: 'https://www.catchbeachclub.com/dining/',
    sources: ['https://www.catchbeachclub.com/'],
  },
  // https://www.angsana.com/assets/2026-07/Baan%20Talay%20-%20Lham%20Gai.jpg
  // https://www.angsana.com/assets/2026-07/Baan%20Talay%20%20Cooking%20Nam%20Prik.jpg
  // https://www.angsana.com/assets/2026-06/Quickproof%20-%20116.jpg
  {
    id: 'dining-baan-talay',
    cuisine: ['Thai'],
    openingHours: 'Daily 12:00–15:00 and 18:00–22:30 (last orders 22:00)',
    businessPhone: '+6676358500',
    website: 'https://www.angsana.com/thailand/laguna-phuket/dining/baan-talay',
    menuUrl:
      'https://www.angsana.com/assets/2026-08/Baan%20Talay%20Menu%20-%20combined%20-%2011%20Aug%202026_.pdf',
    name: 'Baan Talay',
    address:
      'Angsana Laguna Phuket, 10 Moo 4, Srisoonthorn Road, Cherngtalay, Thalang, Phuket 83110',
    description:
      'В ресторане Angsana Laguna Phuket готовят блюда разных регионов Таиланда. В меню — курица, запечённая в бамбуке, и кисло-острый карри с сибасом и пхукетским ананасом. Заказы принимают до 22:00.',
    en: 'Regional Thai cooking at Angsana Laguna Phuket. Try chicken roasted in bamboo or the spicy southern sour curry with sea bass and Phuket pineapple. Last orders at 22:00.',
    tags: ['Тайская кухня', 'Лагуна', 'Обед 12:00–15:00', 'Ужин 18:00–22:30'],
    tagsEn: ['Thai', 'Laguna', 'Lunch 12:00–15:00', 'Dinner 18:00–22:30'],
    images: [
      '/bang/dining/baan-talay.webp',
      '/bang/dining/baan-talay-2.webp',
      '/bang/dining/baan-talay-3.webp',
    ],
    source: 'https://www.angsana.com/thailand/laguna-phuket/dining/baan-talay',
    sources: ['https://www.angsana.com/contact-us'],
  },
  // https://www.littleromaphuket.com/assets/little-roma/story-0a7a8547.jpg
  // https://www.littleromaphuket.com/assets/little-roma/story-24.webp
  // https://www.littleromaphuket.com/assets/little-roma/story-389a1874.jpg
  {
    id: 'dining-little-roma',
    cuisine: ['Italian'],
    openingHours: 'Daily 11:00–23:30',
    businessPhone: '+66630907979',
    website: 'https://www.littleromaphuket.com/',
    menuUrl: 'https://www.littleromaphuket.com/menu/categories/',
    name: 'Little Roma',
    address:
      'Porto de Phuket, 19/2 Bandon-Cherngtalay Road, Choeng Thale, Phuket 83110',
    description:
      'Итальянский ресторан в торговом центре Porto de Phuket. Здесь пекут пиццу в дровяной печи и готовят домашнюю пасту. Можно зайти на обед после покупок или на поздний ужин.',
    en: 'Italian restaurant at Porto de Phuket serving wood-fired pizza and homemade pasta. Stop by for lunch after shopping or a late dinner.',
    tags: ['Пицца', 'Итальянская кухня', 'Паста', 'Ежедневно 11:00–23:30'],
    tagsEn: ['Pizza', 'Italian', 'Pasta', 'Daily 11:00–23:30'],
    images: [
      '/bang/dining/little-roma.webp',
      '/bang/dining/little-roma-2.webp',
      '/bang/dining/little-roma-3.webp',
    ],
    source: 'https://www.littleromaphuket.com/',
    lat: 7.991525,
    lng: 98.306035,
  },
  // https://m.ahstatic.com/is/image/accorhotels/aja_p_5183-48:4by3?$1024_768$
  // https://m.ahstatic.com/is/image/accorhotels/Bangtao_Phuket__i112273?wid=1080&fmt=jpg
  {
    id: 'dining-the-palm-cuisine',
    cuisine: ['Thai', 'International'],
    openingHours: 'Daily 06:30–10:30 and 11:00–22:00',
    businessPhone: '+6676310416',
    website:
      'https://movenpick.accor.com/en/asia/thailand/phuket/resort-phuket-bangtao/restaurants/the-palm-cuisine.html',
    name: 'The Palm Cuisine',
    address:
      'Mövenpick Phuket Bangtao, 35 Moo 4, Cherngtalay, Thalang, Phuket 83110',
    description:
      'Тайский ресторан в отеле Mövenpick. При заказе скажите, насколько острым сделать блюдо. По просьбе гостей повара приготовят и блюда международной кухни. Между завтраком и обедом ресторан закрыт.',
    en: 'Thai restaurant at Mövenpick. Ask the team to adjust the spice level or prepare an international dish. The restaurant closes briefly between breakfast and lunch.',
    tags: ['Тайская кухня', 'Завтраки', 'Ежедневно 06:30–10:30 и 11:00–22:00'],
    tagsEn: ['Thai', 'Breakfast', 'Daily 06:30–10:30 and 11:00–22:00'],
    images: [
      '/bang/dining/the-palm-cuisine.webp',
      '/bang/dining/the-palm-cuisine-2.webp',
    ],
    source:
      'https://movenpick.accor.com/en/asia/thailand/phuket/resort-phuket-bangtao/restaurants/the-palm-cuisine.html',
    sources: ['https://all.accor.com/hotel/B4J4/index.en.shtml'],
  },
  // https://www.bellaciaophuket.com/wp-content/uploads/2026/02/bella-ciao-food.webp
  // https://www.bellaciaophuket.com/wp-content/uploads/2026/02/bella-ciao-main-front-view.webp
  // https://www.bellaciaophuket.com/wp-content/uploads/2026/02/bella-ciao-private-room-004.webp
  {
    id: 'dining-bella-ciao',
    cuisine: ['Italian'],
    openingHours: 'Tue–Sun 16:00–22:30 (closed Mon)',
    businessPhone: '+66962950218',
    website: 'https://www.bellaciaophuket.com/',
    menuUrl: 'https://www.bellaciaophuket.com/food-menu/',
    name: 'Bella Ciao',
    address: 'Laguna, 37 Lagoon Road, Choeng Thale, Thalang, Phuket 83110',
    description:
      'Итальянское бистро у лагуны. Пасту здесь делают вручную. Если хотите поужинать у воды на закате, заранее уточните, есть ли свободные столики. По понедельникам бистро закрыто.',
    en: 'Italian bistro by the lagoon with handmade pasta. For a sunset dinner, ask ahead for a table overlooking the water. Closed on Mondays.',
    tags: ['Итальянская кухня', 'У лагуны', 'Паста', 'Вт–вс 16:00–22:30'],
    tagsEn: ['Italian', 'Lagoon view', 'Pasta', 'Tue–Sun 16:00–22:30'],
    images: [
      '/bang/dining/bella-ciao.webp',
      '/bang/dining/bella-ciao-2.webp',
      '/bang/dining/bella-ciao-3.webp',
    ],
    source: 'https://www.bellaciaophuket.com/',
    sources: ['https://www.bellaciaophuket.com/contacts/'],
  },
];
