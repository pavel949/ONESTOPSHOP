// The private desk works on the same content as the editorial API. Never send
// server metadata as content: publication compares the submitted revision exactly.
import { limits, over } from './writingHints';
import type { LifestyleContent } from '../../server/lifestyleCms';

export type Island = 'phuket' | 'bali';
export type Writer = (ru: string, en: string) => string;
export type Command = 'draft' | 'review' | 'publish' | 'changes' | 'archive';
export type Story = LifestyleContent & {
  id: string;
  destination: Island;
  status: 'draft' | 'review' | 'published' | 'archived';
  revision: number;
  updatedAt?: number | null;
  publishedAt?: number | null;
  isLastEditor?: boolean;
};
export type Asset = LifestyleContent['media'][number];
export const formats = {
  guide: ['Практический гид', 'Practical guide'],
  news: ['Новость', 'News'],
  event: ['Событие', 'Event'],
  review: ['Обзор после визита', 'First-hand review'],
  itinerary: ['Маршрут', 'Itinerary'],
  shortlist: ['Подборка', 'Shortlist'],
  interview: ['Интервью', 'Interview'],
  video: ['Видео', 'Video'],
  feature: ['Репортаж', 'Feature'],
} as const;
export const queueNames = {
  all: ['Все материалы', 'All stories'],
  due: ['На сегодня', 'Due today'],
  draft: ['Черновики', 'Drafts'],
  review: ['На проверке', 'In review'],
  scheduled: ['Запланировано', 'Scheduled'],
  published: ['Опубликовано', 'Published'],
  stale: ['Пора обновить', 'Needs checking'],
  corrections: ['Исправления', 'Corrections'],
  archived: ['Архив', 'Archived'],
} as const;
export type Queue = keyof typeof queueNames;
export function createStory(destination: Island, kind: Story['kind'], locale: Story['locale']): Story {
  const id = crypto.randomUUID();
  return {
    id,
    destination,
    kind,
    locale,
    storyId: id,
    title: '',
    slug: '',
    area: '',
    author: '',
    checkedAt: '',
    topic: 'weekend',
    audience: ['visitor'],
    relatedCategories: [],
    body: '',
    summary: '',
    sources: [],
    media: [],
    ...(kind === 'event' ? { event: { startsAt: '', endsAt: '' } } : {}),
    status: 'draft',
    revision: 0,
  };
}
export function contentOf(article: Story): LifestyleContent {
  const { id, destination, status, revision, isLastEditor, updatedAt, publishedAt, ...content } = article;
  return content;
}
// Each supported island has a fixed UTC offset. The editor may be working elsewhere.
export const islandOffset = (island: Island) => (island === 'phuket' ? 7 : 8);
export function localDateTime(island: Island, value?: string | number | null) {
  if (!value) return '';
  const timestamp = new Date(value).getTime();
  if (!Number.isFinite(timestamp)) return '';
  return new Date(timestamp + islandOffset(island) * 3600000).toISOString().slice(0, 16);
}
export function instant(island: Island, local: string) {
  return local ? new Date(local + '+0' + islandOffset(island) + ':00').toISOString() : '';
}
export function stage(story: Story, now = Date.now()) {
  return story.status === 'published' && Date.parse(story.publishAt || '') > now ? 'scheduled' : story.status;
}
export function inQueue(story: Story, queue: Queue, now = Date.now()) {
  const day = localDateTime(story.destination, now).slice(0, 10);
  const current = stage(story, now);
  const due = story.nextReviewAt;
  if (queue === 'all') return true;
  if (current === 'archived') return queue === 'archived';
  if (queue === 'corrections') return !!story.correction || !!story.reviewNote;
  if (queue === 'due')
    return (
      (!!due && due <= day) ||
      (current === 'scheduled' && localDateTime(story.destination, story.publishAt).startsWith(day)) ||
      current === 'review' ||
      (current === 'draft' && !!story.reviewNote)
    );
  if (queue === 'stale') {
    const end = story.event?.endsAt || '';
    return (
      (!!due && due < day) ||
      Date.parse(story.expiresAt || '') <= now ||
      (end.length === 10 ? end < day : Date.parse(end) <= now)
    );
  }
  return current === queue;
}
export const storyKey = (story: Story) => story.storyId || story.id;
export function startTranslation(source: Story): Story {
  // Do not silently publish the original in the other language. Start with
  // structural fields only. The translator must verify sources again.
  return {
    ...createStory(source.destination, source.kind, source.locale === 'ru' ? 'en' : 'ru'),
    storyId: storyKey(source),
    topic: source.topic,
    area: source.area,
    sources: source.sources,
    audience: source.audience,
    relatedCategories: source.relatedCategories,
    ...(source.event ? { event: source.event } : {}),
    ...(source.tags ? { tags: source.tags } : {}),
    ...(source.mapUrl ? { mapUrl: source.mapUrl } : {}),
    ...(source.organizer ? { organizer: source.organizer } : {}),
    ...(source.eventCategory ? { eventCategory: source.eventCategory } : {}),
    ...(source.ageRange ? { ageRange: source.ageRange } : {}),
    ...(source.coordinates ? { coordinates: source.coordinates } : {}),
    ...(source.isFree !== undefined ? { isFree: source.isFree } : {}),
    ...(source.registrationRequired !== undefined ? { registrationRequired: source.registrationRequired } : {}),
    ...(source.bookableOfferingId ? { bookableOfferingId: source.bookableOfferingId } : {}),
    ...(source.eventStatus ? { eventStatus: source.eventStatus } : {}),
  };
}
export function validLink(value?: string) {
  try {
    const url = new URL(value || '');
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch {
    return false;
  }
}
export function needsAttention(s: Story, t: Writer): string[] {
  const todo: string[] = [];
  if (!s.title.trim() || !s.body.trim() || !s.summary.trim() || !s.topic.trim())
    todo.push(t('Заголовок, рубрика, описание и текст', 'Headline, topic, summary and body'));
  if (over(s.title, limits.storyTitle)) todo.push(t('Заголовок до 100 знаков', 'A headline of up to 100 characters'));
  if (over(s.summary, limits.storySummary)) todo.push(t('Краткое описание до 300 знаков', 'A summary of up to 300 characters'));
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s.slug))
    todo.push(
      t(
        'Адрес из строчных латинских букв, цифр и дефисов',
        'A slug with lowercase letters, numbers and hyphens',
      ),
    );
  if (!s.author.trim() || !s.checkedAt) todo.push(t('Автор и дата проверки', 'Author and verification date'));
  if (!s.sources.length || s.sources.some((source) => !source.title.trim() || !validLink(source.url)))
    todo.push(t('Название и ссылка HTTPS для каждого источника', 'A title and HTTPS link for every source'));
  if (s.kind === 'review' && !s.visitEvidence?.trim()) todo.push(t('Подтверждение визита', 'Visit evidence'));
  if (s.kind === 'event' && (!s.event?.startsAt || !s.event?.endsAt || s.event.endsAt < s.event.startsAt))
    todo.push(t('Начало и окончание события по порядку', 'Event start and end in order'));
  if (s.kind === 'video' && !s.media.some((m) => m.kind === 'video'))
    todo.push(t('Видео с расшифровкой', 'Video with a transcript'));
  if (
    s.media.some(
      (m) =>
        !m.alt.trim() ||
        !m.license.trim() ||
        (!m.assetId && !validLink(m.url)) ||
        (m.kind === 'video' && !m.transcript?.trim()),
    )
  )
    todo.push(
      t(
        'Права, подпись для доступности, адрес медиа и текст видео',
        'Media rights, alt text, URLs and video transcripts',
      ),
    );
  if (s.mapUrl && !validLink(s.mapUrl)) todo.push(t('Ссылка на карту по HTTPS', 'HTTPS map link'));
  if (s.expiresAt && s.publishAt && Date.parse(s.expiresAt) <= Date.parse(s.publishAt))
    todo.push(t('Снятие с публикации после выхода', 'Expiry after publication'));
  return todo;
}

