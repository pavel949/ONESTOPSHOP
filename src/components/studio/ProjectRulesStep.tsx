import React from 'react';
import { AlertTriangle, BadgeCheck, Building2, Layers, Plus, Scale, Trash2 } from 'lucide-react';
import { useLanguage } from '../../i18n';
import {
  THAI_RULES,
  verifiedReview, minAllowedStayDays,
  quotaRemainingSqm,
  quotaUsedPct,
} from '../../domain/realEstate';
import type {
  ConstructionStage,
  LandTitle,
  LegalProfile,
  ListingScope,
  PropertyClass,
  RentalLicense,
} from '../../types';
import type { BuildingDraft, PhaseDraft } from '../../services/propertyStructure';

interface ProjectRulesStepProps {
  isAdmin: boolean;
  propertyClass: PropertyClass;
  listingScope: ListingScope;
  legal: LegalProfile;
  /** Owners declare legal facts when they create a project; after that only an admin can change them. */
  legalLocked: boolean;
  onLegal: (next: LegalProfile) => void;
  phases: PhaseDraft[];
  onPhases: (next: PhaseDraft[]) => void;
  buildings: BuildingDraft[];
  onBuildings: (next: BuildingDraft[]) => void;
}

const field =
  'w-full px-3 py-2 bg-mist border border-line rounded-lg text-ink focus:border-brand outline-none disabled:opacity-60';

const STAGES: ConstructionStage[] = ['presale', 'foundation', 'structure', 'finishing', 'handover_ready'];

