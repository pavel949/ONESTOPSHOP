// The Firebase SDK (~170 KB compressed) is not part of the first paint. Modules reachable from
// main.tsx without a dynamic import must reach Firebase only through this file, which holds no
// static SDK import. tests/firebaseBoundary.test.ts enforces this on the built module graph.
// Loading starts on the first call, which App makes right after its first render.
import type * as Firestore from 'firebase/firestore';
import type * as Auth from 'firebase/auth';

export type FirestoreSdk = typeof Firestore;
export type AuthSdk = typeof Auth;
export interface Sdk {
  fs: FirestoreSdk;
  au: AuthSdk;
  db: Firestore.Firestore;
  auth: Auth.Auth;
  googleProvider: Auth.GoogleAuthProvider;
}

let pending: Promise<Sdk> | undefined;
let ready: Sdk | undefined;

export function firebase(): Promise<Sdk> {
  pending ??= Promise.all([import('./firebase'), import('firebase/firestore'), import('firebase/auth')])
    // Getters read the module's live bindings, so a rebound instance (tests) is always current.
    .then(([app, fs, au]) => (ready = {
      fs, au,
      get db() { return app.db; },
      get auth() { return app.auth; },
      get googleProvider() { return app.googleProvider; },
    }))
    .catch(error => {
      pending = undefined; // a failed chunk download (offline, new deploy) may be retried
      throw error;
    });
  return pending;
}

/** Firestore functions only, for code that already holds a Firestore instance. */
export const firestore = (): Promise<FirestoreSdk> => import('firebase/firestore');

/**
 * Synchronous access for code that can only run after the SDK loaded, for example a helper that
 * receives a WriteBatch. Throws instead of silently doing nothing if that assumption breaks.
 */
/** The SDK if it has loaded, for gesture handlers that must not yield before opening a popup. */
export const firebaseIfLoaded = (): Sdk | undefined => ready;

export function loadedFirebase(): Sdk {
  if (!ready) throw Error('Firebase used before load');
  return ready;
}

/** Starts a listener once the SDK is available. The returned function cancels in either state. */
export function live(start: (sdk: Sdk) => (() => void) | void): () => void {
  let stop: (() => void) | void;
  if (ready) { // already loaded: start synchronously, exactly like a direct SDK call
    stop = start(ready);
    return () => { if (stop) stop(); };
  }
  let cancelled = false;
  firebase().then(
    sdk => { if (!cancelled) stop = start(sdk); },
    () => console.error('Firebase unavailable'),
  );
  return () => {
    cancelled = true;
    if (stop) stop();
  };
}
