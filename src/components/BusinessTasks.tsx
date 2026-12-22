import { askConfirm } from './ConfirmDialog';
import { useLanguage } from '../i18n';
import BusinessCosts from './BusinessCosts';
import React, { useEffect, useState, useRef } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { authHeaders } from '../services/ledgerClient';
const stages = {
  assigned: 'Назначено',
  working: 'В работе',
  blocked: 'Нужна помощь',
  submitted: 'На проверке',
  done: 'Принято',
  cancelled: 'Отменено',
};
const sources = {
  bookings: 'Бронирование',
  serviceTickets: 'Услуга',
  directOrders: 'Заказ у партнёра',
};
type Task = {
  id: string;
  source: keyof typeof sources;
  sourceId: string;
  subject: string;
  title: string;
  revision: number;
  assignedTo: string;
  assignedEmail: string;
  due: string;
  status: keyof typeof stages;
  note: string;
};
type Person = { id: string; email: string };
type Event = Task & { actor: string; at: string };
type Props = {
  focus?: string;
  uid: string | null;
  admin: boolean;
  destination: string;
};
const field = 'p-2 rounded-ctl border bg-white w-full min-h-11 text-sm';
const button =
  'p-3 rounded-card bg-brand text-white disabled:opacity-50 text-sm';
const date = (v: string) =>
  new Date(v).toLocaleString('ru-RU', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'Asia/Bangkok',
  });
const local = (v: string) =>
  new Date(Date.parse(v) + 7 * 3600000).toISOString().slice(0, 16);
const open = (t: Task) => !['done', 'cancelled'].includes(t.status);

