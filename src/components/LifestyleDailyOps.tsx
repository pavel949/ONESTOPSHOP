import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useLanguage } from '../i18n';
import { collectionCatalog } from '../domain/dailyCollections';
import { eventCategoryLabels, safeLifestyleUrl, type EventCategory } from '../domain/lifestyle';
import {
  computeEditorialQuality,
  createStory,
  findEventDuplicates,
  inQueue,
  isBatchPublishReady,
  localDateTime,
  needsAttention,
  queueNames,
  stage,
  validLink,
  type EditorialSource,
  type EventSubmission,
  type Island,
  type Story,
} from '../domain/editorialWorkflow';
import { deskButton, deskField, primaryButton } from './LifestyleStoryEditor';

type Role = 'author' | 'publisher' | 'admin';

export type DailyOpsView = 'events' | 'sources' | 'submissions' | 'quality';

interface LifestyleDailyOpsProps {
  view: DailyOpsView;
  destination: Island;
  role: Role;
  items: Story[];
  now: number;
  busy: boolean;
  request: <T>(path: string, init?: RequestInit) => Promise<T>;
  onOpenStory: (story: Story) => Promise<void>;
  onRefreshStories: () => Promise<void>;
}

const SOURCE_CATEGORIES = [
  ['events', 'Афиша и площадки', 'Events & venues'],
  ['municipal', 'Официальные органы', 'Municipal & official'],
  ['family', 'Семейные площадки', 'Family venues'],
  ['culture', 'Культура и музыка', 'Culture & music'],
  ['sports', 'Спорт и клубы', 'Sports & clubs'],
  ['dining', 'Гастрономия', 'Dining & venues'],
] as const;

