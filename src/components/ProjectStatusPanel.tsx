import {DeveloperMaterials} from './DeveloperSources'
import {verifiedReview} from '../domain/realEstate';
import { useMemo, useState } from 'react';
import { Building2, CalendarClock, HardHat, ShieldCheck } from 'lucide-react';
import { deriveProjectStatus, unitsLeft } from '../domain/deals';
import { dataAsOf, daysSince } from '../domain/unitImport';
import { DOC_TYPE_LABEL, POST_KIND_LABEL, activeOffers, feedWithoutOffers, localizedPost } from '../domain/projectContent';
import { useLanguage } from '../i18n';
import type {
  ConstructionStage,
  DeveloperProfile,
  DocumentRecord,
  PhysicalUnit,
  ProjectPhase,
  ProjectUpdate,
  PropertyComplex,
} from '../types';
import ContactActions from './ContactActions';

const STAGE: Record<ConstructionStage, { ru: string; en: string }> = {
  presale: { ru: 'Предпродажа', en: 'Pre-sale' },
  foundation: { ru: 'Фундамент', en: 'Foundation' },
  structure: { ru: 'Каркас', en: 'Structure' },
  finishing: { ru: 'Отделка', en: 'Finishing' },
  handover_ready: { ru: 'Готов к сдаче', en: 'Ready for handover' },
};

const EIA: Record<string, { ru: string; en: string }> = {
  approved: { ru: 'EIA одобрен', en: 'EIA approved' },
  pending: { ru: 'EIA на рассмотрении', en: 'EIA pending' },
  exempt: { ru: 'EIA не требуется', en: 'EIA exempt' },
};

/**
 * Where the project stands today: status and progress, what is left to buy, how to pay,
 * what changed lately, who builds it, and how to reach us. Everything is derived from
 * phases, units and the progress feed, so it cannot drift from the real data.
 */
