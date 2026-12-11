import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLanguage } from '../i18n';
import { useCurrency } from '../currency';
import {
  addProjectUpdate,
  deleteDeveloper,
  deleteProjectUpdate,
  fetchDeals,
  fetchDevelopers,
  fetchProjectUpdates,
  moveDeal,
  saveDeveloper,
} from '../services/projectChain';
import { DEAL_STAGE_LABEL, DEAL_STAGES, nextDealStages } from '../domain/deals';
import type { ConstructionStage, Deal, DeveloperProfile, ProjectUpdate, PropertyComplex } from '../types';

interface Props {
  propertyComplexes: PropertyComplex[];
  activeDestinationId: string;
  currentUid: string;
}

type Tab = 'developers' | 'deals' | 'feed';

const STAGES: ConstructionStage[] = ['presale', 'foundation', 'structure', 'finishing', 'handover_ready'];
const STAGE_NAME: Record<ConstructionStage, { ru: string; en: string }> = {
  presale: { ru: 'Предпродажа', en: 'Pre-sale' },
  foundation: { ru: 'Фундамент', en: 'Foundation' },
  structure: { ru: 'Каркас', en: 'Structure' },
  finishing: { ru: 'Отделка', en: 'Finishing' },
  handover_ready: { ru: 'Готов к сдаче', en: 'Ready' },
};

const emptyDev = (destinationId: string): Partial<DeveloperProfile> & { name: string } => ({
  name: '',
  destinationId,
  status: 'draft',
  verifiedTier: 'boutique_verified',
  foundedYear: new Date().getFullYear(),
});

const field = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900';
const btn = 'rounded-lg px-3 py-2 text-sm font-semibold';

