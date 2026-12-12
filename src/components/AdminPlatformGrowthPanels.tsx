import { isPromoActiveNow } from '../utils/platformRegistries';
import { needsCalendarReview, financialSummary, invoiceReportingStatus, invoiceUsd, reportableInvoice, invoicePeriod, type MonthBasis } from '../domain/financialSummary';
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
  destinations: DestinationConfig[];
  activeDestinationId: string;
  registries: PlatformRegistriesState;
  partnerAccounts: PartnerAccount[];
  promotions: PlatformPromotion[];
  propertyComplexes: PropertyComplex[];
  catalogOfferings: CatalogOffering[];
  serviceProviders: ServiceProvider[];
  bookings: BookingRecord[];
  invoices: Invoice[];
  onUpdatePartner: (params: {
    partnerId: string;
    status: PartnerAccount['status'];
    verificationTier: PartnerAccount['verificationTier'];
    commissionOverridePct?: number | null;
    adminNotes?: string;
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
  destinations,
  activeDestinationId,
  registries,
  partnerAccounts,
  promotions,
  propertyComplexes,
  catalogOfferings,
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
      }
    >
  >({});
  const [partnerError, setPartnerError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [assignByPartner, setAssignByPartner] = useState<Record<string, string[]>>({});

  /** Listings a partner of this track can take over; key = `${collection}:${id}`. */
  const listingsForTrack = (acc: PartnerAccount) => {
    if (acc.track === 'property_owner') {
      return propertyComplexes.filter(row => row.destinationId === acc.destinationId && (!row.partnerId || row.partnerId === acc.id)).map((p) => ({ key: `properties:${p.id}`, title: `${p.title} · ${p.area}`, ownerId: p.ownerId, partnerId: p.partnerId }));
    }
    if (acc.track === 'experience_operator') {
      return catalogOfferings.filter(row => row.destinationId === acc.destinationId && (!row.partnerId || row.partnerId === acc.id)).map((o) => ({ key: `catalogOfferings:${o.id}`, title: `${o.title} · ${o.area}`, ownerId: o.ownerId, partnerId: o.partnerId }));
    }
    return serviceProviders.filter(row => row.destinationId === acc.destinationId && (!row.partnerId || row.partnerId === acc.id)).map((sp) => ({ key: `serviceProviders:${sp.id}`, title: sp.name, ownerId: sp.ownerId, partnerId: sp.partnerId }));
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
    const rawRate = draft?.commissionOverridePct;
    setPartnerError('');
    const parsedRate = rawRate === undefined ? undefined : rawRate.trim() === '' ? null : Number(rawRate);
    if (typeof parsedRate === 'number' && (!Number.isFinite(parsedRate) || parsedRate < 0 || parsedRate > 50)) {
      setPartnerError(t('Укажите комиссию от 0 до 50%.', 'Enter a commission between 0 and 50%.'));
      return;
    }
    const selectedTier = draft?.verificationTier ?? acc.verificationTier;
    const tier = nextStatus === 'approved' && selectedTier === 'pending_review' ? 'verified_partner' : selectedTier;
    setBusyId(acc.id);
    try {
      await onUpdatePartner({
        partnerId: acc.id,
        status: nextStatus,
        verificationTier: tier,
        commissionOverridePct: parsedRate,
        adminNotes: draft?.adminNotes ?? acc.adminNotes,
        assignListings:
          nextStatus === 'approved'
            ? (assignByPartner[acc.id] || []).map((key) => {
                const [collection, id] = key.split(':');
                const listing = listingsForTrack(acc).find(item => item.key === key);
                if (!listing) throw new Error('stale listing');
                return { collection: collection as ListingAssignment['collection'], id, expectedOwnerId: listing.ownerId };
              })
            : undefined,
      });
      setAssignByPartner((prev) => ({ ...prev, [acc.id]: [] }));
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
            <h3 className="text-card text-[#14171A] flex items-center gap-2">
              <Users className="w-4 h-4 text-[#0F4C4C]" />
              <span>{t('Partner CRM и одобрение заявок', 'Partner CRM & Tiered Approvals')}</span>
            </h3>
            <p className="text-xs text-[#5E666E] mt-0.5">
              {t(
                'Одобряйте собственников и операторов, назначайте уровень верификации и индивидуальную ставку комиссии.',
                'Approve property owners and local operators, assign verification tiers, and set custom partner commission overrides.'
              )}
            </p>
          </div>

          <div className="inline-flex flex-wrap items-center gap-1 bg-[#FAF8F4] p-1 rounded-lg border border-[#14171A]/[0.08] text-xs">
            {(['all', 'pending', 'approved', 'rejected'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setPartnerFilter(st)}
                className={`px-3 py-1 rounded-md capitalize transition-colors cursor-pointer ${
                  partnerFilter === st
                    ? 'bg-[#F2EFE9] text-[#0F4C4C] font-medium'
                    : 'text-[#5E666E] hover:text-[#14171A]'
                }`}
              >
                {st}
              </button>
            ))}
          </div>
        </div>

        <label className="block text-sm text-[#14171A]">
          {t('Поиск по компании, контакту, телефону, почте или ID', 'Search company, contact, phone, email or ID')}
          <input type="search" value={partnerSearch} onChange={e => setPartnerSearch(e.target.value)}
            className="mt-1 block w-full rounded-lg border border-gray-300 px-3 py-2" />
        </label>
        {partnerError && <p role="alert">{partnerError}</p>}
        {filteredPartners.length === 0 ? (
          <div className="bg-[#FAF8F4] border border-[#14171A]/[0.08] rounded-xl p-10 text-center space-y-2">
            <p className="text-sm font-medium text-[#14171A]">
              {t('Нет заявок по выбранным условиям', 'No matching applications')}
            </p>
            <p className="text-xs text-[#5E666E]">
              {t(
                'Новые партнёры подают заявки через публичный портал «Стать партнёром».',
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
              };
              const isBusy = busyId === acc.id;
              const phone = (acc.whatsapp || acc.phone || '').replace(/[ ()-]/g, '');
              const validPhone = /^\+?[1-9]\d{7,14}$/.test(phone);

              return (
                <div
                  key={acc.id}
                  className="bg-[#FAF8F4] border border-[#14171A]/[0.08] rounded-xl p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display font-semibold text-base text-[#14171A]">
                          {acc.companyName}
                        </span>
                        <span className="text-[#14171A]/25">·</span>
                        <span className="text-xs font-mono text-[#0F4C4C] uppercase">
                          {enumLabel(acc.track, t)}
                        </span>
                        <span className="text-[#14171A]/25">·</span>
                        <span
                          className={`text-xs font-mono font-semibold uppercase ${
                            acc.status === 'approved'
                              ? 'text-[#157F56]'
                              : acc.status === 'pending'
                                ? 'text-[#A57A22]'
                                : 'text-[#C53030]'
                          }`}
                        >
                          {enumLabel(acc.status, t)}
                        </span>
                      </div>
                      <div className="text-xs text-[#5E666E]">
                        {acc.contactName} · {acc.email} · {acc.phone} · {acc.destinationId} (
                        {acc.districtsServed.join(', ') || t('район не указан','district unspecified')}) · {acc.unitOrServiceCount}{' '}
                        {t('позиций', 'listings')}
                      </div>
                    </div>

                    {validPhone && <a
                      href={`https://wa.me/${phone.replace(/^\+/, '')}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-md border border-emerald-500/30 text-[#157F56] hover:bg-emerald-500/10 text-xs inline-flex items-center gap-1.5"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>WhatsApp</span>
                    </a>}
                  </div>

                  <p className="text-xs text-[#424950] bg-white border border-[#14171A]/[0.06] rounded-lg p-3 leading-relaxed">
                    {acc.portfolioSummary}
                  </p>

                  <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs items-end">
                    <label className="space-y-1">
                      <span className="text-[#5E666E] block">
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
                        className="w-full bg-white border border-[#14171A]/[0.1] rounded-md px-2.5 py-2 text-[#14171A]"
                      >
                        <option value="pending_review">{t('На проверке', 'Pending Review')}</option>
                        <option value="verified_partner">{t('Проверенный партнёр', 'Verified Partner')}</option>
                        <option value="exclusive_managed">{t('Под нашим управлением', 'Exclusive Managed')}</option>
                      </select>
                    </label>

                    <label className="space-y-1">
                      <span className="text-[#5E666E] block">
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
                        className="w-full bg-white border border-[#14171A]/[0.1] rounded-md px-2.5 py-2 font-mono tabular-nums text-[#0F4C4C]"
                      />
                    </label>

                    <label className="space-y-1">
                      <span className="text-[#5E666E] block">{t('Заметка админа', 'Admin Notes')}</span>
                      <input
                        type="text"
                        placeholder={t('Условия договора...', 'Contract terms...')}
                        value={draft.adminNotes}
                        onChange={(e) =>
                          setPartnerEdits({
                            ...partnerEdits,
                            [acc.id]: { ...draft, adminNotes: e.target.value },
                          })
                        }
                        className="w-full bg-white border border-[#14171A]/[0.1] rounded-md px-2.5 py-2 text-[#14171A]"
                      />
                    </label>

                    <div className="space-y-1 sm:col-span-2">
                      <span className="text-[#5E666E] block">
                        {t('Привязать к договору. Сохранение передаст выбранные позиции партнёру и применит его условия к новым заказам.', 'Link to agreement. Saving transfers selected listings to this partner and applies their terms to future orders.')}
                      </span>
                      <div className="max-h-36 overflow-y-auto rounded-md border border-[#14171A]/[0.1] divide-y divide-[#14171A]/[0.06]">
                        {listingsForTrack(acc).map((item) => {
                          const owned = item.ownerId === acc.userId && item.partnerId === acc.id;
                          const picked = (assignByPartner[acc.id] || []).includes(item.key);
                          return (
                            <label key={item.key} className="flex items-center gap-2 px-2.5 py-1.5 cursor-pointer">
                              <input
                                type="checkbox"
                                disabled={owned}
                                checked={owned || picked}
                                onChange={(e) =>
                                  setAssignByPartner((prev) => {
                                    const cur = prev[acc.id] || [];
                                    return {
                                      ...prev,
                                      [acc.id]: e.target.checked ? [...cur, item.key] : cur.filter((k) => k !== item.key),
                                    };
                                  })
                                }
                              />
                              <span className="truncate">{item.title}</span>
                              {!owned && item.ownerId === acc.userId && <span>{t('Без договора','Unlinked')}</span>}
                              {owned && <span className="ml-auto text-[11px] text-emerald-500">{t('Уже у партнёра', 'Assigned')}</span>}
                            </label>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleSavePartnerDecision(acc, 'approved')}
                        className="flex-1 px-3 py-2 bg-[#0F4C4C] hover:bg-[#0B3A3A] disabled:opacity-50 text-white font-semibold rounded-md cursor-pointer"
                      >
                        {acc.status === 'approved'
                          ? t('Сохранить', 'Save Terms')
                          : t('Одобрить', 'Approve')}
                      </button>
                      {acc.status !== 'rejected' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleSavePartnerDecision(acc, 'rejected')}
                          className="px-3 py-2 border border-rose-500/30 text-[#C53030] hover:bg-rose-500/10 rounded-md cursor-pointer"
                        >
                          {t('Отклонить', 'Reject')}
                        </button>
                      )}
                    </div>
                  </div>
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
          <h3 className="text-card text-[#14171A] flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-[#0F4C4C]" />
            <span>{t('Менеджер промо-кампаний и витрины', 'Admin Promo & Merchandising Manager')}</span>
          </h3>
          <p className="text-xs text-[#5E666E] mt-0.5">
            {t(
              'Управляйте Hero Spotlight, закреплением Featured-объектов и спецпредложениями со скидкой по всем вертикалям.',
              'Launch Hero Spotlights, pin Featured listings to the top of grids, and attach time-bounded Promotional Deals across destinations.'
            )}
          </p>
        </div>

        {promoError && <p role="alert">{promoError}</p>}
        {/* Create Campaign Form */}
        <form
          onSubmit={handleCreatePromo}
          className="bg-[#FAF8F4] border border-[#14171A]/[0.08] rounded-xl p-5 space-y-4 text-xs"
        >
          <div className="flex items-center gap-2 font-display font-semibold text-sm text-[#0F4C4C]">
            <Sparkles className="w-4 h-4" />
            <span>{t('Новая промо-кампания', 'Launch New Promotion Campaign')}</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <label className="space-y-1">
              <span className="text-[#5E666E] block">{t('Формат размещения', 'Placement Surface')}</span>
              <select
                value={promoDraft.placement}
                onChange={(e) =>
                  setPromoDraft({ ...promoDraft, placement: e.target.value as PromoPlacement })
                }
                className="w-full bg-white border border-[#14171A]/[0.1] rounded-md px-2.5 py-2 text-[#14171A]"
              >
                <option value="hero_spotlight">{t('Баннер на главной', 'Hero Spotlight Banner')}</option>
                <option value="featured_pin">{t('Закреплённый бейдж', 'Featured Pinned Badge')}</option>
                <option value="special_deal">{t('Акция / спецпредложение', 'Promotional Deal / Offer')}</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-[#5E666E] block">{t('Локация', 'Destination')}</span>
              <select
                value={promoDraft.destinationId}
                onChange={(e) => setPromoDraft({ ...promoDraft, destinationId: e.target.value })}
                className="w-full bg-white border border-[#14171A]/[0.1] rounded-md px-2.5 py-2 text-[#14171A]"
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
              <span className="text-[#5E666E] block">{t('Тип объекта', 'Target Vertical')}</span>
              <select
                value={promoDraft.targetType}
                onChange={(e) =>
                  setPromoDraft({
                    ...promoDraft,
                    targetType: e.target.value as PromoTargetType,
                    targetId: 'all',
                  })
                }
                className="w-full bg-white border border-[#14171A]/[0.1] rounded-md px-2.5 py-2 text-[#14171A]"
              >
                <option value="property">{t('Объект / проект', 'Property / Project')}</option>
                <option value="experience">{t('Впечатление / чартер', 'Experience / Charter')}</option>
                <option value="service">{t('Локальная услуга', 'Local Service')}</option>
                <option value="destination">{t('Кампания по направлению', 'Destination Campaign')}</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="text-[#5E666E] block">{t('Целевой листинг', 'Target Listing')}</span>
              <select
                value={promoDraft.targetId}
                onChange={(e) => setPromoDraft({ ...promoDraft, targetId: e.target.value })}
                className="w-full bg-white border border-[#14171A]/[0.1] rounded-md px-2.5 py-2 text-[#14171A]"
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
              <span className="text-[#5E666E] block">{t('Заголовок оффера *', 'Campaign Headline *')}</span>
              <input
                type="text"
                required
                placeholder={t(
                  'Напр., Раннее бронирование вилл Bang Tao -15% + Fast-Track',
                  'e.g. Early-Season Bang Tao Villa Privilege -15% + Fast-Track'
                )}
                value={promoDraft.title}
                onChange={(e) => setPromoDraft({ ...promoDraft, title: e.target.value })}
                className="w-full bg-white border border-[#14171A]/[0.1] rounded-md px-3 py-2 text-[#14171A]"
              />
            </label>

            <label className="space-y-1">
              <span className="text-[#5E666E] block">{t('Текст бейджа', 'Editorial Tag')}</span>
              <input
                type="text"
                value={promoDraft.badgeLabel}
                onChange={(e) => setPromoDraft({ ...promoDraft, badgeLabel: e.target.value })}
                className="w-full bg-white border border-[#14171A]/[0.1] rounded-md px-3 py-2 text-[#0F4C4C] font-mono"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
            <label className="space-y-1">
              <span className="text-[#5E666E] block">{t('Скидка %', 'Discount %')}</span>
              <input
                type="number"
                min={0}
                max={80}
                value={promoDraft.discountPct}
                onChange={(e) => setPromoDraft({ ...promoDraft, discountPct: Number(e.target.value) })}
                className="w-full bg-white border border-[#14171A]/[0.1] rounded-md px-2.5 py-2 font-mono tabular-nums"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#5E666E] block">{t('Промокод', 'Promo Code')}</span>
              <input
                type="text"
                placeholder="PHUKET15"
                value={promoDraft.promoCode}
                onChange={(e) =>
                  setPromoDraft({ ...promoDraft, promoCode: e.target.value.toUpperCase() })
                }
                className="w-full bg-white border border-[#14171A]/[0.1] rounded-md px-2.5 py-2 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#5E666E] block">{t('Старт', 'Start Date')}</span>
              <input
                type="date" required
                value={promoDraft.startDate}
                onChange={(e) => setPromoDraft({ ...promoDraft, startDate: e.target.value })}
                className="w-full bg-white border border-[#14171A]/[0.1] rounded-md px-2.5 py-2 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#5E666E] block">{t('Финиш', 'End Date')}</span>
              <input
                type="date" required min={promoDraft.startDate}
                value={promoDraft.endDate}
                onChange={(e) => setPromoDraft({ ...promoDraft, endDate: e.target.value })}
                className="w-full bg-white border border-[#14171A]/[0.1] rounded-md px-2.5 py-2 font-mono"
              />
            </label>
            <button
              type="submit"
              disabled={savingPromo}
              className="px-4 py-2 bg-[#0F4C4C] hover:bg-[#0B3A3A] disabled:opacity-50 text-white font-semibold rounded-md inline-flex items-center justify-center gap-1.5 cursor-pointer h-[34px]"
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
              className="bg-[#FAF8F4] border border-[#14171A]/[0.08] rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4 text-xs"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[11px] uppercase text-[#0F4C4C] font-semibold">
                    {promo.placement.replace('_', ' ')}
                  </span>
                  <span className="text-[#14171A]/25">·</span>
                  <span className="font-medium text-sm text-[#14171A]">{promo.title}</span>
                  {promo.discountPct ? (
                    <>
                      <span className="text-[#14171A]/25">·</span>
                      <span className="font-mono text-[#157F56]">-{promo.discountPct}%</span>
                    </>
                  ) : null}
                </div>
                <div className="text-[#5E666E]">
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
                      ? 'border-emerald-500/30 text-[#157F56] hover:bg-emerald-500/10'
                      : 'border-[#14171A]/[0.12] text-[#5E666E] hover:text-[#14171A]'
                  }`}
                >
                  <Power className="w-3.5 h-3.5" />
                  <span>{!promo.isActive ? t('Пауза', 'Paused') : isPromoActiveNow(promo) ? t('Активна', 'Active') : promo.startDate > new Date().toISOString().slice(0, 10) ? t('Запланирована', 'Scheduled') : t('Завершена', 'Ended')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDeletePromotion(promo.id)}
                  className="p-1.5 rounded-md border border-[#14171A]/[0.1] text-[#5E666E] hover:text-[#C53030] cursor-pointer"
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
  const eligibleInvoices = invoices.filter(reportableInvoice);
  const periodInvoices = eligibleInvoices.filter(inv =>
    invoiceMonth ? invoicePeriod(inv, monthBasis) === invoiceMonth :
      monthBasis === 'dateCreated' || Boolean(invoicePeriod(inv, monthBasis)));
  const { paid: grossVolume, commission: totalCommission, payable: totalPartnerPayout, unpaid, escrow, refunded } = financialSummary(periodInvoices);
  const effectiveTakeRate = grossVolume > 0 ? ((totalCommission / grossVolume) * 100).toFixed(1) : '0.0';

  const pendingPartnerBookings = bookings.filter(needsCalendarReview);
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
        <h3 className="text-card text-[#14171A] flex items-center gap-2">
          <Wallet className="w-4 h-4 text-[#0F4C4C]" />
          <span>
            {t(
              'Комиссионный реестр и SLA внешних календарей',
              'Commission Revenue Ledger & Hybrid Calendar SLA Queue'
            )}
          </span>
        </h3>
        <p className="text-xs text-[#5E666E] mt-0.5">
          {t(
            'Прозрачный учёт комиссий по вертикалям, индивидуальным ставкам и подтверждение заявок с защитой гостей.',
            'Real-time commission splits across rentals, sales, services & experiences plus partner-calendar SLA confirmation queue.'
          )}
        </p>
      </div>

      <label className="flex flex-wrap items-center gap-2 text-sm">
        {t('Период', 'Period')}
        <select aria-label={t('Событие', 'Event')} className="rounded border p-2" value={monthBasis}
          onChange={e => { setMonthBasis(e.target.value as MonthBasis); setInvoiceMonth(''); }}>
          <option value="dateCreated">{t('Выставление счёта', 'Invoice issued')}</option>
          <option value="paidAtText">{t('Начисление партнёру', 'Payout accrued')}</option>
          <option value="refundedAtText">{t('Возврат', 'Refund')}</option>
        </select>
        <select className="rounded border p-2" value={invoiceMonth} onChange={e => setInvoiceMonth(e.target.value)}>
          <option value="">{t('Все месяцы', 'All months')}</option>
          {Array.from(new Set(eligibleInvoices.map(inv => invoicePeriod(inv, monthBasis)).filter(Boolean))).sort().reverse()
            .map(month => <option key={month} value={month}>{month}</option>)}
        </select>
        <span>{t('База расчёта — USD. Начисления только по оплаченным счетам.', 'USD basis. Earnings include paid invoices only.')}</span>
      </label>
      {eligibleInvoices.length < invoices.length && <p role="alert">
        {t('Исключены счета с неверной валютой, статусом или разбивкой суммы', 'Excluded invoices with invalid currency, status or split')} · {invoices.length - eligibleInvoices.length}
      </p>}
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#FAF8F4] border border-[#14171A]/[0.08] rounded-xl p-4">
          <span className="text-[11px] text-[#5E666E] block">{t('Оплачено (paid)', 'Paid volume')}</span>
          <span className="font-mono font-bold text-xl text-[#14171A] tabular-nums mt-1 block">
            {invoiceUsd(grossVolume)}
          </span>
        <p className="text-xs text-[#495256]">
            {t('Ожидают оплаты', 'Unpaid')} {invoiceUsd(unpaid)} · {t('Удержано', 'Escrow')} {invoiceUsd(escrow)} · {t('Возвращено', 'Refunded')} {invoiceUsd(refunded)}
          </p>
          </div>
        <div className="bg-[#FAF8F4] border border-[#14171A]/[0.08] rounded-xl p-4">
          <span className="text-[11px] text-[#5E666E] block">
            {t('Комиссия платформы', 'Earned Platform Commission')}
          </span>
          <span className="font-mono font-bold text-xl text-[#0F4C4C] tabular-nums mt-1 block">
            {invoiceUsd(totalCommission)}
          </span>
        </div>
        <div className="bg-[#FAF8F4] border border-[#14171A]/[0.08] rounded-xl p-4">
          <span className="text-[11px] text-[#5E666E] block">
            {t('Начислено партнёрам', 'Partner payables')}
          </span>
          <span className="font-mono font-bold text-xl text-[#157F56] tabular-nums mt-1 block">
            {invoiceUsd(totalPartnerPayout)}
          </span>
        </div>
        <div className="bg-[#FAF8F4] border border-[#14171A]/[0.08] rounded-xl p-4">
          <span className="text-[11px] text-[#5E666E] block">
            {t('Эффективная ставка', 'Blended Take Rate')}
          </span>
          <span className="font-mono font-bold text-xl text-[#14171A] tabular-nums mt-1 block">
            {effectiveTakeRate}%
          </span>
        </div>
      </div>

      {/* Hybrid Calendar SLA Confirmation Queue */}
      {pendingPartnerBookings.length > 0 && (
        <div className="bg-[#FAF8F4] border border-[#0F4C4C]/25 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-display font-semibold text-[#14171A]">
              <Clock className="w-4 h-4 text-[#0F4C4C]" />
              <span>
                {t('Очередь подтверждения внешних календарей (SLA)', 'Partner Calendar Confirmation Queue (SLA)')}
              </span>
            </div>
            <span className="text-xs font-mono text-[#0F4C4C]">
              {pendingPartnerBookings.length} {t('бронирований', 'bookings')}
            </span>
          </div>

          <p className="text-xs">{t(
            'Решение касается только дат. Оплату, отмену и возвраты проводите отдельно через реестр заказов.',
            'Availability only. Handle payment, cancellation and refunds separately in the order ledger.'
          )}</p>
          {calendarError && <p role="alert">{t('Решение не сохранено. Обновите календарь.', 'Decision not saved. Refresh the calendar.')}</p>}
          <div className="space-y-2.5">
            {pendingPartnerBookings.map((b) => {
              const slaHours = b.partnerConfirmationSlaHours || registries.commissions.defaultPartnerSlaHours || 4;
              const idTsMatch = b.id.match(/(\d{13})/);
              const createdMs = idTsMatch ? Number(idTsMatch[1]) : NaN;
              const ageHours = Number.isFinite(createdMs)
                ? Math.max(0, Math.round((Date.now() - createdMs) / 3600000))
                : 0;
              const isSlaEscalated = b.status === 'pending' && b.calendarOwnership === 'partner_external' && ageHours >= slaHours;
              return (
                <div
                  key={b.id}
                  className={`rounded-lg p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs border ${
                    isSlaEscalated
                      ? 'bg-rose-500/[0.07] border-rose-500/35'
                      : 'bg-white border-[#14171A]/[0.06]'
                  }`}
                >
                  <div className="space-y-0.5">
                    <div className="font-medium text-[#14171A] flex flex-wrap items-center gap-2">
                      <span>{b.stayTitle}</span>
                      <span className="font-mono text-[#0F4C4C]">{formatPrice(b.totalAmount)}</span>
                      {isSlaEscalated && (
                        <span className="text-[11px] font-semibold text-[#C53030]">
                          · {t(`Эскалация SLA (${ageHours}ч > ${slaHours}ч)`, `SLA Escalation (${ageHours}h > ${slaHours}h)`)}
                        </span>
                      )}
                    </div>
                    <div className="text-[#5E666E]">
                      {b.clientName} ({b.clientEmail}) · Check-in {b.checkInDate} ·{' '}
                      {b.calendarOwnership === 'partner_external'
                        ? `Partner Calendar (SLA ${slaHours}h)`
                        : 'Owned Calendar'}{' '}
                      · Status: <span className="uppercase font-mono text-[#14171A]">{enumLabel(b.status, t)}</span>
                    </div>
                  </div>

                  {b.calendarDecision === 'unavailable' ? (
                    <p className="font-semibold text-rose-800">{t(
                      'Требуется решение оператора. Даты недоступны. Согласуйте замену или отмену с клиентом.',
                      'Operator action required. Dates unavailable. Arrange alternatives or cancellation with the customer.'
                    )}</p>
                  ) : (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busyId !== null}
                        onClick={() => reviewDates(b.id, 'available')}
                        className="px-3 py-1.5 bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-[#157F56] font-medium rounded-md inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{t('Подтвердить наличие', 'Confirm Availability')}</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyId !== null}
                        onClick={() => reviewDates(b.id, 'unavailable')}
                        className="px-3 py-1.5 border border-rose-500/30 text-[#C53030] hover:bg-rose-500/10 rounded-md cursor-pointer whitespace-nowrap"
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
      <div className="bg-[#FAF8F4] border border-[#14171A]/[0.08] rounded-xl overflow-hidden">
        <div className="p-4 border-b border-[#14171A]/[0.06] flex items-center justify-between">
          <span className="text-xs font-medium text-[#14171A]">
            {t('Детализация начисленных комиссий', 'Invoice & Commission Split Ledger')}
          </span>
          <span className="text-[11px] font-mono text-[#5E666E]">
            {periodInvoices.length} {t('операций', 'records')}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-white text-[#5E666E] border-b border-[#14171A]/[0.06]">
              <tr>
                <th className="py-2.5 px-4 font-medium">{t('Клиент / Ссылка', 'Client / Ref')}</th>
                <th className="py-2.5 px-4 font-medium">{t('Вертикаль', 'Vertical')}</th>
                <th className="py-2.5 px-4 font-medium">{t('Источник ставки', 'Rate Source')}</th>
                <th className="py-2.5 px-4 font-medium text-right">{t('Сумма', 'Gross')}</th>
                <th className="py-2.5 px-4 font-medium text-right">{t('Комиссия', 'Commission')}</th>
                <th className="py-2.5 px-4 font-medium text-right">{t('Партнёру', 'Payout')}</th>
                <th className="py-2.5 px-4 font-medium text-right">{t('Статус', 'Status')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#14171A]/[0.05]">
              {periodInvoices.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-[#5E666E]">
                    {t('Счета появятся автоматически при бронировании жилья, услуг или чартеров.', 'Invoices appear automatically when guests book stays, services, or charters.')}
                  </td>
                </tr>
              ) : (
                periodInvoices.map((inv) => {
                  const pct =
                    inv.appliedCommissionPct ??
                    (inv.amount > 0 ? Math.round((inv.platformCommission / inv.amount) * 1000) / 10 : 0);
                  return (
                    <tr key={inv.id} className="hover:bg-[#14171A]/[0.02]">
                      <td className="py-2.5 px-4">
                        <div className="font-medium text-[#14171A]">{inv.clientName}</div>
                        <div className="text-[11px] font-mono text-[#5E666E]">{inv[monthBasis]} · {inv.referenceId}</div>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-[#424950]">
                        {(inv.verticalKey || inv.billingType).replace(/_/g, ' ')}
                      </td>
                      <td className="py-2.5 px-4 text-[#5E666E]">
                        {(inv.commissionSource || 'vertical_default').replace(/_/g, ' ')} ({pct}%)
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#14171A]">
                        {invoiceUsd(inv.amount)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-[#0F4C4C]">
                        {inv.status === 'paid' ? invoiceUsd(inv.platformCommission) : '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-[#157F56]">
                        {inv.status === 'paid' ? invoiceUsd(inv.providerPayout) : '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono uppercase text-[11px]">
                        <span
                          className={
                            inv.status === 'paid'
                              ? 'text-[#157F56]'
                              : inv.status === 'escrow'
                                ? 'text-[#0F4C4C]'
                                : 'text-[#5E666E]'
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
      <div className="bg-white border border-[#14171A]/[0.08] rounded-xl p-4 flex items-start gap-3 text-xs text-[#5E666E]">
        <ShieldCheck className="w-4 h-4 text-[#157F56] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          {t(registries.commissions.escrowHoldPolicyRu, registries.commissions.escrowHoldPolicyEn)}
        </p>
      </div>
    </div>
  );
}
