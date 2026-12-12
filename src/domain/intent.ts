// Retain only opaque IDs and hashes. Reuse pending IDs after an interrupted write.
export async function fingerprint(value: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, '0')).join('');
}

const memory = new Map<string, string>();
export function operation(key: string) {
  const storageKey = 'osa:pending:' + key;
  let saved = memory.get(storageKey);
  try { saved = sessionStorage.getItem(storageKey) ?? saved; } catch { /* private mode */ }
  const [previous, expiry] = saved?.split(':') ?? [];
  const id = previous && Number(expiry) > Date.now() ? previous : crypto.randomUUID();
  function store(ms: number) {
    const value = id + ':' + (Date.now() + ms);
    memory.set(storageKey, value);
    try { sessionStorage.setItem(storageKey, value); } catch { /* in-memory fallback */ }
  }
  store(24 * 60 * 60 * 1000);
  return { id, complete: () => store(60_000) };
}
