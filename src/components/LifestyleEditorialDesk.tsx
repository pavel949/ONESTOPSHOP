import { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { auth } from '../firebase';
import { AuthModal } from './AuthDialog';
import { useLanguage } from '../i18n';
import { lifestyleArticleUrl } from '../domain/lifestyle';
import {
  contentOf,
  createStory,
  formats,
  inQueue,
  localDateTime,
  needsAttention,
  queueNames,
  stage,
  startTranslation,
  storyKey,
  type Command,
  type Island,
  type Queue,
  type Story,
} from '../domain/editorialWorkflow';
import { deskButton, deskField, primaryButton, StoryEditor, StoryPreview } from './LifestyleStoryEditor';
import LifestyleMediaDesk from './LifestyleMediaDesk';
import {EventIntakeDesk} from './LifestyleEventIntake';
import LifestyleIssueDesk from './LifestyleIssueDesk';

const tabs = {
  articles: ['Материалы', 'Stories'],
  media: ['Медиатека', 'Media'],
  events: ['Афиша', 'Events'],
  issues: ['Выпуски', 'Issues'],
  ads: ['Реклама', 'Advertising'],
} as const;
type Tab = keyof typeof tabs;
type Role = 'author' | 'publisher' | 'admin';
type Revision = { revision: number; at: number; action: Command };
type List = { articles: Story[]; nextCursor?: string | null };

export default function LifestyleEditorialDesk() {
  const { t, lang } = useLanguage();
  const [user, setUser] = useState(auth.currentUser);
  const [authOpen, setAuthOpen] = useState(false);
  const [, setAuthTick] = useState(0);
  const destination = new URLSearchParams(location.search).get('destination') === 'bali' ? 'bali' : 'phuket';
  useEffect(() => onAuthStateChanged(auth, setUser), []);
  const unverified = Boolean(user && !user.emailVerified);
  return (
    <main className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8 text-ink [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-4">
        <a
          className="font-bold text-brand min-h-11 inline-flex items-center"
          href={'/lifestyle/' + destination + '?lang=' + lang}
        >
          ← myUNO Lifestyle
        </a>
        <span className="text-sm text-muted">
          {destination === 'phuket' ? t('Пхукет', 'Phuket') + ' · UTC+7' : t('Бали', 'Bali') + ' · UTC+8'}
        </span>
      </div>
      <h1 className="text-page mt-5">{t('Редакция Lifestyle', 'Lifestyle editorial desk')}</h1>
      {user && user.emailVerified ? (
        <Session key={user.uid + ':' + destination} uid={user.uid} destination={destination} />
      ) : (
        <div className="my-5 space-y-3">
          {unverified && (
            <p className="text-sm text-muted">
              {t(
                `Подтвердите адрес ${user?.email || ''}, чтобы открыть доступ к редакции.`,
                `Verify ${user?.email || 'your email'} to enter the editorial desk.`
              )}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              className={primaryButton}
              onClick={() => setAuthOpen(true)}
            >
              {unverified
                ? t('Подтвердить почту', 'Verify email')
                : t('Войти в редакцию', 'Sign in to the desk')}
            </button>
            {unverified && (
              <button
                type="button"
                className={deskButton}
                onClick={() => void signOut(auth)}
              >
                {t('Выйти', 'Sign out')}
              </button>
            )}
          </div>
          <AuthModal
            open={authOpen}
            initialMode={unverified ? 'verify' : 'signin'}
            unverifiedUser={unverified ? user : null}
            onClose={() => setAuthOpen(false)}
            onVerified={(verifiedUser) => {
              setUser(verifiedUser);
              setAuthTick((n) => n + 1);
            }}
            onSignOut={() => signOut(auth)}
          />
        </div>
      )}
    </main>
  );
}

function Session({ uid, destination }: { uid: string; destination: Island; key?: string }) {
  const { t, lang } = useLanguage();
  const [role, setRole] = useState<Role | null>(null),
    [tab, setTab] = useState<Tab>(()=>new URLSearchParams(location.search).get('desk')==='events'?'events':'articles');
  const [message, say] = useState(''),
    [items, setItems] = useState<Story[]>([]);
  const [article, select] = useState<Story | null>(null),
    [queue, filter] = useState<Queue>('all');
  const [q, search] = useState(''),
    [preview, showPreview] = useState(false),
    [note, setNote] = useState('');
  const [history, setHistory] = useState<Revision[]>([]),
    [dirty, mark] = useState(false);
  const [busy, wait] = useState(false),
    [editing, edit] = useState(false),
    [failed, fail] = useState(false);
  const [now, setNow] = useState(Date.now);
  const [showQueue, toggleQueue] = useState(true);
  const epoch = useRef(0),
    selected = useRef<Story | null>(null),
    sending = useRef(false);
  const endpoint = '/api/editorial/lifestyle/' + destination;
  const denied = t('Недостаточно редакционных прав.', 'Editorial access required.');
  const saveOk = t('Сохранено на сервере', 'Saved on server');
  const labels = {
    draft: t('Сохранить черновик', 'Save draft'),
    review: t('На проверку', 'Submit for review'),
    publish: t('Опубликовать', 'Publish'),
    changes: t('Вернуть автору', 'Request changes'),
    archive: t('В архив', 'Archive'),
  };
  const current = (version: number) => epoch.current === version && auth.currentUser?.uid === uid;
  function clear() {
    epoch.current++;
    setRole(null);
    setItems([]);
    select(null);
    selected.current = null;
    setHistory([]);
    setNote('');
    fail(false);
    mark(false);
    wait(false);
    sending.current = false;
    say(denied);
  }
  const requestedEvent=useRef(new URLSearchParams(location.search).get('eventId'));
  async function request<T>(path: string, init?: RequestInit): Promise<T> {
    const version = epoch.current;
    const token = await auth.currentUser?.getIdToken();
    if (!token || !current(version)) throw Error(denied);
    const res = await fetch(endpoint + path, {
      ...init,
      cache: 'no-store',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    });
    const data = await res.json().catch(() => null);
    if (!current(version)) throw Error(denied);
    if ([401, 403].includes(res.status)) {
      clear();
      throw Error(denied);
    }
    if (!res.ok || !data) {
      const problem = String(data?.error || '');
      if (problem.includes('unscanned'))
        throw Error(
          t(
            'До доверенной проверки файл остаётся в карантине. Удалите вложение для выпуска без него.',
            'Unscanned files stay in quarantine. Remove the attachment to publish without it.',
          ),
        );
      if (problem.includes('Article changed'))
        throw Error(
          t(
            'Версия изменилась. Скопируйте правки и откройте последнюю версию.',
            'The story changed. Copy your edits and reopen the latest version.',
          ),
        );
      if (problem.includes('Invalid editorial content'))
        throw Error(
          t(
            'Проверьте поля, длину текста и ссылки HTTPS. Используйте обычный текст без HTML.',
            'Check field lengths and HTTPS links. Use plain text without HTML.',
          ),
        );
      throw Error(problem || t('Редакционный сервер недоступен.', 'Editorial server unavailable.'));
    }
    return data;
  }
  async function load() {
    const version = epoch.current;
    try {
      const access = await request<{ role: Role }>('/access');
      if (!['author', 'publisher', 'admin'].includes(access.role)) {
        clear();
        return;
      }
      // Every queue, including overdue stories, must cover the entire edition.
      const all: Story[] = [];
      let cursor = '';
      do {
        const page = await request<List>(
          '/articles?limit=100' + (cursor ? '&cursor=' + encodeURIComponent(cursor) : ''),
        );
        all.push(...page.articles);
        if (page.nextCursor && page.nextCursor === cursor)
          throw Error(t('Не удалось прочитать все материалы', 'Could not load all stories'));
        cursor = page.nextCursor || '';
      } while (cursor && current(version));
      if (current(version)) {
        setItems(all);
        setRole(access.role);
        say('');
        if(requestedEvent.current){
          const item=all.find(row=>row.id===requestedEvent.current&&row.kind==='event');
          requestedEvent.current=null;
          if(item)activate(item);
          else say(t('Событие не найдено в этой редакции.','Event not found in this edition.'));
        }
      }
    } catch (error) {
      if (current(version)) say((error as Error).message);
    }
  }
  useEffect(() => {
    void load();
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => {
      epoch.current++;
      clearInterval(timer);
    };
  }, []);
  useEffect(() => {
    if (!dirty && !note.trim()) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty, note]);
  function change(next: Story | null) {
    selected.current = next;
    select(next);
  }
  function patch(changes: Partial<Story>) {
    if (!selected.current) return;
    change({ ...selected.current, ...changes });
    mark(true);
    fail(false);
    say(t('Изменения ещё не сохранены', 'Unsaved changes'));
  }
  async function save(action: Command, automatic = false) {
    const snapshot = selected.current;
    if (!snapshot || sending.current) return false;
    const version = epoch.current;
    const content = contentOf(snapshot);
    if (action === 'changes') content.reviewNote = note.trim();
    const direct = action === 'publish' && editing;
    if (action === 'review' || direct) delete content.reviewNote;
    if (action === 'draft' || action === 'review' || direct) {
      if (!content.storyId) content.storyId = snapshot.id;
      if (content.tags) content.tags = content.tags.map((tag) => tag.trim()).filter(Boolean);
    }
    sending.current = true;
    wait(true);
    say(t('Сохраняем…', 'Saving…'));
    try {
      const body = JSON.stringify({ action, content, expectedRevision: snapshot.revision });
      const { article: saved } = await request<{ article: Story }>('/articles/' + snapshot.id, {
        method: 'PUT',
        body,
      });
      if (!current(version)) return false;
      setItems((old) => [saved, ...old.filter((x) => x.id !== saved.id)]);
      setHistory([]);
      setNote('');
      fail(false);
      if (selected.current === snapshot) {
        change(saved);
        mark(false);
        edit(saved.status === 'draft');
        say(automatic ? t('Черновик сохранён автоматически', 'Draft autosaved') : saveOk);
      } else if (selected.current?.id === snapshot.id) {
        // Continue typing during autosave without losing edits or retrying the old revision.
        change({ ...saved, ...contentOf(selected.current) });
        edit(true);
        say(t('Есть новые изменения', 'More changes pending'));
        return false;
      }
      return true;
    } catch (error) {
      if (current(version)) {
        say((error as Error).message);
        fail(true);
      }
      return false;
    } finally {
      if (current(version)) {
        sending.current = false;
        wait(false);
      }
    }
  }
  useEffect(() => {
    if (!dirty || busy || failed || !editing) return;
    const timer = setTimeout(() => void save('draft', true), 2500);
    return () => clearTimeout(timer);
  }, [article, dirty, busy, failed, editing]);
  async function open(next: Story | null) {
    if (sending.current) return;
    if (note.trim() && !window.confirm(t('Удалить неотправленное замечание?', 'Discard unsent feedback?')))
      return;
    if (dirty) {
      const started = selected.current;
      if (!(await save('draft')) || !started || selected.current?.revision !== started.revision + 1) return;
      // Selecting the same item should not reopen the pre-save revision.
      if (next?.id === started.id) return;
    }
    activate(next);
  }
  function activate(next: Story | null) {
    change(next);
    setNote('');
    setHistory([]);
    edit(next?.status === 'draft');
    showPreview(false);
    mark(false);
    fail(false);
    say('');
    setTab('articles');
    toggleQueue(!next);
    window.scrollTo({ top: 0 });
  }
  async function reloadStory() {
    if (
      !article ||
      !window.confirm(
        t(
          'Заменить местные изменения последней сохранённой версией?',
          'Replace local edits with the latest saved version?',
        ),
      )
    )
      return;
    const version = epoch.current;
    try {
      const result = await request<{ article: Story }>('/articles/' + article.id);
      if (current(version) && selected.current?.id === article.id) {
        setItems((old) => [result.article, ...old.filter((x) => x.id !== article.id)]);
        activate(result.article);
      }
    } catch (e) {
      if (current(version)) say((e as Error).message);
    }
  }
  async function revisions() {
    if (!article) return;
    const version = epoch.current;
    try {
      const result = await request<{ events: Revision[] }>('/articles/' + article.id + '/history');
      if (current(version) && selected.current?.id === article.id) setHistory(result.events);
    } catch (e) {
      if (current(version)) say((e as Error).message);
    }
  }
  const title = (item: Story) => item.title || t('Без названия', 'Untitled');
  const status = (item: Story) => {
    const pair = queueNames[stage(item, now)];
    return t(pair[0], pair[1]);
  };
  const visible = items.filter(
    (item) =>
      inQueue(item, queue, now) &&
      [item.title, item.slug, item.owner, item.author, item.area, item.topic, ...(item.tags || [])]
        .join(' ')
        .toLowerCase()
        .includes(q.toLowerCase().trim()),
  );
  const publisher = role === 'publisher' || role === 'admin';
  const canReview = publisher && article?.status === 'review' && (!article.isLastEditor || role === 'admin');
  const scheduled = !!article && Date.parse(article.publishAt || '') > now;
  const missing = article ? needsAttention(article, t) : [];
  const translations =
    article && items.filter((x) => x.locale !== article.locale && storyKey(x) === storyKey(article));
  const disabled = busy || dirty || !!note.trim();
  if (!role || auth.currentUser?.uid !== uid)
    return (
      <div className="my-5 space-y-3">
        <p role="status">{message || t('Проверяем редакционный доступ…', 'Checking editorial access…')}</p>
        {message && (
          <button className={deskButton} onClick={() => void load()}>
            {t('Повторить', 'Retry')}
          </button>
        )}
      </div>
    );
  return (
    <>
      <nav className="flex flex-wrap gap-2 my-4" aria-label={t('Разделы редакции', 'Editorial sections')}>
        {Object.entries(tabs).map(([key, pair]) => (
          <button
            key={key}
            aria-pressed={tab === key}
            className={tab === key ? primaryButton : deskButton}
            onClick={() => setTab(key as Tab)}
          >
            {t(pair[0], pair[1])}
          </button>
        ))}
      </nav>
      <div className="sticky top-0 z-10 bg-white border-y border-line py-2 mb-4 flex flex-wrap items-center justify-between gap-2">
        <p role="status" className={'text-sm font-semibold ' + (failed ? 'text-danger' : 'text-brand')}>
          {message ||
            (role === 'author'
              ? t('Автор', 'Author')
              : role === 'admin'
                ? t('Администратор', 'Admin')
                : t('Выпускающий редактор', 'Publisher'))}
        </p>
        {tab === 'articles' && article && (
          <div className="flex gap-2 flex-wrap">
            {failed && !!article.revision && (
              <button className={deskButton} onClick={() => void reloadStory()}>
                {t('Открыть последнюю версию', 'Reopen latest version')}
              </button>
            )}
            <button
              className={deskButton}
              aria-pressed={preview}
              onClick={() => {
                showPreview(!preview);
                window.scrollTo({ top: 0 });
              }}
            >
              {preview ? t('Закрыть просмотр', 'Close preview') : t('Предпросмотр', 'Preview')}
            </button>
            {editing && (
              <button className={primaryButton} disabled={busy} onClick={() => void save('draft')}>
                {labels.draft}
              </button>
            )}
          </div>
        )}
      </div>
      {tab === 'articles' ? (
        <div className="grid lg:grid-cols-[280px_minmax(0,1fr)] gap-6 items-start">
          <aside className="min-w-0 space-y-3">
            <div className="flex gap-2 flex-wrap">
              {article && (
                <button
                  className={deskButton + ' lg:hidden'}
                  aria-expanded={showQueue}
                  onClick={() => toggleQueue(!showQueue)}
                >
                  {t('Список', 'Queue')}
                </button>
              )}
              <button
                className={primaryButton}
                disabled={busy}
                onClick={() => void open(createStory(destination, 'guide', lang))}
              >
                {t('Создать материал', 'New story')}
              </button>
            </div>
            <div className={(showQueue ? 'block' : 'hidden') + ' lg:block space-y-3'}>
              <label className="text-sm font-semibold">
                {t('Поиск материалов', 'Search stories')}
                <input
                  type="search"
                  className={deskField}
                  value={q}
                  onChange={(e) => search(e.target.value)}
                />
              </label>
              <label className="block text-sm font-semibold">
                {t('Очередь', 'Queue')}
                <select className={deskField} value={queue} onChange={(e) => filter(e.target.value as Queue)}>
                  {Object.entries(queueNames).map(([k, n]) => (
                    <option key={k} value={k}>
                      {t(n[0], n[1])} · {items.filter((v) => inQueue(v, k as Queue, now)).length}
                    </option>
                  ))}
                </select>
              </label>
              <button className={deskButton + ' w-full'} disabled={busy} onClick={() => void load()}>
                {t('Обновить список', 'Refresh list')}
              </button>
              <div className="divide-y divide-line lg:max-h-[64vh] lg:overflow-auto">
                {visible.map((item) => (
                  <button
                    key={item.id}
                    aria-label={title(item)}
                    className={
                      'text-left w-full p-3 rounded-ctl text-sm hover:bg-mist ' +
                      (item.id === article?.id ? 'bg-mist' : '')
                    }
                    disabled={busy}
                    onClick={() => void open(item)}
                  >
                    <span className="block font-semibold">{title(item)}</span>
                    <span className="block text-muted">
                      {item.locale.toUpperCase()} · {status(item)} · v{item.revision}
                    </span>
                    {item.owner && <span className="block">{item.owner}</span>}
                    {item.nextReviewAt && (
                      <span className="block text-muted">
                        {t('Проверить до', 'Check by')} {item.nextReviewAt}
                      </span>
                    )}
                  </button>
                ))}
                {!visible.length && (
                  <p className="py-3 text-sm text-muted">
                    {t('В этой выборке пока нет материалов.', 'No stories in this selection.')}
                  </p>
                )}
              </div>
            </div>
          </aside>
          {!article ? (
            <div className="rounded-card bg-mist p-6 space-y-3">
              <h2 className="text-xl font-bold">{t('В работе сегодня', 'Due today')}</h2>
              <p>
                {t(
                  'Черновики видны только редакции.',
                  'Drafts stay in the newsroom.',
                )}{' '}
                {role === 'admin'
                  ? t('Вы публикуете материалы сами, без проверки.', 'You publish stories yourself, without a review.')
                  : t('Материал выпускает другой редактор с правом публикации.', 'Another editor with publishing rights releases the story.')}
              </p>
              {items
                .filter((x) => inQueue(x, 'due', now))
                .slice(0, 6)
                .map((x) => (
                  <button
                    key={x.id}
                    onClick={() => void open(x)}
                    className={deskButton + ' w-full text-left justify-between'}
                  >
                    {title(x)} · {status(x)}
                  </button>
                ))}
            </div>
          ) : (
            <div key={article.id} className="min-w-0 space-y-4">
              <div className="space-y-2">
                <p className="text-sm font-semibold text-brand">
                  {status(article)} · {t('Версия', 'Revision')} {article.revision} ·{' '}
                  {t(formats[article.kind][0], formats[article.kind][1])}
                </p>
                <h2 className="text-xl font-bold">{title(article)}</h2>
                {article.reviewNote && (
                  <p className="p-4 rounded-card bg-ochre-50">
                    {t('Замечания редактора', 'Editor feedback')} · {article.reviewNote}
                  </p>
                )}
                {article.status === 'review' && !editing && (
                  <p>
                    {t(
                      'Редакция зафиксирована. Изменения потребуют повторной проверки.',
                      'This revision is locked. Any edits require another review.',
                    )}
                  </p>
                )}
                {article.publishedAt && article.status !== 'archived' && (
                  <p className="text-sm">
                    {stage(article, now) === 'scheduled'
                      ? t('Запланировано', 'Scheduled')
                      : t('Одобренная версия', 'Approved version')}{' '}
                    · {localDateTime(destination, article.publishedAt).replace('T', ' ')}
                    {article.publishedAt <= now && (
                      <a
                        className="inline-flex px-2 min-h-11 items-center underline text-brand"
                        href={lifestyleArticleUrl(article)}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {t('Открыть', 'Open')}
                      </a>
                    )}
                  </p>
                )}
                <div className="flex gap-2 flex-wrap">
                  {!editing && (
                    <button
                      className={deskButton}
                      disabled={busy || !!note.trim()}
                      onClick={() => {
                        edit(true);
                        showPreview(false);
                      }}
                    >
                      {t('Изменить версию', 'Edit revision')}
                    </button>
                  )}
                  {article.revision > 0 && (
                    <button className={deskButton} onClick={() => void revisions()}>
                      {t('История изменений', 'Revision history')}
                    </button>
                  )}
                  {!!article.revision &&
                    (translations?.length ? (
                      <button
                        className={deskButton}
                        disabled={disabled}
                        onClick={() => void open(translations[0])}
                      >
                        {t('Открыть перевод', 'Open translation')}
                      </button>
                    ) : (
                      <button
                        className={deskButton}
                        disabled={disabled}
                        onClick={() => void open(startTranslation(article))}
                      >
                        {t('Создать перевод', 'New translation')} · {article.locale === 'ru' ? 'EN' : 'RU'}
                      </button>
                    ))}
                </div>
                {history.length > 0 && (
                  <ol
                    className="rounded-card bg-mist p-3 text-sm max-h-48 overflow-y-auto"
                    aria-label={t('История изменений', 'Revision history')}
                  >
                    {history.map((r) => (
                      <li key={r.revision}>
                        {r.revision} · {labels[r.action]} ·{' '}
                        {localDateTime(destination, r.at).replace('T', ' ')}
                      </li>
                    ))}
                  </ol>
                )}
              </div>
              {preview && <StoryPreview article={article} t={t} />}
              {editing && !preview && (
                <>
                  <nav aria-label={t('Перейти к полям', 'Jump to fields')} className="flex flex-wrap gap-2">
                    {[
                      ['facts', t('Проверка фактов', 'Facts')],
                      ['assets', t('Медиа', 'Media files')],
                      ['publish', t('Планирование', 'Schedule')],
                      ['release', t('Проверка и выпуск', 'Review and release')],
                    ].map(([target, label]) => (
                      <button
                        key={target}
                        className={deskButton}
                        onClick={() => {
                          const element = document.getElementById('desk-' + target);
                          element?.focus({ preventScroll: true });
                          element?.scrollIntoView({ block: 'start' });
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </nav>
                  <StoryEditor article={article} t={t} patch={patch} library={() => setTab('media')} />
                </>
              )}
              {!editing && (
                <div className="border border-line rounded-card p-4 space-y-3 text-sm">
                  <h3 className="text-base font-semibold">{t('Для редакции', 'For the editorial team')}</h3>
                  {article.owner && (
                    <p>
                      {t('Ответственный', 'Assigned editor')} · {article.owner}
                    </p>
                  )}
                  {article.question && (
                    <p>
                      {t('Вопрос читателя', 'Reader question')} · {article.question}
                    </p>
                  )}
                  <p>
                    {t('Проверил', 'Checked by')} · {article.checkedBy || '—'} · {article.checkedAt}
                  </p>
                  {article.visitEvidence && (
                    <p>
                      {t('Подтверждение визита', 'Visit evidence')} · {article.visitEvidence}
                    </p>
                  )}
                  {article.media.map((media, i) => (
                    <p key={i}>
                      {t('Права на медиа', 'Media rights')} {i + 1} · {media.license}
                    </p>
                  ))}
                  {article.publishAt && (
                    <p>
                      {t('Выход', 'Release')} ·{' '}
                      {localDateTime(destination, article.publishAt).replace('T', ' ')}
                    </p>
                  )}
                  {article.expiresAt && (
                    <p>
                      {t('Снятие', 'Expiry')} ·{' '}
                      {localDateTime(destination, article.expiresAt).replace('T', ' ')}
                    </p>
                  )}
                  {article.nextReviewAt && (
                    <p>
                      {t('Следующая проверка', 'Next check')} · {article.nextReviewAt}
                    </p>
                  )}
                  {!preview && (
                    <button
                      className={deskButton}
                      onClick={() => {
                        showPreview(true);
                        window.scrollTo({ top: 0 });
                      }}
                    >
                      {t('Прочитать материал', 'Read story')}
                    </button>
                  )}
                </div>
              )}
              <section
                id="desk-release"
                tabIndex={-1}
                className="scroll-mt-36 p-4 rounded-card bg-mist space-y-3"
              >
                <h3 className="font-bold">{t('Проверка и выпуск', 'Review and release')}</h3>
                {article.media.some((m) => m.assetId) && (
                  <p className="text-sm">
                    {t('Непроверенные файлы нельзя публиковать.', 'Unscanned files block publication.')}
                  </p>
                )}
                {editing && (
                  <>
                    {!!missing.length && (
                      <ul className="pl-5 list-disc text-sm">
                        {missing.map((entry) => (
                          <li key={entry}>{entry}</li>
                        ))}
                      </ul>
                    )}
                    <button
                      className={primaryButton}
                      disabled={busy || !!missing.length}
                      onClick={() => {
                        if (role !== 'admin') void save('review');
                        else if (window.confirm(t('Опубликовать материал для всех читателей?', 'Publish this story for all readers?')))
                          void save('publish');
                      }}
                    >
                      {role !== 'admin' ? labels.review : scheduled ? t('Запланировать выпуск', 'Schedule release') : labels.publish}
                    </button>
                  </>
                )}
                {!editing && canReview && (
                  <>
                    <label className="text-sm font-semibold">
                      {t('Что исправить · для автора', 'Feedback for the author')}
                      <textarea
                        className={deskField}
                        maxLength={3000}
                        rows={3}
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                      />
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <button
                        className={deskButton}
                        disabled={busy || !note.trim()}
                        onClick={() => void save('changes')}
                      >
                        {labels.changes}
                      </button>
                      <button
                        className={primaryButton}
                        disabled={busy || !!note.trim()}
                        onClick={() => void save('publish')}
                      >
                        {scheduled
                          ? t('Одобрить и запланировать', 'Approve and schedule')
                          : labels.publish}
                      </button>
                    </div>
                  </>
                )}
                {!editing && !canReview && article.status === 'review' && (
                  <p>
                    {t(
                      'Ожидает решения другого выпускающего редактора.',
                      'Awaiting an independent publisher.',
                    )}
                  </p>
                )}
                {publisher && article.publishedAt && article.status !== 'archived' && (
                  <button
                    className={deskButton}
                    disabled={disabled}
                    onClick={() => {
                      if (
                        window.confirm(
                          t('Снять материал с публикации?', 'Remove this story from the public edition?'),
                        )
                      )
                        void save('archive');
                    }}
                  >
                    {labels.archive}
                  </button>
                )}
              </section>
            </div>
          )}
        </div>
      ) : tab === 'media' ? (
        <LifestyleMediaDesk
          destination={destination}
          onAccessDenied={clear}
          onInsert={
            editing && article && article.media.length < 30
              ? (media) => {
                  patch({ media: [...article.media, media] });
                  setTab('articles');
                  showPreview(false);
                }
              : undefined
          }
        />
      ) : tab === 'events' ? (
        <section className="space-y-4">
          {role==='admin'&&<EventIntakeDesk destination={destination} locale={lang} onDrafts={()=>void load()}/>}
          <button
            className={primaryButton}
            disabled={busy}
            onClick={() => void open(createStory(destination, 'event', lang))}
          >
            {t('Создать событие', 'New event')}
          </button>
          {items
            .filter((x) => x.kind === 'event')
            .sort((a, b) => (a.event?.startsAt || '').localeCompare(b.event?.startsAt || ''))
            .map((item) => (
              <article className="border border-line p-4 rounded-card" key={item.id}>
                <h3 className="font-semibold">{title(item)}</h3>
                <p>
                  {item.event?.startsAt} — {item.event?.endsAt} · {status(item)}
                </p>
                <button className={deskButton} onClick={() => void open(item)}>
                  {t('Редактировать событие', 'Edit event')}
                </button>
              </article>
            ))}
        </section>
      ) : (
        <LifestyleIssueDesk
          destination={destination}
          onAccessDenied={clear}
          mode={tab === 'ads' ? 'ads' : 'issues'}
        />
      )}
    </>
  );
}
