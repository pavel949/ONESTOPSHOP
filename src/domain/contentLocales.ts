import { language, type Locale } from '../locales';

export type PublishedContentLocale = Locale;
export const contentLocales = ['en','ru','fr','de','th','zh'] as const satisfies readonly Locale[];

// Publication availability is independent of the interface language.
// Never advertise an untranslated page as a localized edition.
export function resolveContentLocale(requested: string | null | undefined, available: readonly Locale[], fallback: Locale = 'en'): Locale | undefined {
  const locale = language(requested);
  if (locale && available.includes(locale)) return locale;
  if (available.includes(fallback)) return fallback;
  return available[0];
}

export function publishedAlternates<T extends {locale: Locale; status: string; storyId?: string}>(current: T, candidates: readonly T[]): T[] {
  if (current.status !== 'published' || !current.storyId) return [];
  const seen = new Set<Locale>([current.locale]);
  return candidates.filter(candidate => {
    if (candidate.status !== 'published' || candidate.storyId !== current.storyId || seen.has(candidate.locale)) return false;
    seen.add(candidate.locale);
    return true;
  });
}