export interface EditorialSource {
  id: string;
  name: string;
  url: string;
  category: string;
  checkFrequency: 'daily' | 'weekly' | 'monthly';
  status: 'active' | 'paused';
  lastCheckedAt?: string;
  notes?: string;
  updatedAt?: number | null;
}

export interface EventSubmission {
  id: string;
  title: string;
  sourceUrl: string;
  startsAt: string;
  endsAt?: string;
  organizer?: string;
  venue?: string;
  area?: string;
  category?: string;
  cost?: string;
  isFree?: boolean;
  registrationRequired?: boolean;
  summary?: string;
  contact?: string;
  status: 'new' | 'in_review' | 'converted' | 'rejected';
  draftArticleId?: string;
  reviewNote?: string;
  createdAt?: number | null;
  updatedAt?: number | null;
}

export interface DuplicateGroup {
  key: string;
  reason: 'title' | 'venue-day';
  stories: Story[];
}

function normalizeForMatch(value?: string): string {
  return (value || '')
    .toLowerCase()
    .replace(/[^a-zа-яё0-9]+/gi, ' ')
    .trim();
}

/**
 * Flags potential duplicate event cards in the same locale (ignoring archived items
 * and paired RU/EN translations sharing a storyId).
 */
export function findEventDuplicates(stories: Story[]): DuplicateGroup[] {
  const activeEvents = stories.filter((s) => s.kind === 'event' && s.status !== 'archived');
  const groups: DuplicateGroup[] = [];
  const seenGroupIds = new Set<string>();

  const byTitle = new Map<string, Story[]>();
  const byVenueDay = new Map<string, Story[]>();

  for (const s of activeEvents) {
    const normTitle = normalizeForMatch(s.title);
    if (normTitle.length >= 4) {
      const k = `${s.locale}:title:${normTitle}`;
      byTitle.set(k, [...(byTitle.get(k) || []), s]);
    }
    const normVenue = normalizeForMatch(s.venue);
    const startDay = (s.event?.startsAt || '').slice(0, 10);
    if (normVenue.length >= 3 && startDay.length === 10) {
      const k = `${s.locale}:venue:${normVenue}:${startDay}`;
      byVenueDay.set(k, [...(byVenueDay.get(k) || []), s]);
    }
  }

  for (const [key, list] of byTitle.entries()) {
    if (list.length > 1) {
      const sig = list.map((s) => s.id).sort().join(',');
      if (!seenGroupIds.has(sig)) {
        seenGroupIds.add(sig);
        groups.push({ key, reason: 'title', stories: list });
      }
    }
  }
  for (const [key, list] of byVenueDay.entries()) {
    if (list.length > 1) {
      const sig = list.map((s) => s.id).sort().join(',');
      if (!seenGroupIds.has(sig)) {
        seenGroupIds.add(sig);
        groups.push({ key, reason: 'venue-day', stories: list });
      }
    }
  }
  return groups;
}

