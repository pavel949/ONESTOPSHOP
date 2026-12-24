import { isEnglishId } from '../src/domain/guideBook';
import {
  FieldPath,
  FieldValue,
  Timestamp,
  type Firestore,
} from 'firebase-admin/firestore';
import { monitorLegalNews } from './guideWatch';

const pageSize = 80;
const cursorPath = 'guideJobs/phuketInbox';

// A transaction commits each page with its cursor. Competing workers serialize on the
// cursor, so replay cannot overwrite a user's read flag. Never scan historical posts
// on first activation, including built-in guides edited in Firestore.
export async function deliverGuidePage(db: Firestore) {
  return db.runTransaction(async (tx) => {
    const cursor = db.doc(cursorPath);
    const state = await tx.get(cursor);
    if (!state.exists) {
      tx.create(cursor, { since: FieldValue.serverTimestamp() });
      return { more: false, sent: 0 };
    }
    const last = state.data()!;
    const articles = db
      .collection('guideBooks/phuket/published')
      .orderBy('published')
      .orderBy(FieldPath.documentId());
    const batch = await tx.get(
      (last.id
        ? articles.startAfter(last.since, last.id)
        : articles.where('published', '>', last.since)
      ).limit(1),
    );
    if (batch.empty) return { more: false, sent: 0 };
    const article = batch.docs[0];
    const { published, content, hidden } = article.data();
    const next = { since: published, id: article.id };
    if (
      hidden ||
      isEnglishId(article.id) || // the English edition of a guide already announced
      !(published instanceof Timestamp) ||
      typeof content?.title !== 'string' ||
      typeof content.topic !== 'string' ||
      typeof content.area !== 'string' ||
      !/^[a-zA-Z0-9_-]{1,128}$/.test(article.id)
    ) {
      tx.set(cursor, next);
      return { more: true, sent: 0 };
    }
    const matching = db
      .collectionGroup('destinations')
      .where(
        'following',
        'array-contains-any',
        Array.from(new Set([content.topic, content.area])),
      )
      .orderBy(FieldPath.documentId());
    const page = await tx.get(
      (last.after ? matching.startAfter(last.after) : matching).limit(pageSize),
    );
    let sent = 0;
    for (const reader of page.docs) {
      // Use the trusted write time. Err on the side of not notifying if the reader
      // changed subscriptions after publication, including an unsubscribe/rejoin.
      if (
        !/^guideReaders\/[a-zA-Z0-9_-]{1,128}\/destinations\/phuket$/.test(
          reader.ref.path,
        ) ||
        reader.updateTime.valueOf() > published.valueOf()
      )
        continue;
      const uid = reader.ref.parent.parent!.id;
      const id = 'guide_' + article.id;
      tx.create(db.doc('users/' + uid + '/notifications/' + id), {
        id,
        kind: 'guide',
        link: '/phuket/guides/' + article.id,
        read: false,
        titleRu: 'Новый материал · ' + content.topic,
        titleEn: 'New Phuket guide · RU',
        bodyRu: content.title,
        bodyEn: content.title,
        createdAt: FieldValue.serverTimestamp(),
      });
      sent++;
    }
    tx.set(
      cursor,
      page.size === pageSize
        ? { ...last, after: page.docs.at(-1)!.ref.path }
        : next,
    );
    return { more: true, sent };
  });
}

export function startGuideDelivery(db: Firestore | null) {
  if (!db) return;
  const run = (interval: number, name: string, job: () => Promise<void>) => {
    let running = false;
    const tick = async () => {
      if (running) return;
      running = true;
      try {
        await job();
      } catch {
        console.error('[guides] ' + name + ' failed; will retry');
      } finally {
        running = false;
      }
    };
    void tick();
    setInterval(tick, interval).unref();
  };
  if (process.env.GUIDE_DELIVERY_ENABLED === 'true') {
    run(60000, 'inbox', async () => {
      for (let page = 0; page < 30; page++)
        if (!(await deliverGuidePage(db)).more) break;
    });
  }
  if (
    process.env.GUIDE_WATCH_ENABLED === 'true' &&
    !process.env.FIRESTORE_EMULATOR_HOST
  )
    run(3600000, 'official bulletin', async () => {
      await monitorLegalNews(db);
    });
}
