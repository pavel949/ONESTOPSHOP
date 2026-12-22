// Bilingual companion guides to the existing Old Town, Kata and Rawai area records.
// The route and shoreline details come from areas.ts and phuketAreas.ts. These are
// plans readers can adapt, with no event schedule, venue endorsement or visit claim.
type Pair = [ru: string, en: string]
type Outing = {
  id: string
  category: 'today' | 'things' | 'food'
  district: 'oldtown' | 'rawai' | 'kata'
  title: Pair
  intro: Pair
  sections: {heading: Pair, body: Pair}[]
  checklist: Pair[]
}

export const phuketOutings: Outing[] = [
  {
    id:'phuket-old-town-walk', category:'today', district:'oldtown',
    title:['Полдня в Старом городе пешком', 'A half-day walk through Phuket Old Town'],
    intro:[
      'С улицы Таланг сверните в Сой Роммани и выйдите к Дибук. Дальше можно продолжить прогулку к музею на улице Краби или остаться на обед.',
      'Walk from Thalang Road through Soi Rommanee to Dibuk Road. From there, head towards the museum on Krabi Road or settle in for lunch.'
    ],
    sections:[
      {
        heading:['Начните с улицы Таланг', 'Start on Thalang Road'],
        body:[
          'Сохраните на карте перекрёсток Thalang Road и Soi Rommanee. Пока идёте по Таланг, поднимите глаза на верхние этажи торговых домов. Сравните ставни и лепнину соседних фасадов. С детьми можно искать повторяющийся узор или выбирать самое необычное окно.',
          'Save the junction of Thalang Road and Soi Rommanee on your map. Along Thalang, look above the shop signs at the shutters and plasterwork. Children can look for a pattern that repeats across buildings or pick the most unusual window.'
        ]
      },
      {
        heading:['Короткий маршрут через Сой Роммани', 'Take the short route through Soi Rommanee'],
        body:[
          'Пройдите по переулку до Дибук. Здесь удобно решить, сколько ещё хочется идти. Если пора отдохнуть, выберите место для обеда поблизости. Для обратной поездки отметьте точку на улице, куда сможет подъехать водитель, и отправьте ему название ближайшей вывески.',
          'Follow the lane to Dibuk Road. This is a good point to decide how much farther to walk. If everyone needs a break, choose a nearby lunch stop. For the ride back, pin a street the driver can reach and send the name on a nearby sign.'
        ]
      },
      {
        heading:['Если осталось время', 'If you have time to spare'],
        body:[
          'На улице Краби найдите Phuket Thai Hua Museum. Перед выходом проверьте часы работы и время последнего входа. Если музей закрыт, вернитесь к выбранному месту обеда. Так не придётся пересекать весь город в жару или под дождём.',
          'Look up Phuket Thai Hua Museum on Krabi Road. Check opening hours and last admission before setting off. If it is closed, return to your lunch stop and save a long walk across town in the heat or rain.'
        ]
      }
    ],
    checklist:[
      ['Сохранить на карте Сой Роммани и Дибук','Pin Soi Rommanee and Dibuk Road'],
      ['Уточнить время последнего входа в музей','Check the museum’s last admission time'],
      ['Выбрать место отдыха и точку встречи с водителем','Pick a rest stop and a pickup point']
    ]
  },
  {
    id:'phuket-kata-morning', category:'things', district:'kata',
    title:['Утро с детьми на Кате', 'A morning at Kata Beach with children'],
    intro:[
      'Заранее выберите удобный вход на пляж, ориентир для встречи и место для завтрака на случай, если купаться нельзя.',
      'Choose a beach entrance, a place to meet and a nearby breakfast stop for a morning when swimming is off the table.'
    ],
    sections:[
      {
        heading:['Уточните, в какую бухту едете', 'Check which bay you are heading to'],
        body:[
          'Ката Яй и Ката Ной находятся в разных бухтах. Чтобы попасть на основной пляж Ката, отметьте на карте общедоступный проход у одного из краёв Ката Яй. Если берёте коляску, узнайте, есть ли на пути ступеньки и где заканчивается твёрдое покрытие.',
          'Kata Yai and Kata Noi are separate bays. For the main Kata beach, find a public entrance near either end of Kata Yai. If you have a stroller, ask about steps and where the paved path ends.'
        ]
      },
      {
        heading:['Проверьте условия на берегу', 'Read the signs on the beach'],
        body:[
          'Посмотрите на флаги и указания спасателей. При красном флаге оставайтесь на берегу. Если непонятно, где разрешено купаться, сначала спросите спасателя. Даже на мелководье взрослому стоит оставаться рядом с ребёнком.',
          'Check the flags and follow lifeguard instructions. Stay out of the water when a red flag is flying. If you are unsure where swimming is permitted, ask a lifeguard first. Keep an adult close to children even in shallow water.'
        ]
      },
      {
        heading:['Запасной план без переезда', 'A backup plan close by'],
        body:[
          'Если спокойно на берегу, а в воде волны, с южной части пляжа поищите взглядом остров Пу. В сильный дождь или грозу перейдите в закрытое помещение. Выберите кафе рядом с вашим выходом с пляжа и проверьте, открыто ли оно.',
          'If the shore is calm but the surf is up, try spotting Ko Pu from the southern end of the beach. In heavy rain or a thunderstorm, head indoors. Pick a café near your exit and check that it is open.'
        ]
      }
    ],
    checklist:[
      ['Отметить вход на Ката Яй и место встречи','Pin the Kata Yai entrance and meeting point'],
      ['Проверить флаги и указания спасателей','Check flags and lifeguard instructions'],
      ['Выбрать запасной вариант в помещении','Choose an indoor backup']
    ]
  },
  {
    id:'phuket-old-town-table', category:'food', district:'oldtown',
    title:['Что заказать на обед в Старом городе', 'What to order for lunch in Phuket Old Town'],
    intro:[
      'После прогулки по Таланг загляните в меню ближайших кафе. Два местных блюда помогут выбрать между быстрым обедом и трапезой на компанию.',
      'After a walk along Thalang Road, browse the menus nearby. Two local dishes can help you choose between a quick lunch and a meal to share.'
    ],
    sections:[
      {
        heading:['Лапша для одного', 'A plate of noodles for one'],
        body:[
          'Если увидите в меню mee Hokkien (หมี่ฮกเกี้ยน), спросите, как здесь готовят эту пшеничную лапшу. Варианты бывают с морепродуктами, мясом или яйцом. Прежде чем заказать ребёнку, уточните, можно ли подать чили отдельно.',
          'If you spot mee Hokkien (หมี่ฮกเกี้ยน), ask how the kitchen prepares these wheat noodles. Versions can include seafood, meat or egg. When ordering for a child, ask whether the chilli can come on the side.'
        ]
      },
      {
        heading:['Одно блюдо на двоих', 'A dish to share'],
        body:[
          'Moo hong (หมูฮ้อง) — свинина, которую долго тушат с чесноком и перцем. Спросите, рассчитана ли порция на одного или её удобно разделить. Если берёте на двоих, уточните, нужно ли отдельно заказать рис и какие овощи сегодня есть.',
          'Moo hong (หมูฮ้อง) is pork slow-cooked with garlic and pepper. Ask whether the portion is for one or large enough to share. For two, check whether rice is separate and which vegetables are available.'
        ]
      },
      {
        heading:['До того как кухня примет заказ', 'Before the order goes to the kitchen'],
        body:[
          'При аллергии покажите персоналу название аллергена на тайском. Уточните состав соусов и бульона, спросите, используют ли общую посуду. Если кухня не может подтвердить состав или безопасное приготовление, выберите другое место.',
          'If you have an allergy, show the staff the allergen name in Thai. Ask about sauces, stock and shared utensils. If the kitchen cannot confirm the ingredients or safe preparation, choose another place.'
        ]
      }
    ],
    checklist:[
      ['Проверить состав блюда и соусов','Check ingredients in the dish and sauces'],
      ['Уточнить размер порции и гарнир','Ask about portion size and sides'],
      ['Согласовать остроту перед заказом','Agree on the spice level before ordering']
    ]
  },
  {
    id:'phuket-rawai-seafood', category:'food', district:'rawai',
    title:['Морепродукты у пирса Раваи', 'Ordering seafood by Rawai Pier'],
    intro:[
      'На рынке у пирса стоимость рыбы и её приготовления могут считать отдельно. Узнайте итоговую сумму до того, как выберете улов.',
      'At the market by the pier, the fish and the cooking can be priced separately. Work out the total before you choose your catch.'
    ],
    sections:[
      {
        heading:['Сначала узнайте, где приготовят рыбу', 'Choose where to have it cooked'],
        body:[
          'Спросите в ресторане, принимают ли морепродукты с рынка. Уточните, за что берут плату — за вес, каждое блюдо или способ приготовления. Если одному гостю хочется рыбу на пару, а другому жареную, спросите, сколько будут стоить две порции.',
          'Ask the restaurant whether it cooks seafood bought at the market. Check whether the fee depends on weight, the number of dishes or the cooking method. If one guest wants steamed fish and another prefers it fried, ask how the kitchen would price both portions.'
        ]
      },
      {
        heading:['У прилавка', 'At the stall'],
        body:[
          'Уточните единицу на ценнике. Попросите взвесить выбранную рыбу и показать стоимость именно этой рыбы в батах. Спросите, считают ли вес до очистки. Для креветок и крабов повторите расчёт отдельно.',
          'Check the unit on the price sign. Ask the vendor to weigh your fish and show the price for that fish in baht. Find out whether it is weighed before cleaning. Repeat the calculation separately for prawns or crab.'
        ]
      },
      {
        heading:['За столом', 'At the table'],
        body:[
          'Сложите цену покупки, приготовление и дополнения к заказу. Уточните, входят ли рис и соусы, есть ли сервисный сбор. Если за морепродукты вы уже заплатили на рынке, сохраните чек до расчёта в ресторане.',
          'Add the purchase price, cooking and extras. Check whether rice and sauces are included and ask about a service charge. If you paid for the seafood at the market, keep the receipt until you settle the restaurant bill.'
        ]
      }
    ],
    checklist:[
      ['Уточнить стоимость приготовления','Check the cooking fee'],
      ['Проверить вес и цену покупки в батах','Confirm the weight and price in baht'],
      ['Посчитать итог вместе с гарнирами и сборами','Add sides and charges to the total']
    ]
  }
]