export default function BusinessTasks(props: Props) {
  if (!props.uid) return null;
  return <Access {...props} key={JSON.stringify(props)} />;
}
function Access({ uid, admin, destination }: Props & { key?: string }) {
  const [focus, select] = useState<Attention>();
  const [role, setRole] = useState('');
  const [allowed, allow] = useState(false);
  useEffect(() => {
    if (admin || !uid) return;
    let timer: ReturnType<typeof setTimeout>;
    const stop = onSnapshot(
      doc(db, 'businessStaff', uid),
      { includeMetadataChanges: true },
      (s) => {
        clearTimeout(timer);
        const g = s.data();
        const left = (g?.expiresAt?.toMillis?.() ?? 0) - Date.now();
        const me = auth.currentUser;
        const ok = Boolean(
          !s.metadata.fromCache &&
          !s.metadata.hasPendingWrites &&
          me?.emailVerified &&
          me.uid === uid &&
          g?.active === true &&
          g.email === me.email &&
          [
            'operator',
            'accountant',
            'dispatcher',
            'sales',
            'sales_dispatcher',
          ].includes(g.role) &&
          g.destinationId === destination &&
          left > 0,
        );
        setRole(ok ? g!.role : '');
        allow(ok);
        if (ok) {
          const end = () => {
            const remaining = g!.expiresAt.toMillis() - Date.now();
            if (remaining <= 0) allow(false);
            else timer = setTimeout(end, Math.min(remaining, 2147483647));
          };
          end();
        }
      },
      () => allow(false),
    );
    return () => {
      stop();
      clearTimeout(timer);
    };
  }, [uid, admin, destination]);
  if (!admin && allowed && role === 'accountant')
    return (
      <BusinessCosts destination={destination} onChange={() => {}} accountant />
    );
  if (!admin && allowed && role === 'sales')
    return <SalesBoard destination={destination} />;
  if (admin && focus)
    return (
      <div className="space-y-3">
        <button className={button} onClick={() => select(undefined)}>
          К общей очереди
        </button>
        <p className="break-all">Открыта одна запись · {focus.id}</p>
        {focus.kind === 'sales' ? (
          <SalesBoard destination={destination} supervisor focus={focus.id} />
        ) : (
          <Board destination={destination} admin uid={uid} focus={focus.id} />
        )}
      </div>
    );
  return admin || allowed ? (
    <>
      {admin && <AttentionBoard destination={destination} select={select} />}
      {role === 'sales_dispatcher' && <SalesBoard destination={destination} />}
      <Board
        key={admin ? 'administrator' : role}
        uid={uid}
        admin={admin || role === 'dispatcher' || role === 'sales_dispatcher'}
        destination={destination}
      />
      {admin && (
        <details>
          <summary className="cursor-pointer py-2">
            Контроль обращений отдела продаж
          </summary>
          <SalesBoard destination={destination} supervisor />
        </details>
      )}
    </>
  ) : null;
}
async function call(destination: string, action: string, body: object = {}) {
  const response = await fetch('/api/business/tasks', {
    method: 'POST',
    headers: { ...(await authHeaders()), 'Content-Type': 'application/json' },
    body: JSON.stringify({ destination, action, ...body }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok)
    throw Error(
      response.status === 409
        ? 'Проверьте актуальность заказа, срок и доступ исполнителя. Обновите список.'
        : response.status === 403
          ? 'Нет доступа к заданию.'
          : response.status === 404
            ? 'Исходный заказ не найден.'
            : 'Проверьте поля и подключение к серверу.',
    );
  return response.json();
}
type Attention = {
  id: string;
  kind: 'tasks' | 'sales';
  reasons: string[];
  due: string;
};
const flags: Record<string, string> = {
  unassigned: 'Без ответственного',
  expired: 'Нет действующего доступа',
  unscheduled: 'Не назначен срок',
  late: 'Просрочено',
  blocked: 'Нужна помощь',
  submitted: 'Проверить исполнение',
};
function AttentionBoard({
  destination,
  select,
}: {
  destination: string;
  select: (v: Attention) => void;
}) {
  const [report, set] = useState<{
    items: Attention[];
    total: number;
    at: number;
  }>();
  const [busy, wait] = useState(false),
    [msg, say] = useState(''),
    [filter, choose] = useState(''),
    [limit, more] = useState(15);
  async function scan() {
    if (busy) return;
    wait(true);
    say('');
    set(undefined);
    more(15);
    try {
      const items: Attention[] = [];
      let total = 0;
      for (const kind of ['sales', 'tasks'] as const) {
        let cursor;
        do {
          const page = await call(destination, 'attention', { kind, cursor });
          total += page.open;
          items.push(...page.rows.map((r: Attention) => ({ ...r, kind })));
          cursor = page.cursor;
        } while (cursor);
      }
      items.sort((a, b) => (Date.parse(a.due) || 0) - (Date.parse(b.due) || 0));
      set({ items, total, at: Date.now() });
    } catch {
      say('Не удалось проверить все страницы. Повторите проверку позже.');
    } finally {
      wait(false);
    }
  }
  const list =
    report?.items.filter((r) => !filter || r.reasons.includes(filter)) || [];
  return (
    <section className="space-y-3 p-4 border rounded-card mb-3 text-sm [overflow-wrap:anywhere]">
      <h3 className="font-semibold text-lg">Требуют внимания</h3>
      <p>
        Проверьте все страницы открытых обращений отдела продаж и рабочих
        заданий региона. Перед назначением мы повторно проверим запись.
      </p>
      <button
        type="button"
        className={button}
        disabled={busy}
        onClick={() => void scan()}
      >
        Проверить очереди
      </button>
      <p role="status">{busy ? 'Проверяем все страницы…' : msg}</p>
      {report && (
        <>
          <p>
            Проверено {date(new Date(report.at).toISOString())} по Пхукету.
            Открыто · {report.total}. Требуют внимания · {report.items.length}.
          </p>
          <select
            className={field}
            aria-label="Причина проверки"
            value={filter}
            onChange={(e) => {
              choose(e.target.value);
              more(15);
            }}
          >
            <option value="">Все причины</option>
            {Object.entries(flags).map(([k, v]) => (
              <option value={k} key={k}>
                {v} · {report.items.filter((r) => r.reasons.includes(k)).length}
              </option>
            ))}
          </select>
          {list.slice(0, limit).map((r) => (
            <button
              type="button"
              className="block w-full rounded-ctl text-left bg-ochre-50 p-3"
              key={r.kind + r.id}
              onClick={() => select(r)}
            >
              <b>
                {r.kind === 'sales' ? 'Обращение' : 'Задание'} ·{' '}
                {r.reasons.map((k) => flags[k]).join(', ')}
              </b>
              <br />
              {r.id} {r.due && date(r.due)} · Открыть
            </button>
          ))}
          {list.length > limit && (
            <button
              type="button"
              className={button}
              onClick={() => more(limit + 15)}
            >
              Показать ещё
            </button>
          )}
        </>
      )}
    </section>
  );
}
function Board({ admin, destination, focus }: Props & { key?: string }) {
  const [rows, set] = useState<Task[]>([]),
    [people, team] = useState<Person[]>([]);
  const [status, say] = useState(''),
    [busy, wait] = useState(false),
    [filter, choose] = useState('open'),
    [term, search] = useState('');
  const [cursor, next] = useState<string | null>(null);
  const sequence = useRef(0);
  const requestId = useRef('');
  async function load(more = false) {
    const seq = ++sequence.current;
    wait(true);
    try {
      const page = await call(
        destination,
        'list',
        more ? { cursor } : { focus },
      );
      if (sequence.current !== seq) return;
      set((old) => (more ? [...old, ...page.rows] : page.rows));
      next(page.cursor);
      if (admin && !more) {
        const staff: Person[] = [];
        let marker: string | undefined;
        do {
          const p = await call(destination, 'employees', { cursor: marker });
          if (sequence.current !== seq) return;
          staff.push(...p.rows);
          marker = p.cursor;
        } while (marker);
        team(staff);
      }
    } catch (e) {
      set([]);
      team([]);
      next(null);
      say(e instanceof Error ? e.message : 'Не удалось получить задания.');
    } finally {
      if (sequence.current === seq) wait(false);
    }
  }
  useEffect(() => {
    void load();
    return () => {
      sequence.current++;
    };
  }, []);
  async function save(action: string, input: object, form?: HTMLFormElement) {
    if (busy) return;
    wait(true);
    say('');
    try {
      await call(destination, action, input);
      form?.reset();
      if (action === 'create') requestId.current = '';
      say('Задание сохранено.');
      await load();
    } catch (e) {
      say(e instanceof Error ? e.message : 'Ошибка записи.');
      wait(false);
    }
  }
  const visible = rows
    .filter(
      (t) =>
        (!filter ||
          (filter === 'open' && open(t)) ||
          (filter === 'late' && open(t) && Date.parse(t.due) < Date.now()) ||
          filter === t.status) &&
        [t.title, t.subject, t.sourceId, t.assignedEmail]
          .join(' ')
          .toLowerCase()
          .includes(term.trim().toLowerCase()),
    )
    .sort((a, b) => a.due.localeCompare(b.due));
  function assignment(task?: Task) {
    return (
      <form
        className="grid gap-3 p-3 border rounded-card sm:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          const form = e.currentTarget;
          const data = Object.fromEntries(new FormData(form));
          const due = new Date(data.due + ':00+07:00');
          if (!Number.isFinite(+due) || +due <= Date.now())
            return say('Укажите будущий срок.');
          if (!task && !requestId.current)
            requestId.current = crypto.randomUUID();
          void save(
            task ? 'change' : 'create',
            {
              ...data,
              due: due.toISOString(),
              ...(task
                ? { id: task.id, revision: task.revision }
                : { requestId: requestId.current }),
            },
            form,
          );
        }}
      >
        {!task && (
          <>
            <OrderPicker destination={destination} />
            <label className="sm:col-span-2">
              Что сделать
              <input
                className={field}
                required
                minLength={3}
                maxLength={160}
                name="title"
                placeholder="Например, подготовить квартиру к заезду"
              />
            </label>
          </>
        )}
        <label>
          Исполнитель
          <select
            className={field}
            name="assignedTo"
            required
            defaultValue={task?.assignedTo ?? ''}
          >
            <option value="">Выберите сотрудника</option>
            {people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.email}
              </option>
            ))}
          </select>
        </label>
        <label>
          Срок по времени Пхукета
          <input
            className={field}
            name="due"
            type="datetime-local"
            required
            defaultValue={task ? local(task.due) : undefined}
          />
        </label>
        <label className="sm:col-span-2">
          Указания без личных данных
          <input className={field} name="note" maxLength={500} />
        </label>
        <button className={button} disabled={!people.length}>
          {task ? 'Назначить заново' : 'Назначить задание'}
        </button>
      </form>
    );
  }
  return (
    <section
      aria-label="Рабочие задания"
      className="space-y-3 p-3 rounded-card border bg-white text-sm min-w-0 mb-3"
    >
      <h3 className="font-semibold text-lg">
        {admin ? 'Рабочие задания' : 'Мои задания'}
      </h3>
      <p>
        Сроки указаны по времени Пхукета. Приёмка задания не меняет заказ и не
        проводит оплату.
      </p>
      <fieldset disabled={busy} className="grid min-w-0 gap-3">
        {admin &&
          !focus &&
          (people.length ? (
            <details>
              <summary className="cursor-pointer font-semibold py-2">
                Новое задание
              </summary>
              {assignment()}
            </details>
          ) : (
            !busy && (
              <p>
                Назначить задания можно сотрудникам с действующим доступом
                оператора в этом регионе.
              </p>
            )
          ))}
        <div className="grid gap-2 sm:grid-cols-3">
          <select
            aria-label="Фильтр заданий"
            className={field}
            value={filter}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="open">Открытые</option>
            <option value="late">Просроченные</option>
            <option value="">Все задания</option>
            {Object.entries(stages).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <input
            type="search"
            aria-label="Поиск заданий"
            className={field}
            placeholder="Название или ID заказа"
            value={term}
            onChange={(e) => search(e.target.value)}
          />
          <button
            className={button}
            onClick={() => {
              say('');
              void load();
            }}
          >
            Обновить задания
          </button>
        </div>
        <p role="status">{busy ? 'Обновляем задания…' : status}</p>
        {!visible.length && !busy && (
          <p>В загруженном списке нет подходящих заданий.</p>
        )}
        {visible.map((t) => (
          <Ticket
            key={t.id + t.revision}
            task={t}
            destination={destination}
            admin={admin}
            save={save}
          >
            {admin && open(t) && (
              <details>
                <summary className="cursor-pointer py-2">
                  Сменить исполнителя или срок
                </summary>
                {assignment(t)}
              </details>
            )}
          </Ticket>
        ))}
        {cursor && (
          <button className={button} onClick={() => load(true)}>
            Загрузить ещё
          </button>
        )}
      </fieldset>
    </section>
  );
}
function Ticket({
  task: t,
  destination,
  admin,
  save,
  children,
}: {
  key?: string;
  task: Task;
  destination: string;
  admin: boolean;
  save: (action: string, input: object) => Promise<void>;
  children: React.ReactNode;
}) {
  const [note, edit] = useState(''),
    [events, list] = useState<Event[]>([]),
    [message, say] = useState('');
  function change(status: string, label: string) {
    return (
      <button
        className={button}
        key={status}
        onClick={async () => {
          if (
            ['blocked', 'submitted', 'cancelled'].includes(status) ||
            (status === 'working' && admin)
          ) {
            if (note.trim().length < 3)
              return say('Кратко опишите результат или причину.');
          }
          if (
            status === 'cancelled' &&
            !(await askConfirm('Отменить задание? Сам заказ сохранится.'))
          )
            return;
          void save('transition', {
            id: t.id,
            revision: t.revision,
            status,
            note,
          });
        }}
      >
        {label}
      </button>
    );
  }
  return (
    <article className="rounded-card bg-mist p-3 space-y-2 [overflow-wrap:anywhere]">
      <div className="font-semibold">
        {t.title} · {stages[t.status]}
      </div>
      <p>
        {sources[t.source]} · {t.sourceId} · {t.subject}
      </p>
      <p>
        {open(t) && Date.parse(t.due) < Date.now() && (
          <b className="text-danger">Просрочено · </b>
        )}
        {date(t.due)} {t.assignedEmail}
      </p>
      {t.note && <p>{t.note}</p>}
      {open(t) && (admin || t.status !== 'submitted') && (
        <>
          <input
            aria-label="Комментарий к заданию"
            className={field}
            placeholder="Результат или причина без личных данных"
            maxLength={500}
            value={note}
            onChange={(e) => edit(e.target.value)}
          />
          <div className="flex gap-2 flex-wrap">
            {admin ? (
              <>
                {t.status === 'submitted' && (
                  <>
                    {change('done', 'Принять')}
                    {change('working', 'Вернуть на доработку')}
                  </>
                )}
                {change('cancelled', 'Отменить задание')}
              </>
            ) : (
              <>
                {t.status !== 'working' && change('working', 'Взять в работу')}
                {t.status !== 'blocked' && change('blocked', 'Нужна помощь')}
                {t.status === 'working' &&
                  change('submitted', 'Передать на проверку')}
              </>
            )}
          </div>
        </>
      )}
      {children}
      {admin && (
        <button
          className="underline py-2"
          onClick={async () => {
            try {
              list((await call(destination, 'history', { id: t.id })).events);
              say('Последние 50 изменений');
            } catch {
              say('Не удалось загрузить журнал.');
            }
          }}
        >
          История задания
        </button>
      )}
      <p role="status">{message}</p>
      {events.map((e) => (
        <p key={e.revision}>
          {date(e.at)} · {stages[e.status]} · {e.actor} → {e.assignedEmail} ·
          срок {date(e.due)} · {e.note}
        </p>
      ))}
    </article>
  );
}

