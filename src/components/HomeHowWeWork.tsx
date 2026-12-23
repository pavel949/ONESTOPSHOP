import React from 'react';
import { MessageCircle } from 'lucide-react';
import { useLanguage } from '../i18n';
import { buildAdminWhatsAppUrl } from '../utils/contactRouting';

interface HomeHowWeWorkProps {
  destinationName: string;
}

export const HomeHowWeWork: React.FC<HomeHowWeWorkProps> = ({
  destinationName,
}) => {
  const { t } = useLanguage();

  const steps = [
    {
      title: t('1. Расскажите, что нужно', '1. Tell us what you need'),
      body: t(
        'Укажите даты, желаемый район, бюджет и особые пожелания.',
        'Share dates, preferred area, budget, and any special requests.'
      ),
    },
    {
      title: t(
        '2. Команда подтвердит даты и итог',
        '2. The team confirms availability & total'
      ),
      body: t(
        'Мы проверяем наличие напрямую у собственника и фиксируем финальную цену.',
        'We verify dates directly with the owner and confirm the final price.'
      ),
    },
    {
      title: t('3. Вы подтверждаете и бронируете', '3. You confirm and lock it in'),
      body: t(
        'Без списания при запросе — оплата только после подтверждения бронирования.',
        'No instant charge on inquiry—you only pay once the booking confirmation arrives.'
      ),
    },
  ];

  const requestUrl = buildAdminWhatsAppUrl(
    t(
      `Здравствуйте. Хочу оставить запрос: ${destinationName}.`,
      `Hello, I would like to send a request for ${destinationName}.`
    )
  );

  return (
    <section
      id="how-we-work"
      data-home-how=""
      aria-label={t('Как мы работаем', 'How we work')}
      className="rounded-sheet bg-navy-surface text-navy-ink p-6 sm:p-8 lg:p-10 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center"
    >
      <div className="lg:col-span-5 flex flex-col gap-4 items-start">
        <h2 className="text-section text-navy-ink">
          {t('Как мы работаем', 'How we work')}
        </h2>
        <p className="text-sm sm:text-base text-navy-muted leading-relaxed">
          {t(
            'Команда myUNO на Пхукете сопровождает запрос от первого сообщения до заселения.',
            'The myUNO team in Phuket handles your request from first inquiry to check-in.'
          )}
        </p>
        <a
          href={requestUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 w-full sm:w-auto items-center justify-center gap-2 rounded-full bg-white px-5 text-sm font-semibold text-navy-surface hover:bg-ocean-50 transition-colors"
        >
          <MessageCircle className="size-4 shrink-0" strokeWidth={1.85} aria-hidden="true" />
          <span>{t('Отправить запрос', 'Send a request')}</span>
        </a>
      </div>

      <div className="lg:col-span-7 flex flex-col gap-3">
        {steps.map((step) => (
          <div
            key={step.title}
            className="rounded-card bg-navy-panel p-4 sm:p-5 space-y-1"
          >
            <h3 className="text-sm font-semibold text-navy-ink">
              {step.title}
            </h3>
            <p className="text-sm text-navy-muted leading-relaxed">
              {step.body}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
};
