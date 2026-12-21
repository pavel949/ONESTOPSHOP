import { useEffect, useState, useCallback, type ReactNode } from 'react';
import { firebase, live, type Sdk } from '../firebaseLazy';
import { LanguageContext, useLanguage } from '../i18n';
import {
  dictionary,
  languages,
  localText,
  type Locale,
  type Catalog,
} from '../locales';

const ref = ({ fs, db }: Sdk, code: Locale) => fs.doc(db, 'platformRegistries', 'ui_' + code);
function useEdits(code: Locale) {
  const [snapshot, update] = useState<{
    code: Locale;
    values: Catalog;
    error?: boolean;
  }>();
  useEffect(() => {
    if (code === 'en' || code === 'ru') return;
    return live(sdk => sdk.fs.onSnapshot(
      ref(sdk, code),
      (s) => update({ code, values: s.data()?.payload?.copy ?? {} }),
      () => update({ code, values: {}, error: true }),
    ));
  }, [code]);
  return snapshot?.code === code ? snapshot : undefined;
}

export function TranslationProvider({ children }: { children: ReactNode }) {
  const source = useLanguage();
  const edits = useEdits(source.locale);
  const t = useCallback(
    (ru: string, en: string) => {
      if (
        edits &&
        typeof en === 'string' &&
        typeof edits.values[en.trim()] === 'string'
      )
        return localText(edits.values, en);
      return source.t(ru, en);
    },
    [source.t, edits],
  );
  return (
    <LanguageContext.Provider value={{ ...source, t }}>
      {children}
    </LanguageContext.Provider>
  );
}
export function TranslationEditor() {
  const [open, toggle] = useState(false);
  return (
    <details
      onToggle={(e) => toggle(e.currentTarget.open)}
      className="rounded-card border border-line p-4 text-sm"
    >
      <summary className="py-2 cursor-pointer font-semibold">
        Языки и локализация · Переводы интерфейса
      </summary>
      {open && <Editor />}
    </details>
  );
}
function Editor() {
  const [code, language] = useState<Locale>('fr');
  const [catalog, load] = useState<Catalog>({});
  const edits = useEdits(code);
  const [q, search] = useState(''),
    [key, choose] = useState(''),
    [text, write] = useState(''),
    [status, report] = useState('');
  const [initial, remember] = useState(''),
    [busy, lock] = useState(false);
  useEffect(() => {
    let live = true;
    dictionary(code)
      .then((c) => {
        if (live) load(c);
      })
      .catch(() => report('Словарь недоступен'));
    return () => {
      live = false;
    };
  }, [code]);
  const keys = Object.keys(catalog).filter((k) =>
    [k, catalog[k], edits?.values[k]]
      .join(' ')
      .toLowerCase()
      .includes(q.trim().toLowerCase()),
  );
  async function publish() {
    if (!key || !edits || edits.error || busy) return;
    const value = text.trim();
    const tokens = (s: string) =>
      JSON.stringify(s.match(/\d+|THB|USD|EUR|RUB|%|฿|\$/g)?.sort() ?? []);
    if (value && tokens(value) !== tokens(key)) {
      report('Сохраните числа, валюты и проценты оригинала');
      return;
    }
    lock(true);
    try {
      const sdk = await firebase();
      await sdk.fs.runTransaction(sdk.db, async (tx) => {
        const r = ref(sdk, code),
          snap = await tx.get(r),
          copy = { ...snap.data()?.payload?.copy };
        if ((copy[key] ?? '') !== initial) throw Error();
        if (value && value !== catalog[key]) copy[key] = value;
        else delete copy[key];
        tx.set(r, {
          id: r.id,
          registryType: 'taxonomies',
          payload: { copy },
          updatedAt: sdk.fs.serverTimestamp(),
        });
      });
      choose('');
      report('Изменения опубликованы');
    } catch {
      report(
        'Не удалось сохранить. Проверьте доступ и откройте строку заново.',
      );
    } finally {
      lock(false);
    }
  }
  return (
    <fieldset
      disabled={busy}
      className="space-y-3 [&_select]:p-3 [&_select]:rounded-ctl [&_select]:border [&_select]:w-full"
    >
      <p>
        Изменения применяются ко всем разделам с таким же английским текстом.
        Пустое поле возвращает встроенный перевод.
      </p>
      <select
        aria-label="Язык перевода"
        value={code}
        onChange={(e) => {
          language(e.target.value as Locale);
          load({});
          choose('');
          report('');
        }}
      >
        {(['fr', 'de', 'th', 'zh'] as const).map((k) => (
          <option key={k} value={k}>
            {languages[k]}
          </option>
        ))}
      </select>
      <input
        className="border rounded-ctl p-3 w-full"
        placeholder="Поиск по оригиналу или переводу"
        value={q}
        onChange={(e) => {
          search(e.target.value);
          choose('');
        }}
      />
      <select
        aria-label="Оригинал"
        disabled={!edits || edits.error}
        value={key}
        onChange={(e) => {
          const k = e.target.value;
          choose(k);
          remember(edits?.values[k] ?? '');
          write(edits?.values[k] ?? catalog[k] ?? '');
          report('');
        }}
      >
        <option value="">Найдено {keys.length} · Первые 100</option>
        {keys.slice(0, 100).map((k) => (
          <option key={k} value={k}>
            {k}
          </option>
        ))}
      </select>
      {key && (
        <>
          <p lang="en">{key}</p>
          <textarea
            className="border rounded-ctl w-full p-3"
            lang={code}
            aria-label="Перевод"
            rows={4}
            maxLength={2000}
            value={text}
            onChange={(e) => write(e.target.value)}
          />
          <button
            type="button"
            onClick={publish}
            className="rounded-ctl bg-brand text-white px-4 min-h-11"
          >
            Опубликовать перевод
          </button>
        </>
      )}
      <p role="status">{edits?.error ? 'Нет доступа к переводам' : status}</p>
    </fieldset>
  );
}
