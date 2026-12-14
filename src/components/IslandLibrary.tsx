import {LocalTranslation} from './LocalTranslation';
import {openCenter} from '../domain/resolution';
import {guideDestination,guideLinkLabel} from '../domain/guides';
import React, { useEffect, useState, useRef } from 'react';
import {
  arrayRemove,
  arrayUnion,
  collection,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { db } from '../firebase';
import { starterGuides, beaches } from '../data/islandGuides';
import {
  areas,
  kinds,
  topics,
  selectGuides,
  airportDistance,
  safeLink,
  keyFor,
  phuketDay,
  type Guide,
} from '../domain/guides';
import { phuketServices } from '../data/phuketServices';
import { buildAdminWhatsAppUrl } from '../utils/contactRouting';
import { BangGuide } from './BangGuide';
import { GuideEditor } from './GuideEditor';
const format = (ms: number) =>
  new Date(ms).toLocaleString('ru-RU', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Bangkok',
  });
const current = () => new URL(location.href).searchParams.get('read');
const button =
  'rounded-full border border-line bg-white text-brand font-medium px-4 py-2 min-h-11 hover:border-brand';
const photo = (s: string) => safeLink(s) || /^\/guides\/[a-z]+\.webp$/.test(s);
export default function IslandLibrary({
  uid,
  editor,
  login,
  close,
}: {
  uid: string | null;
  editor: boolean;
  login: () => void;
  close: () => void;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const [rows, store] = useState<Guide[]>(starterGuides);
  const [id, pick] = useState(current() ?? '');
  const [text, search] = useState(''),
    [topic, filter] = useState(''),
    [area, locate] = useState(''),
    [kind, show] = useState(''),
    [sort, order] = useState('По обновлению');
  const [following, follow] = useState<string[]>([]);
  const [status, say] = useState(''),
    [offline, warn] = useState(false),
    [busy, wait] = useState(false);
  useEffect(
    () =>
      onSnapshot(
        collection(db, 'guideBooks/phuket/published'),
        { includeMetadataChanges: true },
        (snapshot) => {
          if (snapshot.metadata.hasPendingWrites) return;
          warn(snapshot.metadata.fromCache);
          const all = new Map(starterGuides.map((g) => [g.id, g]));
          snapshot.forEach((d) => {
            const data = d.data();
            if (data.hidden) all.delete(d.id);
            else if (data.content && data.updated && data.published)
              all.set(d.id, {
                ...data.content,
                id: d.id,
                updated: data.updated.toMillis(),
                published: data.published.toMillis(),
              });
          });
          store([...all.values()]);
        },
        () => warn(true),
      ),
    [],
  );
  useEffect(() => {
    if (!uid) {
      follow([]);
      return;
    }
    return onSnapshot(
      doc(db, 'guideReaders', uid, 'destinations', 'phuket'),
      (s) => follow(s.data()?.following ?? []),
      () => say('Не удалось получить подписки.'),
    );
  }, [uid]);
  useEffect(() => {
    if (!editor) modal.current?.showModal();
  }, [editor]);
  function open(next: string) {
    const u = new URL(location.href);
    u.searchParams.set('read', next || 'all');
    history.replaceState(history.state, '', u);
    say('');
    pick(next);
    modal.current?.scrollTo(0, 0);
  }
  async function toggle(key: string) {
    if (!uid) return login();
    const remove = following.includes(key);
    wait(true);
    say('Сохраняем…');
    try {
      await setDoc(
        doc(db, 'guideReaders', uid, 'destinations', 'phuket'),
        {
          following: remove ? arrayRemove(key) : arrayUnion(key),
          updated: serverTimestamp(),
        },
        { merge: true },
      );
      say(
        remove
          ? 'Подписка отменена'
          : 'Новые материалы появятся в разделе «Подписки».',
      );
    } catch {
      say(
        'Не удалось сохранить подписку. Проверьте соединение и повторите попытку.',
      );
    } finally {
      wait(false);
    }
  }
  if (editor) return <GuideEditor rows={rows} />;
  const selected = rows.find((g) => g.id === id);
  const found = selectGuides(rows, text, topic, area, kind, sort, following);
  const sub = (key: string) => (
    <button
      className={button}
      key={key}
      disabled={busy}
      aria-pressed={following.includes(key)}
      onClick={() => toggle(key)}
    >
      {following.includes(key) ? 'Отписаться' : 'Подписаться'} · {key}
    </button>
  );
  return (
    <dialog
      ref={modal}
      aria-label="Всё о Пхукете"
      onCancel={close}
      className="m-auto p-0 guide-library bg-mist text-ink w-full max-w-5xl h-[94dvh] rounded-2xl backdrop:bg-black/50 overflow-y-auto"
    >
      <header className="sticky top-0 z-10 bg-white border-b flex items-center justify-between gap-2 px-4 py-2">
        {id && id !== 'all' ? (
          <button className={button} onClick={() => open('')}>
            ← Все гиды
          </button>
        ) : (
          <h2 className="font-semibold">Всё о Пхукете</h2>
        )}
        <button className="min-h-11 underline" onClick={close}>
          Закрыть
        </button>
      </header>
      <div className="p-4 md:p-7 space-y-4 text-sm break-words">
        {offline && (
          <p>Показываем доступные материалы. Обновления пока не получены.</p>
        )}
        {status && <p role="status">{status}</p>}
        {selected ? (
          <>
            <Article g={selected} />
            <div className="flex gap-2 flex-wrap">
              {keyFor(selected).map(sub)}
            </div>
            <p>
              Подписки доступны после входа. Новые материалы появятся в вашей
              ленте на сайте.
            </p>
            <Related g={selected} />
          </>
        ) : id && id !== 'all' ? (
          <p>
            Материал пока недоступен. Проверьте соединение или откройте список
            гидов.
          </p>
        ) : (
          <>
            <h3 className="text-2xl font-semibold">Что вы хотите узнать?</h3>
            <button type="button" className="text-left rounded-xl bg-teal-50 p-4 w-full text-brand" onClick={()=>{close();openCenter()}}><strong>Решение спорных ситуаций →</strong><span className="block">Депозит, ДТП, отмена или качество услуг. Как действовать и куда обратиться.</span></button>
            <div className="flex flex-wrap gap-2">
              {['Район', 'Справочник', 'Новость', 'Изменение правил', ...['Статья','Видео','Подборка','Планы развития'].filter(format=>rows.some(g=>g.kind===format))].map(
                (k) => (
                  <button
                    className={button + ' aria-pressed:bg-brand aria-pressed:text-white'}
                    key={k}
                    aria-pressed={kind === k}
                    onClick={() => {
                      show(kind === k ? '' : k);
                      order('По обновлению');
                      filter('');
                      search('');
                      locate('');
                    }}
                  >
                    {k === 'Район' ? 'Районы' : k === 'Новость' ? 'Новости' : k}
                  </button>
                ),
              )}
              <a className="p-3 underline" href="/phuket/guides">
                Все статьи
              </a>
            </div>
            <input
              className="w-full min-h-12 border border-line rounded-xl p-3 text-base bg-white"
              aria-label="Поиск по гидам"
              placeholder="Например, школа или Бангтао"
              value={text}
              onChange={(e) => search(e.target.value)}
            />
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              {(
                [
                  ['Все темы', topics, topic, filter],
                  ['Все районы', areas, area, locate],
                  ['Все форматы', kinds, kind, show],
                  [
                    'Сортировка',
                    [
                      'По обновлению',
                      'По дате выхода',
                      'По названию',
                      'Подписки',
                    ],
                    sort,
                    order,
                  ],
                ] as const
              ).map(([label, options, value, change]) => (
                <label className="min-w-0" key={label}>
                  {label}
                  <select
                    className="block border border-line bg-white rounded-xl p-2 w-full min-h-11 text-base"
                    value={value}
                    onChange={(e) => change(e.target.value)}
                  >
                    {label !== 'Сортировка' && <option value="">Все</option>}
                    {options.map((o) => (
                      <option key={o}>{o}</option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            <div className="flex gap-2 flex-wrap">
              {topic && sub(topic)}
              {area && sub(area)}
              <button className={button} onClick={() => order('Подписки')}>
                Подписки · {following.length}
              </button>
              <button
                className="underline p-2"
                onClick={() => {
                  say('');
                  filter('');
                  search('');
                  locate('');
                  show('');
                  order('По обновлению');
                }}
              >
                Сбросить
              </button>
            </div>
            {sort === 'Подписки' && (
              <div className="flex gap-2 flex-wrap">
                {following.filter((k) => k !== topic && k !== area).map(sub)}
                {!following.length && (
                  <p>
                    Выберите тему или район и нажмите «Подписаться». Новые
                    статьи будут появляться здесь.
                  </p>
                )}
              </div>
            )}
            {!found.length && (
              <p>
                По вашему запросу пока нет материалов. Попробуйте убрать один из
                фильтров или{' '}
                <a
                  className="underline"
                  href={buildAdminWhatsAppUrl('Хочу задать вопрос о Пхукете')}
                >
                  напишите нам
                </a>
                .
              </p>
            )}
            <p role="status" className="font-semibold text-base">Материалы · {found.length}</p>
            <div className="grid sm:grid-cols-2 gap-4">
              {found.map((g) => (
                <button
                  key={g.id}
                  onClick={() => open(g.id)}
                  className="text-left bg-white rounded-2xl overflow-hidden border border-line hover:border-brand flex flex-col"
                >
                  {photo(g.image) && (
                    <img
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      alt=""
                      className="aspect-[16/9] object-cover w-full"
                      src={g.image}
                    />
                  )}
                  <span className="p-4 space-y-2 block">
                    <span className="text-teal-800">
                      {g.kind === 'Район'
                        ? 'Районы Пхукета'
                        : g.topic + ' · ' + g.kind}
                    </span>
                    <strong className="block text-lg leading-snug">
                      {g.title}
                    </strong>
                    <span className="line-clamp-2 text-muted leading-relaxed">{g.body}</span>
                    <span className="block text-stone-600">
                      Обновлено {format(g.updated)} · Пхукет
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}
function Article({ g }: { g: Guide }) {
  const beach = beaches[g.id];
  return (
    <article className="max-w-3xl mx-auto space-y-4">
      <p>
        {g.topic} · {g.area} · {g.kind}
      </p>
      <h2 className="text-3xl font-semibold">{g.title}</h2>
      <p>
        Опубликовано {format(g.published)} · Обновлено {format(g.updated)} по
        времени Пхукета
      </p>
      {g.review <= phuketDay(Date.now()) && (
        <p className="bg-amber-100 p-3">
          Материал требует обновления. Уточните условия перед тем, как принять
          решение.
        </p>
      )}
      {g.topic === 'Экстренная помощь' && (
        <div className="flex gap-2 flex-wrap">
          <a className={button} href="tel:1669">
            Скорая помощь · 1669
          </a>
          <a className={button} href="tel:1155">
            Туристическая полиция · 1155
          </a>
          <a className={button} href="tel:191">
            Полиция · 191
          </a>
        </div>
      )}
      {photo(g.image) && (
        <img
          className="w-full rounded-xl max-h-72 object-cover"
          alt={g.title}
          referrerPolicy="no-referrer"
          src={g.image}
        />
      )}
      {beach && (
        <div>
          {g.image === '/guides/' + g.id + '.webp' && (
            <p className="text-xs">
              Фото ·{' '}
              <a
                className="underline"
                href={'https://commons.wikimedia.org/wiki/File:' + beach[3]}
              >
                {beach[4]}
              </a>{' '}
              ·{' '}
              {beach[5] ? (
                <a
                  className="underline"
                  href={
                    'https://creativecommons.org/licenses/' + beach[5] + '/'
                  }
                >
                  CC {beach[5].toUpperCase()}
                </a>
              ) : (
                'Общественное достояние'
              )}{' '}
              · WebP, кадрирование
            </p>
          )}
          <p className="mt-3">
            От аэропорта до ориентира в районе около{' '}
            {airportDistance(beach[0], beach[1])} км по прямой.{' '}
            <a
              className="underline"
              target="_blank"
              rel="noopener noreferrer"
              href={
                'https://www.google.com/maps/dir/?api=1&origin=8.1132,98.3169&destination=' +
                beach[0] +
                ',' +
                beach[1]
              }
            >
              Построить маршрут от аэропорта
            </a>
          </p>
        </div>
      )}
      <LocalTranslation text={g.body}/>
      {g.body.split(/\n\n+/).map((part, i) => (
        <p key={i} className="text-base leading-7 whitespace-pre-line">
          {part.includes('\n') ? (
            <>
              <strong>{part.split('\n')[0]}</strong>
              {phoneLinks(part.slice(part.indexOf('\n')))}
            </>
          ) : (
            phoneLinks(part)
          )}
        </p>
      ))}
      <a
        className="underline block"
        href={'/phuket/guides/' + encodeURIComponent(g.id)}
      >
        Открыть отдельную страницу
      </a>
      {safeLink(g.source) && (
        <a
          className="underline block"
          href={g.source}
          target="_blank"
          rel="noopener noreferrer"
        >
          {guideLinkLabel(g.id)} · {new URL(g.source).hostname}
        </a>
      )}
      {safeLink(g.video) && (
        <a
          className="underline block"
          href={g.video}
          target="_blank"
          rel="noopener noreferrer"
        >
          Посмотреть видео · {new URL(g.video).hostname}
        </a>
      )}
      <a
        className="block p-4 bg-teal-900 text-white rounded-xl text-center"
        href={buildAdminWhatsAppUrl(
          'Помогите разобраться. Мой вопрос по материалу «' + g.title + '»',
        )}
      >
        Задать вопрос команде в WhatsApp
      </a>
    </article>
  );
}
function Related({ g }: { g: Guide }) {
  const target = guideDestination(g.topic);
  const services = phuketServices.filter((s) =>
    g.services.split(',').includes(s.leaf),
  );
  const district =
    beaches[g.id]?.[2] ??
    (
      {
        'Бангтао / Лаян': 'Bangtao',
        Найянг: 'Nai Yang',
        Тепкрасаттри: 'Thep Krasattri',
      } as Record<string, string>
    )[g.area];
  return (
    <>
      {target && <a className="block py-3 text-teal-900 underline" href={target[0]}>Перейти в каталог · {target[1]}</a>}
      {services.length > 0 && (
        <section>
          <h3 className="font-bold text-lg">Услуги по теме</h3>
          {services.map((s) => (
            <div key={s.id} className="border rounded-xl p-4 my-2 bg-white">
              <b>{s.ru}</b>
              <p>{s.detailRu}</p>
              <a
                className="underline inline-block py-2"
                href={buildAdminWhatsAppUrl(
                  'Хочу уточнить условия и стоимость услуги «' +
                    s.ru +
                    '» · ' +
                    s.id,
                )}
              >
                Уточнить условия
              </a>
            </div>
          ))}
        </section>
      )}
      {(district ||
        (['Аренда', 'Покупка жилья'].includes(g.topic) &&
          g.area === areas[0])) && (
        <BangGuide
          section="homes"
          destinationId="phuket"
          district={district ?? 'all'}
        />
      )}
    </>
  );
}

function phoneLinks(text: string) {
  return text.split(/(\+66 \d{1,2} \d{3} \d{3,4})/g).map((part, i) =>
    i % 2 ? (
      <a
        className="text-teal-900 underline"
        key={i}
        href={'tel:' + part.replaceAll(' ', '')}
      >
        {part}
      </a>
    ) : (
      part
    ),
  );
}
