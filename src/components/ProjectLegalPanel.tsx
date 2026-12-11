import React, { useEffect, useMemo, useState } from 'react';
import { Scale, ShieldCheck, ShieldAlert, Building2 } from 'lucide-react';
import type { PropertyComplex, ProjectBuilding, ProjectPhase, Tenure } from '../types';
import {
  THAI_RULES,
  estimatePurchaseCosts,
  foreignTenureOptions,
  minAllowedStayDays,
  quotaRemainingSqm,
  quotaUsedPct,
} from '../domain/realEstate';
import { fetchPropertyStructure } from '../services/propertyStructure';
import { useLanguage } from '../i18n';
import { useCurrency } from '../currency';

/**
 * What a foreign visitor needs to know before choosing: how short a stay is
 * allowed, what form of ownership is open, and what the purchase costs on top.
 * All numbers come from domain/realEstate.ts, never from this component.
 */
export default function ProjectLegalPanel({
  project,
  referencePrice,
  referenceSqm,
}: {
  project: PropertyComplex;
  referencePrice?: number;
  referenceSqm?: number;
}) {
  const { t } = useLanguage();
  const { formatPrice } = useCurrency();
  const [phases, setPhases] = useState<ProjectPhase[]>([]);
  const [buildings, setBuildings] = useState<ProjectBuilding[]>([]);
  const [tenure, setTenure] = useState<Tenure | null>(null);

  useEffect(() => {
    let alive = true;
    fetchPropertyStructure(project.id)
      .then((s) => {
        if (!alive) return;
        setPhases(s.phases);
        setBuildings(s.buildings);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [project.id]);

  const legal = project.legal;
  const verified = Boolean(legal?.reviewedAt);
  const minDays = minAllowedStayDays(legal);
  const quota = buildings.find((b) => b.foreignQuota)?.foreignQuota;
  const sqm = referenceSqm && referenceSqm > 0 ? referenceSqm : 60;
  const options = useMemo(
    () => foreignTenureOptions(project.propertyClass, quota, sqm),
    [project.propertyClass, quota, sqm]
  );
  const activeTenure = tenure && options.includes(tenure) ? tenure : options[0];
  const price = referencePrice && referencePrice > 0 ? referencePrice : 0;
  const costs = price > 0 ? estimatePurchaseCosts({ price, tenure: activeTenure }) : null;

  const tenureLabel: Record<Tenure, string> = {
    freehold: t('Freehold (собственность)', 'Freehold'),
    leasehold_30: t('Аренда 30 лет (leasehold)', '30-year leasehold'),
    thai_company: t('Через тайскую компанию', 'Thai company'),
  };
  const lineLabel = {
    transfer_fee: t('Сбор за переоформление 2%', 'Transfer fee 2%'),
    seller_tax: t('Налог продавца (платит продавец)', 'Seller tax (paid by seller)'),
    lease_registration: t('Регистрация аренды 1.1%', 'Lease registration 1.1%'),
  } as const;

  return (
    <section className="space-y-4 pt-6 border-t border-[#14171A]/[0.08]" id="project-legal">
      <div className="flex items-center gap-2">
        <Scale className="w-5 h-5 text-[#14171A]" />
        <h2 className="text-section text-[#14171A]">
          {t('Правила для иностранца', 'Rules for foreigners')}
        </h2>
      </div>

      <div className="grid md:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-[#14171A]/[0.1] bg-white p-4 space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#14171A]">
            {verified ? (
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
            ) : (
              <ShieldAlert className="w-4 h-4 text-amber-600" />
            )}
            {minDays <= 1
              ? t('Посуточная аренда разрешена', 'Nightly rental allowed')
              : t(`Аренда от ${minDays} дней`, `Rentals from ${minDays} days`)}
          </div>
          <p className="text-xs text-[#5E666E]">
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
          <p className="text-[11px] text-[#5E666E]/80">
            {t('Проверка платформы: ', 'Platform check: ')}
            {legal?.reviewedAt ?? t('ещё не проводилась', 'not yet done')}
          </p>
        </div>

        <div className="rounded-2xl border border-[#14171A]/[0.1] bg-white p-4 space-y-2">
          <div className="text-sm font-semibold text-[#14171A]">
            {t('Какая форма владения доступна', 'Ownership open to you')}
          </div>
          <div className="flex flex-wrap gap-2">
            {options.map((o) => (
              <button
                key={o}
                type="button"
                onClick={() => setTenure(o)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer border ${
                  o === activeTenure
                    ? 'bg-[#14171A] text-white border-[#14171A]'
                    : 'bg-white text-[#14171A] border-[#14171A]/[0.15]'
                }`}
              >
                {tenureLabel[o]}
              </button>
            ))}
          </div>
          {!options.includes('freehold') && (
            <p className="text-xs text-[#5E666E]">
              {project.propertyClass === 'villa' || project.propertyClass === 'townhouse' || project.propertyClass === 'land'
                ? t(
                    'Иностранец не может владеть землёй, поэтому вилла оформляется на 30 лет или через компанию.',
                    'Foreigners cannot own land, so a villa is held on a 30-year lease or through a Thai company.'
                  )
                : t(
                    'Квота иностранцев (49%) исчерпана или не подтверждена застройщиком — остаётся аренда на 30 лет.',
                    'The 49% foreign quota is full or unconfirmed by the developer, so a 30-year lease remains.'
                  )}
            </p>
          )}
        </div>
      </div>

      {costs && (
        <div className="rounded-2xl border border-[#14171A]/[0.1] bg-white p-4 space-y-2">
          <div className="text-sm font-semibold text-[#14171A]">
            {t('Расходы при покупке', 'Costs on top of the price')} · {formatPrice(price)}
          </div>
          <ul className="text-xs text-[#14171A] space-y-1">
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
            <li className="flex justify-between gap-3 font-semibold border-t border-[#14171A]/[0.08] pt-1">
              <span>{t('Итого с вас', 'Your total')}</span>
              <span className="tabular-nums">
                {formatPrice(costs.buyerTotal)} ({costs.buyerPct.toFixed(1)}%)
              </span>
            </li>
          </ul>
          <p className="text-[11px] text-[#5E666E]">
            {t(
              'Оценка по типичному распределению сборов, условия обсуждаются. Окончательный расчёт — у юриста. Деньги из-за рубежа нужно оформить через форму FET.',
              'Estimate with the customary split; terms are negotiable. A lawyer gives the final figure. Money from abroad needs an FET form.'
            )}
          </p>
        </div>
      )}

      {(phases.length > 0 || buildings.length > 0) && (
        <div className="rounded-2xl border border-[#14171A]/[0.1] bg-white p-4 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#14171A]">
            <Building2 className="w-4 h-4" />
            {t('Фазы и корпуса', 'Phases and buildings')}
          </div>
          {phases.map((p) => (
            <div key={p.id} className="text-xs text-[#14171A]">
              <span className="font-semibold">{p.name}</span>
              {p.handoverQuarter ? ` · ${t('сдача', 'handover')} ${p.handoverQuarter}` : ''}
            </div>
          ))}
          {buildings.map((b) => (
            <div key={b.id} className="space-y-1">
              <div className="flex justify-between text-xs text-[#14171A]">
                <span className="font-semibold">{b.name}</span>
                <span>
                  {b.foreignQuota
                    ? `${t('квота иностранцев занята на', 'foreign quota used')} ${quotaUsedPct(b.foreignQuota).toFixed(0)}% · ${t('свободно', 'left')} ${Math.round(quotaRemainingSqm(b.foreignQuota))} ${t('м²', 'sqm')}`
                    : t('квота не подтверждена', 'quota unconfirmed')}
                </span>
              </div>
              {b.foreignQuota && (
                <div className="h-1.5 rounded-full bg-[#14171A]/[0.08] overflow-hidden">
                  <div
                    className="h-full bg-[#14171A]"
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
