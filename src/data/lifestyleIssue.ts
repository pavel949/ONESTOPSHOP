// Editorial preview seed. It does not create Firestore publications or claim first-hand visits.
export type LifestyleLocale = 'ru' | 'en';
type Localized = Record<LifestyleLocale, string>;
export interface LifestyleStory {
  slug: string;
  island: 'phuket' | 'bali';
  category: 'food' | 'family' | 'weekend' | 'civic' | 'owners';
  audience: ('visitor' | 'resident' | 'family' | 'owner')[];
  title: Localized;
  intro: Localized;
  sections: { heading: Localized; body: Localized }[];
  sources: { label: string; url: string }[];
  image: null;
  type: 'guide' | 'analysis';
  reviewedAt: string;
  cta?: { label: Localized; href: string };
}

const copy = (ru: string, en: string): Localized => ({ ru, en });
const section = (ru: string, en: string, bodyRu: string, bodyEn: string) => ({
  heading: copy(ru, en), body: copy(bodyRu, bodyEn),
});
const source = (label: string, url: string) => ({ label, url });
const checked = '2026-12-15';
const sourceStories: LifestyleStory[] = [
  {
    slug: 'phuket-with-kids-five-family-activities', island: 'phuket', category: 'family', audience: ['visitor', 'family'],
    type: 'guide', image: null, reviewedAt: checked,
    title: copy('Пять занятий с детьми на Пхукете: от аквариума до заката', 'Five things to do with kids in Phuket, from an aquarium to sunset'),
    intro: copy('Выберите одно главное занятие и один запасной вариант поблизости. Так семейный день не превратится в поездку через весь остров.', 'Pick one main activity and one nearby backup. That makes for a better family day than crossing the island three times.'),
    sections: [
      section('1–2. В помещении или на воде', '1–2. Indoors or in the water', 'Aquaria — вариант, когда хочется укрыться от дождя или жары. Andamanda — отдельный день: заранее проверьте ростовые ограничения на конкретных горках и правила сопровождения.', 'Aquaria is an indoor option for rain or heat. Make Andamanda the main plan for the day: check height limits for individual rides and supervision rules before booking.'),
      section('3. Верёвочные маршруты', '3. A treetop outing', 'У Hanuman World уточните требования конкретного маршрута, а не комплекса в целом. Организатору стоит заранее сказать, сколько лет ребёнку и какой у него опыт.', 'Ask Hanuman World about the requirements for the specific course, not just the venue. Let the operator know the child’s age and experience.'),
      section('4–5. Старый город или смотровая', '4–5. Old Town or a viewpoint', 'Прогулка по Старому городу удобна, если оставить время на паузу и не пытаться увидеть всё. Смотровая — короткий самостоятельный выезд: проверьте погоду и парковку, предусмотрите обратный маршрут.', 'For Old Town, leave time to stop rather than trying to cover every street. A viewpoint works as a short outing of its own: check the weather, parking and the return route.'),
    ],
    sources: [source('Aquaria Phuket', 'https://aquaria-phuket.com/'), source('Andamanda', 'https://www.andamandaphuket.com/plan/get-ready'), source('Hanuman World', 'https://hanumanworldphuket.com/'), source('Tourism Authority of Thailand: Old Town', 'https://www.tourismthailand.org/Attraction/phuket-old-town'), source('TAT Newsroom: viewpoints', 'https://www.tatnews.org/2021/03/phuket-and-phang-nga-viewpoints-are-among-the-worlds-best-for-good-reason/')],
  },
  {
    slug: 'phuket-seafood-chalong-laem-hin', island: 'phuket', category: 'food', audience: ['visitor','resident'],
    type: 'guide', image: null, reviewedAt: checked,
    title: copy('Морепродукты на Пхукете: Чалонг или Лаем-Хин?', 'Phuket seafood: Chalong or Laem Hin?'),
    intro: copy('Kan Eang и Laem Hin Seafood удобно сравнивать не по рейтингу, а по тому, как ужин вписывается в маршрут.', 'Compare Kan Eang and Laem Hin Seafood by how dinner fits into your day, not by a league table.'),
    sections: [
      section('Выберите сторону острова', 'Choose the side of the island', 'Kan Eang в Чалонге логично рассмотреть после поездки на юг или к пирсу. Laem Hin Seafood — вариант для дня на востоке острова. Не стройте маршрут на основе одной фотографии столика: проверьте дорогу обратно и возможность бронирования.', 'Kan Eang in Chalong makes sense after a trip to the south or the pier. Laem Hin Seafood fits a day on the east side. Don’t plan around a single table photo: check the return trip and whether bookings are available.'),
      section('Что спросить до заказа', 'What to ask before ordering', 'Если рыба или краб продаются по весу, узнайте цену за единицу и вес до приготовления. Спросите, входят ли гарниры и приготовление, и уточните текущие часы у самого ресторана.', 'When fish or crab are sold by weight, ask for the unit price and the weight before cooking. Check whether preparation and sides are included, and confirm current hours with the restaurant.'),
    ],
    sources: [source('Kan Eang: menu', 'https://kaneang.com/food-menu'), source('Tourism Authority of Thailand: Laem Hin Seafood', 'https://www.tourismthailand.org/Restaurant/laem-hin-seafood-phuket')],
  },
  {
    slug: 'phuket-life-without-a-car', island: 'phuket', category: 'civic', audience: ['resident','family'],
    type: 'analysis', image: null, reviewedAt: checked,
    title: copy('Жизнь без машины на Пхукете: проверьте три маршрута', 'Can you live in Phuket without a car? Test three routes'),
    intro: copy('Удобство зависит от вашего адреса, целей и времени поездки. Карта маршрутов помогает начать проверку, но не заменяет пеший осмотр.', 'The answer depends on your address, destinations and schedule. A bus map is a useful start, not a substitute for walking the route.'),
    sections: [
      section('Обычный день, поздний вечер, чемодан', 'A weekday, a late evening and a suitcase', 'Отметьте остановки у дома и цели. Пройдите оба пеших участка: где переходить дорогу, видно ли путь вечером, как будет в дождь? Отдельно проверьте обратный рейс.', 'Mark the stops nearest your home and destination. Walk both ends: where can you cross, is the route clear after dark, what changes in rain? Check the return service separately.'),
      section('Проверьте сценарий до аренды', 'Test it before signing a lease', 'По одному удачному маршруту вывод не делайте. Запишите, какие поездки остаются на такси, сколько пересадок удобно семье и где маршрут разваливается. Расписание перепроверьте в день поездки.', 'One successful trip is not enough. Note which journeys still require a taxi, how many transfers your family will tolerate and where the route breaks down. Recheck schedules on the day.'),
    ],
    sources: [source('TAT Newsroom: Phuket OneMap', 'https://www.tatnews.org/2025/07/phuket-onemap-a-convenient-guide-to-getting-around-by-public-bus/')],
  },
  {
    slug: 'phuket-rental-demand-without-bookings', island: 'phuket', category: 'owners', audience: ['owner'],
    type: 'analysis', image: null, reviewedAt: checked,
    title: copy('Квартиру смотрят, но не бронируют: где теряется спрос?', 'Your rental listing gets views but no bookings. Where is demand lost?'),
    intro: copy('До снижения цены найдите проблемный шаг: показы → просмотры → вопросы → брони. Это способ диагностики объявления, не статистика рынка Пхукета.', 'Find the weak step before cutting the price: impressions → views → inquiries → bookings. This is a listing diagnostic, not a Phuket market benchmark.'),
    sections: [
      section('Проверьте конкретный переход', 'Check a specific transition', 'Мало показов при открытом календаре? Проверьте доступные даты и минимальный срок. Показы есть, просмотров мало? Сравните обложку и итоговую цену для тех же дат. Если вопросы не превращаются в брони, проверьте время ответа, доплаты и отмену.', 'Few impressions despite an open calendar? Check dates and minimum stay. Impressions but few views? Compare the cover image and total price for identical dates. Inquiries without bookings? Look at response times, extra charges and cancellation terms.'),
      section('Не склеивайте несопоставимые периоды', 'Compare like with like', 'Сверяйте такие же дни недели, сезон, срок и тип жилья. На основе собственных обезличенных отчётов посчитайте чистый результат после комиссии и уборки. Меняйте один элемент за эксперимент, иначе трудно понять, что сработало.', 'Compare the same weekdays, season, stay length and property type. Use your own anonymised reports to calculate net receipts after commission and cleaning. Change one thing per experiment so the result is interpretable.'),
    ],
    sources: [],
  },
  {
    slug: 'bali-family-activities-five-ideas', island: 'bali', category: 'family', audience: ['visitor','family'],
    type: 'guide', image: null, reviewedAt: checked,
    title: copy('Четыре идеи на Бали с детьми: аквапарк, птицы и прогулка', 'Four Bali family ideas: a waterpark, birds and a walk'),
    intro: copy('Запланируйте одну основную точку. Аквапарк, прогулка и большой парк — три разных дня, а не обязательные пункты одного маршрута.', 'Choose one anchor. A waterpark, a walk and a large wildlife park are ideas for different days, not a checklist for one itinerary.'),
    sections: [
      section('1–2. Waterbom или Bali Bird Park', '1–2. Waterbom or Bali Bird Park', 'Для Waterbom проверьте ограничения по росту на нужных аттракционах. Для Bali Bird Park посмотрите программу и учитывайте, какую часть визита семья проведёт под открытым небом.', 'At Waterbom, check height restrictions for the rides you want. At Bali Bird Park, consult the programme and allow for the outdoor part of the visit.'),
      section('3. Taman Safari', '3. Taman Safari', 'Проверьте текущую программу и условия конкретного билета у организатора. Уточните транспорт и правила взаимодействия с животными; не объединяйте большой парк с другим крупным выездом в один день.', 'Check the current programme and the conditions of your specific ticket with the operator. Confirm transport and animal encounter rules; do not combine a large park with another major outing in one day.'),
      section('4. Санур без бронирования', '4. Sanur without a booking', 'Для спокойного дня выберите один участок прибрежной прогулки. Сверьте вход, тень, туалеты и простой путь обратно; не предполагайте, что все входы одинаково удобны с коляской.', 'For a slower day, choose one stretch of the waterfront. Check access, shade, toilets and an easy return route rather than assuming every entrance is stroller friendly.'),
    ],
    sources: [source('Waterbom Bali: slide restrictions', 'https://www.waterbom-bali.com/slide-restrictions'), source('Bali Bird Park', 'https://www.balibirdpark.com/'), source('Taman Safari Bali', 'https://rusia.tamansafaribali.com/en'), source('Indonesia Travel: Sanur', 'https://www.indonesia.travel/id/en/destination/bali-nusa-tenggara/bali/pantai-sanur')],
  },
  {
    slug: 'bali-jimbaran-seafood-table', island: 'bali', category: 'food', audience: ['visitor','resident'],
    type: 'guide', image: null, reviewedAt: checked,
    title: copy('Джимбаран: как выбрать рыбный ресторан у воды', 'Jimbaran seafood: how to choose a table by the water'),
    intro: copy('Ужин у моря стоит планировать от адреса, меню и дороги обратно, а не от обещания заката в карточке ресторана.', 'Plan a waterfront dinner around the address, menu and return trip, not a sunset promise in a listing.'),
    sections: [
      section('Проверьте расположение', 'Check the actual location', 'Сверьте адрес и подъезд. Например, у Bawang Merah опубликованы адрес и меню: по ним можно проверить, подходит ли вариант под ваш маршрут. Это пример, а не победитель рейтинга.', 'Check the street address and drop-off point. Bawang Merah, for example, publishes an address and menu you can compare with your route. It is an example, not a ranked winner.'),
      section('Уточните, за что платите', 'Confirm what you are paying for', 'Попросите актуальное меню и уточните, как считают вес, включено ли приготовление и можно ли пересесть под крышу в дождь. Время брони выбирайте с запасом на дорогу.', 'Ask for the current menu, how weight is calculated, whether cooking is included and whether covered seating is available in rain. Leave extra travel time before the booking.'),
    ],
    sources: [source('Bawang Merah: location and menu', 'https://jimbaranbayrestaurant.com/menu/')],
  },
];

/** Reviewed editorial candidates, not live publications. Import only into an emulator. */
export const lifestyleIssue = sourceStories
  .filter(story => ['phuket-with-kids-five-family-activities', 'phuket-life-without-a-car', 'bali-family-activities-five-ideas', 'bali-jimbaran-seafood-table'].includes(story.slug))
  .flatMap(story => (['ru', 'en'] as const).map(locale => ({
    id: `${story.island}-${story.slug}-${locale}`,
    destination: story.island,
    locale,
    slug: story.slug,
    title: story.title[locale],
    summary: story.intro[locale],
    body: story.sections.map(section => `${section.heading[locale]}\n\n${section.body[locale]}`).join('\n\n'),
    topic: story.category,
    audience: story.audience,
    kind: 'guide' as const,
    area: story.island === 'phuket' ? 'Phuket' : 'Bali',
    author: 'OneStopShop Editorial',
    checkedAt: story.reviewedAt,
    sources: story.sources.map(source => ({title: source.label, url: source.url})),
    media: [],
    relatedCategories: [],
    status: 'draft' as const,
    visitEvidence: null,
  })));