export default function LifestyleDailyOps({
  view,
  destination,
  role,
  items,
  now,
  busy,
  request,
  onOpenStory,
  onRefreshStories,
}: LifestyleDailyOpsProps) {
  const { t, lang } = useLanguage();
  const isPublisher = role === 'publisher' || role === 'admin';
  const todayStr = localDateTime(destination, now).slice(0, 10);

  // --- Events Queue + Batch Publish ---
  const [eventFilter, setEventFilter] = useState<'all' | 'new' | 'changes' | 'stale' | 'ready'>('all');
  const [selectedBatchIds, setSelectedBatchIds] = useState<string[]>([]);
  const [batchMessage, setBatchMessage] = useState('');
  const [batchRunning, setBatchRunning] = useState(false);

  const eventStories = useMemo(
    () =>
      items
        .filter((x) => x.kind === 'event' && x.status !== 'archived')
        .sort((a, b) => (a.event?.startsAt || '').localeCompare(b.event?.startsAt || '')),
    [items],
  );

  const readyStories = useMemo(
    () => items.filter((s) => isBatchPublishReady(s, t) && (role === 'admin' || !s.isLastEditor)),
    [items, role, t],
  );

  const duplicates = useMemo(() => findEventDuplicates(items), [items]);
  const quality = useMemo(() => computeEditorialQuality(items, now), [items, now]);

  const filteredEvents = useMemo(() => {
    if (eventFilter === 'new') return eventStories.filter((s) => s.status === 'draft' || s.status === 'review');
    if (eventFilter === 'changes') return eventStories.filter((s) => inQueue(s, 'corrections', now));
    if (eventFilter === 'stale') return eventStories.filter((s) => inQueue(s, 'stale', now));
    if (eventFilter === 'ready') return eventStories.filter((s) => isBatchPublishReady(s, t));
    return eventStories;
  }, [eventFilter, eventStories, now, t]);

  const toggleBatchId = (id: string) =>
    setSelectedBatchIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const runBatchPublish = async () => {
    const eligible = readyStories.filter((s) => selectedBatchIds.includes(s.id));
    if (!eligible.length || batchRunning) return;
    const confirmed = window.confirm(
      t(
        `Опубликовать ${eligible.length} проверенных материалов? Черновики и неподтверждённые карточки не публикуются.`,
        `Publish ${eligible.length} verified stories? Drafts and unverified cards are never published.`,
      ),
    );
    if (!confirmed) return;
    setBatchRunning(true);
    setBatchMessage(t('Выполняем пакетную публикацию…', 'Running batch publication…'));
    try {
      const res = await request<{
        results: Array<{ id: string; ok: boolean; reason?: string }>;
        publishedCount: number;
      }>('/batch-publish', {
        method: 'POST',
        body: JSON.stringify({
          items: eligible.map((s) => ({ id: s.id, expectedRevision: s.revision })),
        }),
      });
      const failedCount = res.results.length - res.publishedCount;
      setSelectedBatchIds([]);
      setBatchMessage(
        failedCount > 0
          ? t(
              `Опубликовано: ${res.publishedCount}, отклонено сервером: ${failedCount}.`,
              `Published: ${res.publishedCount}, rejected by server: ${failedCount}.`,
            )
          : t(
              `Пакетно опубликовано проверенных материалов: ${res.publishedCount}.`,
              `Batch published verified stories: ${res.publishedCount}.`,
            ),
      );
      await onRefreshStories();
    } catch (err) {
      setBatchMessage((err as Error).message);
    } finally {
      setBatchRunning(false);
    }
  };

  // --- Official Sources Registry ---
  const [sources, setSources] = useState<EditorialSource[]>([]);
  const [sourcesLoading, setSourcesLoading] = useState(false);
  const [sourcesStatus, setSourcesStatus] = useState('');
  const [sourceDraft, setSourceDraft] = useState<{
    id: string;
    name: string;
    url: string;
    category: string;
    checkFrequency: 'daily' | 'weekly' | 'monthly';
    status: 'active' | 'paused';
    notes: string;
  }>({
    id: '',
    name: '',
    url: '',
    category: 'events',
    checkFrequency: 'daily',
    status: 'active',
    notes: '',
  });

  const loadSources = useCallback(async () => {
    setSourcesLoading(true);
    setSourcesStatus('');
    try {
      const data = await request<{ sources: EditorialSource[] }>('/sources');
      setSources(data.sources || []);
    } catch (err) {
      setSourcesStatus((err as Error).message);
    } finally {
      setSourcesLoading(false);
    }
  }, [request]);

  // --- Organizer Submissions Queue ---
  const [submissions, setSubmissions] = useState<EventSubmission[]>([]);
  const [submissionsLoading, setSubmissionsLoading] = useState(false);
  const [submissionsStatus, setSubmissionsStatus] = useState('');
  const [submissionFilter, setSubmissionFilter] = useState<'all' | 'new' | 'in_review' | 'converted' | 'rejected'>('new');

  const loadSubmissions = useCallback(async () => {
    setSubmissionsLoading(true);
    setSubmissionsStatus('');
    try {
      const data = await request<{ submissions: EventSubmission[] }>('/submissions');
      setSubmissions(data.submissions || []);
    } catch (err) {
      setSubmissionsStatus((err as Error).message);
    } finally {
      setSubmissionsLoading(false);
    }
  }, [request]);

  useEffect(() => {
    if (view === 'sources') void loadSources();
    if (view === 'submissions') void loadSubmissions();
  }, [view, loadSources, loadSubmissions]);

  const handleSaveSource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sourceDraft.name.trim() || !validLink(sourceDraft.url)) {
      setSourcesStatus(t('Укажите название и корректную ссылку HTTPS.', 'Enter a name and a valid HTTPS URL.'));
      return;
    }
    const id = sourceDraft.id || crypto.randomUUID();
    setSourcesStatus(t('Сохраняем источник…', 'Saving source…'));
    try {
      const res = await request<{ source: EditorialSource }>('/sources/' + id, {
        method: 'PUT',
        body: JSON.stringify({
          name: sourceDraft.name.trim(),
          url: sourceDraft.url.trim(),
          category: sourceDraft.category,
          checkFrequency: sourceDraft.checkFrequency,
          status: sourceDraft.status,
          lastCheckedAt: todayStr,
          notes: sourceDraft.notes.trim(),
        }),
      });
      setSources((prev) => [res.source, ...prev.filter((x) => x.id !== res.source.id)]);
      setSourceDraft({
        id: '',
        name: '',
        url: '',
        category: 'events',
        checkFrequency: 'daily',
        status: 'active',
        notes: '',
      });
      setSourcesStatus(t('Источник сохранён.', 'Source saved.'));
    } catch (err) {
      setSourcesStatus((err as Error).message);
    }
  };

  const handleMarkSourceChecked = async (src: EditorialSource) => {
    setSourcesStatus('');
    try {
      const res = await request<{ source: EditorialSource }>('/sources/' + src.id, {
        method: 'PUT',
        body: JSON.stringify({
          name: src.name,
          url: src.url,
          category: src.category,
          checkFrequency: src.checkFrequency,
          status: src.status,
          lastCheckedAt: todayStr,
          notes: src.notes || '',
        }),
      });
      setSources((prev) => prev.map((x) => (x.id === src.id ? res.source : x)));
      setSourcesStatus(t('Дата проверки обновлена.', 'Last checked date updated.'));
    } catch (err) {
      setSourcesStatus((err as Error).message);
    }
  };

  const handleDeleteSource = async (id: string) => {
    if (!window.confirm(t('Удалить источник из реестра?', 'Remove this source from the registry?'))) return;
    try {
      await request<{ ok: boolean }>('/sources/' + id, { method: 'DELETE' });
      setSources((prev) => prev.filter((x) => x.id !== id));
    } catch (err) {
      setSourcesStatus((err as Error).message);
    }
  };

  const handleConvertSubmissionToDraft = async (sub: EventSubmission) => {
    const story = createStory(destination, 'event', lang === 'ru' ? 'ru' : 'en');
    const safeSlug = sub.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60);
    const startVal = sub.startsAt || todayStr;
    const endVal = sub.endsAt && sub.endsAt >= startVal ? sub.endsAt : startVal;
    const draft: Story = {
      ...story,
      title: sub.title,
      slug: safeSlug || 'event-' + startVal.slice(0, 10),
      summary: sub.summary ? sub.summary.slice(0, 280) : '',
      body: sub.summary || '',
      area: sub.area || '',
      venue: sub.venue || '',
      organizer: sub.organizer || undefined,
      cost: sub.cost || undefined,
      isFree: sub.isFree || undefined,
      registrationRequired: sub.registrationRequired || undefined,
      eventCategory: (sub.category as EventCategory | undefined) || undefined,
      eventStatus: 'scheduled',
      event: { startsAt: startVal, endsAt: endVal },
      sources: [{ title: sub.organizer || t('Официальный источник', 'Official source'), url: sub.sourceUrl }],
      question: sub.contact ? `${t('Контакт организатора', 'Organizer contact')}: ${sub.contact}` : undefined,
      checkedAt: '',
    };
    try {
      await request('/submissions/' + sub.id, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'converted', draftArticleId: draft.id }),
      });
      setSubmissions((prev) =>
        prev.map((x) => (x.id === sub.id ? { ...x, status: 'converted', draftArticleId: draft.id } : x)),
      );
    } catch {
      // Allow opening the local unverified draft even if the status update fails (e.g. gate closed).
    }
    await onOpenStory(draft);
  };

  const handleUpdateSubmissionStatus = async (sub: EventSubmission, status: EventSubmission['status']) => {
    setSubmissionsStatus('');
    try {
      await request('/submissions/' + sub.id, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setSubmissions((prev) => prev.map((x) => (x.id === sub.id ? { ...x, status } : x)));
    } catch (err) {
      setSubmissionsStatus((err as Error).message);
    }
  };

  const statusLabel = (item: Story) => {
    const pair = queueNames[stage(item, now)];
    return t(pair[0], pair[1]);
  };

  // ==================== VIEW 1: EVENTS & DAILY QUEUES ====================
  if (view === 'events') {
    return (
      <section className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-bold text-ink">
              {t('Ежедневная очередь афиши', 'Daily events editorial queue')}
            </h2>
            <p className="text-sm text-muted">
              {t(
                'Новые карточки, изменения, контроль устаревших событий, проверка дублей и пакетный выпуск только проверенных материалов.',
                'New event cards, changes, stale monitor, duplicate alerts, and batch release for verified stories only.',
              )}
            </p>
          </div>
          <button
            type="button"
            className={primaryButton}
            disabled={busy}
            onClick={() => void onOpenStory(createStory(destination, 'event', lang))}
          >
            {t('Создать событие', 'New event')}
          </button>
        </div>

        {/* Duplicate alerts */}
        {duplicates.length > 0 && (
          <div className="rounded-card border border-line bg-ochre-50 p-4 space-y-2">
            <h3 className="text-sm font-bold text-ink">
              {t('Возможные дубли событий', 'Potential duplicate events')} ({duplicates.length})
            </h3>
            <ul className="space-y-2 text-sm">
              {duplicates.map((group) => (
                <li key={group.key} className="flex flex-wrap items-center gap-2">
                  <span className="text-muted">
                    {group.reason === 'title'
                      ? t('Совпадает название:', 'Matching title:')
                      : t('Одна площадка и дата:', 'Same venue and date:')}
                  </span>
                  {group.stories.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => void onOpenStory(s)}
                      className="underline font-semibold text-brand cursor-pointer"
                    >
                      {s.title || t('Без названия', 'Untitled')} ({s.locale.toUpperCase()}, {statusLabel(s)})
                    </button>
                  ))}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Filter bar */}
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['all', t('Все события', 'All events'), eventStories.length],
              ['new', t('Очередь новых', 'New queue'), quality.eventsNewQueue],
              ['changes', t('Очередь изменений', 'Changes queue'), eventStories.filter((s) => inQueue(s, 'corrections', now)).length],
              ['stale', t('Устаревшие / на проверке', 'Stale / needs check'), quality.eventsStale],
              ['ready', t('Готовы к выпуску', 'Ready to publish'), eventStories.filter((s) => isBatchPublishReady(s, t)).length],
            ] as const
          ).map(([key, label, count]) => (
            <button
              key={key}
              type="button"
              aria-pressed={eventFilter === key}
              onClick={() => setEventFilter(key)}
              className={eventFilter === key ? primaryButton : deskButton}
            >
              {label} · {count}
            </button>
          ))}
        </div>

        {/* Batch publish toolbar */}
        {isPublisher && readyStories.length > 0 && (
          <div className="rounded-card border border-line bg-mist p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <p className="text-sm font-bold text-ink">
                {t('Пакетная публикация проверенных материалов', 'Batch publish verified stories')}
              </p>
              <p className="text-xs text-muted">
                {t(
                  `Доступно для выпуска: ${readyStories.length}. Выбрано: ${selectedBatchIds.length}. Черновики без проверки исключены.`,
                  `Eligible for release: ${readyStories.length}. Selected: ${selectedBatchIds.length}. Unverified drafts are excluded.`,
                )}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={deskButton}
                onClick={() =>
                  setSelectedBatchIds(
                    selectedBatchIds.length === readyStories.length ? [] : readyStories.map((s) => s.id),
                  )
                }
              >
                {selectedBatchIds.length === readyStories.length
                  ? t('Снять выбор', 'Clear selection')
                  : t('Выбрать все проверенные', 'Select all verified')}
              </button>
              <button
                type="button"
                className={primaryButton}
                disabled={batchRunning || selectedBatchIds.length === 0}
                onClick={() => void runBatchPublish()}
              >
                {t('Опубликовать выбранные', 'Publish selected')} ({selectedBatchIds.length})
              </button>
            </div>
            {batchMessage && <p className="w-full text-sm font-semibold text-brand">{batchMessage}</p>}
          </div>
        )}

        {/* Event list */}
        <div className="space-y-3">
          {filteredEvents.map((item) => {
            const warnings = needsAttention(item, t);
            const ready = isBatchPublishReady(item, t) && (role === 'admin' || !item.isLastEditor);
            const isStale = inQueue(item, 'stale', now);
            const catLabel =
              item.eventCategory && eventCategoryLabels[item.eventCategory]
                ? t(eventCategoryLabels[item.eventCategory][0], eventCategoryLabels[item.eventCategory][1])
                : '';
            return (
              <article
                key={item.id}
                className="rounded-card border border-line bg-white p-4 flex flex-wrap items-start justify-between gap-3"
              >
                <div className="min-w-0 space-y-1 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                    <span>{item.locale.toUpperCase()}</span>
                    <span>·</span>
                    <span className="font-semibold text-ink">{statusLabel(item)}</span>
                    {catLabel && (
                      <>
                        <span>·</span>
                        <span>{catLabel}</span>
                      </>
                    )}
                    {isStale && (
                      <>
                        <span>·</span>
                        <span className="font-semibold text-ochre">
                          {t('Нужна проверка актуальности', 'Freshness check needed')}
                        </span>
                      </>
                    )}
                    {item.eventStatus === 'cancelled' && (
                      <>
                        <span>·</span>
                        <span className="font-semibold text-danger">{t('Отменено', 'Cancelled')}</span>
                      </>
                    )}
                  </div>
                  <h3 className="font-bold text-ink">{item.title || t('Без названия', 'Untitled')}</h3>
                  <p className="text-sm text-muted">
                    {[
                      item.event?.startsAt
                        ? `${item.event.startsAt}${item.event.endsAt && item.event.endsAt !== item.event.startsAt ? ' — ' + item.event.endsAt : ''}`
                        : t('Даты не заданы', 'No dates set'),
                      item.venue,
                      item.area,
                      item.organizer,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                  {warnings.length > 0 && (
                    <p className="text-xs text-ochre">
                      {t('До проверки не хватает:', 'Missing before verification:')}{' '}
                      {warnings.join('; ')}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {isPublisher && ready && (
                    <label className="inline-flex items-center gap-2 min-h-11 px-3 rounded-ctl border border-line text-sm cursor-pointer">
                      <input
                        type="checkbox"
                        className="size-4 accent-brand"
                        checked={selectedBatchIds.includes(item.id)}
                        onChange={() => toggleBatchId(item.id)}
                      />
                      {t('В пакет', 'Batch')}
                    </label>
                  )}
                  <button type="button" className={deskButton} onClick={() => void onOpenStory(item)}>
                    {t('Редактировать', 'Edit')}
                  </button>
                </div>
              </article>
            );
          })}
          {filteredEvents.length === 0 && (
            <p className="rounded-card border border-line bg-mist p-5 text-sm text-muted">
              {t('В этой очереди пока нет событий.', 'No events in this queue yet.')}
            </p>
          )}
        </div>
      </section>
    );
  }

  // ==================== VIEW 2: OFFICIAL SOURCES REGISTRY ====================
  if (view === 'sources') {
    return (
      <section className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-bold text-ink">{t('Реестр официальных источников', 'Official sources registry')}</h2>
            <p className="text-sm text-muted">
              {t(
                'Проверенные площадки, муниципальные календари и организаторы для ежедневного мониторинга.',
                'Verified venues, municipal calendars, and organizers monitored daily.',
              )}
            </p>
          </div>
          <button type="button" className={deskButton} disabled={sourcesLoading} onClick={() => void loadSources()}>
            {t('Обновить реестр', 'Refresh registry')}
          </button>
        </div>

        {sourcesStatus && (
          <p role="status" className="text-sm font-semibold text-brand">
            {sourcesStatus}
          </p>
        )}

        {isPublisher && (
          <form onSubmit={handleSaveSource} className="rounded-card border border-line bg-white p-4 space-y-3">
            <h3 className="text-base font-bold text-ink">
              {sourceDraft.id ? t('Редактировать источник', 'Edit source') : t('Добавить источник', 'Add source')}
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="text-sm font-semibold">
                {t('Название площадки или организации', 'Venue or organization name')}
                <input
                  type="text"
                  required
                  maxLength={160}
                  value={sourceDraft.name}
                  onChange={(e) => setSourceDraft((p) => ({ ...p, name: e.target.value }))}
                  className={deskField}
                />
              </label>
              <label className="text-sm font-semibold">
                {t('Официальная ссылка HTTPS', 'Official HTTPS URL')}
                <input
                  type="url"
                  required
                  placeholder="https://"
                  value={sourceDraft.url}
                  onChange={(e) => setSourceDraft((p) => ({ ...p, url: e.target.value }))}
                  className={deskField}
                />
              </label>
              <label className="text-sm font-semibold">
                {t('Категория', 'Category')}
                <select
                  value={sourceDraft.category}
                  onChange={(e) => setSourceDraft((p) => ({ ...p, category: e.target.value }))}
                  className={deskField}
                >
                  {SOURCE_CATEGORIES.map(([key, ru, en]) => (
                    <option key={key} value={key}>
                      {t(ru, en)}
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="text-sm font-semibold">
                  {t('Частота проверки', 'Check frequency')}
                  <select
                    value={sourceDraft.checkFrequency}
                    onChange={(e) =>
                      setSourceDraft((p) => ({
                        ...p,
                        checkFrequency: e.target.value as 'daily' | 'weekly' | 'monthly',
                      }))
                    }
                    className={deskField}
                  >
                    <option value="daily">{t('Ежедневно', 'Daily')}</option>
                    <option value="weekly">{t('Еженедельно', 'Weekly')}</option>
                    <option value="monthly">{t('Ежемесячно', 'Monthly')}</option>
                  </select>
                </label>
                <label className="text-sm font-semibold">
                  {t('Статус', 'Status')}
                  <select
                    value={sourceDraft.status}
                    onChange={(e) =>
                      setSourceDraft((p) => ({ ...p, status: e.target.value as 'active' | 'paused' }))
                    }
                    className={deskField}
                  >
                    <option value="active">{t('Активен', 'Active')}</option>
                    <option value="paused">{t('На паузе', 'Paused')}</option>
                  </select>
                </label>
              </div>
            </div>
            <label className="block text-sm font-semibold">
              {t('Заметки для редакции', 'Editorial notes')}
              <textarea
                rows={2}
                maxLength={1000}
                value={sourceDraft.notes}
                onChange={(e) => setSourceDraft((p) => ({ ...p, notes: e.target.value }))}
                className={deskField}
              />
            </label>
            <div className="flex flex-wrap gap-2">
              <button type="submit" className={primaryButton}>
                {t('Сохранить источник', 'Save source')}
              </button>
              {sourceDraft.id && (
                <button
                  type="button"
                  className={deskButton}
                  onClick={() =>
                    setSourceDraft({
                      id: '',
                      name: '',
                      url: '',
                      category: 'events',
                      checkFrequency: 'daily',
                      status: 'active',
                      notes: '',
                    })
                  }
                >
                  {t('Отмена', 'Cancel')}
                </button>
              )}
            </div>
          </form>
        )}

        <div className="space-y-2.5">
          {sources.map((src) => (
            <article
              key={src.id}
              className="rounded-card border border-line bg-white p-4 flex flex-wrap items-start justify-between gap-3"
            >
              <div className="min-w-0 space-y-1 flex-1">
                <p className="text-xs text-muted">
                  {src.category} · {src.checkFrequency} ·{' '}
                  {src.status === 'active' ? t('Активен', 'Active') : t('На паузе', 'Paused')}
                  {src.lastCheckedAt && ` · ${t('Проверен', 'Checked')}: ${src.lastCheckedAt}`}
                </p>
                <h3 className="font-bold text-ink">{src.name}</h3>
                {safeLifestyleUrl(src.url) && (
                  <a
                    href={src.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sm text-brand underline break-all"
                  >
                    {src.url}
                  </a>
                )}
                {src.notes && <p className="text-sm text-muted">{src.notes}</p>}
              </div>
              {isPublisher && (
                <div className="flex flex-wrap gap-2">
                  <button type="button" className={deskButton} onClick={() => void handleMarkSourceChecked(src)}>
                    {t('Проверено сегодня', 'Checked today')}
                  </button>
                  <button
                    type="button"
                    className={deskButton}
                    onClick={() =>
                      setSourceDraft({
                        id: src.id,
                        name: src.name,
                        url: src.url,
                        category: src.category,
                        checkFrequency: src.checkFrequency,
                        status: src.status,
                        notes: src.notes || '',
                      })
                    }
                  >
                    {t('Изменить', 'Edit')}
                  </button>
                  <button type="button" className={deskButton} onClick={() => void handleDeleteSource(src.id)}>
                    {t('Удалить', 'Delete')}
                  </button>
                </div>
              )}
            </article>
          ))}
          {!sourcesLoading && sources.length === 0 && (
            <p className="rounded-card border border-line bg-mist p-5 text-sm text-muted">
              {t('Реестр источников пока пуст.', 'The sources registry is empty.')}
            </p>
          )}
        </div>
      </section>
    );
  }

  // ==================== VIEW 3: ORGANIZER SUBMISSIONS ====================
  if (view === 'submissions') {
    const visibleSubmissions =
      submissionFilter === 'all' ? submissions : submissions.filter((s) => s.status === submissionFilter);

    return (
      <section className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-bold text-ink">
              {t('Заявки от организаторов', 'Organizer event submissions')}
            </h2>
            <p className="text-sm text-muted">
              {t(
                'Заявки никогда не публикуются автоматически. Переведите проверенную заявку в черновик и подтвердите источник.',
                'Submissions never publish automatically. Convert a verified submission to a draft and verify its official source.',
              )}
            </p>
          </div>
          <button
            type="button"
            className={deskButton}
            disabled={submissionsLoading}
            onClick={() => void loadSubmissions()}
          >
            {t('Обновить заявки', 'Refresh submissions')}
          </button>
        </div>

        {submissionsStatus && (
          <p role="status" className="text-sm font-semibold text-brand">
            {submissionsStatus}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          {(
            [
              ['new', t('Новые', 'New')],
              ['in_review', t('В проверке', 'In review')],
              ['converted', t('Переведены в черновик', 'Converted')],
              ['rejected', t('Отклонены', 'Rejected')],
              ['all', t('Все', 'All')],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={submissionFilter === key}
              onClick={() => setSubmissionFilter(key)}
              className={submissionFilter === key ? primaryButton : deskButton}
            >
              {label} · {key === 'all' ? submissions.length : submissions.filter((s) => s.status === key).length}
            </button>
          ))}
        </div>

        <div className="space-y-3">
          {visibleSubmissions.map((sub) => (
            <article key={sub.id} className="rounded-card border border-line bg-white p-4 space-y-2">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 space-y-1 flex-1">
                  <p className="text-xs text-muted">
                    {sub.status} · {sub.startsAt}
                    {sub.endsAt ? ` — ${sub.endsAt}` : ''}
                    {sub.area ? ` · ${sub.area}` : ''}
                  </p>
                  <h3 className="font-bold text-ink">{sub.title}</h3>
                  <p className="text-sm text-muted">
                    {[sub.organizer, sub.venue, sub.cost, sub.contact].filter(Boolean).join(' · ')}
                  </p>
                  {sub.summary && <p className="text-sm text-ink">{sub.summary}</p>}
                  {safeLifestyleUrl(sub.sourceUrl) && (
                    <a
                      href={sub.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-sm text-brand underline break-all"
                    >
                      {sub.sourceUrl}
                    </a>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {sub.status !== 'converted' && (
                    <button
                      type="button"
                      className={primaryButton}
                      onClick={() => void handleConvertSubmissionToDraft(sub)}
                    >
                      {t('Создать черновик', 'Convert to draft')}
                    </button>
                  )}
                  {sub.status === 'new' && (
                    <button
                      type="button"
                      className={deskButton}
                      onClick={() => void handleUpdateSubmissionStatus(sub, 'in_review')}
                    >
                      {t('В проверку', 'Mark in review')}
                    </button>
                  )}
                  {isPublisher && sub.status !== 'rejected' && (
                    <button
                      type="button"
                      className={deskButton}
                      onClick={() => void handleUpdateSubmissionStatus(sub, 'rejected')}
                    >
                      {t('Отклонить', 'Reject')}
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
          {!submissionsLoading && visibleSubmissions.length === 0 && (
            <p className="rounded-card border border-line bg-mist p-5 text-sm text-muted">
              {t('В этой категории заявок пока нет.', 'No organizer submissions in this status.')}
            </p>
          )}
        </div>
      </section>
    );
  }

  // ==================== VIEW 4: QUALITY & COLLECTIONS ====================
  return (
    <section className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-ink">
          {t('Качество данных и динамические подборки', 'Data quality & dynamic collections')}
        </h2>
        <p className="text-sm text-muted">
          {t(
            'Фактическая полнота карточек в текущей базе редакции и структура подборок на главной странице.',
            'Live completeness metrics across editorial records and structure of homepage dynamic collections.',
          )}
        </p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          [t('Всего активных карточек', 'Active records'), String(quality.total)],
          [t('Опубликовано', 'Published'), String(quality.published)],
          [t('Актуальных событий', 'Active events'), String(quality.eventsActive)],
          [t('Устаревших событий', 'Stale events'), String(quality.eventsStale)],
          [t('С подтверждённым источником', 'With verified source'), `${quality.withSourcesPct}%`],
          [t('С правами на медиа', 'Rights-cleared media'), `${quality.withRightsClearedMediaPct}%`],
          [t('С районом или местом', 'With district/venue'), `${quality.withLocationPct}%`],
          [t('С датой проверки', 'With check date'), `${quality.withCheckedDatePct}%`],
        ].map(([label, value]) => (
          <div key={label} className="rounded-card border border-line bg-white p-4">
            <p className="text-xs text-muted">{label}</p>
            <p className="text-2xl font-bold text-ink mt-1">{value}</p>
          </div>
        ))}
      </div>

      <div className="rounded-card border border-line bg-white p-4 space-y-3">
        <h3 className="text-base font-bold text-ink">
          {t('Динамические подборки платформы', 'Platform dynamic collections')} ({Object.keys(collectionCatalog).length})
        </h3>
        <p className="text-sm text-muted">
          {t(
            'Подборки автоматически собираются из подтверждённых событий, гидов и одобренных предложений маркетплейсов без дублирования карточек.',
            'Collections assemble automatically from verified events, guides, and approved marketplace listings without duplicating records.',
          )}
        </p>
        <div className="grid sm:grid-cols-2 gap-2.5">
          {Object.entries(collectionCatalog).map(([id, col]) => (
            <div key={id} className="rounded-ctl border border-line bg-mist p-3">
              <p className="text-sm font-bold text-ink">{t(col.titleRu, col.titleEn)}</p>
              <p className="text-xs text-muted mt-0.5">{t(col.summaryRu, col.summaryEn)}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
