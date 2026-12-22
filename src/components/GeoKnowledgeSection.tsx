import { policyFor } from '../domain/destinationPolicy';
import React from 'react';
import { DestinationConfig } from '../types';
import { useLanguage, localizeDestinationName, localizeDestinationCountry } from '../i18n';

interface GeoKnowledgeSectionProps {
  destination: DestinationConfig | undefined;
}

export default function GeoKnowledgeSection({ destination }: GeoKnowledgeSectionProps) {
  const { locale, t } = useLanguage();
  const destId = destination?.id || 'phuket';
  const name = localizeDestinationName(destId, destination?.name || 'Phuket', locale);
  const country = localizeDestinationCountry(destId, destination?.country || 'Thailand', locale);
  const policy = destination && policyFor(destination);
  const rental = policy?.str;
  const topVisa = destination?.visas?.[0];
  const condoRule = destination?.ownershipRules?.find((r) => r.assetType === 'condo');
  const villaRule = destination?.ownershipRules?.find((r) => r.assetType === 'villa');
  const thailand = destination?.flagUrl === 'TH' || destination?.country === 'Thailand';
  const ownership = thailand
    ? t(
        `В Таиланде иностранцам может принадлежать до ${condoRule?.quotaPercent ?? 49}% общей площади квартир в кондоминиуме. Перед покупкой проверьте, осталась ли свободная квота. Для виллы уточните права на землю и условия долгосрочной аренды. При аренде жилья согласуйте с владельцем, кто подаст уведомление TM30. Укажите в договоре сумму залога и условия его возврата.`,
        `Foreign ownership in a Thai condominium is limited to ${condoRule?.quotaPercent ?? 49}% of the total unit area. Check the remaining quota before buying. For villas, verify land rights and lease terms. When renting, agree who will file TM30 and document the deposit and refund terms.`
      )
    : [
        condoRule?.legalMechanism && t(`Для квартиры — ${condoRule.legalMechanism}.`, `Apartment — ${condoRule.legalMechanism}.`),
        villaRule?.legalMechanism && t(`Для виллы — ${villaRule.legalMechanism}.`, `Villa — ${villaRule.legalMechanism}.`),
        t('Перед сделкой проверьте права на жильё и землю с местным юристом. При аренде укажите в договоре сумму залога и условия его возврата.', 'Verify property and land rights with a local lawyer. For rentals, include the deposit and refund terms in the agreement.'),
      ].filter(Boolean).join(' ');
  const districts = (destination?.neighborhoods || [])
    .slice(0, 4)
    .map((n) => t(`${n.name} — в среднем ${n.averagePricePerMonth.toLocaleString('ru-RU')} $ в месяц`, `${n.name} ($${n.averagePricePerMonth.toLocaleString()}/mo avg)`))
    .join(' · ');

  const faqs = [
    {
      q: t(
        'Что проверить перед покупкой или арендой жилья?',
        `How do foreigners legally rent long-term housing or buy property in ${name}, ${country}?`
      ),
      a: ownership,
    },
    {
      q: t(
        'Что можно заказать до прилёта?',
        `What arrival fast-track, transfer, and mobility options are available upon landing in ${name}?`
      ),
      a: t(
        'Можно заказать трансфер из аэропорта, встречу и сопровождение для быстрого прохода в аэропорту (Fast Track), консультацию по прохождению границы до вылета и доставку машины к жилью. Для морской прогулки можно арендовать яхту или катамаран с лицензированным экипажем. Ориентиры цен указаны в карточках услуг, условия уточните до заказа. Fast Track и консультация не гарантируют въезд.',
        'You can book an airport transfer, a Fast Track meet-and-assist escort, a border entry consultation before you fly, and car delivery to your stay. For a day at sea, licensed crewed yachts and catamarans are available. Reference prices are on each service card; confirm terms before ordering. Neither Fast Track nor the consultation guarantees entry.'
      ),
    },
    {
      q: t(
        'Где проверить условия получения визы?',
        `Which visa pathways and everyday household services are supported in ${name}?`
      ),
      a: [
        topVisa && topVisa.label,
        t('В консульстве уточните, кому подходит виза, какие документы нужны, сколько времени займёт оформление и какой сбор нужно заплатить.', 'Confirm eligibility, duration and fees with the consulate.'),
        policy?.visaSource,
      ].filter(Boolean).join(' '),
    },
    {
      q: t('Можно ли снять жильё на несколько дней?', 'What are the short-term rental rules?'),
      a: !rental || rental.status === 'review'
        ? t('Уточните у местных властей, разрешена ли краткосрочная аренда и на какой срок можно снять жильё.',
            'Confirm rental permissions and minimum stay with local authorities.')
        : [
            rental.status === 'prohibited' ? t('Краткосрочная аренда запрещена.', 'Prohibited.') :
              rental.status === 'licensed' ? t('У арендодателя должна быть лицензия.', 'Licence required.') : t('Есть ограничения.', 'Restrictions apply.'),
            rental.status !== 'prohibited' && rental.minimumNights &&
              t(`Минимум ночей — ${rental.minimumNights}.`, `Minimum nights — ${rental.minimumNights}.`),
            rental.requirements, rental.source,
          ].filter(Boolean).join(' '),
    },
    {
      q: t(
        districts ? 'Сколько стоит аренда в разных районах?' : 'Как выбрать район?',
        `What are the top residential and investment districts in ${name}?`
      ),
      a:
        districts ||
        t(
          'Сравните время в пути до работы, школы, магазинов и клиник. Если планируете сдавать жильё, проверьте, как меняется спрос по сезонам.',
          'Key districts include coastal villa corridors and walkable remote-work neighborhoods vetted for school proximity and local infrastructure.'
        ),
    },
  ];

  return (
    <section
      aria-label={t(`Жильё и местные правила · ${name}`, `${name} Local Living & Legal Guide`)}
      className="bg-white border border-line rounded-card p-6 md:p-8 space-y-6 shadow-[0_2px_16px_rgba(20,23,26,0.04)]"
    >
      <div className="border-b border-line pb-4 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-brand">
            {name}, {country} ·{' '}
            {t('Коротко о главном', 'Local Living & Legal Reference')}
          </p>
          <h2 className="text-section text-ink mt-1">
            {t(
              'Жильё, визы и местные правила',
              `Essential Legal, Mobility & Living Facts for Foreigners in ${name}`
            )}
          </h2>
        </div>
        <span className="text-xs text-muted shrink-0">
          {destination?.localizationKeys?.taxLabel || t('Местный налог', 'Local VAT')} ·{' '}
          {t('Дождитесь подтверждения брони', 'Bookings confirmed by our team')}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {faqs.map((item, idx) => (
          <article
            key={idx}
            className="bg-mist border border-ink/[0.06] rounded-card p-5 space-y-2"
          >
            <h3 className="text-subhead text-ink">
              {item.q}
            </h3>
            <p className="text-xs text-muted leading-relaxed">{item.a}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
