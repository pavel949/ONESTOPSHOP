import RegionalPolicyFields from './RegionalPolicyFields';
import { defaultPolicy, policyFor, validateDestination } from '../domain/destinationPolicy';
import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Scale,
  Plus,
  Trash2,
  Save,
  AlertCircle,
  CheckCircle,
  MapPin,
  Building,
  Lock,
} from 'lucide-react';
import {
  DestinationConfig,
  DestinationVisaConfig,
  PropertyOwnershipRule,
  PaymentMethodConfig,
  NeighborhoodConfig,
  PartnerEcosystemConfig,
  PlatformRegistriesState,
  CanonicalCurrencyEntry,
  CanonicalTaxonomiesRegistry,
  CanonicalCommissionsRegistry,
} from '../types';
import CanonicalRegistriesManager from './CanonicalRegistriesManager';
import { useLanguage } from '../i18n';

interface DestinationConfigLayerProps {
  destinations: DestinationConfig[];
  activeDestinationId: string;
  isAdmin: boolean;
  isAuthenticated: boolean;
  onRequireAuth: () => void;
  onDestinationSelect: (id: string) => void;
  onSaveDestination: (config: DestinationConfig) => Promise<void>;
  registries?: PlatformRegistriesState;
  onSaveCurrencies?: (items: CanonicalCurrencyEntry[]) => Promise<void>;
  onSaveTaxonomies?: (payload: CanonicalTaxonomiesRegistry) => Promise<void>;
  onSaveCommissions?: (payload: CanonicalCommissionsRegistry) => Promise<void>;
}

