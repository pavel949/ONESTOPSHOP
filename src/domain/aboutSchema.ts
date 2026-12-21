import { company } from './company';
import { aboutCopy, aboutHref, aboutPaths, linkedIn, type AboutId, type AboutLang } from './about';

// Stable entity IDs across both editions. Page URLs identify the language being read.
export function aboutSchema(page: AboutId, lang: AboutLang, origin: string) {
  const copy = aboutCopy[lang];
  const { title, description } = copy[page];
  const url = origin + aboutHref(page, lang);
  const website = origin + '/#website';
  const organization = origin + '/#organization';
  const founder = origin + aboutPaths.founder + '#person';
  const founderName = (locale: AboutLang) => aboutCopy[locale].team.people.find(p => p.id === 'pavel')!.name;
  const hasFounder = page === 'about' || page === 'team' || page === 'founder';
  const parents: AboutId[] = page === 'founder' ? ['about', 'team']
    : page === 'team' || page === 'trust' ? ['about'] : [];
  const trail = [
    { name: copy.links.home, item: origin + '/?lang=' + lang },
    ...[...parents, page].map(id => ({ name: copy[id].label, item: origin + aboutHref(id, lang) })),
  ];
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization', '@id': organization, name: 'myUNO', legalName: company.legalName, url: origin + '/', logo: origin + '/myuno.svg',
        ...(page === 'company' && {
          identifier: company.registration, foundingDate: company.registered, email: company.email, telephone: company.phone,
          address: { '@type': 'PostalAddress', streetAddress: 'Plaza Del Mar, Pasak–Kok Tanod Road', addressLocality: 'Cherngtalay, Thalang', addressRegion: 'Phuket', addressCountry: 'TH' },
        }),
        ...(hasFounder && { founder: { '@id': founder } }),
      },
      {
        '@type': 'WebSite', '@id': website, name: 'myUNO', url: origin + '/',
        publisher: { '@id': organization },
      },
      {
        '@type': page === 'founder' ? 'ProfilePage' : page === 'about' || page === 'team' ? 'AboutPage' : 'WebPage',
        '@id': url + '#page', url, name: title, description, inLanguage: lang,
        isPartOf: { '@id': website }, publisher: { '@id': organization },
        breadcrumb: { '@id': url + '#breadcrumbs' },
        ...(page === 'founder' && { mainEntity: { '@id': founder } }),
        ...((page === 'about' || page === 'company') && { mainEntity: { '@id': organization } }),
      },
      {
        '@type': 'BreadcrumbList', '@id': url + '#breadcrumbs',
        itemListElement: trail.map((crumb, i) => ({ '@type': 'ListItem', position: i + 1, ...crumb })),
      },
      ...(hasFounder ? [{
        '@type': 'Person', '@id': founder, name: founderName(lang),
        alternateName: founderName(lang === 'ru' ? 'en' : 'ru'),
        url: origin + aboutHref('founder', lang),
        ...(page !== 'about' && { sameAs: [linkedIn] }),
      }] : []),
    ],
  };
}
