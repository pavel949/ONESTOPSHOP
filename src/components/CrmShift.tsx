import React, { useState } from 'react';
import { db } from '../firebase';
import { persist } from '../services/crm';
import { authHeaders } from '../services/ledgerClient';
import { destinationDay } from '../domain/destinationClock';
import { hasWork, shiftGaps, shiftPlan } from '../domain/crmQueue';
import { resortThread } from '../domain/guestThread';
import { needsAnswer } from '../domain/dailyInbox';
import type { Opportunity } from '../domain/crm';
import type { CustomerEnquiry } from '../types';
import { useLanguage } from '../i18n';
import { askConfirm } from './ConfirmDialog';

type Props = {
  actor: string;
  today: string;
  rows: CustomerEnquiry[];
  deals: Record<string, Opportunity>;
  team: Record<string, string>;
  open: (id: string) => void;
  edit: (row: CustomerEnquiry) => void;
};

const field = 'block w-full min-h-11 rounded-xl border border-line bg-white px-3 py-2 mt-1';
const button = 'min-h-11 rounded-xl border border-line px-3 bg-white aria-pressed:bg-brand aria-pressed:text-white disabled:opacity-50';

export function CrmShift({ actor, today, rows, deals, team, open, edit }: Props) {
  const { t } = useLanguage();
  const gapLabels: Record<string,string> = {
    'На сегодня':t('На сегодня','Due today'),
    'Просрочены':t('Просрочены','Overdue'),
    'Без следующего шага':t('Без следующего шага','Missing next action'),
    'Без менеджера':t('Без менеджера','Unassigned'),
    'Шаг без срока':t('Шаг без срока','Missing deadline'),
    'Истёк срок поставщика':t('Истёк срок поставщика','Supplier offer expired'),
    'Проверить доступ менеджера':t('Проверить доступ менеджера','Check administrator access'),
  };
  const outcomes = {
    requested:t('Ожидаем поставщика','Waiting for supplier'),
    available:t('Наличие подтверждено','Availability confirmed'),
    alternative:t('Предложена замена','Alternative offered'),
    declined:t('Поставщик отказал','Supplier declined'),
  };
  const [filter, choose] = useState('attention');
  const [query, search] = useState('');
  const [busy, wait] = useState(false);
  const [error, fail] = useState('');
  const [saved, say] = useState('');
  const [limit, more] = useState(20);
  const items = rows.flatMap(row => {
    const deal = deals[row.id];
    if (!deal || deal.destinationId !== row.destinationId || deal.userId !== row.userId ||
        (!hasWork(deal) && !(resortThread(row) && row.status !== 'closed'))) return [];
    const flags = shiftGaps(deal, team, today);
    const reply = !deal.contactId && needsAnswer(row);
    const vacant = !deal.assigned || !Object.hasOwn(team, deal.assigned);
    const late = !!deal.due && deal.due < today;
    const rank = reply && row.urgency === 'urgent' ? 0 : late ? 1 : reply ? 2 : vacant ? 3 : flags.length ? 4 : 5;
    return [{ row, deal, flags, reply, rank, vacant, late }];
  }).sort((a,b) => a.rank-b.rank || (a.deal.due || '').localeCompare(b.deal.due || '') || a.row.id.localeCompare(b.row.id));
  const filters = [
    ['attention', t('Нужно проверить','Needs attention'), (i: typeof items[number])=>i.rank<5],
    ['mine', t('Мои','Mine'), (i: typeof items[number])=>i.deal.assigned===actor],
    ['vacant', t('Без ответственного','Unassigned'), (i: typeof items[number])=>i.vacant],
    ['late', t('Просрочены','Overdue'), (i: typeof items[number])=>i.late],
    ['all', t('Все в работе','All work'), ()=>true],
  ] as const;
  const match = filters.find(([key])=>key===filter)![2];
  const visible = items.filter(i=>match(i) && [i.row.id, i.row.subjectTitle, i.row.clientName, team[i.deal.assigned], i.deal.action]
    .some(v=>v?.toLowerCase().includes(query.trim().toLowerCase())));

  async function handover(row: CustomerEnquiry, deal: Opportunity, form: FormData) {
    if (busy) return;
    wait(true);
    fail('');
    say('');
    try {
      const plan = shiftPlan(form.get('manager'), form.get('action'), form.get('due'), destinationDay(row.destinationId));
      if (!Object.hasOwn(team,plan.assigned) || plan.assigned === row.userId) throw Error();
      if (!await askConfirm([
        t('Сохранить передачу в CRM?', 'Save this CRM handover?'),
        row.subjectTitle,
        (team[deal.assigned] || '—')+' → '+team[plan.assigned],
        plan.due+' · '+plan.action,
        resortThread(row) ? t('Ответственный за бронирование тоже изменится.', 'The reservation manager will be updated too.') : '',
      ].join('\n'))) return;
      if (resortThread(row)) {
        const response = await fetch('/api/layantara/flow', {
          method:'POST',
          headers:{...await authHeaders(),'Content-Type':'application/json'},
          body:JSON.stringify({id:row.id, step:'handover', dealRev:deal.rev, manager:plan.assigned, action:plan.action, due:plan.due}),
        });
        if (!response.ok || (await response.json()).ok !== true) throw Error();
      } else {
        await persist(db, actor, 'crmOpportunities', row.id, {...deal, ...plan});
      }
      say(t('Сохранено', 'Saved')+' · '+row.subjectTitle+' → '+team[plan.assigned]+' · '+plan.due);
    } catch {
      fail(row.subjectTitle+' · '+t('Изменение не подтверждено. Проверьте актуальную карточку, доступ и срок.', 'Update unconfirmed. Check the latest deal, access and deadline.'));
    } finally {
      wait(false);
    }
  }

  return <section className="space-y-3" aria-label={t('Передача смены','Shift handover')}>
    <p>{t('Здесь назначают администратора сделки и следующий шаг. Переписка с гостем и задания отдела продаж ведутся отдельно.',
      'Assign a deal administrator and the next action here. Guest messages and sales assignments are handled separately.')}</p>
    <div className="flex flex-wrap gap-2">
      {filters.map(([id,label,test])=><button key={id} type="button" className={button} aria-pressed={filter===id}
        onClick={()=>{choose(id); more(20)}}>{label} · {items.filter(test).length}</button>)}
    </div>
    <input type="search" className={field} aria-label={t('Поиск по смене','Search shift work')}
      placeholder={t('Клиент, менеджер, сделка или шаг','Customer, manager, deal or action')}
      value={query} onChange={e=>{search(e.target.value); more(20)}}/>
    {error && <p role="alert" className="text-red-800">{error}</p>}
    {saved && <p role="status" className="text-teal-800">{saved}</p>}
    {!visible.length && <p>{t('По этим условиям задач нет.', 'No matching tasks.')}</p>}
    {visible.slice(0,limit).map(({row,deal,flags,reply,late}) => (
      <article key={row.id+'_'+deal.rev} className="rounded-xl border border-line p-4 space-y-2">
        <h3 className="font-semibold">{row.subjectTitle} · {row.clientName}</h3>
        <p className="text-muted">{row.id} · {team[deal.assigned] || deal.assigned || t('Без менеджера','Unassigned')}</p>
        <p className={late?'text-red-800 font-medium':''}>{deal.due || '—'} · {deal.action || '—'}</p>
        <p className="text-amber-900">{[reply && t('Ждёт ответа','Awaiting reply'), ...flags.map(f=>gapLabels[f])].filter(Boolean).join(' · ')}</p>
        {deal.handoff && <p>{[deal.handoff.supplier, outcomes[deal.handoff.outcome], deal.handoff.expires, deal.handoff.details].filter(Boolean).join(' · ')}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="button" className={button} onClick={()=>edit(row)}>{t('Открыть сделку','Open deal')}</button>
          {!deal.contactId && <button type="button" className={button} onClick={()=>open(row.id)}>{t('Переписка','Conversation')}</button>}
        </div>
        <details>
          <summary className="cursor-pointer py-3 text-teal-900 font-medium">{t('Передать или назначить шаг','Hand over or schedule action')}</summary>
          {resortThread(row) && <p>{t('Передать бронь может текущий менеджер или владелец платформы. Если менеджер отключён, передать её может другой администратор.',
            'The current manager or platform owner can hand over the booking. Another admin can take over if the manager is disabled.')}</p>}
          {deal.note && <p className="whitespace-pre-wrap">{t('Заметки команды','Team notes')} · {deal.note}</p>}
          <form onSubmit={e=>{e.preventDefault(); void handover(row, deal, new FormData(e.currentTarget))}}>
            <fieldset className="grid min-w-0 gap-3 sm:grid-cols-2" disabled={busy}>
              <label>{t('Администратор','Administrator')}
                <select name="manager" className={field} defaultValue={team[deal.assigned]?deal.assigned:actor} required>
                  {Object.entries(team).filter(([id])=>id!==row.userId).map(([id,name])=><option key={id} value={id}>{name}</option>)}
                </select>
              </label>
              <label>{t('Срок в регионе','Local due date')}
                <input type="date" className={field} name="due" min={today} defaultValue={deal.due>=today?deal.due:today} required/>
              </label>
              <label className="sm:col-span-2">{t('Следующий шаг','Next action')}
                <input className={field} name="action" required maxLength={240} defaultValue={deal.action}/>
              </label>
              <button className={button} aria-pressed="true">{t('Подтвердить назначение','Confirm assignment')}</button>
            </fieldset>
          </form>
        </details>
      </article>
    ))}
    {visible.length>limit && <button className={button} type="button" onClick={()=>more(limit+20)}>{t('Показать ещё','Show more')}</button>}
  </section>;
}
