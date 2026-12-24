import { useSyncExternalStore } from 'react';
import { live, type Sdk } from '../firebaseLazy';
import { defaultSituations, mergeSituations, type Situation } from '../domain/situations';

export const situationsId = 'situations_phuket';
export const situationsRef = ({ fs, db }: Sdk) => fs.doc(db, 'platformRegistries', situationsId);
type State = { rows: Situation[]; ready: boolean; saved?: unknown };
let state: State = { rows: defaultSituations, ready: false };
const readers = new Set<() => void>();
let stop: (() => void) | undefined;
function subscribe(notify: () => void) {
  readers.add(notify);
  stop ??= live((sdk) =>
    sdk.fs.onSnapshot(
      situationsRef(sdk),
      (snap) => {
        const saved = snap.data()?.payload?.list;
        state = { rows: mergeSituations(saved), ready: true, saved };
        readers.forEach((n) => n());
      },
      () => {},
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
export const useSituations = () => useSyncExternalStore(subscribe, read, read);