/**
 * Only stories already submitted to 'review', with zero validation warnings and
 * no quarantined media assets, are eligible for batch publication.
 * Drafts and unverified stories are NEVER eligible.
 */
export function isBatchPublishReady(story: Story, t: Writer): boolean {
  if (story.status !== 'review') return false;
  if (story.revision < 1) return false;
  if (story.media.some((m) => Boolean(m.assetId))) return false;
  return needsAttention(story, t).length === 0;
}

export interface EditorialQualitySummary {
  total: number;
  published: number;
  eventsTotal: number;
  eventsActive: number;
  eventsStale: number;
  eventsNewQueue: number;
  changesQueue: number;
  readyToPublish: number;
  duplicateGroups: number;
  withSourcesPct: number;
  withRightsClearedMediaPct: number;
  withLocationPct: number;
  withCheckedDatePct: number;
}

const dummyWriter: Writer = (ru) => ru;

export function computeEditorialQuality(stories: Story[], now = Date.now()): EditorialQualitySummary {
  const nonArchived = stories.filter((s) => s.status !== 'archived');
  const published = nonArchived.filter((s) => stage(s, now) === 'published').length;
  const events = nonArchived.filter((s) => s.kind === 'event');
  const eventsStale = events.filter((s) => inQueue(s, 'stale', now)).length;
  const eventsActive = events.filter((s) => stage(s, now) === 'published' && !inQueue(s, 'stale', now)).length;
  const eventsNewQueue = events.filter((s) => s.status === 'draft' || s.status === 'review').length;
  const changesQueue = nonArchived.filter((s) => inQueue(s, 'corrections', now)).length;
  const readyToPublish = nonArchived.filter((s) => isBatchPublishReady(s, dummyWriter)).length;
  const duplicateGroups = findEventDuplicates(stories).length;

  const pct = (count: number, denom: number) => (denom === 0 ? 0 : Math.round((count / denom) * 100));
  const denom = nonArchived.length;
  const withSources = nonArchived.filter(
    (s) => s.sources.length > 0 && s.sources.every((src) => src.title.trim() && validLink(src.url)),
  ).length;
  const withRightsClearedMedia = nonArchived.filter(
    (s) => s.media.length > 0 && s.media.every((m) => !m.assetId && Boolean(m.license.trim()) && Boolean(m.alt.trim())),
  ).length;
  const withLocation = nonArchived.filter((s) => Boolean(s.area?.trim() || s.venue?.trim())).length;
  const withCheckedDate = nonArchived.filter((s) => Boolean(s.checkedAt?.trim())).length;

  return {
    total: denom,
    published,
    eventsTotal: events.length,
    eventsActive,
    eventsStale,
    eventsNewQueue,
    changesQueue,
    readyToPublish,
    duplicateGroups,
    withSourcesPct: pct(withSources, denom),
    withRightsClearedMediaPct: pct(withRightsClearedMedia, denom),
    withLocationPct: pct(withLocation, denom),
    withCheckedDatePct: pct(withCheckedDate, denom),
  };
}

