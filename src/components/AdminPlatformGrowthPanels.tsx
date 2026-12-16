import {askConfirm} from './ConfirmDialog'
import { PartnerStatusControl } from './PartnerStatusControl';
import {firstListing,assignmentReview} from '../domain/partnerJourney'
import {catalogTrack} from '../domain/partnerScope';
import {partnerStaffNote} from '../services/firestoreService';
import {reviewRevision,partnerCapability} from '../domain/partnerQueue';
import { isPromoActiveNow } from '../utils/platformRegistries';
import { needsCalendarReview, invoiceReportingStatus, invoiceUsd, type MonthBasis } from '../domain/financialSummary';
import { calendarResponse, commissionLedger } from '../domain/commissionLedger';
import React, { useMemo, useState } from 'react';
import {
  Megaphone,
  Users,
  Wallet,
  Plus,
  Trash2,
  CheckCircle2,
  Clock,
  ShieldCheck,
  MessageCircle,
  Sparkles,
  Power,
} from 'lucide-react';
import {
  BookingRecord,
  CatalogOffering,
  DestinationConfig,
  Invoice,
  PartnerAccount,
  PlatformPromotion,
  PlatformRegistriesState,
  PromoPlacement,
  PromoTargetType,
  PropertyComplex,
  ServiceProvider,
} from '../types';
import { useLanguage } from '../i18n';
import type { ListingAssignment } from '../services/firestoreService';
import { useCurrency } from '../currency';

import { enumLabel } from '../utils/enumLabels';

interface AdminPlatformGrowthPanelsProps {
  mode: 'partners' | 'promos' | 'commissions';
  synced: boolean;
  destinations: DestinationConfig[];
  activeDestinationId: string;
  registries: PlatformRegistriesState;
  partnerAccounts: PartnerAccount[];
  promotions: PlatformPromotion[];
  propertyComplexes: PropertyComplex[];
  catalogOfferings: CatalogOffering[];
  catalogVerticals?: import('../types').CatalogVertical[];
  serviceProviders: ServiceProvider[];
  bookings: BookingRecord[];
  invoices: Invoice[];
  onUpdatePartner: (params: {
    partnerId: string;
    status: PartnerAccount['status'];
    verificationTier: PartnerAccount['verificationTier'];
    commissionOverridePct?: number | null;
    adminNotes?: string;
    expectedRevision?: string;
    staffNote?: string;
    assignListings?: ListingAssignment[];
  }) => Promise<void>;
  onUpsertPromotion: (promo: Omit<PlatformPromotion, 'id'> & { id?: string }) => Promise<void>;
  onDeletePromotion: (promoId: string) => Promise<void>;
  onConfirmPartnerBooking: (params: {
    bookingId: string;
    decision: 'available' | 'unavailable';
  }) => Promise<void>;
}

