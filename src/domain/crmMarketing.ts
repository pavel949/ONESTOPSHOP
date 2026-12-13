import { touchPattern } from './attribution';
export const states = [
  'Новый контакт',
  'Есть обращение',
  'В работе',
  'Отказ',
  'Клиент',
  'Повторный клиент',
];
export function lifecycle(stages: string[], inquiry: boolean) {
  const wins = stages.filter((s) => s === 'won').length;
  return states[
    wins > 1
      ? 5
      : wins
        ? 4
        : stages.some((s) => s !== 'lost')
          ? 2
          : stages.length
            ? 3
            : inquiry
              ? 1
              : 0
  ];
}
export function tags(s: string) {
  return [
    ...new Set(
      s
        .split(/[,;\n]/)
        .map((t) => t.trim().replace(/\s+/g, ' ').toLowerCase())
        .filter(Boolean),
    ),
  ];
}
export type Segment = { role: string; tag: string; status: string };
export type Member = {
  uid: string;
  roles: string[];
  tags: string;
  status: string;
  name: string;
  caseId: string;
};
export function audience(people: Member[], filter: Segment) {
  return [
    ...new Map(
      people
        .filter(
          (c) =>
            c.uid &&
            c.caseId &&
            (!filter.role || c.roles.includes(filter.role)) &&
            (!filter.tag || tags(c.tags).includes(filter.tag)) &&
            (!filter.status || filter.status === c.status),
        )
        .map((c) => [c.uid, c]),
    ).values(),
  ];
}
export function attributed(code: string, touch?: string) {
  return !!touch && touchPattern.test(touch) && touch.split(':')[1] === code;
}
