import { active, type Opportunity } from './crm';
import { expired } from './supplierHandoff';

export const followUpFilters = [
  'На сегодня', 'Просрочены', 'Без следующего шага', 'Без менеджера',
  'Шаг без срока', 'Истёк срок поставщика',
] as const;
export type FollowUp = typeof followUpFilters[number];

export function inFollowUp(d: Opportunity, filter: string, today: string) {
  if (!active(d.stage)) return false;
  switch (filter) {
    case 'На сегодня': return d.due === today;
    case 'Просрочены': return Boolean(d.due && d.due < today);
    case 'Без следующего шага': return !d.action?.trim();
    case 'Шаг без срока': return Boolean(d.action?.trim() && !d.due);
    case 'Без менеджера': return !d.assigned?.trim();
    case 'Истёк срок поставщика':
      return Boolean(d.handoff && d.handoff.outcome !== 'declined' && expired(d.handoff, today));
    default: return false;
  }
}
