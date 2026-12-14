import { NextAction } from './NextAction';
import React, { useState, useEffect } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import {
  collection,
  doc,
  getDocFromServer,
  getDocsFromServer,
  documentId,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  startAfter,
  where,
} from 'firebase/firestore';
import { auth, db, isBootstrappedAdmin } from '../firebase';
import { authHeaders } from '../services/ledgerClient';
import { commitCrmReply } from '../services/crmThread';
import {
  sources,
  str,
  clientKey,
  displayStatus,
  label,
  matches,
  name,
  status,
  timeline,
  validId,
  type Group,
  type Row,
  type Source,
} from '../domain/ownerCustomers';

const field =
  'rounded-xl border border-stone-300 bg-white px-3 py-2 min-h-11 min-w-0 max-w-full';
const action =
  'rounded-xl px-4 min-h-11 bg-teal-900 text-white disabled:opacity-50';
const indexes = {
  users: 'Пользователи',
  enquiries: sources.enquiries,
  crmLeads: sources.crmLeads,
  bookings: sources.bookings,
  serviceTickets: sources.serviceTickets,
  deals: sources.deals,
  invoices: sources.invoices,
};
type Index = keyof typeof indexes;
const owner = () => isBootstrappedAdmin(auth.currentUser);
async function page(source: Index | Source, cursor?: string, uid?: string) {
  if (!owner()) throw Error();
  if (source === 'directOrders' || source === 'slotReservations') {
    const response = await fetch('/api/owner/history', {
      method: 'POST',
      headers: { ...(await authHeaders()), 'Content-Type': 'application/json' },
      cache: 'no-store',
      body: JSON.stringify({ source, cursor, uid }),
      signal: AbortSignal.timeout(13000),
    });
    if (!response.ok) throw Error();
    const body = await response.json();
    if (!Array.isArray(body.rows)) throw Error();
    return { rows: body.rows as Row[], cursor: body.cursor as string | null };
  }
  const snap = await getDocsFromServer(
    query(
      collection(db, source),
      ...(uid ? [where('userId', '==', uid)] : []),
      orderBy(documentId()),
      ...(cursor ? [startAfter(cursor)] : []),
      limit(31),
    ),
  );
  const rows: Row[] = snap.docs.slice(0, 30).map((d) => ({
    ...d.data(),
    id: d.id,
    ...(source === 'users' ? { uid: d.id, userId: d.id } : {}),
  }));
  return { rows, cursor: snap.size > 30 ? rows[29].id : null };
}

export default function OwnerCustomers({initialUid=''}:{initialUid?:string}) {
  const [actor, gate] = useState('');
  useEffect(() => {
    let stop = () => {};
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      stop();
      gate('');
      if (!user || !isBootstrappedAdmin(user)) return;
      stop = onSnapshot(
        doc(db, 'admins', user.uid),
        { includeMetadataChanges: true },
        (s) => {
          gate(
            !s.metadata.fromCache &&
              !s.metadata.hasPendingWrites &&
              (!s.exists() || s.get('active') !== false) &&
              auth.currentUser?.uid === user.uid
              ? user.uid
              : '',
          );
        },
        () => gate(''),
      );
    });
    return () => {
      unsubscribe();
      stop();
    };
  }, []);
  return actor ? (
    <Workspace initialUid={initialUid} key={actor} actor={actor} />
  ) : (
    <p role="status">
      Для просмотра клиентов нужен подтверждённый доступ владельца платформы и
      соединение с базой.
    </p>
  );
}
function Workspace({ actor,initialUid }: { initialUid:string;actor: string; key?: string }) {
  const [source, choose] = useState<Index>('users');
  const [uid, open] = useState(initialUid);
  const [refresh, reload] = useState(0);
  return (
    <section
      className="grid min-w-0 gap-4 text-sm [overflow-wrap:anywhere]"
      aria-label="Клиенты и история"
    >
      <div className="flex flex-wrap gap-3 items-center justify-between">
        <h2 className="text-xl font-semibold">Клиенты и история</h2>
        <button type="button" className={field} onClick={() => reload((n) => n + 1)}>
          Обновить данные
        </button>
      </div>
      <p>
        Только для владельца платформы. Записи связаны по идентификатору клиента
        во всех регионах. Не передавайте контактные данные без согласия клиента.
      </p>
      <NextAction actor={actor} uid={uid} open={open} key={uid} />
      <div className="grid gap-4 lg:grid-cols-[minmax(260px,1fr)_2fr]">
        <div className={'min-w-0 ' + (uid ? 'hidden lg:block' : '')}>
          <select
            aria-label="Источник поиска"
            value={source}
            onChange={(e) => {
              choose(e.target.value as Index);
              open('');
            }}
            className={field + ' w-full'}
          >
            {Object.entries(indexes).map(([k, v]) => (
              <option value={k} key={k}>
                {v}
              </option>
            ))}
          </select>
          <Directory
            key={source + refresh}
            source={source}
            open={open}
            uid={uid}
          />
        </div>
        {uid ? (
          <div className="min-w-0">
            <button type="button" className="underline min-h-11" onClick={() => open('')}>
              ← К списку клиентов
            </button>
            <Customer key={uid + ':' + refresh} uid={uid} />
          </div>
        ) : (
          <p className="hidden lg:block p-6 rounded-xl border bg-stone-50">
            Выберите клиента, чтобы открыть контакты, переписку и заказы.
          </p>
        )}
      </div>
    </section>
  );
}

