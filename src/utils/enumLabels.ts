/**
 * Single source of truth for rendering stored enum values (statuses, categories, tracks…)
 * to people. Never render a raw enum like `in_progress` in the UI — call enumLabel().
 */
type Translate = (ru: string, en: string) => string;

const LABELS: Record<string, [ru: string, en: string]> = {
  // Lifecycle statuses (bookings, tickets, invoices, enquiries, SOS, partners, KYC)
  pending: ['Ожидает', 'Pending'],
  escrow: ['Оплачено', 'Paid'],
  active: ['Активно', 'Active'],
  completed: ['Завершено', 'Completed'],
  cancelled: ['Отменено', 'Cancelled'],
  assigned: ['Назначено', 'Assigned'],
  in_progress: ['В работе', 'In progress'],
  unpaid: ['Не оплачено', 'Unpaid'],
  paid: ['Оплачено', 'Paid'],
  refunded: ['Возврат', 'Refunded'],
  new: ['Новое', 'New'],
  replied: ['Есть ответ', 'Replied'],
  scheduled: ['Запланировано', 'Scheduled'],
  closed: ['Закрыто', 'Closed'],
  in_review: ['На рассмотрении', 'In review'],
  reserved: ['Забронировано', 'Reserved'],
  available: ['Доступно', 'Available'],
  sold: ['Продано', 'Sold'],
  dispatched: ['Команда в пути', 'Dispatched'],
  on_site: ['На месте', 'On site'],
  resolved: ['Решено', 'Resolved'],
  approved: ['Одобрено', 'Approved'],
  rejected: ['Отклонено', 'Rejected'],
  suspended: ['Приостановлено', 'Suspended'],
  missing: ['Не загружен', 'Missing'],
  uploaded: ['Загружен', 'Uploaded'],
  verified: ['Проверен', 'Verified'],
  // KYC document types
  passport: ['Паспорт', 'Passport'],
  lease: ['Договор аренды', 'Lease'],
  proof_of_funds: ['Подтверждение средств', 'Proof of funds'],
  id_card: ['Удостоверение личности', 'ID card'],
  selfie: ['Селфи', 'Selfie'],
  // SOS team shifts
  on_duty: ['На дежурстве', 'On duty'],
  busy: ['Занят', 'Busy'],
  off_duty: ['Не на смене', 'Off duty'],
  // Check-in methods
  smart_lock: ['Электронный замок', 'Smart lock'],
  host_greet: ['Встретим на месте', 'We meet you'],
  reception: ['Стойка регистрации', 'Reception'],
  keybox: ['Сейф с ключом', 'Key safe'],
  // Deal modes
  rent_short: ['Посуточно', 'Nightly'],
  rent_long: ['Помесячно', 'Monthly'],
  buy_new: ['Новостройка', 'New build'],
  buy_resale: ['Вторичное жильё', 'Resale'],
  buy_assignment: ['Переуступка', 'Assignment'],
  // Property classes
  hotel: ['Отель', 'Hotel'],
  resort: ['Курорт', 'Resort'],
  condo: ['Кондо', 'Condo'],
  villa: ['Вилла', 'Villa'],
  serviced_apartment: ['Апарт-отель', 'Serviced apartment'],
  townhouse: ['Таунхаус', 'Townhouse'],
  land: ['Участок', 'Land'],
  // Partner tiers & tracks
  pending_review: ['На проверке', 'Pending review'],
  verified_partner: ['Проверенный партнёр', 'Verified partner'],
  exclusive_managed: ['Под нашим управлением', 'Exclusive managed'],
  property_owner: ['Владелец недвижимости', 'Property owner'],
  service_provider: ['Поставщик услуг', 'Service provider'],
  experience_operator: ['Оператор впечатлений', 'Experience operator'],
  // Urgency
  urgent: ['Срочно', 'Urgent'],
  planned: ['Планово', 'Planned'],
  relocation: ['Переезд', 'Relocation'],
  critical: ['Критично', 'Critical'],
  high: ['Высокая', 'High'],
  standard: ['Обычная', 'Standard'],
  // Enquiry types
  property_question: ['Вопрос по объекту', 'Property question'],
  booking_inquiry: ['Запрос на бронь', 'Booking inquiry'],
  rental_booking: ['Аренда', 'Rental booking'],
  purchase_inquiry: ['Покупка', 'Purchase inquiry'],
  service_enquiry: ['Запрос услуги', 'Service enquiry'],
  experience_enquiry: ['Запрос впечатления', 'Experience enquiry'],
  life_before: ['Перед поездкой', 'Before you travel'],
  life_here: ['На острове', 'On the island'],
  life_move: ['Переезд', 'Moving here'],
  life_live: ['Живу здесь', 'Living here'],
  life_own: ['Свой дом', 'Own home'],
  life_biz: ['Бизнес', 'Business'],
  life_situation: ['Жизненная ситуация', 'Life situation'],
  partner_application: ['Заявка партнёра', 'Partner application'],
  // Billing & payment
  rental: ['Аренда', 'Rental'],
  service: ['Услуга', 'Service'],
  subscription: ['Подписка', 'Subscription'],
  investment: ['Инвестиция', 'Investment'],
  card: ['Карта', 'Card'],
  promptpay_qr: ['PromptPay QR', 'PromptPay QR'],
  apple_pay: ['Apple / Google Pay', 'Apple / Google Pay'],
  bank_wire: ['Банковский перевод', 'Bank wire'],
  manager_invoice: ['Счёт от менеджера', 'Manager invoice'],
  // Service categories
  legal: ['Юристы', 'Legal'],
  tax: ['Налоги', 'Tax'],
  visa: ['Визы', 'Visa'],
  cleaning: ['Уборка', 'Cleaning'],
  driver: ['Водитель', 'Driver'],
  tutor: ['Репетитор', 'Tutor'],
  fast_track: ['Fast-Track', 'Fast-Track'],
  transfer: ['Трансфер', 'Transfer'],
  household: ['Хозяйство', 'Household'],
  business: ['Бизнес', 'Business'],
  auto_rental: ['Аренда авто и байков', 'Car & motorbike rental'],
  developer: ['Застройщик', 'Developer'],
  // Distance / landmark categories
  beach: ['Пляж', 'Beach'],
  airport: ['Аэропорт', 'Airport'],
  school: ['Школа', 'School'],
  shopping: ['Шопинг', 'Shopping'],
  hospital: ['Больница', 'Hospital'],
  dining: ['Рестораны', 'Dining'],
  // Emergency categories
  medical: ['Медицина', 'Medical'],
  property_emergency: ['Авария в доме', 'Property emergency'],
  airport_crisis: ['Проблема в аэропорту', 'Airport crisis'],
  general_sos: ['SOS', 'General SOS'],
  // Relocation task categories
  housing: ['Жильё', 'Housing'],
  schools: ['Школы', 'Schools'],
  banking: ['Банк', 'Banking'],
  healthcare: ['Медицина', 'Healthcare'],
  arrival: ['Прилёт', 'Arrival'],
  yacht: ['Яхта', 'Yacht'],
  car: ['Автомобиль', 'Car'],
};

