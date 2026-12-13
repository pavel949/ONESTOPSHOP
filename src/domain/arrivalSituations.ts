import type { LifeSituationCategoryId, SituationUrgency } from '../types';

type Copy = readonly [string, string];
type Link =
  | {tab: 'stays'; staysDealIntent: 'rent_short'}
  | {tab: 'services'; serviceFilter: 'auto_rental' | 'transfer' | 'fast_track' | 'visa'};

function situation(id: string, title: Copy, problem: Copy, details: Copy[], link?: Link) {
  const urgent = id === 'sit_entry_help';
  const category: LifeSituationCategoryId = urgent ? 'emergency_24_7' : 'arrival_everyday';
  const urgency: SituationUrgency = urgent ? 'urgent' : 'planned';
  return {
    id, category, urgency,
    titleRu: title[0], titleEn: title[1], problemRu: problem[0], problemEn: problem[1],
    deliverablesRu: details.map(d => d[0]), deliverablesEn: details.map(d => d[1]),
    responseTimeRu: urgent ? 'При наличии специалиста' : 'До поездки',
    responseTimeEn: urgent ? 'Subject to availability' : 'Before you travel',
    priceGuideRu: 'По запросу', priceGuideEn: 'On request',
    actionType: 'enquiry' as const,
    linkedMarketplace: link && {
      ...link,
      labelRu: link.tab === 'stays' ? 'Найти жильё' : 'Смотреть услуги',
      labelEn: link.tab === 'stays' ? 'Find a stay' : 'Browse services'
    }
  };
}

export const arrivalSituations = [
  situation('sit_vacation_stay', ['Аренда жилья на отпуск', 'Vacation rentals'],
    ['Подберите виллу или квартиру с учётом дат, числа гостей и времени прилёта.',
      'Choose a villa or apartment for your dates, party size and arrival time.'], [
      ['Район, бюджет и расстояние до пляжа', 'Area, budget and walking distance to the beach'],
      ['Залог, условия отмены и поздний заезд', 'Deposit, cancellation terms and late check-in']
    ], {tab:'stays', staysDealIntent:'rent_short'}),
  situation('sit_vacation_car', ['Аренда авто к прилёту', 'Car rental on arrival'],
    ['Сравните прокат машин с получением в аэропорту или у отеля.',
      'Compare pickup options at the airport or hotel.'], [
      ['Вместимость, багаж и детское кресло', 'Seats, luggage and child seat'],
      ['Требования к правам, страховка и депозит', 'Licence requirements, insurance and deposit']
    ], {tab:'services', serviceFilter:'auto_rental'}),
  situation('sit_airport_transfer', ['Трансфер из аэропорта', 'Airport transfer'],
    ['Уточните место встречи с водителем и условия ожидания при задержке рейса.',
      'Check your meeting point and waiting policy for flight delays.'], [
      ['Время рейса и адрес назначения', 'Flight time and drop-off location'],
      ['Машина или минивэн под число гостей и багаж', 'Car or minivan for your group and luggage']
    ], {tab:'services', serviceFilter:'transfer'}),
  situation('sit_arrival_fasttrack', ['Официальный Fast Track в аэропорту', 'Official airport Fast Track'],
    ['Уточним, есть ли у аэропорта приоритетная линия и кому она доступна. Очерёдность обслуживания не влияет на решение о въезде.',
      'Check whether the airport offers a priority lane and who qualifies. Priority service does not affect admission decisions.'], [
      ['Условия официального оператора и стоимость', 'Official operator terms and price'],
      ['Место встречи и сопровождение в терминале', 'Meeting point and terminal assistance']
    ], {tab:'services', serviceFilter:'fast_track'}),
  situation('sit_entry_advice', ['Консультация по въезду после частых поездок', 'Entry advice for frequent travellers'],
    ['Планируете въезд после бордер-рана или в паспорте много штампов? Обсудите требования с миграционным юристом. Допуск решает только пограничная служба.',
      'Many stamps or a recent border run? Ask an immigration lawyer about entry requirements. Only border authorities decide on admission.'], [
      ['Проверка официальных требований и список документов', 'Official requirements and document checklist'],
      ['Вопросы юристу до покупки билетов, без гарантии въезда', 'Questions for counsel before booking, with no guarantee of admission']
    ], {tab:'services', serviceFilter:'visa'}),
  situation('sit_first_day', ['Первый день на отдыхе', 'First day on holiday'],
    ['Нужны eSIM, продукты к заезду или детская кроватка? Соберите пожелания в одной заявке.',
      'Need an eSIM, groceries or a cot? Send your arrival preferences together.'], [
      ['Связь, покупки и детские принадлежности', 'Connectivity, essentials and baby supplies'],
      ['Согласование доставки с хозяином жилья', 'Delivery arrangements with your host']
    ]),
  situation('sit_entry_help', ['Я на границе, нужна помощь', 'I need help at the border'],
    ['Задержали на паспортном контроле или отказали во въезде? Можно запросить переводчика или контакт юриста. Решение принимает миграционная служба.',
      'Delayed at immigration or denied entry? Request an interpreter or a lawyer’s contact. Immigration authorities decide on admission.'], [
      ['Уточните у сотрудника причину и доступные официальные процедуры', 'Ask the officer about the reason and available official procedures'],
      ['Не отправляйте паспорт или историю поездок в чат', 'Do not send passport or travel history in chat']
    ])
];

export function matchesSituation(text: string, query: string) {
  const tokens = (s: string) => s.toLowerCase().replaceAll('ё','е').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const content = tokens(text).join('');
  return tokens(query).every(term => content.includes(term));
}
