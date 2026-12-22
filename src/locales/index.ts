export const languages = {
  en: 'English',
  ru: 'Русский',
  fr: 'Français',
  de: 'Deutsch',
  th: 'ไทย',
  zh: '简体中文',
};
export type Locale = keyof typeof languages;
export type Catalog = Record<string, string>;
export function language(code?: string | null): Locale | undefined {
  const key = code?.trim().toLowerCase().split(/[-_]/)[0];
  if (key && Object.hasOwn(languages, key)) return key as Locale;
}
export const intlLocale = (locale: Locale) =>
  ({
    ru: 'ru-RU',
    en: 'en-US',
    fr: 'fr-FR',
    de: 'de-DE',
    zh: 'zh-Hans',
    th: 'th-TH-u-ca-gregory',
  })[locale];
const loaders = {
  fr: () => import('./fr.json'),
  de: () => import('./de.json'),
  zh: () => import('./zh.json'),
  th: () => import('./th.json'),
};
export async function dictionary(locale: Locale): Promise<Catalog> {
  if (locale === 'en' || locale === 'ru') return {};
  return (await loaders[locale]()).default as Catalog;
}
export function localText(catalog: Catalog, en: string) {
  if (typeof en !== 'string') return en;
  const key = en.trim();
  return Object.hasOwn(catalog, key) && catalog[key]
    ? en.replace(key, () => catalog[key])
    : en;
}
