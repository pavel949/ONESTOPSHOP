import { useState } from 'react';
import { guideBlocks, guideInline } from '../domain/guideText';

/** A guide's text. Checklist ticks stay in this browser tab. */
export function GuideText({ body, id, lang }: { body: string; id: string; lang: 'ru' | 'en'; key?: string }) {
  const steps = guideBlocks(body).flatMap((b) => (b.type === 'steps' ? b.items : []));
  let offset = 0;
  const [done, tick] = useGuideTicks(id, steps.length);
  return (
    <div className="space-y-4 text-base leading-7">
      {guideBlocks(body).map((block, n) => {
        if (block.type === 'heading') return <h3 key={n} className="text-xl font-semibold pt-2">{block.text}</h3>;
        if (block.type === 'text') return <p key={n} className="whitespace-pre-line"><InlineText text={block.text} /></p>;
        if (block.type === 'list')
          return (
            <ul key={n} className="list-disc space-y-1 pl-5">
              {block.items.map((item, i) => <li key={i}><InlineText text={item} /></li>)}
            </ul>
          );
        const first = offset;
        offset += block.items.length;
        return (
          <section key={n} aria-label={lang === 'ru' ? 'Чек-лист' : 'Checklist'} className="rounded-card border border-line bg-white p-4">
            {block.items.map((item, i) => (
              <label key={i} className="flex min-h-12 cursor-pointer items-center gap-3 py-2">
                <input type="checkbox" className="size-5 shrink-0 accent-brand" checked={done.includes(first + i)} onChange={() => tick(first + i)} />
                <span><InlineText text={item} /></span>
              </label>
            ))}
          </section>
        );
      })}
    </div>
  );
}

export function InlineText({ text }: { text: string }) {
  return (
    <>
      {guideInline(text).map((part, i) =>
        part.href ? (
          <a key={i} className="text-brand underline" href={part.href}
            {...(part.href.startsWith('https:') ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
            {part.text}
          </a>
        ) : part.bold ? <strong key={i}>{part.text}</strong> : part.text,
      )}
    </>
  );
}

export function useGuideTicks(id: string, count: number): [number[], (n: number) => void, () => void] {
  const key = 'phuket-check-v1:' + id;
  const [done, set] = useState<number[]>(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(key) || '[]');
      return Array.isArray(saved) ? saved.filter((n) => Number.isInteger(n) && n >= 0) : [];
    } catch {
      return [];
    }
  });
  const save = (next: number[]) => {
    set(next);
    try {
      sessionStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Private windows may refuse storage. Ticks still work until the page closes.
    }
  };
  return [done.filter((n) => n < count), (n) => save(done.includes(n) ? done.filter((x) => x !== n) : [...done, n]), () => save([])];
}
