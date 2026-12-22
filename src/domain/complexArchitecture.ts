import type { AppLang } from '../i18n';
import type { ProjectDistanceItem, PropertyComplex } from '../types';
import { inferRuleIconKey } from './platformIcons';

export type SectorDisplayMode = 'marketplace' | 'showcase';

export interface ComplexRuleItem {
  text: string;
  iconKey: string;
}

export interface ComplexSurroundingsSummary {
  featured: ProjectDistanceItem[];
  totalCount: number;
}

/**
 * Determines whether a Complex (or listing) supports direct online booking/checkout
 * ('marketplace') or requires availability confirmation / concierge enquiry ('showcase').
 */
export function resolveComplexDisplayMode(
  project: Pick<PropertyComplex, 'dealModes' | 'rateCard' | 'unitSummaries'>,
  options?: { effectiveBookingMode?: 'rent_short' | 'rent_long' | 'buy'; availableUnitsCount?: number }
): SectorDisplayMode {
  const mode = options?.effectiveBookingMode;
  if (mode === 'buy') {
    return 'showcase';
  }
  const availableCount =
    options?.availableUnitsCount ??
    (project.unitSummaries || []).reduce(
      (sum, u) => sum + (u.availableCount > 0 ? u.availableCount : 0),
      0
    );
  const hasBookableRent =
    availableCount > 0 &&
    Boolean(project.dealModes?.some((m) => m === 'rent_short' || m === 'rent_long')) &&
    Boolean(project.unitSummaries?.some((u) => u.availableCount > 0 && (u.pricePerNight > 0 || u.pricePerMonth > 0)));
  if (hasBookableRent && project.rateCard?.instantBook) {
    return 'marketplace';
  }
  return hasBookableRent ? 'marketplace' : 'showcase';
}

const SURROUNDING_PRIORITY: Record<string, number> = {
  beach: 0,
  airport: 1,
  school: 2,
  shopping: 3,
  hospital: 4,
  dining: 5,
};

/**
 * Returns the highest-priority nearby landmarks for above-the-fold orientation
 * without inflating empty projects.
 */
export function summarizeComplexSurroundings(
  distances?: ProjectDistanceItem[],
  limit = 3
): ComplexSurroundingsSummary {
  const list = Array.isArray(distances) ? distances.filter((d) => Boolean(d?.label)) : [];
  if (list.length === 0) {
    return { featured: [], totalCount: 0 };
  }
  const sorted = [...list].sort((a, b) => {
    const rankA = SURROUNDING_PRIORITY[a.category] ?? 99;
    const rankB = SURROUNDING_PRIORITY[b.category] ?? 99;
    if (rankA !== rankB) return rankA - rankB;
    return (a.distanceKm || 0) - (b.distanceKm || 0);
  });
  return {
    featured: sorted.slice(0, Math.max(1, limit)),
    totalCount: list.length,
  };
}

/**
 * Surfaces real operational & house rules near the top of the complex page.
 * Returns [] when the project has no published rules/check-in/min-nights/pet policy,
 * avoiding fabricated defaults on sparse records.
 */
export function summarizeComplexRules(
  project: Pick<PropertyComplex, 'houseRules' | 'projectSpecs' | 'projectDetails' | 'rateCard'>,
  lang: AppLang,
  limit = 3
): ComplexRuleItem[] {
  const items: ComplexRuleItem[] = [];
  const seen = new Set<string>();

  const push = (text: string | undefined, iconKey?: string) => {
    const clean = (text || '').trim();
    if (!clean || seen.has(clean.toLowerCase())) return;
    seen.add(clean.toLowerCase());
    items.push({
      text: clean,
      iconKey: iconKey || inferRuleIconKey(clean),
    });
  };

  for (const rule of project.houseRules || []) {
    push(rule);
  }

  if (project.projectSpecs?.petPolicy) {
    push(project.projectSpecs.petPolicy, 'pet_policy');
  }

  if (project.projectDetails?.checkInWindow || project.projectDetails?.checkOutTime) {
    const inPart = project.projectDetails.checkInWindow
      ? `${lang === 'ru' ? 'Заезд' : 'Check-in'}: ${project.projectDetails.checkInWindow}`
      : '';
    const outPart = project.projectDetails.checkOutTime
      ? `${lang === 'ru' ? 'Выезд' : 'Check-out'}: ${project.projectDetails.checkOutTime}`
      : '';
    push([inPart, outPart].filter(Boolean).join(' · '), 'check_in');
  }

  if (project.rateCard?.minNights && project.rateCard.minNights > 1) {
    push(
      lang === 'ru'
        ? `Минимум ${project.rateCard.minNights} ночей`
        : `Minimum ${project.rateCard.minNights} nights stay`,
      'stay_duration'
    );
  }

  if (project.rateCard?.cancellationPolicy) {
    const policyMap: Record<string, { ru: string; en: string }> = {
      flexible: { ru: 'Гибкая отмена', en: 'Flexible cancellation' },
      moderate: { ru: 'Умеренные условия отмены', en: 'Moderate cancellation' },
      strict: { ru: 'Строгие условия отмены', en: 'Strict cancellation' },
      non_refundable: { ru: 'Невозвратный тариф', en: 'Non-refundable rate' },
    };
    const localized = policyMap[project.rateCard.cancellationPolicy];
    if (localized) {
      push(lang === 'ru' ? localized.ru : localized.en, 'cancellation');
    }
  }

  return items.slice(0, Math.max(1, limit));
}

export type MediaScope = 'complex' | 'unit' | 'floorplan' | 'surrounding';

export function mediaScopeLabel(scope: MediaScope, lang: AppLang): string {
  switch (scope) {
    case 'unit':
      return lang === 'ru' ? 'Фото квартиры' : 'Unit photo';
    case 'floorplan':
      return lang === 'ru' ? 'Планировка' : 'Floorplan';
    case 'surrounding':
      return lang === 'ru' ? 'Окружение' : 'Surroundings';
    case 'complex':
    default:
      return lang === 'ru' ? 'Фото комплекса' : 'Complex photo';
  }
}
