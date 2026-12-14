import {safeMaterials} from '../domain/developerSources'
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLanguage } from '../i18n';
import {
  addProjectDocument,
  addProjectPost,
  deleteProjectDocument,
  deleteProjectUpdate,
  fetchProjectDocuments,
  fetchProjectUpdates,
} from '../services/projectChain';
import { fetchPropertyStructure } from '../services/propertyStructure';
import { uploadFile, validateUpload } from '../services/uploads';
import {
  DOC_TYPES,
  DOC_TYPE_LABEL,
  POST_KINDS,
  POST_KIND_LABEL,
  phaseStageProposal,
  todayIso,
  visibleUpdates,
} from '../domain/projectContent';
import type {
  ConstructionStage,
  ContentAttachment,
  ContentAudience,
  DocumentRecord,
  DocumentType,
  ProjectPhase,
  ProjectPostKind,
  ProjectUpdate,
  PropertyComplex,
} from '../types';

const STAGES: ConstructionStage[] = ['presale', 'foundation', 'structure', 'finishing', 'handover_ready'];
const STAGE_NAME: Record<ConstructionStage, { ru: string; en: string }> = {
  presale: { ru: 'Предпродажа', en: 'Pre-sale' },
  foundation: { ru: 'Фундамент', en: 'Foundation' },
  structure: { ru: 'Каркас', en: 'Structure' },
  finishing: { ru: 'Отделка', en: 'Finishing' },
  handover_ready: { ru: 'Готов к сдаче', en: 'Ready' },
};

const field = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900';
const btn = 'rounded-lg px-3 py-2 text-sm font-semibold';

const blankPost = () => ({
  kind: 'progress' as ProjectPostKind,
  audience: 'public' as ContentAudience,
  date: todayIso(),
  title: '',
  body: '',
  titleRu: '',
  bodyRu: '',
  stage: '' as ConstructionStage | '',
  phaseId: '',
  progressPct: '',
  validUntil: '',
  sourceUrl: '',
  applyStage: true,
});