function Directory({
  source,
  open,
  uid,
}: {
  key?: string;
  source: Index;
  open: (uid: string) => void;
  uid: string;
}) {
  const [rows, set] = useState<Row[]>([]),
    [cursor, more] = useState<string | null>(null);
  const [busy, wait] = useState(true),
    [error, fail] = useState(false);
  const [text, search] = useState(''),
    [stage, filter] = useState('');
  async function load() {
    wait(true);
    fail(false);
    try {
      const next = await page(source, cursor ?? undefined);
      set((old) => (cursor ? [...old, ...next.rows] : next.rows));
      more(next.cursor);
    } catch {
      fail(true);
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    void load();
  }, []);
  const found = rows.filter((r) => matches(r, text, stage));
  return (
    <div className="space-y-2 mt-2">
      <input
        className={field + ' w-full'}
        type="search"
        aria-label="Поиск клиентов"
        placeholder="Имя, ID или контакт из заявки"
        value={text}
        onChange={(e) => search(e.target.value)}
      />
      <select
        className={field + ' w-full'}
        aria-label="Статус или роль"
        value={stage}
        onChange={(e) => filter(e.target.value)}
      >
        <option value="">Все статусы и роли</option>
        {Array.from(new Set<string>(rows.map(status).filter(Boolean))).map(
          (s) => (
            <option value={s} key={s}>
              {displayStatus(s)}
            </option>
          ),
        )}
      </select>
      <p className="text-stone-600">
        Поиск по загруженным записям · {found.length} из {rows.length}. Для
        поиска контактов выберите обращения или воронку.
      </p>
      {validId(text.trim()) && (
        <button type="button" className={field} onClick={() => open(text.trim())}>
          Открыть по точному ID клиента
        </button>
      )}
      {busy && <p role="status">Загружаем…</p>}
      {error && (
        <p role="alert">Не удалось получить список. Проверьте доступ.</p>
      )}
      <div className="max-h-[65dvh] overflow-auto space-y-2">
        {found.map((r) => (
          <button type="button"
            key={r.id}
            disabled={!validId(clientKey(r))}
            aria-pressed={uid === clientKey(r)}
            className="w-full text-left p-3 rounded-xl border bg-white aria-pressed:bg-teal-50"
            onClick={() => open(clientKey(r))}
          >
            <strong className="block">{name(r)}</strong>
            {source !== 'users' && label(r) !== name(r) && (
              <span className="block">{label(r)}</span>
            )}
            <span className="text-teal-900">{displayStatus(status(r))}</span>
            <span className="block text-xs text-stone-500">{r.id}</span>
          </button>
        ))}
      </div>
      {(cursor || error) && (
        <button type="button" className={field} onClick={load} disabled={busy}>
          {error ? 'Повторить' : 'Загрузить ещё'}
        </button>
      )}
    </div>
  );
}

