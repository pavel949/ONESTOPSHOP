import { askConfirm } from './ConfirmDialog';
import { createContext, useContext, useEffect, useState } from 'react';
import { firebase, live, type Sdk } from '../firebaseLazy';
import {
  defaults,
  normalize,
  fields,
  blocks,
  filters,
  type Settings,
  type Market,
} from '../domain/storefront';
import { marketNames } from '../domain/marketCopy';
import { niches } from '../domain/marketHubs';
type Payload = Partial<Record<Market, Settings>>;
const ref = ({ fs, db }: Sdk, id: string) => fs.doc(db, 'platformRegistries', 'storefront_' + id);
export function usePages(id: string) {
  const [state, set] = useState<{
    id: string;
    data: Payload;
    ready: boolean;
    error?: boolean;
  }>();
  useEffect(
    () =>
      live(sdk => sdk.fs.onSnapshot(
        ref(sdk, id),
        (snap) => set({ id, data: snap.data()?.payload ?? {}, ready: true }),
        () => set({ id, data: {}, ready: false, error: true }),
      )),
    [id],
  );
  return state?.id === id
    ? state
    : { id, data: {} as Payload, ready: false, error: false };
}
export const Pages = createContext<ReturnType<typeof usePages>>({
  id: '',
  ready: false,
  data: {},
});
export function usePage(m: Market) {
  return normalize(m, useContext(Pages).data[m]);
}
export function StorefrontEditor() {
  const { id, ready, error } = useContext(Pages);
  const [changed, mark] = useState(false);
  const [m, select] = useState<Market>('stays');
  return (
    <details className="border border-line rounded-card p-4 bg-white text-sm">
      <summary className="cursor-pointer font-semibold py-2">
        Витрины маркетплейсов · {id}
      </summary>
      <label>
        Раздел{' '}
        <select
          className="border p-2 rounded-ctl my-3"
          value={m}
          onChange={async (e) => {
            if (
              !changed ||
              (await askConfirm(
                'Перейти в другой раздел и потерять неопубликованные изменения?',
              ))
            )
              select(e.target.value as Market);
          }}
        >
          {Object.entries(marketNames).map(([k, v]) => (
            <option key={k} value={k}>
              {v.ru}
            </option>
          ))}
        </select>
      </label>
      {ready ? (
        <div key={id + m}>
          <Edit m={m} mark={mark} />
        </div>
      ) : error ? (
        'Не удалось загрузить настройки'
      ) : (
        'Загрузка настроек…'
      )}
    </details>
  );
}
function Edit({ m, mark }: { m: Market; mark: (dirty: boolean) => void }) {
  const { id, data } = useContext(Pages);
  const [initial, start] = useState(() => normalize(m, data[m]));
  const [s, set] = useState(initial);
  const [msg, status] = useState('');
  const [busy, lock] = useState(false);
  const update = (patch: Partial<Settings>) => {
    set({ ...s, ...patch });
    status('');
  };
  const dirty = JSON.stringify(initial) !== JSON.stringify(s);
  useEffect(() => mark(dirty), [dirty, mark]);
  async function save() {
    const next = normalize(m, s);
    lock(true);
    status('Сохранение…');
    try {
      const sdk = await firebase();
      await sdk.fs.runTransaction(sdk.db, async (tx) => {
        const r = ref(sdk, id),
          payload = (await tx.get(r)).data()?.payload ?? {};
        if (
          JSON.stringify(normalize(m, payload[m])) !== JSON.stringify(initial)
        )
          throw new Error('conflict');
        tx.set(r, {
          id: r.id,
          registryType: 'taxonomies',
          updatedAt: sdk.fs.serverTimestamp(),
          payload: { ...payload, [m]: next },
        });
      });
      start(next);
      set(next);
      status('Изменения опубликованы');
    } catch (e) {
      status(
        e instanceof Error && e.message === 'conflict'
          ? 'Другой редактор изменил витрину. Загрузите актуальную версию.'
          : 'Ошибка публикации. Проверьте сеть и права доступа.',
      );
    } finally {
      lock(false);
    }
  }
  const toggle = (key: 'enabled' | 'targets', v: string) =>
    update({
      [key]: s[key].includes(v)
        ? s[key].filter((x) => x !== v)
        : [...s[key], v],
    });
  return (
    <fieldset
      disabled={busy}
      className="min-w-0 space-y-4 [&_button]:border [&_button]:rounded-card [&_button]:px-3 [&_button]:min-h-11"
    >
      <p>
        Настройки действуют только для выбранной локации. Перед сменой раздела
        опубликуйте правки.
      </p>
      <details>
        <summary className="cursor-pointer py-3 font-semibold">
          Тексты на двух языках
        </summary>
        {(Object.keys(fields) as (keyof typeof fields)[])
          .filter((k) => m !== 'situations' || k !== 'heading')
          .map((k) => (
            <div key={k} className="grid sm:grid-cols-2 gap-2 my-2">
              {(['ru', 'en'] as const).map((l) => (
                <label key={l}>
                  {fields[k]} · {l.toUpperCase()}
                  <textarea
                    maxLength={600}
                    rows={3}
                    className="w-full border p-2 rounded-ctl"
                    value={s[k][l]}
                    onChange={(e) =>
                      update({ [k]: { ...s[k], [l]: e.target.value } })
                    }
                  />
                </label>
              ))}
            </div>
          ))}
        <p>Пустое поле вернёт стандартный текст.</p>
      </details>
      <h3 className="font-semibold">Быстрые фильтры</h3>
      <div className="flex flex-wrap gap-4">
        {Object.entries(filters[m]).map(([k, v]) => (
          <label key={k}>
            <input
              type="checkbox"
              checked={s.enabled.includes(k)}
              onChange={() => toggle('enabled', k)}
            />{' '}
            {v}
          </label>
        ))}
      </div>
      <h3 className="font-semibold">Порядок блоков</h3>
      {s.order.map((k, i) =>
        m === 'situations' && k === 'extras' ? null : (
          <div className="flex items-center gap-2" key={k}>
            <span className="flex-1">{blocks[k as keyof typeof blocks]}</span>
            {[-1, 1].map((step) => (
              <button
                type="button"
                key={step}
                aria-label={
                  blocks[k as keyof typeof blocks] +
                  (step < 0 ? ' выше' : ' ниже')
                }
                disabled={
                  !s.order[i + step] ||
                  (m === 'situations' && s.order[i + step] === 'extras')
                }
                className="disabled:opacity-30"
                onClick={() => {
                  const order = s.order.slice();
                  order.splice(i, 1);
                  order.splice(i + step, 0, k);
                  update({ order });
                }}
              >
                {step < 0 ? '↑' : '↓'}
              </button>
            ))}
          </div>
        ),
      )}
      {m !== 'situations' ? (
        <>
          <label>
            <input
              type="checkbox"
              checked={s.tips}
              onChange={() => update({ tips: !s.tips })}
            />{' '}
            Показывать советы
          </label>
          <h3 className="font-semibold">Дополнительные продажи</h3>
          <label>
            Где показывать{' '}
            <select
              className="rounded-ctl border p-2"
              value={s.source}
              onChange={(e) => update({ source: e.target.value })}
            >
              <option value="">Во всём разделе</option>
              {niches
                .filter((n) => n[0] === m)
                .map((n) => (
                  <option key={n[1]} value={n[1]}>
                    {n[2]}
                  </option>
                ))}
            </select>
          </label>
          <label>
            {' '}
            Лимит{' '}
            <select
              className="border p-2 rounded-ctl"
              value={s.limit}
              onChange={(e) => update({ limit: Number(e.target.value) })}
            >
              {[1, 2, 3, 4, 5, 6].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <p>
            Отметьте направления в порядке приоритета. Текущую категорию
            пропустим. Снимите все отметки, чтобы отключить блок.
          </p>
          <div className="grid sm:grid-cols-3 gap-2">
            {niches.map((n) => (
              <label key={n[1]}>
                <input
                  type="checkbox"
                  checked={s.targets.includes(n[1])}
                  onChange={() => toggle('targets', n[1])}
                />{' '}
                {s.targets.includes(n[1]) &&
                  s.targets.indexOf(n[1]) + 1 + ' · '}
                {n[2]}
              </label>
            ))}
          </div>
        </>
      ) : (
        <p>Для особенных ситуаций дополнительные продажи отключены.</p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={!dirty}
          className="bg-brand text-white disabled:opacity-50"
          onClick={save}
        >
          Опубликовать витрину
        </button>
        <button
          type="button"
          onClick={() => {
            const live = normalize(m, data[m]);
            start(live);
            set(live);
            status('');
          }}
        >
          Загрузить актуальную версию
        </button>
        <button
          type="button"
          onClick={() => {
            set(defaults(m));
            status('Стандартные настройки готовы к публикации');
          }}
        >
          Вернуть стандартные
        </button>
      </div>
      <p role="status">
        {msg || (dirty ? 'Есть неопубликованные изменения' : '')}
      </p>
    </fieldset>
  );
}