export function enumLabel(value: string | null | undefined, t: Translate): string {
  if (!value) return '—';
  // A request from the trip plan lists its steps after the colon; staff read their names in the subject.
  if (value.startsWith('trip:')) return t('План поездки', 'Trip plan');
  const hit = LABELS[value];
  if (hit) return t(hit[0], hit[1]);
  // Unknown values (custom verticals etc.): humanize instead of leaking snake_case.
  const human = value.replace(/[_-]+/g, ' ').trim();
  return human.charAt(0).toUpperCase() + human.slice(1);
}

type T = (ru: string, en: string) => string;

/** "Completed 2022" / "Q4 2026" → a phrase in the reader's language. */
export function handoverLabel(quarter: string, t: T): string {
  const done = quarter.match(/^\s*completed\s*(.*)$/i);
  if (done) return t(`Сдан ${done[1]}`.trim(), `Completed ${done[1]}`.trim());
  return t(`Сдача ${quarter}`, `Handover ${quarter}`);
}

/** Promo badge from structured fields, so it never depends on one language's copy. */
export function promoBadge(
  promo: { placement: string; discountPct?: number },
  t: T
): string {
  const label =
    promo.placement === 'special_deal'
      ? t('Акция', 'Special deal')
      : promo.placement === 'featured_pin'
        ? t('Выбор платформы', 'Editor’s pick')
        : t('Спецпредложение', 'Featured offer');
  return promo.discountPct ? `${label} · −${promo.discountPct}%` : label;
}

/** ISO date or timestamp → dd.mm.yyyy in Russian, ISO in English; unknown text passes through. */
export function humanDate(value: string | null | undefined, lang: 'ru' | 'en' = 'ru'): string {
  if (!value) return '—';
  const m = String(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return String(value);
  return lang === 'ru' ? `${m[3]}.${m[2]}.${m[1]}` : `${m[1]}-${m[2]}-${m[3]}`;
}
