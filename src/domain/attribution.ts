// Public campaign codes are hints. Never use these to route funds or set a fee.
export const touchPattern =
  /^[a-z0-9_-]{1,32}:[a-z0-9_-]{1,48}:[a-z0-9_-]{1,40}:[a-f0-9]{32}$/;
let current = '';
export function captureTouch() {
  if (typeof window === 'undefined') return '';
  if (current) return current;
  try {
    const q = new URLSearchParams(location.search);
    const code = (k: string, n: number) => {
      const v = q.get(k)?.toLowerCase() || '';
      return v.length <= n && /^[a-z0-9_-]+$/.test(v) ? v : '-';
    };
    const parts = [
      code('utm_source', 32),
      code('utm_campaign', 48),
      code('ref', 40),
    ];
    const previous = sessionStorage.getItem('oss_touch82') || '';
    const prefix = parts.join(':') + ':';
    if (
      touchPattern.test(previous) &&
      (parts.every((x) => x === '-') || previous.startsWith(prefix))
    )
      return (current = previous);
    current = prefix + crypto.randomUUID().replaceAll('-', '');
    sessionStorage.setItem('oss_touch82', current);
  } catch {}
  return current;
}
export function attribution() {
  const touch = captureTouch();
  return touch ? { touch } : {};
}
