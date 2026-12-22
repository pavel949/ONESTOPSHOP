import {marketNames} from './marketCopy';
export const issues = {
  housing: [
    'Жильё и депозит',
    'Housing & deposit',
    'Сверьте договор, акт заселения, фото и расчёт удержаний. Запросите детализацию письменно.',
    'Compare the lease, inventory, photos and deductions. Request an itemized statement.',
  ],
  road: [
    'Аренда транспорта и ДТП',
    'Vehicles & accidents',
    'Сначала убедитесь в безопасности. Свяжитесь со страховщиком и прокатной компанией. Сохраните номер обращения и фото, если это безопасно.',
    'Get to safety. Notify your insurer and rental company. Keep the claim number and photos if safe.',
  ],
  service: [
    'Качество или оплата работ',
    'Service quality or payment',
    'Сопоставьте согласованный объём работ, смету и результат. Укажите, что нужно исправить или оплатить.',
    'Compare the agreed scope, quote and result. List outstanding work or payments.',
  ],
  experience: [
    'Впечатления и отмены',
    'Experiences & cancellations',
    'Сохраните программу, условия переноса и сообщение об отмене. Укажите подходящие даты замены.',
    'Keep the itinerary, change policy and cancellation notice. Suggest alternative dates.',
  ],
  special: [
    marketNames.situations.ru,
    marketNames.situations.en,
    'Запишите хронологию событий и сроки. Не публикуйте паспортные и медицинские данные.',
    'Record key dates and deadlines. Do not share identity or medical documents.',
  ],
  payment: [
    'Платёж или аккаунт',
    'Payment or account',
    'При подозрении на списание без согласия сразу обратитесь в банк. Никому не сообщайте коды, пароли или данные карты.',
    'Report unauthorized charges to your bank immediately. Never share codes, passwords or card details.',
  ],
  urgent: [
    'Есть угроза безопасности',
    'Immediate danger',
    'Сначала позвоните в местную экстренную службу. Не ждите ответа в чате.',
    'Call local emergency services first. Do not wait for a chat response.',
  ],
};
export const outcomes = {
  refund: ['Возврат полностью или частично', 'Full or partial refund'],
  deposit: ['Возврат залога', 'Deposit return'],
  damage: ['Компенсация или оплата', 'Compensation or payment'],
  redo: ['Исправление или замена', 'Repair or replacement'],
  move: ['Перенос', 'Reschedule'],
  help: ['Помощь специалиста', 'Specialist support'],
  other: ['Другое', 'Other'],
};
export const stages = {
  waiting: ['Ожидает ответа', 'Awaiting response'],
  review: ['У координатора', 'Under review'],
  offer: ['Предложено решение', 'Offer received'],
  agreed: ['Ожидает исполнения', 'Awaiting fulfillment'],
  done: ['Решено', 'Resolved'],
  closed: ['Без соглашения', 'No agreement'],
};
export const actions = {
  message: ['Сообщение', 'Message'],
  offer: ['Предложить решение', 'Make an offer'],
  accept: ['Согласиться', 'Accept'],
  decline: ['Отклонить', 'Decline'],
  escalate: ['Подключить координатора', 'Ask for mediation'],
  claim: ['Взять в работу', 'Take ownership'],
  done: ['Подтвердить исполнение', 'Confirm fulfillment'],
  close: ['Закрыть без соглашения', 'Close without agreement'],
  reopen: ['На пересмотр', 'Reopen'],
  schedule: ['Назначить следующее обновление', 'Schedule next update'],
  note: ['Внутренняя заметка', 'Internal note'],
};
export type CaseRow = {
  id: string;
  destination: string;
  issue: keyof typeof issues;
  outcome: keyof typeof outcomes;
  source: string;
  title: string;
  creator: string;
  members: string[];
  stage: keyof typeof stages;
  version: number;
  updated: number;
  nextUpdateAt?: number;
  reminderDue?: number;
  assigned: string;
  mediated: boolean;
  author: string;
  proposal: string;
  amount: string;
  currency: string;
  terms?: { date: string; price: number; status: string; policy?: unknown };
};
export type Action = keyof typeof actions;
export function allowed(c: CaseRow, uid: string, admin: boolean): Action[] {
  const member = c.members.includes(uid),
    staff = admin && !member;
  if (!member && !staff) return [];
  const owner = c.creator === uid;
  if (['done', 'closed'].includes(c.stage))
    return owner || staff ? ['reopen'] : [];
  const list: Action[] = ['message'];
  if (staff)
    list.push('note', ...(c.assigned === uid ? [] : ['claim' as const]));
  if (staff && c.assigned === uid) list.push('schedule');
  if (member && !c.mediated) list.push('escalate');
  if (c.stage === 'agreed') {
    if (owner) list.push('done');
    if (owner || staff) list.push('reopen');
    return list;
  }
  if (owner || staff) list.push('close');
  if (member && c.stage === 'offer' && c.author !== uid)
    list.push('accept', 'decline');
  if ((member && c.members.length === 2) || (staff && c.members.length === 1))
    list.push('offer');
  return list;
}
export const openCenter = (source = '', id = '') =>
  window.dispatchEvent(
    new CustomEvent('open-resolution', { detail: { source, id } }),
  );


// Relative time is measured on the server. No implied SLA before an agent sets it.
export function updateDeadline(hours: unknown, now: number) {
  return typeof hours === 'number' && Number.isInteger(hours) && hours >= 1 && hours <= 30*24
    ? now + hours * 3600000 : undefined;
}
export function overdue(c:CaseRow, now=Date.now()){
  return !!c.nextUpdateAt && c.nextUpdateAt <= now && !['closed','done'].includes(c.stage);
}
