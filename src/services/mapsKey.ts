import { useEffect, useState } from 'react';

/**
 * Google Maps browser key. Build-time VITE_GOOGLE_MAPS_API_KEY wins; otherwise the
 * server hands out GOOGLE_MAPS_API_KEY at runtime (AI Studio injects secrets into the
 * server only). It is a referrer-restricted browser key, not a secret.
 */
const BUILD_KEY = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';
let runtimeKey: Promise<string> | null = null;

function fetchRuntimeKey(): Promise<string> {
  if (!runtimeKey) {
    runtimeKey = fetch('/api/public-config')
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((cfg: { mapsApiKey?: string }) => cfg.mapsApiKey || '')
      .catch(() => { runtimeKey = null; return ''; });
  }
  return runtimeKey;
}

export function useMapsApiKey(): string {
  const [key, setKey] = useState(BUILD_KEY);
  useEffect(() => {
    if (BUILD_KEY) return;
    let alive = true;
    fetchRuntimeKey().then((k) => alive && k && setKey(k));
    return () => {
      alive = false;
    };
  }, []);
  return key;
}
