import { askConfirm } from './ConfirmDialog';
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
import { formatThb } from '../domain/seasonRules';
import {
  ratePreset,
  applyRatePreset,
  type RatePreset,
  type RateRows,
  type Extras,
} from '../domain/ratePresets';

const none = { base: false, policy: false };

function Options({
  preset,
  value,
  change,
}: {
  preset: RatePreset;
  value: Extras;
  change: (v: Extras) => void;
}) {
  const { t } = useLanguage();
  const { bahtRate: base, bookingPolicy: policy } = preset;
  const labels = {
    flexible: t('Гибкая', 'Flexible'),
    moderate: t('Умеренная', 'Moderate'),
    strict: t('Строгая', 'Strict'),
    non_refundable: t('Без возврата', 'Non-refundable'),
  };
  return (
    <>
      {base && (
        <label className="flex w-full gap-2 py-2 items-center">
          <input
            type="checkbox"
            checked={value.base}
            onChange={(e) => change({ ...value, base: e.target.checked })}
          />
          {t('Базовая цена', 'Base price')} · {formatThb(base.nightly)}
          {base.weekend
            ? ' · ' + t('выходные', 'weekends') + ' ' + formatThb(base.weekend)
            : ''}
        </label>
      )}
      {policy && (
        <label className="flex gap-2 w-full py-2 items-start">
          <input
            className="mt-1"
            type="checkbox"
            checked={value.policy}
            onChange={(e) => change({ ...value, policy: e.target.checked })}
          />
          <span className="break-words min-w-0">
            {t('Условия бронирования', 'Booking terms')}
            {policy.shortCancellation && (
              <span className="block">
                {t('До 28 ночей', 'Under 28 nights')} ·{' '}
                {labels[policy.shortCancellation]} {policy.shortTerms}
              </span>
            )}
            {policy.longCancellation && (
              <span className="block">
                {t('От 28 ночей', '28+ nights')} ·{' '}
                {labels[policy.longCancellation]} {policy.longTerms}
              </span>
            )}
            {policy.noticeDays !== undefined && (
              <span className="block">
                {policy.noticeDays === 0
                  ? t('В день заезда', 'Same day')
                  : t('Дней до заезда', 'Days before arrival') +
                    ' · ' +
                    policy.noticeDays}
                {policy.cutoff
                  ? ' ' + t('до', 'until') + ' ' + policy.cutoff
                  : ''}
              </span>
            )}
          </span>
        </label>
      )}
    </>
  );
}

export default function RateLibrary({
  rows,
  unitId,
  scope,
  change,
}: {
  rows: RateRows;
  unitId?: string;
  scope: string;
  change: (rows: RateRows) => void;
}) {
  const { t } = useLanguage();
  const [uid, user] = useState('');
  const [name, setName] = useState('');
  const [message, notify] = useState('');
  const [busy, lock] = useState(false);
  const [sets, list] = useState<(RatePreset & { id: string; name: string })[]>(
    [],
  );
  const [saveExtras, setSaveExtras] = useState<Extras>(none);
  const [selected, select] = useState<Record<string, Extras>>({});
  useEffect(() => {
    setSaveExtras(none);
    select({});
    notify('');
    setName('');
  }, [unitId, uid]);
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
            bahtRate: d.get('bahtRate'),
            bookingPolicy: d.get('bookingPolicy'),
          })),
        ),
      () => notify(error),
    );
  }, [uid, error]);
  if (!uid) return null;
  const local = ratePreset(rows, unitId, { base: true, policy: true });
  const payload = ratePreset(rows, unitId, saveExtras);
  async function persist(id?: string) {
    if (uid !== auth.currentUser?.uid || busy) return;
    lock(true);
    try {
      const ref = collection(db, 'users', uid, 'rateSets');
      if (id) await deleteDoc(doc(ref, id));
      else {
        await setDoc(doc(ref), {
          name: name.trim(),
          ...payload,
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
    <details className="p-3 bg-mist border border-line rounded-card text-sm">
      <summary className="cursor-pointer font-semibold">
        {t('Мои наборы тарифов', 'My rate sets')} · {scope}
      </summary>
      <p className="my-2">
        {t(
          'Цены на выбранные даты и скидки войдут в набор. Отметьте, что добавить из настроек этой строки. Брони, закрытые даты, унаследованные условия и разовые пропуски сезонов не переносятся.',
          'Date rates and discounts are included. Select any additional settings from this row. Bookings, closures, inherited settings and one-off seasonal exceptions are excluded.',
        )}
      </p>
      <Options preset={local} value={saveExtras} change={setSaveExtras} />
      <input
        className="p-2 border rounded-ctl w-full"
        aria-label={t('Название набора', 'Preset name')}
        placeholder={t('Название набора', 'Preset name')}
        maxLength={64}
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <button
        className="p-3 text-brand disabled:opacity-50"
        type="button"
        disabled={
          busy ||
          !name.trim() ||
          (!payload.rules.length &&
            !payload.bahtRate &&
            !payload.bookingPolicy) ||
          payload.rules.length > 365
        }
        onClick={() => persist()}
      >
        {t('Сохранить набор', 'Save preset')}
      </button>
      {sets.length > 0 && (
        <p className="text-xs my-2">
          {t(
            'Отметьте базовую цену и условия, если хотите заменить их в выбранной строке календаря. Без отметки они сохранятся без изменений.',
            'Select base price or terms to replace them on the chosen calendar row. Unchecked settings stay unchanged.',
          )}
        </p>
      )}
      {sets.map((s) => (
        <div
          key={s.id}
          role="group"
          aria-label={s.name}
          className="flex flex-wrap items-center gap-2 border-t py-2"
        >
          <span className="break-all">
            {s.name}
            {s.rules.length > 0
              ? ' · ' + t('Периодов', 'Periods') + ' ' + s.rules.length
              : ''}
          </span>
          <Options
            preset={s}
            value={selected[s.id] ?? none}
            change={(opts) => select({ ...selected, [s.id]: opts })}
          />
          <button
            type="button"
            disabled={
              busy ||
              (!s.rules.length &&
                !selected[s.id]?.base &&
                !selected[s.id]?.policy)
            }
            className="p-2 text-brand disabled:opacity-50"
            onClick={async () => {
              const extras = selected[s.id] ?? none;
              const next = applyRatePreset(
                rows,
                s,
                unitId,
                extras,
                crypto.randomUUID(),
              );
              if (next === 'invalid')
                return notify(
                  t('Проверьте настройки набора.', 'Check preset settings.'),
                );
              if (next === 'limit')
                return notify(
                  t('Превышен лимит в 365 правил.', 'Over 365 rules.'),
                );
              if (
                (await askConfirm(
                  t('Применить набор к строке', 'Apply preset to') +
                    ' ' +
                    scope +
                    '? ' +
                    (s.rules.length
                      ? t(
                          'На пересечениях приоритет получат новые цены этого уровня.',
                          'New prices take precedence at this level.',
                        )
                      : '') +
                    (extras.base || extras.policy
                      ? t(
                          ' Выбранные настройки полностью заменят соответствующие настройки этой строки.',
                          'Selected settings replace the corresponding settings for this row.',
                        )
                      : ''),
                ))
              ) {
                change(next);
                select({});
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
            onClick={async () =>
              (await askConfirm(t('Удалить набор из библиотеки?', 'Delete preset?'))) &&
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
