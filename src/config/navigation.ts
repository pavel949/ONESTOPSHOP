/**
 * Single source of truth for marketplace navigation (PROPOSAL — not wired into the UI yet).
 *
 * Hub-and-spoke: 4 verticals -> sub-marketplaces -> contextual filters.
 * Header, mega-menu, mobile drawer, footer, home cards and breadcrumbs must all
 * be generated from this file, so menu and route can never drift apart.
 *
 * Routing note: the app is query-string based today (`?tab=…`). `path` is the
 * canonical clean URL (used for SEO/prerender and shareable links); `legacy`
 * describes how the same page is addressed today so old links keep working
 * (we 301/replaceState from legacy -> canonical).
 *
 * Icons are lucide-react names (strings) to keep this file free of React.
 */

export type VerticalId = 'rentals' | 'real-estate' | 'experiences' | 'services';

export type FilterControl =
  | 'chips' // multi-select pills
  | 'single' // single-select pills / radio
  | 'range' // numeric min–max
  | 'toggle' // boolean
  | 'date' // single date
  | 'daterange'
  | 'guests'
  | 'location';

export interface FilterOption {
  value: string;
  ru: string;
  en: string;
}

export interface FilterSchema {
  /** URL query key, e.g. ?type=private */
  key: string;
  control: FilterControl;
  ru: string;
  en: string;
  options?: FilterOption[];
  unit?: string;
  min?: number;
  max?: number;
}

export interface NavLabel {
  ru: string;
  en: string;
}

export interface SubMarketplace {
  /** URL slug, unique inside its vertical */
  slug: string;
  icon: string;
  title: NavLabel;
  /** one line for the mega-menu */
  description: NavLabel;
  /** Firestore catalogVertical id(s) that feed this page (seed ids stay valid) */
  verticalIds?: string[];
  /** SERVICE_GROUPS_META ids that feed this page */
  serviceGroups?: string[];
  /** quick sub-category pills (value -> catalog subcategory / category) */
  categories?: FilterOption[];
  filters: FilterSchema[];
  /** primary CTA verb, from the approved vocabulary */
  cta: 'book' | 'order' | 'enquire';
}

export interface Vertical {
  id: VerticalId;
  path: string;
  icon: string;
  title: NavLabel;
  description: NavLabel;
  /** 'link' = plain top-nav link, 'mega' = mega-menu with sub-marketplaces */
  nav: 'link' | 'mega';
  /** current AppTab that renders it (until path routing lands) */
  legacyTab: 'stays' | 'investments' | 'experiences' | 'services';
  /** top-level search / filters for the vertical hub */
  filters: FilterSchema[];
  /** property-type / quick pills on the hub */
  pills?: FilterOption[];
  children: SubMarketplace[];
}

/** Approved button vocabulary (user: «да. ок») */
export const CTA = {
  book: { ru: 'Забронировать', en: 'Book' }, // bookable things
  order: { ru: 'Заказать', en: 'Order' }, // services
  enquire: { ru: 'Оставить заявку', en: 'Send enquiry' }, // enquiries
  viewProject: { ru: 'Смотреть проект', en: 'View project' },
} as const;

const opt = (value: string, ru: string, en: string): FilterOption => ({ value, ru, en });

const PRICE_SORT: FilterSchema = {
  key: 'sort',
  control: 'single',
  ru: 'Сортировка',
  en: 'Sort',
  options: [
    opt('recommended', 'Рекомендуемые', 'Recommended'),
    opt('price_asc', 'Сначала дешевле', 'Price: low to high'),
    opt('price_desc', 'Сначала дороже', 'Price: high to low'),
    opt('rating', 'По рейтингу', 'Top rated'),
  ],
};

const DURATION: FilterSchema = {
  key: 'duration',
  control: 'chips',
  ru: 'Длительность',
  en: 'Duration',
  options: [
    opt('lt3h', 'до 3 ч', 'Under 3h'),
    opt('half', 'Полдня', 'Half day'),
    opt('full', 'Весь день', 'Full day'),
    opt('multi', 'Несколько дней', 'Multi-day'),
  ],
};

