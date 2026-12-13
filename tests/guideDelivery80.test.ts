import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore, FieldValue, Timestamp } from 'firebase-admin/firestore';
import { deliverGuidePage } from '../server/guideDelivery';
import { monitorLegalNews, legislativeItems } from '../server/guideWatch';
assert.match(process.env.FIRESTORE_EMULATOR_HOST || '', /^127\.0\.0\.1:\d+$/);
const app = initializeApp({ projectId: 'demo-guides80' });
const db = getFirestore(app);
after(async () => {
  await deleteApp(app);
});
const pref = (id: string, region = 'phuket') =>
  db.doc('guideReaders/' + id + '/destinations/' + region);
const inbox = (id: string) => db.collection('users/' + id + '/notifications');
const book = db.collection('guideBooks/phuket/published');
const article = {
  published: FieldValue.serverTimestamp(),
  hidden: false,
  content: { title: 'Schools in Kamala', topic: 'Школы', area: 'Камала' },
};
test('Delivery skips backlog, paginates atomically and respects subscription changes', async () => {
  await book.doc('historical').set(article);
  await deliverGuidePage(db);
  const batch = db.batch();
  for (let i = 0; i < 85; i++)
    batch.set(pref('customer' + i), { following: ['Камала', 'Школы'] });
  batch.set(pref('district'), { following: ['Камала'] });
  batch.set(pref('topic'), { following: ['Школы'] });
  batch.set(pref('other'), { following: ['Медицина'] });
  batch.set(pref('otherRegion', 'another'), { following: ['Камала'] });
  batch.set(pref('unsubscribe'), { following: ['Школы'] });
  await batch.commit();
  await book.doc('withdrawn').set({ ...article, hidden: true, content: null });
  await book.doc('new').set(article);
  await pref('unsubscribe').set({ following: [] });
  await pref('late').set({ following: ['Школы'] });
  const consume = async () => {
    for (let count = 0; count < 10; count++)
      if (!(await deliverGuidePage(db)).more) return;
    throw Error('did not drain');
  };
  await Promise.all([consume(), consume()]);
  assert.equal((await db.collectionGroup('notifications').get()).size, 87);
  for (const uid of ['customer0', 'customer84', 'district', 'topic'])
    assert.equal(
      (await inbox(uid).doc('guide_new').get()).get('link'),
      '/phuket/guides/new',
    );
  for (const uid of ['other', 'otherRegion', 'unsubscribe', 'late'])
    assert.equal((await inbox(uid).get()).size, 0);
  await inbox('district').doc('guide_new').update({ read: true });
  await book.doc('new').update({ 'content.title': 'Edit' });
  await consume();
  assert.equal(
    (await inbox('district').doc('guide_new').get()).get('read'),
    true,
  );
});
test('Legal feed only alerts active editors about qualified official items; cannot publish', async () => {
  await db.doc('admins/editor').set({ active: true });
  await db.doc('admins/former').set({ active: false });
  const story = {
    url: 'https://thailand.prd.go.th/en/content/category/detail/id/2078/iid/123',
    title: 'Visa rules',
    content_text: 'Check the details',
  };
  const feed = {
    items: [
      story,
      { ...story, url: 'https://example.org' },
      { ...story, url: story.url + '4', title: 'Summer activities' },
    ],
  };
  assert.equal(legislativeItems(feed).size, 1);
  const localFetch = async () => new Response(JSON.stringify(feed));
  assert.equal(await monitorLegalNews(db, localFetch), 1);
  assert.equal((await inbox('editor').get()).size, 0);
  const expire = () =>
    db
      .doc('guideJobs/legalWatch')
      .update({ checkedAt: Timestamp.fromMillis(1) });
  await expire();
  story.title = 'Visa rules updated';
  assert.equal(await monitorLegalNews(db, localFetch), 1);
  await expire();
  assert.equal(await monitorLegalNews(db, localFetch), 0);
  assert.equal((await inbox('editor').get()).size, 1);
  assert.equal((await inbox('former').get()).size, 0);
  assert.equal((await book.doc('123').get()).exists, false);
});
