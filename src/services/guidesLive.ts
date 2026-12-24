import { useSyncExternalStore } from 'react';
import { live } from '../firebaseLazy';
import { defaultGuides } from '../data/guideDefaults';
import { mergeGuides } from '../domain/guideBook';
import type { Guide } from '../domain/guides';

// One listener for the whole page: library, magazine cards, situations and the console
// read the same rows, so a published edit appears everywhere at once.
type State = { rows: Guide[]; offline: boolean; ready: boolean };
let state: State = { rows: defaultGuides, offline: false, ready: false };
const readers = new Set<() => void>();
let stop: (() => void) | undefined;
const set = (next: State) => {
  state = next;
  readers.forEach((notify) => notify());
};
function subscribe(notify: () => void) {
  readers.add(notify);
  stop ??= live(({ fs, db }) =>
    fs.onSnapshot(
      fs.collection(db, 'guideBooks/phuket/published'),
      { includeMetadataChanges: true },
      (snapshot) => {
        if (snapshot.metadata.hasPendingWrites) return;
        set({
          rows: mergeGuides(defaultGuides, snapshot.docs.map((d) => ({ id: d.id, data: d.data() }))),
          offline: snapshot.metadata.fromCache,
          ready: true,
        });
      },
      () => set({ ...state, offline: true }),
    ));
  return () => {
    readers.delete(notify);
    if (!readers.size) {
      stop?.();
      stop = undefined;
    }
  };
}
const read = () => state;
export const useGuides = () => useSyncExternalStore(subscribe, read, read);
