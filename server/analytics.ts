import {onboardingProps} from '../src/domain/onboardingSignals';
import {shopLabel} from '../src/domain/storefrontSignals';
import type { Express, RequestHandler } from 'express';

/** The funnel events the product measures (docs/PRODUCT_AUDIT.md, section 8). Anything else is dropped. */
const EVENT_NAMES = [
  'web_vital', 'onboarding', 'editorial', 'tab_view', 'search_submit', 'filter_apply', 'project_view', 'contact_click', 'enquiry_submit','partner_submit','order_submit',
] as const;
type EventName = (typeof EVENT_NAMES)[number];

export interface AnalyticsEvent {
  name: EventName;
  sessionId?: string;
  lang?: 'ru' | 'en';
  props: Record<string, string | number | boolean>;
}

const ALLOWED_PROPS = new Set(['storefront','tab', 'query', 'results', 'filter', 'value', 'project', 'channel', 'kind', 'destination','origin','click']);
const SESSION = /^[A-Za-z0-9_-]{8,64}$/;

function cleanString(value: string): string {
  return value.replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, 80);
}

/** Keeps free text out of the record when it looks like contact details. */
function looksPersonal(value: string): boolean {
  return /@/.test(value) || (value.match(/\d/g) || []).length >= 7;
}

/** Validates a client-sent event. Returns null for anything that is not a known event with a plain session id. */
export function sanitizeEvent(body: unknown): AnalyticsEvent | null {
  if (!body || typeof body !== 'object') return null;
  const raw = body as Record<string, unknown>;
  if (typeof raw.name !== 'string' || !(EVENT_NAMES as readonly string[]).includes(raw.name)) return null;
  if (raw.name === 'web_vital') {
    const {kind, value, viewport} = (raw.props ?? {}) as Record<string, unknown>;
    if (kind !== 'LCP' && kind !== 'INP' && kind !== 'CLS') return null;
    if (viewport !== 'narrow' && viewport !== 'wide') return null;
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) return null;
    return {name:raw.name, props:{kind, value, viewport}};
  }
  if (typeof raw.sessionId !== 'string' || !SESSION.test(raw.sessionId)) return null;
  if (raw.name === 'editorial') {
    const {kind, destination, project, click} = (raw.props ?? {}) as Record<string,unknown>;
    if (typeof kind!=='string' || !['edition','read','save','market','supply','map'].includes(kind) ||
        (destination!=='phuket' && destination!=='bali')) return null;
    const props: AnalyticsEvent['props']={kind,destination};
    if (typeof project==='string' && /^[a-f0-9-]{20,64}$/i.test(project)) props.project=project;
    if (typeof click==='string' && /^[a-f0-9]{32}$/.test(click)) props.click=click;
    return {name:raw.name,sessionId:raw.sessionId,props};
  }
  if (raw.name === 'onboarding') {
    const props = onboardingProps((raw.props ?? {}) as Record<string, unknown>);
    return props ? {name: raw.name, sessionId: raw.sessionId, props} : null;
  }
  const props: AnalyticsEvent['props'] = {};
  if (raw.props && typeof raw.props === 'object') {
    for (const [key, value] of Object.entries(raw.props as Record<string, unknown>)) {
      if (!ALLOWED_PROPS.has(key)) continue;
      if(key==='storefront'&&(typeof value!=='string'||!shopLabel(value)))continue;
      if(key==="click"&&typeof value==="string"&&/^[a-f0-9]{32}$/.test(value)){props.click=value;continue}
      if(key==='click')continue;
      if(key==='origin'&&!['google','instagram','facebook','line','telegram','partner','organic','other'].includes(String(value))) continue;
      if (typeof value === 'number' && Number.isFinite(value)) props[key] = value;
      else if (typeof value === 'boolean') props[key] = value;
      else if (typeof value === 'string') {
        const clean = cleanString(value);
        if (clean && !looksPersonal(clean)) props[key] = clean;
      }
    }
  }
  return { name: raw.name as EventName, sessionId: raw.sessionId, lang: raw.lang === 'en' ? 'en' : 'ru', props };
}

export function registerAnalyticsRoutes(
  app: Express,
  store: (event: AnalyticsEvent) => Promise<boolean>,
  limiter: RequestHandler
): void {
  app.post('/api/events', limiter, async (req, res) => {
    const event = sanitizeEvent(req.body);
    if (!event) {
      res.status(400).json({ ok: false });
      return;
    }
    let stored = false;
    try {
      delete event.props.query
      delete event.props.filter
      stored = await store(event);
    } catch {
      stored = false;
    }
    // Without a database the event still reaches the server log, so the funnel can be read from there.
    if (!stored) console.info(JSON.stringify({ analytics: event.name, lang: event.lang }));
    res.status(204).end();
  });
}