export default function DestinationConfigLayer({
  destinations,
  activeDestinationId,
  isAdmin,
  isAuthenticated,
  onRequireAuth,
  onSaveDestination,
  registries,
  onSaveCurrencies,
  onSaveTaxonomies,
  onSaveCommissions,
}: DestinationConfigLayerProps) {
  const { t } = useLanguage();
  const [layerMode, setLayerMode] = useState<'geography' | 'registries'>('geography');
  const [selectedDestId, setSelectedDestId] = useState<string>(activeDestinationId);
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const [newDestId, setNewDestId] = useState('');
  const [newDestName, setNewDestName] = useState('');
  const [destPublic, setDestPublic] = useState(false);
  const [destTimeZone, setDestTimeZone] = useState('');
  const [newCountry, setNewCountry] = useState('Thailand');

  const [visas, setVisas] = useState<DestinationVisaConfig[]>([]);
  const [ownershipRules, setOwnershipRules] = useState<PropertyOwnershipRule[]>([]);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodConfig[]>([]);
  const [neighborhoods, setNeighborhoods] = useState<NeighborhoodConfig[]>([]);
  const [pointsOfInterest, setPointsOfInterest] = useState<string[]>([]);
  const [languages, setLanguages] = useState<string[]>([]);
  const [policy, setPolicy] = useState(() => defaultPolicy(activeDestinationId));
  const [partners, setPartners] = useState<PartnerEcosystemConfig[]>([]);

  const [tempPoi, setTempPoi] = useState('');
  const [tempLang, setTempLang] = useState('');

  const [newNeighbourhood, setNewNeighbourhood] = useState({
    name: '',
    description: '',
    airportDistanceKm: 25,
    vibe: 'Quiet/Premium',
    averagePricePerMonth: 3000,
  });

  const [newVisa, setNewVisa] = useState({
    type: 'other',
    label: '',
    duration: '',
    costUsd: 0,
    renewalTerms: '',
    popularFor: '',
    requirementText: '',
  });

  const [newPayment, setNewPayment] = useState({
    name: '',
    type: 'qr' as const,
    provider: '',
    settlementTime: 'Instant',
    commissionRate: 0.01,
    escrowSla: 'Released after work validation',
  });

  const currentDest = destinations.find((d) => d.id === selectedDestId) || destinations[0];

  const syncEditStates = (dest: DestinationConfig) => {
    setPolicy(policyFor(dest));
    setVisas(dest.visas || []);
    setOwnershipRules(dest.ownershipRules || []);
    setPaymentMethods(dest.paymentMethods || []);
    setNeighborhoods(dest.neighborhoods || []);
    setPointsOfInterest(dest.pointsOfInterest || []);
    setLanguages(dest.languages || []);
    setPartners(dest.partners || []);
    setDestPublic(dest.public === true || dest.id === 'phuket');
    setDestTimeZone(dest.timeZone || '');
  };

  React.useEffect(() => {
    if (currentDest && !isCreatingNew) {
      syncEditStates(currentDest);
    }
  }, [selectedDestId, destinations, isCreatingNew]);

  const handleSelectToInspect = (id: string) => {
    setSelectedDestId(id);
    setIsCreatingNew(false);
    setSaveStatus(null);
  };

  const handleStartCreate = () => {
    if (!isAdmin) {
      setSaveStatus({
        type: 'error',
        message: 'Only the Platform Administrator can create or modify territory policies.',
      });
      return;
    }
    setIsCreatingNew(true);
    setSaveStatus(null);
    setNewDestId('');
    setNewDestName('');
    setDestPublic(false);
    setDestTimeZone('');
    setNewCountry('Thailand');

    setPolicy(defaultPolicy(''));
    setVisas([]);
    setOwnershipRules([]);
    setPaymentMethods([]);
    setNeighborhoods([]);
    setPointsOfInterest([]);
    setLanguages(['English']);
    setPartners([]);
  };

  const handleSaveDestination = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaveStatus(null);

    if (!isAdmin) {
      setSaveStatus({
        type: 'error',
        message: t('Сохранять правила региона может только администратор.','Admin privileges required to save territory configuration changes.'),
      });
      return;
    }

    const destinationId = isCreatingNew
      ? newDestId.toLowerCase().trim().replace(/\s+/g, '-')
      : currentDest?.id;
    const destinationName = isCreatingNew ? newDestName.trim() : currentDest?.name;

    if (!destinationId || !destinationName) {
      setSaveStatus({ type: 'error', message: t('Укажите код и название региона.','Destination ID and display name are required.') });
      return;
    }

    if (!/^[a-zA-Z0-9_-]{1,120}$/.test(destinationId) ||
        (isCreatingNew && destinations.some(d=>d.id===destinationId))) {
      setSaveStatus({type:'error',message:t('Укажите код региона, который ещё не используется','Use a unique destination key')});
      return;
    }
    const existing = isCreatingNew ? undefined : currentDest;
    const payload: DestinationConfig = {
      policy,
      id: destinationId,
      name: destinationName,
      country: isCreatingNew ? newCountry : currentDest?.country || 'Thailand',
      currencyCode: existing?.currencyCode || 'USD',
      currencySymbol: existing?.currencySymbol || '$',
      flagUrl: existing?.flagUrl || '',
      ...(destPublic ? { public: true } : {}),
      ...(destTimeZone.trim() ? { timeZone: destTimeZone.trim() } : {}),
      visas,
      ownershipRules,
      paymentMethods,
      neighborhoods,
      pointsOfInterest,
      languages,
      localizationKeys: existing?.localizationKeys || {
        taxLabel: 'Tax review required',
        taxRate: 0,
        disclaimerText: 'Subject to local real estate ownership laws.',
      },
      partners,
    };
    try {
      validateDestination(payload);
    } catch {
      setSaveStatus({ type:'error', message:t(
        'Проверьте валюты, ссылки HTTPS, визовые условия, список партнёров и правила аренды.',
        'Check currency codes, HTTPS sources, visas, partners and rental requirements.') });
      return;
    }

    setSaving(true);
    try {
      await onSaveDestination(payload);
      setSaveStatus({ type: 'success', message: t(`Регион «${destinationName}» сохранён.`, `Territory ${destinationName} updated successfully.`) });
      if (isCreatingNew) {
        setIsCreatingNew(false);
        setSelectedDestId(destinationId);
      }
    } catch (err) {
      console.error('DestinationConfigLayer operation failed');
      setSaveStatus({
        type: 'error',
        message: t('Не удалось сохранить правила региона. Проверьте права администратора и повторите.','Unable to save territory configuration. Please verify admin permissions.'),
      });
    } finally {
      setSaving(false);
    }
  };

  const addPoi = () => {
    if (!tempPoi.trim()) return;
    if (!pointsOfInterest.includes(tempPoi.trim())) {
      setPointsOfInterest([...pointsOfInterest, tempPoi.trim()]);
    }
    setTempPoi('');
  };

  const addLang = () => {
    if (!tempLang.trim()) return;
    if (!languages.includes(tempLang.trim())) {
      setLanguages([...languages, tempLang.trim()]);
    }
    setTempLang('');
  };

  const addNeighbourhoodItem = () => {
    if (!newNeighbourhood.name.trim()) return;
    setNeighborhoods([
      ...neighborhoods,
      {
        name: newNeighbourhood.name.trim(),
        description: newNeighbourhood.description,
        airportDistanceKm: newNeighbourhood.airportDistanceKm,
        vibe: newNeighbourhood.vibe,
        nearbySchools: ['Local Admissions Academy'],
        averagePricePerMonth: newNeighbourhood.averagePricePerMonth,
      },
    ]);
    setNewNeighbourhood({
      name: '',
      description: '',
      airportDistanceKm: 25,
      vibe: 'Quiet/Premium',
      averagePricePerMonth: 3000,
    });
  };

  const addVisaItem = () => {
    if (!newVisa.label.trim() || !newVisa.duration.trim()) return;
    setVisas([
      ...visas,
      {
        type: newVisa.type,
        label: newVisa.label.trim(),
        requirements: newVisa.requirementText.split(';').map(v=>v.trim()).filter(Boolean),
        duration: newVisa.duration,
        costUsd: newVisa.costUsd,
        renewalTerms: newVisa.renewalTerms,
        popularFor: newVisa.popularFor,
      },
    ]);
    setNewVisa({
      type: 'other',
      label: '',
      duration: '',
      costUsd: 0,
      renewalTerms: '',
      popularFor: '',
      requirementText: '',
    });
  };

  const addPaymentItem = () => {
    if (!newPayment.name.trim()) return;
    setPaymentMethods([
      ...paymentMethods,
      {
        id: newPayment.name.toLowerCase().trim().replace(/\s+/g, '_'),
        name: newPayment.name.trim(),
        type: newPayment.type,
        provider: newPayment.provider || 'Local Gateway',
        settlementTime: newPayment.settlementTime,
        commissionRate: newPayment.commissionRate,
        escrowSla: newPayment.escrowSla,
      },
    ]);
    setNewPayment({
      name: '',
      type: 'qr',
      provider: '',
      settlementTime: 'Instant',
      commissionRate: 0.01,
      escrowSla: 'Released after work validation',
    });
  };

  return (
    <div id="destination-configurator" className="space-y-8 text-ink">
      {/* Header & Hub Selector */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 border-b border-line pb-6">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-brand">{t('Общие справочники и правила для каждого региона', 'Canonical Platform Registries & Territory Rules')}</p>
          <h2 className="text-section text-ink">
            {layerMode === 'geography' ? t('Правила региона и соответствие требованиям','Territory Rules & Compliance') : t('Общие справочники платформы','Canonical Master Registries')}
          </h2>
          <p className="text-sm text-muted">
            {layerMode === 'geography'
              ? t('Настройте визовые сценарии, ограничения на владение недвижимостью, районы и способы оплаты для каждого рынка.','Configure local visa tracks, property ownership caps, districts, and payment rails per market.')
              : t('Валюты и курсы, категории недвижимости и услуг, удобства и комиссии платформы по умолчанию.','Live-editable global currencies & FX rates, property/service taxonomies, amenities, and default platform commissions.')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {registries && onSaveCurrencies && onSaveTaxonomies && onSaveCommissions && (
            <div className="inline-flex items-center gap-1 bg-white p-1 rounded-lg border border-line">
              <button
                type="button"
                onClick={() => setLayerMode('geography')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  layerMode === 'geography'
                    ? 'bg-wash text-ink'
                    : 'text-muted hover:text-ink'
                }`}
              >
                {t('Направления и правила','Destinations & Rules')}
              </button>
              <button
                type="button"
                onClick={() => setLayerMode('registries')}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  layerMode === 'registries'
                    ? 'bg-wash text-brand'
                    : 'text-muted hover:text-ink'
                }`}
              >
                {t('Валюты, категории и комиссии','Currencies, Taxonomies & Commissions')}
              </button>
            </div>
          )}

          {layerMode === 'geography' && (
            <div className="flex flex-wrap items-center gap-2">
              {destinations.map((dest) => (
                <button
                  key={dest.id}
                  type="button"
                  onClick={() => handleSelectToInspect(dest.id)}
                  className={`px-3.5 py-2 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                    selectedDestId === dest.id && !isCreatingNew
                      ? 'bg-wash text-ink border-ink/25'
                      : 'bg-white text-muted border-line hover:text-ink'
                  }`}
                >
                  {dest.name}
                </button>
              ))}
              {isAdmin && (
                <button
                  type="button"
                  onClick={handleStartCreate}
                  className="px-4 py-2 bg-brand hover:bg-brand-hover text-white text-xs font-semibold inline-flex items-center gap-1.5 rounded-md transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t('Добавить территорию', 'Add Territory')}</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {layerMode === 'registries' &&
      registries &&
      onSaveCurrencies &&
      onSaveTaxonomies &&
      onSaveCommissions ? (
        <CanonicalRegistriesManager
          registries={registries}
          isAdmin={isAdmin}
          onSaveCurrencies={onSaveCurrencies}
          onSaveTaxonomies={onSaveTaxonomies}
          onSaveCommissions={onSaveCommissions}
        />
      ) : (
        <>
      {!isAdmin && (
        <div className="bg-white border border-line p-4 rounded-xl flex items-center justify-between gap-4 text-xs text-muted">
          <div className="flex items-center gap-2.5">
            <Lock className="w-4 h-4 text-brand shrink-0" />
            <span>
              {isAuthenticated
                ? t('Правила региона показаны только для просмотра. Изменять их может только администратор платформы.','Published territory rules are shown read-only. Only a platform administrator can change them.')
                : t('Правила региона показаны только для просмотра. Войдите, чтобы увидеть свой доступ; изменения доступны только администратору платформы.','Published territory rules are shown read-only. Sign in to see your access; changes require platform administrator rights.')}
            </span>
          </div>
          {!isAuthenticated && (
            <button
              type="button"
              onClick={onRequireAuth}
              className="px-3 py-1.5 bg-brand text-white font-semibold rounded-md shrink-0 cursor-pointer"
            >
              {t('Войти','Sign in')}
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* LEFT COLUMN */}
        <div className="lg:col-span-8">
          <form
            onSubmit={handleSaveDestination}
            className="space-y-6 bg-white border border-line p-6 rounded-xl"
          >
            <div className="border-b border-line pb-4 flex justify-between items-center">
              <div>
                <h3 className="text-card text-ink">
                  {isCreatingNew ? 'New Territory Draft' : `${currentDest?.name || 'Territory'} Parameters`}
                </h3>
                <p className="text-xs text-muted mt-0.5">
                  Local visa, ownership rules, and destination details.
                </p>
              </div>
              {activeDestinationId === currentDest?.id && !isCreatingNew && (
                <span className="text-xs font-medium text-brand">{t('Активный хаб', 'Active hub')}</span>
              )}
            </div>

            <AnimatePresence>
              {saveStatus && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  className={`p-3.5 rounded-lg border text-xs flex items-center gap-2 ${
                    saveStatus.type === 'success'
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-confirmed'
                      : 'bg-rose-500/10 border-rose-500/30 text-danger'
                  }`}
                >
                  {saveStatus.type === 'success' ? (
                    <CheckCircle className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{saveStatus.message}</span>
                </motion.div>
              )}
            </AnimatePresence>

            {isCreatingNew ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-mist p-4 rounded-card border border-ink/[0.06]">
                <div>
                  <label className="text-muted block text-xs mb-1">{t('ID территории', 'Territory ID')}</label>
                  <input
                    type="text"
                    required
                    placeholder={t('напр. koh-samui', 'e.g. koh-samui')}
                    value={newDestId}
                    onChange={(e) => setNewDestId(e.target.value.toLowerCase())}
                    className="w-full bg-white text-ink border border-ink/[0.1] p-2 text-xs focus:border-brand outline-none rounded-md font-mono"
                  />
                </div>
                <div>
                  <label className="text-muted block text-xs mb-1">{t('Отображаемое название', 'Display name')}</label>
                  <input
                    type="text"
                    required
                    placeholder={t('напр. Самуи', 'e.g. Koh Samui')}
                    value={newDestName}
                    onChange={(e) => setNewDestName(e.target.value)}
                    className="w-full bg-white text-ink border border-ink/[0.1] p-2 text-xs focus:border-brand outline-none rounded-md"
                  />
                </div>
                <div>
                  <label className="text-muted block text-xs mb-1">{t('Страна', 'Country')}</label>
                  <input
                    type="text"
                    required
                    value={newCountry}
                    onChange={(e) => setNewCountry(e.target.value)}
                    className="w-full bg-white text-ink border border-ink/[0.1] p-2 text-xs focus:border-brand outline-none rounded-md"
                  />
                </div>
              </div>
            ) : (
              <div className="bg-mist p-4 rounded-lg border border-ink/[0.06] text-xs flex justify-between items-center">
                <div>
                  <span className="text-muted block">{t('Ключ реестра', 'Registry key')}</span>
                  <span className="font-medium text-ink mt-0.5 block">
                    {currentDest?.name} ({currentDest?.id}) · {currentDest?.country}
                  </span>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-mist p-4 rounded-card border border-ink/[0.06]">
              <div>
                <label className="text-muted block text-xs mb-1">{t('Часовой пояс (IANA)', 'Time zone (IANA)')}</label>
                <input
                  type="text"
                  placeholder="Asia/Bangkok"
                  value={destTimeZone}
                  onChange={(e) => setDestTimeZone(e.target.value)}
                  className="w-full bg-white text-ink border border-ink/[0.1] p-2 text-xs focus:border-brand outline-none focus-visible:ring-2 focus-visible:ring-brand rounded-ctl font-mono"
                  disabled={!isAdmin || saving}
                />
                <p className="text-muted text-xs mt-1">{t('Даты, смены и сроки считаются по этому поясу. Пусто — UTC.', 'Dates, shifts and deadlines use this zone. Empty means UTC.')}</p>
              </div>
              <label className="flex items-start gap-2 text-xs text-ink">
                <input
                  type="checkbox"
                  className="mt-0.5 outline-none focus-visible:ring-2 focus-visible:ring-brand"
                  checked={destPublic}
                  onChange={(e) => setDestPublic(e.target.checked)}
                  disabled={!isAdmin || saving}
                />
                <span>
                  {t('Показывать направление в публичном выборе', 'List this destination in the public selector')}
                  <span className="text-muted block">{t('Публично видны только отмеченные направления. Пхукет виден всегда.', 'Only checked destinations are public. Phuket stays public.')}</span>
                </span>
              </label>
            </div>

            <RegionalPolicyFields policy={policy} change={setPolicy} partners={partners}
              setPartners={setPartners} editable={isAdmin && !saving}/>
            {/* 1. Visas */}
            <div className="space-y-4">
              <div className="flex gap-2 items-center text-ink border-b border-ink/[0.06] pb-2">
                <Scale className="w-4 h-4 text-brand" />
                <h4 className="text-subhead">{t('01. Иммиграция и визовые программы', '01. Immigration & Visa Streams')}</h4>
              </div>

              <div className="space-y-3">
                {visas.map((rule, idx) => (
                  <div key={idx} className="bg-mist p-4 rounded-lg border border-ink/[0.06] text-xs space-y-2.5">
                    <div className="flex justify-between items-center">
                      <span className="font-medium text-brand">
                        {rule.label} ({rule.type})
                      </span>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => setVisas(visas.filter((_, i) => i !== idx))}
                          className="text-muted hover:text-danger transition-colors cursor-pointer"
                          aria-label={`Remove ${rule.label}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    <p>{rule.requirements.join(" · ")}</p>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      <div>
                        <span className="text-muted block">{t('Длительность', 'Duration')}</span>
                        <span className="font-medium text-ink">{rule.duration}</span>
                      </div>
                      <div>
                        <span className="text-muted block">{t('Сбор за подачу', 'Filing fee')}</span>
                        <span className="font-mono font-medium text-ink tabular-nums">
                          ${rule.costUsd} USD
                        </span>
                      </div>
                      <div>
                        <span className="text-muted block">{t('Продление', 'Renewal')}</span>
                        <span className="font-medium text-ink">{rule.renewalTerms}</span>
                      </div>
                      <div>
                        <span className="text-muted block">{t('Подходит для', 'Best for')}</span>
                        <span className="font-medium text-ink">{rule.popularFor}</span>
                      </div>
                    </div>
                  </div>
                ))}

                {isAdmin && (
                  <div className="bg-mist p-4 rounded-lg border border-ink/[0.06] text-xs space-y-3">
                    <span className="font-medium text-muted block">{t('Добавить визу', 'Add visa definition')}</span>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <label>{t('Сбор, USD','Fee in USD')}
                        <input className="w-full border p-2" type="number" min="0" step="0.01" value={newVisa.costUsd}
                          onChange={e=>setNewVisa({...newVisa,costUsd:e.target.valueAsNumber})}/></label>
                      <label>{t('Продление','Renewal terms')}
                        <input className="w-full border p-2" value={newVisa.renewalTerms}
                          onChange={e=>setNewVisa({...newVisa,renewalTerms:e.target.value})}/></label>
                      <input
                        type="text"
                        placeholder={t('Название визы (напр. Non-O пенсионная)', 'Visa label (e.g. Non-O Retiree)')}
                        value={newVisa.label}
                        onChange={(e) => setNewVisa({ ...newVisa, label: e.target.value })}
                        className="bg-white text-ink border border-ink/[0.1] p-2 text-xs focus:border-brand outline-none rounded-md"
                      />
                      <input
                        type="text"
                        placeholder={t('Срок (напр. 1 год)', 'Duration (e.g. 1 Year)')}
                        value={newVisa.duration}
                        onChange={(e) => setNewVisa({ ...newVisa, duration: e.target.value })}
                        className="bg-white text-ink border border-ink/[0.1] p-2 text-xs focus:border-brand outline-none rounded-md"
                      />
                      <input
                        type="text"
                        placeholder={t('Ключевое требование', 'Key requirement')}
                        value={newVisa.requirementText}
                        onChange={(e) => setNewVisa({ ...newVisa, requirementText: e.target.value })}
                        className="bg-white text-ink border border-ink/[0.1] p-2 text-xs focus:border-brand outline-none rounded-md"
                      />
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={addVisaItem}
                        className="px-3.5 py-1.5 bg-wash hover:bg-[#E9E4DA] text-ink font-medium text-xs rounded-md cursor-pointer transition-colors"
                      >
                        Add Visa Stream
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* 2. Ownership Rules */}
            <div className="space-y-4">
              <div className="flex gap-2 items-center text-ink border-b border-ink/[0.06] pb-2">
                <Building className="w-4 h-4 text-brand" />
                <h4 className="text-subhead">{t('02. Правила покупки недвижимости', '02. Property Acquisition Rules')}</h4>
              </div>

              <div className="space-y-3">
                {ownershipRules.map((rule, idx) => (
                  <div
                    key={idx}
                    className="bg-mist p-4 rounded-lg border border-ink/[0.06] text-xs grid grid-cols-1 md:grid-cols-4 gap-4 items-center"
                  >
                    <div className="capitalize font-medium text-brand">{rule.assetType}</div>
                    <div>
                      <span className="text-muted block mb-1">{t('Иностранная квота (%)', 'Foreign quota (%)')}</span>
                      <input
                        type="number"
                        disabled={!isAdmin}
                        value={rule.quotaPercent || 0}
                        onChange={(e) => {
                          const updated = [...ownershipRules];
                          updated[idx] = { ...updated[idx], quotaPercent: Number(e.target.value) };
                          setOwnershipRules(updated);
                        }}
                        className="w-full bg-white text-ink border border-ink/[0.1] p-1.5 rounded-md font-mono tabular-nums text-xs disabled:opacity-70"
                      />
                    </div>
                    <div>
                      <span className="text-muted block mb-1">{t('Макс. аренда (лет)', 'Max lease (yrs)')}</span>
                      <input
                        type="number"
                        disabled={!isAdmin}
                        value={rule.leaseLimitYears}
                        onChange={(e) => {
                          const updated = [...ownershipRules];
                          updated[idx] = { ...updated[idx], leaseLimitYears: Number(e.target.value) };
                          setOwnershipRules(updated);
                        }}
                        className="w-full bg-white text-ink border border-ink/[0.1] p-1.5 rounded-md font-mono tabular-nums text-xs disabled:opacity-70"
                      />
                    </div>
                    <div>
                      <span className="text-muted block mb-1">{t('Юридический механизм', 'Legal mechanism')}</span>
                      <input
                        type="text"
                        disabled={!isAdmin}
                        value={rule.legalMechanism}
                        onChange={(e) => {
                          const updated = [...ownershipRules];
                          updated[idx] = { ...updated[idx], legalMechanism: e.target.value };
                          setOwnershipRules(updated);
                        }}
                        className="w-full bg-white text-ink border border-ink/[0.1] p-1.5 rounded-md text-xs disabled:opacity-70"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 3. Geography */}
            <div className="space-y-4">
              <div className="flex gap-2 items-center text-ink border-b border-ink/[0.06] pb-2">
                <MapPin className="w-4 h-4 text-brand" />
                <h4 className="text-subhead">{t('03. Районы и ориентиры', '03. Neighborhoods & Landmarks')}</h4>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-mist p-4 rounded-lg border border-ink/[0.06] space-y-3">
                  <span className="text-xs font-medium text-muted block">{t('Районы', 'Neighborhood districts')}</span>

                  {isAdmin && (
                    <div className="space-y-2 text-xs">
                      <input
                        type="text"
                        placeholder={t('Название района', 'District name')}
                        value={newNeighbourhood.name}
                        onChange={(e) => setNewNeighbourhood({ ...newNeighbourhood, name: e.target.value })}
                        className="w-full bg-white text-ink border border-ink/[0.1] p-2 rounded-md text-xs focus:border-brand outline-none"
                      />
                      <input
                        type="text"
                        placeholder={t('Чем интересен район', 'Short vibe summary')}
                        value={newNeighbourhood.description}
                        onChange={(e) =>
                          setNewNeighbourhood({ ...newNeighbourhood, description: e.target.value })
                        }
                        className="w-full bg-white text-ink border border-ink/[0.1] p-2 rounded-md text-xs focus:border-brand outline-none"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="number"
                          placeholder={t('Средн. $/мес', 'Avg $/mo')}
                          value={newNeighbourhood.averagePricePerMonth}
                          onChange={(e) =>
                            setNewNeighbourhood({
                              ...newNeighbourhood,
                              averagePricePerMonth: Number(e.target.value),
                            })
                          }
                          className="bg-white text-ink border border-ink/[0.1] p-2 rounded-md text-xs font-mono tabular-nums focus:border-brand outline-none"
                        />
                        <button
                          type="button"
                          onClick={addNeighbourhoodItem}
                          className="bg-wash hover:bg-[#E9E4DA] text-ink text-xs font-medium rounded-md cursor-pointer transition-colors"
                        >
                          Add District
                        </button>
                      </div>
                    </div>
                  )}

                  <div className="space-y-1.5 max-h-[140px] overflow-y-auto pt-1">
                    {neighborhoods.map((n) => (
                      <div
                        key={n.name}
                        className="flex items-center justify-between text-xs py-1 border-b border-ink/[0.04] last:border-none"
                      >
                        <span className="text-ink">
                          {n.name} ·{' '}
                          <span className="font-mono text-muted tabular-nums">
                            ${n.averagePricePerMonth}/mo
                          </span>
                        </span>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => setNeighborhoods(neighborhoods.filter((item) => item.name !== n.name))}
                            className="text-muted hover:text-danger cursor-pointer"
                            aria-label={`Remove ${n.name}`}
                          >
                            ×
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-mist p-4 rounded-lg border border-ink/[0.06] space-y-3">
                  <span className="text-xs font-medium text-muted block">{t('Точки интереса', 'Points of interest')}</span>

                  {isAdmin && (
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder={t('напр. British International School', 'e.g. British International School')}
                        value={tempPoi}
                        onChange={(e) => setTempPoi(e.target.value)}
                        className="flex-1 bg-white text-ink border border-ink/[0.1] p-2 text-xs focus:border-brand outline-none rounded-md"
                      />
                      <button
                        type="button"
                        onClick={addPoi}
                        className="px-3 bg-wash hover:bg-[#E9E4DA] text-ink text-xs font-medium rounded-md cursor-pointer transition-colors"
                      >
                        Add
                      </button>
                    </div>
                  )}

                  <div className="space-y-1.5 max-h-[140px] overflow-y-auto pt-1">
                    {pointsOfInterest.map((poi) => (
                      <div
                        key={poi}
                        className="flex items-center justify-between text-xs py-1 border-b border-ink/[0.04] last:border-none"
                      >
                        <span className="text-ink">{poi}</span>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => setPointsOfInterest(pointsOfInterest.filter((p) => p !== poi))}
                            className="text-muted hover:text-danger cursor-pointer"
                            aria-label={`Remove ${poi}`}
                          >
                            ×
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {isAdmin && (
              <div className="pt-4 border-t border-line flex justify-end gap-3">
                {isCreatingNew && destinations[0] && (
                  <button
                    type="button"
                    onClick={() => handleSelectToInspect(destinations[0].id)}
                    className="px-4 py-2 border border-line hover:border-ink/25 text-ink text-xs font-medium rounded-md cursor-pointer transition-colors"
                  >
                    {t('Отменить черновик','Cancel draft')}
                  </button>
                )}

                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 bg-brand hover:bg-brand-hover disabled:opacity-50 text-white text-xs font-semibold rounded-md inline-flex items-center gap-2 cursor-pointer transition-colors"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>
                    {saving
                      ? t('Сохраняем…','Saving...')
                      : isCreatingNew
                      ? t('Зарегистрировать территорию','Register Territory')
                      : t('Сохранить изменения','Save Policy Changes')}
                  </span>
                </button>
              </div>
            )}
          </form>
        </div>

        {/* RIGHT COLUMN */}
        <div className="lg:col-span-4 space-y-6">
          <div className="bg-white border border-line p-6 rounded-xl space-y-4">
            <div>
              <h4 className="text-subhead text-ink">{t('04. Способы оплаты', '04. Payment Methods')}</h4>
              <p className="text-xs text-muted mt-0.5">{t('Способы оплаты аренды и расчётов через эскроу в этом регионе.', 'Local settlement rails for leases and escrow.')}</p>
            </div>

            {isAdmin && (
              <div className="bg-mist p-3.5 rounded-lg border border-ink/[0.06] space-y-2 text-xs">
                <input
                  type="text"
                  placeholder={t('Название способа оплаты', 'Payment method name')}
                  value={newPayment.name}
                  onChange={(e) => setNewPayment({ ...newPayment, name: e.target.value })}
                  className="w-full bg-white text-ink border border-ink/[0.1] p-2 rounded-md"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder={t('Зачисление (напр. мгновенно)', 'Settlement (e.g. Instant)')}
                    value={newPayment.settlementTime}
                    onChange={(e) => setNewPayment({ ...newPayment, settlementTime: e.target.value })}
                    className="bg-white text-ink border border-ink/[0.1] p-2 rounded-md"
                  />
                  <button
                    type="button"
                    onClick={addPaymentItem}
                    className="bg-wash hover:bg-[#E9E4DA] text-ink text-xs font-medium rounded-md cursor-pointer transition-colors"
                  >
                    Add Gateway
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              {paymentMethods.map((method) => (
                <div
                  key={method.id}
                  className="bg-mist px-3 py-2 rounded-md border border-ink/[0.06] flex items-center justify-between text-xs"
                >
                  <span className="text-ink">
                    {method.name} · <span className="text-muted">{method.settlementTime}</span>
                  </span>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => setPaymentMethods(paymentMethods.filter((p) => p.id !== method.id))}
                      className="text-muted hover:text-danger cursor-pointer"
                      aria-label={`Remove ${method.name}`}
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white border border-line p-6 rounded-xl space-y-4">
            <div>
              <h4 className="text-subhead text-ink">{t('05. Поддерживаемые языки', '05. Supported Languages')}</h4>
              <p className="text-xs text-muted mt-0.5">{t('На этих языках можно оформить договор и обратиться к консьержу.', 'Contract and concierge localization options.')}</p>
            </div>

            {isAdmin && (
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder={t('напр. Китайский', 'e.g. Chinese')}
                  value={tempLang}
                  onChange={(e) => setTempLang(e.target.value)}
                  className="flex-1 bg-mist text-ink border border-ink/[0.1] p-2 text-xs focus:border-brand outline-none rounded-md"
                />
                <button
                  type="button"
                  onClick={addLang}
                  className="px-3 bg-wash hover:bg-[#E9E4DA] text-ink text-xs font-medium rounded-md cursor-pointer transition-colors"
                >
                  Add
                </button>
              </div>
            )}

            <div className="space-y-1.5">
              {languages.map((lang) => (
                <div
                  key={lang}
                  className="bg-mist px-3 py-2 rounded-md border border-ink/[0.06] flex items-center justify-between text-xs"
                >
                  <span className="text-ink">{lang}</span>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => setLanguages(languages.filter((l) => l !== lang))}
                      className="text-muted hover:text-danger cursor-pointer"
                      aria-label={`Remove ${lang}`}
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
        </>
      )}
    </div>
  );
}
