import { useState } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { firebase } from '../firebaseLazy';
import { phuketServices } from '../data/phuketServices';
import { lifeHref } from '../domain/lifeRoute';
import { chapters, defaultSituations, mergeSituations, type HomesLink, type Situation } from '../domain/situations';
import { useGuides } from '../services/guidesLive';
import { situationsId, situationsRef, useSituations } from '../services/situationsLive';
import { figures, limits, over, similarTitle, toneHints } from '../domain/writingHints';
import { Counter, Hints } from './WritingHints';
import { askConfirm } from './ConfirmDialog';

const field = 'mt-1 block w-full min-h-11 rounded-ctl border border-line bg-white p-2.5 text-base font-normal';
const button = 'min-h-11 rounded-ctl border border-line bg-white px-4 text-sm font-semibold text-brand disabled:opacity-50';
const translit: Record<string, string> = Object.fromEntries('а a,б b,в v,г g,д d,е e,ё e,ж zh,з z,и i,й y,к k,л l,м m,н n,о o,п p,р r,с s,т t,у u,ф f,х h,ц ts,ч ch,ш sh,щ sch,ы y,э e,ю yu,я ya'.split(',').map((p) => p.split(' ')));
const slug = (text: string) => [...text.toLowerCase()].map((c) => translit[c] ?? c).join('').replace(/[^a-z0-9]+/g, '-').replace(/^[^a-z]+|-+$/g, '').slice(0, 36);

/** The list behind «Жизнь на острове»: order, titles and which guides, services and homes each one opens. */
export function SituationEditor() {
  const live = useSituations();
  const { rows: guides } = useGuides();
  const [open, select] = useState('');
  const [busy, lock] = useState(false);
  const [status, say] = useState('');

  async function save(next: Situation[], done: string) {
    lock(true);
    say('Сохраняем…');
    try {
      const sdk = await firebase();
      await sdk.fs.runTransaction(sdk.db, async (tx) => {
        const now = await tx.get(situationsRef(sdk));
        if (JSON.stringify(mergeSituations(now.data()?.payload?.list)) !== JSON.stringify(live.rows)) throw Error('conflict');
        const list = next.map((r) => Object.fromEntries(Object.entries(r).filter(([, v]) => v !== undefined && v !== '' && v !== false)));
        tx.set(now.ref, { id: situationsId, registryType: 'taxonomies', payload: { list }, updatedAt: sdk.fs.serverTimestamp() });
      });
      say(done);
      return true;
    } catch (e) {
      say(e instanceof Error && e.message === 'conflict' ? 'Список изменили в другом окне. Обновите страницу и повторите.' : 'Не удалось сохранить. Проверьте соединение и права доступа.');
      return false;
    } finally {
      lock(false);
    }
  }
  const move = (id: string, step: number) => {
    const rows = [...live.rows];
    const at = rows.findIndex((r) => r.id === id);
    const same = rows.flatMap((r, i) => (r.chapter === rows[at].chapter ? [i] : []));
    const to = same[same.indexOf(at) + step];
    if (to === undefined) return;
    [rows[at], rows[to]] = [rows[to], rows[at]];
    void save(rows, 'Порядок сохранён.');
  };
  const blank: Situation = { id: '', chapter: 'live', ru: '', en: '', guides: [], services: [] };
  const form = (row: Situation) => (
    <SituationForm key={row.id || 'new'} row={row} others={live.rows.filter((r) => r.id !== row.id).map((r) => r.ru)} guides={guides} busy={busy || !live.ready} close={() => select('')} save={async (next) => {
      const id = row.id || slug(next.en) || slug(next.ru);
      if (!row.id && (!id || id === 'plan' || live.rows.some((r) => r.id === id))) return say('Такая ситуация уже есть. Измените название на английском.');
      const saved = { ...next, id };
      if (await save(row.id ? live.rows.map((r) => (r.id === id ? saved : r)) : [...live.rows, saved], 'Сохранено. На сайте уже новая версия.')) select(id);
    }} />
  );

  return (
    <section aria-label="Ситуации" className="min-w-0 space-y-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-prose text-muted">Ситуация показывает гиды, услуги и жильё. Шаги берутся из первого гида с чек-листом, цены из каталога, поэтому здесь их вводить не нужно.</p>
        <button type="button" className={button} onClick={() => select(open === 'new' ? '' : 'new')}>Новая ситуация</button>
      </div>
      {status && <p role="status">{status}</p>}
      {open === 'new' && <div className="rounded-card border border-line bg-white">{form(blank)}</div>}
      {chapters.map((chapter) => {
        const rows = live.rows.filter((r) => r.chapter === chapter.id);
        return (
          <section key={chapter.id} className="space-y-2">
            <h3 className="text-subhead">{chapter.ru}</h3>
            <ul className="divide-y divide-line overflow-hidden rounded-card border border-line bg-white">
              {rows.map((row, n) => {
                const missing = row.guides.filter((id) => !guides.some((g) => g.id === id)).length;
                return (
                  <li key={row.id} data-situation-row={row.id}>
                    <div className="flex items-center gap-1 pr-2">
                      <button type="button" aria-expanded={open === row.id} className="grid min-h-14 grow gap-0.5 p-4 text-left hover:bg-mist" onClick={() => select(open === row.id ? '' : row.id)}>
                        <strong className={'text-base ' + (row.hidden ? 'text-muted' : 'text-ink')}>{row.ru}</strong>
                        <span className="text-muted">{[row.hidden && 'скрыта', 'гиды: ' + (row.guides.length - missing), 'услуги: ' + row.services.length, missing && 'снятых гидов: ' + missing].filter(Boolean).join(' · ')}</span>
                      </button>
                      <button type="button" disabled={busy || !live.ready || !n} aria-label={'Выше: ' + row.ru} className="grid size-11 place-items-center disabled:opacity-30" onClick={() => move(row.id, -1)}><ArrowUp size={18} /></button>
                      <button type="button" disabled={busy || !live.ready || n === rows.length - 1} aria-label={'Ниже: ' + row.ru} className="grid size-11 place-items-center disabled:opacity-30" onClick={() => move(row.id, 1)}><ArrowDown size={18} /></button>
                    </div>
                    {open === row.id && form(row)}
                  </li>
                );
              })}
              {!rows.length && <li className="p-4 text-muted">Здесь пока нет ситуаций. Раздел скрыт на сайте.</li>}
            </ul>
          </section>
        );
      })}
    </section>
  );
}

