/** Browsers word a missing code file differently: Chrome, Firefox, Safari, then Vite's stylesheet preload. */
const missingFile = /dynamically imported module|importing a module script failed|unable to preload css/i;
const key = 'oss_version_reload';

export function isModuleFetchError(error: unknown): boolean {
  return missingFile.test(error instanceof Error ? error.message : '');
}

/** Appends a retry query param so Chromium does not serve a cached negative ESM module result in dev mode. */
export function devRetryUrl(specifier: string, attempt: number): string {
  const sep = specifier.includes('?') ? '&' : '?';
  return `${specifier}${sep}retry=${attempt}`;
}

/**
 * Retries transient dynamic-import fetch errors (common when a dev proxy restarts or drops a module request)
 * before surfacing the error to ErrorBoundary.
 */
export async function retryImport<T>(
  load: () => Promise<T>,
  options: {
    retries?: number;
    delayMs?: number;
    retryLoad?: (attempt: number) => Promise<T>;
  } = {},
): Promise<T> {
  const retries = options.retries ?? 2;
  const delayMs = options.delayMs ?? 350;
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await (attempt > 0 && options.retryLoad ? options.retryLoad(attempt) : load());
    } catch (error) {
      lastError = error;
      if (!isModuleFetchError(error) || attempt >= retries) {
        throw error;
      }
      if (delayMs > 0) {
        await new Promise(resolve => setTimeout(resolve, delayMs * (attempt + 1)));
      }
    }
  }
  throw lastError;
}

/**
 * A tab left open across a release asks for code files that no longer exist.
 * Loading the page again gets the new version. Once a minute at most, so a file that is really broken cannot loop.
 */
export function shouldLoadNewVersion(error: unknown, online: boolean, store: () => Pick<Storage, 'getItem' | 'setItem'>, now = Date.now()): boolean {
  if (!online || !isModuleFetchError(error)) return false;
  try {
    const memory = store();
    if (now - Number(memory.getItem(key) ?? 0) < 60_000) return false;
    memory.setItem(key, String(now));
    return true;
  } catch {
    return false; // without storage a loop could not be stopped
  }
}
