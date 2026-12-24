// Limits and hints that keep pages tidy when one person writes, edits and publishes alone.
// `good` is what the card or heading holds comfortably, `max` is where the layout suffers.
export type Limit = { good: number; max: number };
export const limits = {
  guideTitle: { good: 60, max: 80 },
  guideLead: { good: 220, max: 320 },
  situationTitle: { good: 40, max: 60 },
  situationLead: { good: 160, max: 240 },
  storyTitle: { good: 70, max: 100 },
  storySummary: { good: 200, max: 300 },
} satisfies Record<string, Limit>;
export type Writer = (ru: string, en: string) => string;

export const over = (text: string, limit: Limit) => Math.max(0, text.trim().length - limit.max);
/** Interface texts sit in buttons and headings, so the room depends on the original phrase. */
export const roomFor = (...originals: (string | undefined)[]): Limit => {
  const size = Math.max(...originals.map((s) => s?.length ?? 0));
  return { good: Math.round(size * 1.2) + 4, max: Math.round(size * 1.6) + 12 };
};
export const figures = (s: string) => JSON.stringify(s.match(/\d+|THB|USD|EUR|RUB|%|฿|\$/g)?.sort() ?? []);

/** Tone and safety hints for one text. They advise and never block saving. */
export function toneHints(text: string, t: Writer): string[] {
  const out: string[] = [];
  const add = (found: boolean, ru: string, en: string) => { if (found) out.push(t(ru, en)); };
  add(/24\s*[/\\]\s*7|круглосуточн|around the clock/i.test(text),
    'Не обещайте нашу помощь круглосуточно. Для другой службы проверьте часы работы.', 'Do not promise our help around the clock. For another service, check its hours.');
  add(/гарантир\S*\s+(доход|прибыл|окупаем)|guaranteed\s+(income|return|yield|profit)|без риска|risk[- ]free/i.test(text),
    'Не обещайте доход и отсутствие риска.', 'Do not promise income or zero risk.');
  add(/эскроу|escrow/i.test(text), 'Мы не держим деньги клиентов на эскроу. Проверьте эту фразу.', 'We do not hold client money in escrow. Check this phrase.');
  add(/(^|[^\p{L}])(ты|тебя|тебе|тобой|твой|твоя|твоё|твои)(?!\p{L})/iu.test(text),
    'Обращайтесь к гостю на «Вы».', 'In Russian, address the guest formally, with «Вы».');
  // Both spellings are in use on the site, so only a mix inside one text is worth a remark.
  add(/(^|[^\p{L}])(вы|вас|вам|вами|ваш\p{L}{0,3})(?!\p{L})/u.test(text) && /[\p{Ll},]\s+(Вы|Вас|Вам|Вами|Ваш\p{L}{0,3})(?!\p{L})/u.test(text),
    'В тексте встречаются и «вы», и «Вы». Выберите одно написание.', 'The Russian text mixes «вы» and «Вы». Keep one spelling.');
  add(/[!?]{2,}/.test(text), 'Достаточно одного знака в конце фразы.', 'One mark at the end of a sentence is enough.');
  add(/\p{Lu}{4,}\s+\p{Lu}{4,}/u.test(text), 'Слова заглавными буквами трудно читать.', 'Words in capitals are hard to read.');
  add(/<\/?[a-z][^>]*>/i.test(text), 'HTML-теги на странице не сработают.', 'HTML tags do not work on the page.');
  return out;
}

const plain = (s: string) => s.replace(/\*\*|\[([^\]]*)\]\([^)]*\)/g, '$1');
export const guideLead = (body: string) => {
  const first = body.trim().split(/\n[ \t]*\n/)[0] ?? '';
  return /^(## |- )/.test(first) ? '' : plain(first);
};
/** Structure hints for long texts written in the guide format. */
export function structureHints(body: string, t: Writer): string[] {
  const out: string[] = [];
  const parts = body.split(/\n[ \t]*\n/).map((p) => p.trim()).filter(Boolean);
  const long = parts.find((p) => !/^- /m.test(p) && plain(p).length > 600);
  if (long) out.push(t('Длинный абзац, разделите его: ', 'Split this long paragraph: ') + '«' + plain(long).slice(0, 40).trim() + '…»');
  const heading = body.split('\n').find((line) => line.startsWith('## ') && line.length > 73);
  if (heading) out.push(t('Сократите подзаголовок: ', 'Shorten this subheading: ') + '«' + heading.slice(3, 43).trim() + '…»');
  if (body.length > 1500 && !/^## /m.test(body) && !parts.some((p) => p.includes('\n'))) out.push(t('Текст длинный. Добавьте подзаголовки.', 'The text is long. Add subheadings.'));
  if (/\]\(\s*(https?:\/\/)?\s*\)/.test(body)) out.push(t('В тексте есть ссылка без адреса.', 'A link in the text has no address.'));
  if (/http:\/\//i.test(body)) out.push(t('Замените ссылки http:// на https://.', 'Replace http:// links with https://.'));
  return out;
}

const words = (s: string) => new Set(s.toLocaleLowerCase('ru').match(/[\p{L}\d]{4,}/gu)?.map((w) => w.slice(0, 6)));
/** The closest existing title, so the same guide is not written twice. */
export function similarTitle(title: string, others: string[]): string | undefined {
  const mine = words(title);
  if (mine.size < 2) return;
  return others.find((other) => {
    const theirs = words(other);
    const same = [...mine].filter((w) => theirs.has(w)).length;
    return same >= 2 && same / Math.min(mine.size, theirs.size) >= 0.75;
  });
}
