import {supportedServiceCategories,isSupportedServiceCategory} from '../domain/serviceCategoryRegistry';
import React, { useEffect, useState } from 'react';
import {
  Coins,
  Tags,
  Percent,
  Plus,
  Trash2,
  Save,
  CheckCircle2,
  AlertCircle,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import {
  CanonicalCommissionsRegistry,
  CanonicalCurrencyEntry,
  CanonicalTaxonomiesRegistry,
  CommissionVerticalKey,
  PlatformRegistriesState,
} from '../types';
import { useLanguage } from '../i18n';

interface CanonicalRegistriesManagerProps {
  registries: PlatformRegistriesState;
  isAdmin: boolean;
  onSaveCurrencies: (items: CanonicalCurrencyEntry[]) => Promise<void>;
  onSaveTaxonomies: (payload: CanonicalTaxonomiesRegistry) => Promise<void>;
  onSaveCommissions: (payload: CanonicalCommissionsRegistry) => Promise<void>;
}

export default function CanonicalRegistriesManager({
  registries,
  isAdmin,
  onSaveCurrencies,
  onSaveTaxonomies,
  onSaveCommissions,
}: CanonicalRegistriesManagerProps) {
  const { t } = useLanguage();
  const [section, setSection] = useState<'currencies' | 'taxonomies' | 'commissions'>('currencies');

  // Local editable copies
  const [currencies, setCurrencies] = useState<CanonicalCurrencyEntry[]>(registries.currencies);
  const [taxonomies, setTaxonomies] = useState<CanonicalTaxonomiesRegistry>(registries.taxonomies);
  const [commissions, setCommissions] = useState<CanonicalCommissionsRegistry>(
    registries.commissions
  );

  // Add new currency draft
  const [newCur, setNewCur] = useState({
    code: '',
    symbol: '',
    labelEn: '',
    labelRu: '',
    ratePerUsd: 1,
    roundStep: 1,
  });

  // Add new taxonomy items
  const [newProjAmenity, setNewProjAmenity] = useState('');
  const [newUnitAmenity, setNewUnitAmenity] = useState('');
  const [newPropClass, setNewPropClass] = useState({ id: '', labelEn: '', labelRu: '' });
  const [newSvcCat, setNewSvcCat] = useState({ id: '', labelEn: '', labelRu: '' });

  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  useEffect(() => {
    setCurrencies(registries.currencies);
    setTaxonomies(registries.taxonomies);
    setCommissions(registries.commissions);
  }, [registries]);

  const handleAddCurrency = () => {
    const code = newCur.code.trim().toUpperCase();
    if (!code || code.length < 2 || code.length > 6) return;
    if (currencies.some((c) => c.code === code)) return;
    setCurrencies([
      ...currencies,
      {
        code,
        symbol: newCur.symbol.trim() || code,
        labelEn: newCur.labelEn.trim() || code,
        labelRu: newCur.labelRu.trim() || newCur.labelEn.trim() || code,
        ratePerUsd: Math.max(0.0001, Number(newCur.ratePerUsd) || 1),
        locale: 'en-US',
        roundStep: Math.max(1, Number(newCur.roundStep) || 1),
        active: true,
      },
    ]);
    setNewCur({ code: '', symbol: '', labelEn: '', labelRu: '', ratePerUsd: 1, roundStep: 1 });
  };

  const handleSaveActiveSection = async () => {
    if (!isAdmin) return;
    setSaving(true);
    setStatusMsg(null);
    try {
      if (section === 'currencies') {
        if(registries.currenciesSource==='unavailable')throw Error(t('Справочник не подтверждён сервером. Обновите страницу.','Registry not verified by the server. Refresh this page.'));
        await onSaveCurrencies(currencies);
        setStatusMsg({
          type: 'success',
          text: t(
            'Список валют и курсы обмена обновлены.',
            'Canonical currencies & live FX rates saved and synced across the platform.'
          ),
        });
      } else if (section === 'taxonomies') {
        if(registries.serviceCategoriesSource==='unavailable')throw Error(t('Справочник не подтверждён сервером. Обновите страницу.','Registry not verified by the server. Refresh this page.'));
        await onSaveTaxonomies(taxonomies);
        setStatusMsg({
          type: 'success',
          text: t(
            'Категории и список удобств сохранены.',
            'Canonical taxonomies and amenity registries saved.'
          ),
        });
      } else {
        if(registries.commissionsSource==='unavailable')throw Error(t('Справочник не подтверждён сервером. Обновите страницу.','Registry not verified by the server. Refresh this page.'));
        await onSaveCommissions(commissions);
        setStatusMsg({
          type: 'success',
          text: t(
            'Базовые комиссии, сроки подтверждения и правила защиты гостей обновлены.',
            'Default vertical commission rates and SLA/protection policies saved.'
          ),
        });
      }
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save canonical registry.',
      });
    } finally {
      setSaving(false);
    }
  };

  const verticalRows: { key: CommissionVerticalKey; label: string; hint: string }[] = [
    {
      key: 'short_term_rental',
      label: t('Краткосрочная аренда (< 28 ночей)', 'Short-Term Rentals (< 28 nights)'),
      hint: t('Виллы, апартаменты, резорты посуточно', 'Nightly villas, condos & resort units'),
    },
    {
      key: 'long_term_rental',
      label: t('Долгосрочная аренда (1–12+ мес.)', 'Long-Term Rentals (1–12+ months)'),
      hint: t('Помесячные контракты экспатов', 'Monthly expat leases & relocations'),
    },
    {
      key: 'property_sale',
      label: t('Продажа недвижимости на первичном и вторичном рынках', 'Property Sales (New-Build / Resale)'),
      hint: t('Агентская комиссия со сделки купли-продажи', 'Brokerage commission on closed sales'),
    },
    {
      key: 'local_service',
      label: t('Местные услуги', 'Local Services'),
      hint: t('Визы, юристы, клининг, трансферы, быт', 'Visas, legal, cleaning, transfers & home care'),
    },
    {
      key: 'experience_charter',
      label: t('Впечатления и чартеры яхт', 'Experiences & Yacht Charters'),
      hint: t('Морские программы, катамараны, VIP-туры', 'Sea charters, private boats & curated tours'),
    },
  ];

  const registrySource=section==='currencies'?registries.currenciesSource:section==='taxonomies'?registries.serviceCategoriesSource:registries.commissionsSource;
  return (
    <div className="space-y-6 text-ink">
      {registrySource!=='stored'&&<p role="status" className="text-ochre text-sm">{registrySource==='unavailable'?t('Сервер не подтвердил справочник. Изменения недоступны до обновления.','Server did not verify the registry. Refresh before changing it.'):t('Справочник не заполнен. Показаны базовые значения, не подтверждённые в базе.','Registry not initialized. Base values shown are not confirmed in the database.')}</p>}
      {section==='currencies'&&!currencies.some(c=>c.active!==false)&&<p role="status">{t('Валюты отображения отключены. Суммы показываются в базовой валюте USD.','Display currencies disabled. Amounts shown in base USD.')}</p>}
      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-4">
        <div className="inline-flex flex-wrap items-center gap-1.5 bg-white p-1 rounded-ctl border border-line">
          <button
            type="button"
            onClick={() => {
              setSection('currencies');
              setStatusMsg(null);
            }}
            className={`px-3.5 py-2 rounded-ctl text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              section === 'currencies'
                ? 'bg-wash text-brand'
                : 'text-muted hover:text-ink'
            }`}
          >
            <Coins className="w-3.5 h-3.5" />
            <span>{t('Валюты и курсы обмена', 'Currencies & Live FX')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSection('taxonomies');
              setStatusMsg(null);
            }}
            className={`px-3.5 py-2 rounded-ctl text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              section === 'taxonomies'
                ? 'bg-wash text-brand'
                : 'text-muted hover:text-ink'
            }`}
          >
            <Tags className="w-3.5 h-3.5" />
            <span>{t('Таксономии и удобства', 'Taxonomies & Amenities')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSection('commissions');
              setStatusMsg(null);
            }}
            className={`px-3.5 py-2 rounded-ctl text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              section === 'commissions'
                ? 'bg-wash text-brand'
                : 'text-muted hover:text-ink'
            }`}
          >
            <Percent className="w-3.5 h-3.5" />
            <span>{t('Комиссии и защита гостей', 'Commissions & Protection SLA')}</span>
          </button>
        </div>

        {isAdmin ? (
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveActiveSection}
            className="px-4 py-2 bg-brand hover:bg-brand-hover disabled:opacity-50 text-white text-xs font-semibold rounded-ctl inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? t('Сохранение...', 'Saving...') : t('Сохранить реестр', 'Save Registry')}</span>
          </button>
        ) : (
          <div className="inline-flex items-center gap-1.5 text-xs text-muted">
            <Lock className="w-3.5 h-3.5 text-brand" />
            <span>{t('Только просмотр (требуются права Админа)', 'Read-only (Admin required to edit)')}</span>
          </div>
        )}
      </div>

      {statusMsg && (
        <div
          className={`p-3.5 rounded-ctl border text-xs flex items-center gap-2 ${
            statusMsg.type === 'success'
              ? 'bg-confirmed/10 border-confirmed/30 text-confirmed'
              : 'bg-danger/10 border-danger/30 text-danger'
          }`}
        >
          {statusMsg.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{statusMsg.text}</span>
        </div>
      )}

      {/* SECTION 1: CURRENCIES & LIVE FX */}
      {section === 'currencies' && (
        <div className="space-y-5">
          <div className="bg-white border border-line rounded-card overflow-hidden">
            <div className="p-5 border-b border-line">
              <h3 className="text-card">
                {t('Курсы валют к доллару США', 'Canonical Currencies & Exchange Rates (Base = 1 USD)')}
              </h3>
              <p className="text-xs text-muted mt-0.5">
                {t(
                  'По этим курсам пересчитываются цены в каталоге и суммы в конвертере валют.',
                  'Changes immediately propagate to every property price, yacht charter, service card, and currency converter widget.'
                )}
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-mist text-muted border-b border-ink/[0.06]">
                  <tr>
                    <th className="py-3 px-4 font-medium">{t('Код', 'Code')}</th>
                    <th className="py-3 px-4 font-medium">{t('Символ', 'Symbol')}</th>
                    <th className="py-3 px-4 font-medium">{t('Название (EN / RU)', 'Label (EN / RU)')}</th>
                    <th className="py-3 px-4 font-medium text-right">{t('Курс за 1 USD', 'Rate per 1 USD')}</th>
                    <th className="py-3 px-4 font-medium text-right">{t('Шаг округления', 'Round Step')}</th>
                    <th className="py-3 px-4 font-medium text-center">{t('Активна', 'Active')}</th>
                    {isAdmin && <th className="py-3 px-4 font-medium text-right">{t('Действие', 'Action')}</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-ink/[0.05]">
                  {currencies.map((cur, idx) => (
                    <tr key={cur.code} className="hover:bg-ink/[0.02]">
                      <td className="py-2.5 px-4 font-mono font-bold text-brand">{cur.code}</td>
                      <td className="py-2.5 px-4">
                        <input
                          type="text"
                          disabled={!isAdmin}
                          value={cur.symbol}
                          onChange={(e) => {
                            const next = [...currencies];
                            next[idx] = { ...cur, symbol: e.target.value };
                            setCurrencies(next);
                          }}
                          className="w-14 bg-mist border border-ink/[0.1] rounded px-2 py-1 text-xs font-mono text-ink disabled:opacity-60"
                        />
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            disabled={!isAdmin}
                            value={cur.labelEn}
                            onChange={(e) => {
                              const next = [...currencies];
                              next[idx] = { ...cur, labelEn: e.target.value };
                              setCurrencies(next);
                            }}
                            className="w-32 bg-mist border border-ink/[0.1] rounded px-2 py-1 text-xs text-ink disabled:opacity-60"
                          />
                          <input
                            type="text"
                            disabled={!isAdmin}
                            value={cur.labelRu}
                            onChange={(e) => {
                              const next = [...currencies];
                              next[idx] = { ...cur, labelRu: e.target.value };
                              setCurrencies(next);
                            }}
                            className="w-36 bg-mist border border-ink/[0.1] rounded px-2 py-1 text-xs text-ink disabled:opacity-60"
                          />
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <input
                          type="number"
                          step="0.01"
                          min="0.0001"
                          disabled={!isAdmin || cur.code === 'USD'}
                          value={cur.ratePerUsd}
                          onChange={(e) => {
                            const next = [...currencies];
                            next[idx] = {
                              ...cur,
                              ratePerUsd: Math.max(0.0001, Number(e.target.value) || 1),
                            };
                            setCurrencies(next);
                          }}
                          className="w-24 text-right bg-mist border border-ink/[0.1] rounded px-2 py-1 text-xs font-mono tabular-nums text-ink disabled:opacity-60"
                        />
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <input
                          type="number"
                          min="1"
                          disabled={!isAdmin}
                          value={cur.roundStep}
                          onChange={(e) => {
                            const next = [...currencies];
                            next[idx] = {
                              ...cur,
                              roundStep: Math.max(1, Number(e.target.value) || 1),
                            };
                            setCurrencies(next);
                          }}
                          className="w-20 text-right bg-mist border border-ink/[0.1] rounded px-2 py-1 text-xs font-mono tabular-nums text-ink disabled:opacity-60"
                        />
                      </td>
                      <td className="py-2.5 px-4 text-center">
                        <input
                          type="checkbox"
                          disabled={!isAdmin || cur.code === 'USD'}
                          checked={cur.active !== false}
                          onChange={(e) => {
                            const next = [...currencies];
                            next[idx] = { ...cur, active: e.target.checked };
                            setCurrencies(next);
                          }}
                          className="accent-brand cursor-pointer"
                        />
                      </td>
                      {isAdmin && (
                        <td className="py-2.5 px-4 text-right">
                          {cur.code !== 'USD' && (
                            <button
                              type="button"
                              onClick={() =>
                                setCurrencies(currencies.filter((c) => c.code !== cur.code))
                              }
                              className="text-muted hover:text-danger cursor-pointer"
                              aria-label={`Remove ${cur.code}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {isAdmin && (
              <div className="p-4 bg-mist border-t border-ink/[0.06] grid grid-cols-2 md:grid-cols-6 gap-2.5 items-end text-xs">
                <label className="space-y-1">
                  <span className="text-muted block">{t('Код ISO', 'ISO Code')}</span>
                  <input
                    type="text"
                    placeholder="AED / GBP / IDR"
                    value={newCur.code}
                    onChange={(e) => setNewCur({ ...newCur, code: e.target.value.toUpperCase() })}
                    className="w-full bg-white border border-ink/[0.1] rounded px-2.5 py-1.5 font-mono text-ink"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-muted block">{t('Символ', 'Symbol')}</span>
                  <input
                    type="text"
                    placeholder="د.إ / £ / Rp"
                    value={newCur.symbol}
                    onChange={(e) => setNewCur({ ...newCur, symbol: e.target.value })}
                    className="w-full bg-white border border-ink/[0.1] rounded px-2.5 py-1.5 font-mono text-ink"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-muted block">{t('Название (EN)', 'Name (EN)')}</span>
                  <input
                    type="text"
                    placeholder="UAE Dirham"
                    value={newCur.labelEn}
                    onChange={(e) => setNewCur({ ...newCur, labelEn: e.target.value })}
                    className="w-full bg-white border border-ink/[0.1] rounded px-2.5 py-1.5 text-ink"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-muted block">Название (RU)</span>
                  <input
                    type="text"
                    placeholder="Дирхам ОАЭ"
                    value={newCur.labelRu}
                    onChange={(e) => setNewCur({ ...newCur, labelRu: e.target.value })}
                    className="w-full bg-white border border-ink/[0.1] rounded px-2.5 py-1.5 text-ink"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-muted block">{t('За 1 USD', 'Per 1 USD')}</span>
                  <input
                    type="number"
                    step="0.01"
                    value={newCur.ratePerUsd}
                    onChange={(e) => setNewCur({ ...newCur, ratePerUsd: Number(e.target.value) })}
                    className="w-full bg-white border border-ink/[0.1] rounded px-2.5 py-1.5 font-mono tabular-nums text-ink"
                  />
                </label>
                <button
                  type="button"
                  onClick={handleAddCurrency}
                  className="px-3 py-1.5 bg-wash hover:bg-sand text-ink font-medium rounded-ctl inline-flex items-center justify-center gap-1 cursor-pointer h-[30px]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t('Добавить', 'Add')}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 2: TAXONOMIES & AMENITIES */}
      {section === 'taxonomies' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Property Classes */}
          <div className="bg-white border border-line rounded-card p-5 space-y-4">
            <div>
              <h3 className="text-subhead">
                {t('Классы недвижимости', 'Canonical Property Classes')}
              </h3>
              <p className="text-xs text-muted">
                {t('Используются в каталоге, фильтрах и форме добавления.', 'Drives filters and listing studio selectors.')}
              </p>
            </div>
            <div className="space-y-1.5 max-h-56 overflow-y-auto text-xs">
              {taxonomies.propertyClasses.map((cls) => (
                <div
                  key={cls.id}
                  className="flex items-center justify-between bg-mist px-3 py-2 rounded-ctl border border-ink/[0.06]"
                >
                  <div>
                    <span className="font-mono text-brand">{cls.id}</span>
                    <span className="text-ink/25 mx-2">·</span>
                    <span className="text-ink">{cls.labelEn}</span>
                    <span className="text-muted"> / {cls.labelRu}</span>
                  </div>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() =>
                        setTaxonomies({
                          ...taxonomies,
                          propertyClasses: taxonomies.propertyClasses.filter((c) => c.id !== cls.id),
                        })
                      }
                      className="text-muted hover:text-danger cursor-pointer"
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
            </div>
            {isAdmin && (
              <div className="grid grid-cols-3 gap-2 text-xs">
                <input
                  type="text"
                  placeholder={t('Код латиницей, например penthouse', 'slug (e.g. penthouse)')}
                  value={newPropClass.id}
                  onChange={(e) => setNewPropClass({ ...newPropClass, id: e.target.value })}
                  className="bg-mist border border-ink/[0.1] rounded px-2 py-1.5 font-mono"
                />
                <input
                  type="text"
                  placeholder={t('Название на английском', 'English label')}
                  value={newPropClass.labelEn}
                  onChange={(e) => setNewPropClass({ ...newPropClass, labelEn: e.target.value })}
                  className="bg-mist border border-ink/[0.1] rounded px-2 py-1.5"
                />
                <button
                  type="button"
                  onClick={() => {
                    const id = newPropClass.id.trim().toLowerCase().replace(/\s+/g, '_');
                    if (!id || !newPropClass.labelEn.trim()) return;
                    setTaxonomies({
                      ...taxonomies,
                      propertyClasses: [
                        ...taxonomies.propertyClasses,
                        {
                          id,
                          labelEn: newPropClass.labelEn.trim(),
                          labelRu: newPropClass.labelRu.trim() || newPropClass.labelEn.trim(),
                        },
                      ],
                    });
                    setNewPropClass({ id: '', labelEn: '', labelRu: '' });
                  }}
                  className="bg-wash hover:bg-sand text-ink rounded font-medium cursor-pointer"
                >
                  {t('+ Класс', '+ Add Class')}
                </button>
              </div>
            )}
          </div>

          {/* Service Categories */}
          <div className="bg-white border border-line rounded-card p-5 space-y-4">
            <div>
              <h3 className="text-subhead">
                {t('Категории услуг', 'Canonical Service Categories')}
              </h3>
              <p className="text-xs text-muted">
                {t('Выберите существующие коды услуг. Для новых направлений создавайте раздел каталога; изменение базовых кодов требует обновления расчётов.','Select existing service IDs. For new directions create a catalogue vertical; new commerce IDs require a settlement migration.')}
                {registries.serviceCategoriesSource==='unavailable'&&<span role="alert"> {t('Справочник не подтверждён сервером.','Registry not verified by the server.')}</span>}
              </p>
            </div>
            <div className="space-y-1.5 max-h-56 overflow-y-auto text-xs">
              {taxonomies.serviceCategories.map((cat) => (
                <div
                  key={cat.id}
                  className="flex items-center justify-between bg-mist px-3 py-2 rounded-ctl border border-ink/[0.06]"
                >
                  <div>
                    <span className="font-mono text-brand">{cat.id}</span>
                    {!isSupportedServiceCategory(cat.id)&&<span className="text-danger"> {t('Код не поддерживается при создании услуги','ID unsupported for service creation')}</span>}
                    <span className="text-ink/25 mx-2">·</span>
                    <span className="text-ink">{cat.labelEn}</span>
                    <span className="text-muted"> / {cat.labelRu}</span>
                  </div>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() =>
                        setTaxonomies({
                          ...taxonomies,
                          serviceCategories: taxonomies.serviceCategories.filter(
                            (c) => c.id !== cat.id
                          ),
                        })
                      }
                      className="text-muted hover:text-danger cursor-pointer"
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
            </div>
            {isAdmin && (
              <div className="grid grid-cols-3 gap-2 text-xs">
                <select aria-label={t('Код услуги','Service ID')} value={newSvcCat.id}
                  onChange={e=>setNewSvcCat({...newSvcCat,id:e.target.value})}
                  className="bg-mist border border-ink/[0.1] rounded px-2 py-1.5 font-mono">
                  <option value="">{t('Выберите код','Choose ID')}</option>
                  {supportedServiceCategories.filter(id=>!taxonomies.serviceCategories.some(c=>c.id===id)).map(id=><option key={id} value={id}>{id}</option>)}
                </select>
                <input
                  type="text"
                  placeholder={t('Название на английском', 'English label')}
                  value={newSvcCat.labelEn}
                  onChange={(e) => setNewSvcCat({ ...newSvcCat, labelEn: e.target.value })}
                  className="bg-mist border border-ink/[0.1] rounded px-2 py-1.5"
                />
                <button
                  type="button"
                  onClick={() => {
                    const id = newSvcCat.id.trim().toLowerCase().replace(/\s+/g, '_');
                    if (!isSupportedServiceCategory(id) || !newSvcCat.labelEn.trim() || taxonomies.serviceCategories.some(c=>c.id===id)) return;
                    setTaxonomies({
                      ...taxonomies,
                      serviceCategories: [
                        ...taxonomies.serviceCategories,
                        {
                          id,
                          labelEn: newSvcCat.labelEn.trim(),
                          labelRu: newSvcCat.labelRu.trim() || newSvcCat.labelEn.trim(),
                        },
                      ],
                    });
                    setNewSvcCat({ id: '', labelEn: '', labelRu: '' });
                  }}
                  className="bg-wash hover:bg-sand text-ink rounded font-medium cursor-pointer"
                >
                  {t('+ Категория', '+ Add Category')}
                </button>
              </div>
            )}
          </div>

          {/* Project Amenities */}
          <div className="bg-white border border-line rounded-card p-5 space-y-4">
            <h3 className="text-subhead">
              {t('Инфраструктура комплекса', 'Project-Level Canonical Amenities')}
            </h3>
            {isAdmin && (
              <div className="flex gap-2 text-xs">
                <input
                  type="text"
                  placeholder={t('Напр., Private Marina Berth', 'e.g. Private Marina Berth')}
                  value={newProjAmenity}
                  onChange={(e) => setNewProjAmenity(e.target.value)}
                  className="flex-1 bg-mist border border-ink/[0.1] rounded px-2.5 py-1.5"
                />
                <button
                  type="button"
                  onClick={() => {
                    const val = newProjAmenity.trim();
                    if (!val || taxonomies.projectAmenities.includes(val)) return;
                    setTaxonomies({
                      ...taxonomies,
                      projectAmenities: [...taxonomies.projectAmenities, val],
                    });
                    setNewProjAmenity('');
                  }}
                  className="px-3 bg-wash hover:bg-sand rounded font-medium cursor-pointer"
                >
                  {t('Добавить', 'Add')}
                </button>
              </div>
            )}
            <div className="flex flex-wrap gap-2 text-xs">
              {taxonomies.projectAmenities.map((item) => (
                <span
                  key={item}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-mist border border-line rounded-ctl text-body"
                >
                  <span>{item}</span>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() =>
                        setTaxonomies({
                          ...taxonomies,
                          projectAmenities: taxonomies.projectAmenities.filter((a) => a !== item),
                        })
                      }
                      className="text-muted hover:text-danger cursor-pointer"
                    >
                      ×
                    </button>
                  )}
                </span>
              ))}
            </div>
          </div>

          {/* Unit Amenities */}
          <div className="bg-white border border-line rounded-card p-5 space-y-4">
            <h3 className="text-subhead">
              {t('Удобства в квартире или вилле', 'Unit-Level Canonical Amenities')}
            </h3>
            {isAdmin && (
              <div className="flex gap-2 text-xs">
                <input
                  type="text"
                  placeholder={t('Напр., Saltwater Plunge Pool', 'e.g. Saltwater Plunge Pool')}
                  value={newUnitAmenity}
                  onChange={(e) => setNewUnitAmenity(e.target.value)}
                  className="flex-1 bg-mist border border-ink/[0.1] rounded px-2.5 py-1.5"
                />
                <button
                  type="button"
                  onClick={() => {
                    const val = newUnitAmenity.trim();
                    if (!val || taxonomies.unitAmenities.includes(val)) return;
                    setTaxonomies({
                      ...taxonomies,
                      unitAmenities: [...taxonomies.unitAmenities, val],
                    });
                    setNewUnitAmenity('');
                  }}
                  className="px-3 bg-wash hover:bg-sand rounded font-medium cursor-pointer"
                >
                  {t('Добавить', 'Add')}
                </button>
              </div>
            )}
            <div className="flex flex-wrap gap-2 text-xs">
              {taxonomies.unitAmenities.map((item) => (
                <span
                  key={item}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-mist border border-line rounded-ctl text-body"
                >
                  <span>{item}</span>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() =>
                        setTaxonomies({
                          ...taxonomies,
                          unitAmenities: taxonomies.unitAmenities.filter((a) => a !== item),
                        })
                      }
                      className="text-muted hover:text-danger cursor-pointer"
                    >
                      ×
                    </button>
                  )}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 3: COMMISSIONS & GUEST PROTECTION SLA */}
      {section === 'commissions' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white border border-line rounded-card p-5 space-y-4">
            <div>
              <h3 className="text-card">
                {t('Базовые комиссии по разделам, %', 'Default Commission Rates by Vertical (%)')}
              </h3>
              <p className="text-xs text-muted mt-0.5">
                {t(
                  'Сначала проверяем ставку для объекта. Если её нет, берём ставку из договора с партнёром. Если и она не указана, действует базовая ставка раздела.',
                  'Resolution hierarchy: Listing Override → Partner Agreement Override → Vertical Default.'
                )}
              </p>
            </div>

            <div className="space-y-3">
              {verticalRows.map((row) => (
                <div
                  key={row.key}
                  className="flex items-center justify-between gap-4 bg-mist border border-ink/[0.06] rounded-ctl px-4 py-3"
                >
                  <div>
                    <div className="text-xs font-medium text-ink">{row.label}</div>
                    <div className="text-xs text-muted">{row.hint}</div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={0}
                      max={50}
                      step={0.5}
                      disabled={!isAdmin}
                      value={commissions.verticalDefaults[row.key]}
                      onChange={(e) =>
                        setCommissions({
                          ...commissions,
                          verticalDefaults: {
                            ...commissions.verticalDefaults,
                            [row.key]: Math.min(50, Math.max(0, Number(e.target.value) || 0)),
                          },
                        })
                      }
                      className="w-20 text-right bg-white border border-line rounded px-2.5 py-1.5 text-sm font-mono font-bold text-brand tabular-nums disabled:opacity-60"
                    />
                    <span className="text-xs font-mono text-muted">%</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 bg-white border border-line rounded-card p-5 space-y-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-confirmed" />
              <h3 className="text-card">
                {t('Сроки ответа по внешнему календарю и защита гостей', 'External Calendar SLA & Guest Protection')}
              </h3>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="text-muted block">
                  {t('Срок подтверждения брони, ч', 'Partner SLA (hours)')}
                </span>
                <input
                  type="number"
                  min={1}
                  max={72}
                  disabled={!isAdmin}
                  value={commissions.defaultPartnerSlaHours}
                  onChange={(e) =>
                    setCommissions({
                      ...commissions,
                      defaultPartnerSlaHours: Math.max(1, Number(e.target.value) || 4),
                    })
                  }
                  className="w-full bg-mist border border-ink/[0.1] rounded px-3 py-2 font-mono tabular-nums text-ink disabled:opacity-60"
                />
              </label>

              <label className="space-y-1">
                <span className="text-muted block">
                  {t('Срок подбора замены, ч', 'Backup Unit Window (hrs)')}
                </span>
                <input
                  type="number"
                  min={1}
                  max={72}
                  disabled={!isAdmin}
                  value={commissions.backupAlternativeGuaranteeHours}
                  onChange={(e) =>
                    setCommissions({
                      ...commissions,
                      backupAlternativeGuaranteeHours: Math.max(1, Number(e.target.value) || 6),
                    })
                  }
                  className="w-full bg-mist border border-ink/[0.1] rounded px-3 py-2 font-mono tabular-nums text-ink disabled:opacity-60"
                />
              </label>
            </div>

            <label className="space-y-1 text-xs block">
              <span className="text-muted block">{t('Политика защиты (EN)', 'Protection Policy (EN)')}</span>
              <textarea
                rows={3}
                disabled={!isAdmin}
                value={commissions.escrowHoldPolicyEn}
                onChange={(e) =>
                  setCommissions({ ...commissions, escrowHoldPolicyEn: e.target.value })
                }
                className="w-full bg-mist border border-ink/[0.1] rounded px-3 py-2 text-ink disabled:opacity-60"
              />
            </label>

            <label className="space-y-1 text-xs block">
              <span className="text-muted block">Политика защиты (RU)</span>
              <textarea
                rows={3}
                disabled={!isAdmin}
                value={commissions.escrowHoldPolicyRu}
                onChange={(e) =>
                  setCommissions({ ...commissions, escrowHoldPolicyRu: e.target.value })
                }
                className="w-full bg-mist border border-ink/[0.1] rounded px-3 py-2 text-ink disabled:opacity-60"
              />
            </label>
          </div>
        </div>
      )}
    </div>
  );
}
