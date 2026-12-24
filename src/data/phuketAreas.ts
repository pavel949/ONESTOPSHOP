type Copy = [ru: string, en: string]
type AreaGuide = {
  id: string
  area: string
  title: Copy
  intro: Copy
  sections: {heading: Copy; body: Copy}[]
  checklist: Copy[]
}

export const phuketAreas: AreaGuide[] = [
  {
    id:'bang',area:'Bangtao',
    title:['Бангтао и Лаян. Где жить между пляжем, Лагуной и Чернгталай','Bang Tao and Layan: beach, Laguna or Cherngtalay?'],
    intro:['За одним адресом «Бангтао» могут скрываться апартаменты у моря, дом за озёрами Лагуны или вилла в глубине острова. Выбор зависит от того, куда вы собираетесь ходить каждый день.','A Bang Tao address can mean an apartment by the water, a home beyond the Laguna lakes or a villa inland. Start with the trip you expect to make every day.'],
    sections:[
      {heading:['Если хочется ходить к морю пешком','For beach days on foot'],body:['Найдите на карте вход на пляж со стороны вашей улицы. Озёра, каналы и закрытые территории отелей удлиняют путь. Если вы с коляской, попросите хозяина показать маршрут от подъезда до песка и уточните, есть ли ступеньки.','Locate the beach entrance on your side of the neighbourhood. Lakes, canals and private resort grounds can add a detour. With a stroller, ask your host to show the route from the lobby to the sand and point out any steps.']},
      {heading:['Продукты, рестораны и вечерние планы','Groceries, restaurants and evenings'],body:['В Чернгталай удобные ориентиры — Boat Avenue и Porto de Phuket. Для долгой аренды проверьте дорогу к магазинам вечером. Уточните, сможет ли такси подъехать к вашей двери или нужно встречать машину у шлагбаума.','Boat Avenue and Porto de Phuket are useful landmarks in Cherngtalay. For a longer stay, try the grocery run in the evening. Check whether taxis can reach your door or need to meet you at the gate.']},
      {heading:['Северный край бухты','The northern end of the bay'],body:['Лаян подойдёт тем, кто предпочитает прогулки у воды и готов ездить за покупками. В объявлениях Лаяном называют и дома на холмах. Для них особенно важны уклон подъезда, освещение и возможность заказать трансфер обратно после ужина.','Layan suits visitors who enjoy shoreline walks and are happy to travel for supplies. Listings also use Layan for hillside homes. Check driveway gradients, lighting and your ride home after dinner.']}
    ],
    checklist:[['Уточнить ближайший общедоступный выход к морю','Identify the nearest public beach entrance'],['Проверить условия доступа к шаттлу и инфраструктуре Лагуны','Confirm eligibility for Laguna shuttles and facilities'],['Согласовать точку встречи с водителем','Agree on a driver pickup point']]
  },
  {
    id:'kamala',area:'Kamala',
    title:['Камала. Квартира у берега или вилла на склоне','Kamala: a village apartment or a hillside villa?'],
    intro:['У Камалы есть прибрежная часть с кафе и магазинами и жилые улицы по обе стороны главной дороги. На мысах к югу от бухты встречаются уединённые виллы с видом на море.','Kamala has a beachfront village with shops and cafés and residential lanes on both sides of the main road. The headlands south of the bay offer secluded villas overlooking the sea.'],
    sections:[
      {heading:['План на обычный день','Planning an ordinary day'],body:['Для отдыха с детьми отметьте дом, завтрак и подход к пляжу на одной карте. Проверьте, придётся ли переходить главную дорогу с пляжными вещами. У жилья у самой воды уточните, куда выходят окна спальни.','For a family stay, pin your home, breakfast spot and beach access on one map. Check whether you need to cross the main road carrying beach gear. For waterfront homes, ask which way the bedroom faces.']},
      {heading:['Вечерние поездки','Evening travel'],body:['Если планируете шоу в Phuket FantaSea или Carnival Magic, заранее выберите место встречи после представления. Для виллы на склоне попросите подтвердить, что водитель сможет развернуться у входа.','If you plan to visit Phuket FantaSea or Carnival Magic, agree where to meet your driver after the show. For a hillside villa, check that the vehicle can turn around at the entrance.']}
    ],
    checklist:[['Проверить лестницы между парковкой и спальнями','Check steps between parking and bedrooms'],['Уточнить шум от ближайших заведений','Ask about noise from nearby venues'],['Заказать обратный трансфер после шоу','Arrange a ride back after the show']]
  },
  {
    id:'surin',area:'Surin',
    title:['Сурин. Как выбрать жильё для пляжного отдыха','Surin: choosing a base for beach days'],
    intro:['Сурин удобно рассматривать вместе с южной частью Бангтао. Пляжи разделяет мыс, и короткое расстояние по карте не гарантирует прогулку вдоль воды.','Compare Surin with southern Bang Tao when choosing a base. A headland separates the beaches, so two nearby map pins may require a trip by road.'],
    sections:[
      {heading:['Дорога обратно с пляжа','The walk back from the beach'],body:['Часть апартаментов расположена выше прибрежной дороги. Пройдите маршрут в обе стороны или попросите видео обратного подъёма. Уточните, где заканчивается тротуар и есть ли освещение у въезда.','Some apartments sit above the coastal road. Walk the route both ways or request a video of the uphill return. Find out where the pavement ends and whether the entrance is lit.']},
      {heading:['Когда море неспокойно','When the sea is rough'],body:['На открытом западном берегу условия для купания меняются. Следуйте указаниям спасателей и флагам на пляже. Для отдыха с детьми заранее проверьте глубину бассейна и доступ к нему из номера.','Swimming conditions change on the exposed west coast. Follow lifeguard instructions and the beach flags. If travelling with children, check pool depth and how the pool area is accessed from the room.']}
    ],
    checklist:[['Сверить точку входа на пляж','Check the beach entrance'],['Уточнить уклон дороги к дому','Check the uphill gradient'],['Проверить магазины в пешей доступности','Find a grocery shop within walking distance']]
  },
  {
    id:'nai',area:'Nai Yang',
    title:['Найянг. Остановка у аэропорта и отдых на побережье','Nai Yang: airport stopover or coastal stay?'],
    intro:['Найянг находится к югу от аэропорта Пхукета, у национального парка Сиринат. Для раннего вылета и для недели у моря здесь стоит выбирать разные точки.','Nai Yang lies south of Phuket Airport beside Sirinat National Park. The best location for an early flight may differ from the one you want for a week by the sea.'],
    sections:[
      {heading:['После позднего прилёта','Arriving late'],body:['Согласуйте позднее заселение и передайте водителю номер рейса. Международный и внутренний терминалы относятся к одному аэропорту HKT. Укажите терминал и конкретное место встречи, особенно если прилетаете разными рейсами.','Arrange late check-in and share your flight number with your driver. International and domestic arrivals use different terminals at the same airport, HKT. Specify the terminal and meeting point, especially if your group arrives on separate flights.']},
      {heading:['На границе национального парка','Beside the national park'],body:['Для прогулок в Сиринате уточните действующие правила входа и возможные сборы у администрации парка. Проверьте, ведёт ли путь к жилью через территорию с ограниченным доступом. Если чутко спите, узнайте о шуме самолётов.','Check current entry rules and any fees with the park authority before exploring Sirinat. Ask whether your route to the accommodation crosses controlled access points. Light sleepers should ask about aircraft noise.']}
    ],
    checklist:[['Подтвердить время выдачи ключей','Confirm key collection hours'],['Выбрать терминал HKT','Select your HKT terminal'],['Уточнить ранний выезд и возврат депозита','Check early departure and deposit return arrangements']]
  },
  {
    id:'rawai',area:'Rawai',
    title:['Раваи и Най Харн. Где поселиться на юге острова','Rawai and Nai Harn: choosing a home in the south'],
    intro:['Набережная Раваи известна лодками и ресторанами морепродуктов. Если хочется ежедневно купаться в море, сравните дорогу до Най Харна и Януя из каждого варианта жилья.','Rawai’s waterfront is known for boats and seafood restaurants. If daily swims matter, compare routes to Nai Harn and Ya Nui from each prospective home.'],
    sections:[
      {heading:['Повседневная жизнь','Everyday life'],body:['В районе Сай Юань много боковых улиц с виллами. Для аренды на месяц уточните порядок оплаты воды и электричества, уборки и обслуживания бассейна. Узнайте, какая дорога ведёт от дома к супермаркету и аптеке.','Sai Yuan has many side streets lined with villas. For a monthly rental, check how electricity, water, housekeeping and pool maintenance are billed. Trace the route to a supermarket and pharmacy.']},
      {heading:['Поездки по югу','Getting around the south'],body:['Для прогулки можно выбрать озеро у Най Харна, а для заката — мыс Промтеп. Если вы отправляетесь на острова, сверьте точку посадки с оператором. Набережная Раваи и пирс Чалонг — разные места.','Consider the lake at Nai Harn for a walk and Promthep Cape for sunset. For island trips, verify the departure pin with your operator. Rawai waterfront and Chalong Pier are separate departure points.']}
    ],
    checklist:[['Проверить маршрут до пляжа для купания','Map the route to a swimming beach'],['Уточнить счётчики и тарифы','Confirm utility meters and rates'],['Сверить место посадки на лодку','Verify your boat boarding point']]
  },
  {
    id:'patong',area:'Patong',
    title:['Патонг. Как выбрать между ночной жизнью и тихим отдыхом','Patong: nightlife, quiet nights and everything between'],
    intro:['Главные ориентиры в центре Патонга — пляжная дорога, улица Бангла и торговый центр Jungceylon. Для спокойного сна стоит сравнить центр с северной частью бухты и жилыми улицами подальше от баров.','The beach road, Bangla Road and Jungceylon are useful landmarks in central Patong. For quieter nights, compare the centre with the northern end of the bay and residential streets away from bars.'],
    sections:[
      {heading:['Что спросить о номере','What to ask about your room'],body:['В одном отеле окна могут выходить во двор, на оживлённую улицу или к сцене с живой музыкой. Попросите подтвердить расположение именно выбранной категории номера и уточните, есть ли рядом ночные заведения.','Rooms in the same hotel may face an inner courtyard, a busy road or a live music venue. Ask about the exact room category you are booking and nearby late-night venues.']},
      {heading:['Встреча с водителем','Meeting your driver'],body:['Одностороннее движение и пешеходные участки влияют на подъезд к отелю. Для поездки в аэропорт или на экскурсию отправьте водителю название корпуса и точку у стойки приёма. Уточните, включён ли этот адрес в зону группового трансфера.','One-way roads and pedestrian areas affect vehicle access. For airport rides or excursions, share the building name and lobby pickup pin. Check whether your address is included in the shared transfer zone.']}
    ],
    checklist:[['Уточнить сторону окон','Ask which way the windows face'],['Проверить маршрут от пляжа вечером','Check the evening walk from the beach'],['Согласовать подъезд к отелю','Agree on a vehicle-accessible entrance']]
  },
  {
    id:'kata',area:'Kata',
    title:['Ката и Ката Ной. Какой пляж выбрать','Kata or Kata Noi: choosing your beach'],
    intro:['В центре Каты удобно совмещать пляж, кафе и магазины. Ката Ной расположен в отдельной бухте южнее. Между ними проходит дорога с подъёмом, который стоит учитывать при выборе отеля.','Central Kata puts the beach, cafés and shops within the same neighbourhood. Kata Noi lies in a separate bay to the south. Factor in the climb along the connecting road when choosing accommodation.'],
    sections:[
      {heading:['Как попасть на песок','Finding your way to the sand'],body:['Вдоль части пляжа Ката расположена большая территория курорта. Даже если дом стоит близко к морю, до прохода на пляж может потребоваться обход. Проверьте путь через общедоступные улицы с учётом детской коляски или доски для сёрфинга.','A large resort occupies part of Kata’s beachfront. A home close to the sea may still involve a detour to reach the sand. Check the public walking route with a stroller or surfboard in mind.']},
      {heading:['Купание и занятия на воде','Swimming and water activities'],body:['Уточняйте условия на воде в день занятия. При выборе школы сёрфинга спросите, где встречается группа, входит ли аренда доски и что произойдёт с оплатой, если инструктор отменит урок из-за погоды.','Check conditions on the day of your activity. Ask the surf school where the group meets, whether board hire is included and how payment is handled if the instructor cancels because of weather.']}
    ],
    checklist:[['Уточнить, о какой бухте речь','Confirm which bay the listing refers to'],['Проверить публичный проход к морю','Locate the public beach access'],['Узнать условия переноса занятий','Review activity rescheduling terms']]
  },
  {
    id:'karon',area:'Karon',
    title:['Карон. Где остановиться у длинного пляжа','Karon: where to stay along the beachfront'],
    intro:['Для выбора адреса полезно разделить Карон на северную часть у кольца, центральную пляжную дорогу и южный край со стороны Каты. От этого зависит, куда вы сможете ходить пешком каждый вечер.','Think of Karon in three parts: the northern roundabout, the central beach road and the southern end towards Kata. Your position along the coast shapes your evening walk to dinner.'],
    sections:[
      {heading:['От пляжа к храму','From the beach to the temple'],body:['От кольца дорога Патак ведёт в сторону храма Карон. На территории храма проходит рынок, расписание которого лучше проверить перед поездкой. Для посещения действующего храма возьмите одежду, закрывающую плечи и колени.','From the roundabout, Patak Road leads towards Karon Temple. A market takes place on the temple grounds. Verify the schedule before setting out and bring clothing that covers shoulders and knees if visiting the temple.']},
      {heading:['Выбор корпуса','Choosing a building'],body:['Крупные отели могут занимать несколько уровней на склоне. Уточните, как добраться от стойки регистрации до номера и пляжа, работает ли лифт на всём маршруте и где подают завтрак.','Large hotels can span several levels on a hillside. Check the route from reception to the room and beach, whether lifts cover the entire route and where breakfast is served.']}
    ],
    checklist:[['Выбрать удобную часть пляжа','Choose your stretch of beach'],['Проверить переход через пляжную дорогу','Check where to cross the beach road'],['Уточнить доступ без ступенек','Confirm step-free access']]
  },
  {
    id:'chalong',area:'Chalong',
    title:['Чалонг. База для морских прогулок и тренировок','Chalong: a base for boat trips and training'],
    intro:['В районе Чалонга находятся пирс, храм Ват Чалонг и спортивные клубы на улице Сой Та Иад. Выбирайте жильё поближе к главной цели поездки, особенно если занятия или выход в море начинаются рано.','Chalong is home to the pier, Wat Chalong and the training gyms along Soi Ta-iad. Stay near the place you plan to visit most often, particularly for early classes or boat departures.'],
    sections:[
      {heading:['Перед выходом в море','Before a boat departure'],body:['Попросите оператора прислать точку регистрации, название компании и крайнее время прибытия. Место сбора группы может находиться у офиса рядом с пирсом. Проверьте, входит ли трансфер из вашего района в цену экскурсии.','Request the check-in pin, operator name and latest arrival time. Your group may meet at an office near the pier. Confirm whether pickup from your neighbourhood is included in the trip price.']},
      {heading:['Поездка на тренировки','Planning a training stay'],body:['Для проживания рядом с залом проверьте пеший маршрут на утреннюю тренировку, услуги прачечной и возможность готовить в номере. Если важен пляжный отдых, отдельно спланируйте поездки на западное или южное побережье.','When staying near a gym, check the walking route to morning classes, laundry options and cooking facilities. If beach time is a priority, plan separate outings to the western or southern coast.']}
    ],
    checklist:[['Сохранить точку регистрации на экскурсию','Save the tour check-in pin'],['Проверить маршрут к залу','Map the route to the gym'],['Согласовать выезд до завтрака','Arrange an early pickup before breakfast']]
  },
  {
    id:'oldtown',area:'Phuket Town',
    title:['Пхукет-таун. Старый город, рынки и поездки на острова','Phuket Town: Old Town walks, markets and island connections'],
    intro:['Пхукет-таун подойдёт для знакомства с местной кухней, архитектурой и ремесленными магазинами. Для прогулок по историческому центру ищите жильё рядом с улицами Таланг, Дибук и Краби.','Phuket Town is a good base for local food, architecture and independent shops. For Old Town walks, look for accommodation around Thalang, Dibuk and Krabi roads.'],
    sections:[
      {heading:['Прогулка по Старому городу','Exploring the Old Town'],body:['Начните с улицы Таланг и сверните в переулок Роммани. По воскресеньям на улице Таланг обычно проходит вечерний рынок Лард Яй. Если приезжаете с багажом, проверьте перекрытия улиц и ближайшую точку высадки.','Start on Thalang Road and turn into Soi Romanee. The Lard Yai walking street market usually takes place on Sunday evenings along Thalang Road. If arriving with luggage, check road closures and the nearest drop-off point.']},
      {heading:['Между городом и паромом','From town to the ferry'],body:['Для поездки на Пхи-Пхи проверьте название пирса в билете. Если указан пирс Рассада, потребуется отдельная поездка из исторического центра. Согласуйте хранение багажа после выезда, если паром отправляется позже.','For a trip to Phi Phi, check the departure pier on your ticket. Rassada Pier requires a separate journey from the historic centre. Ask about luggage storage after checkout if your ferry leaves later.']}
    ],
    checklist:[['Уточнить наличие лифта в историческом здании','Check lift access in historic buildings'],['Сверить расписание рынка','Verify the market schedule'],['Проверить терминал и время регистрации на паром','Confirm the ferry terminal and check-in time']]
  }
]
