import React, { useMemo, useState } from 'react';
import { X, Layers } from 'lucide-react';
import type { PropertyComplex, ProjectBuilding, ProjectPhase } from '../types';
import { generateBulkUnits, parseUnitsCsv, type BulkUnitDraft } from '../domain/bulkUnits';
import { foreignTenureOptions } from '../domain/realEstate';
import { writeBulkUnits } from '../services/propertyStructure';
import { useLanguage } from '../i18n';

const inputCls =
  'w-full rounded-lg border border-[#14171A]/[0.15] bg-white px-3 py-2 text-sm text-[#14171A]';

const num = (v: string) => (v.trim() === '' ? NaN : Number(v));

export default function BulkUnitsModal({
  project,
  phases,
  buildings,
  ownerId,
  onClose,
  onDone,
}: {
  project: PropertyComplex;
  phases: ProjectPhase[];
  buildings: ProjectBuilding[];
  ownerId: string;
  onClose: () => void;
  onDone?: () => void;
}) {
  const { t } = useLanguage();
  const [mode, setMode] = useState<'grid' | 'csv'>('grid');
  const [buildingId, setBuildingId] = useState(buildings[0]?.id ?? '');
  const [label, setLabel] = useState(buildings[0]?.name?.slice(0, 4) ?? 'A');
  const [floorFrom, setFloorFrom] = useState('1');
  const [floorTo, setFloorTo] = useState('10');
  const [perFloor, setPerFloor] = useState('6');
  const [bedrooms, setBedrooms] = useState('1');
  const [bathrooms, setBathrooms] = useState('1');
  const [area, setArea] = useState('38');
  const [view, setView] = useState('');
  const [basePrice, setBasePrice] = useState('');
  const [step, setStep] = useState('0');
  const [kind, setKind] = useState<'new' | 'resale'>('new');
  const [csv, setCsv] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const building = buildings.find((b) => b.id === buildingId);
  const tenures = useMemo(
    () => foreignTenureOptions(project.propertyClass, building?.foreignQuota, Number(area) || 0),
    [project.propertyClass, building, area]
  );

  const result = useMemo<{ units: BulkUnitDraft[]; errors: string[] }>(() => {
    const common = {
      buildingId: buildingId || undefined,
      buildingLabel: label.trim() || 'A',
      phaseId: building?.phaseId,
      kind,
      tenures,
    };
    if (mode === 'csv') return parseUnitsCsv(csv, common);
    return generateBulkUnits({
      ...common,
      floorFrom: num(floorFrom),
      floorTo: num(floorTo),
      perFloor: num(perFloor),
      templates: {},
      fallback: {
        bedrooms: num(bedrooms) || 0,
        bathrooms: num(bathrooms) || 0,
        areaSqm: num(area) || 0,
        viewType: view.trim() || undefined,
      },
      basePrice: num(basePrice) || 0,
      priceStepPerFloor: num(step) || 0,
    });
  }, [mode, csv, buildingId, label, building, kind, tenures, floorFrom, floorTo, perFloor, bedrooms, bathrooms, area, view, basePrice, step]);

  const errorText = (e: string) => {
    if (e === 'floors') return t('Проверьте этажи: «до» не может быть меньше «от».', 'Check floors: "to" cannot be below "from".');
    if (e === 'perFloor') return t('Укажите квартир на этаже.', 'Set units per floor.');
    if (e === 'too_many') return t('За один раз можно создать не больше 600 квартир.', 'At most 600 units at once.');
    if (e === 'empty') return t('Вставьте строки CSV.', 'Paste CSV rows.');
    return e;
  };
  const invalidArea = mode === 'grid' && !(num(area) >= 1);

  const submit = async () => {
    if (result.errors.length || result.units.length === 0 || invalidArea) return;
    setBusy(true);
    setMessage(null);
    try {
      const r = await writeBulkUnits(project.id, ownerId, result.units, (d, total) =>
        setProgress(`${d} / ${total}`)
      );
      setMessage(
        t(
          `Создано квартир: ${r.created}. Уже были в базе и пропущены: ${r.skipped}.`,
          `Created ${r.created} units. Skipped ${r.skipped} that already existed.`
        )
      );
      onDone?.();
    } catch {
      setMessage(t('Не удалось сохранить. Проверьте права и попробуйте ещё раз.', 'Could not save. Check permissions and retry.'));
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4">
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <Layers className="w-5 h-5" />
            <h3 className="text-lg font-semibold text-[#14171A]">
              {t('Массовое создание квартир', 'Create units in bulk')} · {project.title}
            </h3>
          </div>
          <button type="button" onClick={onClose} className="cursor-pointer" aria-label="close">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="inline-flex bg-[#F2EFE9] p-1 rounded-xl text-xs font-semibold">
          {(['grid', 'csv'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`px-3 py-1.5 rounded-lg cursor-pointer ${mode === m ? 'bg-white shadow-sm' : ''}`}
            >
              {m === 'grid' ? t('Этажи × квартиры', 'Floors × units') : t('Вставить CSV', 'Paste CSV')}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <label className="text-xs space-y-1">
            <span>{t('Корпус', 'Building')}</span>
            <select
              className={inputCls}
              value={buildingId}
              onChange={(e) => {
                setBuildingId(e.target.value);
                const b = buildings.find((x) => x.id === e.target.value);
                if (b) setLabel(b.name.slice(0, 4));
              }}
            >
              <option value="">{t('Без корпуса', 'No building')}</option>
              {buildings.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                  {b.phaseId ? ` · ${phases.find((p) => p.id === b.phaseId)?.name ?? ''}` : ''}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs space-y-1">
            <span>{t('Буква в номере (A → A101)', 'Code prefix (A → A101)')}</span>
            <input className={inputCls} value={label} maxLength={6} onChange={(e) => setLabel(e.target.value)} />
          </label>
          <label className="text-xs space-y-1">
            <span>{t('Продажа', 'Sale type')}</span>
            <select className={inputCls} value={kind} onChange={(e) => setKind(e.target.value as 'new' | 'resale')}>
              <option value="new">{t('От застройщика', 'New (developer)')}</option>
              <option value="resale">{t('Вторичка', 'Resale')}</option>
            </select>
          </label>
          <div className="text-xs space-y-1">
            <span>{t('Доступно иностранцу', 'Open to foreigners')}</span>
            <div className="text-sm font-medium">{tenures.join(' / ')}</div>
          </div>
        </div>

        {mode === 'grid' ? (
          <div className="grid grid-cols-3 gap-3">
            {[
              [t('Этаж от', 'Floor from'), floorFrom, setFloorFrom],
              [t('Этаж до', 'Floor to'), floorTo, setFloorTo],
              [t('Квартир на этаже', 'Units per floor'), perFloor, setPerFloor],
              [t('Спален', 'Bedrooms'), bedrooms, setBedrooms],
              [t('Ванных', 'Bathrooms'), bathrooms, setBathrooms],
              [t('Площадь, м²', 'Area, sqm'), area, setArea],
              [t('Цена на первом этаже, ฿', 'Price on lowest floor, ฿'), basePrice, setBasePrice],
              [t('Прибавка за этаж, ฿', 'Added per floor, ฿'), step, setStep],
              [t('Вид из окна', 'View'), view, setView],
            ].map(([lbl, val, set]) => (
              <label key={lbl as string} className="text-xs space-y-1">
                <span>{lbl as string}</span>
                <input
                  className={inputCls}
                  value={val as string}
                  onChange={(e) => (set as (v: string) => void)(e.target.value)}
                />
              </label>
            ))}
          </div>
        ) : (
          <label className="text-xs space-y-1 block">
            <span>
              {t(
                'Колонки: code, floor, bedrooms, bathrooms, area, price, view. Цена и вид необязательны.',
                'Columns: code, floor, bedrooms, bathrooms, area, price, view. Price and view are optional.'
              )}
            </span>
            <textarea
              className={`${inputCls} font-mono h-40`}
              value={csv}
              onChange={(e) => setCsv(e.target.value)}
              placeholder={'code,floor,bedrooms,bathrooms,area,price\nA101,1,1,1,38,4200000'}
            />
          </label>
        )}

        {result.errors.length > 0 ? (
          <ul className="text-xs text-red-600 space-y-0.5">
            {result.errors.slice(0, 6).map((e) => (
              <li key={e}>{errorText(e)}</li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-[#5E666E]">
            {t('Будет создано квартир: ', 'Units to create: ')}
            <b>{result.units.length}</b>
            {result.units[0] ? ` · ${result.units[0].unitCode} … ${result.units[result.units.length - 1].unitCode}` : ''}
          </p>
        )}

        {message && <p className="text-sm text-[#14171A]">{message}</p>}

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg text-sm border border-[#14171A]/[0.15] cursor-pointer">
            {t('Закрыть', 'Close')}
          </button>
          <button
            type="button"
            disabled={busy || result.errors.length > 0 || result.units.length === 0 || invalidArea}
            onClick={submit}
            className="px-4 py-2 rounded-lg text-sm bg-[#14171A] text-white disabled:opacity-40 cursor-pointer"
          >
            {busy ? progress ?? '…' : t('Создать', 'Create')}
          </button>
        </div>
      </div>
    </div>
  );
}
