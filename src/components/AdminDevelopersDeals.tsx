import { askConfirm } from './ConfirmDialog';
import { SaleCancellation86 } from './SaleCancellation';
import { authHeaders } from '../services/ledgerClient';
import { fetchPropertyStructure } from '../services/propertyStructure';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLanguage } from '../i18n';
import { useCurrency } from '../currency';
import {
  deleteDeveloper,
  fetchDeals,
  fetchDevelopers,
  saveDeveloper,
} from '../services/projectChain';
import { DEAL_STAGE_LABEL, DEAL_STAGES, nextDealStages } from '../domain/deals';
import SaleFinance from './SaleFinance';
import { saleHundredths } from '../domain/saleFinanceInput';
import AdminDealRoom from './AdminDealRoom';
import AdminCatalogTexts from './AdminCatalogTexts';
import AdminUnitImport from './AdminUnitImport';
import AdminProjectPosts from './AdminProjectPosts';
import type { Deal, DeveloperProfile, PropertyComplex } from '../types';

interface Props {
  propertyComplexes: PropertyComplex[];
  activeDestinationId: string;
  currentUid: string;
  /** The purchase request whose deal must be shown first. */
  focusInquiry?: string;
}

type Tab = 'developers' | 'deals' | 'feed' | 'units' | 'texts';

const emptyDev = (destinationId: string): Partial<DeveloperProfile> & { name: string } => ({
  name: '',
  destinationId,
  status: 'draft',
  verifiedTier: 'boutique_verified',
  foundedYear: new Date().getFullYear(),
});

const field = 'min-h-11 w-full rounded-ctl border border-line bg-white px-3 py-2 text-sm text-ink';
const btn = 'min-h-11 rounded-ctl px-3 py-2 text-sm font-semibold';

