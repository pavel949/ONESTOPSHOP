import { createHash } from 'node:crypto';
import { FieldValue, type Firestore } from 'firebase-admin/firestore';

export const feedUrl =
  'https://thailand.prd.go.th/en/content/category/json/id/2078';
const relevant =
  /\b(visas?|immigration|tax(es|ation)?|customs|regulations?|regulatory|amendments?|legislat\w+|restrictions?|decrees?|entry rules?|residence|permits?|foreigners?|foreign ownership|land act|laws?|TDAC|legal|polic(y|ies)|property|condominiums?|passports?|bans?|work permits?)\b/i;

export function legislativeItems(feed: unknown) {
  const items = (feed as { items?: unknown })?.items;
  if (!Array.isArray(items) || !items.length || items.length > 200)
    throw Error('Invalid government feed');
  const out = new Map<string, { digest: string; title: string; url: string }>();
  for (const item of items) {
    if (
      typeof item?.url !== 'string' ||
      typeof item.title !== 'string' ||
      typeof item.content_text !== 'string'
    )
      continue;
    const id = item.url.match(
      /^https:\/\/thailand\.prd\.go\.th\/en\/content\/category\/detail\/id\/2078\/iid\/(\d{1,16})$/,
    )?.[1];
    if (!id || !relevant.test(item.title + ' ' + item.content_text)) continue;
    const digest = createHash('sha256')
      .update(JSON.stringify([item.title, item.content_text]))
      .digest('hex');
    out.set(id, { digest, title: item.title.slice(0, 200), url: item.url });
  }
  return out;
}

// No editor-supplied URLs or remote scripts. Alerts are prompts to check the
// primary legal instrument; never treat a news release as a change in law.
export async function monitorLegalNews(
  db: Firestore,
  fetchImpl: typeof fetch = fetch,
) {
  const job = db.doc('guideJobs/legalWatch');
  const state = await job.get();
  if (
    state.exists &&
    state.readTime.toMillis() - state.get('checkedAt').toMillis() < 55 * 60000
  )
    return 0;
  const response = await fetchImpl(feedUrl, {
    redirect: 'error',
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok || !response.body)
    throw Error('Government feed unavailable');
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 1500000) {
      await reader.cancel();
      throw Error('Government feed too large');
    }
    chunks.push(value);
  }
  const items = legislativeItems(
    JSON.parse(Buffer.concat(chunks).toString('utf8')),
  );
  return db.runTransaction(async (tx) => {
    const now = await tx.get(job);
    if (
      now.exists &&
      now.readTime.toMillis() - now.get('checkedAt').toMillis() < 55 * 60000
    )
      return 0;
    const watched = [...items].map(([id, entry]) => ({
      id,
      entry,
      ref: db.doc('guideWatch/' + id),
    }));
    const previous = watched.length
      ? await tx.getAll(...watched.map((i) => i.ref))
      : [];
    const changed = watched.filter(
      ({ entry }, i) => previous[i].get('digest') !== entry.digest,
    );
    const admins =
      now.exists && changed.length
        ? await tx.get(db.collection('admins'))
        : null;
    for (const { ref, entry, id } of changed) {
      tx.set(ref, {
        ...entry,
        status: 'review',
        observedAt: FieldValue.serverTimestamp(),
      });
      for (const admin of admins?.docs ?? []) {
        if (admin.get('active') === false) continue;
        const noteId = 'official_' + id + '_' + entry.digest.slice(0, 16);
        tx.set(db.doc('users/' + admin.id + '/notifications/' + noteId), {
          id: noteId,
          kind: 'guide-watch',
          link: entry.url,
          read: false,
          titleRu: 'Для редакции · проверьте сообщение и первоисточник',
          titleEn: 'Editorial review · check the official bulletin',
          bodyRu: entry.title,
          bodyEn: entry.title,
          createdAt: FieldValue.serverTimestamp(),
        });
      }
    }
    tx.set(job, {
      checkedAt: FieldValue.serverTimestamp(),
      matches: items.size,
    });
    return changed.length;
  });
}
