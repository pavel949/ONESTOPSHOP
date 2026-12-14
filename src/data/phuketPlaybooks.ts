// Locally authored editorial content. Pair order is Russian, English.
type Copy = [string, string];
type Playbook = {
  id: string;
  category: 'move' | 'living';
  title: Copy;
  intro: Copy;
  sections: {heading: Copy; body: Copy}[];
  checklist: Copy[];
};

export const phuketPlaybooks: Playbook[] = [
  {
    id: 'phuket-school-shortlist',
    category: 'move',
    title: ['Как выбрать школу на Пхукете до подписания договора аренды', 'Choosing a Phuket school before signing a lease'],
    intro: [
      'Сначала проверьте, в какой класс ребёнок сможет поступить и когда начнутся занятия. Затем сравните дорогу от понравившихся домов. Близость школы на карте ещё не означает, что семье будет удобно каждый день.',
      'Start with the year group your child can actually join and the first possible school day. Then test the commute from each home on your shortlist. A school may look close on the map and still be awkward for the daily routine.',
    ],
    sections: [
      {
        heading: ['Что спросить у приёмной комиссии', 'What to ask admissions'],
        body: [
          'Укажите возраст ребёнка, текущий класс, программу, языки обучения и желаемую дату начала. Попросите письменно уточнить наличие места именно в нужном классе, порядок оценки знаний, поддержку при переходе на другой язык и условия зачисления. Если детей несколько, проверьте места для каждого и время окончания уроков.',
          'Give the child’s age, current year, curriculum, languages of instruction and desired start date. Ask for written confirmation of places in that year group, assessments, language support and admission conditions. For siblings, check each place and dismissal time separately.',
        ],
      },
      {
        heading: ['Сколько стоит первый учебный год', 'Budgeting for the first school year'],
        body: [
          'Сравните две суммы: сколько нужно внести до первого дня занятий и сколько уйдёт за весь год. Отдельно запишите взносы за подачу заявки и зачисление, депозит, обучение, транспорт, питание, форму, технику и кружки. Уточните, какие платежи вернут, если семья переедет или ребёнок останется в листе ожидания.',
          'Compare two totals — cash due before the first day and spending over the full year. Separate application and enrolment fees, deposit, tuition, bus, meals, uniform, devices and activities. Ask which payments are refundable if you relocate or your child stays on a waiting list.',
        ],
      },
      {
        heading: ['Проверьте утро и вечер', 'Test both ends of the school day'],
        body: [
          'Проедьте до нужных ворот к началу занятий и обратно после кружков. Для школьного автобуса узнайте точку посадки, продолжительность маршрута, порядок передачи ребёнка взрослому и наличие позднего рейса. В дождь особенно важны безопасный переход и место ожидания под крышей.',
          'Travel to the correct gate at drop-off time and make the return trip after activities. For the school bus, check the stop, travel time, handover arrangements and late service. A safe crossing and a sheltered waiting area matter on rainy days.',
        ],
      },
    ],
    checklist: [
      ['Получить календарь и письменные условия зачисления', 'Get the calendar and admissions terms in writing'],
      ['Сравнить обязательные расходы и возвратные платежи', 'Separate compulsory costs from refundable payments'],
      ['Проверить маршрут от двух подходящих домов', 'Test the journey from two suitable homes'],
      ['Подготовить запасной вариант на случай ожидания места', 'Have a backup plan if a place is delayed'],
    ],
  },
  {
    id: 'phuket-neighbourhood-trial',
    category: 'move',
    title: ['В каком районе Пхукета жить: пробная неделя', 'Where to live in Phuket — a trial week'],
    intro: [
      'Для отпуска важнее путь до пляжа. Для переезда добавьте школу, работу, покупки и поездки вечером. Сравнить районы поможет одна и та же программа обычного дня.',
      'Beach access may drive a holiday choice. For a move, add school, work, shopping and evenings out. Use the same ordinary day to compare different neighbourhoods.',
    ],
    sections: [
      {
        heading: ['Выберите две разные точки', 'Choose two contrasting bases'],
        body: [
          'Если интересует западное побережье, сравните конкретные адреса в районе Банг Тао и Лаяна. Если часто нужно в город, добавьте вариант ближе к Пхукет-тауну. На юге можно так же сравнить Раваи и Чалонг. После первого отбора отмечайте на карте именно въезд в комплекс и доступный выход к пляжу.',
          'For the west coast, compare actual addresses around Bang Tao and Layan. If you frequently need to be in town, add a home closer to Phuket Town. In the south, try the same comparison with Rawai and Chalong. Mark the actual development entrance and an accessible beach entrance on your map.',
        ],
      },
      {
        heading: ['Проверьте маршрут без машины', 'Try the route without a car'],
        body: [
          'Пройдите от дома до ближайшего магазина по безопасному маршруту. Посмотрите, есть ли тротуар, освещение и удобный переход. Проверьте, где может остановиться такси и как курьер попадёт к вам. Если в семье есть коляска, повторите прогулку с ней.',
          'Walk a safe route to the nearest shop. Check pavements, lighting and crossings. Locate a taxi pickup point and ask how couriers reach the property. If your family uses a pushchair, take it along.',
        ],
      },
      {
        heading: ['Сравните полную стоимость района', 'Compare the cost of each location'],
        body: [
          'К аренде прибавьте реальные расходы на дорогу, парковку и доставку. Время в пути посчитайте отдельно за неделю. Зайдите в квартиру в будний вечер, проверьте уличный шум при закрытых окнах и узнайте у управляющего о работах рядом.',
          'Add actual transport, parking and delivery expenses to the rent. Record weekly travel time separately. Visit on a weekday evening, listen with the windows closed and ask the building manager about nearby works.',
        ],
      },
    ],
    checklist: [
      ['Отметить ежедневные и еженедельные поездки', 'Map daily and weekly journeys'],
      ['Посетить дом утром и вечером', 'Visit the home in the morning and evening'],
      ['Проверить связь и доступ к интернету в квартире', 'Check mobile reception and internet inside the unit'],
      ['Сравнить расходы на жильё и дорогу вместе', 'Compare housing and travel costs together'],
    ],
  },
  {
    id: 'phuket-rental-handover',
    category: 'move',
    title: ['Аренда виллы или квартиры: от просмотра до возврата депозита', 'Renting a villa or condo from viewing to deposit return'],
    intro: [
      'Перед оплатой соберите в одном документе точный адрес, номер объекта, срок аренды, все платежи и условия выезда. Это даст обеим сторонам понятную основу для передачи жилья и окончательного расчёта.',
      'Before paying, bring together the exact address, unit number, rental term, payments and checkout terms. Both parties can use this record at handover and when settling the final balance.',
    ],
    sections: [
      {
        heading: ['До перевода денег', 'Before sending funds'],
        body: [
          'Уточните, кто подписывает договор и на каком основании сдаёт объект. Если действует представитель, попросите подтверждение его полномочий. Сверьте получателя денег с договором. Для короткого проживания проверьте, разрешён ли выбранный срок для этого объекта и какие документы подтверждают условия размещения. При сомнениях обратитесь к независимому юристу в Таиланде.',
          'Confirm who signs the agreement and their authority to let the unit. Ask an agent for evidence of authorization. Match the payee to the contract. For short stays, verify that the property permits your intended duration and ask for supporting documentation. Consult an independent lawyer in Thailand if anything is unclear.',
        ],
      },
      {
        heading: ['Сравните цену на одинаковых условиях', 'Compare like-for-like costs'],
        body: [
          'Разделите арендную плату, возвратный депозит, аванс и невозвратные сборы. Уточните тарифы на воду и электричество, интернет, уборку, замену белья и обслуживание бассейна. Спросите, кто оплачивает вызов мастера и что происходит при длительной поломке кондиционера или насоса.',
          'Separate rent, refundable security deposit, advance payments and non-refundable fees. Check rates for water, electricity, internet, cleaning, linen changes and pool maintenance. Ask who pays for service visits and what happens if the air conditioning or water pump fails for an extended period.',
        ],
      },
      {
        heading: ['В день заезда и при выезде', 'At check-in and checkout'],
        body: [
          'Вместе запишите показания счётчиков и количество ключей, отметьте повреждения в акте и обменяйтесь копиями. Проверьте воду, слив, кондиционеры и замки. До выезда согласуйте осмотр, способ возврата депозита и документы для подтверждения удержаний. При разногласиях сохраните переписку и откройте обращение по конкретному бронированию.',
          'Record meter readings and key counts together, note damage in the handover report and exchange copies. Test water, drains, air conditioning and locks. Agree on checkout inspection, deposit repayment and evidence for deductions. If you disagree, retain the conversation and open a case linked to the specific reservation.',
        ],
      },
    ],
    checklist: [
      ['Проверить адрес, полномочия и получателя платежа', 'Verify the address, authority and payee'],
      ['Согласовать продление, отмену и досрочный выезд', 'Agree on renewal, cancellation and early departure'],
      ['Сохранить акт, снимки и квитанции в закрытой папке', 'Keep reports, photos and receipts in a private folder'],
      ['Письменно подтвердить итоговый расчёт', 'Confirm the final settlement in writing'],
    ],
  },
  {
    id: 'phuket-business-before-lease',
    category: 'move',
    title: ['Открытие бизнеса на Пхукете: что выяснить до аренды помещения', 'Starting a Phuket business before committing to premises'],
    intro: [
      'Начните с описания будущей работы на одной странице. Оно пригодится на консультациях с юристом и бухгалтером и поможет проверить, подходит ли помещение для выбранного вида деятельности.',
      'Start with a one-page description of your proposed operations. Use it when speaking to a lawyer and accountant and when checking whether a property suits the activity.',
    ],
    sections: [
      {
        heading: ['Опишите, кто и что будет делать', 'Describe who will do the work'],
        body: [
          'Перечислите товары и услуги, клиентов, каналы продаж, владельцев, сотрудников и ваши личные обязанности. Попросите тайского юриста отдельно проверить допустимую структуру владения, ограничения для иностранцев, разрешения на работу и отраслевые лицензии. Регистрация компании сама по себе не подтверждает право конкретного человека выполнять любую работу.',
          'List products, services, customers, sales channels, owners, staff and your own duties. Ask a Thai lawyer to check ownership options, restrictions affecting foreigners, work authorization and sector licences separately. Registering a company alone does not establish that an individual may perform every role.',
        ],
      },
      {
        heading: ['Проверьте помещение до ремонта', 'Check the premises before fitting out'],
        body: [
          'Уточните допустимое использование помещения, возможность разместить вывеску, условия перепланировки, требования к вентиляции, воде и отходам. Попросите письменно определить, кто получает согласования и кто несёт расходы, если разрешение не выдадут. До невозвратного платежа обсудите эти пункты с юристом.',
          'Verify permitted use, signage, alterations, ventilation, water and waste requirements. Put in writing who obtains approvals and who bears costs if permission is refused. Review these clauses with counsel before making a non-refundable payment.',
        ],
      },
      {
        heading: ['Подготовьте два финансовых сценария', 'Prepare two financial scenarios'],
        body: [
          'Отделите разовые расходы на открытие от регулярных расходов на аренду, персонал, учёт, страхование и обслуживание. Сравните плановый месяц с месяцем низкого спроса. С бухгалтером составьте календарь обязательной отчётности и уточните порядок выставления счетов, начисления налогов и работы с сотрудниками.',
          'Separate setup costs from rent, payroll, accounting, insurance and maintenance. Compare an expected month with a low-demand month. Ask an accountant for a filing calendar and guidance on invoicing, tax treatment and payroll obligations.',
        ],
      },
    ],
    checklist: [
      ['Подготовить описание деятельности и распределения ролей', 'Draft an activity and responsibility summary'],
      ['Проверить актуальные требования у профильных специалистов', 'Have qualified advisers verify current requirements'],
      ['Запросить условия выхода из договора аренды', 'Request lease exit terms'],
      ['Посчитать резерв на случай задержки открытия', 'Budget for a delayed opening'],
    ],
  },
  {
    id: 'phuket-home-bills',
    category: 'living',
    title: ['Как проверить счета за воду и электричество на Пхукете', 'Checking your Phuket water and electricity bills'],
    intro: [
      'Если сумма за месяц неожиданно выросла, проверьте три вещи: период расчёта, расход в единицах и применённый тариф. Для квартиры и виллы порядок выставления счетов может отличаться.',
      'If a monthly bill jumps unexpectedly, check the billing period, units consumed and rate applied. A condo and a villa may follow different billing arrangements.',
    ],
    sections: [
      {
        heading: ['Привяжите показания к своему жилью', 'Match the meter to your home'],
        body: [
          'Попросите управляющего показать счётчик и сверить его номер с документами. Запишите дату и начальные показания в присутствии представителя. Уточните, оплачиваются ли отдельно насос бассейна, полив сада и общие зоны, особенно если на одном участке несколько домов.',
          'Ask the manager to identify the meter and match its number to the paperwork. Record the date and opening reading together. Find out how pool pumps, garden irrigation and common areas are billed, particularly where several homes share a plot.',
        ],
      },
      {
        heading: ['Пересчитайте начисление', 'Reconstruct the charge'],
        body: [
          'Вычтите предыдущие показания из текущих. При едином тарифе умножьте разницу на цену единицы из договора, затем отдельно проверьте фиксированные сборы. Если в счёте несколько ставок, запросите разбивку. Для сравнения месяцев разной длины разделите расход на число дней в каждом периоде.',
          'Subtract the opening reading from the closing one. For a flat rate, multiply the difference by the contracted unit price and check fixed charges separately. Request a breakdown if multiple rates apply. Compare periods of different lengths using daily consumption.',
        ],
      },
      {
        heading: ['Если сумма не сходится', 'If the numbers do not match'],
        body: [
          'Передайте управляющему номер счёта, период, свой расчёт и снимки показаний через закрытый канал. Попросите проверить ошибку в номере объекта, перенос долга и утечки. Не вскрывайте оборудование самостоятельно. Согласуйте срок ответа и порядок оплаты спорной суммы письменно.',
          'Send the manager the invoice reference, period, calculation and meter photos through a private channel. Ask them to check the unit number, any balance carried forward and possible leaks. Leave equipment inspections to qualified staff. Agree in writing on a response date and how to handle the disputed amount.',
        ],
      },
    ],
    checklist: [
      ['Сверить номер счётчика и расчётный период', 'Match the meter number and billing period'],
      ['Запросить тариф и перечень отдельных начислений', 'Request the rate and itemized extras'],
      ['Сохранить ответ управляющего и подтверждение оплаты', 'Retain the manager’s reply and payment receipt'],
    ],
  },
  {
    id: 'phuket-car-rental-return',
    category: 'living',
    title: ['Аренда автомобиля на Пхукете: выдача, страховка и возврат', 'Renting a car in Phuket — pickup, insurance and return'],
    intro: [
      'Для сравнения предложений задайте одинаковые часы выдачи и возврата, место передачи и состав водителей. Залог учитывайте отдельно от стоимости поездки.',
      'Compare quotes using identical pickup and return times, handover locations and named drivers. Keep the deposit separate from the cost of the trip.',
    ],
    sections: [
      {
        heading: ['До бронирования', 'Before booking'],
        body: [
          'Проверьте, какие документы требуются для вождения в Таиланде с вашими правами, и отдельно уточните условия проката и страховки. Запросите размер франшизы, исключения, лимит пробега, условия выезда за пределы Пхукета и стоимость дополнительного водителя. Для поездки с детьми заранее подтвердите наличие подходящего кресла.',
          'Check current driving documentation requirements in Thailand for your licence, then verify the rental and insurance terms separately. Ask about excess, exclusions, mileage limits, travel beyond Phuket and additional driver fees. Confirm a suitable child seat in advance if needed.',
        ],
      },
      {
        heading: ['При получении машины', 'At vehicle collection'],
        body: [
          'В аэропорту Пхукета уточните терминал, точку встречи и действия при задержке рейса. Сверьте номер машины с договором. Вместе с представителем отметьте повреждения кузова, стёкол и колёс, состояние салона, запас топлива и пробег. Сохраните акт и номер для связи при поломке.',
          'At Phuket Airport, confirm the terminal, meeting point and arrangements for flight delays. Match the registration to the contract. Record bodywork, glass, wheel and interior damage with the representative, along with fuel level and mileage. Keep the report and roadside assistance number.',
        ],
      },
      {
        heading: ['Перед обратным рейсом', 'Before flying home'],
        body: [
          'Оставьте время на заправку, осмотр и дорогу от пункта проката до терминала. Если придётся вернуть машину позже, заранее запросите новый расчёт и письменное согласие. Получите подтверждение возврата, остатка топлива и порядка разблокировки залога. При удержании попросите детализацию и подтверждающие документы.',
          'Allow time for refuelling, inspection and travel from the rental office to your terminal. If you need a later return, request a revised quote and written agreement in advance. Get confirmation of handback, fuel level and deposit release arrangements. Request an itemized explanation and supporting documents for deductions.',
        ],
      },
    ],
    checklist: [
      ['Проверить документы водителей и страховые ограничения', 'Check driver documents and insurance exclusions'],
      ['Подтвердить часы и место обеих встреч', 'Confirm both handover times and locations'],
      ['Сохранить акт осмотра при выдаче и возврате', 'Retain pickup and return inspection records'],
      ['Проверить итоговую сумму и статус залога', 'Check the final charge and deposit status'],
    ],
  },
];
