import { useEffect, useMemo, useState } from 'react';
import { firebase } from '../firebaseLazy';
import { dictionary, languages, type Catalog, type Locale } from '../locales';
import { textSection, textSections } from '../domain/textSections';
import { figures, over, roomFor, toneHints } from '../domain/writingHints';
import { Counter, Hints } from './WritingHints';
import { askConfirm } from './ConfirmDialog';
import { textRef, useEdits } from './Translations';

type Row = { id: string; ru: string; en: string; places: number; sections: string[] };
const codes = Object.keys(languages).sort((a, b) => Number(b === 'ru') - Number(a === 'ru')) as Locale[];
const others = codes.filter((code) => code !== 'ru' && code !== 'en');
const page = 40;
const field = 'block w-full min-h-11 rounded-ctl border border-line bg-white p-2.5 text-base';
const keyOf = (row: Row, code: Locale) => (code === 'ru' ? row.ru : row.en);

/** Every interface text on the site, in every language. A saved change is live at once. */
export function SiteTextEditor() {
  const edits: Record<Locale, ReturnType<typeof useEdits>> = {
    ru: useEdits('ru'), en: useEdits('en'), fr: useEdits('fr'), de: useEdits('de'), th: useEdits('th'), zh: useEdits('zh'),
  };
  const [rows, load] = useState<Row[]>();
  const [built, translate] = useState<Partial<Record<Locale, Catalog>>>({});
  const [query, search] = useState('');
  const [section, choose] = useState('');
  const [changedOnly, filter] = useState(false);
  const [limit, more] = useState(page);
  const [open, select] = useState('');
  const [failed, fail] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([import('virtual:site-texts'), ...others.map(dictionary)]).then(([texts, ...catalogs]) => {
      if (!active) return;
      const { files, rows } = texts.default;
      const names = files.map(textSection);
      load(rows.map(([ru, en, at]) => ({ id: ru + '\u0000' + en, ru, en, places: at.length, sections: [...new Set(at.map((n) => names[n]))] })));
      translate(Object.fromEntries(others.map((code, n) => [code, catalogs[n]])));
    }, () => active && fail(true));
    return () => { active = false; };
  }, []);

  const current = (row: Row, code: Locale) =>
    edits[code]?.values[keyOf(row, code)] ?? (code === 'ru' ? row.ru : code === 'en' ? row.en : built[code]?.[row.en] ?? '');
  const changed = (row: Row) => codes.some((code) => edits[code]?.values[keyOf(row, code)] !== undefined);
  const signature = codes.map((code) => edits[code]?.values);
  const shown = useMemo(() => {
    const words = query.toLocaleLowerCase('ru').split(/\s+/).filter(Boolean);
    return (rows ?? []).filter((row) => {
      if (section ? !row.sections.includes(section) : !words.length && !changedOnly && row.sections.every((s) => s === 'Админка и CRM')) return false;
      if (changedOnly && !changed(row)) return false;
      if (!words.length) return true;
      const text = [row.ru, row.en, current(row, 'ru'), current(row, 'en')].join(' ').toLocaleLowerCase('ru');
      return words.every((word) => text.includes(word));
    });
  }, [rows, query, section, changedOnly, ...signature]);
  const error = codes.some((code) => edits[code]?.error);

  if (failed) return <p role="alert">Не удалось загрузить список текстов. Обновите страницу.</p>;
  if (!rows) return <p role="status">Загружаем тексты…</p>;
  return (
    <section aria-label="Тексты сайта" className="min-w-0 space-y-4 text-sm">
      <p className="max-w-prose text-muted">Скопируйте фразу с сайта и вставьте в поиск. Правка видна гостям сразу после сохранения. Пустое поле возвращает исходный текст.</p>
      <div className="flex flex-wrap gap-3">
        <input type="search" className={field + ' flex-1 basis-64'} aria-label="Поиск по текстам сайта" placeholder="Фраза на русском или английском" value={query}
          onChange={(e) => { search(e.target.value); more(page); }} />
        <select className={field + ' sm:!w-72'} aria-label="Раздел сайта" value={section} onChange={(e) => { choose(e.target.value); more(page); }}>
          <option value="">Весь сайт</option>
          {textSections.map((name) => <option key={name}>{name}</option>)}
        </select>
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" className="size-5 accent-brand" checked={changedOnly} onChange={(e) => { filter(e.target.checked); more(page); }} />
          Только изменённые
        </label>
      </div>
      {error && <p role="alert" className="text-danger">Нет доступа к сохранённым правкам. Проверьте соединение и вход.</p>}
      <p role="status">Найдено · {shown.length.toLocaleString('ru-RU')}</p>
      <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-white">
        {shown.slice(0, limit).map((row) => (
          <li key={row.id}>
            <button type="button" aria-expanded={open === row.id} className="grid w-full gap-0.5 p-4 text-left hover:bg-mist" onClick={() => select(open === row.id ? '' : row.id)}>
              <span className="text-base text-ink">{current(row, 'ru')}</span>
              <span className="text-muted">{current(row, 'en')}</span>
              <span className="text-xs text-muted">{row.sections.join(', ')}{changed(row) ? ' · изменён' : ''}</span>
            </button>
            {open === row.id && <Fields row={row} built={(code) => built[code]?.[row.en]} value={(code) => current(row, code)} edits={edits} />}
          </li>
        ))}
        {!shown.length && <li className="p-4 text-muted">Ничего не нашли. Возьмите фразу короче, без цен и дат. Тексты гидов и ситуаций правятся в соседних вкладках.</li>}
      </ul>
      {shown.length > limit && <button type="button" className="min-h-11 rounded-ctl border border-line bg-white px-4 font-semibold text-brand" onClick={() => more(limit + page)}>Показать ещё</button>}
    </section>
  );
}

