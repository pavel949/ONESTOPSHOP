/**
 * Funnel events (docs/PRODUCT_AUDIT.md, section 8). Fire-and-forget: a failed or blocked request
 * never affects the page. Only short, non-personal values are sent; the server drops the rest.
 */
export type AnalyticsName = 'tab_view' | 'search_submit' | 'filter_apply' | 'project_view' | 'contact_click' | 'enquiry_submit';
export type AnalyticsProps = Partial<Record<'tab' | 'query' | 'results' | 'filter' | 'value' | 'project' | 'channel' | 'kind' | 'destination', string | number | boolean>>;

const KEY = 'osa_sid';
let memorySession = '';

function sessionId(): string {
  try {
    const stored = window.sessionStorage.getItem(KEY);
    if (stored) return stored;
    const fresh = `s${Math.random().toString(36).slice(2, 12)}${Date.now().toString(36)}`;
    window.sessionStorage.setItem(KEY, fresh);
    return fresh;
  } catch {
    memorySession ||= `m${Math.random().toString(36).slice(2, 14)}`;
    return memorySession;
  }
}

export function track(name: AnalyticsName, props: AnalyticsProps = {}): void {
  if (typeof window === 'undefined') return;
  try {
    const lang = document.documentElement.lang === 'en' ? 'en' : 'ru';
    const body = JSON.stringify({ name, sessionId: sessionId(), lang, props });
    const blob = new Blob([body], { type: 'application/json' });
    if (navigator.sendBeacon && navigator.sendBeacon('/api/events', blob)) return;
    void fetch('/api/events', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {});
  } catch {
    /* analytics must never break the page */
  }
}
