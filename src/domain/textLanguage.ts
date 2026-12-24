const SCRIPT: Record<string, RegExp> = {
  ru: /[а-яё]/gi,
  th: /[\u0e00-\u0e7f]/g,
  zh: /[\u4e00-\u9fff]/g,
  en: /[a-z]/gi,
};
const ENGLISH_WORDS = /\b(the|and|with|for|from|of|to|is|are|in|your|our)\b/i;

/** True when the text is clearly already in the reader's language, so a translate link would be noise.
 *  French and German share the Latin alphabet with English, so those stay undecided and keep the link. */
export function readsAs(text: string, locale: string): boolean {
  const own = SCRIPT[locale];
  if (!own) return false;
  const letters = text.match(/\p{L}/gu)?.length ?? 0;
  const mine = text.match(own)?.length ?? 0;
  if (!letters || mine / letters < 0.6) return false;
  return locale !== 'en' || ENGLISH_WORDS.test(text);
}