function Fields({ row, built, value, edits }: { row: Row; built: (code: Locale) => string | undefined; value: (code: Locale) => string; edits: Record<Locale, ReturnType<typeof useEdits>> }) {
  const [initial] = useState(() => Object.fromEntries(codes.map((code) => [code, value(code)])) as Record<Locale, string>);
  const [draft, write] = useState(initial);
  const [saved, remember] = useState(initial);
  const [busy, lock] = useState(false);
  const [status, say] = useState('');
  const dirty = codes.filter((code) => draft[code] !== saved[code]);
  const room = (code: Locale) => roomFor(row.ru, row.en, built(code));
  const long = dirty.filter((code) => over(draft[code], room(code)));
  async function save() {
    const wrong = others.find((code) => dirty.includes(code) && draft[code].trim() && figures(draft[code]) !== figures(draft.en.trim() || row.en));
    if (wrong) return say(languages[wrong] + ': числа, валюты и проценты должны совпадать с английским текстом.');
    lock(true);
    say('Сохраняем…');
    try {
      const sdk = await firebase();
      await sdk.fs.runTransaction(sdk.db, async (tx) => {
        const snaps = await Promise.all(dirty.map((code) => tx.get(textRef(sdk, code))));
        dirty.forEach((code, n) => {
          const key = keyOf(row, code);
          const copy: Catalog = { ...snaps[n].data()?.payload?.copy };
          if ((copy[key] ?? '') !== (edits[code]?.values[key] ?? '')) throw Error('conflict');
          const text = draft[code].trim();
          const original = code === 'ru' ? row.ru : code === 'en' ? row.en : undefined;
          if (text && text !== original) copy[key] = text;
          else delete copy[key];
          tx.set(snaps[n].ref, { id: snaps[n].ref.id, registryType: 'taxonomies', payload: { copy }, updatedAt: sdk.fs.serverTimestamp() });
        });
      });
      remember(draft);
      say('Сохранено. На сайте уже новый текст.');
    } catch (e) {
      say(e instanceof Error && e.message === 'conflict' ? 'Текст изменили в другом окне. Закройте строку и откройте снова.' : 'Не удалось сохранить. Проверьте соединение и права доступа.');
    } finally {
      lock(false);
    }
  }
  return (
    <fieldset disabled={busy || codes.some((code) => !edits[code]?.ready)} className="space-y-3 border-t border-line bg-mist p-4">
      {row.places > 1 && <p className="text-muted">Этот текст стоит в нескольких местах, изменится везде.</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        {codes.map((code) => (
          <div key={code}><label className="block">{languages[code]}
            <textarea className={field} lang={code} rows={Math.min(6, Math.ceil((draft[code].length + 1) / 60) + 1)} maxLength={2000} value={draft[code]}
              placeholder={code === 'ru' ? row.ru : row.en} onChange={(e) => write({ ...draft, [code]: e.target.value })} />
          </label>{dirty.includes(code) && <Counter text={draft[code]} limit={room(code)} />}</div>
        ))}
      </div>
      <Hints stops={long.map((code) => languages[code] + ': текст не поместится на своём месте. Сократите знаков на ' + over(draft[code], room(code)) + '.')}
        tips={toneHints(dirty.map((code) => draft[code]).join('\n'), (ru) => ru)} />
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" disabled={!dirty.length || !!long.length} className="min-h-11 rounded-ctl bg-brand px-4 font-semibold text-white disabled:opacity-50" onClick={save}>Сохранить</button>
        <button type="button" className="min-h-11 px-2 font-semibold text-brand underline" onClick={async () => {
          if (await askConfirm('Вернуть исходный текст на всех языках?')) write(Object.fromEntries(codes.map((code) => [code, ''])) as Record<Locale, string>);
        }}>Вернуть исходный</button>
        <p role="status">{status}</p>
      </div>
    </fieldset>
  );
}
