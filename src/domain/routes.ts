import { VERTICALS, SECONDARY_DESTINATIONS, subPath } from '../config/navigation';

/**
 * Pure mapping between canonical clean paths (/experiences/yachts-fishing) and the
 * app's internal page state. The nav config is the only place paths are declared.
 */
export interface PathState {
  tab: 'stays' | 'investments' | 'experiences' | 'services' | 'situations' | 'relocation';
  /** experience vertical id, or 'all' */
  exp: string;
  /** services filter key, e.g. 'group:auto_rental' or 'All' */
  svc: string;
  /** real-estate sub-section when tab === 'investments' */
  inv: 'new_builds' | 'resale' | 'developers' | null;
  /** rentals term when tab === 'stays' */
  reMode: 'all' | 'rent_short' | 'rent_long' | null;
}

const BASE: PathState = { tab: 'stays', exp: 'all', svc: 'All', inv: null, reMode: null };

export function normalizePath(pathname: string): string {
  const p = (pathname || '/').replace(/\/+$/, '').toLowerCase();
  return p === '' ? '/' : p;
}

/** Path -> state, or null when the path is not a known marketplace page. */
export function pathToState(pathname: string): PathState | null {
  const p = normalizePath(pathname);
  for (const sec of SECONDARY_DESTINATIONS) {
    if (p === sec.path) return { ...BASE, tab: sec.id as PathState['tab'] };
  }
  for (const v of VERTICALS) {
    if (p === v.path) return { ...BASE, tab: v.legacyTab };
    for (const c of v.children) {
      if (p !== subPath(v, c)) continue;
      if (v.id === 'experiences') return { ...BASE, tab: 'experiences', exp: c.verticalIds?.[0] ?? 'all' };
      if (v.id === 'services') {
        const grp = c.serviceGroups?.[0];
        return { ...BASE, tab: 'services', svc: grp ? `group:${grp}` : c.verticalIds?.[0] ? `vertical:${c.verticalIds[0]}` : 'All' };
      }
    }
  }
  return null;
}

/** State -> canonical path, or null when the state has no clean path (home, consoles, project pages…). */
export function stateToPath(s: Partial<PathState> & { tab: string }): string | null {
  const sec = SECONDARY_DESTINATIONS.find((d) => d.id === s.tab);
  if (sec) return sec.path;
  const v = VERTICALS.find((x) => x.legacyTab === s.tab);
  if (!v) return null;
  if (v.id === 'experiences' && s.exp && s.exp !== 'all') {
    const c = v.children.find((x) => x.verticalIds?.includes(s.exp as string));
    return c ? subPath(v, c) : v.path;
  }
  if (v.id === 'services' && s.svc && s.svc !== 'All') {
    const c = v.children.find(
      (x) => x.serviceGroups?.some((g) => `group:${g}` === s.svc) || x.verticalIds?.some((id) => `vertical:${id}` === s.svc)
    );
    return c ? subPath(v, c) : v.path;
  }
  return v.path;
}

/** Old `?tab=…&exp=…` URLs -> canonical path (used for redirects/prerender). */
export function legacyQueryToPath(q: { tab?: string | null; exp?: string | null; svc?: string | null }): string | null {
  const tab = q.tab === 'charters' ? 'experiences' : q.tab;
  if (!tab) return null;
  const svc = q.svc === 'group:business' ? 'group:legal_tax' : q.svc || 'All';
  return stateToPath({ tab: tab as PathState['tab'], exp: q.exp || 'all', svc });
}
