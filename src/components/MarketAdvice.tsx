import { niches, type Niche } from '../domain/marketHubs';
import { marketNames } from '../domain/marketCopy';
import { useLanguage } from '../i18n';

type Guide = {
  title: [string, string];
  points: [string, string][];
  extras: Niche[1][];
};

const guides: Record<keyof typeof marketNames, Guide> = {
  stays: {
    title: ['Перед бронированием жилья', 'Before booking a stay'],
    points: [
      [
        'Укажите даты и число гостей. Сравните стоимость за весь срок, включая уборку, залог и коммунальные расходы.',
        'Enter dates and guests. Compare the full stay cost, including cleaning, deposit and utilities.',
      ],
      [
        'Для отеля проверьте категорию номера и питание. Для виллы или квартиры уточните правила комплекса, время заезда и условия отмены.',
        'Check room type and meals for hotels. For villas and apartments, check property rules, check-in and cancellation terms.',
      ],
    ],
    extras: ['transfers', 'car-rental', 'tours'],
  },
  experiences: {
    title: ['Перед выбором программы', 'Before choosing an experience'],
    points: [
      [
        'Проверьте, за кого указана цена. Для частной прогулки уточните вместимость, для экскурсии — стоимость детских билетов.',
        'Check whether pricing is per person or group. Confirm capacity for private trips and child tickets for tours.',
      ],
      [
        'Сверьте место встречи, время возвращения и трансфер. Для морских прогулок уточните условия переноса из-за погоды.',
        'Check meeting point, return time and pickup. Ask how weather changes affect boat trips.',
      ],
    ],
    extras: ['transfers', 'restaurants', 'flowers'],
  },
  services: {
    title: [
      'Что согласовать с исполнителем',
      'What to confirm with the provider',
    ],
    points: [
      [
        'Укажите район, удобное время и объём работ. Уточните, включены ли выезд, материалы и доставка.',
        'Share the area, time and scope. Check travel, materials and delivery charges.',
      ],
      [
        'Для регулярной услуги сравните цену за месяц и число визитов. Перед оплатой согласуйте итоговую сумму и правила переноса.',
        'For recurring services compare monthly price and visits. Confirm the total and rescheduling terms before paying.',
      ],
    ],
    extras: ['restaurants', 'tours'],
  },
  situations: {
    title: ['Как подготовить обращение', 'Preparing a request'],
    points: [
      [
        'Опишите, что произошло, где вы находитесь и когда нужна помощь. Не отправляйте коды из СМС и банковские данные.',
        'Describe what happened, your location and deadline. Never send verification codes or bank details.',
      ],
      [
        'При угрозе жизни сначала обратитесь в местные экстренные службы. Не ждите ответа на заявку.',
        'For immediate danger, call local emergency services first. Do not wait for a reply.',
      ],
    ],
    extras: [],
  },
};
export default function MarketAdvice({
  tab,
  open,
  urgent,
}: {
  tab: string;
  open: (n: Niche) => void;
  urgent: boolean;
}) {
  const { lang, t } = useLanguage();
  if (!Object.hasOwn(guides, tab)) return null;
  const guide = guides[tab as keyof typeof guides];
  return (
    <section
      className="my-6 border-t border-line pt-5 space-y-4"
      aria-labelledby="booking-tips"
    >
      <h2 id="booking-tips" className="text-xl font-semibold">
        {t(...guide.title)}
      </h2>
      <div className="grid gap-3 sm:grid-cols-2 text-sm leading-relaxed text-muted">
        {guide.points.map((point) => (
          <p key={point[1]}>{t(...point)}</p>
        ))}
      </div>
      {!urgent && guide.extras.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-semibold mr-2">
            {t('Может пригодиться', 'You may also need')}
          </span>
          {guide.extras.map((id) => {
            const link = niches.find((n) => n[1] === id);
            return (
              link && (
                <button
                  key={id}
                  type="button"
                  onClick={() => open(link)}
                  className="min-h-11 px-4 rounded-xl text-brand bg-teal-50 text-sm font-semibold hover:underline"
                >
                  {link[lang === 'ru' ? 2 : 3]} →
                </button>
              )
            );
          })}
        </div>
      )}
    </section>
  );
}