/** Quick post and documents: the one place where developer news, reports, offers and files enter the site. */
export default function AdminProjectPosts({ projects }: { projects: PropertyComplex[] }) {
  const { t, lang } = useLanguage();
  const L = lang === 'ru' ? 'ru' : 'en';
  const [selected, setSelected] = useState<string[]>([]);
  const [post, setPost] = useState(blankPost());
  const [files, setFiles] = useState<ContentAttachment[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [phases, setPhases] = useState<ProjectPhase[]>([]);
  const [feed, setFeed] = useState<ProjectUpdate[]>([]);
  const [docs, setDocs] = useState<DocumentRecord[]>([]);
  const [unitChoices, setUnitChoices] = useState<Array<{ id: string; code: string }>>([]);
  const [docUnitId, setDocUnitId] = useState('');
  const [doc, setDoc] = useState({ title: '', docType: 'brochure' as DocumentType, audience: 'public' as ContentAudience });

  const single = selected.length === 1 ? projects.find((p) => p.id === selected[0]) : undefined;

  const guard = useCallback(async (fn: () => Promise<void>) => {
    setError('');
    setNotice('');
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('Не удалось сохранить', 'Could not save'));
    } finally {
      setBusy(false);
    }
  }, [t]);

  const reload = useCallback(async (propertyId: string) => {
    const [u, d, st] = await Promise.all([
      fetchProjectUpdates(propertyId, true),
      fetchProjectDocuments(propertyId, true),
      fetchPropertyStructure(propertyId).catch(() => null),
    ]);
    setFeed(u);
    setDocs(d);
    setPhases(st?.phases ?? []);
    setUnitChoices((st?.units ?? []).map((x) => ({ id: x.id, code: x.unitCode })).sort((a, b) => a.code.localeCompare(b.code)).slice(0, 500));
  }, []);

  useEffect(() => {
    if (!single) {
      setFeed([]);
      setDocs([]);
      setPhases([]);
      setUnitChoices([]);
      return;
    }
    void guard(() => reload(single.id));
  }, [single?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const proposal = useMemo(
    () => (single && post.stage ? phaseStageProposal({ stage: post.stage, phaseId: post.phaseId }, phases) : null),
    [single, post.stage, post.phaseId, phases]
  );

  const upload = (files: FileList | null, scope: string, onDone: (a: ContentAttachment) => void) =>
    guard(async () => {
      for (const f of Array.from(files ?? [])) {
        const problem = validateUpload('attachment', f, lang === 'ru');
        if (problem) throw new Error(`${f.name}: ${problem}`);
        const done = await uploadFile('attachment', scope, f);
        onDone({ name: f.name, url: done.downloadUrl });
      }
    });

  const toggle = (id: string) => setSelected((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id]));

  return (
    <div className="space-y-8 text-slate-900">
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {notice && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{notice}</p>}

      <section className="space-y-3">
        <h3 className="text-base font-semibold">{t('1. Проекты', '1. Projects')}</h3>
        <p className="text-xs text-slate-500">
          {t('Один пост можно разослать в несколько проектов (застройщик часто пишет один отчёт на все).', 'One post can go to several projects (developers often write one report for all).')}
        </p>
        <div className="grid gap-2 md:grid-cols-2">
          {projects.map((p) => (
            <label key={p.id} className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
              <input type="checkbox" checked={selected.includes(p.id)} onChange={() => toggle(p.id)} />
              <span>
                {p.propertyCode ? `[${p.propertyCode}] ` : ''}
                {p.title}
              </span>
            </label>
          ))}
        </div>
      </section>

      <section className="space-y-3 rounded-xl border border-slate-300 bg-slate-50 p-4">
        <h3 className="text-base font-semibold">{t('2. Быстрый пост', '2. Quick post')}</h3>
        <div className="grid gap-3 md:grid-cols-4">
          <select className={field} value={post.kind} onChange={(e) => setPost({ ...post, kind: e.target.value as ProjectPostKind })}>
            {POST_KINDS.map((k) => (
              <option key={k} value={k}>
                {POST_KIND_LABEL[k][L]}
              </option>
            ))}
          </select>
          <select className={field} value={post.audience} onChange={(e) => setPost({ ...post, audience: e.target.value as ContentAudience })}>
            <option value="public">{t('Всем', 'Public')}</option>
            <option value="owners">{t('Только владельцам', 'Owners only')}</option>
          </select>
          <input className={field} type="date" value={post.date} onChange={(e) => setPost({ ...post, date: e.target.value })} />
          {post.kind === 'offer' ? (
            <input className={field} type="date" title={t('Действует до', 'Valid until')} value={post.validUntil} onChange={(e) => setPost({ ...post, validUntil: e.target.value })} />
          ) : (
            <input className={field} type="number" min={0} max={100} placeholder={t('Готовность, %', 'Progress, %')} value={post.progressPct} onChange={(e) => setPost({ ...post, progressPct: e.target.value })} />
          )}
        </div>
        <div className="grid gap-3 md:grid-cols-2">
          <input className={field} placeholder={t('Заголовок (RU)', 'Title (RU)')} value={post.titleRu} onChange={(e) => setPost({ ...post, titleRu: e.target.value })} />
          <input className={field} placeholder={t('Заголовок (EN)', 'Title (EN)')} value={post.title} onChange={(e) => setPost({ ...post, title: e.target.value })} />
          <textarea className={field} rows={4} placeholder={t('Текст из Telegram (RU)', 'Text from Telegram (RU)')} value={post.bodyRu} onChange={(e) => setPost({ ...post, bodyRu: e.target.value })} />
          <textarea className={field} rows={4} placeholder={t('Текст (EN), можно оставить пустым', 'Text (EN), may stay empty')} value={post.body} onChange={(e) => setPost({ ...post, body: e.target.value })} />
        </div>
        <p className="text-xs text-slate-500">{t('Достаточно одного языка: на сайте покажется он.', 'One language is enough: it is shown to everyone.')}</p>

        {single && (
          <div className="grid gap-3 md:grid-cols-2">
            <select className={field} value={post.phaseId} onChange={(e) => setPost({ ...post, phaseId: e.target.value })}>
              <option value="">{t('Вся стройка / фаза не указана', 'Whole project / no phase')}</option>
              {phases.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <select className={field} value={post.stage} onChange={(e) => setPost({ ...post, stage: e.target.value as ConstructionStage | '' })}>
              <option value="">{t('Этап не менялся', 'Stage unchanged')}</option>
              {STAGES.map((s) => (
                <option key={s} value={s}>
                  {STAGE_NAME[s][L]}
                </option>
              ))}
            </select>
          </div>
        )}
        {proposal && (
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={post.applyStage} onChange={(e) => setPost({ ...post, applyStage: e.target.checked })} />
            {t(
              `Перевести фазу на этап «${STAGE_NAME[proposal.stage][L]}» (статус проекта обновится)`,
              `Move the phase to “${STAGE_NAME[proposal.stage][L]}” (the project status will follow)`
            )}
          </label>
        )}

        {single&&safeMaterials(single.newDevelopmentSpecs?.sources?.materials).filter(m=>m.kind==='construction').map(m=>
          <button key={m.url} type="button" className="min-h-11 text-brand underline" onClick={()=>setPost({...post,sourceUrl:m.url})}>{t('Источник отчёта','Report source')} · {m.title}</button>)}
        <input className={field} placeholder={t('Ссылка на исходный пост (по желанию)', 'Link to the original post (optional)')} value={post.sourceUrl} onChange={(e) => setPost({ ...post, sourceUrl: e.target.value })} />

        <div className="space-y-2">
          <label className={`${btn} inline-block cursor-pointer bg-slate-200 text-slate-800`}>
            {t('Прикрепить файлы или фото', 'Attach files or photos')}
            <input
              type="file"
              multiple
              accept="application/pdf,image/jpeg,image/png,image/webp,image/heic"
              className="hidden"
              onChange={(e) => {
                const input = e.currentTarget;
                void upload(input.files, `project_${selected[0] || 'misc'}`, (a) => setFiles((cur) => [...cur, a])).then(() => {
                  input.value = '';
                });
              }}
            />
          </label>
          {files.map((f) => (
            <p key={f.url} className="text-xs text-slate-600">
              {f.name}{' '}
              <button type="button" className="text-red-600" onClick={() => setFiles((cur) => cur.filter((x) => x.url !== f.url))}>
                ×
              </button>
            </p>
          ))}
        </div>

        <button
          type="button"
          className={`${btn} bg-emerald-600 text-white disabled:opacity-50`}
          disabled={busy || !selected.length || !(post.title.trim() || post.titleRu.trim())}
          onClick={() =>
            guard(async () => {
              const targets = selected.map((id) => ({ propertyId: id, ownerId: projects.find((p) => p.id === id)!.ownerId }));
              const photos = files.filter((f) => /\.(jpe?g|png|webp|heic)$/i.test(f.name)).map((f) => f.url);
              await addProjectPost(
                targets,
                {
                  kind: post.kind,
                  audience: post.audience,
                  date: post.date,
                  title: post.title,
                  body: post.body || undefined,
                  titleRu: post.titleRu || undefined,
                  bodyRu: post.bodyRu || undefined,
                  stage: post.stage || undefined,
                  phaseId: post.phaseId || undefined,
                  progressPct: post.progressPct === '' ? undefined : Number(post.progressPct),
                  photos,
                  attachments: files,
                  validUntil: post.validUntil || undefined,
                  sourceUrl: post.sourceUrl || undefined,
                },
                proposal && post.applyStage && single ? { propertyId: single.id, ...proposal } : undefined
              );
              setNotice(t(`Опубликовано в проектов: ${targets.length}`, `Published to ${targets.length} project(s)`));
              setPost(blankPost());
              setFiles([]);
              if (single) await reload(single.id);
            })
          }
        >
          {t('Опубликовать', 'Publish')}
        </button>
      </section>

      {single && (
        <>
          <section className="space-y-3">
            <h3 className="text-base font-semibold">{t('Лента проекта', 'Project feed')}</h3>
            {feed.length === 0 && <p className="text-sm text-slate-500">{t('Лента пуста.', 'The feed is empty.')}</p>}
            {visibleUpdates(feed, { seesOwnersContent: true, seesExpired: true }).map((u) => (
              <div key={u.id} className="flex items-start justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3">
                <div className="text-sm">
                  <p className="text-xs text-slate-500">
                    {u.date} · {POST_KIND_LABEL[u.kind][L]} · {u.audience === 'owners' ? t('владельцам', 'owners') : t('всем', 'public')}
                    {u.stage ? ` · ${STAGE_NAME[u.stage][L]}` : ''}
                    {typeof u.progressPct === 'number' ? ` · ${u.progressPct}%` : ''}
                    {u.validUntil ? ` · ${t('до', 'until')} ${u.validUntil}` : ''}
                  </p>
                  <p className="font-semibold">{u.titleRu || u.title}</p>
                </div>
                <button type="button" className={`${btn} bg-red-50 text-red-700`} onClick={() => guard(async () => { await deleteProjectUpdate(single.id, u.id); await reload(single.id); })}>
                  ×
                </button>
              </div>
            ))}
          </section>

          <section className="space-y-3 rounded-xl border border-slate-300 bg-slate-50 p-4">
            <h3 className="text-base font-semibold">{t('Документы проекта', 'Project documents')}</h3>
            <div className="grid gap-3 md:grid-cols-3">
              <input className={field} placeholder={t('Название', 'Title')} value={doc.title} onChange={(e) => setDoc({ ...doc, title: e.target.value })} />
              <select className={field} value={doc.docType} onChange={(e) => setDoc({ ...doc, docType: e.target.value as DocumentType })}>
                {DOC_TYPES.map((d) => (
                  <option key={d} value={d}>
                    {DOC_TYPE_LABEL[d][L]}
                  </option>
                ))}
              </select>
              <select className={field} value={doc.audience} onChange={(e) => setDoc({ ...doc, audience: e.target.value as ContentAudience })}>
                <option value="public">{t('Всем', 'Public')}</option>
                <option value="owners">{t('Только владельцам', 'Owners only')}</option>
              </select>
            </div>
            {doc.docType === 'tech_passport' && (
              <select className={field} value={docUnitId} onChange={(e) => setDocUnitId(e.target.value)}>
                <option value="">{t('— юнит (обязательно для техпаспорта) —', '— unit (required for a tech passport) —')}</option>
                {unitChoices.map((u) => (
                  <option key={u.id} value={u.id}>{u.code}</option>
                ))}
              </select>
            )}
            <label className={`${btn} inline-block cursor-pointer bg-emerald-600 text-white ${doc.docType === 'tech_passport' && !docUnitId ? 'pointer-events-none opacity-50' : ''}`}>
              {t('Загрузить файл и добавить', 'Upload a file and add')}
              <input
                type="file"
                accept="application/pdf,image/jpeg,image/png,image/webp,image/heic"
                className="hidden"
                onChange={(e) => {
                  const input = e.currentTarget;
                  void upload(input.files, `project_${single.id}`, async (a) => {
                    await addProjectDocument(single.id, single.ownerId, {
                      title: doc.title || a.name,
                      docType: doc.docType,
                      audience: doc.audience,
                      url: a.url,
                      ...(doc.docType === 'tech_passport' && docUnitId ? { unitId: docUnitId } : {}),
                    });
                    setDoc({ ...doc, title: '' });
                    await reload(single.id);
                  }).then(() => {
                    input.value = '';
                  });
                }}
              />
            </label>
            {docs.map((d) => (
              <div key={d.id} className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm">
                <a href={d.url} target="_blank" rel="noopener noreferrer" className="text-emerald-700 hover:underline">
                  {DOC_TYPE_LABEL[d.docType][L]} · {d.title}
                </a>
                <span className="text-xs text-slate-500">{d.audience === 'owners' ? t('владельцам', 'owners') : t('всем', 'public')}</span>
                <button type="button" className={`${btn} bg-red-50 text-red-700`} onClick={() => guard(async () => { await deleteProjectDocument(single.id, d.id); await reload(single.id); })}>
                  ×
                </button>
              </div>
            ))}
          </section>
        </>
      )}
    </div>
  );
}
