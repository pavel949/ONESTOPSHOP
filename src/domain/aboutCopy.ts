// Versioned public copy shared by React, anonymous HTML and search metadata.
// Keep unverified biographies and titles out of the bundle, even behind a flag.
export const aboutPublication = {
  career: false,
  appointment: false,
  portraits: false,
  olgaProfile: false,
  reyaaProfile: false,
} as const;

export type AboutLang = 'en' | 'ru';
export type AboutTarget = 'stays' | 'experiences' | 'services' | 'investments' | 'relocation' | 'monthly';
export type AboutPersonId = 'pavel' | 'olga' | 'reyaa';

type Page = { label: string; title: string; description: string; heading: string; intro: string };
type Section = { heading: string; text: string };
type Action = Section & { target: AboutTarget };
type Person = { id: AboutPersonId; name: string; role: string; text: string; detail: string };

interface AboutContent {
  about: Page & {
    supporting: string;
    storyTitle: string;
    story: string[];
    missionTitle: string;
    mission: string;
    principlesTitle: string;
    principles: Section[];
    opportunitiesTitle: string;
    opportunities: Action[];
    closingTitle: string;
    closing: string;
  };
  how: Page & { steps: string[]; journeysTitle: string; journeys: Action[] };
  team: Page & { people: Person[] };
  founder: Page & { subheading: string; paragraphs: string[] };
  trust: Page & { topics: Section[] };
  // Legal page bodies live in legalCopy.ts so the main bundle carries only their titles.
  terms: Page;
  privacy: Page;
  company: Page;
  home: Section;
  links: Record<'about' | 'explore' | 'team' | 'founder' | 'property' | 'management' | 'layantara' | 'contact' | 'linkedin' | 'safety' | 'home' | 'legal' | 'updated', string>;
}

