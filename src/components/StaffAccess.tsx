import { askConfirm } from './ConfirmDialog';
import React, { useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  type Timestamp,
} from 'firebase/firestore';
import { db, auth } from '../firebase';
import { GuideEditor } from './GuideEditor';
import { starterGuides } from '../data/islandGuides';

const roles = {
  author: 'Автор',
  publisher: 'Выпускающий редактор',
  revoked: 'Доступ отозван',
};
type Role = keyof typeof roles;
type RecordRow = {
  uid: string;
  email: string;
  actor?: string;
  role?: Role;
  expiresAt?: Timestamp;
  changedAt?: Timestamp;
  requestedAt?: Timestamp;
  eventId?: string;
};
type AccessProps = { uid: string | null; admin: boolean };
const button =
  'min-h-11 rounded-ctl px-3 py-2 text-sm bg-brand text-white disabled:opacity-50';
const format = (v?: Timestamp) =>
  v?.toDate().toLocaleString('ru-RU', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Bangkok',
  }) ?? '—';
const guidance =
  'Автор видит и редактирует все черновики гидов по Пхукету. Выпускающий редактор также публикует материалы и снимает их с публикации. Эти права не открывают доступ к CRM, счетам и управлению пользователями.';
const failed =
  'Не удалось обновить данные. Проверьте подключение и права доступа.';
export default function StaffAccess({ uid, admin }: AccessProps) {
  return admin && uid ? <AccessManager key={uid} uid={uid} /> : null;
}
function AccessManager({ uid }: { uid: string; key?: string }) {
  const [state, assign] = useState({
    requests: [] as RecordRow[],
    grants: [] as RecordRow[],
    events: [] as RecordRow[],
  });
  const [status, say] = useState('');
  const [busy, wait] = useState(false);
  const [days, duration] = useState(30);
  async function reload() {
    const [requests, grants, events] = await Promise.all([
      getDocs(collection(db, 'editorRequests')),
      getDocs(collection(db, 'editorGrants')),
      getDocs(
        query(
          collection(db, 'editorEvents'),
          orderBy('changedAt', 'desc'),
          limit(30),
        ),
      ),
    ]);
    const read = (s: typeof requests) =>
      s.docs.map((d) => ({ uid: d.id, ...d.data() }) as RecordRow);
    assign({
      requests: read(requests),
      grants: read(grants),
      events: read(events),
    });
  }
  async function perform(action?: () => Promise<void>) {
    wait(true);
    say('Загружаем…');
    try {
      await action?.();
      say(action ? 'Решение сохранено.' : '');
      try {
        await reload();
      } catch {
        say((action ? 'Решение сохранено. ' : '') + failed);
      }
    } catch {
      say('Решение не сохранено. Обновите список и проверьте заявку.');
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    void perform();
  }, []);
  async function decide(row: RecordRow, role: Role | 'decline') {
    const revoke = role === 'revoked',
      decline = role === 'decline';
    const target = row.uid,
      previous = state.grants.find((g) => g.uid === target);
    const label = revoke
      ? 'Отозвать доступ к редакции'
      : decline
        ? 'Отклонить запрос'
        : 'Назначить роль «' + roles[role] + '» на ' + days + ' дн.';
    if (!(await askConfirm(label + ' для ' + row.email + '?'))) return;
    void perform(async () => {
      const grant = doc(db, 'editorGrants', target),
        request = doc(db, 'editorRequests', target),
        event = doc(collection(db, 'editorEvents'));
      await runTransaction(db, async (tx) => {
        const old = await tx.get(grant);
        if (old.data()?.eventId !== previous?.eventId) throw Error('changed');
        if (!revoke) {
          const current = await tx.get(request);
          if (
            !current.exists() ||
            current.data().email !== row.email ||
            !current.data().requestedAt.isEqual(row.requestedAt)
          )
            throw Error('changed');
          tx.delete(request);
        }
        if (decline) return;
        const record = {
          uid: target,
          email: row.email,
          role,
          actor: uid,
          changedAt: serverTimestamp(),
          expiresAt: revoke
            ? serverTimestamp()
            : new Date(Date.now() + days * 86400000),
          eventId: event.id,
        };
        tx.set(event, record);
        tx.set(grant, record);
      });
    });
  }
  return (
    <section className="bg-white rounded-card border p-4 space-y-3 text-sm break-words">
      <h3 className="font-bold text-lg">Сотрудники редакции</h3>
      <p>{guidance}</p>
      <p>
        Попросите сотрудника открыть «Доступ к редакции» в профиле и отправить
        запрос. Перед назначением сверьте подтверждённую почту и ID с
        сотрудником. Срок и время указаны по Пхукету.
      </p>
      <div className="flex flex-wrap gap-2 items-center">
        <label>
          Срок доступа{' '}
          <select
            className="border rounded-ctl p-2"
            value={days}
            onChange={(e) => duration(Number(e.target.value))}
          >
            {[7, 30, 90].map((n) => (
              <option key={n} value={n}>
                {n} дн.
              </option>
            ))}
          </select>
        </label>
        <button type="button" className={button} disabled={busy} onClick={() => perform()}>
          Обновить список
        </button>
      </div>
      <p role="status">{status}</p>
      <h4 className="font-semibold">Запросы · {state.requests.length}</h4>
      {state.requests.map((r) => (
        <div className="border-t py-3" key={r.uid}>
          <b>{r.email}</b> · {format(r.requestedAt)}
          <p>ID {r.uid}</p>
          <div className="flex flex-wrap gap-2 mt-2">
            {(['author', 'publisher', 'decline'] as const).map((k) => (
              <button type="button"
                key={k}
                disabled={busy || (uid === r.uid && k !== 'decline')}
                className={button}
                onClick={() => decide(r, k)}
              >
                {k === 'decline' ? 'Отклонить' : roles[k]}
              </button>
            ))}
          </div>
        </div>
      ))}
      <h4 className="font-semibold">Назначения</h4>
      {state.grants
        .filter((r) => r.role !== 'revoked')
        .map((r) => (
          <div key={r.uid} className="border-t py-3">
            <b>{r.email}</b> · {roles[r.role!]}
            <p>ID {r.uid}</p>
            <p>
              {(r.expiresAt?.toMillis() ?? 0) <= Date.now()
                ? 'Срок истёк'
                : 'Действует до'}{' '}
              {format(r.expiresAt)}
            </p>
            <button type="button"
              className="text-danger underline min-h-11"
              disabled={busy}
              onClick={() => decide(r, 'revoked')}
            >
              Отозвать доступ
            </button>
          </div>
        ))}
      <details>
        <summary className="cursor-pointer py-2">
          Последние 30 изменений прав
        </summary>
        {state.events.map((r) => (
          <div key={r.eventId} className="border-t py-2">
            {format(r.changedAt)} · {r.email} · {roles[r.role!]}
            <p>ID администратора {r.actor}</p>
          </div>
        ))}
      </details>
    </section>
  );
}

