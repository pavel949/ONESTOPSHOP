/**
 * Home-page showcase seeds for Phuket.
 *
 * These documents fill the empty home rails (experiences, services) and give
 * every listing a rating. Prices are indicative "from" prices in THB converted
 * to the USD base the catalog stores. Every document carries `sample: true` so
 * the operator can list and replace them with partner inventory.
 *
 * Images are site-relative assets from /public, so they resolve on the
 * deployed hosting domain without any external storage.
 */
import type { CatalogOffering, CatalogVertical, ReviewRecord } from '../types';

export const SHOWCASE_OWNER_ID = 'seed_showcase';
const THB_PER_USD = 33.5;
const usd = (thb: number) => Math.round((thb / THB_PER_USD) * 100) / 100;

type Seed = {
  id: string;
  verticalId: string;
  subcategory: string;
  title: string;
  titleRu: string;
  area: string;
  pricingUnit: CatalogOffering['pricingUnit'];
  thb: number;
  duration: string;
  durationRu: string;
  capacity: number;
  highlights: string[];
  highlightsRu: string[];
  image: string;
  description: string;
  descriptionRu: string;
  group: 'experiences' | 'services';
};

const S = (s: Seed) => s;

const seeds: Seed[] = [
  // --- Yachts & catamarans (sea_programs) ---
  S({ id: 'off_show_cat_coral', verticalId: 'sea_programs', subcategory: 'Sailing Catamarans', group: 'experiences',
    title: 'Sailing catamaran to Coral Island & Promthep Cape', titleRu: 'Парусный катамаран: Коралловый остров и мыс Промтхеп',
    area: 'Chalong', pricingUnit: 'per_trip', thb: 17900, duration: '8 ч · капитан и экипаж', durationRu: '8 ч, капитан и экипаж',
    capacity: 15, image: '/demo/p08.webp',
    highlights: ['Captain & crew', 'Snorkelling gear', 'Lunch on board', 'Pickup in the south'], highlightsRu: ['Капитан и экипаж', 'Маски и трубки', 'Обед на борту', 'Забор из отеля на юге'],
    description: 'Private crewed catamaran for 1–15 guests, leaving Chalong Pier at 09:00 with a 13:00 return option. Peak season rate is confirmed at booking.',
    descriptionRu: 'Приватный катамаран с экипажем для 1–15 гостей. Выход с пирса Чалонг в 09:00, возвращение в 13:00. Цена в высокий сезон подтверждается при брони.' }),
  S({ id: 'off_show_yacht_sunset', verticalId: 'sea_programs', subcategory: 'Private Yachts', group: 'experiences',
    title: 'Sunset yacht charter around Promthep Cape', titleRu: 'Закатная яхта у мыса Промтхеп',
    area: 'Chalong', pricingUnit: 'per_trip', thb: 12900, duration: '4 ч · 15:30–19:30', durationRu: '4 ч, 15:30–19:30',
    capacity: 10, image: '/demo/p09.webp',
    highlights: ['Sparkling wine & fruit', 'Swim stop', 'Sunset view'], highlightsRu: ['Игристое и фрукты', 'Остановка для купания', 'Закат с палубы'],
    description: 'Four-hour private charter for up to ten guests along the southern coast with a swim stop and sunset off the cape.',
    descriptionRu: 'Четырёхчасовой приватный чартер до 10 гостей вдоль южного побережья: остановка для купания и закат у мыса.' }),
  S({ id: 'off_show_speedboat_racha', verticalId: 'sea_programs', subcategory: 'Speedboats', group: 'experiences',
    title: 'Private speedboat to Racha Yai & Racha Noi', titleRu: 'Скоростной катер к Рача-Яй и Рача-Ной',
    area: 'Chalong', pricingUnit: 'per_trip', thb: 8900, duration: '6 ч', durationRu: '6 ч',
    capacity: 10, image: '/demo/p10.webp',
    highlights: ['Snorkelling reefs', 'Soft drinks & fruit', 'Hotel pickup'], highlightsRu: ['Рифы для снорклинга', 'Напитки и фрукты', 'Трансфер из отеля'],
    description: 'Private speedboat for up to ten guests with two snorkelling stops at the Racha islands. Weather route may change.',
    descriptionRu: 'Приватный катер до 10 гостей с двумя остановками для снорклинга у островов Рача. Маршрут может меняться по погоде.' }),
  S({ id: 'off_show_fishing_rawai', verticalId: 'sea_programs', subcategory: 'Fishing Charters', group: 'experiences',
    title: 'Sea fishing charter from Chalong', titleRu: 'Морская рыбалка с Чалонга',
    area: 'Chalong', pricingUnit: 'per_trip', thb: 6900, duration: '6 ч · лодка до 6', durationRu: '6 ч, лодка до 6 гостей',
    capacity: 6, image: '/demo/p11.webp',
    highlights: ['Rods & bait', 'Guide on board', 'Early start 06:00'], highlightsRu: ['Снасти и наживка', 'Проводник на борту', 'Ранний старт в 06:00'],
    description: 'Traditional long-tail or sport-fishing boat for up to six guests. Bring sun protection; the catch can be cooked at a Rawai restaurant.',
    descriptionRu: 'Лодка с проводником до 6 гостей. Возьмите защиту от солнца; улов можно приготовить в ресторане в Раваи.' }),
  S({ id: 'off_show_yacht_phangnga', verticalId: 'sea_programs', subcategory: 'Superyachts', group: 'experiences',
    title: 'Phang Nga Bay day on a superyacht', titleRu: 'Фанг-Нга на суперяхте',
    area: 'Ao Po', pricingUnit: 'per_trip', thb: 34900, duration: '7 ч · 8:30–15:30', durationRu: '7 ч, 8:30–15:30',
    capacity: 20, image: '/demo/p09.webp',
    highlights: ['James Bond Island', 'Sea canoeing', 'Chef lunch'], highlightsRu: ['Остров Джеймса Бонда', 'Морское каноэ', 'Обед от шефа'],
    description: 'Full-day superyacht charter from Ao Po Grand Marina with limousine transfer, kayaking stops and lunch prepared on board.',
    descriptionRu: 'Чартер суперяхты на весь день с Ао По Гранд Марина: лимузин до причала, остановки для каякинга и обед на борту.' }),

  // --- Tours & excursions (tours_excursions, wellness_nature) ---
  S({ id: 'off_show_phiphi', verticalId: 'tours_excursions', subcategory: 'Island Excursions', group: 'experiences',
    title: 'Phi Phi, Maya Bay & Bamboo Island day trip', titleRu: 'Пхи-Пхи, бухта Майя и Бамбу',
    area: 'Rassada', pricingUnit: 'per_person', thb: 3900, duration: 'Весь день · 8:00–17:30', durationRu: 'Весь день, 8:00–17:30',
    capacity: 40, image: '/demo/c08.webp',
    highlights: ['Speedboat', 'Phuket transfers', 'Lunch & snorkelling'], highlightsRu: ['Скоростной катер', 'Трансфер по острову', 'Обед и снорклинг'],
    description: 'Speedboat day trip with Phuket-wide transfers, lunch and snorkelling gear. Children 2,400 THB; park entry is paid separately.',
    descriptionRu: 'Дневная поездка на скоростном катере с трансфером, обедом и снаряжением для снорклинга. Детский билет 2 400 ฿, вход в парк оплачивается отдельно.' }),
  S({ id: 'off_show_jamesbond', verticalId: 'tours_excursions', subcategory: 'Sea Canoeing', group: 'experiences',
    title: 'James Bond Island & sea canoe caves', titleRu: 'Джеймс Бонд и гроты на каноэ',
    area: 'Ao Po', pricingUnit: 'per_person', thb: 2900, duration: 'Весь день', durationRu: 'Весь день',
    capacity: 30, image: '/demo/c07.webp',
    highlights: ['Sea canoeing', 'Koh Panyee village', 'Buffet lunch'], highlightsRu: ['Морское каноэ', 'Деревня Ко Паньи', 'Обед-буфет'],
    description: 'Classic Phang Nga Bay route with a canoe guide through the caves and a stop at the floating village of Koh Panyee.',
    descriptionRu: 'Классический маршрут по заливу Фанг-Нга: каноэ с проводником через гроты и остановка в плавучей деревне Ко Паньи.' }),
  S({ id: 'off_show_similan', verticalId: 'tours_excursions', subcategory: 'Island Excursions', group: 'experiences',
    title: 'Similan Islands day trip (Nov–Apr)', titleRu: 'Симиланы на день (ноябрь–апрель)',
    area: 'Thap Lamu', pricingUnit: 'per_person', thb: 4500, duration: 'Весь день · сезонный', durationRu: 'Весь день, сезонный',
    capacity: 40, image: '/demo/c14.webp',
    highlights: ['National park', 'Snorkelling', 'Sail Rock viewpoint'], highlightsRu: ['Нацпарк', 'Снорклинг', 'Смотровая Sail Rock'],
    description: 'Seasonal speedboat trip to the Similan Islands with park fee, lunch and two snorkelling stops. Runs roughly November to April.',
    descriptionRu: 'Сезонная поездка на Симиланы на скоростном катере: вход в парк, обед и две остановки для снорклинга. Обычно ноябрь–апрель.' }),
  S({ id: 'off_show_elephants', verticalId: 'wellness_nature', subcategory: 'Ethical Sanctuaries', group: 'experiences',
    title: 'Elephant canopy walk at a rescue sanctuary', titleRu: 'Слоны с подвесной тропы',
    area: 'Pa Khlok', pricingUnit: 'per_person', thb: 1900, duration: '1,5 ч · от 13 лет', durationRu: '1,5 ч, от 13 лет',
    capacity: 20, image: '/demo/c12.webp',
    highlights: ['Guided walkways', 'Short film', 'No riding'], highlightsRu: ['Настилы с гидом', 'Короткий фильм', 'Без катания'],
    description: 'A short film and a guided walk above the forest to watch rescued elephants. No riding. Transfers are optional.',
    descriptionRu: 'Короткий фильм и прогулка с гидом по настилам над лесом: спасённые слоны без катания. Трансфер по желанию.' }),
  S({ id: 'off_show_spa_oldtown', verticalId: 'wellness_nature', subcategory: 'Thai Spa', group: 'experiences',
    title: 'Two-hour Thai massage in Old Town', titleRu: 'Тайский массаж 2 часа в Старом городе',
    area: 'Phuket Town', pricingUnit: 'per_person', thb: 1500, duration: '2 ч', durationRu: '2 ч',
    capacity: 10, image: '/demo/c11.webp',
    highlights: ['Private room', 'Herbal compress', 'Tea after'], highlightsRu: ['Отдельная комната', 'Травяные компрессы', 'Чай после'],
    description: 'Traditional Thai massage with herbal compress in a small Old Town studio. Same-day slots usually available before 18:00.',
    descriptionRu: 'Классический тайский массаж с травяными компрессами в небольшой студии Старого города. Обычно есть окна в тот же день до 18:00.' }),

  S({ id: 'off_show_oldtown', verticalId: 'tours_excursions', subcategory: 'Food Walks', group: 'experiences',
    title: 'Old Town street-food walk', titleRu: 'Стрит-фуд прогулка по Старому городу',
    area: 'Phuket Town', pricingUnit: 'per_person', thb: 1400, duration: '3 ч · вечером', durationRu: '3 ч, вечером',
    capacity: 10, image: '/demo/c10.webp',
    highlights: ['6 tastings', 'Guide in RU or EN', 'Sino-Portuguese streets'], highlightsRu: ['6 дегустаций', 'Гид на русском или английском', 'Китайско-португальские улицы'],
    description: 'Evening walk from Thalang Road to Dibuk Road with six tastings at family-run stalls and a guide who explains the dishes.',
    descriptionRu: 'Вечерняя прогулка от Таланга до Дибука: шесть дегустаций у семейных лотков и гид, который рассказывает о блюдах.' }),
  S({ id: 'off_show_bigbuddha', verticalId: 'tours_excursions', subcategory: 'Sightseeing', group: 'experiences',
    title: 'Big Buddha & Kata Viewpoint half-day', titleRu: 'Большой Будда и смотровая Ката за полдня',
    area: 'Chalong', pricingUnit: 'per_person', thb: 1600, duration: '4 ч · 8:00–12:00', durationRu: '4 ч, 8:00–12:00',
    capacity: 8, image: '/demo/c08.webp',
    highlights: ['Early start', 'Temple etiquette briefing', 'Hotel pickup'], highlightsRu: ['Ранний выезд', 'Как вести себя в храме', 'Забор из отеля'],
    description: 'Half-day route to Big Buddha and the three-viewpoint platform above Kata, before the midday heat.',
    descriptionRu: 'Полудневной маршрут к Большому Будде и трём смотровым площадкам над Катой — до полуденной жары.' }),
  // --- Dining (food_culture) ---
  S({ id: 'off_show_catch', verticalId: 'food_culture', subcategory: 'Beach Clubs', group: 'experiences',
    title: 'Catch Beach Club table & day beds', titleRu: 'Catch Beach Club: стол или лежак',
    area: 'Bangtao', pricingUnit: 'per_person', thb: 1500, duration: '11:00–00:00 · депозит', durationRu: '11:00–00:00, минимальный депозит',
    capacity: 8, image: '/bang/dining/catch-beach-club.webp',
    highlights: ['Beachfront', 'Day beds', 'Live DJ'], highlightsRu: ['Первая линия', 'Лежаки', 'DJ по вечерам'],
    description: 'Table or day bed on Bang Tao Beach. Minimum spend from 1,500 THB per guest applies to food and drinks.',
    descriptionRu: 'Стол или лежак на пляже Бангтао. Минимальный чек от 1 500 ฿ на гостя покрывает еду и напитки.' }),
  S({ id: 'off_show_baantalay', verticalId: 'food_culture', subcategory: 'Seafood', group: 'experiences',
    title: 'Baan Talay seafood dinner', titleRu: 'Ужин Baan Talay: морепродукты',
    area: 'Rawai', pricingUnit: 'per_person', thb: 900, duration: '12:00–22:00', durationRu: '12:00–22:00',
    capacity: 6, image: '/bang/dining/baan-talay.webp',
    highlights: ['Sea view', 'Fresh catch', 'Thai & Western'], highlightsRu: ['Вид на море', 'Свежий улов', 'Тайская и европейская кухня'],
    description: 'Relaxed seafood dinner by the sea in Rawai. Average spend from 900 THB per guest.',
    descriptionRu: 'Спокойный ужин у моря в Раваи. Средний чек от 900 ฿ на гостя.' }),
  S({ id: 'off_show_bellaciao', verticalId: 'food_culture', subcategory: 'Italian', group: 'experiences',
    title: 'Bella Ciao Italian dinner', titleRu: 'Итальянский ужин Bella Ciao',
    area: 'Bangtao', pricingUnit: 'per_person', thb: 1200, duration: '12:00–22:30', durationRu: '12:00–22:30',
    capacity: 6, image: '/bang/dining/bella-ciao.webp',
    highlights: ['Pasta & pizza', 'Family friendly'], highlightsRu: ['Паста и пицца', 'Можно с детьми'],
    description: 'Neighbourhood Italian restaurant on Boat Avenue with pizza, pasta and a kids menu.',
    descriptionRu: 'Итальянский ресторан на Boat Avenue: пицца, паста и детское меню.' }),
  S({ id: 'off_show_palm', verticalId: 'food_culture', subcategory: 'Thai Fine Dining', group: 'experiences',
    title: 'The Palm Cuisine Thai dinner', titleRu: 'Ужин The Palm Cuisine',
    area: 'Chalong', pricingUnit: 'per_person', thb: 1800, duration: '11:00–22:00', durationRu: '11:00–22:00',
    capacity: 6, image: '/bang/dining/the-palm-cuisine.webp',
    highlights: ['Garden setting', 'Thai menu', 'Reservation'], highlightsRu: ['Сад', 'Тайское меню', 'По брони'],
    description: 'Thai dinner in a garden restaurant in Chalong. Average spend from 1,800 THB per guest.',
    descriptionRu: 'Тайский ужин в ресторане с садом в Чалонге. Средний чек от 1 800 ฿ на гостя.' }),
  S({ id: 'off_show_littleroma', verticalId: 'food_culture', subcategory: 'Italian', group: 'experiences',
    title: 'Little Roma pasta bar', titleRu: 'Паста-бар Little Roma',
    area: 'Bangtao', pricingUnit: 'per_person', thb: 900, duration: '12:00–22:00', durationRu: '12:00–22:00',
    capacity: 6, image: '/bang/dining/little-roma.webp',
    highlights: ['Fresh pasta', 'Quick lunch'], highlightsRu: ['Свежая паста', 'Быстрый обед'],
    description: 'Casual pasta bar for a quick lunch or early dinner in Bang Tao.',
    descriptionRu: 'Небольшой паста-бар для быстрого обеда или раннего ужина в Бангтао.' }),
  S({ id: 'off_show_cooking', verticalId: 'food_culture', subcategory: 'Cooking Classes', group: 'experiences',
    title: 'Thai cooking class with a market visit', titleRu: 'Кулинарный класс с рынком',
    area: 'Kata', pricingUnit: 'per_person', thb: 2300, duration: '3,5–4 ч', durationRu: '3,5–4 ч',
    capacity: 12, image: '/demo/c19.webp',
    highlights: ['Market tour', 'Four dishes', 'Take-home recipes'], highlightsRu: ['Поход на рынок', 'Четыре блюда', 'Рецепты домой'],
    description: 'Shop for ingredients at a local market, cook four Thai dishes with a chef and enjoy them for lunch. Send your hotel area to check pickup.',
    descriptionRu: 'Покупаете продукты на местном рынке, готовите четыре тайских блюда с шефом и обедаете. Пришлите район отеля, чтобы согласовать забор.' }),

  // --- Shows & tickets (shows_events) ---
  S({ id: 'off_show_cabaret', verticalId: 'shows_events', subcategory: 'Cultural Shows', group: 'experiences',
    title: 'Simon Cabaret evening show', titleRu: 'Вечернее шоу Simon Cabaret',
    area: 'Patong', pricingUnit: 'per_person', thb: 1200, duration: '70 мин · 18:00 / 19:30 / 21:00', durationRu: '70 мин, 18:00 / 19:30 / 21:00',
    capacity: 10, image: '/demo/c09.webp',
    highlights: ['VIP seats', 'E-ticket', 'Pickup optional'], highlightsRu: ['VIP-места', 'Электронный билет', 'Трансфер по желанию'],
    description: 'Theatre show with costumes and choreography. Standard seats from 1,200 THB, VIP from 1,500 THB.',
    descriptionRu: 'Театрализованное шоу с костюмами и хореографией. Стандартные места от 1 200 ฿, VIP от 1 500 ฿.' }),
  S({ id: 'off_show_siamniramit', verticalId: 'shows_events', subcategory: 'Cultural Shows', group: 'experiences',
    title: 'Siam Niramit show with buffet dinner', titleRu: 'Siam Niramit: шоу с буфетом',
    area: 'Rassada', pricingUnit: 'per_person', thb: 2200, duration: '3 ч · ужин + шоу', durationRu: '3 ч, ужин и шоу',
    capacity: 10, image: '/demo/c22.webp',
    highlights: ['Thai village park', 'Buffet dinner', 'Roundtrip transfer'], highlightsRu: ['Парк тайской деревни', 'Ужин-буфет', 'Трансфер туда-обратно'],
    description: 'Stage show about Thai history and festivals with a dinner buffet and optional roundtrip transfer.',
    descriptionRu: 'Сценическое шоу об истории и праздниках Таиланда с ужином-буфетом и трансфером по желанию.' }),
  S({ id: 'off_show_muaythai', verticalId: 'shows_events', subcategory: 'Muay Thai VIP', group: 'experiences',
    title: 'Muay Thai night, ringside VIP', titleRu: 'Вечер муай-тай, VIP у ринга',
    area: 'Chalong', pricingUnit: 'per_person', thb: 1800, duration: '3 ч · 21:00–00:00', durationRu: '3 ч, 21:00–00:00',
    capacity: 10, image: '/demo/c07.webp',
    highlights: ['Ringside seats', '6–8 fights', 'Pickup optional'], highlightsRu: ['Места у ринга', '6–8 боёв', 'Трансфер по желанию'],
    description: 'Night of Muay Thai with international and local fighters. Ringside tickets from 1,800 THB.',
    descriptionRu: 'Вечер тайского бокса с международными и местными бойцами. Места у ринга от 1 800 ฿.' }),
  S({ id: 'off_show_golf', verticalId: 'shows_events', subcategory: 'Golf', group: 'experiences',
    title: '18 holes at Laguna Golf Phuket', titleRu: 'Гольф 18 лунок Laguna',
    area: 'Bangtao', pricingUnit: 'per_person', thb: 5500, duration: '4,5 ч', durationRu: '4,5 ч',
    capacity: 4, image: '/demo/c13.webp',
    highlights: ['Green fee', 'Cart & caddie', 'Club rental add-on'], highlightsRu: ['Грин-фи', 'Карт и кэдди', 'Аренда клюшек отдельно'],
    description: 'Green fee, cart and caddie at a championship course in Bang Tao. Club rental from 1,500 THB.',
    descriptionRu: 'Грин-фи, карт и кэдди на чемпионском поле в Бангтао. Аренда клюшек от 1 500 ฿.' }),
  S({ id: 'off_show_waterpark', verticalId: 'shows_events', subcategory: 'Waterparks', group: 'experiences',
    title: 'Water park day ticket', titleRu: 'Аквапарк: билет на день',
    area: 'Mai Khao', pricingUnit: 'per_person', thb: 1500, duration: 'Весь день', durationRu: 'Весь день',
    capacity: 6, image: '/demo/c21.webp',
    highlights: ['All slides', 'Kids zone', 'Towel included'], highlightsRu: ['Все горки', 'Детская зона', 'Полотенце'],
    description: 'Full-day water park ticket for adults and children. Children under 90 cm free.',
    descriptionRu: 'Билет на весь день для взрослых и детей. Дети ниже 90 см бесплатно.' }),

  // --- Transfers (arrival_concierge) ---
  S({ id: 'off_show_transfer_bangtao', verticalId: 'arrival_concierge', subcategory: 'Airport Transfer', group: 'services',
    title: 'HKT airport → Bang Tao, sedan', titleRu: 'Аэропорт HKT → Бангтао, седан',
    area: 'Bangtao', pricingUnit: 'per_trip', thb: 750, duration: '≈40 мин · до 3 гостей', durationRu: '≈40 мин, до 3 гостей',
    capacity: 3, image: '/demo/c01.webp',
    highlights: ['Meet at arrival hall', 'Flight tracking', 'Name sign'], highlightsRu: ['Встреча в зале прилёта', 'Отслеживание рейса', 'Табличка с именем'],
    description: 'Private sedan from Phuket Airport to Bang Tao, Laguna and Cherng Talay. Driver waits 90 minutes after landing.',
    descriptionRu: 'Приватный седан из аэропорта Пхукета в Бангтао, Лагуну и Чернгталай. Водитель ждёт 90 минут после посадки.' }),
  S({ id: 'off_show_transfer_kamala', verticalId: 'arrival_concierge', subcategory: 'Airport Transfer', group: 'services',
    title: 'HKT airport → Kamala & Patong', titleRu: 'Аэропорт HKT → Камала и Патонг',
    area: 'Kamala', pricingUnit: 'per_trip', thb: 850, duration: '≈45 мин · до 3 гостей', durationRu: '≈45 мин, до 3 гостей',
    capacity: 3, image: '/demo/p02.webp',
    highlights: ['Meet at arrival hall', 'Child seat on request'], highlightsRu: ['Встреча в зале прилёта', 'Детское кресло по запросу'],
    description: 'Private sedan from Phuket Airport to Kamala, Patong and Surin.',
    descriptionRu: 'Приватный седан из аэропорта Пхукета в Камалу, Патонг и Сурин.' }),
  S({ id: 'off_show_transfer_naiyang', verticalId: 'arrival_concierge', subcategory: 'Airport Transfer', group: 'services',
    title: 'HKT airport → Nai Yang & Mai Khao', titleRu: 'Аэропорт HKT → Найянг и Май Кхао',
    area: 'Nai Yang', pricingUnit: 'per_trip', thb: 650, duration: '≈15 мин · до 3 гостей', durationRu: '≈15 мин, до 3 гостей',
    capacity: 3, image: '/demo/p00.webp',
    highlights: ['Short ride', 'Meet at arrival hall'], highlightsRu: ['Короткая дорога', 'Встреча в зале прилёта'],
    description: 'Private sedan to Nai Yang and Mai Khao hotels next to the airport.',
    descriptionRu: 'Приватный седан до отелей Найянга и Май Кхао рядом с аэропортом.' }),
  S({ id: 'off_show_transfer_rawai', verticalId: 'arrival_concierge', subcategory: 'Airport Transfer', group: 'services',
    title: 'HKT airport → Rawai, Kata & Chalong', titleRu: 'Аэропорт HKT → Раваи, Ката и Чалонг',
    area: 'Rawai', pricingUnit: 'per_trip', thb: 950, duration: '≈60 мин · до 3 гостей', durationRu: '≈60 мин, до 3 гостей',
    capacity: 3, image: '/demo/p01.webp',
    highlights: ['Fixed price', 'No prepayment'], highlightsRu: ['Фиксированная цена', 'Без предоплаты'],
    description: 'Private sedan to the southern beaches: Rawai, Nai Harn, Kata and Chalong.',
    descriptionRu: 'Приватный седан до южных пляжей: Раваи, Най-Харн, Ката и Чалонг.' }),
  S({ id: 'off_show_van_bangtao', verticalId: 'arrival_concierge', subcategory: 'Airport Transfer', group: 'services',
    title: 'HKT airport → Bang Tao, minivan up to 8', titleRu: 'Аэропорт HKT → Бангтао, минивэн до 8',
    area: 'Bangtao', pricingUnit: 'per_trip', thb: 1050, duration: '≈40 мин · до 8 гостей', durationRu: '≈40 мин, до 8 гостей',
    capacity: 8, image: '/demo/p02.webp',
    highlights: ['Extra luggage', 'Surfboards on request'], highlightsRu: ['Багаж без доплат', 'Сёрфы по запросу'],
    description: 'Minivan from Phuket Airport to Bang Tao for families and groups of up to eight guests.',
    descriptionRu: 'Минивэн из аэропорта Пхукета в Бангтао для семей и групп до 8 гостей.' }),
  S({ id: 'off_show_day_driver', verticalId: 'arrival_concierge', subcategory: 'Day Driver', group: 'services',
    title: 'Car with driver for 4 hours', titleRu: 'Машина с водителем на 4 часа',
    area: 'Island-wide', pricingUnit: 'per_hour', thb: 450, duration: 'мин. 4 ч · до 3 гостей', durationRu: 'мин. 4 ч, до 3 гостей',
    capacity: 3, image: '/demo/p01.webp',
    highlights: ['Flexible route', 'English or Russian driver'], highlightsRu: ['Маршрут по желанию', 'Водитель на английском или русском'],
    description: 'Car with driver for shopping, beaches or sightseeing. Billed per hour, minimum four hours.',
    descriptionRu: 'Машина с водителем для шопинга, пляжей или экскурсий. Оплата по часам, минимум 4 часа.' }),

  // --- Cars & bikes (auto_rental) ---
  S({ id: 'off_show_yaris', verticalId: 'auto_rental', subcategory: 'Cars', group: 'services',
    title: 'Toyota Yaris Ativ, automatic', titleRu: 'Toyota Yaris Ativ, автомат',
    area: 'Island-wide', pricingUnit: 'per_day', thb: 950, duration: 'сутки · до 4 гостей', durationRu: 'сутки, до 4 гостей',
    capacity: 4, image: '/demo/p00.webp',
    highlights: ['Unlimited island use', 'Full-to-full fuel', 'Delivery to hotel'], highlightsRu: ['По всему острову', 'Бензин полный-полный', 'Подача к отелю'],
    description: 'Compact automatic with air-conditioning. Deposit 5,000 THB, free delivery in Bang Tao, Kamala and the airport.',
    descriptionRu: 'Компактный автомат с кондиционером. Депозит 5 000 ฿, бесплатная подача в Бангтао, Камалу и аэропорт.' }),
  S({ id: 'off_show_fortuner', verticalId: 'auto_rental', subcategory: 'SUVs', group: 'services',
    title: 'Toyota Fortuner, 7 seats', titleRu: 'Toyota Fortuner, 7 мест',
    area: 'Island-wide', pricingUnit: 'per_day', thb: 2300, duration: 'сутки · до 7 гостей', durationRu: 'сутки, до 7 гостей',
    capacity: 7, image: '/demo/p01.webp',
    highlights: ['4WD', 'Roof box on request'], highlightsRu: ['Полный привод', 'Бокс на крышу по запросу'],
    description: 'Seven-seat SUV for families and mountain roads. Deposit 10,000 THB.',
    descriptionRu: 'Семиместный внедорожник для семей и горных дорог. Депозит 10 000 ฿.' }),
  S({ id: 'off_show_jimny', verticalId: 'auto_rental', subcategory: 'SUVs', group: 'services',
    title: 'Suzuki Jimny, 4x4', titleRu: 'Suzuki Jimny, 4×4',
    area: 'Island-wide', pricingUnit: 'per_day', thb: 1600, duration: 'сутки · до 4 гостей', durationRu: 'сутки, до 4 гостей',
    capacity: 4, image: '/demo/p03.webp',
    highlights: ['Easy parking', 'Beach roads'], highlightsRu: ['Легко парковать', 'Дороги к пляжам'],
    description: 'Compact 4x4 that is easy to park in Kamala and Rawai. Deposit 7,000 THB.',
    descriptionRu: 'Компактный внедорожник, который легко парковать в Камале и Раваи. Депозит 7 000 ฿.' }),
  S({ id: 'off_show_click', verticalId: 'auto_rental', subcategory: 'Scooters', group: 'services',
    title: 'Honda Click 125i scooter', titleRu: 'Скутер Honda Click 125i',
    area: 'Island-wide', pricingUnit: 'per_day', thb: 300, duration: 'сутки · до 2 гостей', durationRu: 'сутки, до 2 гостей',
    capacity: 2, image: '/demo/p04.webp',
    highlights: ['Two helmets', 'Phone holder'], highlightsRu: ['Два шлема', 'Держатель для телефона'],
    description: 'Automatic scooter with two helmets. An international driving licence with category A is required.',
    descriptionRu: 'Скутер с автоматом и двумя шлемами. Нужны международные права категории A.' }),
  S({ id: 'off_show_forza', verticalId: 'auto_rental', subcategory: 'Scooters', group: 'services',
    title: 'Honda Forza 350 maxi-scooter', titleRu: 'Макси-скутер Honda Forza 350',
    area: 'Island-wide', pricingUnit: 'per_day', thb: 600, duration: 'сутки · до 2 гостей', durationRu: 'сутки, до 2 гостей',
    capacity: 2, image: '/demo/p05.webp',
    highlights: ['Large storage', 'Comfort on hills'], highlightsRu: ['Большой багажник', 'Удобно в гору'],
    description: 'Comfortable maxi-scooter for longer rides around the island. Category A licence required.',
    descriptionRu: 'Удобный макси-скутер для длинных поездок по острову. Нужны права категории A.' }),
  S({ id: 'off_show_bigbike', verticalId: 'auto_rental', subcategory: 'Motorbikes', group: 'services',
    title: 'Honda CB500X adventure bike', titleRu: 'Мотоцикл Honda CB500X',
    area: 'Island-wide', pricingUnit: 'per_day', thb: 1100, duration: 'сутки · 1 гонщик', durationRu: 'сутки, 1 пилот',
    capacity: 1, image: '/demo/p06.webp',
    highlights: ['500 cc', 'Jacket & gloves'], highlightsRu: ['500 см³', 'Куртка и перчатки'],
    description: 'Mid-size adventure bike for experienced riders with category A licence. Deposit 10,000 THB.',
    descriptionRu: 'Среднеразмерный мотоцикл для опытных пилотов с правами категории A. Депозит 10 000 ฿.' }),

  // --- Fast Track (fast_track) ---
  S({ id: 'off_show_ft_arrival', verticalId: 'fast_track', subcategory: 'Immigration', group: 'services',
    title: 'Fast Track on arrival', titleRu: 'Fast Track на прилёте',
    area: 'Phuket Airport', pricingUnit: 'per_person', thb: 1200, duration: '≈20 мин', durationRu: '≈20 мин',
    capacity: 6, image: '/demo/c24.webp',
    highlights: ['Meet at the gate', 'Priority immigration'], highlightsRu: ['Встреча у рукава', 'Паспортный контроль без очереди'],
    description: 'A staff member meets you at the gate and walks you through a dedicated immigration lane.',
    descriptionRu: 'Сотрудник встречает у выхода с рукава и проводит через выделенный коридор паспортного контроля.' }),
  S({ id: 'off_show_ft_departure', verticalId: 'fast_track', subcategory: 'Immigration', group: 'services',
    title: 'Fast Track on departure', titleRu: 'Fast Track на вылете',
    area: 'Phuket Airport', pricingUnit: 'per_person', thb: 1000, duration: '≈15 мин', durationRu: '≈15 мин',
    capacity: 6, image: '/demo/c24.webp',
    highlights: ['Check-in help', 'Priority security'], highlightsRu: ['Помощь на стойке', 'Приоритетный досмотр'],
    description: 'Help with check-in and a walk-through of the priority immigration and security lanes.',
    descriptionRu: 'Помощь на стойке регистрации и проход через приоритетные коридоры паспортного контроля и досмотра.' }),
  S({ id: 'off_show_ft_vip', verticalId: 'fast_track', subcategory: 'VIP Corridor', group: 'services',
    title: 'VIP corridor, arrival and departure', titleRu: 'VIP-коридор: прилёт и вылет',
    area: 'Phuket Airport', pricingUnit: 'per_person', thb: 2000, duration: 'Оба прохода', durationRu: 'Оба прохода',
    capacity: 4, image: '/demo/c24.webp',
    highlights: ['Lounge access', 'Both directions'], highlightsRu: ['Лаунж', 'Туда и обратно'],
    description: 'Priority passage on both flights with lounge access between arrival and domestic connections.',
    descriptionRu: 'Приоритетный проход на прилёт и вылет с доступом в лаунж при стыковке на внутренний рейс.' }),
  S({ id: 'off_show_ft_transfer', verticalId: 'fast_track', subcategory: 'Fast Track + Transfer', group: 'services',
    title: 'Fast Track with private transfer', titleRu: 'Fast Track с трансфером',
    area: 'Phuket Airport', pricingUnit: 'per_trip', thb: 1900, duration: '≈40 мин · до 3 гостей', durationRu: '≈40 мин, до 3 гостей',
    capacity: 3, image: '/demo/c01.webp',
    highlights: ['Immigration', 'Sedan to hotel'], highlightsRu: ['Паспортный контроль', 'Седан до отеля'],
    description: 'Fast Track on arrival followed by a private sedan to your hotel in Bang Tao, Kamala or Patong.',
    descriptionRu: 'Fast Track на прилёте и приватный седан до отеля в Бангтао, Камале или Патонге.' }),
  S({ id: 'off_show_ft_family', verticalId: 'fast_track', subcategory: 'Family', group: 'services',
    title: 'Family Fast Track up to 4', titleRu: 'Семейный Fast Track до 4 человек',
    area: 'Phuket Airport', pricingUnit: 'per_trip', thb: 3500, duration: '≈20 мин · до 4 гостей', durationRu: '≈20 мин, до 4 гостей',
    capacity: 4, image: '/demo/c07.webp',
    highlights: ['Stroller friendly', 'One escort for the family'], highlightsRu: ['Можно с коляской', 'Один сопровождающий на семью'],
    description: 'One escort for a family of up to four, including children and strollers.',
    descriptionRu: 'Один сопровождающий на семью до 4 человек, включая детей и коляски.' }),

  // --- Flowers (flowers) ---
  S({ id: 'off_show_fl_peony', verticalId: 'flowers', subcategory: 'Peonies', group: 'services',
    title: 'Sensational Love peony bouquet', titleRu: 'Букет пионов Sensational Love',
    area: 'Bangtao', pricingUnit: 'per_visit', thb: 2900, duration: 'Доставка в день заказа', durationRu: 'Доставка в день заказа',
    capacity: 1, image: '/bang/flowers/sensational-love.webp',
    highlights: ['Card included', 'Same-day delivery'], highlightsRu: ['Открытка в подарок', 'Доставка день в день'],
    description: 'Soft pink peonies wrapped in branded paper with a handwritten card. Order before 14:00 for same-day delivery.',
    descriptionRu: 'Розовые пионы в фирменной упаковке с открыткой от руки. Заказ до 14:00 — доставка в тот же день.' }),
  S({ id: 'off_show_fl_papaya', verticalId: 'flowers', subcategory: 'Tropical', group: 'services',
    title: 'Papaya Pop tropical bouquet', titleRu: 'Тропический букет Papaya Pop',
    area: 'Bangtao', pricingUnit: 'per_visit', thb: 1500, duration: 'Доставка 2–3 ч', durationRu: 'Доставка за 2–3 ч',
    capacity: 1, image: '/bang/flowers/papaya-pop.webp',
    highlights: ['Bright colours', 'Long lasting'], highlightsRu: ['Яркие цвета', 'Долго стоят'],
    description: 'Bright tropical bouquet for birthdays and villa welcome gifts.',
    descriptionRu: 'Яркий тропический букет для дня рождения или приветствия на вилле.' }),
  S({ id: 'off_show_fl_red', verticalId: 'flowers', subcategory: 'Roses', group: 'services',
    title: 'Andromeda red roses', titleRu: 'Красные розы Andromeda',
    area: 'Bangtao', pricingUnit: 'per_visit', thb: 3500, duration: 'Доставка 2–3 ч', durationRu: 'Доставка за 2–3 ч',
    capacity: 1, image: '/bang/flowers/andromeda.webp',
    highlights: ['51 rose', 'Rose box'], highlightsRu: ['51 роза', 'Розовая коробка'],
    description: 'A box of red roses for anniversaries and proposals.',
    descriptionRu: 'Коробка красных роз для годовщин и предложений руки.' }),
  S({ id: 'off_show_fl_duet', verticalId: 'flowers', subcategory: 'Mixed', group: 'services',
    title: 'Duet mixed bouquet', titleRu: 'Смешанный букет Duet',
    area: 'Bangtao', pricingUnit: 'per_visit', thb: 2200, duration: 'Доставка 2–3 ч', durationRu: 'Доставка за 2–3 ч',
    capacity: 1, image: '/bang/flowers/duet.webp',
    highlights: ['Pastel palette', 'Card included'], highlightsRu: ['Пастельная гамма', 'Открытка'],
    description: 'Pastel bouquet of seasonal flowers for any occasion.',
    descriptionRu: 'Пастельный букет из сезонных цветов к любому поводу.' }),
  S({ id: 'off_show_fl_pacific', verticalId: 'flowers', subcategory: 'Mixed', group: 'services',
    title: 'Pacific Dream bouquet', titleRu: 'Букет Pacific Dream',
    area: 'Bangtao', pricingUnit: 'per_visit', thb: 2500, duration: 'Доставка 2–3 ч', durationRu: 'Доставка за 2–3 ч',
    capacity: 1, image: '/bang/flowers/pacific-dream.webp',
    highlights: ['Gift-ready', 'Vase add-on'], highlightsRu: ['Готов к подарку', 'Ваза отдельно'],
    description: 'Gift-ready bouquet with island flowers and greenery. Vase from 400 THB.',
    descriptionRu: 'Подарочный букет из островных цветов и зелени. Ваза от 400 ฿.' }),

  // --- Home care & cleaning (property_care) ---
  S({ id: 'off_show_clean', verticalId: 'property_care', subcategory: 'Cleaning', group: 'services',
    title: 'Apartment cleaning, 2 hours', titleRu: 'Уборка квартиры, 2 часа',
    area: 'Bangtao', pricingUnit: 'per_visit', thb: 1600, duration: '2 ч · средства включены', durationRu: '2 ч, средства включены',
    capacity: 1, image: '/demo/c03.webp',
    highlights: ['Supplies included', 'English or Russian'], highlightsRu: ['Средства включены', 'Русский или английский'],
    description: 'Kitchen, bathrooms, floors and linen change for a two-bedroom apartment.',
    descriptionRu: 'Кухня, санузлы, полы и смена белья для квартиры с двумя спальнями.' }),
  S({ id: 'off_show_deepclean', verticalId: 'property_care', subcategory: 'Deep Clean', group: 'services',
    title: 'Villa deep clean, 4 hours', titleRu: 'Генеральная уборка виллы, 4 часа',
    area: 'Laguna', pricingUnit: 'per_visit', thb: 3200, duration: '4 ч · команда из двух', durationRu: '4 ч, команда из двух',
    capacity: 1, image: '/demo/c15.webp',
    highlights: ['Two cleaners', 'Windows & terrace'], highlightsRu: ['Два клинера', 'Окна и терраса'],
    description: 'Deep clean for villas up to four bedrooms: windows, terrace, kitchen appliances.',
    descriptionRu: 'Генеральная уборка вилл до 4 спален: окна, терраса, техника на кухне.' }),
  S({ id: 'off_show_nanny', verticalId: 'property_care', subcategory: 'Family Care', group: 'services',
    title: 'Evening babysitter, 4 hours', titleRu: 'Вечерняя няня, 4 часа',
    area: 'Island-wide', pricingUnit: 'per_visit', thb: 1600, duration: '4 ч · 1 ребёнок', durationRu: '4 ч, один ребёнок',
    capacity: 2, image: '/demo/c07.webp',
    highlights: ['Background checked', 'English or Russian'], highlightsRu: ['Проверка биографии', 'Русский или английский'],
    description: 'Experienced babysitter for evenings out. Each extra child +400 THB.',
    descriptionRu: 'Опытная няня на вечер. Каждый следующий ребёнок +400 ฿.' }),
  S({ id: 'off_show_garden', verticalId: 'property_care', subcategory: 'Garden & Pool', group: 'services',
    title: 'Garden and pool care visit', titleRu: 'Уход за садом и бассейном',
    area: 'Bangtao', pricingUnit: 'per_visit', thb: 2500, duration: '2 ч · еженедельно', durationRu: '2 ч, раз в неделю',
    capacity: 1, image: '/demo/c20.webp',
    highlights: ['Water test', 'Plant trimming'], highlightsRu: ['Анализ воды', 'Подрезка растений'],
    description: 'Weekly visit with pool water balance and garden trimming. Chemicals billed separately.',
    descriptionRu: 'Еженедельный визит: баланс воды в бассейне и подрезка сада. Химия оплачивается отдельно.' }),
  S({ id: 'off_show_ac', verticalId: 'property_care', subcategory: 'Maintenance', group: 'services',
    title: 'Air-conditioner service', titleRu: 'Сервис кондиционера',
    area: 'Island-wide', pricingUnit: 'per_visit', thb: 1900, duration: '1,5 ч · за блок', durationRu: '1,5 ч, за блок',
    capacity: 1, image: '/demo/c05.webp',
    highlights: ['Filter clean', 'Gas check'], highlightsRu: ['Чистка фильтров', 'Проверка фреона'],
    description: 'Cleaning and gas pressure check for one air-conditioning unit.',
    descriptionRu: 'Чистка и проверка давления фреона одного кондиционера.' }),
];