const GROUP_TYPE: FilterSchema = {
  key: 'group',
  control: 'single',
  ru: 'Формат',
  en: 'Format',
  options: [opt('private', 'Приватно', 'Private'), opt('shared', 'Сборная группа', 'Shared / group')],
};

const WHEN: FilterSchema = { key: 'date', control: 'date', ru: 'Дата', en: 'Date' };
const GUESTS: FilterSchema = { key: 'guests', control: 'guests', ru: 'Гости', en: 'Guests' };

export const VERTICALS: Vertical[] = [
  // ───────────────────────── RENTALS ─────────────────────────
  {
    id: 'rentals',
    path: '/rentals',
    icon: 'KeyRound',
    title: { ru: 'Аренда', en: 'Rentals' },
    description: { ru: 'Виллы и апартаменты: на ночь и на сезон', en: 'Villas & condos — by the night or the season' },
    nav: 'link',
    legacyTab: 'stays',
    pills: [
      opt('villa', 'Виллы', 'Villas'),
      opt('condo', 'Апартаменты', 'Condos'),
      opt('house', 'Дома', 'Houses'),
      opt('townhouse', 'Таунхаусы', 'Townhouses'),
    ],
    filters: [
      { key: 'where', control: 'location', ru: 'Район', en: 'Location' },
      { key: 'dates', control: 'daterange', ru: 'Даты', en: 'Dates' },
      GUESTS,
      { key: 'term', control: 'single', ru: 'Срок', en: 'Term', options: [opt('short', 'На ночь', 'Nightly'), opt('long', 'Долгосрок', 'Monthly+')] },
      { key: 'price', control: 'range', ru: 'Цена', en: 'Price', unit: 'USD', min: 0, max: 2000 },
      { key: 'beds', control: 'chips', ru: 'Спальни', en: 'Bedrooms', options: ['1', '2', '3', '4', '5+'].map((n) => opt(n, n, n)) },
      {
        key: 'pool',
        control: 'single',
        ru: 'Бассейн',
        en: 'Pool',
        options: [opt('private', 'Свой', 'Private'), opt('shared', 'Общий', 'Shared'), opt('none', 'Нет', 'None')],
      },
      { key: 'beach', control: 'single', ru: 'До пляжа', en: 'Distance to beach', options: [opt('500', '≤ 500 м', '≤ 500 m'), opt('1000', '≤ 1 км', '≤ 1 km'), opt('3000', '≤ 3 км', '≤ 3 km')] },
      { key: 'instant', control: 'toggle', ru: 'Мгновенная бронь', en: 'Instant book' },
      PRICE_SORT,
    ],
    children: [],
  },

  // ───────────────────────── REAL ESTATE ─────────────────────────
  {
    id: 'real-estate',
    path: '/real-estate',
    icon: 'Building2',
    title: { ru: 'Недвижимость', en: 'Real Estate' },
    description: { ru: 'Новостройки и вторичка, ROI и сопровождение сделки', en: 'Off-plan & resale, ROI and deal support' },
    nav: 'link',
    legacyTab: 'investments',
    pills: [
      opt('villa', 'Виллы', 'Villas'),
      opt('condo', 'Апартаменты', 'Condos'),
      opt('land', 'Земля', 'Land'),
      opt('projects', 'Проекты', 'Projects'),
      opt('developers', 'Застройщики', 'Developers'),
    ],
    filters: [
      { key: 'price', control: 'range', ru: 'Цена', en: 'Price', unit: 'USD', min: 0, max: 5_000_000 },
      { key: 'ownership', control: 'single', ru: 'Право', en: 'Ownership', options: [opt('freehold', 'Freehold', 'Freehold'), opt('leasehold', 'Leasehold', 'Leasehold')] },
      { key: 'completion', control: 'single', ru: 'Готовность', en: 'Completion', options: [opt('ready', 'Готово', 'Ready'), opt('offplan', 'Строится', 'Off-plan')] },
      { key: 'roi', control: 'range', ru: 'Доходность, %', en: 'ROI, %', unit: '%', min: 0, max: 15 },
      { key: 'guarantee', control: 'toggle', ru: 'Гарантия аренды', en: 'Rental guarantee' },
      { key: 'district', control: 'chips', ru: 'Район', en: 'District', options: [opt('bangtao', 'Банг Тао', 'Bang Tao'), opt('layan', 'Лаян', 'Layan'), opt('kamala', 'Камала', 'Kamala'), opt('rawai', 'Равай', 'Rawai'), opt('nai-harn', 'Най Харн', 'Nai Harn'), opt('cherngtalay', 'Чернг Талай', 'Cherngtalay')] },
      { key: 'beds', control: 'chips', ru: 'Спальни', en: 'Bedrooms', options: ['1', '2', '3', '4', '5+'].map((n) => opt(n, n, n)) },
      PRICE_SORT,
    ],
    children: [],
  },

  // ───────────────────────── EXPERIENCES ─────────────────────────
  {
    id: 'experiences',
    path: '/experiences',
    icon: 'Compass',
    title: { ru: 'Впечатления', en: 'Experiences' },
    description: { ru: 'Яхты, туры, события, гастрономия, велнес', en: 'Yachts, tours, events, dining & wellness' },
    nav: 'mega',
    legacyTab: 'experiences',
    filters: [WHEN, GUESTS, PRICE_SORT],
    children: [
      {
        slug: 'yachts-fishing',
        icon: 'Sailboat',
        title: { ru: 'Яхты и рыбалка', en: 'Yachts & Fishing' },
        description: { ru: 'Чартеры, катамараны, рыбалка, трансферы на острова', en: 'Charters, catamarans, fishing trips' },
        verticalIds: ['sea_programs'],
        cta: 'book',
        categories: [
          opt('Private Yachts', 'Яхты', 'Private yachts'),
          opt('Sailing Catamarans', 'Катамараны', 'Catamarans'),
          opt('Fishing Charters', 'Рыбалка', 'Fishing'),
          opt('Diving & Snorkeling', 'Дайвинг и снорклинг', 'Diving & snorkeling'),
        ],
        filters: [
          GROUP_TYPE,
          { key: 'vessel', control: 'chips', ru: 'Тип судна', en: 'Vessel type', options: [opt('yacht', 'Яхта', 'Yacht'), opt('catamaran', 'Катамаран', 'Catamaran'), opt('speedboat', 'Спидбот', 'Speedboat'), opt('longtail', 'Лонгтейл', 'Longtail')] },
          { key: 'capacity', control: 'range', ru: 'Вместимость', en: 'Capacity', unit: 'pax', min: 1, max: 40 },
          DURATION,
          { key: 'marina', control: 'chips', ru: 'Марина', en: 'Marina', options: [opt('ao-po', 'Ао По', 'Ao Po'), opt('royal-phuket', 'Royal Phuket', 'Royal Phuket'), opt('chalong', 'Чалонг', 'Chalong'), opt('yacht-haven', 'Yacht Haven', 'Yacht Haven')] },
          { key: 'price', control: 'range', ru: 'Цена', en: 'Price', unit: 'USD', min: 0, max: 5000 },
        ],
      },
      {
        slug: 'tours',
        icon: 'Map',
        title: { ru: 'Туры и экскурсии', en: 'Tours' },
        description: { ru: 'Острова, храмы, джунгли, слоны', en: 'Islands, temples, jungle, elephants' },
        verticalIds: ['tours_excursions'], // NEW seed vertical (Step 5); island hopping currently lives in sea_programs
        cta: 'book',
        categories: [
          opt('Island Hopping', 'Острова', 'Island hopping'),
          opt('Temples & Culture', 'Храмы и культура', 'Temples & culture'),
          opt('Jungle & Adventure', 'Джунгли и адреналин', 'Jungle & adventure'),
          opt('Eco & Elephants', 'Эко и слоны', 'Eco & elephants'),
        ],
        filters: [
          GROUP_TYPE,
          { key: 'guideLang', control: 'chips', ru: 'Язык гида', en: 'Guide language', options: [opt('ru', 'Русский', 'Russian'), opt('en', 'English', 'English'), opt('th', 'ไทย', 'Thai'), opt('zh', '中文', 'Chinese')] },
          DURATION,
          { key: 'price', control: 'range', ru: 'Цена', en: 'Price', unit: 'USD', min: 0, max: 500 },
        ],
      },
      {
        slug: 'events',
        icon: 'Ticket',
        title: { ru: 'События и билеты', en: 'Events & Tickets' },
        description: { ru: 'Шоу, Muay Thai, пляжные клубы, фестивали', en: 'Shows, Muay Thai, beach clubs, festivals' },
        verticalIds: ['shows_events'],
        cta: 'book',
        categories: [
          opt('Cultural Shows', 'Шоу', 'Shows'),
          opt('Muay Thai VIP', 'Muay Thai', 'Muay Thai'),
          opt('Beach Club Cabanas', 'Пляжные клубы', 'Beach clubs'),
        ],
        filters: [
          { key: 'date', control: 'date', ru: 'Дата события', en: 'Event date' },
          { key: 'eventType', control: 'chips', ru: 'Тип события', en: 'Event type', options: [opt('show', 'Шоу', 'Show'), opt('sport', 'Спорт', 'Sport'), opt('party', 'Вечеринка', 'Party'), opt('festival', 'Фестиваль', 'Festival')] },
          { key: 'tier', control: 'chips', ru: 'Тип билета', en: 'Ticket tier', options: [opt('standard', 'Стандарт', 'Standard'), opt('vip', 'VIP', 'VIP'), opt('table', 'Стол / кабана', 'Table / cabana')] },
          { key: 'price', control: 'range', ru: 'Цена', en: 'Price', unit: 'USD', min: 0, max: 500 },
        ],
      },
      {
        slug: 'gastronomy',
        icon: 'UtensilsCrossed',
        title: { ru: 'Гастрономия', en: 'Gastronomy' },
        description: { ru: 'Кулинарные классы, шеф на виллу, ужины на закате', en: 'Cooking classes, private chef, sunset dinners' },
        verticalIds: ['food_culture'],
        cta: 'book',
        categories: [
          opt('Cooking Classes', 'Кулинарные классы', 'Cooking classes'),
          opt('Private Villa Chef', 'Шеф на виллу', 'Private chef'),
          opt('Culinary Tours', 'Фуд-туры', 'Food tours'),
          opt('Sunset Dinner Cruise', 'Ужин на закате', 'Sunset dinner cruise'),
          opt('Wine & Tasting', 'Вино и дегустации', 'Wine & tasting'),
        ],
        filters: [
          GROUP_TYPE,
          { key: 'cuisine', control: 'chips', ru: 'Кухня', en: 'Cuisine', options: [opt('thai', 'Тайская', 'Thai'), opt('seafood', 'Морепродукты', 'Seafood'), opt('fusion', 'Фьюжн', 'Fusion'), opt('vegan', 'Веган', 'Vegan')] },
          { key: 'price', control: 'range', ru: 'Цена', en: 'Price', unit: 'USD', min: 0, max: 800 },
        ],
      },
      {
        slug: 'wellness',
        icon: 'Flower2',
        title: { ru: 'Велнес', en: 'Wellness' },
        description: { ru: 'Спа, массаж, йога, Muay Thai, восстановление', en: 'Spa, massage, yoga, Muay Thai, recovery' },
        verticalIds: ['wellness_nature'],
        cta: 'book',
        categories: [
          opt('In-Villa Spa & Longevity', 'Спа-программы', 'Spa packages'),
          opt('Traditional Massage', 'Тайский массаж', 'Traditional massage'),
          opt('Yoga & Retreats', 'Йога и ретриты', 'Yoga & retreats'),
          opt('Muay Thai & Fitness', 'Muay Thai и фитнес', 'Muay Thai & fitness'),
          opt('Ice Bath & Recovery', 'Ледяная ванна и восстановление', 'Ice bath & recovery'),
        ],
        filters: [
          { key: 'format', control: 'single', ru: 'Где', en: 'Where', options: [opt('venue', 'В студии', 'At venue'), opt('villa', 'У вас на вилле', 'At your villa')] },
          DURATION,
          { key: 'price', control: 'range', ru: 'Цена', en: 'Price', unit: 'USD', min: 0, max: 600 },
        ],
      },
    ],
  },

  // ───────────────────────── SERVICES ─────────────────────────
  {
    id: 'services',
    path: '/services',
    icon: 'ConciergeBell',
    title: { ru: 'Сервисы', en: 'Services' },
    description: { ru: 'Транспорт, визы и юристы, дом, личные услуги', en: 'Transport, visas & legal, home care, lifestyle' },
    nav: 'mega',
    legacyTab: 'services',
    filters: [{ key: 'where', control: 'location', ru: 'Район', en: 'Area' }, PRICE_SORT],
    children: [
      {
        slug: 'transport',
        icon: 'Car',
        title: { ru: 'Транспорт', en: 'Transport' },
        description: { ru: 'Авто и байки, водитель, трансферы, лодки', en: 'Cars & bikes, chauffeur, transfers, boats' },
        serviceGroups: ['auto_rental'],
        verticalIds: ['arrival_concierge'],
        cta: 'book',
        categories: [
          opt('Car & Motorbike Rental', 'Аренда авто и байка', 'Car & motorbike rental'),
          opt('Executive Transfers', 'Водитель и трансферы', 'Chauffeur & airport transfers'),
          opt('Boat & Yacht Transfers', 'Лодки и яхт-трансферы', 'Yacht / boat transfers'),
          opt('Airport Fast-Track', 'Fast Track', 'Airport fast track'),
        ],
        filters: [
          { key: 'date', control: 'daterange', ru: 'Даты', en: 'Dates' },
          { key: 'vehicle', control: 'chips', ru: 'Транспорт', en: 'Vehicle', options: [opt('car', 'Авто', 'Car'), opt('suv', 'Внедорожник', 'SUV'), opt('van', 'Минивэн', 'Van'), opt('bike', 'Байк', 'Motorbike')] },
          { key: 'delivery', control: 'toggle', ru: 'Доставка к вилле', en: 'Delivery to villa' },
        ],
      },
      {
        slug: 'legal-visa',
        icon: 'Scale',
        title: { ru: 'Визы и юристы', en: 'Legal & Visa' },
        description: { ru: 'Визы, LTR/Elite, компании, проверка сделок', en: 'Visas, LTR/Elite, company setup, due diligence' },
        serviceGroups: ['legal_tax'],
        verticalIds: ['business_services'],
        cta: 'enquire',
        categories: [
          opt('Visa & Legal Filing', 'Визы, LTR / Elite / DTV', 'Visas, LTR / Elite / DTV'),
          opt('Company Registration (Co. Ltd / PMA)', 'Регистрация компании', 'Company registration'),
          opt('Corporate Accounting & Tax', 'Налоги и бухгалтерия', 'Tax & accounting'),
        ],
        filters: [
          { key: 'urgency', control: 'single', ru: 'Срочность', en: 'Urgency', options: [opt('standard', 'Обычная', 'Standard'), opt('urgent', 'Срочно', 'Urgent')] },
          { key: 'lang', control: 'chips', ru: 'Язык', en: 'Language', options: [opt('ru', 'Русский', 'Russian'), opt('en', 'English', 'English')] },
        ],
      },
      {
        slug: 'home-care',
        icon: 'Wrench',
        title: { ru: 'Дом и быт', en: 'Home Care' },
        description: { ru: 'Уборка, бассейн и сад, кондиционеры, дезинсекция', en: 'Cleaning, pool & garden, AC & handyman, pest control' },
        serviceGroups: ['home_care'],
        verticalIds: ['property_care'],
        cta: 'order',
        categories: [
          opt('Deep Cleaning', 'Уборка', 'Cleaning'),
          opt('Pool & Garden', 'Бассейн и сад', 'Pool & garden'),
          opt('Engineering & AC Repair', 'Кондиционеры и мастер', 'AC & handyman'),
          opt('Pest Control', 'Дезинсекция', 'Pest control'),
        ],
        filters: [
          { key: 'recurring', control: 'single', ru: 'Периодичность', en: 'Frequency', options: [opt('once', 'Разово', 'One-off'), opt('weekly', 'Раз в неделю', 'Weekly'), opt('monthly', 'Ежемесячно', 'Monthly')] },
          { key: 'where', control: 'location', ru: 'Район', en: 'Area' },
        ],
      },
      {
        slug: 'lifestyle',
        icon: 'HeartPulse',
        title: { ru: 'Личные услуги', en: 'Lifestyle' },
        description: { ru: 'Клиники, красота на дому, тренеры, няни', en: 'Clinics, at-home beauty, trainers, nannies' },
        serviceGroups: ['lifestyle'],
        verticalIds: ['lifestyle_services'], // NEW seed vertical (Step 5); today: tutor/household/nanny cards in 'situations'
        cta: 'order',
        categories: [
          opt('Clinics & Dentistry', 'Клиники и стоматология', 'Clinics & dentistry'),
          opt('At-Home Massage & Beauty', 'Массаж и красота на дому', 'At-home massage & beauty'),
          opt('Personal Trainers', 'Тренеры', 'Trainers'),
          opt('Nannies & Pet Care', 'Няни и уход за питомцами', 'Nannies & pet care'),
        ],
        filters: [
          { key: 'format', control: 'single', ru: 'Где', en: 'Where', options: [opt('home', 'У вас', 'At home'), opt('venue', 'В студии / клинике', 'At venue')] },
          { key: 'lang', control: 'chips', ru: 'Язык', en: 'Language', options: [opt('ru', 'Русский', 'Russian'), opt('en', 'English', 'English')] },
        ],
      },
    ],
  },
];

