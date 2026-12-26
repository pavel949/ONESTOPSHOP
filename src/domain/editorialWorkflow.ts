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