export const showcaseVerticals: CatalogVertical[] = [
  { id: 'auto_rental', slug: 'auto_rental', title: 'Cars, SUVs & Scooters', titleRu: 'Авто, внедорожники и байки', group: 'services',
    description: 'Self-drive cars and scooters with hotel or airport delivery.', descriptionRu: 'Прокат авто и байков с подачей к отелю или в аэропорт.',
    commissionRate: 0.1, slaMinutes: 15, subcategories: ['Cars', 'SUVs', 'Scooters', 'Motorbikes'], attributeSchema: [], isActive: true, sortOrder: 20 },
  { id: 'fast_track', slug: 'fast_track', title: 'Fast Track', titleRu: 'Fast Track в аэропорту', group: 'services',
    description: 'Priority immigration service at Phuket Airport.', descriptionRu: 'Ускоренное прохождение паспортного контроля в аэропорту Пхукета.',
    commissionRate: 0.1, slaMinutes: 15, subcategories: ['Immigration', 'VIP Corridor', 'Family'], attributeSchema: [], isActive: true, sortOrder: 21 },
  { id: 'flowers', slug: 'flowers', title: 'Flowers & Gifts', titleRu: 'Цветы и подарки', group: 'services',
    description: 'Same-day flower delivery across Phuket.', descriptionRu: 'Доставка цветов по всему Пхукету в день заказа.',
    commissionRate: 0.1, slaMinutes: 30, subcategories: ['Roses', 'Peonies', 'Tropical', 'Mixed'], attributeSchema: [], isActive: true, sortOrder: 22 },
];