/**
 * Non-vertical destinations that stay in the product but leave the TOP nav:
 * - `situations` (Expat Life) becomes a guided overlay: entry points from Home,
 *   footer, profile menu and as contextual "Нужна помощь?" blocks on Services.
 * - `relocation` stays a footer/profile entry (RelocationHub), linked from Rentals long-term.
 */
export const SECONDARY_DESTINATIONS = [
  { id: 'situations', path: '/help', legacyTab: 'situations', title: { ru: 'Особые ситуации', en: 'Expat Life' }, placement: ['home', 'footer', 'services-hub'] },
  { id: 'relocation', path: '/relocation', legacyTab: 'relocation', title: { ru: 'Переезд', en: 'Relocation' }, placement: ['footer', 'profile', 'rentals-long-term'] },
] as const;

// ───────────────────────── helpers ─────────────────────────

export const getVertical = (id: VerticalId) => VERTICALS.find((v) => v.id === id);

export const getSubMarketplace = (vertical: VerticalId, slug: string) =>
  getVertical(vertical)?.children.find((c) => c.slug === slug);

export const subPath = (v: Vertical, c: SubMarketplace) => `${v.path}/${c.slug}`;

/** Every URL the nav can produce — used by a test to prove menu↔route sync. */
export const allNavPaths = (): string[] =>
  VERTICALS.flatMap((v) => [v.path, ...v.children.map((c) => subPath(v, c))]);

/** Old query-string URLs → canonical path (for redirects and prerender). */
export const LEGACY_REDIRECTS: Record<string, string> = {
  'tab=stays': '/rentals',
  'tab=investments': '/real-estate',
  'tab=experiences': '/experiences',
  'tab=services': '/services',
  'tab=experiences&exp=sea_programs': '/experiences/yachts-fishing',
  'tab=experiences&exp=shows_events': '/experiences/events',
  'tab=experiences&exp=food_culture': '/experiences/gastronomy',
  'tab=experiences&exp=wellness_nature': '/experiences/wellness',
  'tab=services&svc=group:auto_rental': '/services/transport',
  'tab=services&svc=group:legal_tax': '/services/legal-visa',
  'tab=services&svc=group:business': '/services/legal-visa',
  'tab=services&svc=group:lifestyle': '/services/lifestyle',
  'tab=services&svc=group:home_care': '/services/home-care',
  'tab=situations': '/help',
  'tab=relocation': '/relocation',
};