/** Admin workspace for the chain developer → project → deal: developers, the deal pipeline, project progress feed. */
export default function AdminDevelopersDeals({ propertyComplexes, activeDestinationId, currentUid, focusInquiry }: Props) {
  const { t, lang } = useLanguage();
  const { formatPrice } = useCurrency();
  const [tab, setTab] = useState<Tab>('developers');
  const [focused, setFocused] = useState('');
  useEffect(() => {
    if (!focusInquiry) return;
    setFocused(focusInquiry);
    setTab('deals');
    setDealFilter('all');
  }, [focusInquiry]);
  const [error, setError] = useState('');

  const [developers, setDevelopers] = useState<DeveloperProfile[]>([]);
  const [draft, setDraft] = useState<(Partial<DeveloperProfile> & { name: string }) | null>(null);
  const [developerQuery,queryDevelopers]=useState('');
  const [saving,setSaving]=useState(false);
  const visibleDevelopers=developers.filter(d=>[d.name,d.specialtyArea,d.website].join(' ').toLowerCase().includes(developerQuery.trim().toLowerCase()));
  const [draftIsNew, setDraftIsNew] = useState(true);

  const [deals, setDeals] = useState<Deal[]>([]);
  const [dealFilter, setDealFilter] = useState<'open' | 'closed' | 'all'>('open');
  const [roomOpen, setRoomOpen] = useState<string | null>(null);

  const projects = useMemo(
    () => propertyComplexes.filter((c) => c.destinationId === activeDestinationId && c.dealModes.some((m) => m.startsWith('buy'))),
    [propertyComplexes, activeDestinationId]
  );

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

  const devName = (id?: string) => developers.find((d) => d.id === id)?.name || id || '—';
  const shownDeals = deals
    .filter(d => d.destinationId === activeDestinationId || (!!focused && d.inquiryId === focused))
    .filter((d) => (dealFilter === 'open' ? d.stage !== 'closed' && d.stage !== 'lost' : dealFilter === 'closed' ? d.stage === 'closed' : true))
    .sort((a, b) => (b.stageHistory?.at(-1)?.at ?? '').localeCompare(a.stageHistory?.at(-1)?.at ?? ''));

  const countByStage = (stage: Deal['stage']) => shownDeals.filter((d) => d.stage === stage).length;

  return (
    <div className="space-y-6 text-ink">
      <div className="flex flex-wrap gap-2">
        {([
          ['developers', t('Застройщики', 'Developers')],
          ['deals', t('Сделки', 'Deals')],
          ['feed', t('Новости и документы', 'Posts & documents')],
          ['units', t('Доступные квартиры и виллы', 'Unit availability')],
          ['texts', t('Переводы: яхты и авто', 'Translations: charters')],
        ] as Array<[Tab, string]>).map(([id, label]) => (
          <button
            key={id}
            type="button"
            data-developer-tab={id}
            onClick={() => setTab(id)}
            className={`${btn} ${tab === id ? 'bg-ink text-white' : 'bg-wash text-body'}`}
          >
            {label}
          </button>
        ))}
      </div>
      {error && <p role="alert" className="rounded-ctl bg-danger-50 px-3 py-2 text-sm text-danger">{error}</p>}

      {tab === 'developers' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
            <p className="text-sm text-muted">
              {t(
                'Опубликованные профили видны всем. К ним можно привязать комплексы. Черновики видны только администраторам.',
                'Published developers are public and link to projects. Drafts are visible to you only.'
              )}
            </p>
            <button
              type="button"
              className={`${btn} shrink-0 min-h-11 bg-brand-hover text-white`}
              onClick={() => {
                setDraft(emptyDev(activeDestinationId));
                setDraftIsNew(true);
              }}
            >
              {t('+ Застройщик', '+ Developer')}
            </button>
          </div>

          {draft && (
            <div className="space-y-3 rounded-card border border-line bg-mist p-4">
              <h3 className="text-lg font-semibold">{draftIsNew?t('Новый застройщик','New developer'):draft.name}</h3>
              <div className="grid gap-3 md:grid-cols-2">
                <label className="block text-sm text-body">{t('Название', 'Name')}<input className={field} autoFocus value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></label>
                <label className="text-sm">{t('Статус публикации','Publication status')}<select className={field} value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value as DeveloperProfile['status'] })}>
                  <option value="draft">{t('Черновик', 'Draft')}</option>
                  <option value="published">{t('Опубликован', 'Published')}</option>
                </select></label>
                <label className="block text-sm text-body">{t('Специализация / район', 'Specialty area')}<input className={field} value={draft.specialtyArea || ''} onChange={(e) => setDraft({ ...draft, specialtyArea: e.target.value })} /></label>
                <label className="block text-sm text-body">{t('Форма владения', 'Ownership focus')}<input className={field} value={draft.ownershipFocus || ''} onChange={(e) => setDraft({ ...draft, ownershipFocus: e.target.value })} /></label>
                <label className="block text-sm text-body">{t('Год основания', 'Founded')}<input className={field} type="number" value={draft.foundedYear ?? ''} onChange={(e) => setDraft({ ...draft, foundedYear: Number(e.target.value) })} /></label>
                <label className="block text-sm text-body">{t('Гарантия, лет', 'Warranty, years')}<input className={field} type="number" value={draft.warrantyYears ?? ''} onChange={(e) => setDraft({ ...draft, warrantyYears: Number(e.target.value) })} /></label>
                <label className="block text-sm text-body">{t('Сдано проектов', 'Completed projects')}<input className={field} type="number" value={draft.completedProjectsCount ?? ''} onChange={(e) => setDraft({ ...draft, completedProjectsCount: Number(e.target.value) })} /></label>
                <label className="block text-sm text-body">{t('Строится сейчас', 'Active projects')}<input className={field} type="number" value={draft.activeProjectsCount ?? ''} onChange={(e) => setDraft({ ...draft, activeProjectsCount: Number(e.target.value) })} /></label>
                <label className="block text-sm text-body">WhatsApp<input className={field} value={draft.whatsapp || ''} onChange={(e) => setDraft({ ...draft, whatsapp: e.target.value })} /></label>
                <label className="block text-sm text-body">{t('Сайт', 'Website')}<input className={field} value={draft.website || ''} onChange={(e) => setDraft({ ...draft, website: e.target.value })} /></label>
              </div>
                <label className="block text-sm text-body">{t('Опыт и репутация (RU)', 'Track record (RU)')}<textarea className={field} rows={2} value={draft.trackRecordSummaryRu || ''} onChange={(e) => setDraft({ ...draft, trackRecordSummaryRu: e.target.value })} /></label>
                <label className="block text-sm text-body">{t('Опыт и репутация (EN)', 'Track record (EN)')}<textarea className={field} rows={2} value={draft.trackRecordSummary || ''} onChange={(e) => setDraft({ ...draft, trackRecordSummary: e.target.value })} /></label>
              <div className="flex gap-2 bg-mist py-2">
                <button
                  type="button"
                  className={`${btn} bg-brand-hover text-white`}
                  disabled={saving||!draft.name.trim()}
                  onClick={() =>
                    guard(async () => {
                      setSaving(true);
                      try{
                      const id = draft.id || 'dev_'+crypto.randomUUID();
                      await saveDeveloper({ ...draft, id, destinationId: draft.destinationId || activeDestinationId }, draftIsNew);
                      setDraft(null);
                      queryDevelopers('');
                      await loadDevelopers();
                      }finally{setSaving(false)}
                    })
                  }
                >
                  {t('Сохранить', 'Save')}
                </button>
                <button type="button" className={`${btn} bg-wash`} disabled={saving} onClick={() => setDraft(null)}>
                  {t('Отмена', 'Cancel')}
                </button>
              </div>
              <p className="text-xs text-muted">
                {t(
                  'Чтобы привязать проект к застройщику, укажите его в студии проекта (поле «Застройщик»).',
                  'To link a project to a developer, pick the developer in the project studio.'
                )}
              </p>
            </div>
          )}

          {developers.length>1&&<label className="block text-sm">{t('Поиск по названию, району или сайту','Search name, area or website')}
            <input type="search" className={field} value={developerQuery} onChange={e=>queryDevelopers(e.target.value)}/>
            <span role="status">{t('Найдено','Found')} · {visibleDevelopers.length}</span>
          </label>}
          {developers.length === 0 && <p className="text-sm text-muted">{t('Пока нет профилей застройщиков.', 'No developers stored yet.')}</p>}
          <div className="grid gap-3 md:grid-cols-2">
            {visibleDevelopers.map((d) => {
              const linked = projects.filter((p) => (p.newDevelopmentSpecs?.developerId || p.developerId) === d.id).length;
              return (
                <div key={d.id} className="rounded-card border border-line bg-white p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold">{d.name}</p>
                      <p className="text-xs text-muted">
                        {d.status === 'published' ? t('Опубликован', 'Published') : t('Черновик', 'Draft')} · {linked}{' '}
                        {t('проектов привязано', 'linked projects')}
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        className={`${btn} bg-wash`}
                        onClick={() => {
                          setDraft({ ...d });
                          setDraftIsNew(false);
                        }}
                      >
                        {t('Изменить', 'Edit')}
                      </button>
                      <button
                        type="button"
                        className={`${btn} bg-danger-50 text-danger`}
                        disabled={linked > 0}
                        title={linked > 0 ? t('Сначала удалите связи с проектами', 'Unlink projects first') : ''}
                        onClick={async () => {if((await askConfirm(t('Удалить профиль «'+d.name+'»?', 'Delete '+d.name+'?'))))void guard(async () => { await deleteDeveloper(d.id); await loadDevelopers(); });}}
                      >
                        ×
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'deals' && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2 md:grid-cols-8">
            {[...DEAL_STAGES, 'lost' as const].map((s) => (
              <div key={s} data-stage={s} className="rounded-ctl bg-wash p-2 text-center">
                <p className="text-lg font-bold">{countByStage(s)}</p>
                <p className="text-xs text-muted">{DEAL_STAGE_LABEL[s][lang === 'ru' ? 'ru' : 'en']}</p>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={`${btn} ${dealFilter === 'open' ? 'bg-ink text-white' : 'bg-wash'}`} onClick={() => setDealFilter('open')}>
              {t('Открытые', 'Open')}
            </button>
            <button type="button" className={`${btn} ${dealFilter === 'closed' ? 'bg-ink text-white' : 'bg-wash'}`} onClick={() => setDealFilter('closed')}>
              {t('Закрытые и комиссии', 'Closed & commissions')}
            </button>
            <button type="button" className={`${btn} ${dealFilter === 'all' ? 'bg-ink text-white' : 'bg-wash'}`} onClick={() => setDealFilter('all')}>
              {t('Все', 'All')}
            </button>
          </div>
          {shownDeals.length === 0 && <p className="text-sm text-muted">{t('Сделок пока нет.', 'No deals yet.')}</p>}
          {shownDeals.map((d) => (
            <div key={d.id} data-record={d.inquiryId || d.id} className="space-y-2 rounded-card border border-line bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-semibold">
                    {d.projectCode ? `[${d.projectCode}] ` : ''}
                    {d.projectTitle}
                    {d.unitName ? ` · ${d.unitName}` : ''}
                  </p>
                  <p className="text-xs text-muted">
                    {d.clientName} · {d.clientEmail}
                    {d.clientPhone ? ` · ${d.clientPhone}` : ''}
                  </p>
                  <p className="text-xs text-muted">
                    {t('Застройщик', 'Developer')}: {devName(d.developerId)} · {t('Бюджет', 'Budget')}: {formatPrice(d.budgetUsd)}
                    {d.agreedPriceUsd ? ` · ${t('Согласовано', 'Agreed')}: ${formatPrice(d.agreedPriceUsd)}` : ''}
                  </p>
                </div>
                <span className="rounded-full bg-ink px-3 py-1 text-xs font-semibold text-white">
                  {DEAL_STAGE_LABEL[d.stage][lang === 'ru' ? 'ru' : 'en']}
                </span>
              </div>
              {nextDealStages(d.stage).length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {nextDealStages(d.stage).filter((s, i) => i < 3 || s === "lost").map((to) => (
                    <button
                      key={to}
                      type="button"
                      className={`${btn} ${to === 'lost' ? 'bg-danger-50 text-danger' : 'bg-confirmed-50 text-confirmed'}`}
                      onClick={() =>
                        guard(async () => {
                          let price: number | undefined;
                          if (to === 'reserved' || to === 'contract' || to === 'closed') {
                            const raw = window.prompt(to === 'closed'
                              ? t('Для закрытия подтвердите цену договора в USD. После закрытия её нельзя изменить.', 'Confirm the contract price in USD. It cannot be changed after closing.')
                              : t('Согласованная цена в USD. Оставьте поле пустым, чтобы пропустить.', 'Agreed price in USD. Leave blank to skip.'),
                              String(d.agreedPriceUsd ?? ''));
                            if (raw === null) return;
                            if (raw.trim() || to === 'closed') {
                              price = saleHundredths(raw) / 100;
                              if (!price) throw new Error(t('Укажите положительную цену в USD с точностью до цента.', 'Enter a positive USD price with up to two decimal places.'));
                            }
                          }
                          const reason = to === 'lost' ? window.prompt(t('Укажите причину отказа', 'Reason for cancellation')) : '';
                          if (reason === null) return;
                          if (to === 'lost' && !reason.trim()) throw new Error(t('Укажите причину отказа.', 'Enter a reason.'));
                          let physicalId: string | undefined;
                          if (!('saleUnitId' in d && d.saleUnitId) && !['viewing','lost'].includes(to)) {
                            const { units } = await fetchPropertyStructure(d.projectId);
                            if (units.length) {
                              const available = units.filter(u => u.status === 'available' && u.offers.some(o => o.mode === 'sale')
                                && (!d.unitId || d.unitId === u.id || d.unitId === u.typeId)
                                && (!d.phaseId || d.phaseId === u.phaseId) && (!d.buildingId || d.buildingId === u.buildingId));
                              if (!available.length) throw new Error(t('Нет свободных квартир для этой заявки.', 'No matching units available.'));
                              const code = window.prompt(t('Введите номер квартиры или ID из скобок', 'Select unit by code') + '\n' + available.slice(0, 30).map(u => u.unitCode+' ('+u.id+')').join(', '), available.length === 1 ? available[0].unitCode : '');
                              if (code === null) return;
                              const matches = available.filter(u => u.unitCode === code.trim() || u.id === code.trim());
                              if (matches.length !== 1) throw new Error(t('Проверьте номер квартиры или укажите её уникальный ID.', 'Check the unit code or enter its unique ID.'));
                              physicalId = matches[0].id;
                            }
                          }
                          const response = await fetch('/api/admin/sale-finance', {
                            method: 'POST', headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
                            body: JSON.stringify({ action: 'transition', dealId: d.id, from: d.stage, version: d.stageHistory.length,
                              previousPrice: d.agreedPriceUsd, to, price, reason, physicalId }),
                          });
                          if (!response.ok) {
                            const messages: Record<string,string> = {
                              overdue: t('Есть просроченные платежи. Проверьте график.', 'Review overdue payments.'),
                              balance: t('Платежи не сходятся с ценой договора.', 'Payments do not match the contract price.'),
                              snags: t('Закройте замечания по передаче квартиры.', 'Resolve open handover items.'),
                              refund: t('Есть оплаченные взносы. Откройте «Расторжение договора» в комнате сделки.', 'Paid instalments require manual refund review.'),
                              ownership: t('Сначала проверьте права собственника.', 'Review ownership first.'),
                              unavailable: t('Квартира недоступна. Обновите список.', 'Unit unavailable. Refresh the list.'),
                            };
                            const { error } = await response.json();
                            throw new Error(messages[error] || t('Не удалось изменить этап. Обновите данные и проверьте сделку.', 'Could not advance. Refresh and review the deal.'));
                          }
                          await loadDeals();
                        })
                      }
                    >
                      → {DEAL_STAGE_LABEL[to][lang === 'ru' ? 'ru' : 'en']}
                    </button>
                  ))}
                </div>
              )}
              <button type="button" className={`${btn} bg-wash text-body`} onClick={() => setRoomOpen(roomOpen === d.id ? null : d.id)}>
                {roomOpen === d.id ? t('Скрыть комнату сделки', 'Hide deal room') : d.stage === 'closed' ? t('Комиссия и документы сделки', 'Commission & deal documents') : t('Комната сделки: платежи, встречи, документы', 'Deal room: payments, meetings, documents')}
              </button>
              {roomOpen === d.id && d.stage === 'closed' && <div key={d.id}><SaleFinance deal={d} /></div>}
              {roomOpen === d.id && d.stage !== 'lost' && 'saleUnitId' in d && !!d.saleUnitId && <SaleCancellation86 dealId={d.id} reload={loadDeals} />}
              {roomOpen === d.id && <AdminDealRoom deal={d} currentUid={currentUid} />}
            </div>
          ))}
        </div>
      )}

      {tab === 'feed' && <AdminProjectPosts projects={projects} />}
      {tab === 'units' && <AdminUnitImport projects={projects} currentUid={currentUid} />}
      {tab === 'texts' && <AdminCatalogTexts currentUid={currentUid} />}
    </div>
  );
}