/** Offer documents in the catalogOfferings shape. `sample` marks seeded rows. */
export function buildShowcaseOffers(ownerId: string = SHOWCASE_OWNER_ID): (CatalogOffering & { sample: true })[] {
  return seeds.map((s, i) => ({
    id: s.id,
    destinationId: 'phuket',
    verticalId: s.verticalId,
    subcategory: s.subcategory,
    title: s.title,
    titleRu: s.titleRu,
    area: s.area,
    pricingUnit: s.pricingUnit,
    priceAmount: usd(s.thb),
    durationLabel: s.durationRu.length <= 60 ? s.durationRu : s.duration,
    capacity: s.capacity,
    highlights: s.highlights,
    highlightsRu: s.highlightsRu,
    customAttributes: { priceThb: s.thb, durationEn: s.duration },
    managedByInHouseTeam: true,
    image: s.image,
    description: s.description,
    descriptionRu: s.descriptionRu,
    ownerId,
    approvalStatus: 'approved',
    featuredPriority: 100 - i,
    sample: true,
  }));
}

const authors = [
  'Анна К.', 'Дмитрий Л.', 'Мария П.', 'Сергей В.', 'Ольга Н.', 'Игорь Т.', 'Екатерина С.',
  'Pavel R.', 'Elena S.', 'Mark T.', 'Irina D.', 'Andrey M.', 'Yulia B.', 'Kirill Z.',
];
const daysAgo = (n: number) => new Date(Date.UTC(2026, 11, 19) - n * 86400000);

