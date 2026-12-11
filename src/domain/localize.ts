import type { AppLang } from '../i18n';

/** The Russian text when the interface is Russian and the entry has one, otherwise the original. */
export function pickText(lang: AppLang, original: string, ru?: string | null): string {
  return lang === 'ru' && ru && ru.trim() ? ru : original;
}

export function pickList(lang: AppLang, original: string[], ru?: string[] | null): string[] {
  return lang === 'ru' && ru && ru.length ? ru : original;
}

const CYRILLIC = /[Ѐ-ӿ]/;

/** True when a Russian-language reader would see English: no Russian field and the original has no Cyrillic. */
export function lacksRussian(original: string, ru?: string | null): boolean {
  return !(ru && ru.trim()) && !CYRILLIC.test(original || '');
}