export const aboutCopy: Record<AboutLang, AboutContent> = {
  en: {
    about: {
      label: 'About us',
      title: 'About myUNO — Life Abroad, Made Simpler',
      description: 'Learn why our Phuket team built myUNO to help visitors, residents and owners find stays, experiences, local services and property advice.',
      heading: 'Everything you need abroad. One trusted place.',
      supporting: 'Backed by people on the ground.',
      intro: 'myUNO brings together places to stay, experiences, everyday services, property opportunities and practical help in Phuket. We live and work here. We built myUNO so you can spend less time coordinating the details and more time enjoying life abroad.',
      storyTitle: 'Our story',
      story: [
        'We started with a problem we knew well. Finding a home, arranging a transfer or choosing a local specialist often means piecing together information from several people, sometimes in an unfamiliar language.',
        'Managing homes and welcoming guests taught us how much happens after someone finds a listing. A guest needs to know who will meet them. An owner needs someone to look after the apartment. A buyer wants to understand what it will cost to run. We brought those questions together in myUNO, with a local team you can ask for help.',
      ],
      missionTitle: 'Our mission',
      mission: 'Make life abroad feel local. We want to make it easier to travel, settle in, own a home or invest abroad by giving you clear choices and access to people who know the area.',
      principlesTitle: 'Our approach',
      principles: [
        { heading: 'Local knowledge', text: 'We consider practical details such as where you will stay, how you will get around and which providers serve your area.' },
        { heading: 'Hands-on experience', text: 'Our team works in both residential property management and resort operations.' },
        { heading: 'Clear choices', text: 'We explain when a price or date still needs confirmation and what to check before paying.' },
        { heading: 'Personal support', text: 'If your plans change or you need help comparing options, you can contact our team in Phuket.' },
      ],
      opportunitiesTitle: 'What can I do with myUNO?',
      opportunities: [
        { target: 'stays', heading: 'Places to stay', text: 'Find a home for a holiday or a longer stay.' },
        { target: 'experiences', heading: 'Tours and activities', text: 'Explore tours, yacht trips and things to do on the island.' },
        { target: 'services', heading: 'Everyday services', text: 'Find transport, help at home and local specialists.' },
        { target: 'investments', heading: 'Buying property', text: 'Compare homes and developments and request a consultation.' },
        { target: 'relocation', heading: 'Moving and settling in', text: 'Explore visa options and ask for help planning your move to Phuket.' },
      ],
      closingTitle: 'Start with what you need.',
      closing: 'Explore Phuket or tell our team what you are looking for.',
    },
    how: {
      label: 'How it works',
      title: 'How myUNO Works — Stays, Services & Property',
      description: 'Find out how to compare Phuket stays and services, request a quote, check a booking confirmation or arrange a property consultation with myUNO.',
      heading: 'From a question to a practical next step.',
      intro: 'Start with your plans for Phuket. The next step depends on the offer. You may be able to book directly, request a quote or ask our local team for advice.',
      steps: [
        'Choose your destination and what you need, from accommodation to a property consultation.',
        'Compare the details, prices and terms. Check what the price covers and which extras you may need.',
        'Book directly where available, or send a request for dates, availability and a quote.',
        'Check the final terms and payment instructions. Sending a request does not confirm a booking.',
        'Follow your request in your account or through the contact channel you used. Ask our team if anything is unclear.',
      ],
      journeysTitle: 'What are you planning?',
      journeys: [
        { target: 'stays', heading: 'A holiday', text: 'Choose dates, guests and a place to stay. Then plan activities and transport around your arrival.' },
        { target: 'monthly', heading: 'A longer stay', text: 'Compare monthly rates, deposits and included services. Ask how electricity and water are billed.' },
        { target: 'experiences', heading: 'A day out', text: 'Check the date, group size, meeting point and whether transfers are included.' },
        { target: 'investments', heading: 'A property purchase', text: 'Compare projects and request a consultation. Arrange independent legal and financial checks before you commit.' },
        { target: 'services', heading: 'A local service', text: 'Choose a service and share the details needed for a quote. The provider may need to confirm the time and final price.' },
      ],
    },
    team: {
      label: 'Our team',
      title: 'Meet the myUNO Team in Phuket',
      description: 'Meet Pavel Ignatev, Olga Ignateva and Reyaa. Learn who works on property investment, condominium management and guest stays at Layantara Villa Resort.',
      heading: 'Real people. Local responsibility.',
      intro: 'Our team in Phuket works with guests, homeowners and buyers. Here is who looks after each part of the work.',
      people: [
        {
          id: 'pavel', name: 'Pavel Ignatev', role: 'Founder · Strategy and real estate investment',
          text: 'Pavel leads the development of myUNO and works across real estate investment, property management and hospitality in Phuket.',
          detail: 'His focus is helping people understand what owning, managing or staying in a property involves.',
        },
        {
          id: 'olga', name: 'Olga Ignateva', role: 'Condominium management',
          text: 'Olga coordinates the apartments our team manages across residential developments in Phuket.',
          detail: 'She stays in touch with owners and coordinates guest services and day-to-day support throughout a stay.',
        },
        {
          id: 'reyaa', name: 'Reyaa', role: 'Layantara Villa Resort operations',
          text: 'Reyaa coordinates reservations, guest communication and the on-site team at Layantara Villa Resort.',
          detail: 'The team helps guests from arrival through departure while respecting the privacy of each villa.',
        },
      ],
    },
    founder: {
      label: 'Pavel Ignatev',
      title: 'Pavel Ignatev — Founder of myUNO',
      description: 'Meet Pavel Ignatev, founder of myUNO, and learn how his work in Phuket property investment, management and hospitality shapes the platform.',
      heading: 'Pavel Ignatev, founder of myUNO',
      intro: 'Pavel Ignatev founded myUNO in Phuket. He leads Ignatev Estate’s work in real estate investment and property operations on the island.',
      subheading: 'From investment strategy to everyday life abroad',
      paragraphs: [
        'Pavel works with buyers and owners as they compare properties, plan a purchase and decide how to manage a home. His work in hospitality also gives him a guest’s perspective on the same property.',
        'A buyer may ask who will look after an apartment between stays. A family arriving for a holiday wants to know who can help once they are there. Both questions depend on the people who run the property.',
        'That experience shaped myUNO. The aim is to put information about a place alongside the practical help people need to visit, live or invest there.',
      ],
    },
    trust: {
      label: 'Trust & responsibility',
      title: 'Trust & Responsibility at myUNO',
      description: 'Understand who provides an offer on myUNO, when a request becomes a booking, what to check before payment and how to reach our Phuket team.',
      heading: 'Know what happens next.',
      intro: 'myUNO is your host and point of contact for every stay, whether the owner or a management company listed the property. We manage some homes directly. Independent local partners operate others and provide experiences and services. Check the listing and terms for who will look after your request, what is included and what still needs confirmation.',
      topics: [
        { heading: 'Does a request reserve my dates?', text: 'No. Availability can change. Wait for an explicit booking confirmation covering the right dates, guests and offer.' },
        { heading: 'What should I check before paying?', text: 'Check the total, currency, payment recipient, due date and cancellation terms. If the instructions differ from your quote, contact our team before sending money.' },
        { heading: 'How do I know my booking is confirmed?', text: 'Look for a confirmation in your account or from the team handling your request. A payment receipt alone does not establish booking status.' },
        { heading: 'Who can help if my plans change?', text: 'Use the contact details on your confirmation or reach our Phuket team through the channels listed here. Include your request reference and explain what has changed.' },
        { heading: 'When should I get independent advice?', text: 'Before making a property, legal, immigration or investment decision, ask a qualified independent professional to review your circumstances and documents.' },
      ],
    },
    terms: {
      label: 'Terms of use',
      title: 'Terms of Use · myUNO',
      description: 'The terms for using myUNO: who operates it, when a request becomes a booking, how payment, cancellation and property information work, and which law applies.',
      heading: 'Terms of use',
      intro: 'myUNO is operated by Ignatev Estate Co., Ltd., a company registered in Thailand. These terms explain what you can expect from us and what we expect from you when you use the site.',
    },
    privacy: {
      label: 'Privacy policy',
      title: 'Privacy Policy · myUNO',
      description: 'What personal data myUNO collects, why, who processes it on our behalf, how long we keep it and how to use your rights under Thailand’s Personal Data Protection Act.',
      heading: 'Privacy policy',
      intro: 'We collect only what we need to answer you, arrange your stay or service and keep the site working. This policy follows Thailand’s Personal Data Protection Act B.E. 2562 (2019).',
    },
    company: {
      label: 'Company details',
      title: 'Company Details · Ignatev Estate Co., Ltd. · myUNO',
      description: 'Registered name, registration number, office address and contacts of Ignatev Estate Co., Ltd., the Phuket company that operates myUNO.',
      heading: 'Company details',
      intro: 'myUNO is a platform of Ignatev Estate Co., Ltd., a property investment, management and hospitality company based in Cherngtalay, Phuket.',
    },
    home: {
      heading: 'Made in Phuket. A local team nearby.',
      text: 'Our work in property management, hospitality and local services shapes how we build myUNO. Meet the people behind the platform.',
    },
    links: {
      about: 'About myUNO', explore: 'Explore Phuket', team: 'Meet our team', founder: 'Meet Pavel Ignatev',
      property: 'Explore property opportunities', management: 'Ask about property management', layantara: 'Explore Layantara',
      contact: 'Contact our team', linkedin: 'Pavel Ignatev on LinkedIn', safety: 'Safety in Phuket', home: 'Home',
      legal: 'Legal', updated: 'Effective 21 December 2026',
    },
  },
  ru: {
    about: {
      label: 'О нас',
      title: 'О myUNO — жизнь за рубежом проще',
      description: 'Узнайте, зачем команда на Пхукете создала myUNO и как мы помогаем гостям и местным жителям выбирать жильё, впечатления, услуги и недвижимость.',
      heading: 'Всё необходимое для жизни за рубежом. В одном месте.',
      supporting: 'С поддержкой команды на месте.',
      intro: 'myUNO объединяет жильё, впечатления, повседневные услуги, предложения по покупке недвижимости и практическую помощь на Пхукете. Мы сами живём и работаем здесь. Мы создали myUNO, чтобы вы тратили меньше времени на организационные вопросы и больше — на саму жизнь.',
      storyTitle: 'Наша история',
      story: [
        'Мы начали с того, с чем часто сталкивались сами. Чтобы найти жильё, заказать трансфер или выбрать местного специалиста, приходится собирать сведения по крупицам и договариваться с разными людьми, порой на незнакомом языке.',
        'Управляя жильём и принимая гостей, мы увидели, сколько вопросов возникает уже после выбора объекта. Гостю важно знать, кто его встретит. Собственнику нужен человек, который присмотрит за квартирой. Покупателю нужно оценить расходы на содержание жилья. Мы объединили эти задачи в myUNO, чтобы за помощью можно было обратиться к команде на месте.',
      ],
      missionTitle: 'Наша миссия',
      mission: 'Помогать людям чувствовать себя за рубежом как дома. Мы хотим, чтобы вам было проще планировать поездки, обустраиваться на новом месте, владеть недвижимостью и инвестировать. Для этого мы помогаем сравнить варианты и связаться с местными специалистами.',
      principlesTitle: 'Наш подход',
      principles: [
        { heading: 'Знание местного рынка', text: 'Мы учитываем, где вы живёте, как будете передвигаться по острову и кто работает в вашем районе.' },
        { heading: 'Практический опыт', text: 'Наша команда управляет квартирами в жилых комплексах и организует работу курортных объектов.' },
        { heading: 'Понятный выбор', text: 'Объясняем, когда ещё нужно уточнить цену или доступность на выбранные даты и что проверить до оплаты.' },
        { heading: 'Помощь на месте', text: 'Если планы изменились или нужна помощь с выбором, свяжитесь с нашей командой на Пхукете.' },
      ],
      opportunitiesTitle: 'Чем поможет myUNO?',
      opportunities: [
        { target: 'stays', heading: 'Аренда жилья', text: 'Найдите жильё для отпуска или длительного проживания.' },
        { target: 'experiences', heading: 'Досуг и экскурсии', text: 'Выберите экскурсию, прогулку на яхте или другие развлечения на острове.' },
        { target: 'services', heading: 'Услуги на месте', text: 'Найдите транспорт, помощь по дому и местных специалистов.' },
        { target: 'investments', heading: 'Покупка недвижимости', text: 'Сравните готовое жильё и новостройки, запросите консультацию.' },
        { target: 'relocation', heading: 'Переезд и адаптация', text: 'Узнайте о вариантах виз и обратитесь за помощью с переездом на Пхукет.' },
      ],
      closingTitle: 'Начните с того, что вам нужно.',
      closing: 'Изучите предложения на Пхукете или расскажите нашей команде о своей задаче.',
    },
    how: {
      label: 'Как это работает',
      title: 'Как работает myUNO — жильё, услуги и недвижимость',
      description: 'Как выбрать жильё и услуги на Пхукете, уточнить стоимость, проверить подтверждение бронирования или запросить консультацию по недвижимости в myUNO.',
      heading: 'От вопроса к конкретному решению.',
      intro: 'Начните со своих планов на Пхукете. В зависимости от предложения вы можете сразу перейти к бронированию, запросить расчёт стоимости или посоветоваться с нашей командой.',
      steps: [
        'Выберите направление и укажите, что вам нужно, от жилья до консультации по покупке недвижимости.',
        'Сравните описания, цены и условия. Уточните, что входит в стоимость и за что нужно доплатить.',
        'Забронируйте напрямую, если это возможно, или отправьте заявку, чтобы уточнить доступность на нужные даты и получить расчёт.',
        'Проверьте итоговые условия и порядок оплаты. Отправленная заявка не означает подтверждённое бронирование.',
        'Следите за заявкой в личном кабинете или в переписке. Если остались вопросы, свяжитесь с нашей командой.',
      ],
      journeysTitle: 'Что вы планируете?',
      journeys: [
        { target: 'stays', heading: 'Отпуск', text: 'Выберите даты, число гостей и жильё. Затем подберите развлечения и транспорт с учётом времени приезда.' },
        { target: 'monthly', heading: 'Длительное проживание', text: 'Сравните месячные тарифы, залоги и включённые услуги. Уточните, как оплачиваются вода и электричество.' },
        { target: 'experiences', heading: 'Экскурсия или прогулка', text: 'Уточните дату, размер группы и место встречи. Проверьте, входит ли трансфер в стоимость.' },
        { target: 'investments', heading: 'Покупка недвижимости', text: 'Сравните проекты и запросите консультацию. До заключения сделки организуйте независимую юридическую и финансовую проверку.' },
        { target: 'services', heading: 'Местные услуги', text: 'Выберите услугу и укажите детали для расчёта. Возможно, исполнителю потребуется подтвердить время и итоговую цену.' },
      ],
    },
    team: {
      label: 'Наша команда',
      title: 'Команда myUNO на Пхукете',
      description: 'Павел Игнатьев, Ольга Игнатьева и Reyaa. Узнайте, кто в myUNO занимается инвестициями, управлением квартирами и сопровождением гостей Layantara Villa Resort.',
      heading: 'Реальные люди. Ответственность на месте.',
      intro: 'Наша команда на Пхукете работает с гостями, владельцами жилья и покупателями недвижимости. Познакомьтесь с людьми, которые отвечают за эти направления.',
      people: [
        {
          id: 'pavel', name: 'Павел Игнатьев', role: 'Основатель · Стратегия и инвестиции в недвижимость',
          text: 'Павел руководит развитием myUNO и занимается инвестициями в недвижимость, управлением объектами и гостиничным бизнесом на Пхукете.',
          detail: 'Он помогает разобраться, что на практике нужно учитывать при покупке, сдаче в аренду и выборе жилья для отдыха.',
        },
        {
          id: 'olga', name: 'Ольга Игнатьева', role: 'Управление кондоминиумами',
          text: 'Ольга координирует работу с квартирами под нашим управлением в разных жилых комплексах Пхукета.',
          detail: 'Она поддерживает связь с собственниками, организует обслуживание и помогает гостям решать повседневные вопросы во время проживания.',
        },
        {
          id: 'reyaa', name: 'Reyaa', role: 'Работа курорта Layantara Villa Resort',
          text: 'Reyaa координирует бронирования, общение с гостями и работу команды на территории Layantara Villa Resort.',
          detail: 'Команда помогает гостям с момента заезда до отъезда и заботится о том, чтобы отдых на каждой вилле оставался уединённым.',
        },
      ],
    },
    founder: {
      label: 'Павел Игнатьев',
      title: 'Павел Игнатьев — основатель myUNO',
      description: 'Как опыт Павла Игнатьева в инвестициях, управлении недвижимостью и гостеприимстве на Пхукете повлиял на создание myUNO.',
      heading: 'Павел Игнатьев, основатель myUNO',
      intro: 'Павел Игнатьев основал myUNO на Пхукете. Он руководит работой Ignatev Estate в сфере инвестиций в недвижимость и управления объектами на острове.',
      subheading: 'От инвестиционной стратегии к повседневной жизни за рубежом',
      paragraphs: [
        'Павел помогает покупателям и собственникам сравнить объекты, подготовиться к сделке и выбрать, как управлять жильём. Опыт работы в гостеприимстве помогает ему смотреть на тот же объект глазами гостя.',
        'Покупателю важно знать, кто присмотрит за квартирой между заездами. Семья, которая приезжает на отдых, хочет понимать, к кому обратиться за помощью на месте. В обоих случаях многое зависит от людей, которые управляют жильём.',
        'Из этого опыта выросла идея myUNO. Мы хотели, чтобы рядом с информацией о месте можно было найти практическую помощь для поездки, переезда или покупки недвижимости.',
      ],
    },
    trust: {
      label: 'Доверие и ответственность',
      title: 'Доверие и ответственность в myUNO',
      description: 'Кто оказывает услуги в myUNO, когда заявка становится бронированием, что проверить перед оплатой и как связаться с командой на Пхукете.',
      heading: 'Понимайте, что происходит дальше.',
      intro: 'Кто бы ни разместил жильё, собственник или управляющая компания, гостей принимает и сопровождает myUNO. Часть объектов мы обслуживаем сами. Другими управляют местные партнёры. Они также организуют впечатления и оказывают услуги. Проверьте в описании и условиях, кто отвечает за вашу заявку, что входит в стоимость и что ещё нужно подтвердить.',
      topics: [
        { heading: 'Заявка закрепляет за мной выбранные даты?', text: 'Нет. Доступность может измениться. Дождитесь подтверждения бронирования и сверьте даты, число гостей и выбранное предложение.' },
        { heading: 'Что проверить перед оплатой?', text: 'Сверьте сумму, валюту, получателя, срок оплаты и условия отмены. Если инструкции отличаются от согласованных условий, свяжитесь с нашей командой до перевода денег.' },
        { heading: 'Как узнать, что бронирование подтверждено?', text: 'Проверьте личный кабинет или сообщение от команды, которая ведёт заявку. Одной квитанции об оплате недостаточно, чтобы определить статус бронирования.' },
        { heading: 'К кому обратиться, если планы изменились?', text: 'Воспользуйтесь контактами из подтверждения или свяжитесь с нашей командой на Пхукете. Укажите номер заявки и объясните, что изменилось.' },
        { heading: 'Когда нужна независимая консультация?', text: 'Перед покупкой недвижимости, инвестициями или решением юридического или миграционного вопроса попросите независимого профильного специалиста изучить вашу ситуацию и документы.' },
      ],
    },
    terms: {
      label: 'Условия использования',
      title: 'Условия использования · myUNO',
      description: 'Условия работы с myUNO: кто управляет сайтом, когда заявка становится бронированием, как устроены оплата, отмена и информация о недвижимости, какое право применяется.',
      heading: 'Условия использования',
      intro: 'Сайтом myUNO управляет Ignatev Estate Co., Ltd., компания, зарегистрированная в Таиланде. Здесь описано, что вы можете ожидать от нас и что мы ожидаем от вас.',
    },
    privacy: {
      label: 'Политика конфиденциальности',
      title: 'Политика конфиденциальности · myUNO',
      description: 'Какие персональные данные собирает myUNO, зачем, кто обрабатывает их по нашему поручению, сколько мы их храним и как воспользоваться правами по тайскому закону PDPA.',
      heading: 'Политика конфиденциальности',
      intro: 'Мы собираем только то, что нужно, чтобы ответить вам, организовать проживание или услугу и поддерживать работу сайта. Политика составлена по тайскому закону о защите персональных данных B.E. 2562 (2019).',
    },
    company: {
      label: 'Реквизиты',
      title: 'Реквизиты компании · Ignatev Estate Co., Ltd. · myUNO',
      description: 'Полное наименование, регистрационный номер, адрес офиса и контакты Ignatev Estate Co., Ltd. — пхукетской компании, которая управляет myUNO.',
      heading: 'Реквизиты компании',
      intro: 'myUNO — платформа компании Ignatev Estate Co., Ltd. Компания занимается инвестициями в недвижимость, управлением объектами и приёмом гостей, офис находится в Чернгталае на Пхукете.',
    },
    home: {
      heading: 'Сделано на Пхукете. Местная команда рядом.',
      text: 'Наш опыт управления недвижимостью, приёма гостей и оказания местных услуг помогает нам развивать myUNO. Познакомьтесь с командой платформы.',
    },
    links: {
      about: 'О myUNO', explore: 'Открыть Пхукет', team: 'Наша команда', founder: 'О Павле Игнатьеве',
      property: 'Изучить предложения недвижимости', management: 'Запрос на управление недвижимостью', layantara: 'Открыть Layantara',
      contact: 'Связаться с командой', linkedin: 'Павел Игнатьев в LinkedIn', safety: 'Безопасность на Пхукете', home: 'Главная',
      legal: 'Правовая информация', updated: 'Действует с 21 декабря 2026 г.',
    },
  },
};