const newId = (prefix: string) => `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;

export function ProjectRulesStep(props: ProjectRulesStepProps) {
  const { t } = useLanguage();
  const { legal, buildings, phases, isAdmin, legalLocked } = props;
  const isVilla = ['villa', 'townhouse', 'land'].includes(props.propertyClass);
  const showStructure = props.listingScope !== 'standalone' && props.listingScope !== 'single_unit_in_project';
  const showQuota = !isVilla;
  const minDays = minAllowedStayDays(legal);
  const verified = verifiedReview(legal.reviewedAt);

  const stageLabel: Record<ConstructionStage, string> = {
    presale: t('Старт продаж', 'Pre-sale'),
    foundation: t('Фундамент', 'Foundation'),
    structure: t('Каркас', 'Structure'),
    finishing: t('Отделка', 'Finishing'),
    handover_ready: t('Сдан', 'Handed over'),
  };

  const licenseOptions: Array<{ id: RentalLicense; label: string }> = [
    { id: 'residential_only', label: t('Жилой, без лицензии отеля', 'Residential, no hotel licence') },
    { id: 'hotel_licensed', label: t('Есть лицензия отеля', 'Hotel licence held') },
    { id: 'unknown', label: t('Не знаю', 'Not sure') },
  ];

  const titleOptions: Array<{ id: LandTitle; label: string }> = [
    { id: 'chanote', label: t('Чанот (полное право)', 'Chanote (full title)') },
    { id: 'nor_sor_3_gor', label: 'Nor Sor 3 Gor' },
    { id: 'nor_sor_3', label: 'Nor Sor 3' },
    { id: 'other', label: t('Другое', 'Other') },
    { id: 'unknown', label: t('Не знаю', 'Not sure') },
  ];

  const updateBuilding = (id: string, patch: Partial<BuildingDraft>) =>
    props.onBuildings(buildings.map((b) => (b.id === id ? { ...b, ...patch } : b)));
  const updatePhase = (id: string, patch: Partial<PhaseDraft>) =>
    props.onPhases(phases.map((p) => (p.id === id ? { ...p, ...patch } : p)));

  return (
    <div className="space-y-6">
      {/* Legal facts */}
      <section className="border border-ink/[0.1] rounded-xl p-4 bg-mist">
        <div className="flex items-start justify-between gap-3 mb-3">
          <div className="flex items-center gap-2">
            <Scale className="w-4 h-4 text-brand" />
            <h4 className="font-semibold text-sm text-ink">{t('Юридические факты', 'Legal facts')}</h4>
          </div>
          {verified ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-brand bg-brand/10 px-2 py-0.5 rounded-full">
              <BadgeCheck className="w-3.5 h-3.5" />
              {t(`Проверено ${legal.reviewedAt}`, `Verified ${legal.reviewedAt}`)}
            </span>
          ) : (
            <span className="text-[11px] text-muted bg-ink/[0.06] px-2 py-0.5 rounded-full">
              {t('Ждёт проверки администратором', 'Awaiting admin verification')}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block">
            <span className="text-muted text-xs block mb-1">{t('Лицензия на размещение гостей', 'Guest accommodation licence')}</span>
            <select
              className={field}
              disabled={legalLocked}
              value={legal.rentalLicense}
              onChange={(e) => props.onLegal({ ...legal, rentalLicense: e.target.value as RentalLicense, reviewedAt: undefined })}
            >
              {licenseOptions.map((o) => (
                <option key={o.id} value={o.id}>{o.label}</option>
              ))}
            </select>
          </label>
          {isVilla ? (
            <label className="block">
              <span className="text-muted text-xs block mb-1">{t('Документ на землю', 'Land title')}</span>
              <select
                className={field}
                disabled={legalLocked}
                value={legal.landTitle || 'unknown'}
                onChange={(e) => props.onLegal({ ...legal, reviewedAt: undefined, landTitle: e.target.value as LandTitle })}
              >
                {titleOptions.map((o) => (
                  <option key={o.id} value={o.id}>{o.label}</option>
                ))}
              </select>
            </label>
          ) : (
            <label className="block">
              <span className="text-muted text-xs block mb-1">{t('Номер регистрации кондоминиума', 'Condominium registration no.')}</span>
              <input
                className={field}
                disabled={legalLocked}
                maxLength={60}
                value={legal.condoRegistrationNo || ''}
                onChange={(e) => props.onLegal({ ...legal, reviewedAt: undefined, condoRegistrationNo: e.target.value })}
              />
            </label>
          )}
        </div>

        <div className="mt-3 flex items-start gap-2 text-xs text-muted leading-relaxed">
          <AlertTriangle className="w-4 h-4 shrink-0 text-[#B7791F] mt-0.5" />
          <p>
            {minDays <= 1
              ? t(
                  'Лицензия подтверждена: можно сдавать посуточно.',
                  'Licence verified: nightly rentals are allowed.'
                )
              : t(
                  `Без подтверждённой лицензии отеля минимальный срок аренды — ${THAI_RULES.hotelActMinStayDays} дней. Аренда короче считается гостиничной услугой, за неё штрафуют владельца. Поле «цена за ночь» в юнитах будет недоступно.`,
                  `Without a verified hotel licence the minimum stay is ${THAI_RULES.hotelActMinStayDays} days. Shorter rentals count as hotel service and the owner is fined. The nightly price field stays locked for units.`
                )}
          </p>
        </div>
        {legalLocked && !isAdmin && (
          <p className="mt-2 text-[11px] text-muted">
            {t('Изменить юридические факты после создания может только администратор.', 'Only an admin can change legal facts after creation.')}
          </p>
        )}
        {isAdmin && (
          <label className="mt-3 flex min-h-11 items-center gap-3 text-sm">
            <input type="checkbox" checked={verified} onChange={event=>props.onLegal({
              ...legal, reviewedAt:event.target.checked ? new Date().toISOString().slice(0,10) : undefined,
            })}/>
            {t('Я проверил документы и право на указанный вид аренды', 'I have verified the documents and permission for this rental type')}
          </label>
        )}
      </section>

      {showStructure && (
        <>
          {/* Phases */}
          <section>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <Layers className="w-4 h-4 text-brand" />
                <h4 className="font-semibold text-sm text-ink">{t('Фазы проекта', 'Project phases')}</h4>
              </div>
              <button
                type="button"
                onClick={() =>
                  props.onPhases([
                    ...phases,
                    { id: newId('ph'), name: t(`Фаза ${phases.length + 1}`, `Phase ${phases.length + 1}`), order: phases.length + 1, constructionStage: 'structure' },
                  ])
                }
                className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {t('Добавить фазу', 'Add phase')}
              </button>
            </div>
            {phases.length === 0 && (
              <p className="text-xs text-muted">
                {t('Фазы нужны, если часть проекта уже сдана, а часть ещё строится.', 'Add phases when part of the project is handed over and part is still being built.')}
              </p>
            )}
            <div className="space-y-2">
              {phases.map((p) => (
                <div key={p.id} className="grid grid-cols-12 gap-2 items-end border border-line rounded-lg p-2.5">
                  <label className="col-span-12 sm:col-span-4">
                    <span className="text-[11px] text-muted block mb-1">{t('Название', 'Name')}</span>
                    <input className={field} value={p.name} onChange={(e) => updatePhase(p.id, { name: e.target.value })} />
                  </label>
                  <label className="col-span-6 sm:col-span-3">
                    <span className="text-[11px] text-muted block mb-1">{t('Стадия', 'Stage')}</span>
                    <select className={field} value={p.constructionStage} onChange={(e) => updatePhase(p.id, { constructionStage: e.target.value as ConstructionStage })}>
                      {STAGES.map((s) => (
                        <option key={s} value={s}>{stageLabel[s]}</option>
                      ))}
                    </select>
                  </label>
                  <label className="col-span-5 sm:col-span-3">
                    <span className="text-[11px] text-muted block mb-1">{t('Сдача', 'Handover')}</span>
                    <input className={field} placeholder="Q2 2027" value={p.handoverQuarter || ''} onChange={(e) => updatePhase(p.id, { handoverQuarter: e.target.value })} />
                  </label>
                  <button
                    type="button"
                    aria-label={t('Удалить фазу', 'Remove phase')}
                    onClick={() => {
                      props.onPhases(phases.filter((x) => x.id !== p.id));
                      props.onBuildings(buildings.map((b) => (b.phaseId === p.id ? { ...b, phaseId: undefined } : b)));
                    }}
                    className="col-span-1 p-2 text-muted hover:text-[#B42318] cursor-pointer justify-self-end"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </section>

          {/* Buildings */}
          <section>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-brand" />
                <h4 className="font-semibold text-sm text-ink">{t('Корпуса и квота иностранцев', 'Buildings and foreign quota')}</h4>
              </div>
              <button
                type="button"
                onClick={() => props.onBuildings([...buildings, { id: newId('b'), name: t(`Корпус ${buildings.length + 1}`, `Building ${buildings.length + 1}`) }])}
                className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {t('Добавить корпус', 'Add building')}
              </button>
            </div>
            {buildings.length === 0 && (
              <p className="text-xs text-muted">
                {t('Добавьте корпуса, чтобы привязать к ним юниты и показать гостю, где доступна покупка в собственность.', 'Add buildings to attach units and show where freehold purchase is open to foreigners.')}
              </p>
            )}
            <div className="space-y-2">
              {buildings.map((b) => {
                const quota = b.foreignQuota;
                const used = quota ? quotaUsedPct(quota) : 0;
                const left = quota ? quotaRemainingSqm(quota) : 0;
                return (
                  <div key={b.id} className="border border-line rounded-lg p-2.5 space-y-2">
                    <div className="grid grid-cols-12 gap-2 items-end">
                      <label className="col-span-12 sm:col-span-4">
                        <span className="text-[11px] text-muted block mb-1">{t('Название', 'Name')}</span>
                        <input className={field} value={b.name} onChange={(e) => updateBuilding(b.id, { name: e.target.value })} />
                      </label>
                      <label className="col-span-6 sm:col-span-4">
                        <span className="text-[11px] text-muted block mb-1">{t('Фаза', 'Phase')}</span>
                        <select className={field} value={b.phaseId || ''} onChange={(e) => updateBuilding(b.id, { phaseId: e.target.value || undefined })}>
                          <option value="">{t('Без фазы', 'No phase')}</option>
                          {phases.map((p) => (
                            <option key={p.id} value={p.id}>{p.name}</option>
                          ))}
                        </select>
                      </label>
                      <label className="col-span-5 sm:col-span-3">
                        <span className="text-[11px] text-muted block mb-1">{t('Этажей', 'Floors')}</span>
                        <input type="number" min={1} className={field} value={b.floors ?? ''} onChange={(e) => updateBuilding(b.id, { floors: e.target.value ? Number(e.target.value) : undefined })} />
                      </label>
                      <button
                        type="button"
                        aria-label={t('Удалить корпус', 'Remove building')}
                        onClick={() => props.onBuildings(buildings.filter((x) => x.id !== b.id))}
                        className="col-span-1 p-2 text-muted hover:text-[#B42318] cursor-pointer justify-self-end"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    {showQuota && (
                      <div className="grid grid-cols-2 gap-2">
                        <label>
                          <span className="text-[11px] text-muted block mb-1">{t('Площадь здания, м²', 'Building area, m²')}</span>
                          <input
                            type="number"
                            min={0}
                            className={field}
                            value={quota?.totalSqm ?? ''}
                            onChange={(e) => {
                              const total = Number(e.target.value) || 0;
                              updateBuilding(b.id, { foreignQuota: total > 0 ? { totalSqm: total, foreignSqm: Math.min(quota?.foreignSqm ?? 0, total) } : undefined });
                            }}
                          />
                        </label>
                        <label>
                          <span className="text-[11px] text-muted block mb-1">{t('Уже у иностранцев, м²', 'Already foreign-owned, m²')}</span>
                          <input
                            type="number"
                            min={0}
                            disabled={!quota}
                            className={field}
                            value={quota?.foreignSqm ?? ''}
                            onChange={(e) => quota && updateBuilding(b.id, { foreignQuota: { ...quota, foreignSqm: Math.min(quota.totalSqm, Number(e.target.value) || 0) } })}
                          />
                        </label>
                        {quota && (
                          <div className="col-span-2">
                            <div className="h-1.5 rounded-full bg-ink/[0.08] overflow-hidden">
                              <div className="h-full bg-brand" style={{ width: `${Math.min(100, (used / 49) * 100)}%` }} />
                            </div>
                            <p className="text-[11px] text-muted mt-1">
                              {left > 0
                                ? t(`Иностранцам доступно ещё ${Math.floor(left)} м² в собственность (лимит 49%).`, `${Math.floor(left)} m² still open to foreign freehold (49% cap).`)
                                : t('Квота выбрана: иностранцам доступна только аренда на 30 лет.', 'Quota is full: foreigners can only take a 30-year lease.')}
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