async function group(
  source: Source,
  uid: string,
  cursor?: string,
): Promise<Group> {
  try {
    return { source, ...(await page(source, cursor, uid)) };
  } catch {
    return { source, rows: [], cursor: cursor ?? null, error: true };
  }
}
function Customer({ uid }: { uid: string; key?: string }) {
  const [profile, setProfile] = useState<Row | null>(),
    [rows, set] = useState<Group[]>([]);
  const [filter, show] = useState(''),
    [busy, wait] = useState(false),
    [error, fail] = useState(false);
  useEffect(() => {
    let active = true;
    getDocFromServer(doc(db, 'users', uid, 'private', 'profile'))
      .then((s) => {
        if (active)
          setProfile(
            s.exists() && s.get('userId') === uid
              ? { ...s.data(), id: uid }
              : null,
          );
      })
      .catch(() => {
        if (active) fail(true);
      });
    Promise.all(
      (Object.keys(sources) as Source[]).map((s) => group(s, uid)),
    ).then((result) => {
      if (active) set(result);
    });
    return () => {
      active = false;
    };
  }, [uid]);
  async function load(g: Group) {
    wait(true);
    const next = await group(g.source, uid, g.cursor ?? undefined);
    set((old) =>
      old.map((o) =>
        o.source !== g.source
          ? o
          : { ...next, rows: [...o.rows, ...next.rows] },
      ),
    );
    wait(false);
  }
  const events = timeline(rows, filter);
  return (
    <div className="space-y-3">
      <div className="rounded-xl p-4 bg-teal-950 text-white space-y-1">
        <h3 className="font-semibold text-lg">
          {profile
            ? name(profile)
            : error
              ? 'Профиль недоступен'
              : profile === null
                ? 'Нет частного профиля'
                : 'Загружаем профиль…'}
        </h3>
        <p className="text-xs">ID клиента · {uid}</p>
        {profile && (
          <>
            <p>
              {[str(profile.email), str(profile.phone)]
                .filter(Boolean)
                .join(' · ') || 'Контакты не заполнены'}
            </p>
            <p>
              {[
                str(profile.nationality),
                Array.isArray(profile.preferredLanguages)
                  ? profile.preferredLanguages.map(str).join(', ')
                  : '',
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
            <p>Проверка личности · {displayStatus(str(profile.kycStatus))}</p>
          </>
        )}
      </div>
      <h3 className="font-semibold text-base">История клиента</h3>
      <p className="text-stone-600">
        По 30 записей из раздела за один запрос. Загруженные события показаны по
        времени обновления на Пхукете. Один заказ может иметь отдельные записи о
        бронировании, оплате и визите. Суммы не складываются.
      </p>
      {!rows.length && <p role="status">Получаем историю…</p>}
      <select
        className={field + ' w-full'}
        aria-label="Фильтр истории"
        value={filter}
        onChange={(e) => show(e.target.value)}
      >
        <option value="">Все записи · {timeline(rows, '').length}</option>
        {rows.map((g) => (
          <option value={g.source} key={g.source}>
            {sources[g.source]} ·{' '}
            {g.error ? 'нет данных' : g.rows.length + (g.cursor ? '+' : '')}
          </option>
        ))}
      </select>
      {rows
        .filter(
          (g) => (!filter || filter === g.source) && (g.error || g.cursor),
        )
        .map((g) => (
          <button type="button"
            key={g.source}
            className={field}
            disabled={busy}
            onClick={() => load(g)}
          >
            {sources[g.source]} ·{' '}
            {g.error ? 'Не удалось загрузить. Повторить' : 'Загрузить ещё'}
          </button>
        ))}
      {rows.length > 0 && !events.length && (
        <p>В доступных данных нет записей.</p>
      )}
      {events.map(({ row, source, time }) => (
        <EventCard
          key={source + ':' + row.id}
          row={row}
          source={source}
          time={time}
          uid={uid}
        />
      ))}
    </div>
  );
}

function EventCard({
  row,
  source,
  time,
  uid,
}: {
  key?: string;
  row: Row;
  source: Source;
  time: number;
  uid: string;
}) {
  const [next, choose] = useState(status(row)),
    [current, move] = useState(status(row)),
    [text, edit] = useState('');
  const [busy, wait] = useState(false),
    [feedback, say] = useState('');
  const lock = React.useRef(false);
  async function submit() {
    if (lock.current || !owner()) return;
    lock.current = true;
    wait(true);
    say('');
    try {
      if (source === 'crmLeads') {
        const ref = doc(db, source, row.id);
        await runTransaction(db, async (tx) => {
          const snap = await tx.get(ref);
          if (
            snap.get('userId') !== uid ||
            snap.get('pipelineStage') !== current
          )
            throw Error();
          tx.update(ref, { pipelineStage: next, updatedAt: serverTimestamp() });
        });
        move(next);
        say('Этап сохранён.');
      } else if (source === 'enquiries') {
        await commitCrmReply(doc(db, source, row.id), {
          senderRole: 'admin',
          senderName: 'Команда платформы',
          text: text.trim(),
          sentAtText: new Date().toISOString(),
        });
        edit('');
        move(current === 'scheduled' ? 'scheduled' : 'replied');
        say(
          'Ответ добавлен в переписку. Обновите данные, чтобы увидеть изменения.',
        );
      }
    } catch {
      say('Не удалось сохранить. Обновите данные и проверьте статус.');
    } finally {
      wait(false);
      lock.current = false;
    }
  }
  const amount =
    row.amount ??
    row.totalAmount ??
    row.price ??
    row.agreedPriceUsd ??
    row.amountUsd;
  const currency = str(row.currencyCode) || str(row.currency) || 'USD';
  const messages = Array.isArray(row.messages)
    ? row.messages.filter((m) => m && typeof m === 'object' && str(m.text))
    : [];
  const details = [
    str(row.checkInDate) || str(row.dateScheduled) || str(row.date),
    str(row.checkOutDate) || str(row.endDate),
    row.hour !== undefined ? String(row.hour) + ' ч ' + str(row.zone) : '',
    str(row.resourceName),
    str(row.unitName),
    str(row.deliveryAddress) || str(row.address),
  ];
  const refs = [
    row.relatedBookingId,
    row.directOrderId,
    row.orderId,
    row.enquiryId,
    row.propertyId,
    row.serviceId,
    row.stayId,
    row.unitId,
    row.supplierId,
    row.providerOwnerId,
    row.targetOwnerId,
  ]
    .map(str)
    .filter(Boolean);
  return (
    <article className="p-4 rounded-xl bg-white border space-y-2 min-w-0">
      <p className="text-xs text-stone-600">
        {sources[source]} ·{' '}
        {time
          ? new Date(time).toLocaleString('ru-RU', { timeZone: 'Asia/Bangkok' })
          : 'Дата не указана'}
      </p>
      <strong>{label(row)}</strong>
      <p className="text-teal-900">
        {displayStatus(current)}
        {typeof amount === 'number' && Number.isFinite(amount)
          ? ' · ' + amount.toLocaleString('ru-RU') + ' ' + currency
          : ''}
      </p>
      <p>{details.filter(Boolean).join(' · ')}</p>
      <p>
        {[row.clientEmail, row.clientPhone, row.email]
          .map(str)
          .filter(Boolean)
          .join(' · ')}
      </p>
      <p className="text-xs text-stone-500">ID · {row.id}</p>
      {refs.length > 0 && (
        <p className="text-xs">Связанные ID · {refs.join(' · ')}</p>
      )}
      {str(row.notes) && <p>{str(row.notes)}</p>}
      {source === 'enquiries' && (
        <>
          <p>{str(row.message)}</p>
          {!!messages.length && (
            <details>
              <summary className="cursor-pointer py-2">
                Переписка · последние {messages.length}
              </summary>
              {messages.map((m, i) => (
                <p className="my-2" key={i}>
                  <b>{str(m.senderName)}</b> · {str(m.sentAtText)}
                  <br />
                  {str(m.text)}
                </p>
              ))}
            </details>
          )}
          {!messages.length && str(row.adminReply) && (
            <p>{str(row.adminReply)}</p>
          )}
          {current !== 'closed' && (
            <>
              <textarea
                maxLength={1000}
                aria-label="Ответ клиенту"
                className={field + ' w-full'}
                placeholder="Ответ увидят участники обращения"
                value={text}
                disabled={busy}
                onChange={(e) => edit(e.target.value)}
              />
              <button type="button"
                className={action}
                disabled={!text.trim() || busy}
                onClick={submit}
              >
                Отправить ответ
              </button>
            </>
          )}
        </>
      )}
      {source === 'crmLeads' && (
        <div className="flex flex-wrap gap-2">
          <select
            className={field}
            aria-label="Этап отношений"
            value={next}
            disabled={busy}
            onChange={(e) => choose(e.target.value)}
          >
            {['lead', 'contacted', 'negotiation', 'closed'].map((stage) => (
              <option key={stage} value={stage}>
                {displayStatus(stage)}
              </option>
            ))}
          </select>
          <button type="button"
            className={action}
            disabled={busy || next === current}
            onClick={submit}
          >
            Сохранить этап отношений
          </button>
        </div>
      )}
      {feedback && <p role="status">{feedback}</p>}
    </article>
  );
}