export default function AdminPlatformGrowthPanels({
  mode,
  synced,
  destinations,
  activeDestinationId,
  registries,
  partnerAccounts,
  promotions,
  propertyComplexes,
  catalogOfferings,
  catalogVerticals = [],
  serviceProviders,
  bookings,
  invoices,
  onUpdatePartner,
  onUpsertPromotion,
  onDeletePromotion,
  onConfirmPartnerBooking,
}: AdminPlatformGrowthPanelsProps) {
  const { t } = useLanguage();
  const { formatPrice } = useCurrency();

  // Partner CRM inline edits
  const [monthBasis, setMonthBasis] = useState<MonthBasis>('dateCreated');
  const [invoiceMonth, setInvoiceMonth] = useState('');
  const ledger = useMemo(
    () => mode === 'commissions' && synced ? commissionLedger(invoices, monthBasis, invoiceMonth) : null,
    [mode, synced, invoices, monthBasis, invoiceMonth],
  );
  const [now, setNow] = useState(Date.now);
  React.useEffect(() => {
    if (mode !== 'commissions' || !synced) return;
    const tick = () => setNow(Date.now());
    tick();
    const timer = window.setInterval(tick, 30_000);
    return () => window.clearInterval(timer);
  }, [mode, synced]);
  const [partnerSearch, setPartnerSearch] = useState('');
  const [calendarError, setCalendarError] = useState(false);
  const [partnerFilter, setPartnerFilter] = useState<'all' | PartnerAccount['status']>('all');
  const [partnerEdits, setPartnerEdits] = useState<
    Record<
      string,
      {
        commissionOverridePct: string;
        verificationTier: PartnerAccount['verificationTier'];
        adminNotes: string;
        expectedRevision: string;
        staffNote?: string;
      }
    >
  >({});
  const [partnerError, setPartnerError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [assignByPartner, setAssignByPartner] = useState<Record<string, string[]>>({});

  /** Listings a partner of this track can take over; key = `${collection}:${id}`. */
  const listingsForTrack = (acc: PartnerAccount) => {
    if (acc.track === 'property_owner') {
      return propertyComplexes.filter(row => row.destinationId === acc.destinationId && (!row.partnerId || row.partnerId === acc.id)).map((p) => ({ key: `properties:${p.id}`, title: `${p.title} · ${p.area}`, source:p,approvalStatus:p.approvalStatus,ownerId: p.ownerId, partnerId: p.partnerId }));
    }
    const offerings = catalogOfferings.filter(row => row.destinationId === acc.destinationId &&
      (!row.partnerId || row.partnerId === acc.id) &&
      catalogTrack(catalogVerticals.find(v=>v.id===row.verticalId&&v.isActive)?.group)===acc.track)
      .map(o=>({key:'catalogOfferings:'+o.id,title:o.title+' · '+o.area,source:o,approvalStatus:o.approvalStatus,ownerId:o.ownerId,partnerId:o.partnerId}));
    if(acc.track==='experience_operator')return offerings;
    return [...offerings, ...serviceProviders.filter(row => row.destinationId === acc.destinationId && (!row.partnerId || row.partnerId === acc.id)).map((sp) => ({ key: `serviceProviders:${sp.id}`, title: sp.name, source:sp,approvalStatus:sp.approvalStatus,ownerId: sp.ownerId, partnerId: sp.partnerId }))];
  };

  // Promo Creator state
  const [promoDraft, setPromoDraft] = useState({
    destinationId: activeDestinationId,
    placement: 'hero_spotlight' as PromoPlacement,
    targetType: 'property' as PromoTargetType,
    targetId: propertyComplexes[0]?.id || 'all',
    title: '',
    subtitle: '',
    badgeLabel: '',
    discountPct: 10,
    promoCode: '',
    ctaLabel: 'Inspect Offer',
    priority: 90,
    startDate: new Date().toISOString().split('T')[0],
    endDate: '',
  });
  const [promoError, setPromoError] = useState('');
  const [savingPromo, setSavingPromo] = useState(false);

  const targetOptions = useMemo(() => {
    if (promoDraft.targetType === 'property') {
      return propertyComplexes.map((p) => ({ id: p.id, title: `${p.title} (${p.area})` }));
    }
    if (promoDraft.targetType === 'experience') {
      return catalogOfferings.map((o) => ({ id: o.id, title: `${o.title} (${o.area})` }));
    }
    if (promoDraft.targetType === 'service') {
      return serviceProviders.map((s) => ({ id: s.id, title: `${s.name} (${enumLabel(s.category, t)})` }));
    }
    return destinations.map((d) => ({ id: d.id, title: `${d.name}, ${d.country}` }));
  }, [promoDraft.targetType, propertyComplexes, catalogOfferings, serviceProviders, destinations]);

  const handleSavePartnerDecision = async (
    acc: PartnerAccount,
    nextStatus: PartnerAccount['status']
  ) => {
    const draft = partnerEdits[acc.id];
    if(busyId)return;
    const rawRate = draft?.commissionOverridePct;
    setPartnerError('');
    const parsedRate = rawRate === undefined ? undefined : rawRate.trim() === '' ? null : Number(rawRate);
    if (typeof parsedRate === 'number' && (!Number.isFinite(parsedRate) || parsedRate < 0 || parsedRate > 50)) {
      setPartnerError(t('Укажите комиссию от 0 до 50%.', 'Enter a commission between 0 and 50%.'));
      return;
    }
    const selectedTier = draft?.verificationTier ?? acc.verificationTier;
    if(nextStatus==='rejected'&&!(draft?.adminNotes??acc.adminNotes)?.trim()){
      setPartnerError(t('Укажите в ответе заявителю, что нужно исправить.','Explain what needs to change in the applicant feedback.'))
      return
    }
    const tier = nextStatus === 'approved' && selectedTier === 'pending_review' ? 'verified_partner' : selectedTier;
    setBusyId(acc.id);
    try {
      const options=listingsForTrack(acc)
      const links=assignmentReview(acc,options,nextStatus==='approved'?assignByPartner[acc.id]||[]:[])
      const transfers=links.filter(l=>l.transfer)
      if(transfers.length&&!await askConfirm(
        t('Изменить владельца этих предложений? Условия нового партнёра будут применяться к будущим заказам.','Change ownership of these listings? New partner terms apply to future orders.')+
        '\n'+acc.companyName+' · '+acc.destinationId+'\n'+transfers.map(l=>options.find(o=>o.key===l.key)?.title+' · '+l.key+' · '+l.ownerId+' → '+acc.userId).join('\n')
      ))return
      await onUpdatePartner({
        partnerId: acc.id,
        expectedRevision: draft?.expectedRevision ?? reviewRevision(acc),
        staffNote: draft?.staffNote,
        status: nextStatus,
        verificationTier: tier,
        commissionOverridePct: parsedRate,
        adminNotes: draft?.adminNotes ?? acc.adminNotes,
        assignListings:
          nextStatus === 'approved'
            ? links.map(({key,ownerId}) => {
                const separator=key.indexOf(':');
                return { collection: key.slice(0,separator) as ListingAssignment['collection'], id:key.slice(separator+1), expectedOwnerId:ownerId };
              })
            : undefined,
      });
      setAssignByPartner((prev) => ({ ...prev, [acc.id]: [] }));
      setPartnerEdits(prev=>{const next={...prev};delete next[acc.id];return next});
    } catch {
      setPartnerError(t('Не удалось подтвердить изменение условий. Обновите список.', 'Change not confirmed. Refresh the list.'));
    } finally {
      setBusyId(null);
    }
  };

  const handleCreatePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    setPromoError('');
    if (!promoDraft.title.trim() || !promoDraft.endDate || promoDraft.endDate < promoDraft.startDate) {
      setPromoError(t('Проверьте название и даты акции.', 'Check campaign headline and dates.'));
      return;
    }
    const matchedTarget = targetOptions.find((o) => o.id === promoDraft.targetId);
    setSavingPromo(true);
    try {
      await onUpsertPromotion({
        destinationId: promoDraft.destinationId,
        placement: promoDraft.placement,
        targetType: promoDraft.targetType,
        targetId: promoDraft.targetId || 'all',
        targetTitle: matchedTarget?.title || promoDraft.title.trim(),
        title: promoDraft.title.trim(),
        subtitle:
          promoDraft.subtitle.trim() ||
          promoDraft.title.trim(),
        badgeLabel: promoDraft.badgeLabel.trim() || 'Featured',
        discountPct: Math.max(0, Number(promoDraft.discountPct) || 0),
        promoCode: promoDraft.promoCode.trim().toUpperCase() || undefined,
        ctaLabel: promoDraft.ctaLabel.trim() || 'View Offer',
        priority: Math.max(0, Number(promoDraft.priority) || 50),
        startDate: promoDraft.startDate,
        endDate: promoDraft.endDate,
        isActive: true,
      });
      setPromoDraft((prev) => ({ ...prev, title: '', subtitle: '', promoCode: '' }));
    } catch {
      setPromoError(t('Публикация не подтверждена. Проверьте список акций.', 'Publication not confirmed. Check campaigns.'));
    } finally {
      setSavingPromo(false);
    }
  };

  // --- MODE 1: PARTNER CRM & APPROVALS ---
  if (mode === 'partners') {
    const filteredPartners = partnerAccounts.filter((p) => {
      if (partnerFilter !== 'all' && p.status !== partnerFilter) return false;
      const term = partnerSearch.trim().toLowerCase();
      return !term || [p.id, p.companyName, p.contactName, p.email, p.phone]
        .some(value => value?.toLowerCase().includes(term));
    });

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="text-card text-ink flex items-center gap-2">
              <Users className="w-4 h-4 text-brand" />
              <span>{t('Партнёры и заявки на сотрудничество', 'Partner CRM & Tiered Approvals')}</span>
            </h3>
            <p className="text-xs text-muted mt-0.5">
              {t(
                'Проверяйте заявки собственников и управляющих. Для каждого партнёра можно указать уровень проверки и ставку комиссии.',
                'Approve property owners and local operators, assign verification tiers, and set custom partner commission overrides.'
              )}
            </p>
          </div>

          <div className="inline-flex flex-wrap items-center gap-1 bg-mist p-1 rounded-lg border border-line text-xs">
            {(['all', 'pending', 'approved', 'rejected','suspended'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setPartnerFilter(st)}
                className={`px-3 py-1 rounded-md capitalize transition-colors cursor-pointer ${
                  partnerFilter === st
                    ? 'bg-wash text-brand font-medium'
                    : 'text-muted hover:text-ink'
                }`}
              >
                {st==='all'?t('Все','All'):enumLabel(st,t)}
              </button>
            ))}
          </div>
        </div>

        <label className="block text-sm text-ink">
          {t('Поиск по компании, контакту, телефону, почте или ID', 'Search company, contact, phone, email or ID')}
          <input type="search" value={partnerSearch} onChange={e => setPartnerSearch(e.target.value)}
            className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2" />
        </label>
        {partnerError && <p role="alert">{partnerError}</p>}
        {filteredPartners.length === 0 ? (
          <div className="bg-mist border border-line rounded-xl p-10 text-center space-y-2">
            <p className="text-sm font-medium text-ink">
              {t('Нет заявок по выбранным условиям', 'No matching applications')}
            </p>
            <p className="text-xs text-muted">
              {t(
                'Здесь появятся заявки из раздела «Стать партнёром».',
                'Incoming owners and service providers submit through the public Become a Partner portal.'
              )}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredPartners.map((acc) => {
              const draft = partnerEdits[acc.id] || {
                commissionOverridePct:
                  typeof acc.commissionOverridePct === 'number'
                    ? String(acc.commissionOverridePct)
                    : '',
                verificationTier: acc.verificationTier,
                adminNotes: acc.adminNotes || '',
                expectedRevision:reviewRevision(acc),
                staffNote:undefined,
              };
              const options=listingsForTrack(acc)
              const milestone=firstListing(acc,options.map(o=>({...o,createdAt:'createdAt' in o.source?o.source.createdAt:undefined})))
              const stale=draft.expectedRevision!==reviewRevision(acc);
              const isBusy = !!busyId || stale;
              const editable=acc.status==='approved'||acc.status==='pending';
              const phone = (acc.whatsapp || acc.phone || '').replace(/[ ()-]/g, '');
              const validPhone = /^\+?[1-9]\d{7,14}$/.test(phone);

              return (
                <div
                  key={acc.id}
                  className="bg-mist border border-line rounded-xl p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display font-semibold text-base text-ink">
                          {acc.companyName}
                        </span>
                        <span className="text-ink/25">·</span>
                        <span className="text-xs font-mono text-brand uppercase">
                          {partnerCapability(acc)==='management_company'?t('Управляющая компания','Property management company'):enumLabel(acc.track, t)}
                        </span>
                        <span className="text-ink/25">·</span>
                        <span
                          className={`text-xs font-mono font-semibold uppercase ${
                            acc.status === 'approved'
                              ? 'text-confirmed'
                              : acc.status === 'pending'
                                ? 'text-ochre'
                                : 'text-danger'
                          }`}
                        >
                          {enumLabel(acc.status, t)}
                        </span>
                      </div>
                      <div className="text-xs text-muted">
                        {acc.contactName} · {acc.email} · {acc.phone} · {acc.destinationId} (
                        {acc.districtsServed.join(', ') || t('район не указан','district unspecified')}) · {acc.unitOrServiceCount}{' '}
                        {t('позиций', 'listings')}
                      </div>
                    </div>

                    {validPhone && <a
                      href={`https://wa.me/${phone.replace(/^\+/, '')}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-md border border-emerald-500/30 text-confirmed hover:bg-emerald-500/10 text-xs inline-flex items-center gap-1.5"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>WhatsApp</span>
                    </a>}
                  </div>

                  <p className="text-xs text-body bg-white border border-ink/[0.06] rounded-lg p-3 leading-relaxed">
                    {acc.portfolioSummary.replace(/^\[management_company\]\s*/, '')}
                  </p>

                  {acc.status==='approved'&&<div className="rounded-lg bg-white p-3 text-sm space-y-1">
                    <p>{t('По договору','Linked listings')} · {milestone.linked} · {t('Опубликовано','Published')} · {milestone.live} · {t('На проверке','Pending review')} · {milestone.pending}</p>
                    {milestone.minutes!==undefined&&<p>{t('От заявки до создания первого связанного предложения, мин','Application to first linked listing creation, minutes')} · {milestone.minutes}</p>}
                    {milestone.unlinked>0?<p>{t('Предложения заявителя без привязки к договору. Проверьте компанию перед назначением.','Applicant listings without an agreement. Check the company before linking.')} · {milestone.unlinked}</p>
                      :!milestone.linked&&<p>{t('Пригласите партнёра создать первое предложение в кабинете.','Invite the partner to create a first listing in their workspace.')}</p>}
                  </div>}
                  {stale&&<p role="alert">{t('Анкета изменилась. Проверьте актуальные данные перед решением.','Application changed. Review the latest details first.')}
                    <button type="button" className="ml-2 min-h-11 underline" onClick={()=>{
                      setPartnerEdits(prev=>{const next={...prev};delete next[acc.id];return next});
                      setAssignByPartner(prev=>({...prev,[acc.id]:[]}))
                    }}>{t('Загрузить актуальные данные','Discard draft and reload')}</button></p>}
                  <fieldset disabled={!editable||isBusy} className="grid min-w-0 grid-cols-1 md:grid-cols-4 gap-3 text-xs items-end">
                    <label className="space-y-1">
                      <span className="text-muted block">
                        {t('Уровень верификации', 'Verification Tier')}
                      </span>
                      <select
                        value={draft.verificationTier}
                        onChange={(e) =>
                          setPartnerEdits({
                            ...partnerEdits,
                            [acc.id]: {
                              ...draft,
                              verificationTier: e.target.value as PartnerAccount['verificationTier'],
                            },
                          })
                        }
                        className="w-full bg-white border border-ink/[0.1] rounded-md px-2.5 py-2 text-ink"
                      >
                        <option value="pending_review">{t('На проверке', 'Pending Review')}</option>
                        <option value="verified_partner">{t('Проверенный партнёр', 'Verified Partner')}</option>
                        <option value="exclusive_managed">{t('Под нашим управлением', 'Exclusive Managed')}</option>
                      </select>
                    </label>

                    <label className="space-y-1">
                      <span className="text-muted block">
                        {t('Инд. комиссия % (пусто = дефолт)', 'Custom Commission % (blank = default)')}
                      </span>
                      <input
                        type="number"
                        min={0}
                        max={50}
                        step={0.5}
                        placeholder="e.g. 10"
                        value={draft.commissionOverridePct}
                        onChange={(e) =>
                          setPartnerEdits({
                            ...partnerEdits,
                            [acc.id]: { ...draft, commissionOverridePct: e.target.value },
                          })
                        }
                        className="w-full bg-white border border-ink/[0.1] rounded-md px-2.5 py-2 font-mono tabular-nums text-brand"
                      />
                    </label>

                    <label className="space-y-1">
                      <span className="text-muted block">{t('Ответ партнёру · виден заявителю', 'Feedback visible to the applicant')}</span>
                      <input
                        type="text"
                        maxLength={1000} placeholder={t('Что уточнить или исправить?', 'What should the applicant clarify?')}
                        value={draft.adminNotes}
                        onChange={(e) =>
                          setPartnerEdits({
                            ...partnerEdits,
                            [acc.id]: { ...draft, adminNotes: e.target.value },
                          })
                        }
                        className="w-full bg-white border border-ink/[0.1] rounded-md px-2.5 py-2 text-ink"
                      />
                    </label>

                    {draft.staffNote===undefined?<button type="button" className="min-h-11 underline" onClick={async()=>{
                      try{
                        const text=await partnerStaffNote(acc.id);
                        setPartnerEdits(prev=>({...prev,[acc.id]:{...(prev[acc.id]??draft),staffNote:text}}))
                      }catch{setPartnerError(t('Не удалось открыть внутреннюю заметку.','Could not load private note.'))}
                    }}>{t('Открыть внутреннюю заметку','Open private staff note')}</button>:
                      <label>{t('Только для администраторов','Admins only')}
                        <textarea maxLength={1000} value={draft.staffNote} className="block w-full border rounded-lg p-2"
                          onChange={e=>setPartnerEdits({...partnerEdits,[acc.id]:{...draft,staffNote:e.target.value}})}/>
                      </label>}
                    <div className="space-y-1 sm:col-span-2">
                      <span className="text-muted block">
                        {t('После сохранения выбранные предложения перейдут партнёру. Его условия начнут действовать только для новых заказов.', 'Link to agreement. Saving transfers selected listings to this partner and applies their terms to future orders.')}
                      </span>
                      <div className="max-h-36 overflow-y-auto rounded-md border border-ink/[0.1] divide-y divide-[#14171A]/[0.06]">
                        {options.sort((a,b)=>Number(b.ownerId===acc.userId)-Number(a.ownerId===acc.userId)).map((item) => {
                          const owned = item.ownerId === acc.userId && item.partnerId === acc.id;
                          const picked = (assignByPartner[acc.id] || []).includes(item.key);
                          return (
                            <label key={item.key} className="flex items-center gap-2 px-2.5 py-1.5 cursor-pointer">
                              <input
                                type="checkbox"
                                disabled={owned||!!item.partnerId||!item.ownerId||(!picked&&(assignByPartner[acc.id]?.length??0)>=100)}
                                checked={owned || picked}
                                onChange={(e) => {
                                  setPartnerEdits(prev=>({...prev,[acc.id]:prev[acc.id]??draft}));
                                  setAssignByPartner((prev) => {
                                    const cur = prev[acc.id] || [];
                                    return {
                                      ...prev,
                                      [acc.id]: e.target.checked ? [...cur, item.key] : cur.filter((k) => k !== item.key),
                                    };
                                  })
                                }}
                              />
                              <span className="break-words min-w-0">{item.title} · {item.key}
                                {item.ownerId&&item.ownerId!==acc.userId&&<span className="block text-amber-800">{t('Смена владельца','Owner transfer')} · {item.ownerId}</span>}
                              </span>
                              {!owned && item.ownerId === acc.userId && <span>{t('Без договора','Unlinked')}</span>}
                              {owned && <span className="ml-auto text-xs text-emerald-500">{t('Уже у партнёра', 'Assigned')}</span>}
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {editable&&<button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleSavePartnerDecision(acc, 'approved')}
                        className="flex-1 px-3 py-2 bg-brand hover:bg-brand-hover disabled:opacity-50 text-white font-semibold rounded-md cursor-pointer"
                      >
                        {acc.status === 'approved'
                          ? t('Сохранить', 'Save Terms')
                          : t('Одобрить', 'Approve')}
                      </button>}
                      {acc.status === 'pending' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleSavePartnerDecision(acc, 'rejected')}
                          className="px-3 py-2 border border-rose-500/30 text-danger hover:bg-rose-500/10 rounded-md cursor-pointer"
                        >
                          {t('Отклонить', 'Reject')}
                        </button>
                      )}
                    </div>
                  </fieldset>
                  {(acc.status === 'approved' || acc.status === 'suspended') && (
                    <PartnerStatusControl key={reviewRevision(acc)} account={acc} disabled={isBusy}
                      listings={options.filter(item => item.partnerId === acc.id || (item.ownerId === acc.userId && !item.partnerId))} />
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // --- MODE 2: ADMIN PROMO MANAGER ---
  if (mode === 'promos') {
    return (
      <div className="space-y-6">
        <div>
          <h3 className="text-card text-ink flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-brand" />
            <span>{t('Акции и оформление каталога', 'Admin Promo & Merchandising Manager')}</span>
          </h3>
          <p className="text-xs text-muted mt-0.5">
            {t(
              'Разместите баннер на главной, закрепите предложения в начале списка или добавьте скидку в нужном разделе.',
              'Launch Hero Spotlights, pin Featured listings to the top of grids, and attach time-bounded Promotional Deals across destinations.'
            )}
          </p>
        </div>

        {promoError && <p role="alert">{promoError}</p>}
        {/* Create Campaign Form */}
        <form
          onSubmit={handleCreatePromo}
          className="bg-mist border border-line rounded-xl p-5 space-y-4 text-xs"
        >
          <div className="flex items-center gap-2 font-display font-semibold text-sm text-brand">
            <Sparkles className="w-4 h-4" />
            <span>{t('Создать акцию', 'Launch New Promotion Campaign')}</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <label className="space-y-1">
              <span className="text-muted block">{t('Формат размещения', 'Placement Surface')}</span>
              <select
                value={promoDraft.placement}
                onChange={(e) =>
                  setPromoDraft({ ...promoDraft, placement: e.target.value as PromoPlacement })
                }
                className="w-full bg-white border border-ink/[0.1] rounded-md px-2.5 py-2 text-ink"
              >
                <option value="hero_spotlight">{t('Баннер на главной', 'Hero Spotlight Banner')}</option>
                <option value="featured_pin">{t('Закреплённый бейдж', 'Featured Pinned Badge')}</option>
                <option value="special_deal">{t('Акция / спецпредложение', 'Promotional Deal / Offer')}</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-muted block">{t('Локация', 'Destination')}</span>
              <select
                value={promoDraft.destinationId}
                onChange={(e) => setPromoDraft({ ...promoDraft, destinationId: e.target.value })}
                className="w-full bg-white border border-ink/[0.1] rounded-md px-2.5 py-2 text-ink"
              >
                <option value="all">{t('Все локации', 'All Destinations')}</option>
                {destinations.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-muted block">{t('Тип объекта', 'Target Vertical')}</span>
              <select
                value={promoDraft.targetType}
                onChange={(e) =>
                  setPromoDraft({
                    ...promoDraft,
                    targetType: e.target.value as PromoTargetType,
                    targetId: 'all',
                  })
                }
                className="w-full bg-white border border-ink/[0.1] rounded-md px-2.5 py-2 text-ink"
              >
                <option value="property">{t('Объект / проект', 'Property / Project')}</option>
                <option value="experience">{t('Впечатление / чартер', 'Experience / Charter')}</option>
                <option value="service">{t('Локальная услуга', 'Local Service')}</option>
                <option value="destination">{t('Кампания по направлению', 'Destination Campaign')}</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-muted block">{t('Целевой листинг', 'Target Listing')}</span>
              <select
                value={promoDraft.targetId}
                onChange={(e) => setPromoDraft({ ...promoDraft, targetId: e.target.value })}
                className="w-full bg-white border border-ink/[0.1] rounded-md px-2.5 py-2 text-ink"
              >
                <option value="all">{t('Любой / Категория целиком', 'General / Category-Wide')}</option>
                {targetOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.title}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <label className="space-y-1 md:col-span-2">
              <span className="text-muted block">{t('Заголовок оффера *', 'Campaign Headline *')}</span>
              <input
                type="text"
                required
                placeholder={t(
                  'Например, «Скидка 15 % при раннем бронировании виллы в Банг-Тао»',
                  'e.g. Early-Season Bang Tao Villa Privilege -15% + Fast-Track'
                )}
                value={promoDraft.title}
                onChange={(e) => setPromoDraft({ ...promoDraft, title: e.target.value })}
                className="w-full bg-white border border-ink/[0.1] rounded-md px-3 py-2 text-ink"
              />
            </label>

            <label className="space-y-1">
              <span className="text-muted block">{t('Текст бейджа', 'Editorial Tag')}</span>
              <input
                type="text"
                value={promoDraft.badgeLabel}
                onChange={(e) => setPromoDraft({ ...promoDraft, badgeLabel: e.target.value })}
                className="w-full bg-white border border-ink/[0.1] rounded-md px-3 py-2 text-brand font-mono"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
            <label className="space-y-1">
              <span className="text-muted block">{t('Скидка %', 'Discount %')}</span>
              <input
                type="number"
                min={0}
                max={80}
                value={promoDraft.discountPct}
                onChange={(e) => setPromoDraft({ ...promoDraft, discountPct: Number(e.target.value) })}
                className="w-full bg-white border border-ink/[0.1] rounded-md px-2.5 py-2 font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-muted block">{t('Промокод', 'Promo Code')}</span>
              <input
                type="text"
                placeholder="PHUKET15"
                value={promoDraft.promoCode}
                onChange={(e) =>
                  setPromoDraft({ ...promoDraft, promoCode: e.target.value.toUpperCase() })
                }
                className="w-full bg-white border border-ink/[0.1] rounded-md px-2.5 py-2 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-muted block">{t('Старт', 'Start Date')}</span>
              <input
                type="date" required
                value={promoDraft.startDate}
                onChange={(e) => setPromoDraft({ ...promoDraft, startDate: e.target.value })}
                className="w-full bg-white border border-ink/[0.1] rounded-md px-2.5 py-2 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-muted block">{t('Финиш', 'End Date')}</span>
              <input
                type="date" required min={promoDraft.startDate}
                value={promoDraft.endDate}
                onChange={(e) => setPromoDraft({ ...promoDraft, endDate: e.target.value })}
                className="w-full bg-white border border-ink/[0.1] rounded-md px-2.5 py-2 font-mono"
              />
            </label>
            <button
              type="submit"
              disabled={savingPromo}
              className="px-4 py-2 bg-brand hover:bg-brand-hover disabled:opacity-50 text-white font-semibold rounded-md inline-flex items-center justify-center gap-1.5 cursor-pointer h-[34px]"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{savingPromo ? '...' : t('Опубликовать', 'Publish Promo')}</span>
            </button>
          </div>
        </form>

        {/* Active & Paused Promotions List */}
        <div className="space-y-3">
          {promotions.map((promo) => (
            <div
              key={promo.id}
              className="bg-mist border border-line rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs uppercase text-brand font-semibold">
                    {promo.placement.replace('_', ' ')}
                  </span>
                  <span className="text-ink/25">·</span>
                  <span className="font-medium text-sm text-ink">{promo.title}</span>
                  {promo.discountPct ? (
                    <>
                      <span className="text-ink/25">·</span>
                      <span className="font-mono text-confirmed">-{promo.discountPct}%</span>
                    </>
                  ) : null}
                </div>
                <div className="text-muted">
                  {promo.targetTitle} · {promo.destinationId} · {promo.startDate} → {promo.endDate}
                  {promo.promoCode ? ` · Code: ${promo.promoCode}` : ''}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onUpsertPromotion({ ...promo, isActive: !promo.isActive })}
                  className={`px-3 py-1.5 rounded-md border inline-flex items-center gap-1.5 cursor-pointer ${
                    promo.isActive
                      ? 'border-emerald-500/30 text-confirmed hover:bg-emerald-500/10'
                      : 'border-line text-muted hover:text-ink'
                  }`}
                >
                  <Power className="w-3.5 h-3.5" />
                  <span>{!promo.isActive ? t('Пауза', 'Paused') : isPromoActiveNow(promo) ? t('Активна', 'Active') : promo.startDate > new Date().toISOString().slice(0, 10) ? t('Запланирована', 'Scheduled') : t('Завершена', 'Ended')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDeletePromotion(promo.id)}
                  className="p-1.5 rounded-md border border-ink/[0.1] text-muted hover:text-danger cursor-pointer"
                  aria-label={t('Удалить акцию', 'Delete promotion')}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // --- MODE 3: COMMISSION LEDGER & HYBRID CALENDAR QUEUE ---
  if (!ledger) return (
    <div role="status" className="rounded-xl bg-amber-50 p-4">
      {t('Ждём подтверждения данных. Комиссии и очередь бронирований пока скрыты.',
        'Waiting for verified data. Commissions and booking reviews are temporarily hidden.')}
      <button type="button" className="underline min-h-11 px-2" onClick={() => window.location.reload()}>
        {t('Перезагрузить страницу', 'Reload page')}
      </button>
    </div>
  );
  const { rows, totals, refunded, invalid, undated, months } = ledger;
  const effectiveTakeRate = totals?.paid > 0 ? ((totals.commission / totals.paid) * 100).toFixed(1) : '0.0';
  const pendingPartnerBookings = bookings.filter(needsCalendarReview);
  const regionalBookings = pendingPartnerBookings.filter(b => b.destinationId === activeDestinationId);
  const reviewDates = async (bookingId: string, decision: 'available' | 'unavailable') => {
    setCalendarError(false);
    setBusyId(bookingId);
    try {
      await onConfirmPartnerBooking({ bookingId, decision });
    } catch {
      setCalendarError(true);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h3 className="text-card text-ink flex items-center gap-2">
          <Wallet className="w-4 h-4 text-brand" />
          <span>
            {t(
              'Комиссии и сроки подтверждения брони',
              'Commission Revenue Ledger & Hybrid Calendar SLA Queue'
            )}
          </span>
        </h3>
        <p className="text-xs text-muted mt-0.5">
          {t(
            'Счета по всем регионам. Очередь подтверждения дат по выбранному региону',
            'Invoices cover all regions. Booking reviews for the selected region'
          )} · {activeDestinationId}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        {t('Период', 'Period')}
        <select aria-label={t('Событие', 'Event')} className="rounded border p-2" value={monthBasis}
          onChange={e => { setMonthBasis(e.target.value as MonthBasis); setInvoiceMonth(''); }}>
          <option value="dateCreated">{t('Выставление счёта', 'Invoice issued')}</option>
          <option value="paidAtText">{t('Начисление партнёру', 'Payout accrued')}</option>
          <option value="refundedAtText">{t('Возврат', 'Refund')}</option>
        </select>
        <select aria-label={t('Месяц', 'Month')} className="rounded border p-2" value={invoiceMonth} onChange={e => setInvoiceMonth(e.target.value)}>
          <option value="">{t('Все месяцы', 'All months')}</option>
          {invoiceMonth && !months.includes(invoiceMonth) && <option value={invoiceMonth}>{invoiceMonth}</option>}
          {months.map(month => <option key={month} value={month}>{month}</option>)}
        </select>
        <span>{totals
          ? t('Расчёт в долларах США. Учитываем только оплаченные счета.', 'USD basis. Earnings include paid invoices only.')
          : t('Полный или частичный возврат', 'Full or partial refund')} · UTC</span>
      </div>
      {invalid > 0 && <p role="alert">
        {t('Исключены счета с неверной валютой, статусом или разбивкой суммы', 'Excluded invoices with invalid currency, status or split')} · {invalid}
      </p>}
      {undated > 0 && <p role="status">
        {t('Без даты события. Учтены только за всё время', 'Undated events are included only in all months')} · {undated}
      </p>}
      {!totals ? (
        <div className="bg-mist border border-line rounded-xl p-4">
          <span className="text-xs text-muted block">{t('Возвращено', 'Refunded')}</span>
          <span className="font-mono font-bold text-xl text-ink tabular-nums mt-1 block">{invoiceUsd(refunded)}</span>
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-mist border border-line rounded-xl p-4">
            <span className="text-xs text-muted block">{t('Оплачено', 'Paid volume')}</span>
            <span className="font-mono font-bold text-xl text-ink tabular-nums mt-1 block">
              {invoiceUsd(totals.paid)}
            </span>
            <p className="text-xs text-[#495256]">
              {t('Ожидают оплаты', 'Unpaid')} {invoiceUsd(totals.unpaid)} · {t('Удержано', 'Escrow')} {invoiceUsd(totals.escrow)} · {t('Возвращено', 'Refunded')} {invoiceUsd(refunded)}
            </p>
          </div>
          <div className="bg-mist border border-line rounded-xl p-4">
            <span className="text-xs text-muted block">
              {t('Комиссия платформы', 'Earned Platform Commission')}
            </span>
            <span className="font-mono font-bold text-xl text-brand tabular-nums mt-1 block">
              {invoiceUsd(totals.commission)}
            </span>
          </div>
          <div className="bg-mist border border-line rounded-xl p-4">
            <span className="text-xs text-muted block">
              {t('Начислено партнёрам', 'Partner payables')}
            </span>
            <span className="font-mono font-bold text-xl text-confirmed tabular-nums mt-1 block">
              {invoiceUsd(totals.payable)}
            </span>
          </div>
          <div className="bg-mist border border-line rounded-xl p-4">
            <span className="text-xs text-muted block">
              {t('Эффективная ставка', 'Blended Take Rate')}
            </span>
            <span className="font-mono font-bold text-xl text-ink tabular-nums mt-1 block">
              {effectiveTakeRate}%
            </span>
          </div>
        </div>
      )}

      {/* Hybrid Calendar SLA Confirmation Queue */}
      {regionalBookings.length > 0 && (
        <div className="bg-mist border border-brand/25 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-display font-semibold text-ink">
              <Clock className="w-4 h-4 text-brand" />
              <span>
                {t('Бронирования, которые нужно сверить с внешним календарём', 'Partner Calendar Confirmation Queue (SLA)')}
              </span>
            </div>
            <span className="text-xs font-mono text-brand">
              {regionalBookings.length} {t('бронирований', 'bookings')}
            </span>
          </div>

          <p className="text-xs">{t(
            'Здесь вы подтверждаете только даты. Для оплаты, отмены или возврата откройте реестр заказов.',
            'Availability only. Handle payment, cancellation and refunds separately in the order ledger.'
          )}</p>
          {calendarError && <p role="alert">{t('Решение не сохранено. Обновите календарь.', 'Decision not saved. Refresh the calendar.')}</p>}
          <div className="space-y-2.5">
            {regionalBookings.map((b) => {
              const { hours: slaHours, ageHours, overdue: isSlaEscalated } =
                calendarResponse(b, registries.commissions.defaultPartnerSlaHours, now);
              return (
                <div
                  key={b.id}
                  className={`rounded-lg p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs border ${
                    isSlaEscalated
                      ? 'bg-rose-500/[0.07] border-rose-500/35'
                      : 'bg-white border-ink/[0.06]'
                  }`}
                >
                  <div className="space-y-0.5">
                    <div className="font-medium text-ink flex flex-wrap items-center gap-2">
                      <span>{b.stayTitle}</span>
                      <span className="font-mono text-brand">{formatPrice(b.totalAmount)}</span>
                      {isSlaEscalated && (
                        <span className="text-xs font-semibold text-danger">
                          · {t('Срок ответа истёк', 'Overdue')} · {ageHours} {t('ч', 'h')}
                        </span>
                      )}
                      {ageHours === null && !b.calendarDecision && (
                        <span className="text-xs font-semibold text-amber-800">
                          {t('Неизвестно время заявки. Проверьте срок ответа.', 'Request time unknown. Check the response deadline.')}
                        </span>
                      )}
                    </div>
                    <div className="text-muted">
                      {b.clientName} ({b.clientEmail}) · {t("Заезд","Check-in")} {b.checkInDate} ·{' '}
                      {t('Срок ответа партнёра (ч)', 'Partner SLA (hours)')} · {slaHours} ·{' '}
                      <span className="uppercase font-mono text-ink">{enumLabel(b.status, t)}</span>
                    </div>
                  </div>

                  {b.calendarDecision === 'unavailable' ? (
                    <p className="font-semibold text-rose-800">{t(
                      'Даты заняты. Требуется решение оператора. Согласуйте с клиентом другой вариант или отмену.',
                      'Operator action required. Dates unavailable. Arrange alternatives or cancellation with the customer.'
                    )}</p>
                  ) : (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busyId !== null}
                        onClick={() => reviewDates(b.id, 'available')}
                        className="px-3 py-1.5 bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-confirmed font-medium rounded-md inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{t('Подтвердить наличие', 'Confirm Availability')}</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyId !== null}
                        onClick={() => reviewDates(b.id, 'unavailable')}
                        className="px-3 py-1.5 border border-rose-500/30 text-danger hover:bg-rose-500/10 rounded-md cursor-pointer whitespace-nowrap"
                      >
                        {t('Даты недоступны', 'Dates unavailable')}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Invoice & Commission Breakdown Table */}
      <div className="bg-mist border border-line rounded-xl overflow-hidden">
        <div className="p-4 border-b border-ink/[0.06] flex items-center justify-between">
          <span className="text-xs font-medium text-ink">
            {totals ? t('Детализация начисленных комиссий', 'Invoice & Commission Split Ledger') : t('Возвраты', 'Refunds')}
          </span>
          <span className="text-xs font-mono text-muted">
            {rows.length} {t('операций', 'records')}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-white text-muted border-b border-ink/[0.06]">
              <tr>
                <th className="py-2.5 px-4 font-medium">{t('Клиент / Ссылка', 'Client / Ref')}</th>
                <th className="py-2.5 px-4 font-medium">{t('Раздел', 'Vertical')}</th>
                {totals && <th className="py-2.5 px-4 font-medium">{t('Источник ставки', 'Rate Source')}</th>}
                <th className="py-2.5 px-4 font-medium text-right">{t('Сумма', 'Gross')}</th>
                {totals && <>
                  <th className="py-2.5 px-4 font-medium text-right">{t('Комиссия', 'Commission')}</th>
                  <th className="py-2.5 px-4 font-medium text-right">{t('Партнёру', 'Payout')}</th>
                </>}
                <th className="py-2.5 px-4 font-medium text-right">{t('Статус', 'Status')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#14171A]/[0.05]">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={totals ? 7 : 4} className="py-8 text-center text-muted">
                    {t('Нет подходящих счетов.', 'No matching invoices.')}
                  </td>
                </tr>
              ) : (
                rows.map(({ invoice: inv, date, refund }) => {
                  const pct =
                    inv.appliedCommissionPct ??
                    (inv.amount > 0 ? Math.round((inv.platformCommission / inv.amount) * 1000) / 10 : 0);
                  return (
                    <tr key={inv.id} className="hover:bg-ink/[0.02]">
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-ink">{inv.clientName}</div>
                        <div className="text-xs font-mono text-muted">{date || '—'} · {inv.referenceId}</div>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-body">
                        {(inv.verticalKey || inv.billingType).replace(/_/g, ' ')}
                      </td>
                      {totals && <td className="py-2.5 px-4 text-muted">
                        {(inv.commissionSource || 'vertical_default').replace(/_/g, ' ')} ({pct}%)
                      </td>}
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-ink">
                        {invoiceUsd(inv.amount)}
                        {refund > 0 && <span className="block text-muted">
                          {t('Возвращено', 'Refunded')} · {invoiceUsd(refund)}
                        </span>}
                      </td>
                      {totals && <>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-brand">
                          {inv.status === 'paid' ? invoiceUsd(inv.platformCommission) : '—'}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono tabular-nums text-confirmed">
                          {inv.status === 'paid' ? invoiceUsd(inv.providerPayout) : '—'}
                        </td>
                      </>}
                      <td className="py-2.5 px-4 text-right font-mono uppercase text-xs">
                        <span
                          className={
                            inv.status === 'paid'
                              ? 'text-confirmed'
                              : inv.status === 'escrow'
                                ? 'text-brand'
                                : 'text-muted'
                          }
                        >
                          {enumLabel(invoiceReportingStatus(inv), t)}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Guest Protection Policy Reminder */}
      <div className="bg-white border border-line rounded-xl p-4 flex items-start gap-3 text-xs text-muted">
        <ShieldCheck className="w-4 h-4 text-confirmed shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          {t(registries.commissions.escrowHoldPolicyRu, registries.commissions.escrowHoldPolicyEn)}
        </p>
      </div>
    </div>
  );
}
