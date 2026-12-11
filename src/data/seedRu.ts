/**
 * Russian text for the demo catalog. Real listings carry their own *Ru fields (entered in the
 * admin); until they do the interface falls back to the original text. Keyed by listing id.
 */
export interface SeedRuText {
  name?: string;
  title?: string;
  specs?: string;
  description?: string;
  highlights?: string[];
}

export const SEED_RU: Record<string, SeedRuText> = {
  prov_1: { name: 'Phuket Legal Counsel & Partners', description: 'Юридическая проверка недвижимости для иностранцев, зарегистрированная аренда на 30 лет, двуязычная экспертиза договоров.' },
  prov_2: { name: 'Siam Visa & Immigration Services', description: 'Оформление виз DTV, LTR, Family Non-O и Retirement O-A под ключ.' },
  prov_3: { name: 'Elite Cleaners Phuket', description: 'Генеральная уборка, смена белья, уход за бассейном и садом на виллах.' },
  prov_fasttrack_phuket: { name: 'HKT Airport VIP Fast-Track & Buggy', description: 'Приоритетный проход иммиграционного контроля в аэропорту Пхукета: встреча у трапа и сопровождение с багажом.' },
  prov_transfer_phuket: { name: 'Andaman Chauffeur & Alphard Transfers', description: 'Трансферы из аэропорта на виллу на Toyota Alphard и Mercedes V-Class: отслеживание рейса, водитель говорит по-английски.' },
  prov_household_phuket: { name: 'VillaCare Everyday Concierge & Chef', description: 'Уборка по запросу, чистка кондиционеров, стирка, личный повар тайской и международной кухни, помощь в подборе няни.' },
  prov_bal_1: { name: 'Bali Legal & PMA Associates', description: 'Нотариальная аренда Hak Sewa, регистрация компаний PMA, проверка земли в Чангу.' },
  prov_bal_fasttrack: { name: 'Ngurah Rai DPS VIP Fast-Track & Driver', description: 'Без очередей в аэропорту Бали: сопровождение на таможне, помощь с VOA и трансфер на внедорожнике в Чангу, Убуд или Улувату.' },
  prov_cm_1: { name: 'Lanna Law & Visa Associates', description: 'Подача на DTV, регистрация TM30, двуязычная проверка договоров аренды в Чиангмае.' },
  prov_cm_transfer: { name: 'CNX Executive Airport Transfer & Care', description: 'Трансфер из аэропорта в Нимман или Мэ-Рим, еженедельная уборка квартиры и смена белья.' },
  prov_business_phuket: { name: 'Andaman Corporate, BOI & Work Permit Desk', description: 'Регистрация Thai Co. Ltd. и BOI, корпоративный мультивалютный счёт, отчётность в DBD, пакеты рабочего разрешения Non-B.' },
  prov_tax_phuket: { name: 'Siam Cross-Border Tax & Accounting Advisory', description: 'Налоговое резидентство в Таиланде (PND 90/91), правила ввоза доходов, структуры по соглашениям об избежании двойного налогообложения, ежемесячный аудит.' },
  prov_business_bali: { name: 'Nusantara PT PMA & Investor KITAS Desk', description: 'Регистрация PT PMA под ключ, лицензия OSS NIB, Investor KITAS, ежемесячная налоговая отчётность в Индонезии.' },

  ch_yacht_1: { title: 'Azimut 68 Flybridge — частная моторная яхта', specs: '68 футов · капитан и 3 человека экипажа · маршрут Пхи-Пхи / Пханг-Нга', description: 'Аренда моторной яхты на день или несколько дней от марины Ао По с капитаном, стюардессой, морскими скутерами, тендером и гастрономическим меню.' },
  ch_car_1: { title: 'Range Rover Autobiography, водитель по желанию', specs: 'Плагин-гибрид · полная страховка · доставка на виллу', description: 'Доставим в аэропорт Пхукета или на виллу в Бангтао/Лагуне. Страховка премиум-класса, двуязычный водитель по желанию.' },
  ch_car_2: { title: 'Mercedes-Benz V-Class Executive', specs: 'Капитанские кресла · Wi-Fi · детские кресла по запросу', description: 'Просторный минивэн для семьи и деловых поездок: школа, гольф, поездки по острову.' },
  ch_yacht_bal_1: { title: 'Парусный катамаран Lagoon 62 фута', specs: '62 фута · 4 каюты · Нуса-Пенида и Комодо', description: 'Катамаран с экипажем из порта Беноа до Нуса-Пениды, Лембонгана или в многодневную экспедицию на Комодо.' },
  ch_car_bal_1: { title: 'Hyundai Ioniq 5 и Toyota Alphard', specs: 'Электро / гибрид · международные права принимаются', description: 'Доставка на виллу в Чангу, Семиньяке и Улувату с полной страховкой.' },
  ch_car_cm_1: { title: 'BMW X5 M-Sport для поездок на север', specs: 'Полный привод · горный пакет · страховка включена', description: 'Внедорожник для Чиангмая, Мэ-Рим и гор Чианграя, выдача прямо в аэропорту.' },

  off_sea_catamaran_phuket: { title: 'Частный катамаран 55 футов: Пхи-Пхи и Кхай', description: 'Без толпы скоростных катеров: эксклюзивный катамаран и маршрут по островам, который составляет наша морская команда.', highlights: ['Капитан и 2 человека экипажа', 'Снорклинг и сапборды', 'Обед с тайскими морепродуктами', 'Трансфер из отеля'] },
  off_sea_yacht_phuket: { title: 'Закат в заливе Пханг-Нга на яхте', description: 'Прогулка на моторной яхте среди известняковых скал с канапе от шеф-повара и стоянкой на «золотом часе».', highlights: ['Палуба с джакузи', '2 морских скутера и тендер', 'Круиз на закате с шампанским', 'Хостес на борту'] },
  off_show_carnival_phuket: { title: 'VIP-билеты в королевскую ложу: Siam Niramit и Carnival Magic', description: 'Приоритетные места на главных шоу Пхукета с трансфером от виллы и обратно.', highlights: ['Лучшие места в центре', 'Ужин-буфет по желанию', 'Встреча водителем', 'Мгновенный электронный билет'] },
  off_food_chef_phuket: { title: 'Дегустационный ужин от шефа на вилле, с сомелье', description: 'Наша кулинарная команда закупает свежие продукты утром и готовит ужин из 5 блюд прямо на кухне вашей виллы.', highlights: ['Меню из 5 блюд под вас', 'Свежий андаманский лобстер и улов', 'Сервировка и уборка', 'Детское меню'] },
  off_wellness_villa_phuket: { title: 'Спа в четыре руки и ледяная ванна на вилле', description: 'Спа-ритуал пятизвёздочного уровня у вас на вилле, мастера проверены нашим wellness-координатором.', highlights: ['Два сертифицированных мастера', 'Переносная холодная купель', 'Органические эфирные масла', 'Выезд в тот же день'] },
  off_nature_golf_phuket: { title: 'Гольф Blue Canyon и Laguna: VIP-время и кедди', description: 'Гарантированное время старта на чемпионских полях, приоритетная регистрация и трансфер с водителем.', highlights: ['Подтверждённое утреннее время', 'Личный кедди и карт', 'Аренда клюшек Callaway', 'Трансфер Alphard туда и обратно'] },
  off_care_clean_phuket: { title: 'Генеральная уборка виллы по стандартам отеля и стерилизация белья', description: 'Выполняют штатные супервайзеры по уборке на Пхукете, с проверкой по чек-листам гостиничного уровня.', highlights: ['Штатная команда', 'Паровая обработка матрасов', 'Фотоотчёт после уборки', 'Безопасные для природы средства'] },
  off_care_repair_phuket: { title: 'Инженерия виллы: промывка кондиционеров, сантехника, электрика', description: 'Быстрый техобслуживание: от кондиционеров и замены насосов до ремонта умных замков и подогрева бассейна.', highlights: ['Лицензированные тайские инженеры', 'Диагностика насосов и инверторов', 'Гарантия на ремонт 90 дней', 'Срочный выезд в тот же день'] },
  off_care_pest_phuket: { title: 'Защита от вредителей и термитов, безопасная для детей и животных', description: 'Точечная обработка вилл и квартир от термитов, муравьёв и комаров.', highlights: ['Барьер от термитов', 'Обработка от комаров', 'Гель без запаха внутри дома', 'Лицензированная бригада'] },
  off_care_turnkey_phuket: { title: 'Ежемесячный уход за домом для владельцев (бассейн, сад, осмотры)', description: 'Комплексный уход за виллой или квартирой для владельцев, которые живут в другой стране.', highlights: ['Химия бассейна дважды в неделю', 'Ежемесячная сверка коммунальных и взносов', 'Профилактика кондиционеров', 'Фотоотчёт для владельца'] },
  off_concierge_fasttrack_phuket: { title: 'VIP Fast-Track в аэропорту HKT и сопровождение с багажом', description: 'Прилёт или вылет без очередей в аэропорту Пхукета: вас встречают сотрудники нашей консьерж-службы.', highlights: ['Без 90-минутных очередей на иммиграции', 'Встреча с табличкой', 'Помощь с визой по прилёту', 'Проводим до водителя'] },
  off_concierge_transfer_phuket: { title: 'Трансфер на Toyota Alphard из аэропорта на виллу', description: 'Минивэн бизнес-класса по всему Пхукету, диспетчер на связи с координатором по заселению.', highlights: ['Отслеживание задержек рейса', 'Холодные полотенца и быстрый Wi-Fi', 'Детские кресла бесплатно', 'Диспетчер на нескольких языках'] },
  off_sea_bali_penida: { title: 'Частная яхта: скаты манта и скалы Нуса-Пениды', description: 'Бухты Нуса-Пениды на частном судне, вне расписания общественных паромов.', highlights: ['Снорклинг со скатами манта', 'Обед в бич-клубе', 'Видео с GoPro', 'Личный капитан'] },
  off_wellness_ubud: { title: 'Дыхательные практики и восстановление в каньоне Убуда', description: 'Полдня восстановления с видом на долины Убуда.', highlights: ['Контрастная терапия с инструктором', 'Обед с травяными напитками', 'Трансфер от виллы'] },
  off_biz_company_phuket: { title: 'Регистрация Thai Co. Ltd. / BOI и корпоративный счёт', description: 'Регистрация компании на Пхукете под ключ: юридический адрес, структура акционеров, сопровождение при открытии счёта.', highlights: ['Регистрация в DBD и налоговый номер', 'Сопровождение в банке', 'Помощь с рабочим разрешением Non-B на год', 'Двуязычный юрист'] },
  off_biz_tax_phuket: { title: 'Годовое бухгалтерское и налоговое сопровождение: НДС и резидентство', description: 'Двуязычный бухгалтер и консультации по налоговому резидентству для удалённых основателей и инвесторов в недвижимость.', highlights: ['Ежемесячные PND и НДС', 'Проверка ввоза зарубежных доходов', 'Подготовка к годовому аудиту'] },
  off_biz_pma_bali: { title: 'Регистрация PT PMA на Бали и Investor KITAS', description: 'Компания PT PMA на Бали для гостиничного бизнеса и аренды вилл и резидентство Investor KITAS.', highlights: ['Нотариальный акт и решение Kemenkumham', 'Лицензия OSS NIB и NPWP', 'Право на Investor KITAS на 2 года'] },
};

/** Fills the *Ru fields of a seeded entry from SEED_RU; entries without a translation are returned as they are. */
export function withSeedRu<T extends { id: string }>(item: T): T {
  const ru = SEED_RU[item.id];
  if (!ru) return item;
  const out: Record<string, unknown> = { ...item };
  if (ru.name) out.nameRu = ru.name;
  if (ru.title) out.titleRu = ru.title;
  if (ru.specs) out.specsRu = ru.specs;
  if (ru.description) out.descriptionRu = ru.description;
  if (ru.highlights) out.highlightsRu = ru.highlights;
  return out as T;
}
