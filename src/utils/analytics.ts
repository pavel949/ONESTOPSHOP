import {onboardingProps} from '../domain/onboardingSignals';
import {marketParams} from '../domain/marketHubs'
import {shopFor} from '../domain/storefrontSignals';
import {captureTouch} from '../domain/attribution';
/**
 * Funnel events (docs/PRODUCT_AUDIT.md, section 8). Fire-and-forget: a failed or blocked request
 * never affects the page. Only short, non-personal values are sent; the server drops the rest.
 */
export type AnalyticsName = 'editorial' | 'tab_view' | 'onboarding' | 'search_submit' | 'filter_apply' | 'project_view' | 'contact_click' | 'enquiry_submit'|'partner_submit'|'order_submit';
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
    const params=marketParams(location.pathname,location.search)
    if(params.get('demo')==='1'||params.get('role')==='admin'||params.get('tab')==='consoles')return
    let body: string;
    if (name === 'onboarding') {
      const marker = onboardingProps(props);
      if (!marker) return;
      body = JSON.stringify({name, sessionId: sessionId(), props: marker});
    } else {
      const touch=captureTouch(); const source=touch.split(':')[0].replace(/^-$/,'')
      const origin=source?(['google','instagram','facebook','line','telegram','partner'].includes(source)?source:'other'):'organic'
      const {query,filter,...allowed}=props
      body = JSON.stringify({ name, sessionId: sessionId(), lang, props:{...allowed,storefront:shopFor(params),click:touch.split(':')[3],origin,destination:props.destination||params.get('dest')||'phuket'} });
    }
    // A same-origin beacon can disclose the entire search URL as Referer.
    void fetch('/api/events', { method: 'POST', referrerPolicy:'no-referrer', headers: { 'Content-Type': 'application/json' }, body, keepalive: true }).catch(() => {});
  } catch {
    /* analytics must never break the page */
  }
}
