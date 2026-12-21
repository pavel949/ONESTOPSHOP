import { marketLabel } from '../domain/marketCopy';
import React from 'react';
import { partnerLanes } from './PartnerLanes';
import type { onboardingTotals } from '../../server/marketSignals';
import { onboardingSide, type OnboardingKind } from '../domain/onboardingSignals';
import { useLanguage } from '../i18n';

type Report = ReturnType<typeof onboardingTotals>;

export function OnboardingSignals({ data }: { data: Report }) {
  const { t, locale } = useLanguage();
  const labels: Record<OnboardingKind, string> = {
    stays: marketLabel(t,'stays'),
    investments: t('Покупка недвижимости', 'Homes for sale'),
    experiences: marketLabel(t,'experiences'),
    services: marketLabel(t,'services'),
    situations: t('Особенные ситуации', 'Special situations'),
    concierge: t('Консьерж', 'Concierge'),
    property_owner: t('Собственник', 'Property owner'),
    management_company: t('Управляющая компания', 'Property manager'),
    experience_operator: t('Организатор впечатлений', 'Experience operator'),
    service_provider: t('Поставщик услуг', 'Service provider'),
  };
  const lanes = partnerLanes(t);
  const percent = new Intl.NumberFormat(locale, {style: 'percent', maximumFractionDigits: 1});
  const friction = (row: Report['demand']) => (
    <dl className="text-sm grid grid-cols-[1fr_auto] gap-x-2 text-stone-700">
      <dt>{t('Запрошен вход', 'Sign-in prompted')}</dt><dd>{row.authGate}</dd>
      <dt>{t('Продолжили оформление', 'Resumed')}</dt><dd>{row.resumed}</dd>
      <dt>{t('Ошибка заполнения', 'Validation issue')}</dt><dd>{row.blocked}</dd>
    </dl>
  );
  return (
    <section className="space-y-2">
      <h3 className="font-semibold text-lg">{t('От выбора до заявки', 'From first choice to submission')}</h3>
      <div className="grid gap-3 md:grid-cols-2">
        {(['demand', 'supply'] as const).map((side) => {
          const row = data[side];
          return (
            <article className="min-w-0 border rounded-xl p-3 space-y-2" key={side}>
              <h4 className="font-semibold">
                {side === 'demand' ? t('Клиенты', 'Customers') : t('Партнёры', 'Partners')}
              </h4>
              {row.started ? (
                <>
                  <div>
                    <strong className="text-xl">{percent.format(row.submitted / row.started)}</strong>
                    <p>
                      {side === 'demand'
                        ? t('Отправили обращение или заказ', 'Sent a request or order')
                        : t('Отправили анкету', 'Submitted an application')}
                      {' · '}{row.submitted} / {row.started}
                    </p>
                  </div>
                  {friction(row)}
                  <details>
                    <summary className="cursor-pointer py-3 font-medium text-teal-900">
                      {t('По первому выбору', 'By first choice')}
                    </summary>
                    {data.choices.filter((item) => onboardingSide(item.kind) === side).map((item) => (
                      <div className="border-t py-2" key={item.kind + ':' + (item.channel || '')}>
                        <p className="flex justify-between gap-2 font-medium">
                          {item.channel ? lanes[item.channel].title : labels[item.kind]}
                          <span className="whitespace-nowrap">{item.submitted} / {item.started}</span>
                        </p>
                        {friction(item)}
                      </div>
                    ))}
                  </details>
                </>
              ) : <p>{t('За период не зафиксирован выбор направления.', 'No explicit choice recorded in this period.')}</p>}
            </article>
          );
        })}
      </div>
      <p className="text-sm text-stone-600">
        {t(
          'Считаем сеансы с явным выбором за период. Заявку относим к первому выбору клиента или партнёра в этом регионе, даже если направление затем изменилось. Вход, возврат и ошибки могут пересекаться. Оплату и публикацию проверяйте отдельно.',
          'Counts sessions with an explicit choice in this period. A later submission in the region counts under the first customer or partner choice, even if the category changed. Sign-in, resume and issue counts can overlap. Check payments and publication separately.'
        )}
      </p>
    </section>
  );
}
