import type { Firestore } from 'firebase-admin/firestore';
import { doc, getDoc, type Firestore as PublicDb } from 'firebase/firestore/lite';
import { defaultGuides } from '../src/data/guideDefaults';
import { defaultSituations, mergeSituations } from '../src/domain/situations';
import type { LifeContent } from './prerender';

const id = 'situations_phuket';
/** The list an administrator saved, with the texts shipped in the code when the database does not answer. */
export function lifeReader(admin: Firestore | null, db: PublicDb, guides: () => Promise<LifeContent['guides']>): () => Promise<LifeContent> {
  let kept: { at: number; content: LifeContent } | undefined;
  return async () => {
    if (kept && Date.now() - kept.at < 60_000) return kept.content;
    try {
      const [saved, titles] = await Promise.all([
        admin ? admin.collection('platformRegistries').doc(id).get().then((s) => s.data()) : getDoc(doc(db, 'platformRegistries', id)).then((s) => s.data()),
        guides(),
      ]);
      kept = { at: Date.now(), content: { situations: mergeSituations(saved?.payload?.list), guides: titles } };
      return kept.content;
    } catch {
      return kept?.content ?? { situations: defaultSituations, guides: defaultGuides };
    }
  };
}
