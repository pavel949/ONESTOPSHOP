import { useEffect, useSyncExternalStore } from 'react';
import { applySiteEdits } from '../domain/siteCards';
import { applyOfferEdits, type OfferEdit } from '../domain/offerEdits';
import { trips, setShownTrips } from '../data/phuketTrips';
import { phuketServices, setShownServices } from '../data/phuketServices';

// Applies admin edits to the bundled cards. The last edits are cached so returning
// visitors never see a stale price flash; the server copy then replaces them.
const cacheKey = 'myuno.offerEdits.v1';
let version = 0;
let loaded = false;
const listeners = new Set<() => void>();

function apply(edits: Record<string, OfferEdit>) {
  setShownTrips(applyOfferEdits(trips, edits));
  setShownServices(applyOfferEdits(phuketServices, edits));
  applySiteEdits(edits);
  version++;
  listeners.forEach((l) => l());
}

try {
  const cached = typeof localStorage !== 'undefined' && localStorage.getItem(cacheKey);
  if (cached) apply(JSON.parse(cached));
} catch {
  /* bundled defaults */
}

export function refreshOfferEdits() {
  loaded = true;
  return import('./firestoreService')
    .then((m) => m.fetchOfferEdits())
    .then((edits) => {
      apply(edits);
      try {
        localStorage.setItem(cacheKey, JSON.stringify(edits));
      } catch {
        /* private mode */
      }
      return edits;
    })
    .catch(() => undefined);
}

/** Re-renders the caller when edits arrive; loads them once per page. */
export function useOfferEdits() {
  const v = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => version,
    () => 0,
  );
  useEffect(() => {
    if (!loaded) void refreshOfferEdits();
  }, []);
  return v;
}
