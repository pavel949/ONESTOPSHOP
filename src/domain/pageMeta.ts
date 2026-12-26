import { aboutCopy, type AboutId } from './about';
import {marketNames, salesName} from './marketCopy';
import type { AppLang } from '../i18n';

export type MetaTab =
  | 'about' | 'home' | 'stays' | 'experiences' | 'services' | 'situations' | 'sos' | 'relocation' | 'trip'
  | 'investments' | 'become-partner' | 'consoles' | 'crm-profile' | 'destination-config' | 'drive';

const SITE = 'myUNO';

/** Design-and-voice §12 item 21: "Страница · Место | myUNO". A [page, place] pair names the page and the place; a string is a page-only title. */
type TitleEntry = [string, string];
function titleOf(ruTitle: TitleEntry, enTitle: string | undefined, place: string, lang: AppLang) {
  return lang === 'ru' ? `${ruTitle[0]} · ${place} | ${SITE}` : `${enTitle ?? ruTitle[1]} · ${place} | ${SITE}`;
}

/** What a visitor finds on each public page: search engines show it under the title, so no two sections share a text. */
const sections: Record<string, [string, string]> = {
  home: ['Жильё, яхты, сервисы, визы и помощь на месте. Проверьте условия и доступность перед заказом.', 'Stays, yachts, services, visas and on-the-ground help. Check terms and availability before booking.'],
  stays: ['Виллы и апартаменты на несколько дней или месяцев. Фото, районы и запрос дат без регистрации.', 'Villas and apartments for days or months. Photos, districts and date requests with no sign-up.'],
  rentals: ['Аренда вилл и апартаментов посуточно. Выберите район и даты, команда подтвердит цену и наличие.', 'Villas and apartments by the night. Pick a district and dates; our team confirms price and availability.'],
  monthly: ['Аренда жилья на месяц и дольше: квартиры и виллы, условия, депозит и заселение.', 'Homes to rent by the month: apartments and villas, terms, deposits and move-in.'],
  experiences: ['Афиша событий, экскурсии, яхты, рестораны, шоу и спа. Запросите дату и условия у команды на месте.', 'Events, tours, yachts, restaurants, shows and spa. Ask our local team for dates and terms.'],
  events: ['Афиша событий: концерты, маркеты, вечеринки и встречи сегодня, завтра и в выходные. Подберите дату и район.', 'Island events calendar: concerts, markets, parties and gatherings today, tomorrow and this weekend by date.'],
  yachts: ['Аренда яхт, катамаранов и катеров с капитаном. Маршруты, вместимость и запрос даты.', 'Yachts, catamarans and speedboats with a captain. Routes, capacity and date requests.'],
  tours: ['Экскурсии на острова и по природе: программы, что взять с собой и запрос даты.', 'Island and nature tours: programmes, what to bring and date requests.'],
  restaurants: ['Рестораны, гастрономия и пляжные клубы: кухня, районы, фото и запрос столика.', 'Restaurants, dining and beach clubs: cuisine, districts, photos and table requests.'],
  shows: ['Шоу, билеты и вечерние программы. Уточните дату и места до поездки.', 'Shows, tickets and evening programmes. Check the date and seats before you go.'],
  family: ['Семейный досуг: парки, прогулки, экскурсии и шоу, куда удобно с детьми. Уточните возраст и дату у команды.', 'Family leisure: parks, trips, tours and shows that suit children. Check ages and dates with our local team.'],
  sports: ['Спорт и активный отдых: гольф, дайвинг, сёрфинг и занятия на воде. Запрос времени у команды на месте.', 'Sports and active time: golf, diving, surfing and water activities. Request your time with our local team.'],
  wellness: ['Спа на вилле и в салонах, массаж, оздоровление и спокойный отдых. Запрос времени у команды на месте.', 'In-villa and studio spa, massage, wellness sessions and quiet rest. Request your time with our local team.'],
  attractions: ['Развлечения и достопримечательности: парки, смотровые площадки и места, которые стоит увидеть.', 'Attractions and sights: parks, viewpoints and places worth seeing. Ask our local team for tickets and times.'],
  services: ['Трансферы, аренда авто, визы, уборка, юристы и цветы. Одна заявка, ответ в WhatsApp.', 'Transfers, car hire, visas, cleaning, legal help and flowers. One request, a reply on WhatsApp.'],
  'car-rental': ['Аренда авто и байков: классы машин, документы, депозит и подача к отелю.', 'Car and bike hire: vehicle classes, documents, deposits and hotel delivery.'],
  'fast-track': ['Сопровождение в аэропорту и быстрый проход: что входит и как заказать к рейсу.', 'Airport assistance and fast track: what is included and how to book for your flight.'],
  flowers: ['Букеты и корзины с доставкой в отель или на виллу. Фото, состав и запрос цены.', 'Bouquets and baskets delivered to a hotel or villa. Photos, contents and price requests.'],
  legal: ['Юристы для сделок с недвижимостью, договоров и бизнеса. Опишите задачу и получите ответ.', 'Lawyers for property deals, contracts and business. Describe the task and get a reply.'],
  visas: ['Визы и продление пребывания: какие документы нужны и кто поможет их подать.', 'Visas and extensions of stay: which documents you need and who can help you file them.'],
  cleaning: ['Уборка квартир и вилл: разовая, регулярная и генеральная. Выберите дату и площадь.', 'Apartment and villa cleaning: one-off, regular and deep. Choose a date and size.'],
  transfers: ['Трансфер из аэропорта и по острову. Класс машины, маршрут и предварительный расчёт.', 'Airport and island transfers. Vehicle class, route and an estimated fare.'],
  situations: ['Что делать, если нужен врач, виза, школа, няня или переезд. Шаги, гиды и помощь команды.', 'What to do when you need a doctor, a visa, a school, a nanny or a move. Steps, guides and help from our team.'],
  sos: ['Экстренные номера, больницы, полиция и посольства. Что сделать в первые минуты.', 'Emergency numbers, hospitals, police and embassies. What to do in the first minutes.'],
  relocation: ['Личный план поездки или переезда: дела по порядку и нужные гиды.', 'Your plan for a trip or a move: tasks in order and the guides you need.'],
  investments: ['Квартиры и виллы на продажу: новостройки и вторичное жильё, цены, планировки и порядок сделки.', 'Apartments and villas for sale: new builds and resale, prices, floor plans and how a purchase works.'],
  'new-developments': ['Новостройки от застройщиков: планировки, прайс, сроки сдачи и график платежей.', 'New builds from developers: floor plans, price lists, completion dates and payment schedules.'],
  resale: ['Готовые квартиры на вторичном рынке: цена, площадь, этаж и форма владения.', 'Ready apartments on the secondary market: price, area, floor and form of ownership.'],
  projects: ['Все жилые комплексы на карте районов: фото, удобства, аренда и продажа.', 'All residential projects by district: photos, amenities, rentals and sales.'],
  developers: ['Застройщики и их проекты: что построено, что строится и что продаётся.', 'Developers and their projects: what is built, under construction and for sale.'],
  'become-partner': ['Разместите жильё, услугу или экскурсию. Расскажем об условиях и поможем с карточкой.', 'List a home, a service or a tour. We explain the terms and help with your listing.'],
};

