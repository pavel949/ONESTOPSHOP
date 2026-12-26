import React from 'react';
import { ChevronDown } from 'lucide-react';
import { useLanguage } from '../i18n';

/** The usual questions, closed until asked. */
export function FaqList({ firstOpen = false }: { firstOpen?: boolean }) {
  const { t } = useLanguage();

  const items = [
    {
      q: t(
        'Как арендовать жильё на Пхукете через myUNO?',
        'How do I rent a home in Phuket with myUNO?'
      ),
      a: t(
        'Отправьте запрос с датами, районом и составом гостей. Наша команда на Пхукете напрямую подтвердит наличие и итоговые условия у собственника.',
        'Send a request with your dates, preferred area, and group size. Our Phuket team confirms availability and final terms directly with the owner.'
      ),
    },
    {
      q: t(
        'Запрос сразу бронирует объект?',
        'Does a request reserve the home?'
      ),
      a: t(
        'Нет. Сначала мы проверяем даты и финальные условия; проживание фиксируется только после того, как вы подтвердите предложение.',
        'No. A request checks availability and final terms first; your stay is reserved once you approve the confirmation.'
      ),
    },
    {
      q: t(
        'На каких языках говорит команда?',
        'Which languages does the team speak?'
      ),
      a: t(
        'Команда на острове помогает гостям и собственникам на английском, русском и тайском языках.',
        'Our on-island team supports guests and owners in English, Russian, and Thai.'
      ),
    },
  ];

  return (
    <div className="divide-y divide-line border-y border-line">
      {items.map((item, idx) => (
        <details key={item.q} open={firstOpen && idx === 0} className="group py-4">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-4 [&::-webkit-details-marker]:hidden">
            <span className="text-base font-semibold text-ink">
              {item.q}
            </span>
            <ChevronDown
              className="size-4 shrink-0 text-muted transition-transform duration-150 group-open:rotate-180"
              aria-hidden="true"
            />
          </summary>
          <p className="pt-2 pr-6 text-sm text-muted leading-relaxed">
            {item.a}
          </p>
        </details>
      ))}
    </div>
  );
}

export const HomeFaq: React.FC = () => {
  const { t } = useLanguage();
  return (
    <section
      data-home-faq=""
      aria-label={t('Вопросы и ответы', 'Questions and answers')}
      className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-10 items-start"
    >
      <div className="lg:col-span-4 space-y-2">
        <h2 className="text-section text-ink">
          {t('Вопросы и ответы', 'Questions and answers')}
        </h2>
        <p className="text-sm text-muted leading-relaxed">
          {t(
            'Коротко о депозитах, ценах и том, как команда на Пхукете подтверждает бронирования.',
            'Clear answers on deposits, pricing, and how our Phuket team confirms bookings.'
          )}
        </p>
      </div>

      <div className="lg:col-span-8">
        <FaqList firstOpen />
      </div>
    </section>
  );
};
