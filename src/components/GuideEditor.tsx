import { askConfirm } from './ConfirmDialog';
import React, { useState } from 'react';
import {
  collection,
  doc,
  getDocs,
  runTransaction,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { db } from '../firebase';
import {
  editorialReview,
  areas,
  kinds,
  topics,
  safeLink,
  phuketDay,
  type Guide,
} from '../domain/guides';
import { blankGuide } from '../data/islandGuides';
import { phuketServices } from '../data/phuketServices';

const fields = {
  title: 'Заголовок',
  topic: 'Тема',
  area: 'Район',
  kind: 'Формат',
  body: 'Текст',
  review: 'Дата следующей проверки',
  source: 'Источник',
  image: 'Фото',
  video: 'Видео',
  services: 'Услуги',
};
const options = { topic: topics, area: areas, kind: kinds };

export function GuideEditor({
  rows,
  draftsOnly = false,
}: {
  rows: Guide[];
  draftsOnly?: boolean;
}) {
  const [reviewOnly, filterReviews] = useState(false);
  const now = Date.now();
  const reviews = rows
    .map((g) => ({ g, ...editorialReview(g, now) }))
    .filter((r) => r.issues.length)
    .sort(
      (a, b) =>
        Number(b.overdue) - Number(a.overdue) ||
        a.g.review.localeCompare(b.g.review),
    );
  const [drafts, list] = useState<Guide[]>([]);
  const [value, set] = useState<Guide>();
  const [busy, wait] = useState(false);
  const [status, say] = useState('');
  const [revision, rev] = useState(0);
  async function load() {
    try {
      const docs = await getDocs(collection(db, 'guideBooks/phuket/drafts'));
      list(
        docs.docs.map((d) => ({
          ...d.data().content,
          id: d.id,
          updated: d.data().updated.toMillis(),
          published: d.data().published?.toMillis() ?? 0,
        })),
      );
    } catch {
      say('Не удалось открыть черновики. Проверьте доступ к базе.');
    }
  }
  async function choose(g: Guide, draft = false) {
    if (
      value &&
      !(await askConfirm('Закрыть редактор? Несохранённые изменения пропадут.'))
    )
      return;
    set(g);
    say('');
    rev(draft ? g.updated : 0);
  }
  async function save(g: Guide, action: 'draft' | 'publish' | 'archive') {
    if (draftsOnly && action !== 'draft') return;
    const { id, updated, published, ...content } = g;
    if (
      !g.title.trim() ||
      !g.body.trim() ||
      g.body.length > 30000 ||
      g.title.length > 160
    )
      return say(
        'Введите заголовок и текст. Допустимо до 30 000 знаков в тексте.',
      );
    if (
      [g.source, g.video, g.image].some(
        (url) =>
          url &&
          !safeLink(url) &&
          !(url === g.image && /^\/guides\/[a-z]+\.webp$/.test(url)),
      )
    )
      return say('Для внешних ссылок используйте HTTPS.');
    if (
      action === 'publish' &&
      (editorialReview(g, Date.now()).overdue ||
        (['Новость', 'Изменение правил'].includes(g.kind) && !g.source))
    )
      return say(
        'Укажите будущую дату проверки. Для новости и изменения правил нужен источник.',
      );
    if (
      action !== 'draft' &&
      !(await askConfirm(
        action === 'archive'
          ? 'Снять материал с публикации и сохранить черновик?'
          : 'Опубликовать материал для всех читателей?',
      ))
    )
      return;
    wait(true);
    say('Сохраняем…');
    try {
      await runTransaction(db, async (tx) => {
        const draft = doc(db, 'guideBooks/phuket/drafts/' + id),
          live = doc(db, 'guideBooks/phuket/published/' + id);
        const d = await tx.get(draft),
          p = await tx.get(live);
        if (
          (d.data()?.updated.toMillis() ?? 0) !== revision ||
          (!revision &&
            p.exists() &&
            p.data().updated.toMillis() !== updated) ||
          (revision && p.exists() && p.data().updated.toMillis() > revision)
        )
          throw Error('conflict');
        const first =
          p.data()?.published ??
          (published ? Timestamp.fromMillis(published) : null);
        const record = {
          content,
          published: first,
          updated: serverTimestamp(),
          hidden: false,
        };
        if (action === 'publish') tx.delete(draft);
        else tx.set(draft, record);
        if (action !== 'draft')
          tx.set(live, {
            ...record,
            published: first ?? serverTimestamp(),
            hidden: action === 'archive',
            content: action === 'archive' ? null : content,
          });
      });
      say(
        action === 'publish'
          ? 'Материал опубликован'
          : action === 'archive'
            ? 'Материал снят с публикации'
            : 'Черновик сохранён',
      );
      set(undefined);
      await load();
    } catch (e) {
      say(
        e instanceof Error && e.message === 'conflict'
          ? 'Есть другая версия. Обновите список и откройте черновик.'
          : 'Не удалось сохранить. Проверьте соединение и права доступа.',
      );
    } finally {
      wait(false);
    }
  }
  return (
    <details
      className="bg-white rounded-xl border p-4 mb-4"
      onToggle={(e) => {
        if (e.currentTarget.open) void load();
      }}
    >
      <summary className="font-semibold cursor-pointer">
        Редакция гидов по Пхукету
      </summary>
      <fieldset disabled={busy} className="space-y-3 min-w-0 mt-4 text-sm">
        {!value ? (
          <>
            <button type="button"
              onClick={() => choose({ ...blankGuide, id: crypto.randomUUID() })}
              className="bg-teal-900 text-white rounded-xl p-3"
            >
              Новый материал
            </button>
            <button type="button" className="p-3 underline" onClick={load}>
              Обновить черновики
            </button>
            <label className="flex items-center gap-2 rounded-xl bg-stone-100 p-3">
              <input
                type="checkbox"
                checked={reviewOnly}
                onChange={(e) => filterReviews(e.target.checked)}
              />
              Только публикации для проверки · {reviews.length}
            </label>
            {reviewOnly && !reviews.length && (
              <p>В ближайшие 7 дней проверок нет.</p>
            )}
            {(reviewOnly ? reviews.map((r) => r.g) : [...drafts, ...rows]).map(
              (g) => {
                const draft = drafts.includes(g);
                return (
                  <button type="button"
                    className="block text-left p-2 border-b w-full"
                    key={String(draft) + g.id}
                    onClick={() => choose(g, draft)}
                  >
                    {draft
                      ? 'Черновик'
                      : editorialReview(g, now).issues.join(' · ') ||
                        'Опубликовано'}{' '}
                    · {g.title} · {phuketDay(g.updated)}
                    {!draft && g.review && (
                      <span className="block text-xs">
                        Срок проверки · {g.review}
                      </span>
                    )}
                  </button>
                );
              },
            )}
          </>
        ) : (
          <>
            {(Object.keys(fields) as (keyof typeof fields)[]).map((k) => {
              const props = {
                className: 'block w-full p-2 border rounded-lg',
                value: value[k],
                onChange: (
                  e: React.ChangeEvent<
                    HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement
                  >,
                ) => set({ ...value, [k]: e.target.value }),
              };
              return (
                <label key={k} className="block">
                  {fields[k]}
                  {k === 'body' ? (
                    <textarea rows={10} {...props} />
                  ) : k === 'services' ? (
                    <select
                      multiple
                      className={props.className}
                      value={value.services.split(',')}
                      onChange={(e) =>
                        set({
                          ...value,
                          services: Array.from(
                            e.currentTarget.selectedOptions,
                            (s: HTMLOptionElement) => s.value,
                          ).join(','),
                        })
                      }
                    >
                      {phuketServices.map((s) => (
                        <option value={s.leaf} key={s.id}>
                          {s.ru}
                        </option>
                      ))}
                    </select>
                  ) : k in options ? (
                    <select {...props}>
                      {Array.from(
                        new Set([
                          ...options[k as keyof typeof options],
                          value[k],
                        ]),
                        (s) => (
                          <option key={s}>{s}</option>
                        ),
                      )}
                    </select>
                  ) : (
                    <input
                      {...props}
                      type={k === 'review' ? 'date' : 'text'}
                      maxLength={k === 'title' ? 160 : 1500}
                      placeholder={
                        k === 'title' ? 'Что делать, если…' : 'https://'
                      }
                    />
                  )}
                </label>
              );
            })}
            <label className="block">
              Загрузить текст из файла (.txt или .md)
              <input
                className="block max-w-full"
                type="file"
                accept=".txt,.md"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  if (f.size > 120000) return say('Файл больше 120 КБ.');
                  if (
                    !value.body ||
                    (await askConfirm('Заменить текст материалом из файла?'))
                  )
                    try {
                      set({ ...value, body: await f.text() });
                    } catch {
                      say('Не удалось прочитать файл.');
                    }
                }}
              />
            </label>
            <details>
              <summary>Предпросмотр текста</summary>
              <h2 className="font-bold">{value.title}</h2>
              <p className="whitespace-pre-line break-words">{value.body}</p>
            </details>
            <button type="button" className="p-3" onClick={() => save(value, 'draft')}>
              Сохранить черновик
            </button>
            {!draftsOnly && (
              <button type="button"
                className="p-3 bg-teal-900 text-white rounded-lg"
                onClick={() => save(value, 'publish')}
              >
                Опубликовать
              </button>
            )}
            {!draftsOnly && !!value.published && !revision && (
              <button type="button" className="p-3" onClick={() => save(value, 'archive')}>
                Снять с публикации
              </button>
            )}
            <button type="button"
              className="p-3"
              onClick={async () => {
                if ((await askConfirm('Закрыть без сохранения?'))) set(undefined);
              }}
            >
              Закрыть
            </button>
          </>
        )}
        <p role="status">{status}</p>
      </fieldset>
    </details>
  );
}