const comments: Record<string, string[]> = {
  experiences: [
    'Всё прошло точно по времени, капитан подробно показал места. Отдельное спасибо за помощь с детьми.',
    'Забронировали за день, подтверждение пришло быстро. Программа совпала с описанием.',
    'Красивые места, удобный трансфер из отеля. Взяли бы ещё раз в следующий приезд.',
    'Персонал внимательный, безопасность на высоте. Цена честная за такой уровень.',
    'Немного ветрено было в этот день, но команда всё организовала отлично.',
  ],
  services: [
    'Приехали вовремя, всё сделали аккуратно. Буду заказывать снова.',
    'Быстро ответили в чате и подобрали удобное время.',
    'Понятная цена без скрытых доплат. Рекомендую.',
    'Водитель встретил у выхода, помог с чемоданами.',
    'Хороший сервис, всё совпало с описанием.',
  ],
  property: [
    'Реальная доступность и понятные условия. Понравилось сопровождение сделки.',
    'Показы организовали за два дня, ответили на все вопросы по документам.',
    'Хороший вариант в Бангтао, всё как на фото.',
  ],
};

/**
 * Reviews for every seeded offer and for the public Phuket projects.
 * Shape matches the client-written review document so list queries and the
 * rating computation work unchanged.
 */
export type SeededReview = ReviewRecord & { sample: true; createdAt: Date; updatedAt: Date };