export default function ProjectStatusPanel({
  project,
  phases,
  units,
  ownerSaleIds = [],
  updates,
  documents = [],
  seesOwnersContent = false,
  developer,
  projectCode,
}: {
  projectCode: string;
  documents?: DocumentRecord[];
  seesOwnersContent?: boolean;
  project: PropertyComplex;
  phases: ProjectPhase[];
  units: PhysicalUnit[];
  ownerSaleIds?: string[];
  updates: ProjectUpdate[];
  developer: DeveloperProfile | null;
}) {
  const { lang, t } = useLanguage();
  const [showAllUpdates, setShowAllUpdates] = useState(false);
  const L = lang === 'ru' ? 'ru' : 'en';

  const specs = project.newDevelopmentSpecs;
  // Status is the same for everyone: owners-only posts never move it.
  const status = useMemo(() => deriveProjectStatus(phases, updates.filter((u) => u.audience === 'public')), [phases, updates]);
  // Without phases the project-level specs still tell the story.
  const stage = status.stage ?? specs?.constructionStage;
  const kind = project.handoverConfirmed ? 'ready' : status.kind !== 'unknown' ? status.kind : stage ? (stage === 'handover_ready' ? 'ready' : 'offplan') : 'unknown';
  const handover = status.handoverQuarter ?? specs?.handoverQuarter ?? project.completionQuarter;
  const pct = project.handoverConfirmed ? 100 : status.progressPct;

  const forSale = project.dealModes.some((m) => m.startsWith('buy'));
  const listed = new Set(ownerSaleIds);
  const extraSales = units.filter(u => listed.has(u.id) && u.status === 'available' && !u.offers.some(o=>o.mode==='sale')).length;
  const left = units.length ? unitsLeft(units) + extraSales : specs?.offPlanUnitsLeft;
  const asOf = dataAsOf(units);
  const asOfDays = daysSince(asOf);
  const steps = specs?.paymentPlanSteps ?? [];
  const viewer = { seesOwnersContent };
  const offers = useMemo(() => activeOffers(updates, viewer), [updates, seesOwnersContent]); // eslint-disable-line react-hooks/exhaustive-deps
  const feed = useMemo(() => feedWithoutOffers(updates, viewer), [updates, seesOwnersContent]); // eslint-disable-line react-hooks/exhaustive-deps
  const shownUpdates = showAllUpdates ? feed : feed.slice(0, 3);

  if (kind === 'unknown' && !developer && !forSale) return null;

  return (
    <section className="space-y-4 rounded-card border border-ink/[0.1] bg-white p-5" aria-label={t('Статус проекта', 'Project status')}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
              kind === 'ready' ? 'bg-confirmed-50 text-confirmed' : 'bg-ochre-50 text-ochre'
            }`}
          >
            <HardHat className="h-3.5 w-3.5" />
            {kind === 'ready'
              ? t('Готовый проект', 'Completed project')
              : kind === 'offplan'
                ? t('Off-plan · строится', 'Off-plan · under construction')
                : t('Статус уточняется', 'Status being confirmed')}
            {stage && kind !== 'ready' ? ` · ${STAGE[stage][L]}` : ''}
          </span>
          {handover && kind !== 'ready' && (
            <p className="flex items-center gap-1.5 text-xs text-muted">
              <CalendarClock className="h-3.5 w-3.5" />
              {t('Сдача', 'Handover')}: <strong className="text-ink">{handover}</strong>
            </p>
          )}
        </div>
        {/* Phones already have the contact bar pinned to the bottom of this page. */}
        <div className="hidden md:block"><ContactActions compact topic={{ projectCode, projectTitle: project.title }} /></div>
      </div>

      {typeof pct === 'number' && kind === 'offplan' && (
        <div>
          <div className="mb-1 flex justify-between text-xs text-muted">
            <span>{t('Готовность', 'Progress')}</span>
            <span className="tabular-nums font-semibold text-ink">{pct}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-ink/[0.08]" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-brand" style={{ width: `${pct}%` }} />
          </div>
        </div>
      )}

      <dl className="grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
        {typeof left === 'number' && forSale && (
          <Fact label={t('В продаже', 'Listed for sale')} value={String(left)} />
        )}
        {specs && <Fact label={t('Первый взнос', 'Down payment')} value={`${specs.downPaymentPct}%`} />}
        {specs?.eiaStatus && <Fact label="EIA" value={EIA[specs.eiaStatus]?.[L] ?? specs.eiaStatus} />}
        {specs && specs.foreignFreeholdQuotaPct > 0 && (
          <Fact label={t('Квота иностранцев', 'Foreign quota')} value={`${specs.foreignFreeholdQuotaPct}%`} />
        )}
      </dl>
      {specs?.sources&&<DeveloperMaterials data={specs.sources}/>}
      {forSale&&(!asOf||units.some(u=>!u.syncedAt)||ownerSaleIds.length>0)&&<p className="text-xs text-muted">{t('Не все предложения сверены. Уточните наличие и условия до резерва.', 'Some listings require verification. Confirm availability and terms before reserving.')}</p>}
      {asOf && forSale && (
        <p className={`text-xs ${asOfDays !== undefined && asOfDays > 14 ? 'text-ochre' : 'text-muted'}`}>
          {t(`Последнее обновление ${asOf}`, `Latest inventory update ${asOf}`)}
          {asOfDays !== undefined && asOfDays > 14 ? t(' — уточняйте у специалиста', ' — please confirm with our team') : ''}
        </p>
      )}

      {steps.length > 0 && (
        <div>
          <h3 className="mb-2 text-sm font-semibold text-ink">{t('План платежей', 'Payment plan')}</h3>
          <ol className="divide-y divide-ink/[0.06] rounded-card border border-line text-sm">
            {steps.map((s, i) => (
              <li key={`${s.stage}-${i}`} className="flex items-center justify-between gap-3 px-3 py-2">
                <span>
                  {s.stage}
                  {s.dueTiming ? <span className="text-muted"> · {s.dueTiming}</span> : null}
                </span>
                <span className="tabular-nums font-semibold">
                  {s.pct}%
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {offers.length > 0 && (
        <div>
          <h3 className="mb-2 text-sm font-semibold text-ink">{t('Спецпредложения', 'Special offers')}</h3>
          <ul className="space-y-2">
            {offers.map((u) => {
              const text = localizedPost(u, L);
              return (
                <li key={u.id} className="rounded-card border border-gold/60 bg-ochre-50 p-3 text-sm">
                  <p className="font-semibold text-ink">{text.title}</p>
                  {text.body && <p className="whitespace-pre-line text-body">{text.body}</p>}
                  {u.validUntil && (
                    <p className="mt-1 text-xs text-ochre">
                      {t('Действует до', 'Valid until')} {u.validUntil}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {feed.length > 0 && (
        <div>
          <h3 className="mb-2 text-sm font-semibold text-ink">{t('Новости и ход строительства', 'News & construction progress')}</h3>
          <ul className="space-y-2">
            {shownUpdates.map((u) => {
              const text = localizedPost(u, L);
              return (
                <li key={u.id} className="rounded-card border border-line p-3 text-sm">
                  <p className="text-xs text-muted">
                    {u.date} · {POST_KIND_LABEL[u.kind][L]}
                    {u.stage ? ` · ${STAGE[u.stage][L]}` : ''}
                    {typeof u.progressPct === 'number' ? ` · ${u.progressPct}%` : ''}
                    {u.audience === 'owners' ? ` · ${t('для владельцев', 'owners only')}` : ''}
                  </p>
                  <p className="font-semibold text-ink">{text.title}</p>
                  {text.body && <p className="whitespace-pre-line text-body">{text.body}</p>}
                  {u.photos && u.photos.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {u.photos.slice(0, 4).map((src) => (
                        <img key={src} src={src} alt="" loading="lazy" className="h-20 w-28 rounded-ctl object-cover" />
                      ))}
                    </div>
                  )}
                  {u.attachments && u.attachments.length > 0 && (
                    <p className="mt-1 flex flex-wrap gap-x-3 text-xs">
                      {u.attachments
                        .filter((a) => !(u.photos ?? []).includes(a.url))
                        .map((a) => (
                          <a key={a.url} href={a.url} target="_blank" rel="noopener noreferrer" className="text-brand hover:underline">
                            {a.name}
                          </a>
                        ))}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
          {feed.length > 3 && (
            <button type="button" onClick={() => setShowAllUpdates((v) => !v)} className="mt-2 text-xs font-semibold text-brand hover:underline">
              {showAllUpdates ? t('Свернуть', 'Show less') : t(`Показать все (${feed.length})`, `Show all (${feed.length})`)}
            </button>
          )}
        </div>
      )}

      {documents.length > 0 && (
        <div>
          <h3 className="mb-2 text-sm font-semibold text-ink">{t('Документы', 'Documents')}</h3>
          <ul className="grid gap-2 md:grid-cols-2">
            {documents.map((d) => (
              <li key={d.id}>
                <a href={d.url} target="_blank" rel="noopener noreferrer" className="flex items-center justify-between rounded-ctl border border-line px-3 py-2 text-sm hover:border-brand/40">
                  <span>
                    <span className="text-xs text-muted">{DOC_TYPE_LABEL[d.docType][L]} · </span>
                    {d.title}
                  </span>
                  {d.audience === 'owners' && <span className="text-xs text-ochre">{t('владельцам', 'owners')}</span>}
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}

      {developer && (
        <div className="rounded-card bg-mist p-4">
          <div className="flex items-start gap-3">
            <Building2 className="mt-0.5 h-5 w-5 text-brand" />
            <div className="space-y-1 text-sm">
              <p className="font-semibold text-ink">
                {t('Застройщик', 'Developer')}: {developer.name}
              </p>
              <p className="text-xs text-muted">
                {t('С', 'Since')} {developer.foundedYear} · {t('сдано проектов', 'projects delivered')}: {developer.completedProjectsCount} ·{' '}
                {t('в стройке', 'building')}: {developer.activeProjectsCount} · {t('гарантия', 'warranty')}: {developer.warrantyYears} {t('лет', 'yrs')}
              </p>
              <p className="text-body">{lang === 'ru' ? developer.trackRecordSummaryRu || developer.trackRecordSummary : developer.trackRecordSummary || developer.trackRecordSummaryRu}</p>
              {verifiedReview(project.legal?.reviewedAt) && (
                <p className="inline-flex items-center gap-1 text-xs text-confirmed">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  {t('Юридические данные проверены', 'Legal facts verified')}
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-muted">{label}</dt>
      <dd className="font-semibold text-ink tabular-nums">{value}</dd>
    </div>
  );
}