function SituationForm({ row, others, guides, busy, save, close }: { row: Situation; others: string[]; guides: { id: string; title: string }[]; busy: boolean; save: (next: Situation) => void; close: () => void; key?: string }) {
  const [draft, write] = useState(row);
  const set = (patch: Partial<Situation>) => write({ ...draft, ...patch });
  const original = defaultSituations.find((d) => d.id === row.id);
  const stops = ([['Название', draft.ru, limits.situationTitle], ['Название на английском', draft.en, limits.situationTitle], ['Текст под названием', draft.leadRu, limits.situationLead], ['Текст на английском', draft.leadEn, limits.situationLead]] as const)
    .flatMap(([name, text, limit]) => (over(text ?? '', limit) ? [`${name}: сократите знаков на ${over(text ?? '', limit)}.`] : []));
  const twin = similarTitle(draft.ru, others);
  const tips = [
    twin && `Похожая ситуация уже есть: «${twin}».`,
    !draft.guides.length && !draft.services.length && 'Добавьте гид или услугу, иначе странице нечего показать.',
    draft.guides.some((id) => !guides.some((g) => g.id === id)) && 'Уберите снятые с публикации гиды.',
    !!draft.leadRu?.trim() !== !!draft.leadEn?.trim() && 'Текст под названием есть только на одном языке.',
    draft.leadRu && draft.leadEn && figures(draft.leadRu) !== figures(draft.leadEn) && 'Числа в русском и английском текстах различаются.',
    ...toneHints([draft.ru, draft.leadRu, draft.en, draft.leadEn].join('\n'), (ru) => ru),
  ].filter((v) => typeof v === 'string' && !!v) as string[];
  return (
    <form className="space-y-4 border-t border-line bg-mist p-4" onSubmit={(e) => { e.preventDefault(); save({ ...draft, ru: draft.ru.trim(), en: draft.en.trim() }); }}>
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label className="font-semibold">Название<input required maxLength={120} className={field} value={draft.ru} onChange={(e) => set({ ru: e.target.value })} /></label><Counter text={draft.ru} limit={limits.situationTitle} /></div>
        <div><label className="font-semibold">Название на английском<input required maxLength={120} lang="en" className={field} value={draft.en} onChange={(e) => set({ en: e.target.value })} /></label><Counter text={draft.en} limit={limits.situationTitle} /></div>
        <div><label className="font-semibold">Текст под названием<textarea rows={3} maxLength={400} className={field} value={draft.leadRu ?? ''} placeholder="Пусто: первый абзац гида" onChange={(e) => set({ leadRu: e.target.value })} /></label><Counter text={draft.leadRu ?? ''} limit={limits.situationLead} /></div>
        <div><label className="font-semibold">Текст на английском<textarea rows={3} maxLength={400} lang="en" className={field} value={draft.leadEn ?? ''} placeholder="Пусто: первый абзац гида" onChange={(e) => set({ leadEn: e.target.value })} /></label><Counter text={draft.leadEn ?? ''} limit={limits.situationLead} /></div>
        <label className="font-semibold">Раздел<select className={field} value={draft.chapter} onChange={(e) => set({ chapter: e.target.value as Situation['chapter'] })}>{chapters.map((c) => <option key={c.id} value={c.id}>{c.ru}</option>)}</select></label>
        <label className="font-semibold">Жильё<select className={field} value={draft.homes ?? ''} onChange={(e) => set({ homes: (e.target.value || undefined) as HomesLink | undefined })}>
          <option value="">Не показывать</option><option value="rent">Аренда</option><option value="rent_long">Аренда от месяца</option><option value="buy">Покупка</option></select></label>
      </div>
      <Picker title="Гиды" chosen={draft.guides} options={guides.map((g) => [g.id, g.title])} change={(guides) => set({ guides })} />
      <Picker title="Услуги" chosen={draft.services} options={phuketServices.map((s) => [s.leaf, s.ru])} change={(services) => set({ services })} />
      <label className="block font-semibold">Слова для поиска<input maxLength={400} className={field} value={draft.words ?? ''} placeholder="Через пробел, на любых языках" onChange={(e) => set({ words: e.target.value })} /></label>
      <div className="flex flex-wrap gap-x-6">
        <label className="flex min-h-11 items-center gap-2"><input type="checkbox" className="size-5 accent-brand" checked={!draft.hidden} onChange={(e) => set({ hidden: !e.target.checked })} />Показывать на сайте</label>
        <label className="flex min-h-11 items-center gap-2"><input type="checkbox" className="size-5 accent-brand" checked={!!draft.thai} onChange={(e) => set({ thai: e.target.checked })} />Только для Таиланда</label>
      </div>
      <Hints stops={stops} tips={tips} />
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy || !!stops.length} className="min-h-11 rounded-ctl bg-brand px-4 font-semibold text-white disabled:opacity-50">Сохранить</button>
        <button type="button" className={button} onClick={close}>Закрыть</button>
        {original && <button type="button" className="min-h-11 px-2 text-brand underline" onClick={async () => { if (await askConfirm('Вернуть исходную версию этой ситуации? Она сохранится после кнопки «Сохранить».')) write(original); }}>Вернуть исходную</button>}
        {row.id && !row.hidden && <a className="inline-flex min-h-11 items-center px-2 text-brand underline" target="_blank" rel="noopener noreferrer" href={lifeHref('phuket', 'ru', row.id)}>Открыть на сайте</a>}
      </div>
    </form>
  );
}

