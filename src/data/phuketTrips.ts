// Public enquiry cards. Supplier records are imported separately in the admin directory.
function trip(key:string, photo:string, vertical:string, root:string, sub:string, price:number|null,
  ru:string, en:string, detailRu:string, detailEn:string, hours?:number) {
  return {id:'hkt_trip_'+key,photo,vertical,root,sub,price,ru,en,detailRu,detailEn,hours,
    image:undefined as string|undefined,hidden:false};
}
export const trips = [
  trip('sailing','p08','sea_programs','sea_programs','Sailing Catamarans',17900,
    'На катамаране к Коралловому острову','Private catamaran to Coral Island',
    'За катамаран с экипажем для 1–15 гостей. Выход с пирса Чалонг в 09:00, возвращение в 13:00. В высокий сезон тариф может достигать 21 900 ฿. Уточним сборы за высадку.',
    'Private crewed charter for 1–15 guests from Chalong Pier, 09:00–13:00. Peak rate 21,900 THB. Landing fees to be confirmed.',4),
  trip('canopy','c12','wellness_nature','nature','Ethical Sanctuaries',1900,
    'Наблюдение за слонами с подвесной тропы','Elephant canopy walk',
    'За гостя от 13 лет. За полтора часа вы посмотрите короткий фильм и пройдёте с гидом по настилам над лесом. Встреча в Паклоке. Трансфер по выбору.',
    'Per visitor aged 13+. A short film and a guided walk above the forest to watch rescued elephants. Meet in Paklok. Optional transfers.',1.5),
  trip('islands','c08','sea_programs','islands','Island Excursions',3900,
    'Пхи-Пхи, бухта Майя и остров Бамбу','Phi Phi, Maya Bay and Bamboo Island',
    'За взрослого, детский билет 2 400 ฿. Дневная поездка на скоростном катере с трансфером по Пхукету, обедом и масками для снорклинга. Отдельно предусмотрите сбор нацпарка 400 ฿ за взрослого и 200 ฿ за ребёнка. Маршрут зависит от погоды и доступа в парк.',
    'Adult fare. Children 2,400 THB. Speedboat day trip with Phuket transfers, lunch and snorkelling gear. Budget another 400 THB per adult or 200 per child for park entry. Subject to weather and park access.'),
  trip('cooking','c10','food_culture','food_culture','Cooking Classes',2300,
    'Тайская кухня с посещением рынка','Thai cooking class and market visit',
    'За участника. Узнайте, как выбирать продукты на рынке, приготовьте четыре блюда и попробуйте их за общим столом. Занятие длится около 3,5–4 часов. Укажите район отеля для проверки трансфера.',
    'Per person. Shop for ingredients, cook four dishes and enjoy your meal in about 3.5–4 hours. Send your hotel area to check pickup.',3.5),
  trip('diving','p10','sea_programs','diving','Diving & Snorkeling',4000,
    'Первые погружения у острова Рача-Яй','Two introductory dives at Racha Yai',
    'За участника. Поездка на весь день с двумя погружениями с судна. До бронирования уточним требования к здоровью и возрасту, размер снаряжения и место встречи.',
    'Per guest. Full-day boat trip with two introductory dives. Confirm health and age requirements, equipment size and meeting point before booking.'),
  trip('massage','c11','wellness_nature','wellness_nature','Traditional Massage',400,
    'Тайский массаж в Старом городе','Traditional Thai massage in Phuket Old Town',
    'За 60 минут. Сеанс с мягким надавливанием и растяжкой. Можно выбрать 90 минут за 550 ฿ или два часа за 700 ฿. Укажите удобное время.',
    'Per 60-minute session with pressure and stretching. Choose 90 minutes for 550 THB or two hours for 700 THB. Tell us your preferred time.',1),
  trip('golf','c13','wellness_nature','golf','Golf Tee Times',4400,
    'Раунд гольфа на 18 лунок','18-hole golf round',
    'За игрока. В расчёт входят выход на поле за 4 000 ฿ и обязательные услуги кедди за 400 ฿. Гольф-кар оплачивается отдельно, 700 ฿. Укажите дату и число игроков.',
    'Per player. Includes 4,000 THB green fee and mandatory 400 THB caddie fee. Optional cart 700 THB. Send your preferred date and group size.'),
  trip('cabaret','c09','shows_events','shows_events','Cultural Shows',null,
    'Вечернее шоу в Патонге','Evening cabaret in Patong',
    'Музыкальные номера, танцы и сценические костюмы. Сеансы в 18:00, 19:30 и 21:00. Укажите дату и число гостей, чтобы мы проверили места и стоимость билетов.',
    'Live music-themed performances, dance and costumes. Shows at 18:00, 19:30 and 21:00. Send the date and party size for seat availability and pricing.'),
  trip('sunset','p16','sea_programs','sea_programs','Sailing Catamarans',null,
    'Закат на катамаране для своей компании','Private sunset catamaran',
    'Укажите дату, число взрослых и детей и район проживания. Уточним время выхода, причал, стоимость для всей группы и условия переноса при непогоде.',
    'Share your date, party size, children’s ages and area. We will check the pier, sailing time, group quote and weather policy.'),
  trip('family-kitchen','c19','food_culture','food_culture','Cooking Classes',null,
    'Семейный мастер-класс по тайской кухне','Family Thai cooking class',
    'Напишите, сколько лет детям и какие блюда вы хотите приготовить. До оплаты уточните допустимый возраст, состав блюд и возможность занятия без острых специй.',
    'Tell us the children’s ages and your preferred dishes. Confirm minimum ages, ingredients and mild options before paying.'),
  trip('intro-dive','c14','sea_programs','diving','Diving & Snorkeling',null,
    'Первое погружение с инструктором на Пхукете','Introductory scuba diving in Phuket',
    'Укажите даты и опыт участников. Запросим программу на день, язык инструктажа и перечень снаряжения. До бронирования согласуйте с дайв-центром ограничения по здоровью и время до перелёта.',
    'Share dates and experience. Ask for the day plan, briefing language and equipment list. Confirm medical requirements and time before flying with the dive centre.'),
  // Partner offers received by email in December 2026. Public prices only: partner names,
  // contacts and commercial terms stay in the private source directory.
  trip('elephant-care','c12','wellness_nature','nature','Ethical Sanctuaries',2900,
    'Слоны в Чалонге: кормление и прогулка со стадом','Elephant sanctuary in Chalong: feed and walk with the herd',
    'За взрослого, ребёнок 4–11 лет — 1 700 ฿, до 4 лет бесплатно. Около 3,5 часа: кормите слонов, гуляете со стадом, обед из тайской кухни. Без катания, шоу и купания со слонами. Старт в 09:00 или 14:00, гид говорит по-английски. Трансфер от виллы в Лаяне, Бангтао и рядом — 400 ฿ за взрослого и 200 ฿ за ребёнка, минимум двое взрослых. Бесплатная отмена за 24 часа.',
    'Per adult; children 4–11 1,700 THB, under 4 free. About 3.5 hours: feed the elephants, walk with the herd and share a Thai lunch. No riding, shows or bathing with the elephants. Starts 09:00 or 14:00 with an English-speaking guide. Villa pickup in Layan, Bang Tao and nearby 400 THB per adult and 200 per child, two adults minimum. Free cancellation up to 24 hours before pickup.',3.5),
  trip('villa-chef','p17','food_culture','food_culture','Private Villa Chef',3000,
    'Шеф-повар готовит ужин у вас на вилле','Private chef dinner at your villa',
    'За гостя, от четырёх гостей. Ужин из трёх блюд с канапе; дегустационное меню из семи блюд — от 4 500 ฿, барбекю — от 2 500 ฿. Шеф привозит своё оборудование и оставляет кухню чистой. Перед заказом заполните анкету по аллергиям. Бронируйте за пять дней.',
    'Per guest, four guests minimum. Three courses with canapés; seven-course tasting menu from 4,500 THB, barbecue from 2,500 THB. The chef brings the kitchen kit and leaves the villa kitchen as found. A dietary form comes first. Book five days ahead.'),
  trip('villa-massage','c15','wellness_nature','wellness_nature','In-Villa Spa & Longevity',1000,
    'Массаж у вас на вилле','Massage at your villa',
    'За 60 минут традиционного тайского массажа. Ароматерапия с маслом — 1 100 ฿, 90 минут — от 1 500 ฿, спортивный и глубокий массаж — от 1 400 ฿. В Бангтао, Лагуне и Лаяне без доплаты за выезд. Закажите минимум за четыре часа, для группы — за сутки.',
    'Per 60-minute traditional Thai massage. Aroma oil 1,100 THB, 90 minutes from 1,500 THB, sports and deep tissue from 1,400 THB. No travel charge in Bang Tao, Laguna and Layan. Book at least four hours ahead, a day ahead for groups.',1),
];

