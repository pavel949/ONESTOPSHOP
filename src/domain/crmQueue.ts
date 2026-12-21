import { active, type Opportunity } from './crm';
import { expired } from './supplierHandoff';

export const followUpFilters = [
  'На сегодня', 'Просрочены', 'Без следующего шага', 'Без менеджера',
  'Шаг без срока', 'Истёк срок поставщика',
] as const;
export type FollowUp = typeof followUpFilters[number];

// A won sale can still require check-in or cancellation work. Keep it out of
// the open pipeline's revenue while its outstanding action stays visible.
export const hasWork = (d: Opportunity) =>
  active(d.stage) || (d.stage === 'won' && Boolean(d.action?.trim()));

export function inFollowUp(d: Opportunity, filter: string, today: string) {
  if (!hasWork(d)) return false;
  switch (filter) {
    case 'На сегодня': return d.due === today;
    case 'Просрочены': return Boolean(d.due && d.due < today);
    case 'Без следующего шага': return !d.action?.trim();
    case 'Шаг без срока': return Boolean(d.action?.trim() && !d.due);
    case 'Без менеджера': return !d.assigned?.trim();
    case 'Истёк срок поставщика':
      return Boolean(active(d.stage) && d.handoff && d.handoff.outcome !== 'declined' && expired(d.handoff, today));
    default: return false;
  }
}

export function shiftGaps(d: Opportunity, team: Record<string,string>, today: string) {
  if (!hasWork(d)) return [];
  const gaps: string[] = followUpFilters.filter(f => inFollowUp(d, f, today));
  if (d.assigned && !Object.hasOwn(team, d.assigned)) gaps.push('Проверить доступ менеджера');
  return gaps;
}

export function shiftPlan(manager: unknown, action: unknown, due: unknown, today: string) {
  if (typeof manager !== 'string' || !/^[\w-]{1,128}$/.test(manager) ||
      typeof action !== 'string' || !action.trim() || action.trim().length > 240 ||
      typeof due !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(due) ||
      due < today || !Number.isFinite(Date.parse(due)) || new Date(due).toISOString().slice(0,10) !== due)
    throw Error('Проверьте ответственного, следующий шаг и срок. Укажите сегодня или более позднюю дату.');
  return {assigned: manager, action: action.trim(), due};
}