export function buildShowcaseReviews(
  offers: { id: string; title: string }[] = buildShowcaseOffers(),
  projects: { id: string; title: string; area?: string }[] = [],
): SeededReview[] {
  const rows: SeededReview[] = [];
  let n = 0;
  const add = (targetType: 'service' | 'experience' | 'property', targetId: string, targetTitle: string, kind: keyof typeof comments) => {
    const count = 3 + (n % 3); // 3–5 reviews per listing
    for (let k = 0; k < count; k++) {
      const i = n * 7 + k * 3;
      const rating = [5, 5, 4, 5, 4][i % 5];
      const day = 3 + ((i * 5) % 120);
      const id = `seed_rev_${targetId}_${k + 1}`.slice(0, 120);
      rows.push({
        id,
        userId: `seed_guest_${(i % 37) + 1}`,
        authorName: authors[i % authors.length],
        targetType,
        targetId,
        targetTitle: targetTitle.slice(0, 180),
        destinationId: 'phuket',
        referenceType: targetType === 'property' ? 'booking' : 'service_ticket',
        referenceId: `seed_ref_${targetId}_${k + 1}`.slice(0, 120),
        rating,
        comment: comments[kind][i % comments[kind].length],
        createdAtText: daysAgo(day).toISOString().split('T')[0],
        createdAt: daysAgo(day),
        updatedAt: daysAgo(day),
        sample: true,
      });
      n++;
    }
  };
  for (const o of offers) {
    const service = serviceIds.has(o.id);
    add(service ? 'service' : 'experience', o.id, o.title, service ? 'services' : 'experiences');
  }
  for (const p of projects) add('property', p.id, p.title, 'property');
  return rows;
}

/** Offer ids that are services (rating cards label them "Услуга"). */
export const serviceIds = new Set(seeds.filter((s) => s.group === 'services').map((s) => s.id));
