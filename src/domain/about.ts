import { type Locale } from '../locales';
import { resolveContentLocale } from './contentLocales';
import { aboutCopy, type AboutLang } from './aboutCopy';
export { aboutCopy, type AboutLang };

export const aboutPaths = {
  about:'/about', how:'/how-it-works', team:'/about/team',
  founder:'/about/pavel-ignatev', trust:'/about/trust',
  terms:'/legal/terms', privacy:'/legal/privacy', company:'/legal/company',
} as const;
export type AboutId = keyof typeof aboutPaths;
export const linkedIn = 'https://www.linkedin.com/in/pavelignatiev/';
export const aboutLinks: AboutId[] = ['about','how','team','trust'];
export const legalLinks = ['terms','privacy','company'] as const satisfies readonly AboutId[];
export const isLegal = (id: AboutId) => (legalLinks as readonly AboutId[]).includes(id);
// Only published language editions may be selected; add new editions to aboutCopy first.
export const aboutLanguage = (locale?: string|null): AboutLang =>
  (resolveContentLocale(locale, Object.keys(aboutCopy) as AboutLang[]) ?? 'en') as AboutLang;
export const aboutHref = (id: AboutId, locale: Locale) => aboutPaths[id] + '?lang=' + locale;

export function aboutRoute(pathname: string): AboutId | undefined {
  const path = pathname.replace(/\/$/, '');
  return (Object.keys(aboutPaths) as AboutId[]).find(id=>aboutPaths[id]===path);
}

export function teamAnchor(path: string) {
  switch (path.replace(/\/$/, '')) {
    case '/about/olga-ignateva': return '#olga';
    case '/about/reyaa': return '#resort';
  }
}

// Static preview servers may serve the SPA for these two historical profile paths.
export function normalizeTeamUrl() {
  const url = new URL(location.href);
  const anchor = teamAnchor(url.pathname);
  if (anchor) {
    url.pathname = aboutPaths.team;
    url.hash = anchor;
    history.replaceState(history.state,'',url);
  }
}