type SalesRow = {
  id: string;
  status: string;
  type: string;
  revision: number;
  mine: boolean;
  taken: boolean;
  manager?: string;
  subject?: string;
  due?: string;
  updated?: number;
  messages?: { text: string; senderRole: string }[];
};
const subjects: Record<string, string> = {
  property_question: 'Вопрос о недвижимости',
  booking_inquiry: 'Бронирование',
  rental_booking: 'Аренда',
  purchase_inquiry: 'Покупка',
  service_enquiry: 'Услуга',
  experience_enquiry: 'Впечатление',
};
export function SalesBoard({
  destination,
  supervisor = false,
  focus,
}: {
  destination: string;
  supervisor?: boolean;
  focus?: string;
}) {
  const {t} = useLanguage();
  const [people, team] = useState<Person[]>([]);
  const [rows, set] = useState<SalesRow[]>([]),
    [busy, wait] = useState(false),
    [marker, next] = useState(''),
    [msg, say] = useState(''),
    [filter, choose] = useState('');
  async function run(
    action = 'salesList',
    row?: SalesRow,
    body: object = {},
    cursor = '',
  ) {
    if (busy) return;
    wait(true);
    say('');
    try {
      if (row)
        await call(destination, action, {
          id: row.id,
          revision: row.revision,
          updated: row.updated,
          ...body,
        });
      const page = await call(
        destination,
        'salesList',
        cursor ? { cursor } : { focus },
      );
      if (supervisor && !cursor) {
        let after;
        const sellers: Person[] = [];
        do {
          const part = await call(destination, 'salesTeam', { cursor: after });
          sellers.push(...part.rows);
          after = part.cursor;
        } while (after);
        team(sellers);
      }
      set((old) => (cursor ? [...old, ...page.rows] : page.rows));
      next(page.cursor || '');
      if (row)
        say(
          action === 'salesReply'
            ? 'Ответ отправлен в переписку.'
            : 'Изменения сохранены.',
        );
    } catch {
      set([]);
      next('');
      say(
        'Не удалось обновить обращения. Проверьте доступ и актуальность переписки. Обновите список перед повторной отправкой.',
      );
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    void run();
  }, [destination]);
  const visible = rows.filter(
    (r) =>
      !filter ||
      (filter === 'mine' && r.mine) ||
      (filter === 'late' && r.due && Date.parse(r.due) < Date.now()) ||
      (filter === 'free' && !r.taken),
  );
  return (
    <section className="p-3 space-y-3 rounded-card border bg-white text-sm [overflow-wrap:anywhere]">
      <h3 className="font-semibold text-lg">Обращения отдела продаж</h3>
      <p>
        {supervisor
          ? 'Назначьте сотрудника и срок следующего контакта по Пхукету. Если сотрудник недоступен, передайте обращение коллеге или верните в очередь.'
          : 'Возьмите обращение в работу, чтобы прочитать переписку. Срок следующего контакта указан по времени Пхукета.'}
      </p>
      <fieldset disabled={busy} className="space-y-3 min-w-0">
        <button type="button" className={button} onClick={() => void run()}>
          Обновить обращения
        </button>
        <select
          className={field}
          aria-label="Очередь продаж"
          value={filter}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">Все открытые</option>
          <option value="free">Свободные</option>
          {!supervisor && <option value="mine">Мои</option>}
          <option value="late">Контакт просрочен</option>
        </select>
        <p role="status">
          {busy
            ? 'Обновляем…'
            : msg ||
              (!visible.length
                ? focus ? t('Это обращение уже закрыто или не входит в очередь отдела продаж.', 'This enquiry is closed or outside the sales queue.') : t('Нет обращений в загруженной части очереди.','No enquiries in this part of the queue.')
                : '')}
        </p>
        {visible.map((r) => (
          <article
            key={r.id + '_' + r.revision}
            className="space-y-2 p-3 rounded-card border"
          >
            <h4 className="font-semibold">
              {subjects[r.type]} ·{' '}
              {r.status === 'new'
                ? 'Новое'
                : r.status === 'scheduled'
                  ? 'Назначено'
                  : 'Ответ отправлен'}
            </h4>
            <p>
              {r.id} ·{' '}
              {r.mine ? 'У вас в работе' : r.taken ? 'Назначено' : 'Свободно'}{' '}
              {people.find((p) => p.id === r.manager)?.email || r.manager}
            </p>
            {r.subject && <b>{r.subject}</b>}
            {r.messages?.map((m, i) => (
              <p key={i}>
                {m.senderRole} · {m.text}
              </p>
            ))}
            {r.due && (
              <p
                className={Date.parse(r.due) < Date.now() ? 'text-danger' : ''}
              >
                Связаться до {date(r.due)}
              </p>
            )}
            {supervisor &&
              (people.length ? (
                <form
                  className="space-y-2"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const form = new FormData(e.currentTarget);
                    const due = new Date(form.get('due') + ':00+07:00');
                    if (!Number.isFinite(+due) || +due <= Date.now())
                      return say('Укажите будущий срок.');
                    const manager = String(form.get('manager'));
                    if (
                      (await askConfirm(
                        'Передать обращение сотруднику ' +
                          people.find((p) => p.id === manager)?.email +
                          '?',
                      ))
                    )
                      void run('salesAssign', r, {
                        manager,
                        due: due.toISOString(),
                      });
                  }}
                >
                  <label>
                    Ответственный за обращение
                    <select
                      required
                      className={field}
                      name="manager"
                      defaultValue={r.taken ? r.manager : ''}
                    >
                      <option value="">Выберите менеджера</option>
                      {people.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.email}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Срок следующего контакта
                    <input
                      required
                      name="due"
                      type="datetime-local"
                      className={field}
                      defaultValue={r.due ? local(r.due) : ''}
                    />
                  </label>
                  <button className={button}>
                    {r.taken
                      ? 'Изменить назначение'
                      : 'Назначить ответственного'}
                  </button>
                </form>
              ) : (
                <p>Нет доступных менеджеров по продажам в регионе.</p>
              ))}
            {!supervisor && (r.mine || !r.taken) && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const due = new Date(
                    String(new FormData(e.currentTarget).get('due')) +
                      ':00+07:00',
                  );
                  if (!Number.isFinite(+due) || +due <= Date.now())
                    return say('Укажите будущий срок.');
                  void run(r.mine ? 'salesDue' : 'salesClaim', r, {
                    due: due.toISOString(),
                  });
                }}
              >
                <label>
                  Следующий контакт
                  <input
                    required
                    name="due"
                    type="datetime-local"
                    defaultValue={r.due ? local(r.due) : ''}
                    className={field}
                  />
                </label>
                <button className={button}>
                  {r.mine ? 'Обновить срок' : 'Взять обращение'}
                </button>
              </form>
            )}
            {r.mine && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const reply = String(
                    new FormData(e.currentTarget).get('reply'),
                  ).trim();
                  if (
                    reply &&
                    (await askConfirm('Отправить ответ в переписку с клиентом?'))
                  )
                    void run('salesReply', r, { reply });
                }}
              >
                <label>
                  Ответ клиенту
                  <textarea
                    className={field}
                    name="reply"
                    required
                    maxLength={2000}
                  />
                </label>
                <button className={button}>Отправить ответ</button>
              </form>
            )}
            {(r.mine || r.manager) && (
              <button
                type="button"
                className="underline py-3"
                onClick={async () => {
                  if ((await askConfirm('Вернуть обращение в очередь?')))
                    void run('salesRelease', r);
                }}
              >
                Вернуть в очередь
              </button>
            )}
          </article>
        ))}
        {marker && (
          <button
            type="button"
            className={button}
            onClick={() => void run('salesList', undefined, {}, marker)}
          >
            Ещё обращения
          </button>
        )}
      </fieldset>
    </section>
  );
}
function OrderPicker({ destination }: { destination: string }) {
  const [source, choose] = useState('bookings'),
    [list, set] = useState<{ id: string; title: string }[]>([]),
    [cursor, next] = useState(''),
    [msg, say] = useState('');
  const serial = useRef(0),
    id = React.useId();
  async function read(more: boolean) {
    const seq = ++serial.current;
    try {
      const page = await call(destination, 'orders', {
        source,
        ...(more ? { cursor } : {}),
      });
      if (seq !== serial.current) return;
      set((old) => (more ? [...old, ...page.rows] : page.rows));
      next(page.cursor || '');
      say(page.rows.length ? '' : 'Нет доступных заказов на странице.');
    } catch {
      if (seq === serial.current)
        say('Не удалось загрузить заказы. Укажите ID вручную.');
    }
  }
  useEffect(() => {
    set([]);
    next('');
    say('');
    return () => {
      serial.current++;
    };
  }, [source]);
  return (
    <>
      <label>
        Источник
        <select
          className={field}
          name="source"
          value={source}
          onChange={(e) => choose(e.target.value)}
        >
          {Object.entries(sources).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
      <label>
        ID заказа
        <input
          key={source}
          list={id}
          className={field}
          required
          pattern="[a-zA-Z0-9_\-]+"
          maxLength={128}
          name="sourceId"
        />
      </label>
      <datalist id={id}>
        {list.map((r) => (
          <option key={r.id} value={r.id}>
            {r.title}
          </option>
        ))}
      </datalist>
      <div className="sm:col-span-2">
        <button
          type="button"
          className="underline py-2"
          onClick={() => void read(!!cursor)}
        >
          {cursor ? 'Ещё заказы' : 'Показать заказы региона'}
        </button>
        <p role="status">{msg}</p>
        {list.map((r) => (
          <button
            key={r.id}
            type="button"
            className="text-left block min-h-11 break-all"
            onClick={(e) => {
              const input = e.currentTarget.form?.elements.namedItem(
                'sourceId',
              ) as HTMLInputElement;
              input.value = r.id;
              input.focus();
            }}
          >
            {r.title} · {r.id}
          </button>
        ))}
      </div>
    </>
  );
}