export type Trip = typeof trips[number];
// Cards as shown: bundled defaults with admin edits from Firestore applied (see offerEditsLive).
let shown: Trip[] = trips;
export function setShownTrips(rows: Trip[]) { shown = rows; }
export const shownTrips = () => shown.filter(r => !r.hidden);

// Only documented fare or family program. Age eligibility still needs confirmation.
export function tripFamily(id:string){
  return id==='hkt_trip_islands' || id==='hkt_trip_family-kitchen' || id==='hkt_trip_elephant-care'
}
export function tripDuration(r:typeof trips[number]){
  if(r.hours) return r.hours<=3?'short':r.hours<6?'half_day':'full_day'
  return ['hkt_trip_islands','hkt_trip_diving'].includes(r.id)?'full_day':'unknown'
}
export function findTrips(f: {
  destination:string; niche:string; query:string; sub:string; trail:string[]; duration:string;
  pricing:string; limit?:number; order:string; blocked:boolean; transfer:boolean; withKids?:boolean;
}) {
  if (f.destination!=='phuket'||f.blocked||f.order==='capacity_desc') return [];
  const words=f.query.toLowerCase().split(/\s+/).filter(Boolean);
  const rows=shown.filter(r=>{
    if (r.hidden) return false;
    if (
      f.niche === 'hub:yachts'
        ? r.sub !== 'Sailing Catamarans'
        : f.niche === 'hub:tours'
          ? !['islands', 'nature', 'diving', 'food_culture'].includes(r.root)
          : f.niche === 'hub:family'
            ? !tripFamily(r.id)
            : f.niche === 'hub:sports'
              ? !['diving', 'golf'].includes(r.root)
              : f.niche === 'hub:attractions'
                ? !(r.vertical === 'shows_events' || r.root === 'islands' || r.root === 'nature')
                : !['all', r.vertical, r.root].includes(f.niche)
    ) return false;
    if(f.sub!=='All' && f.sub!==r.sub) return false;
    if(f.trail.length>2 || (f.trail[0] && f.trail[0]!==r.root) || (f.trail[1] && f.trail[1]!==r.sub)) return false;
    if(f.transfer && r.root!=='islands') return false;
    if(f.pricing!=='all' && (f.pricing==='private_group')!==(r.sub==='Sailing Catamarans')) return false;
    if(f.withKids&&!tripFamily(r.id)) return false;
    if(f.duration!=='all' && tripDuration(r)!==f.duration) return false;
    if(f.limit!==undefined && (!r.price || r.price>f.limit)) return false;
    const text=[r.ru,r.en,r.detailRu,r.detailEn,r.sub,r.id].join(' ').toLowerCase();
    return words.every(word=>text.includes(word));
  });
  if(f.order.startsWith('price_')) rows.sort((a,b)=>a.price===b.price?0:a.price===null?1:b.price===null?-1:(a.price-b.price)*(f.order==='price_desc'?-1:1));
  return rows;
}
