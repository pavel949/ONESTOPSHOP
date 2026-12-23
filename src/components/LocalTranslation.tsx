import { useState } from 'react';
import { useLanguage } from '../i18n';
import { readsAs } from '../domain/textLanguage';

// On-device APIs only. Never send messages, evidence or listings to a translation endpoint.
type TranslatorAPI = {
  create(options: {
    sourceLanguage: string;
    targetLanguage: string;
  }): Promise<{
    translate: (text: string) => Promise<string>;
    destroy: () => void;
  }>;
};
type DetectorAPI = {
  create(): Promise<{
    detect: (
      text: string,
    ) => Promise<{ detectedLanguage: string; confidence: number }[]>;
    destroy: () => void;
  }>;
};
export function LocalTranslation({ text }: { text?: string }) {
  const { locale, t } = useLanguage();
  const [result, set] = useState<{
    source: string;
    target: string;
    value: string;
    pending?: boolean;
    failed?: boolean;
  }>();
  const api = globalThis as typeof globalThis & {
    Translator?: TranslatorAPI;
    LanguageDetector?: DetectorAPI;
  };
  if (!text?.trim() || !api.Translator || readsAs(text, locale)) return null;
  const current =
    result?.source === text && result.target === locale ? result : null;
  async function translate() {
    if (current?.value) {
      set(undefined);
      return;
    }
    const input = text!,
      base = { source: input, target: locale, value: '' };
    set({ ...base, pending: true });
    try {
      let language = /[а-яё]/i.test(input)
        ? 'ru'
        : /[\u0e00-\u0e7f]/.test(input)
          ? 'th'
          : /[\u4e00-\u9fff]/.test(input)
            ? 'zh'
            : 'en';
      if (api.LanguageDetector) {
        const detector = await api.LanguageDetector.create();
        try {
          const [guess] = await detector.detect(input);
          if (guess?.confidence > 0.65 && guess.detectedLanguage !== 'und')
            language = guess.detectedLanguage.split('-')[0];
        } finally {
          detector.destroy();
        }
      }
      if (language === locale) throw Error();
      const translator = await api.Translator!.create({
        sourceLanguage: language,
        targetLanguage: locale,
      });
      try {
        set({ ...base, value: await translator.translate(input) });
      } finally {
        translator.destroy();
      }
    } catch {
      set({ ...base, failed: true });
    }
  }
  return (
    <span className="block mt-1 text-sm" aria-live="polite">
      <button
        type="button"
        className="text-brand underline min-h-11"
        disabled={!!current?.pending}
        onClick={(e) => {
          e.stopPropagation();
          void translate();
        }}
      >
        {current?.pending
          ? '…'
          : current?.value
            ? t('Скрыть перевод', 'Hide translation')
            : t('Перевести', 'Translate')}
      </button>
      {current?.failed && t('Перевод недоступен', 'Translation unavailable')}
      {current?.value && (
        <span className="block whitespace-pre-line border-l-2 border-brand pl-3">
          <small className="block">
            {t('Машинный перевод', 'Machine translation')}
          </small>
          {current.value}
        </span>
      )}
    </span>
  );
}