/** Chosen items keep their order: the first guide with a checklist gives the steps. */
function Picker({ title, chosen, options, change }: { title: string; chosen: string[]; options: [string, string][]; change: (ids: string[]) => void }) {
  const name = (id: string) => options.find((o) => o[0] === id)?.[1] ?? id + ' (снят с публикации)';
  return (
    <fieldset className="space-y-2">
      <legend className="font-semibold">{title}</legend>
      {chosen.length > 0 && (
        <ol className="divide-y divide-line rounded-ctl border border-line bg-white">
          {chosen.map((id, n) => (
            <li key={id} className="flex min-h-11 items-center gap-1 pl-3">
              <span className="min-w-0 grow py-2">{name(id)}</span>
              <button type="button" disabled={!n} aria-label={'Выше: ' + name(id)} className="grid size-11 shrink-0 place-items-center disabled:opacity-30" onClick={() => { const next = [...chosen]; [next[n - 1], next[n]] = [next[n], next[n - 1]]; change(next); }}><ArrowUp size={16} /></button>
              <button type="button" aria-label={'Убрать: ' + name(id)} className="min-h-11 shrink-0 px-3 text-brand underline" onClick={() => change(chosen.filter((x) => x !== id))}>Убрать</button>
            </li>
          ))}
        </ol>
      )}
      <select aria-label={'Добавить: ' + title} className={field} value="" disabled={chosen.length >= 12} onChange={(e) => e.target.value && change([...chosen, e.target.value])}>
        <option value="">Добавить…</option>
        {options.filter((o) => !chosen.includes(o[0])).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
      </select>
    </fieldset>
  );
}