export function EmployeeDesk({ uid }: { uid: string | null }) {
  const [opened, open] = useState(false);
  return uid ? (
    <details
      onToggle={(e) => open(e.currentTarget.open)}
      className="my-3 bg-white rounded-card p-4 border text-sm"
    >
      <summary className="cursor-pointer font-semibold">
        Доступ к редакции
      </summary>
      {opened && <EmployeeSession key={uid} uid={uid} />}
    </details>
  ) : null;
}
function EmployeeSession({ uid }: { uid: string; key?: string }) {
  const [grant, store] = useState<RecordRow>();
  const [status, say] = useState('');
  const [busy, wait] = useState(false);
  const email = auth.currentUser?.email;
  useEffect(
    () =>
      onSnapshot(
        doc(db, 'editorGrants', uid),
        { includeMetadataChanges: true },
        (s) => {
          if (!s.metadata.fromCache) store(s.data() as RecordRow | undefined);
        },
        () => {
          store(undefined);
          say(failed);
        },
      ),
    [uid],
  );
  useEffect(() => {
    if (!grant?.expiresAt) return;
    const timer = setInterval(() => {
      if (grant.expiresAt!.toMillis() <= Date.now()) store(undefined);
    }, 30000);
    return () => clearInterval(timer);
  }, [grant]);
  const allowed =
    grant &&
    grant.email === email &&
    grant.role !== 'revoked' &&
    (grant.expiresAt?.toMillis() ?? 0) > Date.now();
  async function request() {
    if (
      !email ||
      !auth.currentUser?.emailVerified ||
      auth.currentUser.uid !== uid
    )
      return say('Войдите с подтверждённым адресом почты.');
    wait(true);
    try {
      await setDoc(doc(db, 'editorRequests', uid), {
        email,
        requestedAt: serverTimestamp(),
      });
      say(
        'Запрос отправлен. Когда администратор подтвердит доступ, здесь появится редактор.',
      );
    } catch {
      say(failed);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="space-y-3 mt-3 break-words">
      {allowed && (
        <>
          <p>
            {roles[grant.role!]} · до {format(grant.expiresAt)} по Пхукету
          </p>
          <a href="/lifestyle/editorial?destination=phuket&lang=ru" className="inline-flex items-center min-h-11 rounded-card bg-brand px-4 font-semibold text-white">
            Открыть редакцию Lifestyle
          </a>
          <h3 className="text-card">Библиотека гидов</h3>
          <EditorialWorkspace
            key={grant.eventId}
            draftsOnly={grant.role === 'author'}
          />
        </>
      )}
      <p>{guidance}</p>
      <p>
        Администратор получит ваш адрес {email} и ID {uid}.
      </p>
      <button type="button" className={button} onClick={request} disabled={busy}>
        {allowed ? 'Запросить изменение прав' : 'Запросить доступ'}
      </button>
      <p role="status">{status}</p>
    </div>
  );
}
function EditorialWorkspace({
  draftsOnly,
}: {
  draftsOnly: boolean;
  key?: string;
}) {
  const [rows, list] = useState(starterGuides);
  useEffect(
    () =>
      onSnapshot(collection(db, 'guideBooks/phuket/published'), (snapshot) => {
        if (snapshot.metadata.hasPendingWrites) return;
        const byId = new Map(starterGuides.map((g) => [g.id, g]));
        for (const d of snapshot.docs) {
          const data = d.data();
          if (data.hidden) byId.delete(d.id);
          else if (data.content && data.updated && data.published)
            byId.set(d.id, {
              ...data.content,
              id: d.id,
              updated: data.updated.toMillis(),
              published: data.published.toMillis(),
            });
        }
        list([...byId.values()]);
      }),
    [],
  );
  return <GuideEditor draftsOnly={draftsOnly} rows={rows} />;
}
