import type { Guide } from './guides';

// Firestore keeps one document per language: <id> is Russian, <id>_en is English.
// The published access rules already allow both, so an English edition needs no rules release.
export const englishId = (id: string) => id + '_en';
export const isEnglishId = (id: string) => id.endsWith('_en');

type Entry = { id: string; data: Record<string, any> | undefined };
const ms = (value: any): number => (typeof value?.toMillis === 'function' ? value.toMillis() : NaN);
const words = (value: unknown) => (typeof value === 'string' ? value : '');

export function storedGuide(id: string, data: Record<string, any> | undefined): Guide | undefined {
  const content = data?.content;
  if (!data || data.hidden || !words(content?.title).trim() || !words(content?.body).trim()) return;
  return {
    id,
    title: content.title,
    body: content.body,
    topic: words(content.topic),
    kind: words(content.kind),
    area: words(content.area),
    review: words(content.review),
    image: words(content.image),
    source: words(content.source),
    video: words(content.video),
    services: words(content.services),
    updated: ms(data.updated) || 0,
    published: ms(data.published) || 0,
  };
}

/** Built-in guides, overlaid with what the team published. A withdrawn guide stays hidden. */
export function mergeGuides(base: Guide[], entries: Entry[]): Guide[] {
  const all = new Map(base.map((g) => [g.id, g]));
  const english = new Map(entries.filter((e) => isEnglishId(e.id)).map((e) => [e.id, e.data]));
  for (const { id, data } of entries) {
    if (isEnglishId(id) || id === 'all' || !data) continue;
    const next = storedGuide(id, data);
    if (!next || !next.updated || !next.published) {
      all.delete(id);
      continue;
    }
    const twin = english.get(englishId(id));
    const en = twin ? storedGuide(id, twin) : all.get(id)?.en;
    all.set(id, { ...next, ...(en ? { en: { title: en.title, body: en.body } } : {}) });
  }
  return [...all.values()];
}

export function draftGuides(entries: Entry[]): Guide[] {
  return entries
    .filter((e) => !isEnglishId(e.id))
    .flatMap((e) => {
      const guide = storedGuide(e.id, e.data);
      const en = storedGuide(e.id, entries.find((x) => x.id === englishId(e.id))?.data);
      return guide ? [{ ...guide, ...(en ? { en: { title: en.title, body: en.body } } : {}) }] : [];
    });
}
