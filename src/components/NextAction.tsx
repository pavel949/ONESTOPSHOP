import React, { useState, useEffect } from 'react';
import {
  collection,
  doc,
  query,
  orderBy,
  limit,
  onSnapshot,
  runTransaction,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '../firebase';
import { phuketDay } from '../domain/guides';
type Action = {
  due: string;
  action: string;
  updatedAt: { toMillis(): number };
};
const cls = 'p-3 rounded-lg border min-h-11 max-w-full';
export function NextAction({
  actor,
  uid,
  open,
}: {
  key?: string;
  actor: string;
  uid: string;
  open: (uid: string) => void;
}) {
  const [list, load] = useState<Record<string, Action>>({});
  const [ready, set] = useState(false);
  const [status, say] = useState('');
  const [busy, wait] = useState(false);
  const today = phuketDay(Date.now());
  const tasks = collection(db, 'workDiaries', actor, 'nextActions');
  useEffect(() => {
    const update = (values: Record<string, Action>, ok: boolean) => {
      set(ok);
      if (ok) load(values);
    };
    const fail = () => {
      set(false);
      say('Не удалось получить список дел.');
    };
    const options = { includeMetadataChanges: true };
    if (uid)
      return onSnapshot(
        doc(tasks, uid),
        options,
        (s) =>
          update(
            s.exists() ? { [uid]: s.data() as Action } : {},
            !s.metadata.fromCache && !s.metadata.hasPendingWrites,
          ),
        fail,
      );
    return onSnapshot(
      query(tasks, orderBy('due'), limit(50)),
      options,
      (s) =>
        update(
          Object.fromEntries(s.docs.map((d) => [d.id, d.data() as Action])),
          !s.metadata.fromCache && !s.metadata.hasPendingWrites,
        ),
      fail,
    );
  }, [actor, uid]);
  const task = list[uid];
  async function save(data?: FormData) {
    const action = String(data?.get('action') ?? '').trim(),
      due = String(data?.get('due') ?? '');
    if (data && (!action || !due)) return say('Укажите задачу и дату.');
    wait(true);
    say('');
    try {
      await runTransaction(db, async (tx) => {
        const ref = doc(tasks, uid),
          latest = await tx.get(ref);
        if (latest.data()?.updatedAt.toMillis() !== task?.updatedAt.toMillis())
          throw Error();
        if (data) tx.set(ref, { action, due, updatedAt: serverTimestamp() });
        else tx.delete(ref);
      });
      say(data ? 'Следующий шаг сохранён.' : 'Задача выполнена.');
    } catch {
      say(
        'Не удалось сохранить. Проверьте актуальность задачи и повторите попытку.',
      );
    } finally {
      wait(false);
    }
  }
  return (
    <section className="rounded-xl bg-stone-50 p-3 space-y-2">
      <h3 className="font-semibold">
        {uid ? 'Следующий шаг' : 'Мои ближайшие дела'}
      </h3>
      {status && <p role="status">{status}</p>}
      {!ready && !status && <p>Обновляем задачи…</p>}
      {uid ? (
        <form
          key={task?.updatedAt.toMillis() ?? 0}
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void save(new FormData(e.currentTarget));
          }}
        >
          <input
            className={cls + ' flex-auto'}
            name="action"
            aria-label="Следующий шаг"
            defaultValue={task?.action}
            required
            placeholder="Например, уточнить даты поездки"
            maxLength={180}
          />
          <input
            className={cls}
            type="date"
            aria-label="Срок задачи"
            name="due"
            required
            defaultValue={task?.due ?? today}
          />
          <button disabled={busy || !ready} className={cls}>
            Сохранить задачу
          </button>
          {task && (
            <button
              type="button"
              className={cls}
              disabled={busy || !ready}
              onClick={() => save()}
            >
              Готово
            </button>
          )}
        </form>
      ) : (
        ready && (
          <>
            {!Object.keys(list).length && (
              <p>
                Дел пока нет. Запланируйте следующий шаг в карточке клиента.
              </p>
            )}
            {Object.entries<Action>(list)
              .sort((a, b) => a[1].due.localeCompare(b[1].due))
              .map(([id, item]) => (
                <button
                  key={id}
                  className={cls + ' block w-full text-left bg-white'}
                  onClick={() => open(id)}
                >
                  <strong>
                    {item.due < today
                      ? 'Просрочено · '
                      : item.due === today
                        ? 'Сегодня · '
                        : ''}
                    {item.due}
                  </strong>{' '}
                  · {item.action} →
                </button>
              ))}
            {Object.keys(list).length === 50 && (
              <p>Показаны первые 50 задач по сроку.</p>
            )}
          </>
        )
      )}
    </section>
  );
}
