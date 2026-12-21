import { marketLabel } from '../domain/marketCopy';
import type { SupplyLane } from '../domain/supplyIntent';

// Use the same prompts in the preparation list and the editable outline.
export function partnerLanes(t: (ru: string, en: string) => string) {
  const terms = t('Цена, валюта и условия отмены', 'Price, currency and cancellation terms');
  const extras = t('Что входит в цену и за что доплачивают', 'Inclusions and extra charges');
  const coverage = t('Районы и часы работы', 'Service areas and opening hours');
  const schedule = t('Расписание и длительность', 'Schedule and duration');
  const languages = t('Языки и время ответа', 'Languages and response time');
  const vehicles = [
    t('Модели и места выдачи', 'Models and pickup points'),
    t('Суточные тарифы, залог и страховка', 'Daily rates, deposit and insurance'),
    t('Требования к водителю и правам', 'Driver and licence requirements'),
  ];
  return {
    stays: {
      title: marketLabel(t,'stays'),
      prompts: [t('Комплекс, объект и вместимость', 'Property, unit and guest capacity'),
        t('Минимальный срок, тарифы и залог', 'Minimum stay, rates and deposit'),
        t('Как обновляете доступность', 'How you update availability')],
    },
    managed: {
      title: t('Управляющая компания', 'Property management company'),
      prompts: [t('Комплексы и число объектов', 'Properties and number of units'),
        t('Полномочия без личных данных собственников', 'Management authority without owner personal data'),
        t('Кто обновляет тарифы и подтверждает даты', 'Who updates prices and confirms dates')],
    },
    sales: {
      title: t('Продажа от собственника или брокера', 'Owners and brokers selling property'),
      prompts: [t('Проект, объект и ваши полномочия', 'Project, unit and authority to sell'),
        t('Вторичный рынок или переуступка в новостройке', 'Resale or assignment in a development'),
        t('Форма владения, цена и валюта', 'Tenure, asking price and currency')],
    },
    developer: {
      title: t('Застройщик', 'Property developer'),
      prompts: [t('Проект, район и застройщик', 'Project, location and developer'),
        t('Стадия строительства и срок сдачи', 'Construction stage and handover date'),
        t('Типы квартир, стартовые цены и форма владения', 'Unit types, starting prices and tenure')],
    },
    experiences: {
      title: marketLabel(t,'experiences'),
      prompts: [t('Программа и место встречи', 'Activity and meeting point'), schedule,
        t('Размер группы и цена за гостя или группу', 'Group size and price per person or group')],
    },
    tours: {
      title: t('Экскурсии', 'Tours'),
      prompts: [t('Маршрут, трансфер и языки гида', 'Route, transfers and guide languages'), schedule,
        t('Возрастные ограничения и тарифы', 'Age limits and rates')],
    },
    yachts: {
      title: t('Яхты и катамараны', 'Yachts and catamarans'),
      prompts: [t('Судно, вместимость и причал', 'Boat, capacity and pier'),
        t('Маршруты, экипаж и топливо', 'Routes, crew and fuel'), terms],
    },
    restaurants: {
      title: t('Рестораны', 'Restaurants'),
      prompts: [t('Название, район и кухня', 'Restaurant, area and cuisine'),
        t('Время бронирования и размер группы', 'Reservation times and party sizes'),
        t('Бюджет на гостя и депозит', 'Spend per guest and deposit')],
    },
    events: {
      title: t('Мероприятия и шоу', 'Events and shows'),
      prompts: [t('Площадка, даты и время', 'Venue, dates and times'),
        t('Типы билетов и возрастные ограничения', 'Ticket types and age limits'), terms],
    },
    wellness: {
      title: t('Спа и оздоровление', 'Spa and wellness'),
      prompts: [t('Процедуры и место проведения', 'Treatments and venue'), schedule, terms],
    },
    services: {
      title: marketLabel(t,'services'),
      prompts: [t('Услуга, длительность и цена', 'Service, duration and price'), coverage, extras],
    },
    cars: { title: t('Аренда автомобилей', 'Car rental'), prompts: vehicles },
    bikes: { title: t('Аренда байков', 'Motorbike rental'), prompts: vehicles },
    flowers: {
      title: t('Цветы и подарки', 'Flowers and gifts'),
      prompts: [t('Ассортимент, размеры и цены', 'Products, sizes and prices'), coverage,
        t('Стоимость доставки и срок заказа', 'Delivery fees and lead time')],
    },
    transfers: {
      title: t('Трансферы', 'Transfers'),
      prompts: [t('Маршруты, машины и вместимость', 'Routes, vehicles and capacity'),
        t('Тарифы и ночные доплаты', 'Fares and night surcharges'), extras],
    },
    assistance: {
      title: t('Специалисты по особенным ситуациям', 'Special situations professionals'),
      prompts: [t('Специализация и квалификация без данных клиентов', 'Speciality and qualifications without client details'),
        languages, t('Районы выезда и стоимость консультации', 'Coverage and consultation fees')],
    },
  } satisfies Record<SupplyLane, {title: string, prompts: string[]}>;
}
