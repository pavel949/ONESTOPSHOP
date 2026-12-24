// One plain-text format for every guide, so an editor writes in a single field per language:
//   ## Heading, "- " list, "- [ ] " checklist step, [text](https://link), **bold**, blank line between paragraphs.
// Older guides have no "## ": there the first line of a multi-line paragraph is its heading.
export type Block =
  | { type: 'heading'; text: string }
  | { type: 'text'; text: string }
  | { type: 'list' | 'steps'; items: string[] };
export type ArticleText = { intro: string; sections: { heading: string; body: string }[]; checklist: string[] };
type Pair = readonly [ru: string, en: string];
export type ArticleSource = {
  title: Pair;
  intro: Pair;
  sections: readonly { heading: Pair; body: Pair }[];
  checklist: readonly Pair[];
};

const step = /^- \[[ xX]?\] +/;

export function guideBlocks(body: string): Block[] {
  const marked = /^(## |- )/m.test(body);
  const out: Block[] = [];
  for (const chunk of body.replace(/\r\n?/g, '\n').split(/\n[ \t]*\n+/)) {
    const lines = chunk.split('\n').map((line) => line.trimEnd()).filter((line) => line.trim());
    if (!lines.length) continue;
    if (!marked && lines.length > 1) {
      out.push({ type: 'heading', text: lines[0].trim() }, { type: 'text', text: lines.slice(1).join('\n') });
      continue;
    }
    let text: string[] = [];
    const flush = () => {
      if (text.length) out.push({ type: 'text', text: text.join('\n') });
      text = [];
    };
    for (const line of lines) {
      const type = step.test(line) ? 'steps' : line.startsWith('- ') ? 'list' : null;
      if (line.startsWith('## ')) {
        flush();
        out.push({ type: 'heading', text: line.slice(3).trim() });
      } else if (type) {
        flush();
        const item = line.replace(type === 'steps' ? step : /^- /, '').trim();
        const last = out.at(-1);
        if (last?.type === type) last.items.push(item);
        else out.push({ type, items: [item] });
      } else text.push(line);
    }
    flush();
  }
  return out;
}

export function readArticle(body: string): ArticleText {
  const article: ArticleText = { intro: '', sections: [], checklist: [] };
  for (const block of guideBlocks(body)) {
    if (block.type === 'heading') article.sections.push({ heading: block.text, body: '' });
    else if (block.type === 'steps') article.checklist.push(...block.items);
    else {
      const text = 'items' in block ? block.items.map((item) => '- ' + item).join('\n') : block.text;
      const section = article.sections.at(-1);
      if (section) section.body = [section.body, text].filter(Boolean).join('\n\n');
      else article.intro = [article.intro, text].filter(Boolean).join('\n\n');
    }
  }
  return article;
}

export function writeArticle(article: ArticleSource, lang: 0 | 1, extra: ArticleText['sections'] = []): string {
  return [
    article.intro[lang],
    ...article.sections.map((s) => '## ' + s.heading[lang] + '\n' + s.body[lang]),
    ...extra.map((s) => '## ' + s.heading + '\n' + s.body),
    article.checklist.map((item) => '- [ ] ' + item[lang]).join('\n'),
  ]
    .filter(Boolean)
    .join('\n\n');
}

export type Inline = { text: string; href?: string; bold?: boolean };
/** Links, bold and Thai phone numbers. Only https, tel and our own pages become links. */
export function guideInline(text: string): Inline[] {
  const out: Inline[] = [];
  let at = 0;
  for (const m of text.matchAll(/\[([^\]\n]+)\]\((https:\/\/[^\s)]+|\/[^\s)/][^\s)]*)\)|\*\*([^*\n]+)\*\*|\+66 ?\d{1,2} \d{3} \d{3,4}/g)) {
    if (m.index > at) out.push({ text: text.slice(at, m.index) });
    if (m[2]) out.push({ text: m[1], href: m[2] });
    else if (m[3]) out.push({ text: m[3], bold: true });
    else out.push({ text: m[0], href: 'tel:' + m[0].replaceAll(' ', '') });
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push({ text: text.slice(at) });
  return out;
}
export const plainText = (text: string) =>
  guideInline(text.replace(/^(## |- \[[ xX]?\] +|- )/gm, '')).map((part) => part.text).join('');
