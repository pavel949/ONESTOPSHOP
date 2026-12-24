import { useEffect, useMemo, useState, useCallback, type ReactNode } from 'react';
import { live, type Sdk } from '../firebaseLazy';
import { LanguageContext, useLanguage } from '../i18n';
import { localText, type Locale, type Catalog } from '../locales';

// Edits made in the console, one document per language. Russian edits are keyed by the Russian text,
// every other language by the English one.
export const textRef = ({ fs, db }: Sdk, code: Locale) => fs.doc(db, 'platformRegistries', 'ui_' + code);
const cacheKey = (code: Locale) => 'myuno_ui_' + code;
function remembered(code: Locale): Catalog {
  try {
    const saved = JSON.parse(localStorage.getItem(cacheKey(code)) || '{}');
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
  } catch {
    return {};
  }
}
export function useEdits(code: Locale) {
  const [snapshot, update] = useState<{ code: Locale; values: Catalog; ready: boolean; error?: boolean }>(() => ({ code, values: remembered(code), ready: false }));
  useEffect(() => {
    // The last known edits paint first, so a returning guest does not see the old wording flash.
    update({ code, values: remembered(code), ready: false });
    return live((sdk) =>
      sdk.fs.onSnapshot(
        textRef(sdk, code),
        (s) => {
          const values: Catalog = s.data()?.payload?.copy ?? {};
          update({ code, values, ready: true });
          try {
            localStorage.setItem(cacheKey(code), JSON.stringify(values));
          } catch {
            // Storage may be disabled or full. The edits still apply to this page.
          }
        },
        () => update((now) => ({ code, values: now?.code === code ? now.values : {}, ready: false, error: true })),
      ));
  }, [code]);
  return snapshot.code === code ? snapshot : undefined;
}

export function TranslationProvider({ children }: { children: ReactNode }) {
  const source = useLanguage();
  // `t` changes only when a wording does: screens reload prices and dates when it changes.
  const saved = JSON.stringify(useEdits(source.locale)?.values ?? {});
  const edits = useMemo<Catalog>(() => JSON.parse(saved), [saved]);
  const t = useCallback(
    (ru: string, en: string) => {
      const key = source.locale === 'ru' ? ru : en;
      if (typeof key === 'string' && typeof edits[key.trim()] === 'string') return localText(edits, key);
      return source.t(ru, en);
    },
    [source.t, source.locale, edits],
  );
  return <LanguageContext.Provider value={{ ...source, t }}>{children}</LanguageContext.Provider>;
}
