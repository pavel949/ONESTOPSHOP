import { useState, useEffect } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  setDoc,
  deleteDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, db } from '../firebase';
import { useLanguage } from '../i18n';
import { copyRates } from '../domain/seasonRules';
import type { CalendarDateOverride as Rule } from '../types';

export default function RateLibrary({
  rules,
  unitId,
  scope,
  change,
}: {
  rules: Rule[];
  unitId?: string;
  scope: string;
  change: (rules: Rule[]) => void;
}) {
  const { t } = useLanguage();
  const [uid, user] = useState('');
  const [name, setName] = useState('');
  const [message, notify] = useState('');
  const [busy, lock] = useState(false);
  const [sets, list] = useState<{ name: string; id: string; rules: Rule[] }[]>(
    [],
  );
  useEffect(
    () =>
      onAuthStateChanged(auth, (u) => {
        list([]);
        user(u?.uid ?? '');
      }),
    [],
  );
  const error = t(
    'Не удалось открыть или сохранить набор. Проверьте подключение и права.',
    'Unable to load or save presets. Check connection and permissions.',
  );
  useEffect(() => {
    if (!uid) return;
    return onSnapshot(
      collection(db, 'users', uid, 'rateSets'),
      (snap) =>
        list(
          snap.docs.map((d) => ({
            id: d.id,
            name: d.get('name'),
            rules: d.get('rules'),
          })),
        ),
      () => notify(error),
    );
  }, [uid, error]);
  if (!uid) return null;
  const local = copyRates(
    rules.filter((r) => r.unitId === unitId),
    undefined,
    'preset',
  );
  async function persist(id?: string) {
    if (uid !== auth.currentUser?.uid || busy) return;
    lock(true);
    try {
      const ref = collection(db, 'users', uid, 'rateSets');
      if (id) await deleteDoc(doc(ref, id));
      else {
        await setDoc(doc(ref), {
          name: name.trim(),
          rules: local,
          updatedAt: serverTimestamp(),
        });
        setName('');
      }
      notify(t('Изменения сохранены', 'Saved'));
    } catch {
      notify(error);
    } finally {
      lock(false);
    }
  }
  return (
    <details className="p-3 bg-mist border border-line rounded-xl text-sm">
      <summary className="cursor-pointer font-semibold">
        {t('Мои наборы тарифов', 'My rate sets')} · {scope}
      </summary>
      <p className="my-2">
        {t(
          'Сохраняются цены, даты и скидки выбранной строки календаря. Брони, закрытия и разовые пропуски ежегодных сезонов не копируются.',
          'Save prices, periods and discounts for the selected scope. Bookings, closures and yearly exceptions are excluded.',
        )}
      </p>
      <input
        className="p-2 border rounded-lg w-full"
        placeholder={t('Название набора', 'Preset name')}
        maxLength={64}
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <button
        className="p-3 text-brand disabled:opacity-50"
        type="button"
        disabled={busy || !name.trim() || !local.length || local.length > 365}
        onClick={() => persist()}
      >
        {t('Сохранить набор', 'Save preset')} · {local.length}
      </button>
      {sets.map((s) => (
        <div
          key={s.id}
          className="flex flex-wrap items-center gap-2 border-t py-2"
        >
          <span className="break-all">
            {s.name} · {s.rules.length}
          </span>
          <button
            type="button"
            className="p-2 text-brand"
            onClick={() => {
              const next = copyRates(s.rules, unitId, crypto.randomUUID());
              if (next.length + rules.length > 365)
                return notify(
                  t('Превышен лимит в 365 правил.', 'Over 365 rules.'),
                );
              if (
                confirm(
                  t('Добавить цены для', 'Append rates for') +
                    ' ' +
                    scope +
                    '? ' +
                    t(
                      'На пересечениях приоритет получат новые цены этого уровня.',
                      'New prices take precedence at this level.',
                    ),
                )
              ) {
                change([...rules, ...next]);
                notify(
                  t(
                    'Набор применён. Сохраните объект.',
                    'Applied. Save the listing.',
                  ),
                );
              }
            }}
          >
            {t('Применить', 'Apply')}
          </button>
          <button
            type="button"
            disabled={busy}
            className="p-2"
            onClick={() =>
              confirm(t('Удалить набор из библиотеки?', 'Delete preset?')) &&
              persist(s.id)
            }
          >
            {t('Удалить', 'Delete')}
          </button>
        </div>
      ))}
      <p role="status">{message}</p>
    </details>
  );
}
