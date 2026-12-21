import {aboutCopy, aboutHref, aboutPaths, type AboutId, type AboutLang} from './about';
import {aboutSchema} from './aboutSchema';
import type {Locale} from '../locales';

const schemaId = 'myuno-information-schema';

// The address keeps the visitor's UI locale and campaign attribution. Search engines
// see only published editorial languages, never alternate URLs for fallback content.
export function syncAboutHead(id: AboutId, lang: AboutLang, locale: Locale) {
  const address = new URL(location.href);
  for (const key of [...address.searchParams.keys()]) {
    if (!/^(utm_.+|ref|gclid|fbclid|msclkid|ttclid|lang)$/i.test(key)) address.searchParams.delete(key);
  }
  address.pathname = aboutPaths[id];
  address.searchParams.set('lang', locale);
  const pageKey = 'about|' + id;
  history.replaceState({...history.state, pageKey, destination:'phuket'}, '', address);

  const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]')!;
  const origin = new URL(canonical.href).origin;
  const url = origin + aboutHref(id,lang);
  canonical.href = url;
  const {title,description} = aboutCopy[lang][id];
  document.title = title;
  const fields = {description, 'og:title':title, 'og:description':description, 'og:url':url,
    'og:type':id === 'founder' ? 'profile' : 'website', 'twitter:title':title, 'twitter:description':description};
  for (const [name,value] of Object.entries(fields)) {
    document.querySelector<HTMLMetaElement>(`meta[name="${name}"],meta[property="${name}"]`)?.setAttribute('content',value);
  }
  document.querySelectorAll('link[rel="alternate"][hreflang]').forEach(el=>el.remove());
  for (const language of Object.keys(aboutCopy) as AboutLang[]) {
    const link = document.createElement('link');
    link.rel = 'alternate';
    link.hreflang = language;
    link.href = origin + aboutHref(id, language);
    document.head.append(link);
  }
  // Vite-only previews start from the generic WebSite script. Replace it
  // with this page's single graph and restore a WebSite on exit.
  document.head.querySelector('script[type="application/ld+json"]:not([id])')?.remove();
  const graph = document.getElementById(schemaId) || document.createElement('script');
  graph.id = schemaId;
  graph.setAttribute('type','application/ld+json');
  graph.textContent = JSON.stringify(aboutSchema(id,lang,origin));
  if (!graph.isConnected) document.head.append(graph);
  return pageKey;
}

export function leaveAbout() {
  const graph = document.getElementById(schemaId);
  if (graph) {
    graph.removeAttribute('id');
    graph.textContent = JSON.stringify({'@context':'https://schema.org','@type':'WebSite',name:'myUNO'});
  }
  document.querySelector('meta[property="og:type"]')?.setAttribute('content','website');
}
