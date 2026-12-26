import {verifiedReview} from '../domain/realEstate';
import React, { useMemo, useState } from 'react';
import { Scale, ShieldCheck, ShieldAlert, Building2 } from 'lucide-react';
import type { PropertyComplex, ProjectBuilding, ProjectPhase, Tenure } from '../types';
import {
  THAI_RULES,
  estimatePurchaseCosts,
  minAllowedStayDays,
  publicTenure,
  quotaRemainingSqm,
  quotaUsedPct,
} from '../domain/realEstate';
import { useLanguage } from '../i18n';
import { useCurrency } from '../currency';

/**
 * What a foreign visitor needs to know before choosing: how short a stay is
 * allowed, what form of ownership is open, and what the purchase costs on top.
 * All numbers come from domain/realEstate.ts, never from this component.
 */
export default function ProjectLegalPanel({
  project,
  phases,
  buildings,
  referencePrice,
  referenceSqm,
}: {
  project: PropertyComplex;
  phases: ProjectPhase[];
  buildings: ProjectBuilding[];
  referencePrice?: number;
  referenceSqm?: number;
}) {
  const { t } = useLanguage();
  const { formatPrice } = useCurrency();
  // A home that is only rented has nothing to say about buying.
  const rentsOnly = !project.dealModes?.some((m) => m.startsWith('buy_')) && !(referencePrice && referencePrice > 0);
  const [tenure, setTenure] = useState<Tenure | null>(null);

  const legal = project.legal;
  const verified = verifiedReview(legal?.reviewedAt);
  const minDays = minAllowedStayDays(legal);
  const quota = buildings.find((b) => b.foreignQuota)?.foreignQuota;
  const sqm = referenceSqm && referenceSqm > 0 ? referenceSqm : 60;
  const { options, basis } = useMemo(
    () => publicTenure({ propertyClass: project.propertyClass, ownershipType: project.ownershipType, quota, unitSqm: sqm }),
    [project.propertyClass, project.ownershipType, quota, sqm]
  );
  const activeTenure = tenure && options.includes(tenure) ? tenure : options[0];
  const price = referencePrice && referencePrice > 0 ? referencePrice : 0;
  const costs = price > 0 ? estimatePurchaseCosts({ price, tenure: activeTenure }) : null;

  const tenureLabel: Record<Tenure, string> = {
    freehold: t('Полная собственность (фрихолд)', 'Freehold'),
    leasehold_30: t('Аренда 30 лет (leasehold)', '30-year leasehold'),
  };
  const basisNote = {
    land: t(
      'Иностранец не может владеть землёй в Таиланде. Виллу обычно оформляют в аренду на 30 лет с регистрацией договора. Форму сделки должен проверить юрист.',
      'Foreigners cannot own land in Thailand. A villa is usually held on a registered 30-year lease. Have a lawyer check the form of the deal.'
    ),
    quota_open: '',
    quota_full: t(
      'Квота иностранцев (49% площади) в этом здании выбрана. Остаётся аренда на 30 лет.',
      'The foreign quota (49% of the floor area) in this building is taken up. A 30-year lease remains.'
    ),
    quota_unknown: t(
      'Иностранцам может принадлежать до 49% площади дома. Остаток квоты для этого дома мы ещё не подтвердили, уточните его до резерва.',
      'Foreigners may own up to 49% of the building. We have not confirmed what is left of the quota here, so ask before you reserve.'
    ),
    stated_leasehold: t('Этот объект продаётся на условиях аренды на 30 лет.', 'This property is sold on a 30-year lease.'),
  }[basis];
  const lineLabel = {
    transfer_fee: t('Сбор за переоформление 2%', 'Transfer fee 2%'),
    seller_tax: t('Налог продавца (платит продавец)', 'Seller tax (paid by seller)'),
    lease_registration: t('Регистрация аренды 1.1%', 'Lease registration 1.1%'),
  } as const;

  return (
    <section className="space-y-4 pt-6 border-t border-line" id="project-legal">
      <div className="flex items-center gap-2">
        <Scale className="w-5 h-5 text-ink" />
        <h2 className="text-section text-ink">
          {t('Правила для иностранца', 'Rules for foreigners')}
        </h2>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div className="rounded-card border border-ink/[0.1] bg-white p-4 space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-ink">
            {verified ? (
              <ShieldCheck className="w-4 h-4 text-confirmed" />
            ) : (
              <ShieldAlert className="w-4 h-4 text-ochre" />
            )}
            {minDays <= 1
              ? t('Посуточная аренда разрешена', 'Nightly rental allowed')
              : t(`Минимальный срок аренды — ${minDays} дн.`, `Rentals from ${minDays} days`)}
          </div>
          <p className="text-xs text-muted">
            {minDays <= 1
              ? t(
                  'У объекта подтверждена лицензия отеля.',
                  'The project has a verified hotel licence.'
                )
              : t(
                  `По закону аренда короче ${THAI_RULES.hotelActMinStayDays} дней требует лицензии отеля. Для этого проекта она не подтверждена.`,
                  `Under Thai law a rental shorter than ${THAI_RULES.hotelActMinStayDays} days needs a hotel licence. This project has none verified.`
                )}
          </p>
          <p className="text-xs text-muted/80">
            {t('Проверка платформы: ', 'Platform check: ')}
            {legal?.reviewedAt ?? t('ещё не проводилась', 'not yet done')}
          </p>
        </div>

        {!rentsOnly && <div className="rounded-card border border-ink/[0.1] bg-white p-4 space-y-2">
          <div className="text-sm font-semibold text-ink">
            {t('Какая форма владения доступна', 'Ownership open to you')}
          </div>
          <div className="flex flex-wrap gap-2">
            {options.map((o) => (
              <button
                key={o}
                type="button"
                onClick={() => setTenure(o)}
                className={`px-3 py-1.5 rounded-ctl text-xs font-semibold cursor-pointer border ${
                  o === activeTenure
                    ? 'bg-ink text-white border-ink'
                    : 'bg-white text-ink border-ink/[0.15]'
                }`}
              >
                {tenureLabel[o]}
              </button>
            ))}
          </div>
          {basisNote && <p className="text-xs text-muted">{basisNote}</p>}
        </div>}
      </div>

      {costs && !rentsOnly && (
        <div className="rounded-card border border-ink/[0.1] bg-white p-4 space-y-2">
          <div className="text-sm font-semibold text-ink">
            {t('Расходы при покупке', 'Costs on top of the price')} · {formatPrice(price)}
          </div>
          <ul className="text-xs text-ink space-y-1">
            {costs.lines.map((l) => (
              <li key={l.key} className="flex justify-between gap-3">
                <span>{lineLabel[l.key]}</span>
                <span className="tabular-nums">
                  {l.buyerShare > 0
                    ? `${formatPrice(l.buyerShare)} ${t('на вас', 'yours')}`
                    : t('не ваши', 'not yours')}
                </span>
              </li>
            ))}
            <li className="flex justify-between gap-3 font-semibold border-t border-line pt-1">
              <span>{t('Итого с вас', 'Your total')}</span>
              <span className="tabular-nums">
                {formatPrice(costs.buyerTotal)} ({costs.buyerPct.toFixed(1)}%)
              </span>
            </li>
          </ul>
          <p className="text-xs text-muted">
            {t(
              'Оценка по типичному распределению сборов, условия обсуждаются. Окончательный расчёт — у юриста. Деньги из-за рубежа нужно оформить через форму FET.',
              'Estimate with the customary split; terms are negotiable. A lawyer gives the final figure. Money from abroad needs an FET form.'
            )}
          </p>
        </div>
      )}

      {(phases.length > 0 || buildings.length > 0) && (
        <div className="rounded-card border border-ink/[0.1] bg-white p-4 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-ink">
            <Building2 className="w-4 h-4" />
            {t('Фазы и корпуса', 'Phases and buildings')}
          </div>
          {phases.map((p) => (
            <div key={p.id} className="text-xs text-ink">
              <span className="font-semibold">{p.name}</span>
              {p.handoverQuarter ? ` · ${t('сдача', 'handover')} ${p.handoverQuarter}` : ''}
            </div>
          ))}
          {buildings.map((b) => (
            <div key={b.id} className="space-y-1">
              <div className="flex justify-between text-xs text-ink">
                <span className="font-semibold">{b.name}</span>
                <span>
                  {b.foreignQuota
                    ? `${t('иностранцам продано', 'sold to foreigners')} ${quotaUsedPct(b.foreignQuota).toFixed(0)}% ${t('площади из 49%', 'of area, cap 49%')} · ${t('осталось', 'left')} ${Math.round(quotaRemainingSqm(b.foreignQuota))} ${t('м²', 'sqm')}`
                    : t('квота не подтверждена', 'quota unconfirmed')}
                </span>
              </div>
              {b.foreignQuota && (
                <div className="h-1.5 rounded-full bg-ink/[0.08] overflow-hidden">
                  <div
                    className="h-full bg-ink"
                    style={{ width: `${Math.min(100, (b.foreignQuota.foreignSqm / (b.foreignQuota.totalSqm * THAI_RULES.foreignCondoQuota)) * 100)}%` }}
                  />
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