/** Admin workspace for the chain developer → project → deal: developers, the deal pipeline, project progress feed. */
export default function AdminDevelopersDeals({ propertyComplexes, activeDestinationId, currentUid }: Props) {
  const { t, lang } = useLanguage();
  const { formatPrice } = useCurrency();
  const [tab, setTab] = useState<Tab>('developers');
  const [error, setError] = useState('');

  const [developers, setDevelopers] = useState<DeveloperProfile[]>([]);
  const [draft, setDraft] = useState<(Partial<DeveloperProfile> & { name: string }) | null>(null);
  const [draftIsNew, setDraftIsNew] = useState(true);

  const [deals, setDeals] = useState<Deal[]>([]);
  const [dealFilter, setDealFilter] = useState<'open' | 'all'>('open');

  const projects = useMemo(
    () => propertyComplexes.filter((c) => c.destinationId === activeDestinationId && c.dealModes.some((m) => m.startsWith('buy'))),
    [propertyComplexes, activeDestinationId]
  );
  const [projectId, setProjectId] = useState('');
  const [updates, setUpdates] = useState<ProjectUpdate[]>([]);
  const [upd, setUpd] = useState({ title: '', body: '', stage: '' as ConstructionStage | '', progressPct: '', date: new Date().toISOString().slice(0, 10) });

  const guard = useCallback(async (fn: () => Promise<void>) => {
    setError('');
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : t('Не удалось сохранить', 'Could not save'));
    }
  }, [t]);

  const loadDevelopers = useCallback(
    () => guard(async () => setDevelopers(await fetchDevelopers(true, activeDestinationId))),
    [guard, activeDestinationId]
  );
  const loadDeals = useCallback(() => guard(async () => setDeals(await fetchDeals(currentUid, true))), [guard, currentUid]);

  useEffect(() => {
    void loadDevelopers();
    void loadDeals();
  }, [loadDevelopers, loadDeals]);

  useEffect(() => {
    if (!projectId) {
      setUpdates([]);
      return;
    }
    void guard(async () => setUpdates(await fetchProjectUpdates(projectId)));
  }, [projectId, guard]);

  const devName = (id?: string) => developers.find((d) => d.id === id)?.name || id || '—';
  const shownDeals = deals
    .filter((d) => (dealFilter === 'open' ? d.stage !== 'closed' && d.stage !== 'lost' : true))
    .sort((a, b) => b.stageHistory[b.stageHistory.length - 1].at.localeCompare(a.stageHistory[a.stageHistory.length - 1].at));

  const countByStage = (stage: Deal['stage']) => deals.filter((d) => d.stage === stage).length;

  return (
    <div className="space-y-6 text-slate-900">
      <div className="flex flex-wrap gap-2">
        {([
          ['developers', t('Застройщики', 'Developers')],
          ['deals', t('Сделки', 'Deals')],
          ['feed', t('Лента проекта', 'Project feed')],
        ] as Array<[Tab, string]>).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`${btn} ${tab === id ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'}`}
          >
            {label}
          </button>
        ))}
      </div>
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      {tab === 'developers' && (
        <div className="space-y-4">
          <div className="flex justify-between">
            <p className="text-sm text-slate-600">
              {t(
                'Опубликованные застройщики видны всем и подключаются к проектам. Черновики видны только вам.',
                'Published developers are public and link to projects. Drafts are visible to you only.'
              )}
            </p>
            <button
              type="button"
              className={`${btn} bg-emerald-600 text-white`}
              onClick={() => {
                setDraft(emptyDev(activeDestinationId));
                setDraftIsNew(true);
              }}
            >
              {t('+ Застройщик', '+ Developer')}
            </button>
          </div>

          {developers.length === 0 && <p className="text-sm text-slate-500">{t('Пока нет застройщиков в базе.', 'No developers stored yet.')}</p>}
          <div className="grid gap-3 md:grid-cols-2">
            {developers.map((d) => {
              const linked = projects.filter((p) => p.newDevelopmentSpecs?.developerId === d.id).length;
              return (
                <div key={d.id} className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold">{d.name}</p>
                      <p className="text-xs text-slate-500">
                        {d.status === 'published' ? t('Опубликован', 'Published') : t('Черновик', 'Draft')} · {linked}{' '}
                        {t('проектов привязано', 'linked projects')}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        className={`${btn} bg-slate-100`}
                        onClick={() => {
                          setDraft({ ...d });
                          setDraftIsNew(false);
                        }}
                      >
                        {t('Изменить', 'Edit')}
                      </button>
                      <button
                        type="button"
                        className={`${btn} bg-red-50 text-red-700`}
                        disabled={linked > 0}
                        title={linked > 0 ? t('Сначала отвяжите проекты', 'Unlink projects first') : ''}
                        onClick={() => guard(async () => { await deleteDeveloper(d.id); await loadDevelopers(); })}
                      >
                        ×
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {draft && (
            <div className="space-y-3 rounded-xl border border-slate-300 bg-slate-50 p-4">
              <div className="grid gap-3 md:grid-cols-2">
                <input className={field} placeholder={t('Название', 'Name')} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
                <select className={field} value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value as DeveloperProfile['status'] })}>
                  <option value="draft">{t('Черновик', 'Draft')}</option>
                  <option value="published">{t('Опубликован', 'Published')}</option>
                </select>
                <input className={field} placeholder={t('Специализация / район', 'Specialty area')} value={draft.specialtyArea || ''} onChange={(e) => setDraft({ ...draft, specialtyArea: e.target.value })} />
                <input className={field} placeholder={t('Форма владения', 'Ownership focus')} value={draft.ownershipFocus || ''} onChange={(e) => setDraft({ ...draft, ownershipFocus: e.target.value })} />
                <input className={field} type="number" placeholder={t('Год основания', 'Founded')} value={draft.foundedYear ?? ''} onChange={(e) => setDraft({ ...draft, foundedYear: Number(e.target.value) })} />
                <input className={field} type="number" placeholder={t('Гарантия, лет', 'Warranty, years')} value={draft.warrantyYears ?? ''} onChange={(e) => setDraft({ ...draft, warrantyYears: Number(e.target.value) })} />
                <input className={field} type="number" placeholder={t('Сдано проектов', 'Completed projects')} value={draft.completedProjectsCount ?? ''} onChange={(e) => setDraft({ ...draft, completedProjectsCount: Number(e.target.value) })} />
                <input className={field} type="number" placeholder={t('Строится сейчас', 'Active projects')} value={draft.activeProjectsCount ?? ''} onChange={(e) => setDraft({ ...draft, activeProjectsCount: Number(e.target.value) })} />
                <input className={field} placeholder="WhatsApp" value={draft.whatsapp || ''} onChange={(e) => setDraft({ ...draft, whatsapp: e.target.value })} />
                <input className={field} placeholder={t('Сайт', 'Website')} value={draft.website || ''} onChange={(e) => setDraft({ ...draft, website: e.target.value })} />
              </div>
              <textarea className={field} rows={2} placeholder={t('Опыт и репутация (RU)', 'Track record (RU)')} value={draft.trackRecordSummaryRu || ''} onChange={(e) => setDraft({ ...draft, trackRecordSummaryRu: e.target.value })} />
              <textarea className={field} rows={2} placeholder={t('Опыт и репутация (EN)', 'Track record (EN)')} value={draft.trackRecordSummary || ''} onChange={(e) => setDraft({ ...draft, trackRecordSummary: e.target.value })} />
              <div className="flex gap-2">
                <button
                  type="button"
                  className={`${btn} bg-emerald-600 text-white`}
                  disabled={!draft.name.trim()}
                  onClick={() =>
                    guard(async () => {
                      const id = draft.id || `dev_${draft.name.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 40) || Date.now()}`;
                      await saveDeveloper({ ...draft, id, destinationId: draft.destinationId || activeDestinationId }, draftIsNew);
                      setDraft(null);
                      await loadDevelopers();
                    })
                  }
                >
                  {t('Сохранить', 'Save')}
                </button>
                <button type="button" className={`${btn} bg-slate-100`} onClick={() => setDraft(null)}>
                  {t('Отмена', 'Cancel')}
                </button>
              </div>
              <p className="text-xs text-slate-500">
                {t(
                  'Чтобы привязать проект к застройщику, укажите его в студии проекта (поле developerId).',
                  'To link a project to a developer, set developerId in the project studio.'
                )}
              </p>
            </div>
          )}
        </div>
      )}

      {tab === 'deals' && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2 md:grid-cols-7">
            {DEAL_STAGES.map((s) => (
              <div key={s} className="rounded-lg bg-slate-100 p-2 text-center">
                <p className="text-lg font-bold">{countByStage(s)}</p>
                <p className="text-[11px] text-slate-600">{DEAL_STAGE_LABEL[s][lang === 'ru' ? 'ru' : 'en']}</p>
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            <button type="button" className={`${btn} ${dealFilter === 'open' ? 'bg-slate-900 text-white' : 'bg-slate-100'}`} onClick={() => setDealFilter('open')}>
              {t('Открытые', 'Open')}
            </button>
            <button type="button" className={`${btn} ${dealFilter === 'all' ? 'bg-slate-900 text-white' : 'bg-slate-100'}`} onClick={() => setDealFilter('all')}>
              {t('Все', 'All')}
            </button>
          </div>
          {shownDeals.length === 0 && <p className="text-sm text-slate-500">{t('Сделок пока нет.', 'No deals yet.')}</p>}
          {shownDeals.map((d) => (
            <div key={d.id} className="space-y-2 rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-semibold">
                    {d.projectCode ? `[${d.projectCode}] ` : ''}
                    {d.projectTitle}
                    {d.unitName ? ` · ${d.unitName}` : ''}
                  </p>
                  <p className="text-xs text-slate-500">
                    {d.clientName} · {d.clientEmail}
                    {d.clientPhone ? ` · ${d.clientPhone}` : ''}
                  </p>
                  <p className="text-xs text-slate-500">
                    {t('Застройщик', 'Developer')}: {devName(d.developerId)} · {t('Бюджет', 'Budget')}: {formatPrice(d.budgetUsd)}
                    {d.agreedPriceUsd ? ` · ${t('Согласовано', 'Agreed')}: ${formatPrice(d.agreedPriceUsd)}` : ''}
                  </p>
                </div>
                <span className="rounded-full bg-slate-900 px-3 py-1 text-xs font-semibold text-white">
                  {DEAL_STAGE_LABEL[d.stage][lang === 'ru' ? 'ru' : 'en']}
                </span>
              </div>
              {nextDealStages(d.stage).length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {nextDealStages(d.stage).slice(0, 3).map((to) => (
                    <button
                      key={to}
                      type="button"
                      className={`${btn} ${to === 'lost' ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-800'}`}
                      onClick={() =>
                        guard(async () => {
                          let price: number | undefined;
                          if (to === 'reserved' || to === 'contract') {
                            const raw = window.prompt(t('Согласованная цена, USD (можно пропустить)', 'Agreed price, USD (optional)'), String(d.agreedPriceUsd || d.budgetUsd));
                            const n = Number(raw);
                            if (Number.isFinite(n) && n > 0) price = n;
                          }
                          const next = await moveDeal(d, to, currentUid, price);
                          setDeals((all) => all.map((x) => (x.id === next.id ? next : x)));
                        })
                      }
                    >
                      → {DEAL_STAGE_LABEL[to][lang === 'ru' ? 'ru' : 'en']}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === 'feed' && (
        <div className="space-y-4">
          <select className={field} value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            <option value="">{t('Выберите проект', 'Pick a project')}</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.propertyCode ? `[${p.propertyCode}] ` : ''}
                {p.title}
              </option>
            ))}
          </select>
          {projectId && (
            <>
              <div className="space-y-3 rounded-xl border border-slate-300 bg-slate-50 p-4">
                <div className="grid gap-3 md:grid-cols-4">
                  <input className={field} type="date" value={upd.date} onChange={(e) => setUpd({ ...upd, date: e.target.value })} />
                  <select className={field} value={upd.stage} onChange={(e) => setUpd({ ...upd, stage: e.target.value as ConstructionStage | '' })}>
                    <option value="">{t('Этап не менялся', 'Stage unchanged')}</option>
                    {STAGES.map((s) => (
                      <option key={s} value={s}>
                        {STAGE_NAME[s][lang === 'ru' ? 'ru' : 'en']}
                      </option>
                    ))}
                  </select>
                  <input className={field} type="number" min={0} max={100} placeholder={t('Готовность, %', 'Progress, %')} value={upd.progressPct} onChange={(e) => setUpd({ ...upd, progressPct: e.target.value })} />
                  <input className={field} placeholder={t('Заголовок', 'Title')} value={upd.title} onChange={(e) => setUpd({ ...upd, title: e.target.value })} />
                </div>
                <textarea className={field} rows={2} placeholder={t('Что изменилось', 'What changed')} value={upd.body} onChange={(e) => setUpd({ ...upd, body: e.target.value })} />
                <button
                  type="button"
                  className={`${btn} bg-emerald-600 text-white`}
                  disabled={!upd.title.trim()}
                  onClick={() =>
                    guard(async () => {
                      const owner = projects.find((p) => p.id === projectId)?.ownerId || currentUid;
                      await addProjectUpdate(projectId, owner, {
                        date: upd.date,
                        title: upd.title,
                        body: upd.body || undefined,
                        stage: upd.stage || undefined,
                        progressPct: upd.progressPct === '' ? undefined : Number(upd.progressPct),
                      });
                      setUpd({ ...upd, title: '', body: '', progressPct: '', stage: '' });
                      setUpdates(await fetchProjectUpdates(projectId));
                    })
                  }
                >
                  {t('Опубликовать обновление', 'Post update')}
                </button>
              </div>
              {updates.length === 0 && <p className="text-sm text-slate-500">{t('Лента пуста.', 'The feed is empty.')}</p>}
              {updates.map((u) => (
                <div key={u.id} className="flex items-start justify-between gap-2 rounded-xl border border-slate-200 bg-white p-3">
                  <div>
                    <p className="text-xs text-slate-500">
                      {u.date}
                      {u.stage ? ` · ${STAGE_NAME[u.stage][lang === 'ru' ? 'ru' : 'en']}` : ''}
                      {typeof u.progressPct === 'number' ? ` · ${u.progressPct}%` : ''}
                    </p>
                    <p className="font-semibold">{u.title}</p>
                    {u.body && <p className="text-sm text-slate-600">{u.body}</p>}
                  </div>
                  <button
                    type="button"
                    className={`${btn} bg-red-50 text-red-700`}
                    onClick={() => guard(async () => { await deleteProjectUpdate(projectId, u.id); setUpdates(await fetchProjectUpdates(projectId)); })}
                  >
                    ×
                  </button>
                </div>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}
