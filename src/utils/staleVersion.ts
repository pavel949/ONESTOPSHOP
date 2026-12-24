/** Browsers word a missing code file differently: Chrome, Firefox, Safari, then Vite's stylesheet preload. */
const missingFile = /dynamically imported module|importing a module script failed|unable to preload css/i;
const key = 'oss_version_reload';

/**
 * A tab left open across a release asks for code files that no longer exist.
 * Loading the page again gets the new version. Once a minute at most, so a file that is really broken cannot loop.
 */
export function shouldLoadNewVersion(error: unknown, online: boolean, store: () => Pick<Storage, 'getItem' | 'setItem'>, now = Date.now()): boolean {
  if (!online || !missingFile.test(error instanceof Error ? error.message : '')) return false;
  try {
    const memory = store();
    if (now - Number(memory.getItem(key) ?? 0) < 60_000) return false;
    memory.setItem(key, String(now));
    return true;
  } catch {
    return false; // without storage a loop could not be stopped
  }
}
