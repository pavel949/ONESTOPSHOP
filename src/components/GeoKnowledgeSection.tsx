import { policyFor } from '../domain/destinationPolicy';
import React from 'react';
import { DestinationConfig } from '../types';
import { useLanguage, localizeDestinationName, localizeDestinationCountry } from '../i18n';

interface GeoKnowledgeSectionProps {
  destination: DestinationConfig | undefined;
}

export default function GeoKnowledgeSection({ destination }: GeoKnowledgeSectionProps) {
  const { lang, t } = useLanguage();
  const destId = destination?.id || 'phuket';
  const name = localizeDestinationName(destId, destination?.name || 'Phuket', lang);
  const country = localizeDestinationCountry(destId, destination?.country || 'Thailand', lang);
  const policy = destination && policyFor(destination);
  const rental = policy?.str;
  const topVisa = destination?.visas?.[0];
  const condoRule = destination?.ownershipRules?.find((r) => r.assetType === 'condo');
  const villaRule = destination?.ownershipRules?.find((r) => r.assetType === 'villa');
  const districts = (destination?.neighborhoods || [])
    .slice(0, 4)
    .map((n) => `${n.name} ($${n.averagePricePerMonth.toLocaleString()}${t('/мес', '/mo avg')})`)
    .join(' · ');

  const faqs = [
    {
      q: t(
        `Как безопасно снять жильё на долгий срок или купить недвижимость (${name}, ${country})?`,
        `How do foreigners legally rent long-term housing or buy property in ${name}, ${country}?`
      ),
      a: t(
        `В кондоминиумах иностранцам доступна прямая собственность (Freehold) до ${
          condoRule?.quotaPercent ?? 49
        }% площади здания (${
          condoRule?.legalMechanism || 'Freehold Title Deed'
        }), а виллы с землёй оформляются через регистрируемый долгосрочный лизхолд (${
          villaRule?.legalMechanism || '30-year registered leasehold'
        }). При долгосрочной аренде мы оформляем регистрацию TM30, условия депозита фиксируются в договоре.`,
        `Condominiums allow ${
          condoRule?.quotaPercent ?? 49
        }% foreign freehold ownership (${
          condoRule?.legalMechanism || 'Freehold Title Deed'
        }), whereas landed villas utilize ${
          villaRule?.legalMechanism || '30-year registered leasehold'
        }. Long-stay rentals on One-Stop Abroad include TM30 / local police address registration and refundable deposit protection.`
      ),
    },
    {
      q: t(
        `Как заказать встречу в аэропорту, трансфер, авто или яхту (${name})?`,
        `What arrival fast-track, transfer, and mobility options are available upon landing in ${name}?`
      ),
      a: t(
        'Заранее можно заказать Fast Track — паспортный контроль без очереди (от $85–95), трансфер на Toyota Alphard или Mercedes V-Class (от $40–65), авто с доставкой к вилле и яхту или катамаран с лицензированным экипажем.',
        'Visitors can book airport VIP fast-track immigration escort (from $85–$95), private Alphard/V-Class airport transfers (from $40–$65), insured luxury SUVs delivered to their villa, and licensed crewed yacht charters from local marinas.'
      ),
    },
    {
      q: t(
        `С какими визами и бытовыми вопросами мы помогаем (${name})?`,
        `Which visa pathways and everyday household services are supported in ${name}?`
      ),
      a: [
        topVisa && topVisa.label,
        t('Уточните сроки, требования и сборы в консульстве.', 'Confirm eligibility, duration and fees with the consulate.'),
        policy?.visaSource,
      ].filter(Boolean).join(' '),
    },
    {
      q: t('Какие правила краткосрочной аренды действуют?', 'What are the short-term rental rules?'),
      a: !rental || rental.status === 'review'
        ? t('Уточните разрешение на аренду и минимальный срок у местных властей.',
            'Confirm rental permissions and minimum stay with local authorities.')
        : [
            rental.status === 'prohibited' ? t('Запрещена.', 'Prohibited.') :
              rental.status === 'licensed' ? t('Нужна лицензия.', 'Licence required.') : t('Есть ограничения.', 'Restrictions apply.'),
            rental.status !== 'prohibited' && rental.minimumNights &&
              t(`Минимум ночей — ${rental.minimumNights}.`, `Minimum nights — ${rental.minimumNights}.`),
            rental.requirements, rental.source,
          ].filter(Boolean).join(' '),
    },
    {
      q: t(
        `Какие районы лучше выбрать для жизни и инвестиций (${name})?`,
        `What are the top residential and investment districts in ${name}?`
      ),
      a:
        districts ||
        t(
          'Прибрежные районы с развитой инфраструктурой, международными школами и высокой круглогодичной загрузкой аренды.',
          'Key districts include coastal villa corridors and walkable remote-work neighborhoods vetted for school proximity and local infrastructure.'
        ),
    },
  ];

  return (
    <section
      aria-label={t(`Жизнь и законы: ${name}`, `${name} Local Living & Legal Guide`)}
      className="bg-white border border-[#14171A]/[0.08] rounded-2xl p-6 md:p-8 space-y-6 shadow-[0_2px_16px_rgba(20,23,26,0.04)]"
    >
      <div className="border-b border-[#14171A]/[0.08] pb-4 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#0F4C4C]">
            {name}, {country} ·{' '}
            {t('Коротко о главном', 'Local Living & Legal Reference')}
          </p>
          <h2 className="text-section text-[#14171A] mt-1">
            {t(
              `Важные факты о праве, визах и жизни: ${name}`,
              `Essential Legal, Mobility & Living Facts for Foreigners in ${name}`
            )}
          </h2>
        </div>
        <span className="text-xs text-[#5E666E] shrink-0">
          {destination?.localizationKeys?.taxLabel || t('Местный налог', 'Local VAT')} ·{' '}
          {t('Бронь подтверждает команда', 'Bookings confirmed by our team')}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {faqs.map((item, idx) => (
          <article
            key={idx}
            className="bg-[#FAF8F4] border border-[#14171A]/[0.06] rounded-xl p-5 space-y-2"
          >
            <h3 className="text-subhead text-[#14171A]">
              {item.q}
            </h3>
            <p className="text-xs text-[#5E666E] leading-relaxed">{item.a}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
