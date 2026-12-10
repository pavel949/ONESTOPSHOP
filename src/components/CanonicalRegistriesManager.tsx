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
        await onSaveCurrencies(currencies);
        setStatusMsg({
          type: 'success',
          text: t(
            'Канонический реестр валют и курсов обновлён в реальном времени по всей платформе.',
            'Canonical currencies & live FX rates saved and synced across the platform.'
          ),
        });
      } else if (section === 'taxonomies') {
        await onSaveTaxonomies(taxonomies);
        setStatusMsg({
          type: 'success',
          text: t(
            'Канонические таксономии и удобства сохранены.',
            'Canonical taxonomies and amenity registries saved.'
          ),
        });
      } else {
        await onSaveCommissions(commissions);
        setStatusMsg({
          type: 'success',
          text: t(
            'Дефолтные комиссии вертикалей и политика SLA/защиты обновлены.',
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
      label: t('Продажа недвижимости (New-Build / Resale)', 'Property Sales (New-Build / Resale)'),
      hint: t('Агентская комиссия со сделки купли-продажи', 'Brokerage commission on closed sales'),
    },
    {
      key: 'local_service',
      label: t('Локальные сервисы', 'Local Services'),
      hint: t('Визы, юристы, клининг, трансферы, быт', 'Visas, legal, cleaning, transfers & home care'),
    },
    {
      key: 'experience_charter',
      label: t('Впечатления и чартеры яхт', 'Experiences & Yacht Charters'),
      hint: t('Морские программы, катамараны, VIP-туры', 'Sea charters, private boats & curated tours'),
    },
  ];

  return (
    <div className="space-y-6 text-[#14171A]">
      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#14171A]/[0.08] pb-4">
        <div className="inline-flex flex-wrap items-center gap-1.5 bg-white p-1 rounded-lg border border-[#14171A]/[0.08]">
          <button
            type="button"
            onClick={() => {
              setSection('currencies');
              setStatusMsg(null);
            }}
            className={`px-3.5 py-2 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              section === 'currencies'
                ? 'bg-[#F2EFE9] text-[#0F4C4C]'
                : 'text-[#5E666E] hover:text-[#14171A]'
            }`}
          >
            <Coins className="w-3.5 h-3.5" />
            <span>{t('Валюты и курсы FX', 'Currencies & Live FX')}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setSection('taxonomies');
              setStatusMsg(null);
            }}
            className={`px-3.5 py-2 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              section === 'taxonomies'
                ? 'bg-[#F2EFE9] text-[#0F4C4C]'
                : 'text-[#5E666E] hover:text-[#14171A]'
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
            className={`px-3.5 py-2 rounded-md text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              section === 'commissions'
                ? 'bg-[#F2EFE9] text-[#0F4C4C]'
                : 'text-[#5E666E] hover:text-[#14171A]'
            }`}
          >
            <Percent className="w-3.5 h-3.5" />
            <span>{t('Комиссии и SLA защиты', 'Commissions & Protection SLA')}</span>
          </button>
        </div>

        {isAdmin ? (
          <button
            type="button"
            disabled={saving}
            onClick={handleSaveActiveSection}
            className="px-4 py-2 bg-[#0F4C4C] hover:bg-[#0B3A3A] disabled:opacity-50 text-white text-xs font-semibold rounded-md inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? t('Сохранение...', 'Saving...') : t('Сохранить реестр', 'Save Registry')}</span>
          </button>
        ) : (
          <div className="inline-flex items-center gap-1.5 text-xs text-[#5E666E]">
            <Lock className="w-3.5 h-3.5 text-[#0F4C4C]" />
            <span>{t('Только просмотр (требуются права Админа)', 'Read-only (Admin required to edit)')}</span>
          </div>
        )}
      </div>

      {statusMsg && (
        <div
          className={`p-3.5 rounded-lg border text-xs flex items-center gap-2 ${
            statusMsg.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-[#157F56]'
              : 'bg-rose-500/10 border-rose-500/30 text-[#C53030]'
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
          <div className="bg-white border border-[#14171A]/[0.08] rounded-xl overflow-hidden">
            <div className="p-5 border-b border-[#14171A]/[0.08]">
              <h3 className="text-card">
                {t('Канонические валюты и обменные курсы (база = 1 USD)', 'Canonical Currencies & Exchange Rates (Base = 1 USD)')}
              </h3>
              <p className="text-xs text-[#5E666E] mt-0.5">
                {t(
                  'Изменения мгновенно применяются ко всем ценникам недвижимости, чартеров, сервисов и конвертеру валют.',
                  'Changes immediately propagate to every property price, yacht charter, service card, and currency converter widget.'
                )}
              </p>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FAF8F4] text-[#5E666E] border-b border-[#14171A]/[0.06]">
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
                <tbody className="divide-y divide-[#14171A]/[0.05]">
                  {currencies.map((cur, idx) => (
                    <tr key={cur.code} className="hover:bg-[#14171A]/[0.02]">
                      <td className="py-2.5 px-4 font-mono font-bold text-[#0F4C4C]">{cur.code}</td>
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
                          className="w-14 bg-[#FAF8F4] border border-[#14171A]/[0.1] rounded px-2 py-1 text-xs font-mono text-[#14171A] disabled:opacity-60"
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
                            className="w-32 bg-[#FAF8F4] border border-[#14171A]/[0.1] rounded px-2 py-1 text-xs text-[#14171A] disabled:opacity-60"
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
                            className="w-36 bg-[#FAF8F4] border border-[#14171A]/[0.1] rounded px-2 py-1 text-xs text-[#14171A] disabled:opacity-60"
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
                          className="w-24 text-right bg-[#FAF8F4] border border-[#14171A]/[0.1] rounded px-2 py-1 text-xs font-mono tabular-nums text-[#14171A] disabled:opacity-60"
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
                          className="w-20 text-right bg-[#FAF8F4] border border-[#14171A]/[0.1] rounded px-2 py-1 text-xs font-mono tabular-nums text-[#14171A] disabled:opacity-60"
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
                          className="accent-[#0F4C4C] cursor-pointer"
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
                              className="text-[#5E666E] hover:text-[#C53030] cursor-pointer"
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
              <div className="p-4 bg-[#FAF8F4] border-t border-[#14171A]/[0.06] grid grid-cols-2 md:grid-cols-6 gap-2.5 items-end text-xs">
                <label className="space-y-1">
                  <span className="text-[#5E666E] block">{t('Код ISO', 'ISO Code')}</span>
                  <input
                    type="text"
                    placeholder="AED / GBP / IDR"
                    value={newCur.code}
                    onChange={(e) => setNewCur({ ...newCur, code: e.target.value.toUpperCase() })}
                    className="w-full bg-white border border-[#14171A]/[0.1] rounded px-2.5 py-1.5 font-mono text-[#14171A]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#5E666E] block">{t('Символ', 'Symbol')}</span>
                  <input
                    type="text"
                    placeholder="د.إ / £ / Rp"
                    value={newCur.symbol}
                    onChange={(e) => setNewCur({ ...newCur, symbol: e.target.value })}
                    className="w-full bg-white border border-[#14171A]/[0.1] rounded px-2.5 py-1.5 font-mono text-[#14171A]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#5E666E] block">{t('Название (EN)', 'Name (EN)')}</span>
                  <input
                    type="text"
                    placeholder="UAE Dirham"
                    value={newCur.labelEn}
                    onChange={(e) => setNewCur({ ...newCur, labelEn: e.target.value })}
                    className="w-full bg-white border border-[#14171A]/[0.1] rounded px-2.5 py-1.5 text-[#14171A]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#5E666E] block">Название (RU)</span>
                  <input
                    type="text"
                    placeholder="Дирхам ОАЭ"
                    value={newCur.labelRu}
                    onChange={(e) => setNewCur({ ...newCur, labelRu: e.target.value })}
                    className="w-full bg-white border border-[#14171A]/[0.1] rounded px-2.5 py-1.5 text-[#14171A]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[#5E666E] block">{t('За 1 USD', 'Per 1 USD')}</span>
                  <input
                    type="number"
                    step="0.01"
                    value={newCur.ratePerUsd}
                    onChange={(e) => setNewCur({ ...newCur, ratePerUsd: Number(e.target.value) })}
                    className="w-full bg-white border border-[#14171A]/[0.1] rounded px-2.5 py-1.5 font-mono tabular-nums text-[#14171A]"
                  />
                </label>
                <button
                  type="button"
                  onClick={handleAddCurrency}
                  className="px-3 py-1.5 bg-[#F2EFE9] hover:bg-[#E9E4DA] text-[#14171A] font-medium rounded-md inline-flex items-center justify-center gap-1 cursor-pointer h-[30px]"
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
          <div className="bg-white border border-[#14171A]/[0.08] rounded-xl p-5 space-y-4">
            <div>
              <h3 className="text-subhead">
                {t('Классы недвижимости', 'Canonical Property Classes')}
              </h3>
              <p className="text-xs text-[#5E666E]">
                {t('Используются в каталоге, фильтрах и форме добавления.', 'Drives filters and listing studio selectors.')}
              </p>
            </div>
            <div className="space-y-1.5 max-h-56 overflow-y-auto text-xs">
              {taxonomies.propertyClasses.map((cls) => (
                <div
                  key={cls.id}
                  className="flex items-center justify-between bg-[#FAF8F4] px-3 py-2 rounded-md border border-[#14171A]/[0.06]"
                >
                  <div>
                    <span className="font-mono text-[#0F4C4C]">{cls.id}</span>
                    <span className="text-[#14171A]/25 mx-2">·</span>
                    <span className="text-[#14171A]">{cls.labelEn}</span>
                    <span className="text-[#5E666E]"> / {cls.labelRu}</span>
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
                      className="text-[#5E666E] hover:text-[#C53030] cursor-pointer"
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
                  placeholder={t('slug (напр. penthouse)', 'slug (e.g. penthouse)')}
                  value={newPropClass.id}
                  onChange={(e) => setNewPropClass({ ...newPropClass, id: e.target.value })}
                  className="bg-[#FAF8F4] border border-[#14171A]/[0.1] rounded px-2 py-1.5 font-mono"
                />
                <input
                  type="text"
                  placeholder={t('Название на английском', 'English label')}
                  value={newPropClass.labelEn}
                  onChange={(e) => setNewPropClass({ ...newPropClass, labelEn: e.target.value })}
                  className="bg-[#FAF8F4] border border-[#14171A]/[0.1] rounded px-2 py-1.5"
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
                  className="bg-[#F2EFE9] hover:bg-[#E9E4DA] text-[#14171A] rounded font-medium cursor-pointer"
                >
                  {t('+ Класс', '+ Add Class')}
                </button>
              </div>
            )}
          </div>

          {/* Service Categories */}
          <div className="bg-white border border-[#14171A]/[0.08] rounded-xl p-5 space-y-4">
            <div>
              <h3 className="text-subhead">
                {t('Категории локальных сервисов', 'Canonical Service Categories')}
              </h3>
              <p className="text-xs text-[#5E666E]">
                {t('Поддерживаемые направления для партнёров-специалистов.', 'Supported tracks for verified local specialists.')}
              </p>
            </div>
            <div className="space-y-1.5 max-h-56 overflow-y-auto text-xs">
              {taxonomies.serviceCategories.map((cat) => (
                <div
                  key={cat.id}
                  className="flex items-center justify-between bg-[#FAF8F4] px-3 py-2 rounded-md border border-[#14171A]/[0.06]"
                >
                  <div>
                    <span className="font-mono text-[#0F4C4C]">{cat.id}</span>
                    <span className="text-[#14171A]/25 mx-2">·</span>
                    <span className="text-[#14171A]">{cat.labelEn}</span>
                    <span className="text-[#5E666E]"> / {cat.labelRu}</span>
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
                      className="text-[#5E666E] hover:text-[#C53030] cursor-pointer"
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
                  placeholder={t('slug (напр. wellness)', 'slug (e.g. wellness)')}
                  value={newSvcCat.id}
                  onChange={(e) => setNewSvcCat({ ...newSvcCat, id: e.target.value })}
                  className="bg-[#FAF8F4] border border-[#14171A]/[0.1] rounded px-2 py-1.5 font-mono"
                />
                <input
                  type="text"
                  placeholder={t('Название на английском', 'English label')}
                  value={newSvcCat.labelEn}
                  onChange={(e) => setNewSvcCat({ ...newSvcCat, labelEn: e.target.value })}
                  className="bg-[#FAF8F4] border border-[#14171A]/[0.1] rounded px-2 py-1.5"
                />
                <button
                  type="button"
                  onClick={() => {
                    const id = newSvcCat.id.trim().toLowerCase().replace(/\s+/g, '_');
                    if (!id || !newSvcCat.labelEn.trim()) return;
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
                  className="bg-[#F2EFE9] hover:bg-[#E9E4DA] text-[#14171A] rounded font-medium cursor-pointer"
                >
                  {t('+ Категория', '+ Add Category')}
                </button>
              </div>
            )}
          </div>

          {/* Project Amenities */}
          <div className="bg-white border border-[#14171A]/[0.08] rounded-xl p-5 space-y-4">
            <h3 className="text-subhead">
              {t('Удобства уровня проекта / комплекса', 'Project-Level Canonical Amenities')}
            </h3>
            {isAdmin && (
              <div className="flex gap-2 text-xs">
                <input
                  type="text"
                  placeholder={t('Напр., Private Marina Berth', 'e.g. Private Marina Berth')}
                  value={newProjAmenity}
                  onChange={(e) => setNewProjAmenity(e.target.value)}
                  className="flex-1 bg-[#FAF8F4] border border-[#14171A]/[0.1] rounded px-2.5 py-1.5"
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
                  className="px-3 bg-[#F2EFE9] hover:bg-[#E9E4DA] rounded font-medium cursor-pointer"
                >
                  {t('Добавить', 'Add')}
                </button>
              </div>
            )}
            <div className="flex flex-wrap gap-2 text-xs">
              {taxonomies.projectAmenities.map((item) => (
                <span
                  key={item}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#FAF8F4] border border-[#14171A]/[0.08] rounded-md text-[#424950]"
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
                      className="text-[#5E666E] hover:text-[#C53030] cursor-pointer"
                    >
                      ×
                    </button>
                  )}
                </span>
              ))}
            </div>
          </div>

          {/* Unit Amenities */}
          <div className="bg-white border border-[#14171A]/[0.08] rounded-xl p-5 space-y-4">
            <h3 className="text-subhead">
              {t('Удобства уровня юнита / виллы', 'Unit-Level Canonical Amenities')}
            </h3>
            {isAdmin && (
              <div className="flex gap-2 text-xs">
                <input
                  type="text"
                  placeholder={t('Напр., Saltwater Plunge Pool', 'e.g. Saltwater Plunge Pool')}
                  value={newUnitAmenity}
                  onChange={(e) => setNewUnitAmenity(e.target.value)}
                  className="flex-1 bg-[#FAF8F4] border border-[#14171A]/[0.1] rounded px-2.5 py-1.5"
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
                  className="px-3 bg-[#F2EFE9] hover:bg-[#E9E4DA] rounded font-medium cursor-pointer"
                >
                  {t('Добавить', 'Add')}
                </button>
              </div>
            )}
            <div className="flex flex-wrap gap-2 text-xs">
              {taxonomies.unitAmenities.map((item) => (
                <span
                  key={item}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-[#FAF8F4] border border-[#14171A]/[0.08] rounded-md text-[#424950]"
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
                      className="text-[#5E666E] hover:text-[#C53030] cursor-pointer"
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
          <div className="lg:col-span-7 bg-white border border-[#14171A]/[0.08] rounded-xl p-5 space-y-4">
            <div>
              <h3 className="text-card">
                {t('Базовые комиссии по вертикалям (%)', 'Default Commission Rates by Vertical (%)')}
              </h3>
              <p className="text-xs text-[#5E666E] mt-0.5">
                {t(
                  'Приоритет расчёта: Переопределение объекта → Соглашение партнёра → Базовая ставка вертикали.',
                  'Resolution hierarchy: Listing Override → Partner Agreement Override → Vertical Default.'
                )}
              </p>
            </div>

            <div className="space-y-3">
              {verticalRows.map((row) => (
                <div
                  key={row.key}
                  className="flex items-center justify-between gap-4 bg-[#FAF8F4] border border-[#14171A]/[0.06] rounded-lg px-4 py-3"
                >
                  <div>
                    <div className="text-xs font-medium text-[#14171A]">{row.label}</div>
                    <div className="text-[11px] text-[#5E666E]">{row.hint}</div>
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
                      className="w-20 text-right bg-white border border-[#14171A]/[0.12] rounded px-2.5 py-1.5 text-sm font-mono font-bold text-[#0F4C4C] tabular-nums disabled:opacity-60"
                    />
                    <span className="text-xs font-mono text-[#5E666E]">%</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 bg-white border border-[#14171A]/[0.08] rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#157F56]" />
              <h3 className="text-card">
                {t('SLA внешнего календаря и защита гостей', 'External Calendar SLA & Guest Protection')}
              </h3>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="text-[#5E666E] block">
                  {t('SLA подтверждения (часы)', 'Partner SLA (hours)')}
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
                  className="w-full bg-[#FAF8F4] border border-[#14171A]/[0.1] rounded px-3 py-2 font-mono tabular-nums text-[#14171A] disabled:opacity-60"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[#5E666E] block">
                  {t('Окно замены объекта (часы)', 'Backup Unit Window (hrs)')}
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
                  className="w-full bg-[#FAF8F4] border border-[#14171A]/[0.1] rounded px-3 py-2 font-mono tabular-nums text-[#14171A] disabled:opacity-60"
                />
              </label>
            </div>

            <label className="space-y-1 text-xs block">
              <span className="text-[#5E666E] block">{t('Политика защиты (EN)', 'Protection Policy (EN)')}</span>
              <textarea
                rows={3}
                disabled={!isAdmin}
                value={commissions.escrowHoldPolicyEn}
                onChange={(e) =>
                  setCommissions({ ...commissions, escrowHoldPolicyEn: e.target.value })
                }
                className="w-full bg-[#FAF8F4] border border-[#14171A]/[0.1] rounded px-3 py-2 text-[#14171A] disabled:opacity-60"
              />
            </label>

            <label className="space-y-1 text-xs block">
              <span className="text-[#5E666E] block">Политика защиты (RU)</span>
              <textarea
                rows={3}
                disabled={!isAdmin}
                value={commissions.escrowHoldPolicyRu}
                onChange={(e) =>
                  setCommissions({ ...commissions, escrowHoldPolicyRu: e.target.value })
                }
                className="w-full bg-[#FAF8F4] border border-[#14171A]/[0.1] rounded px-3 py-2 text-[#14171A] disabled:opacity-60"
              />
            </label>
          </div>
        </div>
      )}
    </div>
  );
}
