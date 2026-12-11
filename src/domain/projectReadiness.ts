import type { ConstructionStage } from '../types';
import { quarterKey } from './deals';

/** What the checklist needs: a plain shape, so the studio (drafts) and the admin (saved data) both fit. */
export interface ReadinessInput {
  developerId?: string;
  developerName?: string;
  title?: string;
  priceFromUsd?: number;
  photoCount: number;
  documentCount?: number;
  completionQuarter?: string;
  phases: Array<{ id: string; name: string; order: number; constructionStage: ConstructionStage; handoverQuarter?: string }>;
  buildings: Array<{ id: string; phaseId?: string }>;
  units: Array<{ id: string; buildingId?: string; phaseId?: string; priceUsd?: number }>;
  /** Current date, injectable for tests. */
  now?: Date;
}

export type ReadinessLevel = 'blocker' | 'warning';

export interface ReadinessIssue {
  code: string;
  level: ReadinessLevel;
  ru: string;
  en: string;
}

export interface ReadinessReport {
  issues: ReadinessIssue[];
  /** 0–100 over all checks; a blocker keeps a project from being published. */
  score: number;
  canPublish: boolean;
}

const TOTAL_CHECKS = 9;

/** Calendar quarter index like quarterKey: 2027.3. */
function nowKey(now: Date): number {
  return now.getUTCFullYear() + (Math.floor(now.getUTCMonth() / 3) + 1) / 10;
}

export function checkProjectReadiness(input: ReadinessInput): ReadinessReport {
  const issues: ReadinessIssue[] = [];
  const add = (code: string, level: ReadinessLevel, ru: string, en: string) => issues.push({ code, level, ru, en });
  const now = nowKey(input.now ?? new Date());

  if (!input.title?.trim()) add('title', 'blocker', 'Нет названия проекта', 'Project has no title');

  if (!input.developerId) {
    add('developer', 'blocker', 'Не выбран застройщик из списка', 'No developer selected from the list');
  }

  if (!input.phases.length) {
    add('phases', 'blocker', 'Нет очередей: статус проекта не определить', 'No phases: project status cannot be derived');
  }

  if (!input.buildings.length) {
    add('buildings', 'warning', 'Нет корпусов', 'No buildings');
  } else {
    const phaseIds = new Set(input.phases.map((p) => p.id));
    const orphan = input.buildings.filter((b) => b.phaseId && !phaseIds.has(b.phaseId));
    if (orphan.length) add('building_phase', 'blocker', `Корпуса ссылаются на несуществующую очередь (${orphan.length})`, `Buildings point to a missing phase (${orphan.length})`);
  }

  if (!input.units.length) {
    add('units', 'blocker', 'Нет юнитов: нечего продавать', 'No units: nothing to sell');
  } else {
    const unpriced = input.units.filter((u) => !(u.priceUsd && u.priceUsd > 0));
    if (unpriced.length) add('unit_price', 'warning', `Юнитов без цены: ${unpriced.length}`, `Units without a price: ${unpriced.length}`);
  }

  if (!(input.priceFromUsd && input.priceFromUsd > 0)) add('price', 'warning', 'Не указана цена «от»', 'No "from" price');

  if (input.photoCount < 3) add('photos', 'warning', `Мало фото: ${input.photoCount} (нужно хотя бы 3)`, `Too few photos: ${input.photoCount} (need at least 3)`);

  if (input.documentCount !== undefined && input.documentCount < 1) {
    add('documents', 'warning', 'Нет документов (разрешения, прайс-лист)', 'No documents (permits, price list)');
  }

  // Dates: each phase's handover quarter must agree with its stage and with the other phases.
  const dated = [...input.phases].sort((a, b) => a.order - b.order);
  const badFormat = dated.filter((p) => p.constructionStage !== 'handover_ready' && (!p.handoverQuarter || !Number.isFinite(quarterKey(p.handoverQuarter))));
  if (badFormat.length) {
    add('date_format', 'blocker', `Очередь без срока сдачи в формате «Q3 2027»: ${badFormat.map((p) => p.name).join(', ')}`, `Phase without a "Q3 2027" handover date: ${badFormat.map((p) => p.name).join(', ')}`);
  }
  const ready = dated.filter((p) => p.constructionStage === 'handover_ready' && p.handoverQuarter && Number.isFinite(quarterKey(p.handoverQuarter)) && quarterKey(p.handoverQuarter) > now);
  if (ready.length) {
    add('date_ready_future', 'warning', `«Готов к сдаче», но срок в будущем: ${ready.map((p) => p.name).join(', ')}`, `Marked ready but the date is in the future: ${ready.map((p) => p.name).join(', ')}`);
  }
  const overdue = dated.filter((p) => p.constructionStage !== 'handover_ready' && p.handoverQuarter && Number.isFinite(quarterKey(p.handoverQuarter)) && quarterKey(p.handoverQuarter) < now);
  if (overdue.length) {
    add('date_overdue', 'warning', `Срок сдачи прошёл, а очередь ещё не готова: ${overdue.map((p) => p.name).join(', ')}`, `Handover date passed but the phase is not ready: ${overdue.map((p) => p.name).join(', ')}`);
  }
  const keyed = dated.filter((p) => p.handoverQuarter && Number.isFinite(quarterKey(p.handoverQuarter)));
  for (let i = 1; i < keyed.length; i++) {
    if (quarterKey(keyed[i].handoverQuarter!) < quarterKey(keyed[i - 1].handoverQuarter!)) {
      add('date_order', 'warning', `Очередь «${keyed[i].name}» сдаётся раньше предыдущей «${keyed[i - 1].name}»`, `Phase "${keyed[i].name}" is due before the previous "${keyed[i - 1].name}"`);
      break;
    }
  }
  if (input.completionQuarter && keyed.length) {
    const latest = Math.max(...keyed.map((p) => quarterKey(p.handoverQuarter!)));
    if (Number.isFinite(quarterKey(input.completionQuarter)) && quarterKey(input.completionQuarter) !== latest) {
      add('date_project', 'warning', 'Срок проекта не совпадает с самой поздней очередью', 'Project date differs from the latest phase');
    }
  }

  const blockers = issues.filter((i) => i.level === 'blocker').length;
  const warnings = issues.length - blockers;
  const score = Math.max(0, Math.round(100 - ((blockers * 2 + warnings) / (TOTAL_CHECKS * 2)) * 100));
  return { issues, score, canPublish: blockers === 0 };
}
