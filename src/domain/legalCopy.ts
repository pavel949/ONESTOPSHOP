import type { AboutLang } from './aboutCopy';
import { company } from './company';

// Public legal texts. Keep every statement true to how the product works today:
// update a section in the same change that alters payments, data flows or providers.
export type LegalId = 'terms' | 'privacy' | 'company';
export type LegalSection = { heading: string; text: string[] };

const { legalName, email } = company;

export const legalCopy: Record<AboutLang, Record<LegalId, LegalSection[]>> = {
  en: {
    terms: [
      { heading: 'Who we are', text: [
        `myUNO is operated by ${legalName} (Thai registration number ${company.registration}), ${company.address.en}. In these terms “we” and “us” mean the company, and “you” means anyone who uses the site.`,
        'By using myUNO or sending a request through it, you agree to these terms. If you do not agree, please do not use the site.',
      ] },
      { heading: 'What myUNO offers', text: [
        'myUNO brings together stays, local services, transfers, experiences and information about property in Phuket. We manage some homes and services ourselves. Others are provided by owners, management companies and independent local partners.',
        'Each offer and confirmation shows who provides the service. We remain your point of contact for every request made through myUNO.',
      ] },
      { heading: 'Requests and bookings', text: [
        'A request does not reserve dates or a service. Availability and prices can change until a booking is confirmed.',
        'A booking is binding only once you receive a written confirmation, in your account or from our team, that states the dates, guests, price and the terms that apply.',
      ] },
      { heading: 'Prices and payment', text: [
        'The price, currency, any deposit and the payment recipient are shown at checkout and in your confirmation. Depending on the offer, you pay us online by card through our payment provider, or you pay the supplier directly as stated at checkout.',
        'Check the recipient before you pay. If payment instructions differ from your confirmation, do not pay and contact us first. We never ask for card details by message.',
      ] },
      { heading: 'Cancellations and changes', text: [
        'The cancellation and change terms stated in your confirmation apply. If a confirmation states none, contact us before you travel and we will tell you what the provider allows.',
        'Refunds that are due are returned to the original payment method. Bank and card fees may apply where the confirmation says so.',
      ] },
      { heading: 'Your responsibilities', text: [
        'Give accurate details, follow the house rules and the law of Thailand, and treat homes, vehicles and people with care. You are responsible for damage you or your guests cause, within the deposit and terms agreed for the booking.',
        'Do not use myUNO to send unlawful content, to impersonate anyone or to interfere with the site.',
      ] },
      { heading: 'Property information', text: [
        'Information about property, prices, yields and projects is provided for orientation. It is not an offer, a guarantee or investment, legal or tax advice. Details are confirmed only in documents issued by the seller or developer.',
        'When we help with a purchase, we may receive a commission from the seller or developer. Before you decide, ask a qualified independent professional to review the documents and your circumstances. We are not a law firm.',
      ] },
      { heading: 'AI assistant and stay matching', text: [
        'The assistant and the stay matcher give automated suggestions. They can be incomplete or wrong, and they do not confirm availability, prices or bookings. Our team confirms every booking.',
        'Do not enter passport numbers, card details or health information into these tools.',
      ] },
      { heading: 'Emergency information', text: [
        'myUNO is not an emergency service and does not operate around the clock. In an emergency in Thailand, call 1669 for an ambulance, 191 for the police or 1155 for the Tourist Police. Our team helps when we see your message.',
      ] },
      { heading: 'Liability', text: [
        'We take reasonable care to keep information accurate and to choose reliable partners. To the extent the law of Thailand allows, we are not liable for indirect losses or for events outside our reasonable control.',
        'Nothing in these terms limits liability that cannot be limited by law, or the rights you have as a consumer.',
      ] },
      { heading: 'Law and disputes', text: [
        'These terms are governed by the law of Thailand. If something goes wrong, contact us first and we will try to resolve it with you. Disputes that cannot be resolved are decided by the competent courts of Thailand.',
      ] },
      { heading: 'Changes and contact', text: [
        'We may update these terms. The date at the top shows the current version. Bookings already confirmed keep the terms that applied when they were confirmed.',
        `Questions about these terms: ${email}.`,
      ] },
    ],
    privacy: [
      { heading: 'Who is responsible for your data', text: [
        `${legalName}, ${company.address.en}, is the data controller for personal data processed through myUNO. For privacy questions and requests write to ${email}.`,
      ] },
      { heading: 'What we collect', text: [
        'Account: when you sign in with Google we receive your name, email address and profile photo. You may add a phone number to your profile.',
        'Requests and bookings: dates, number of guests, the service you chose, your messages, and addresses you give for a transfer or delivery. For an emergency request, the location you type.',
        'Payments: card payments are handled by our payment provider. We receive the payment status and amount, not your full card number.',
        'Use of the site: a random session identifier, the pages and sections you open, searches, and which contact buttons you use. Text that looks like a phone number or email address is removed before these events are stored.',
        'AI tools: what you write to the assistant or the stay matcher, so that it can answer.',
      ] },
      { heading: 'Why we use it', text: [
        'To answer your requests, arrange and confirm stays and services, take payment and keep accounting records, contact you about your booking, keep the site secure and prevent fraud, and improve myUNO.',
        'We rely on performing a contract with you, our legitimate interests in running and improving the service, our legal obligations, and your consent where the law requires it. We will ask before sending you marketing.',
      ] },
      { heading: 'Who we share it with', text: [
        'The supplier who provides your stay or service receives the details needed to deliver it.',
        'Service providers process data on our behalf: Google (Firebase sign-in and database, Cloud hosting, Maps, and Gemini for the AI tools) and Stripe for card payments. They may process data outside Thailand under their own contractual safeguards.',
        'We disclose data to authorities only when the law requires it. We do not sell personal data.',
      ] },
      { heading: 'Your browser', text: [
        'The site stores your language, currency, unfinished forms, saved items, a session identifier and how you arrived on myUNO in your browser’s local storage. Sign-in keeps you logged in through Firebase. We do not use advertising cookies or third-party trackers.',
        'You can clear this storage in your browser settings at any time. The site keeps working, but drafts and settings will be lost.',
      ] },
      { heading: 'How long we keep it', text: [
        'We keep data while your account is active or as long as needed for the purpose it was collected for. Booking and payment records are kept for as long as Thai accounting and tax law requires. After that we delete the data or keep it only in anonymous form.',
      ] },
      { heading: 'Your rights', text: [
        'You can ask to access or receive a copy of your data, correct it, delete it, restrict or object to its use, move it to another service, and withdraw consent you gave. Write to us from the address linked to your account. We reply within 30 days.',
        'You may also complain to the Office of the Personal Data Protection Committee of Thailand.',
      ] },
      { heading: 'Children', text: [
        'myUNO is not intended for minors. A parent or guardian should make requests and bookings for them.',
      ] },
      { heading: 'Changes', text: [
        'We will update this policy when our services or data flows change. The date at the top shows the current version.',
      ] },
    ],
    company: [
      { heading: 'What the company does', text: [
        'Property investment and transactions, including off-plan purchases and resales; property management; rentals; cleaning; and concierge services in Phuket. IGNATEV CAPITAL is the company’s investment brand. myUNO is its platform for guests, residents and buyers.',
      ] },
      { heading: 'Contacts for guests and buyers', text: [
        'For stays, services and property questions, message our team on WhatsApp or Telegram from any page of the site.',
        `Formal letters, invoices and data requests: ${email}.`,
      ] },
    ],
  },
  ru: {
    terms: [
      { heading: 'Кто мы', text: [
        `Сайтом myUNO управляет ${legalName} (регистрационный номер в Таиланде ${company.registration}), ${company.address.ru}. В этих условиях «мы» — это компания, «вы» — любой пользователь сайта.`,
        'Пользуясь myUNO или отправляя через сайт заявку, вы принимаете эти условия. Если вы с ними не согласны, не пользуйтесь сайтом.',
      ] },
      { heading: 'Что предлагает myUNO', text: [
        'На myUNO собраны жильё, местные услуги, трансферы, впечатления и информация о недвижимости на Пхукете. Часть объектов и услуг мы ведём сами. Остальные предоставляют собственники, управляющие компании и независимые местные партнёры.',
        'В каждом предложении и подтверждении указано, кто оказывает услугу. По любой заявке через myUNO вашим контактом остаёмся мы.',
      ] },
      { heading: 'Заявки и бронирования', text: [
        'Заявка не закрепляет за вами даты или услугу. Пока бронирование не подтверждено, доступность и цены могут измениться.',
        'Бронирование становится обязательным только после письменного подтверждения в личном кабинете или от нашей команды, где указаны даты, гости, цена и применимые условия.',
      ] },
      { heading: 'Цены и оплата', text: [
        'Цена, валюта, залог, если он нужен, и получатель платежа указаны при оформлении и в подтверждении. В зависимости от предложения вы платите нам онлайн картой через платёжного провайдера или напрямую поставщику — так, как указано при оформлении.',
        'Перед оплатой проверьте получателя. Если реквизиты отличаются от подтверждения, не платите и сначала свяжитесь с нами. Мы никогда не запрашиваем данные карты в сообщениях.',
      ] },
      { heading: 'Отмена и изменения', text: [
        'Действуют условия отмены и изменения, указанные в подтверждении. Если в подтверждении их нет, свяжитесь с нами до поездки — мы уточним, что допускает поставщик.',
        'Положенный возврат перечисляется тем же способом, которым вы платили. Комиссии банка и платёжных систем могут удерживаться, если это указано в подтверждении.',
      ] },
      { heading: 'Ваши обязанности', text: [
        'Указывайте точные данные, соблюдайте правила проживания и законы Таиланда, бережно относитесь к жилью, транспорту и людям. Вы отвечаете за ущерб, причинённый вами или вашими гостями, в пределах залога и условий бронирования.',
        'Не используйте myUNO для незаконных материалов, не выдавайте себя за других людей и не мешайте работе сайта.',
      ] },
      { heading: 'Информация о недвижимости', text: [
        'Сведения об объектах, ценах, доходности и проектах носят ознакомительный характер. Это не оферта, не гарантия и не инвестиционная, юридическая или налоговая консультация. Окончательные условия подтверждают только документы продавца или застройщика.',
        'Когда мы помогаем с покупкой, мы можем получать комиссию от продавца или застройщика. Перед решением попросите квалифицированного независимого специалиста проверить документы и вашу ситуацию. Мы не юридическая фирма.',
      ] },
      { heading: 'ИИ-помощник и подбор жилья', text: [
        'Помощник и подбор жилья дают автоматические подсказки. Они могут быть неполными или ошибочными и не подтверждают наличие, цены или бронирование. Каждое бронирование подтверждает наша команда.',
        'Не вводите в эти инструменты номер паспорта, данные карты или сведения о здоровье.',
      ] },
      { heading: 'Экстренная информация', text: [
        'myUNO — не экстренная служба и не работает круглосуточно. В экстренной ситуации в Таиланде звоните 1669 — скорая, 191 — полиция, 1155 — туристическая полиция. Наша команда помогает, как только видит ваше сообщение.',
      ] },
      { heading: 'Ответственность', text: [
        'Мы разумно заботимся о точности информации и выбираем надёжных партнёров. В пределах, допустимых законом Таиланда, мы не отвечаем за косвенные убытки и за обстоятельства вне нашего разумного контроля.',
        'Ничто в этих условиях не ограничивает ответственность, которую нельзя ограничить по закону, и ваши права потребителя.',
      ] },
      { heading: 'Применимое право и споры', text: [
        'К этим условиям применяется право Таиланда. Если что-то пошло не так, сначала напишите нам — постараемся решить вопрос вместе. Неурегулированные споры рассматривают компетентные суды Таиланда.',
      ] },
      { heading: 'Изменения и контакты', text: [
        'Мы можем обновлять эти условия. Дата вверху показывает действующую версию. Для уже подтверждённых бронирований сохраняются условия, действовавшие на момент подтверждения.',
        `Вопросы по условиям: ${email}.`,
      ] },
    ],
    privacy: [
      { heading: 'Кто отвечает за ваши данные', text: [
        `Оператор персональных данных, обрабатываемых через myUNO, — ${legalName}, ${company.address.ru}. Вопросы и запросы о данных направляйте на ${email}.`,
      ] },
      { heading: 'Что мы собираем', text: [
        'Аккаунт: при входе через Google мы получаем имя, адрес электронной почты и фото профиля. В профиль можно добавить номер телефона.',
        'Заявки и бронирования: даты, число гостей, выбранная услуга, ваши сообщения и адреса для трансфера или доставки. Для экстренной заявки — местоположение, которое вы указали.',
        'Платежи: оплату картой обрабатывает платёжный провайдер. Мы получаем статус и сумму платежа, но не полный номер карты.',
        'Использование сайта: случайный идентификатор сеанса, открытые страницы и разделы, поисковые запросы и нажатые кнопки связи. Текст, похожий на телефон или email, удаляется до сохранения этих событий.',
        'ИИ-инструменты: то, что вы пишете помощнику или в подбор жилья, чтобы получить ответ.',
      ] },
      { heading: 'Зачем мы их используем', text: [
        'Чтобы отвечать на заявки, организовывать и подтверждать проживание и услуги, принимать оплату и вести учёт, связываться с вами по бронированию, защищать сайт и предотвращать мошенничество, а также улучшать myUNO.',
        'Основания — исполнение договора с вами, наш законный интерес в работе и развитии сервиса, требования закона и ваше согласие, когда его требует закон. Рекламные рассылки — только с вашего согласия.',
      ] },
      { heading: 'Кому мы их передаём', text: [
        'Поставщик, который оказывает услугу или предоставляет жильё, получает только данные, нужные для этого.',
        'По нашему поручению данные обрабатывают сервисы: Google (вход и база данных Firebase, хостинг Cloud, Карты и Gemini для ИИ-инструментов) и Stripe для оплаты картой. Они могут обрабатывать данные за пределами Таиланда с собственными договорными гарантиями.',
        'Государственным органам мы передаём данные только по требованию закона. Мы не продаём персональные данные.',
      ] },
      { heading: 'Ваш браузер', text: [
        'Сайт хранит в локальном хранилище браузера язык, валюту, незавершённые формы, избранное, идентификатор сеанса и то, откуда вы пришли на myUNO. Вход сохраняется через Firebase. Рекламных cookie и сторонних трекеров мы не используем.',
        'Это хранилище можно очистить в настройках браузера. Сайт продолжит работать, но черновики и настройки пропадут.',
      ] },
      { heading: 'Сколько мы храним данные', text: [
        'Пока аккаунт активен или пока данные нужны для цели, ради которой собраны. Записи о бронированиях и платежах храним столько, сколько требует бухгалтерское и налоговое законодательство Таиланда. Затем удаляем или храним только в обезличенном виде.',
      ] },
      { heading: 'Ваши права', text: [
        'Вы можете запросить доступ к данным или их копию, исправить, удалить, ограничить или возразить против обработки, перенести их в другой сервис и отозвать согласие. Напишите нам с адреса, привязанного к аккаунту. Ответим в течение 30 дней.',
        'Также можно подать жалобу в Офис комитета по защите персональных данных Таиланда (PDPC).',
      ] },
      { heading: 'Дети', text: [
        'myUNO не предназначен для несовершеннолетних. Заявки и бронирования за них оформляет родитель или опекун.',
      ] },
      { heading: 'Изменения', text: [
        'Мы обновим политику, когда изменятся наши услуги или порядок обработки данных. Дата вверху показывает действующую версию.',
      ] },
    ],
    company: [
      { heading: 'Чем занимается компания', text: [
        'Инвестиции в недвижимость и сделки, включая покупку на этапе строительства и перепродажу; управление недвижимостью; аренда; клининг; консьерж-сервис на Пхукете. IGNATEV CAPITAL — инвестиционный бренд компании. myUNO — её платформа для гостей, жителей и покупателей.',
      ] },
      { heading: 'Связь для гостей и покупателей', text: [
        'По вопросам жилья, услуг и недвижимости пишите нашей команде в WhatsApp или Telegram с любой страницы сайта.',
        `Официальные письма, счета и запросы о данных: ${email}.`,
      ] },
    ],
  },
};

export function companyFacts(lang: AboutLang) {
  const ru = lang === 'ru';
  const date = new Intl.DateTimeFormat(ru ? 'ru-RU' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(company.registered + 'T00:00:00Z'));
  return [
    [ru ? 'Наименование' : 'Registered name', `${company.legalName} (${company.thaiName})`],
    [ru ? 'Регистрационный номер' : 'Registration number', company.registration],
    [ru ? 'Дата регистрации' : 'Registered', date],
    [ru ? 'Уставный капитал' : 'Registered capital', company.capitalThb.toLocaleString('en-US') + ' THB'],
    [ru ? 'Офис' : 'Office', company.address[lang]],
    [ru ? 'Телефон компании' : 'Company phone', company.phone],
    ['Email', company.email],
    [ru ? 'Часы работы офиса' : 'Office hours', company.hours[lang]],
  ] as const;
}
