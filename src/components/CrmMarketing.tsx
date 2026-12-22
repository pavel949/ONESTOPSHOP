import { askConfirm } from './ConfirmDialog';
import React, { useEffect, useState } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  query,
  where,
  runTransaction,
  writeBatch,
  serverTimestamp,
  type Timestamp,
} from 'firebase/firestore';
import { db } from '../firebase';
import { persist } from '../services/crm';
import {
  states,
  tags,
  audience,
  allowInboxOffer,
  attributed,
  type Member,
} from '../domain/crmMarketing';
import type { CustomerEnquiry } from '../types';
import type { Opportunity } from '../domain/crm';
const empty = {
  title: '',
  body: '',
  role: '',
  tag: '',
  status: '',
  path: '/',
  state: 'draft',
  rev: 0,
  destinationId: '',
};
type Campaign = typeof empty;
const field = 'block w-full border border-line rounded-card p-3 mt-1 bg-white';
const btn = 'rounded-card border border-line px-4 py-3 disabled:opacity-50';
const primary = btn + ' bg-brand text-white';
const labels: Record<string, string> = {
  draft: 'Черновик',
  active: 'Активна',
  closed: 'Завершена',
};
export default function CrmMarketing({
  region,
  actor,
  people,
  roles,
  rows,
  deals,
  open,
}: {
  key?: string;
  region: string;
  actor: string;
  people: Member[];
  roles: string[];
  rows: CustomerEnquiry[];
  deals: Record<string, Opportunity>;
  open: (id: string) => void;
}) {
  const [items, list] = useState<Record<string, Campaign>>({}),
    [subs, setSubs] = useState<Map<string, Timestamp>>(new Map()),
    [id, select] = useState(''),
    [form, set] = useState<Campaign | null>(null),
    [busy, lock] = useState(false),
    [msg, say] = useState(''),
    [failed, fail] = useState(false);
  useEffect(() => {
    const error = () => fail(true);
    const a = onSnapshot(
      query(
        collection(db, 'crmCampaigns'),
        where('destinationId', '==', region),
      ),
      (s) =>
        list(
          Object.fromEntries(s.docs.map((d) => [d.id, d.data() as Campaign])),
        ),
      error,
    );
    const b = onSnapshot(
      query(collection(db, 'crmSubscriptions'), where('enabled', '==', true)),
      (s) => setSubs(new Map(s.docs.map((d) => [d.id, d.get('updated')]))),
      error,
    );
    return () => {
      a();
      b();
    };
  }, [region]);
  if (failed)
    return (
      <p role="alert">
        Кампании недоступны. Проверьте права и правила доступа.
      </p>
    );
  function edit(key: string, data: Campaign | null) {
    select(key);
    set(data);
    say('');
  }
  if (!form)
    return (
      <div className="space-y-3">
        <button type="button"
          className={primary}
          onClick={() =>
            edit(doc(collection(db, 'crmCampaigns')).id.toLowerCase(), {
              ...empty,
              destinationId: region,
            })
          }
        >
          Создать кампанию
        </button>
        <p>
          Предложения в личном кабинете · {region}. Только для подписчиков с
          обращением в регионе.
        </p>
        {Object.entries<Campaign>(items).map(([key, c]) => (
          <button type="button"
            key={key}
            className={field + ' text-left'}
            onClick={() => edit(key, c)}
          >
            <strong>{c.title}</strong> · {labels[c.state]}
            <p>
              {c.role || 'Все роли'} · {c.status || 'Все статусы'} ·{' '}
              {c.tag || 'Все метки'}
            </p>
          </button>
        ))}
      </div>
    );
  const c = form,
    draft = c.state === 'draft',
    segment = audience(people, c),
    recipients = segment.filter((m) => subs.has(m.uid));
  const related = rows.filter((r) =>
    attributed(id, (r as CustomerEnquiry & { touch?: string }).touch),
  );
  const sales = related.flatMap((r) => (deals[r.id] ? [deals[r.id]] : []));
  async function save(state: string) {
    lock(true);
    try {
      await persist(db, actor, 'crmCampaigns', id, {
        ...c,
        state,
        title: c.title.trim(),
        body: c.body.trim(),
      });
      edit('', null);
    } catch {
      say('Не удалось сохранить. Проверьте поля и откройте актуальную версию.');
    } finally {
      lock(false);
    }
  }
  async function deliver() {
    if (
      !(await askConfirm(
        'Разместить предложение в личных кабинетах подписчиков (' +
          recipients.length +
          ')?',
      ))
    )
      return;
    lock(true);
    try {
      // Persist the complete selection before attempting any delivery in this tab.
      const batch=writeBatch(db);
      for(let i=0;i<recipients.length;i+=100){
        const group=recipients.slice(i,i+100).map(({uid,caseId})=>({uid,caseId,consent:subs.get(uid)}));
        batch.set(doc(collection(db,'crmInboxJobs')),{
          editor:actor,campaign:id,rev:c.rev,state:'pending',created:serverTimestamp(),recipients:group,count:group.length
        });
      }
      await batch.commit();
      say('Список получателей сохранён. Проверяем подписки…');
    }catch{
      say('Не удалось подтвердить запись очереди. Проверьте состояние кампании перед повтором.');
      lock(false);
      return;
    }
    let sent = 0,
      skipped = 0,
      errors = 0;
    for (const member of recipients) {
      const ref = doc(db, 'crmSubscriptions', member.uid, 'offers', id);
      try {
        const created = await runTransaction(db, async (tx) => {
          if ((await tx.get(ref)).exists()) return false;
          const [subscription,source,version]=await Promise.all([
            tx.get(doc(db,'crmSubscriptions',member.uid)),
            tx.get(doc(db,'enquiries',member.caseId)),
            tx.get(doc(db,'crmCampaigns',id)),
          ]);
          if(!allowInboxOffer({uid:member.uid,consent:subs.get(member.uid),rev:c.rev},
               subscription.data(),source.data(),version.data()))return false;
          tx.set(ref, {
            caseId: member.caseId,
            editor: actor,
            consent: subs.get(member.uid),
            sent: serverTimestamp(),
            title: c.title,
            body: c.body,
            path: c.path,
          });
          return true;
        });
        if (created) sent++;
        else skipped++;
      } catch {
        errors++;
      }
      say(
        'Размещено ' +
          sent +
          ' · Пропущено или уже доставлено ' +
          skipped +
          ' · Не удалось ' +
          errors,
      );
    }
    lock(false);
  }
  const link =
    location.origin + c.path + '?utm_source=social&utm_campaign=' + id;
  return (
    <section className="space-y-4 max-w-3xl">
      <button type="button" disabled={busy} className={btn} onClick={() => edit('', null)}>
        ← Все кампании
      </button>
      <h3 className="text-xl font-semibold">
        {labels[c.state]} · {region}
      </h3>
      <fieldset disabled={!draft || busy} className="space-y-3">
        <label className="block">
          Название кампании
          <input
            className={field}
            maxLength={100}
            value={c.title}
            onChange={(e) => set({ ...c, title: e.target.value })}
          />
        </label>
        <label className="block">
          Текст предложения
          <textarea
            className={field}
            maxLength={1200}
            value={c.body}
            onChange={(e) => set({ ...c, body: e.target.value })}
          />
        </label>
        <label className="block">
          Страница на сайте
          <input
            className={field}
            maxLength={200}
            pattern="/[a-zA-Z0-9_/-]*"
            value={c.path}
            onChange={(e) => set({ ...c, path: e.target.value })}
          />
        </label>
        <div className="grid gap-3 sm:grid-cols-3">
          {(['role', 'status', 'tag'] as const).map((k, i) => (
            <label key={k}>
              {['Роль', 'Статус контакта', 'Метка'][i]}
              <select
                className={field}
                value={c[k]}
                onChange={(e) => set({ ...c, [k]: e.target.value })}
              >
                <option value="">Все</option>
                {[
                  ...new Set([
                    c[k],
                    ...(k === 'role'
                      ? roles
                      : k === 'status'
                        ? states
                        : people.flatMap((m) => tags(m.tags))),
                  ]),
                ]
                  .filter(Boolean)
                  .map((x) => (
                    <option key={x}>{x}</option>
                  ))}
              </select>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="bg-mist rounded-card p-4 break-words">
        <strong>{c.title || 'Предпросмотр'}</strong>
        <p>{c.body}</p>
        <p className="mt-3">
          В сегменте сейчас · {segment.length} · С подпиской ·{' '}
          {recipients.length}
        </p>
      </div>
      {draft ? (
        <fieldset
          disabled={
            busy ||
            !c.title.trim() ||
            !c.body.trim() ||
            !/^\/(?!\/)[a-zA-Z0-9_/-]*$/.test(c.path)
          }
          className="flex gap-2 flex-wrap"
        >
          <button type="button" className={btn} onClick={() => save('draft')}>
            Сохранить черновик
          </button>
          <button type="button" className={primary} onClick={() => save('active')}>
            Утвердить без отправки
          </button>
        </fieldset>
      ) : (
        <>
          {c.state === 'active' && (
            <>
              <label className="block">
                Ссылка для соцсетей
                <input
                  className={field}
                  readOnly
                  value={link}
                  onFocus={(e) => e.target.select()}
                />
              </label>
              {recipients.length>1000&&<p role="alert">Выберите сегмент до 1 000 подписчиков за один запуск.</p>}
              <button type="button"
                className={primary}
                disabled={busy || !recipients.length || recipients.length>1000}
                onClick={deliver}
              >
                Разместить у подписчиков
              </button>{' '}
              <button type="button"
                className={btn}
                disabled={busy}
                onClick={() => save('closed')}
              >
                Завершить кампанию
              </button>
              <p>
                Повторный запуск добавит только новых получателей. Завершение не
                удаляет доставленные предложения.
              </p>
            </>
          )}
          <h4>По ссылкам кампании</h4>
          <p>
            Обращения · {related.length} · Сделки · {sales.length} · Выиграно ·{' '}
            {sales.filter((x) => x.stage === 'won').length}
          </p>
          {related.map((r) => (
            <button type="button" key={r.id} className={field} onClick={() => open(r.id)}>
              {r.clientName} · {r.subjectTitle}
            </button>
          ))}
        </>
      )}
      <p role="status">{msg}</p>
    </section>
  );
}
