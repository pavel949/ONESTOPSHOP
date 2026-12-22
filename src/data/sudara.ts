import kit from './sudaraKit.json'
import type { BangCard, ProjectFacts } from './bangTypes';

// The three blocks, counts and plans refer only to Phase 1. Never create inventory from these plans.
// The project pin is the place linked by the developer, not a unit or a building entrance.
const site = 'https://www.sudaraphuket.com/';
const history = site + 'the-history-of-sudara';
const brochure =
  'https://drive.google.com/file/d/14eZYZH1mpy0wv3QtNgaDPoqZnQjojQSO/view';
const faq =
  'https://drive.google.com/file/d/1l66dOVtfkJps5FNtFeDivzHdp-5SnyiZ/view';
const masterplan =
  'https://drive.google.com/file/d/1yH_d5zMGqnmbWCTYGIfPwJAWa5sId-W-/view';

export const sudara: BangCard & { project: ProjectFacts } = {
  id: 'sudara-residences-phuket',
  area: 'Bangtao',
  development: kit,
  sourceDefaults: {
    website:site,
    salesKit:'https://drive.google.com/drive/folders/1AG2cxNBN39IbmUJPJBF8081BMtoBWeXu',
    pricing:kit.pricing,
    construction:site+'sudara-construction-updates',
  },
  name: 'Sudara Residences Phuket',
  address:
    '20/7 Moo 5, Choeng Thale, Thalang, Phuket 83110, Thailand (site sales office)',
  lat: 7.9925468,
  lng: 98.2953744,
  description:
    'В 500 м от пляжа Банг-Тао строят первую очередь Sudara. Между корпусами A и B запланирован 50-метровый бассейн, рядом с ним — клубный дом The Pavilion. У некоторых квартир на первом этаже будут свой сад и небольшой бассейн. В галерее — визуализации застройщика, генплан и примеры планировок.',
  en: 'Phase 1 of Sudara is under construction 500 m from Bang Tao Beach. A 50 m pool runs between blocks A and B, with The Pavilion clubhouse at one end. Some ground-floor homes have a private garden and plunge pool. The gallery shows developer renderings, the master plan and sample layouts.',
  tags: [
    'Банг-Тао',
    'Строится',
    '1–3 спальни',
    '52–144 м²',
    'Бассейн 50 м',
    'До пляжа 500 м',
  ],
  tagsEn: [
    'Bang Tao',
    'Under construction',
    '1–3 bedrooms',
    '52–144 m²',
    '50 m pool',
    '500 m to beach',
  ],
  images: Array.from(
    { length: 21 },
    (_, i) => `/bang/homes/sudara-${i + 1}.webp`,
  ),
  source: site,
  sources: [site + 'saleskit', 'https://maps.app.goo.gl/w6rw4pjhYmnYwdoCA'],
  project: {
    developerId: 'princess-villa',
    developerOrBrand: 'Princess Villa Co., Ltd.',
    developerWebsite: history,
    developerDescription:
      'Princess Villa — совместное предприятие гонконгской Lan Kwai Fong Group и тайских партнёров. В документах проекта владельцем Sudara Condominium указана Princess Villa Ltd. (регистрационный номер 0835547000313). За архитектуру и дизайн отвечают LKF Design Studio и Paradise Designs.',
    developerDescriptionEn:
      'Princess Villa is a joint venture between Hong Kong’s Lan Kwai Fong Group and Thai partners. The project brochure identifies Princess Villa Ltd., registration 0835547000313, as the owner of Sudara Condominium. Design is by LKF Design Studio and Paradise Designs.',
    specifications: { totalUnits: 220, buildings: 3, floors: 6 },
    buildingLabels: ['A', 'B', 'C'],
    minAreaSqm: 52,
    maxAreaSqm: 144,
    bedroomRange: [1, 3],
    amenities: [
      'Бассейн 50 м',
      'Детский бассейн',
      'Бассейн с декоративными скалами',
      'Беседки у бассейна',
      'Клубный дом The Pavilion',
      'Детский клуб',
      'Тренажёрный зал',
      'Терраса для йоги',
      'Коворкинг',
      'Кафе',
      'Зона отдыха на крыше',
      'Площадка для барбекю',
      'Тропический сад',
      'Консьерж',
      'Подземная парковка',
      'Зарядки для электромобилей',
      'Охрана 24/7',
    ],
    amenitiesEn: [
      '50 m swimming pool',
      'Children’s pool',
      'Rock pool',
      'Poolside cabanas',
      'The Pavilion clubhouse',
      'Kids’ club',
      'Gym',
      'Yoga terrace',
      'Coworking space',
      'Café',
      'Rooftop lounge',
      'BBQ area',
      'Tropical gardens',
      'Concierge',
      'Underground parking',
      'EV chargers',
      '24-hour security',
    ],
    nearby: [
      'Пляж Банг-Тао — 500 м',
      'Catch Beach Club — 4 мин на машине по оценке застройщика',
      'Клиника Bangkok Hospital Bang Tao — 5 мин',
      'Boat Avenue и Porto de Phuket — 6 мин',
      'Laguna Golf — 7 мин',
      'Школа HeadStart Cherngtalay — 14 мин',
      'British International School — 25 мин',
      'Аэропорт Пхукета — 30 мин',
    ],
    nearbyEn: [
      'Bang Tao Beach — 500 m',
      'Developer-estimated drives to Catch Beach Club — 4 min',
      'Bangkok Hospital Bang Tao Clinic — 5 min',
      'Boat Avenue and Porto de Phuket — 6 min',
      'Laguna Golf — 7 min',
      'HeadStart Cherngtalay — 14 min',
      'British International School — 25 min',
      'Phuket Airport — 30 min',
    ],
    details: [
      {
        ru: 'Сроки. Застройщик планирует завершить первую очередь в марте 2027 года. Передача ключей по графику от 28 августа 2026 года ожидается в III квартале 2027 года. В ноябре 2026 года в корпусе A красили фасад, а в клубном доме шла внутренняя отделка. Срок передачи ключей смотрите в договоре.',
        en: 'Schedule. Phase 1 construction is targeted for March 2027. The 28 August 2026 schedule targets Q3 2027 for handover. The November 2026 update reported exterior painting on block A and interior work at The Pavilion. Handover dates depend on the contract.',
      },
      {
        ru: 'Генплан. Весь комплекс займёт около 35 000 м², первая очередь — около 15 800 м². В ней запланированы 220 квартир и около 210 парковочных мест, в том числе под землёй. Уточните, закреплено ли за квартирой место на парковке.',
        en: 'Master plan. Phase 1 occupies about 15,800 m² of the roughly 35,000 m² across two phases. The plans show 220 homes and around 210 parking spaces, including basement parking. Check whether a particular unit includes a dedicated space.',
      },
      {
        ru: 'Планировки. В стандартной квартире с одной спальней из 52 м² на комнаты и другие внутренние помещения приходится 46 м². В квартире с двумя спальнями — 71 из 80 м², с тремя — 101 из 110 м². Остальную площадь занимают крытые террасы или балконы.',
        en: 'Layouts. The standard one-bedroom plan has 46 m² indoors out of 52 m². The standard two- and three-bedroom plans have 71 of 80 m² and 101 of 110 m² indoors respectively. Covered balconies or terraces account for the rest.',
      },
      {
        ru: 'Квартиры с садом. Например, у квартиры с двумя спальнями и бассейном общая площадь — 117 м². Внутри квартиры — 71 м², под навесом — 11 м², под открытым небом — 14 м². Ещё 21 м² занимает сад.',
        en: 'Garden homes. The two-bedroom pool plan totals 117 m², including 71 m² indoors, 11 m² covered, 14 m² uncovered and 21 m² of garden. Compare indoor and outdoor areas separately.',
      },
      {
        ru: 'Комплектация. В базовую комплектацию входят встроенные шкафы и кухонная зона. Остальную мебель, технику и предметы обихода предлагают отдельно. Перед покупкой сверьте список с приложением к договору.',
        en: 'Fit-out. Built-in storage and a kitchenette are listed as standard. Loose furniture, appliances and housewares are separate packages. Check the specification for the selected home.',
      },
      {
        ru: 'Права на квартиру. Застройщик предлагает оформить квартиру в собственность (freehold) или в долгосрочную аренду (leasehold). Перед покупкой иностранцу нужно проверить, осталась ли свободная квота в комплексе. Возможность продлить аренду зависит от договора и закона.',
        en: 'Tenure. The developer describes freehold and leasehold options. Foreign buyers should verify quota availability for the specific unit. Any lease renewal depends on the agreement and applicable law.',
      },
      {
        ru: 'Расходы на содержание дома. По данным застройщика на 27 февраля 2025 года, за обслуживание начисляют 95 ฿ за м² в месяц. Платить нужно сразу за год. Первоначальный взнос в резервный фонд — 700 ฿ за м². Перед покупкой уточните действующие ставки.',
        en: 'Running costs. The 27 February 2025 FAQ lists common-area maintenance at THB 95/m² per month, collected annually, and an initial sinking fund contribution of THB 700/m². Request the latest fee schedule before purchase.',
      },
      {
        ru: 'Обслуживание. Застройщик предлагает поручить работу консьержей команде Andara Resort & Villas. Решение должны одобрить собственники. Уборку, стирку и уход за частным садом или бассейном планируют предлагать за отдельную плату. По правилам из справочника застройщика жить с питомцами нельзя.',
        en: 'Management. The proposed Andara Resort & Villas concierge appointment requires co-owner approval. In-home cleaning, laundry, private garden and pool maintenance are optional paid services. The developer FAQ states that pets are not allowed.',
      },
      {
        ru: 'Документы. В брошюре застройщика указаны даты экологического согласования EIA (19 июня 2024 года) и разрешения на строительство № 207/2567 (28 августа 2024 года). В юридическом разделе брошюры от 9 июня 2026 года указано шесть этажей, а на странице History — семь. Перед выбором квартиры запросите утверждённый план корпуса.',
        en: 'Documents. The brochure reports EIA approval on 19 June 2024 and building permit 207/2567 on 28 August 2024. The legal section of the 9 June 2026 brochure lists six storeys, while the History page lists seven. Request the approved block plan before selecting a floor.',
      },
    ],
    sources: [
      kit.pricing,
      brochure,
      faq,
      masterplan,
      history,
      site + 'sudara-construction-updates/november-2026',
    ],
  },
};
