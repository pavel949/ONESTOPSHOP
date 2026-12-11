/**
 * Fetching a developer's sheet by link. Only Google Sheets and Drive links are accepted, only https,
 * and every redirect is re-checked against the same host list, so this can never be pointed at an
 * internal address. The sheet must be shared as "anyone with the link".
 */

export type ImportSourceKind = 'sheet' | 'drive';

export interface ResolvedImportUrl {
  kind: ImportSourceKind;
  /** The download URL the server should fetch. */
  url: string;
}

const ID = /^[a-zA-Z0-9_-]{10,120}$/;

export function resolveImportUrl(raw: string): ResolvedImportUrl | null {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return null;
  if (u.hostname === 'docs.google.com') {
    const m = u.pathname.match(/^\/spreadsheets\/d\/([^/]+)/);
    if (!m || !ID.test(m[1])) return null;
    const gid = u.searchParams.get('gid') || (u.hash.match(/gid=(\d{1,12})/)?.[1] ?? '');
    const q = new URLSearchParams({ format: 'csv' });
    if (/^\d{1,12}$/.test(gid)) q.set('gid', gid);
    return { kind: 'sheet', url: `https://docs.google.com/spreadsheets/d/${m[1]}/export?${q}` };
  }
  if (u.hostname === 'drive.google.com') {
    const m = u.pathname.match(/^\/file\/d\/([^/]+)/);
    const id = m?.[1] ?? u.searchParams.get('id') ?? '';
    if (!ID.test(id)) return null;
    return { kind: 'drive', url: `https://drive.google.com/uc?export=download&id=${id}` };
  }
  return null;
}

/** Hosts a redirect may land on. */
export function isAllowedImportHost(hostname: string): boolean {
  return (
    hostname === 'docs.google.com' ||
    hostname === 'drive.google.com' ||
    hostname === 'drive.usercontent.google.com' ||
    /^[a-z0-9-]+\.googleusercontent\.com$/.test(hostname)
  );
}

export const IMPORT_MAX_BYTES = 5 * 1024 * 1024;

export interface FetchedImport {
  kind: ImportSourceKind;
  contentType: string;
  body: Buffer;
}

export async function fetchImportSource(
  raw: string,
  fetchImpl: typeof fetch = fetch
): Promise<FetchedImport> {
  const resolved = resolveImportUrl(raw);
  if (!resolved) throw new ImportFetchError('bad_link', 400);
  let url = resolved.url;
  for (let hop = 0; hop < 4; hop++) {
    const target = new URL(url);
    if (target.protocol !== 'https:' || !isAllowedImportHost(target.hostname)) {
      throw new ImportFetchError('bad_redirect', 400);
    }
    const res = await fetchImpl(url, { redirect: 'manual', signal: AbortSignal.timeout(15_000) });
    if (res.status >= 300 && res.status < 400) {
      const next = res.headers.get('location');
      if (!next) throw new ImportFetchError('bad_redirect', 502);
      url = new URL(next, url).toString();
      continue;
    }
    if (res.status === 401 || res.status === 403 || res.status === 404) throw new ImportFetchError('not_shared', 422);
    if (!res.ok) throw new ImportFetchError('upstream', 502);
    const contentType = res.headers.get('content-type') || '';
    // Google answers a private sheet with a sign-in HTML page and status 200.
    if (/text\/html/i.test(contentType)) throw new ImportFetchError('not_shared', 422);
    const declared = Number(res.headers.get('content-length') || 0);
    if (declared > IMPORT_MAX_BYTES) throw new ImportFetchError('too_large', 413);
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length > IMPORT_MAX_BYTES) throw new ImportFetchError('too_large', 413);
    return { kind: resolved.kind, contentType, body: buf };
  }
  throw new ImportFetchError('too_many_redirects', 502);
}

export class ImportFetchError extends Error {
  constructor(public code: string, public status: number) {
    super(code);
  }
}
