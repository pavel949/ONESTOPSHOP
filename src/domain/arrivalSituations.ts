import type { LifeSituationCategoryId, SituationUrgency } from '../types';

type Copy = readonly [string, string];
type Link =
  | {tab: 'stays'; staysDealIntent: 'rent_short'}
  | {tab: 'services'; serviceFilter: 'auto_rental' | 'transfer' | 'fast_track' | 'visa'};

function situation(id: string, title: Copy, problem: Copy, details: Copy[], link?: Link, price: Copy = ['По запросу', 'On request']) {
  const urgent = id === 'sit_entry_help';
  const category: LifeSituationCategoryId = urgent ? 'emergency_24_7' : 'arrival_everyday';
  const urgency: SituationUrgency = urgent ? 'urgent' : 'planned';
  return {
    id, category, urgency,
    titleRu: title[0], titleEn: title[1], problemRu: problem[0], problemEn: problem[1],
    deliverablesRu: details.map(d => d[0]), deliverablesEn: details.map(d => d[1]),
    responseTimeRu: urgent ? 'При наличии специалиста' : 'До поездки',
    responseTimeEn: urgent ? 'Subject to availability' : 'Before you travel',
    priceGuideRu: price[0], priceGuideEn: price[1],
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
  situation('sit_arrival_fasttrack', ['Fast Track: встреча и сопровождение в аэропорту', 'Fast Track: airport meet and assist'],
    ['Встретим у выхода из самолёта и проводим через терминал до водителя. Если для вас доступна приоритетная линия, проводим к ней. Сопровождение не влияет на решение о въезде.',
      'We meet you at the aircraft exit and escort you through the terminal to your driver. If a priority lane is available to you, we take you to it. The escort does not affect admission decisions.'], [
      ['Стоимость и условия до прилёта', 'Price and terms before you land'],
      ['Место встречи и сопровождение в терминале', 'Meeting point and terminal assistance']
    ], {tab:'services', serviceFilter:'fast_track'}),
  situation('sit_entry_advice', ['Консультация по въезду до поездки', 'Entry consultation before you fly'],
    ['Много штампов, были бордер-раны, раньше отказывали во въезде или летите без обратного билета? Свяжитесь с нами до вылета: оценим риски и подскажем, как подготовиться. Предоплату не берём. Решение о въезде принимает только иммиграционная служба.',
      'Many stamps, recent border runs, an earlier refusal or no onward ticket? Contact us before you fly: we assess the risks and help you prepare. No prepayment. Only Thai Immigration decides on admission.'], [
      ['Разбор вашей ситуации и рисков по телефону', 'Phone review of your situation and risks'],
      ['Что подготовить: обратный билет, бронь, деньги на поездку, карта прибытия TDAC', 'What to prepare: onward ticket, booking, travel funds, TDAC arrival card'],
      ['Без предоплаты и без гарантии въезда', 'No prepayment and no guarantee of entry']
    ], {tab:'services', serviceFilter:'fast_track'}, ['От 5 000 ฿ на человека', 'From ฿5,000 per person']),
  situation('sit_first_day', ['Первый день на отдыхе', 'First day on holiday'],
    ['Нужны eSIM, продукты к заезду или детская кроватка? Соберите пожелания в одной заявке.',
      'Need an eSIM, groceries or a cot? Send your arrival preferences together.'], [
      ['Связь, покупки и детские принадлежности', 'Connectivity, essentials and baby supplies'],
      ['Согласование доставки с хозяином жилья', 'Delivery arrangements with your host']
    ]),
  situation('sit_entry_help', ['Я на границе, нужна помощь', 'I need help at the border'],
    ['Задержали на паспортном контроле или говорят об отказе во въезде? Позвоните нам, и мы постараемся помочь сориентироваться. Говорите спокойно и вежливо, спросите у сотрудника причину и порядок действий. Решение принимает иммиграционная служба.',
      'Held at immigration or told you may be refused entry? Call us and we will try to help you find your way. Stay calm and polite, and ask the officer for the reason and the procedure. Immigration authorities decide on admission.'], [
      ['Уточните у сотрудника причину и доступные официальные процедуры', 'Ask the officer about the reason and available official procedures'],
      ['Не отправляйте паспорт или историю поездок в чат', 'Do not send passport or travel history in chat']
    ])
];

export function matchesSituation(text: string, query: string) {
  const tokens = (s: string) => s.toLowerCase().replaceAll('ё','е').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const content = tokens(text).join('');
  return tokens(query).every(term => content.includes(term));
}
