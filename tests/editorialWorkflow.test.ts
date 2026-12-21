import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createStory,
  contentOf,
  inQueue,
  instant,
  localDateTime,
  needsAttention,
  stage,
  startTranslation,
  storyKey,
  validLink,
} from '../src/domain/editorialWorkflow';

test('local release times and editorial queues agree across destination day boundaries', () => {
  const clock = Date.parse('2026-10-04T16:30:00Z');
  assert.equal(localDateTime('phuket', clock), '2026-10-04T23:30');
  assert.equal(localDateTime('bali', clock), '2026-10-05T00:30');
  assert.equal(instant('phuket', '2026-10-04T23:30'), new Date(clock).toISOString());
  const story = createStory('phuket', 'event', 'en');
  story.status = 'published';
  story.nextReviewAt = '2026-10-05';
  story.publishAt = instant('phuket', '2026-10-04T23:55');
  assert.equal(stage(story, clock), 'scheduled');
  assert.ok(inQueue(story, 'due', clock));
  assert.equal(stage(story, clock + 1800000), 'published');
  assert.ok(inQueue(story, 'due', clock + 1800000));
  story.expiresAt = instant('phuket', '2026-10-05T12:00');
  assert.ok(inQueue(story, 'stale', clock + 86400000));
  story.status = 'archived';
  assert.ok(inQueue(story, 'archived', clock));
  assert.equal(inQueue(story, 'due', clock), false);
});

test('translation shares one story key but leaves author, check, internal notes and URL empty', () => {
  const original = createStory('phuket', 'review', 'en');
  Object.assign(original, {
    slug: 'example',
    author: 'Reviewer',
    checkedAt: '2026-01-01',
    reviewNote: 'Internal',
    visitEvidence: 'Private',
    isLastEditor: true,
  });
  const other = startTranslation(original);
  assert.notEqual(original.id, other.id);
  assert.equal(storyKey(original), storyKey(other));
  assert.equal(other.locale, 'ru');
  assert.deepEqual(
    [other.slug, other.author, other.checkedAt, other.reviewNote, other.visitEvidence],
    ['', '', '', undefined, undefined],
  );
  assert.ok(inQueue(original, 'corrections'));
  assert.deepEqual(
    Object.keys(contentOf(original)).filter((k) =>
      ['status', 'revision', 'id', 'destination', 'isLastEditor'].includes(k),
    ),
    [],
  );
});

test('a working title is allowed in drafts and insufficient for review', () => {
  const draft = createStory('phuket', 'guide', 'ru');
  draft.title = 'Идея';
  const t = (_: string, en: string) => en;
  assert.ok(needsAttention(draft, t).length);
  Object.assign(draft, {
    slug: 'guide',
    author: 'Tester',
    checkedAt: '2026-01-01',
    body: 'test',
    summary: 'summary',
    sources: [{ title: 'source', url: 'https://example.test/' }],
  });
  assert.deepEqual(needsAttention(draft, t), []);
  assert.equal(validLink('http://example.test'), false);
  assert.equal(validLink('https://user:pw@example.test'), false);
  draft.kind = 'video';
  assert.ok(needsAttention(draft, t).includes('Video with a transcript'));
});
