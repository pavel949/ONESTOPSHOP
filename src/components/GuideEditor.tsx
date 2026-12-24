import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { collection, doc, getDocs, runTransaction, serverTimestamp, Timestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { areas, editorialReview, kinds, phuketDay, safeLink, topics, type Guide } from '../domain/guides';
import { draftGuides, englishId } from '../domain/guideBook';
import { blankGuide } from '../data/islandGuides';
import { defaultGuides } from '../data/guideDefaults';
import { phuketServices } from '../data/phuketServices';
import { figures, guideLead, limits, over, similarTitle, structureHints, toneHints, type Writer } from '../domain/writingHints';
import { Counter, Hints } from './WritingHints';
import { askConfirm } from './ConfirmDialog';
import { GuideText } from './GuideText';
import PhotoUploadButton from './PhotoUploadButton';

type Action = 'draft' | 'publish' | 'archive';
type Filter = 'all' | 'drafts' | 'review' | 'russian';
const filters: Record<Filter, string> = {
  all: 'Все',
  drafts: 'Черновики',
  review: 'Пора проверить',
  russian: 'Без английского',
};
const field = 'block w-full min-h-11 rounded-ctl border border-line bg-white p-2.5 text-base';
const quiet = 'min-h-11 rounded-ctl border border-line bg-white px-4 font-semibold text-brand hover:border-brand';
const main = 'min-h-11 rounded-ctl bg-brand px-4 font-semibold text-white hover:bg-brand-hover';
const inThreeMonths = () => phuketDay(Date.now() + 90 * 86400000);
const day = (ms: number) => new Date(ms).toLocaleDateString('ru-RU', { timeZone: 'Asia/Bangkok' });
const localPhoto = /^\/(guides|bang)\/[\w/-]+\.webp$/;

const ru: Writer = (text) => text;
/** The guide card holds the title and the first paragraph, so both have a limit in each language. */
const tooLong = (g: Guide) => [{ name: 'русский', ...g }, ...(g.en ? [{ ...g.en, name: 'английский' }] : [])].flatMap((x) => [
  over(x.title, limits.guideTitle) && `Заголовок (${x.name}) не помещается в карточку. Сократите знаков на ${over(x.title, limits.guideTitle)}.`,
  over(guideLead(x.body), limits.guideLead) && `Первый абзац (${x.name}) не помещается в карточку. Сократите знаков на ${over(guideLead(x.body), limits.guideLead)}.`,
].filter((v) => typeof v === 'string'));
function advice(g: Guide, others: string[]): string[] {
  const twin = similarTitle(g.title, others);
  return [
    twin && `Похожий гид уже есть: «${twin}». Возможно, лучше дополнить его.`,
    g.body.trim() && !guideLead(g.body) && 'Начните с абзаца. Он станет описанием в карточке.',
    !g.en?.body.trim() && 'Нет английского текста. Гости на других языках увидят русский.',
    g.en?.body.trim() && figures(g.body) !== figures(g.en.body) && 'Числа или валюты в русском и английском текстах различаются.',
    !g.image && 'Добавьте фото. С ним карточка заметнее.',
    !g.source && 'Добавьте источник. По нему легче проверить гид через три месяца.',
    ...toneHints([g.title, g.body, g.en?.title, g.en?.body].join('\n'), ru),
    ...structureHints(g.body, ru),
    ...(g.en ? structureHints(g.en.body, ru) : []),
  ].filter((v) => typeof v === 'string' && !!v) as string[];
}

/** Every guide on the site: built-in, published and drafts, in Russian and English. */
export function GuideEditor({ rows, draftsOnly = false }: { rows: Guide[]; draftsOnly?: boolean }) {
  const [drafts, list] = useState<Guide[]>([]);
  const [value, set] = useState<Guide>();
  const [opened, remember] = useState('');
  const [revision, rev] = useState(0);
  const [busy, wait] = useState(false);
  const [status, say] = useState('');
  const [query, search] = useState('');
  const [filter, choose] = useState<Filter>('all');
  const heading = useRef<HTMLHeadingElement>(null);
  const now = Date.now();
  const dirty = !!value && JSON.stringify(value) !== opened;

  async function load() {
    try {
      const docs = await getDocs(collection(db, 'guideBooks/phuket/drafts'));
      list(draftGuides(docs.docs.map((d) => ({ id: d.id, data: d.data() }))));
    } catch {
      say('Не удалось открыть черновики. Проверьте доступ к базе.');
    }
  }
  useEffect(() => void load(), []);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const items = useMemo(() => {
    const byId = new Map<string, { guide: Guide; draft?: Guide; live?: Guide }>();
    for (const live of rows) byId.set(live.id, { guide: live, live });
    for (const draft of drafts) byId.set(draft.id, { guide: draft, draft, live: byId.get(draft.id)?.live });
    return [...byId.values()].sort((a, b) => Number(!!b.draft) - Number(!!a.draft) || b.guide.updated - a.guide.updated || a.guide.title.localeCompare(b.guide.title, 'ru'));
  }, [rows, drafts]);
  const due = (g?: Guide) => !!g?.review && g.review <= phuketDay(now + 7 * 86400000);
  const passes: Record<Filter, (x: (typeof items)[number]) => boolean> = {
    all: () => true,
    drafts: (x) => !!x.draft,
    review: (x) => due(x.live),
    russian: (x) => !x.guide.en,
  };
  const words = query.toLocaleLowerCase('ru').split(/\s+/).filter(Boolean);
  const shown = items.filter((x) => {
    const g = x.guide;
    const text = [g.title, g.body, g.topic, g.area, g.kind, g.en?.title, g.en?.body, g.id].join(' ').toLocaleLowerCase('ru');
    return passes[filter](x) && words.every((word) => text.includes(word));
  });

  function open(g: Guide, draft: boolean) {
    // Structured guides had no review date. Offer one instead of blocking the first publication.
    const next = g.review ? g : { ...g, review: inThreeMonths() };
    set(next);
    remember(JSON.stringify(next));
    rev(draft ? g.updated : 0);
    say('');
    requestAnimationFrame(() => heading.current?.focus());
  }
  async function close() {
    if (dirty && !(await askConfirm('Закрыть без сохранения? Изменения пропадут.'))) return;
    set(undefined);
    say('');
  }
  function problem(g: Guide, action: Action): string | undefined {
    if (!g.title.trim() || !g.body.trim()) return 'Введите заголовок и текст на русском.';
    if (g.title.length > 160 || (g.en?.title.length ?? 0) > 160) return 'Заголовок длиннее 160 знаков.';
    if (g.body.length > 30000 || (g.en?.body.length ?? 0) > 30000) return 'Текст длиннее 30 000 знаков.';
    if (g.en && !g.en.title.trim() !== !g.en.body.trim()) return 'Для английской версии нужны и заголовок, и текст.';
    if ([g.source, g.video, g.image].some((url) => url && !safeLink(url) && !(url === g.image && localPhoto.test(url))))
      return 'Для внешних ссылок используйте https://';
    if (action !== 'publish') return;
    if (tooLong(g).length) return tooLong(g)[0];
    if (editorialReview(g, Date.now()).overdue) return 'Укажите будущую дату проверки.';
    if (['Новость', 'Изменение правил'].includes(g.kind) && !g.source) return 'Для новости и изменения правил нужен источник.';
  }
  async function save(g: Guide, action: Action) {
    if (draftsOnly && action !== 'draft') return;
    const wrong = problem(g, action);
    if (wrong) return say(wrong);
    if (action !== 'draft' && !(await askConfirm(action === 'archive' ? 'Снять материал с публикации и сохранить черновик?' : 'Опубликовать материал для всех читателей?')))
      return;
    wait(true);
    say('Сохраняем…');
    const { id, updated, published, en, ...russian } = g;
    const english = en?.title.trim() && en.body.trim() ? { ...russian, title: en.title, body: en.body } : null;
    try {
      await runTransaction(db, async (tx) => {
        const at = (stage: string, key: string) => doc(db, 'guideBooks/phuket', stage, key);
        const refs = [at('drafts', id), at('published', id), at('drafts', englishId(id)), at('published', englishId(id))] as const;
        const [d, p, dEn, pEn] = await Promise.all(refs.map((ref) => tx.get(ref)));
        const saved = d.data()?.updated.toMillis() ?? 0;
        const live = p.data()?.updated.toMillis() ?? 0;
        if (saved !== revision || (p.exists() && (revision ? live > revision : live !== updated))) throw Error('conflict');
        const first = p.data()?.published ?? (published ? Timestamp.fromMillis(published) : null);
        const write = (draft: (typeof refs)[number], live: (typeof refs)[number], content: typeof russian | null, had: boolean, hasLive: boolean, since: Timestamp | null) => {
          const record = { content, published: since, updated: serverTimestamp(), hidden: false };
          if (action === 'publish') {
            if (had) tx.delete(draft);
            if (content) tx.set(live, { ...record, published: since ?? serverTimestamp() });
            // An emptied English version is withdrawn, including the one built into the site.
            else if (hasLive || defaultGuides.find((x) => x.id === id)?.en)
              tx.set(live, { ...record, published: since ?? serverTimestamp(), hidden: true });
            return;
          }
          if (content) tx.set(draft, record);
          else if (had && !draftsOnly) tx.delete(draft);
          if (action === 'archive' && (hasLive || content)) tx.set(live, { ...record, published: since ?? serverTimestamp(), hidden: true, content: null });
        };
        write(refs[0], refs[1], russian, d.exists(), p.exists(), first);
        write(refs[2], refs[3], english, dEn.exists(), pEn.exists(), pEn.data()?.published ?? null);
      });
      set(undefined);
      say({ publish: 'Материал опубликован', archive: 'Материал снят с публикации', draft: 'Черновик сохранён' }[action]);
      await load();
    } catch (e) {
      say(e instanceof Error && e.message === 'conflict'
        ? 'Есть другая версия. Закройте редактор и откройте материал заново.'
        : 'Не удалось сохранить. Проверьте соединение и права доступа.');
    } finally {
      wait(false);
    }
  }

  return (
    <section aria-label="Редакция гидов по Пхукету" className="min-w-0 space-y-4 text-sm">
      <fieldset disabled={busy} className="min-w-0 space-y-4">
        {value ? (
          <Form
            key={opened}
            {...{ value, set, draftsOnly, say }}
            others={items.filter((x) => x.guide.id !== value.id).map((x) => x.guide.title)}
            heading={heading}
            onClose={close}
            onSave={(action) => save(value, action)}
            canArchive={!draftsOnly && rows.some((g) => g.id === value.id)}
          />
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <input type="search" className={field + ' flex-1 basis-60'} aria-label="Поиск по гидам" placeholder="Заголовок или слова из текста" value={query} onChange={(e) => search(e.target.value)} />
              <button type="button" className={main} onClick={() => open({ ...blankGuide, id: crypto.randomUUID() }, false)}>Новый материал</button>
            </div>
            <div role="group" aria-label="Какие материалы показать" className="flex flex-wrap gap-2">
              {(Object.keys(filters) as Filter[]).map((key) => (
                <button key={key} type="button" aria-pressed={filter === key} onClick={() => choose(key)}
                  className={'min-h-11 rounded-full border px-4 font-medium ' + (filter === key ? 'border-brand bg-brand text-white' : 'border-line bg-white')}>
                  {filters[key]} · {items.filter(passes[key]).length}
                </button>
              ))}
            </div>
            <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-white">
              {shown.map(({ guide: g, draft, live }) => (
                <li key={g.id}>
                  <button type="button" data-guide-row={g.id} className="grid w-full gap-1 p-4 text-left hover:bg-mist sm:grid-cols-[1fr_auto] sm:items-center sm:gap-4" onClick={() => open(g, !!draft)}>
                    <span className="min-w-0">
                      <strong className="block text-base font-semibold text-ink">{g.title}</strong>
                      <span className="text-muted">{g.topic} · {g.area} · {g.en ? 'RU, EN' : 'только RU'}</span>
                    </span>
                    <span className="text-muted sm:text-right">
                      <span className={draft ? 'font-semibold text-ochre' : ''}>{draft ? (live ? 'Черновик правок' : 'Черновик') : 'Опубликовано'}</span>
                      {due(live) && <span className="block text-danger">Проверить до {live!.review}</span>}
                      {!!g.updated && <span className="block">{day(g.updated)}</span>}
                    </span>
                  </button>
                </li>
              ))}
              {!shown.length && <li className="p-4 text-muted">Ничего не нашли. Измените запрос или фильтр.</li>}
            </ul>
          </>
        )}
        <p role="status" className="font-semibold">{status}</p>
      </fieldset>
    </section>
  );
}

function Form({ value, set, say, others, draftsOnly, heading, onClose, onSave, canArchive }: {
  value: Guide;
  set: (g: Guide) => void;
  say: (text: string) => void;
  others: string[];
  draftsOnly: boolean;
  heading: RefObject<HTMLHeadingElement | null>;
  onClose: () => void;
  onSave: (action: Action) => void;
  canArchive: boolean;
  key?: string;
}) {
  const [lang, show] = useState<'ru' | 'en'>('ru');
  const area = useRef<HTMLTextAreaElement>(null);
  const text = lang === 'ru' ? value : value.en ?? { title: '', body: '' };
  const write = (patch: { title?: string; body?: string }) =>
    set(lang === 'ru' ? { ...value, ...patch } : { ...value, en: { title: text.title, body: text.body, ...patch } });
  const original = defaultGuides.find((g) => g.id === value.id);
  const picked = value.services.split(',').filter(Boolean);

  function format(mark: 'heading' | 'list' | 'steps' | 'bold' | 'link') {
    const box = area.current;
    if (!box) return;
    const { selectionStart: from, selectionEnd: to } = box;
    const chosen = text.body.slice(from, to);
    let start = from, end = to, next = '';
    if (mark === 'bold') next = '**' + (chosen || 'важное') + '**';
    else if (mark === 'link') next = '[' + (chosen || 'текст ссылки') + '](https://)';
    else {
      start = text.body.lastIndexOf('\n', from - 1) + 1;
      end = text.body.indexOf('\n', to);
      if (end < 0) end = text.body.length;
      const prefix = { heading: '## ', list: '- ', steps: '- [ ] ' }[mark];
      next = text.body.slice(start, end).split('\n').map((line) => prefix + line.replace(/^(## |- \[[ xX]?\] |- )/, '')).join('\n');
    }
    write({ body: text.body.slice(0, start) + next + text.body.slice(end) });
    requestAnimationFrame(() => {
      box.focus();
      box.setSelectionRange(start + next.length, start + next.length);
    });
  }
  async function file(input: HTMLInputElement) {
    const f = input.files?.[0];
    input.value = '';
    if (!f) return;
    if (f.size > 120000) return say('Файл больше 120 КБ.');
    if (text.body && !(await askConfirm('Заменить текст материалом из файла?'))) return;
    write({ body: await f.text() });
  }
  const select = (key: 'topic' | 'area' | 'kind', label: string, options: string[]) => (
    <label className="block">{label}
      <select className={field} value={value[key]} onChange={(e) => set({ ...value, [key]: e.target.value })}>
        {Array.from(new Set([...options, value[key]]), (o) => <option key={o}>{o}</option>)}
      </select>
    </label>
  );
  const input = (key: 'source' | 'video', label: string) => (
    <label className="block">{label}
      <input className={field} type="url" maxLength={1500} placeholder="https://" value={value[key]} onChange={(e) => set({ ...value, [key]: e.target.value })} />
    </label>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 ref={heading} tabIndex={-1} className="min-w-0 text-section [overflow-wrap:anywhere]">{value.title || 'Новый материал'}</h3>
        <button type="button" className={quiet} onClick={onClose}>Закрыть</button>
      </div>
      <div role="group" aria-label="Язык текста" className="flex gap-2">
        {([['ru', 'Русский'], ['en', value.en ? 'English' : 'English · нет текста']] as const).map(([code, name]) => (
          <button key={code} type="button" aria-pressed={lang === code} onClick={() => show(code)}
            className={'min-h-11 rounded-full border px-4 font-semibold ' + (lang === code ? 'border-brand bg-brand text-white' : 'border-line bg-white')}>{name}</button>
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <label className="block">Заголовок
            <input className={field} lang={lang} maxLength={160} value={text.title} onChange={(e) => write({ title: e.target.value })} />
          </label>
          <Counter text={text.title} limit={limits.guideTitle} />
          <div role="toolbar" aria-label="Оформление текста" className="flex flex-wrap gap-2">
            {([['heading', 'Подзаголовок'], ['steps', 'Шаг чек-листа'], ['list', 'Список'], ['bold', 'Жирный'], ['link', 'Ссылка']] as const).map(([mark, name]) => (
              <button key={mark} type="button" className="min-h-11 rounded-ctl border border-line bg-white px-3 hover:border-brand" onClick={() => format(mark)}>{name}</button>
            ))}
          </div>
          <label className="block">Текст
            <textarea ref={area} lang={lang} rows={22} maxLength={30000} className={field + ' leading-6'} value={text.body} onChange={(e) => write({ body: e.target.value })} />
          </label>
          <p className="text-muted">Пустая строка начинает новый абзац. Первый абзац виден в карточке гида, в нём {guideLead(text.body).length} из {limits.guideLead.good} знаков. Всего {text.body.length.toLocaleString('ru-RU')} из 30 000 знаков.</p>
          <label className="block">Загрузить текст из файла (.txt или .md)
            <input className="block max-w-full min-h-11" type="file" accept=".txt,.md" onChange={(e) => void file(e.currentTarget)} />
          </label>
        </div>
        <section aria-label="Предпросмотр" className="min-w-0 self-start rounded-card border border-line bg-field p-5 lg:sticky lg:top-4 lg:max-h-[85dvh] lg:overflow-y-auto">
          {value.image && (safeLink(value.image) || localPhoto.test(value.image)) && <img src={value.image} alt="" className="mb-4 aspect-[5/2] w-full rounded-card object-cover" />}
          <h2 className="mb-3 text-section [overflow-wrap:anywhere]" lang={lang}>{text.title || 'Заголовок'}</h2>
          <GuideText id={'preview-' + value.id} body={text.body} lang={lang} />
        </section>
      </div>
      <div className="grid gap-4 rounded-card border border-line bg-white p-4 sm:grid-cols-2 lg:grid-cols-3">
        {select('topic', 'Тема', topics)}
        {select('area', 'Район', areas)}
        {select('kind', 'Формат', kinds)}
        <label className="block">Дата следующей проверки
          <input type="date" className={field} value={value.review} onChange={(e) => set({ ...value, review: e.target.value })} />
        </label>
        {input('source', 'Источник')}
        {input('video', 'Видео')}
        <div className="space-y-2">
          <label className="block">Фото
            <input className={field} maxLength={1500} placeholder="https://" value={value.image} onChange={(e) => set({ ...value, image: e.target.value })} />
          </label>
          <PhotoUploadButton compact scope={'guide-' + value.id} remaining={1} onUploaded={(image) => set({ ...value, image })} />
        </div>
        <fieldset className="sm:col-span-2">
          <legend>Услуги к этому гиду · {picked.length}</legend>
          <div className="mt-1 grid max-h-56 gap-x-4 overflow-y-auto rounded-ctl border border-line p-3 sm:grid-cols-2">
            {phuketServices.map((s) => (
              <label key={s.id} className="flex min-h-11 items-center gap-2">
                <input type="checkbox" className="size-5 accent-brand" checked={picked.includes(s.leaf)}
                  onChange={() => set({ ...value, services: (picked.includes(s.leaf) ? picked.filter((x) => x !== s.leaf) : [...picked, s.leaf]).join(',') })} />
                {s.ru}
              </label>
            ))}
          </div>
        </fieldset>
      </div>
      <Hints stops={tooLong(value)} tips={advice(value, others)} />
      <div className="z-10 flex flex-wrap gap-2 border-t border-line bg-field py-3 lg:sticky lg:bottom-0">
        {!draftsOnly && <button type="button" className={main} onClick={() => onSave('publish')}>Опубликовать</button>}
        <button type="button" className={quiet} onClick={() => onSave('draft')}>Сохранить черновик</button>
        {original && (
          <button type="button" className={quiet} onClick={async () => {
            if (await askConfirm('Вернуть исходный текст на обоих языках? На сайте он появится после публикации.'))
              set({ ...value, title: original.title, body: original.body, en: original.en });
          }}>Вернуть исходный текст</button>
        )}
        {canArchive && <button type="button" className={quiet + ' text-danger'} onClick={() => onSave('archive')}>Снять с публикации</button>}
      </div>
    </div>
  );
}