/** Browser-tab title and description, in the language of the interface and named like the menu item. */
export function pageMeta(
  tab: MetaTab,
  lang: AppLang,
  place: string,
  country: string,
  projectTitle?: string,
  aboutId: AboutId = 'about',
  situation?: string,
  niche?: string
): { title: string; description: string } {
  if (tab === 'about') {
    const { title, description } = aboutCopy[lang][aboutId];
    return { title, description };
  }
  const ru = lang === 'ru';
  if (projectTitle && (tab === 'stays' || tab === 'investments')) {
    return {
      title: `${projectTitle} · ${ru ? 'жилой комплекс' : 'residential project'} · ${place} | ${SITE}`,
      description: ru
        ? `${projectTitle}: статус стройки, планировки, наличие квартир и связь с командой. ${place}, ${country}.`
        : `${projectTitle}: build status, floor plans, availability and direct contact with our team. ${place}, ${country}.`,
    };
  }
  if (situation && tab === 'situations')
    return {
      title: `${situation} · ${place} | ${SITE}`,
      description: ru
        ? `${situation}: что сделать, какие гиды прочитать и кто поможет. ${place}, ${country}.`
        : `${situation}: what to do, which guides to read and who can help. ${place}, ${country}.`,
    };
  // [page title, place prefix in English]; the place name is appended after "·".
  const titles: Record<Exclude<MetaTab, 'about'>, [TitleEntry, string?]> = {
    home: [['Аренда, впечатления и услуги', 'Rent, experiences and services']],
    stays: [[marketNames.stays.ru, marketNames.stays.en]],
    experiences: [[marketNames.experiences.ru, marketNames.experiences.en]],
    services: [[marketNames.services.ru, marketNames.services.en]],
    situations: [[marketNames.situations.ru, marketNames.situations.en]],
    sos: [['Экстренная помощь', 'Emergency help']],
    relocation: [['Мой план', 'My plan'], ''],
    trip: [['План поездки', 'Trip plan'], ''],
    investments: [[salesName.ru, salesName.en]],
    'become-partner': [['Стать партнёром', 'Become a partner'], ''],
    consoles: [['Кабинет партнёра', 'Partner console']],
    'crm-profile': [['Мой кабинет', 'My hub'], ''],
    'destination-config': [['Настройки направления', 'Destination settings']],
    drive: [['Google Диск — документы', 'Google Drive — files'], ''],
  };
  const [entry, pageOnly] = titles[tab];
  const title = pageOnly === '' ? `${lang === 'ru' ? entry[0] : entry[1]} | ${SITE}` : titleOf(entry, entry[1], place, lang);
  return {
    title,
    description: `${(sections[niche ?? ''] ?? sections[tab] ?? sections.home)[ru ? 0 : 1]} ${place}, ${country}.`,
  };
}
