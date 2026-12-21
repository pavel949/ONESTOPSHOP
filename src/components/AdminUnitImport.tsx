import { useCallback, useEffect, useMemo, useState } from 'react';
import { DriveFilePickerModal } from './GoogleDriveWorkspace';
import { fingerprint } from '../domain/intent';
import { useLanguage } from '../i18n';
import { useCurrency } from '../currency';
import {
  IMPORT_FIELDS,editImportCell,
  IMPORT_FIELD_LABEL,
  applicableChanges,
  autoMapColumns,
  dataAsOf,
  daysSince,
  detectHeaderRow,
  diffUnits,
  importBatches,
  prepareImportRows,
  parsePastedUnitTable,
  IMPORT_PASTE_MAX_CHARS,
  type ColumnMapping,
  type ImportDiff,
  type ImportField,
  type UnitChange,
} from '../domain/unitImport';
import { fetchPropertyStructure } from '../services/propertyStructure';
import {
  applyUnitImport,
  fetchImportJournal,
  fetchImportHolds,
  fetchImportSource,
  saveImportSource,
  tableFromFile,
  tableFromLink,
} from '../services/unitImport';
import type { PropertyStructure } from '../domain/propertyBodies';
import type { ImportJournalEntry, PropertyComplex } from '../types';

const field = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900';
const btn = 'rounded-lg px-3 py-2 text-sm font-semibold disabled:opacity-50';

const ERROR_TEXT: Record<string, { ru: string; en: string }> = {
  paste_too_large: { ru: 'Слишком большой текст. Загрузите таблицу файлом.', en: 'Text is too large. Upload a spreadsheet instead.' },
  paste_table_required: { ru: 'Вставьте таблицу с заголовками и номером юнита. Свободный текст внесите вручную.', en: 'Paste a table with headers and a unit code. Enter unstructured text manually.' },
  file_row_limit: { ru: 'Больше 10 000 строк данных.', en: 'More than 10,000 data rows.' },
  unterminated_quote: { ru: 'В файле CSV не закрыты кавычки. Исправьте файл и загрузите его ещё раз.', en: 'Unclosed quote in CSV. Check the file.' },
  holds_changed: { ru: 'Появилась новая сделка. Выберите проект заново и сверьте изменения.', en: 'A new deal holds a unit. Reload the project and check again.' },
  bad_link: { ru: 'Вставьте ссылку на Google Таблицу или файл на Google Диске.', en: 'This is not a Google Sheet or Drive link.' },
  not_shared: { ru: 'Нет доступа к файлу. Загрузите его с устройства или проверьте настройки доступа по ссылке.', en: 'The file is private. Share it as "anyone with the link", or upload the file.' },
  too_large: { ru: 'Файл больше 5 МБ.', en: 'File is over 5 MB.' },
  not_configured: { ru: 'Загрузка по ссылке не настроена. Выберите файл на устройстве.', en: 'Server link import is not configured. Upload the file.' },
  upstream: { ru: 'Google не ответил. Повторите попытку или загрузите файл с устройства.', en: 'Google did not answer. Try again or upload the file.' },
};

const KIND_LABEL: Record<UnitChange['kind'], { ru: string; en: string }> = {
  new: { ru: 'Новый', en: 'New' },
  status: { ru: 'Статус', en: 'Status' },
  price: { ru: 'Цена', en: 'Price' },
  details: { ru: 'Параметры', en: 'Details' },
  blocked: { ru: 'Пропущен', en: 'Skipped' },
  unchanged: { ru: 'Без изменений', en: 'Unchanged' },
};

const NOTE_TEXT: Record<string, { ru: string; en: string }> = {
  held_by_deal: { ru: 'объект участвует в сделке, статус сохранён', en: 'held by a deal: status kept' },
  price_jump: { ru: 'цена изменилась более чем на 25 %', en: 'price moved by more than 25%' },
  ambiguous: { ru: 'номер встречается несколько раз, уточните корпус', en: 'several units share this code: pick a building' },
  no_building: { ru: 'корпус из файла не найден в проекте', en: 'building from the file not found' },
  missing_status: { ru: 'для нового юнита укажите подтверждённый статус наличия', en: 'new unit needs an explicit availability status' },
};

/** Availability import: sheet or file in, readable "what will change" out, applied only after the admin agrees. */
export default function AdminUnitImport({ projects, currentUid }: { projects: PropertyComplex[]; currentUid: string }) {
  const { t, lang } = useLanguage();
  const { formatPrice } = useCurrency();
  const L = lang === 'ru' ? 'ru' : 'en';
  const [projectId, setProjectId] = useState('');
  const [structure, setStructure] = useState<PropertyStructure | null>(null);
  const [heldIds, setHeldIds] = useState<Set<string>>(new Set());
  const [journal, setJournal] = useState<ImportJournalEntry[]>([]);
  const [url, setUrl] = useState('');
  const [buildingId, setBuildingId] = useState('');
  const [sheetPerUsd, setSheetPerUsd] = useState('1');
  const [pastedTable, setPastedTable] = useState('');
  const [table, setTable] = useState<string[][] | null>(null);
  const [batchIndex, setBatchIndex] = useState(0);
  const [sourceLabel, setSourceLabel] = useState('');
  const [editLine,setEditLine]=useState(1);
  const [headerRow, setHeaderRow] = useState(0);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [allowNew, setAllowNew] = useState(false);
  const [updateDetails, setUpdateDetails] = useState(false);
  const [skipJumps, setSkipJumps] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [driveOpen, setDriveOpen] = useState(false);

  const project = projects.find((p) => p.id === projectId);

  const guard = useCallback(
    async (fn: () => Promise<void>) => {
      setError('');
      setNotice('');
      setBusy(true);
      try {
        await fn();
      } catch (e) {
        const code = e instanceof Error ? e.message : '';
        const known = ERROR_TEXT[code];
        setError(known ? known[L] : e instanceof Error && code ? code : t('Не удалось выполнить операцию', 'Could not complete'));
      } finally {
        setBusy(false);
      }
    },
    [L, t]
  );

  const load = useCallback(
    async (id: string, restore = true) => {
      const [st, deals, source, entries] = await Promise.all([
        fetchPropertyStructure(id),
        fetchImportHolds(id),
        fetchImportSource(id).catch(() => null),
        fetchImportJournal(id).catch(() => []),
      ]);
      setStructure(st);
      setHeldIds(deals);
      setJournal(entries);
      if (source && restore) {
        setUrl(source.url ?? '');
        setBuildingId(source.buildingId ?? '');
        setSheetPerUsd(source.priceToUsd > 0 ? String(Math.round((1 / source.priceToUsd) * 1000) / 1000) : '1');
      }
    },
    [currentUid]
  );

  useEffect(() => {
    setTable(null);
    setPastedTable('');
    setBatchIndex(0);
    setAllowNew(false);
    setSkipJumps(true);
    setUpdateDetails(false);
    setHeldIds(new Set());
    setJournal([]);
    setSheetPerUsd('1');
    setStructure(null);
    setUrl('');
    setBuildingId('');
    if (projectId) void guard(() => load(projectId));
  }, [projectId, currentUid]); // eslint-disable-line react-hooks/exhaustive-deps

  const acceptTable = (rows: string[][], label: string) => {
    if (!rows.length) throw new Error(t('В файле нет данных.', 'The file is empty'));
    const h = detectHeaderRow(rows);
    setBatchIndex(0);
    setEditLine(1);setTable(rows);
    setSourceLabel(label);
    setHeaderRow(h);
    setMapping(autoMapColumns(rows[h]));
  };

  const priceToUsd = useMemo(() => {
    const n = Number(sheetPerUsd.replace(',', '.'));
    return Number.isFinite(n) && n > 0 ? 1 / n : NaN;
  }, [sheetPerUsd]);

  const headers = table?.[headerRow] ?? [];
  const parsed = useMemo(
    () => (table ? prepareImportRows(table.slice(headerRow + 1), mapping, { priceToUsd }) : null),
    [table, headerRow, mapping, priceToUsd]
  );

  const buildingByLabel = useMemo(
    () => {
      const labels = new Map<string, string>();
      for (const building of structure?.buildings ?? []) {
        const name = building.name.trim().toLowerCase();
        labels.set(name, labels.has(name) ? '' : building.id);
      }
      return Object.fromEntries(labels);
    },
    [structure]
  );

  const fullDiff: ImportDiff | null = useMemo(() => {
    if (!parsed || !structure) return null;
    return diffUnits(parsed.rows, {
      existing: parsed.errors.length ? [] : structure.units,
      heldUnitIds: heldIds,
      buildingId: buildingId || undefined,
      buildingByLabel,
      allowNew,
      updateDetails,
    });
  }, [parsed, structure, heldIds, buildingId, buildingByLabel, allowNew, updateDetails]);

  const batches = useMemo(() => fullDiff ? importBatches(fullDiff) : [], [fullDiff]);
  const diff = batches[batchIndex];
  const hasNext = batchIndex + 1 < batches.length;
  const locked = busy || batchIndex > 0;
  const closeSheet = () => { setTable(null); setBatchIndex(0); };

  const asOf = structure ? dataAsOf(structure.units) : undefined;
  const age = daysSince(asOf);

  const apply = () =>
    guard(async () => {
      if (!diff || !project || !structure || !parsed || parsed.errors.length || busy) return;
      const confirmedUnitIds = diff.changes
        .filter(c => c.kind !== 'blocked' && !(skipJumps && c.note === "price_jump"))
        .map(c => c.unitId).filter(Boolean) as string[];
      const phaseId = buildingId ? structure.buildings.find((b) => b.id === buildingId)?.phaseId : undefined;
      const res = await applyUnitImport({
        propertyId: project.id,
        ownerId: project.ownerId,
        diff,
        existing: structure.units,
        confirmedUnitIds,
        sourceHash: await fingerprint([parsed.rows, allowNew, updateDetails]),
        buildingId: buildingId || undefined,
        phaseId,
        skipPriceJumps: skipJumps,
        sourceLabel: batches.length > 1 ? `[${batchIndex + 1}/${batches.length}] ${sourceLabel}` : sourceLabel,
        onProgress: (done, total) => setNotice(t(
          `Сохранено ${done} из ${total}. При сбое повторите импорт с теми же настройками.`,
          `Saved ${done} of ${total}. Retry with the same settings if interrupted.`
        )),
      });
      // Writes have committed. Do not offer a second application of the same batch on a metadata/read failure.
      try {
        await saveImportSource(project.id, project.ownerId, { url, mapping: mapping as Record<string, number>, buildingId: buildingId || undefined, priceToUsd });
        await load(project.id, false);
      } catch {
        closeSheet();
        throw new Error(t(`Часть ${batchIndex + 1} сохранена, но обновить данные на экране не удалось. Перед продолжением проверьте журнал.`,
          `Batch ${batchIndex + 1} saved. Refresh failed. Check the journal before continuing.`));
      }
      if (hasNext) setBatchIndex(batchIndex + 1);
      else closeSheet();
      setNotice(t(`Сохранено записей — ${res.written}. Журнал обновлён.`, `Applied: ${res.written} records. Journal updated.`));
    });

  const changes = diff?.changes.filter((c) => c.kind !== 'unchanged') ?? [];
  const writes = diff ? applicableChanges(diff, skipJumps).length : 0;

  return (
    <div className="space-y-6 text-slate-900">
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {notice && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{notice}</p>}

      <section className="space-y-2">
        <h3 className="text-base font-semibold">{t('1. Проект', '1. Project')}</h3>
        <select disabled={busy} className={field} value={projectId} onChange={(e) => setProjectId(e.target.value)}>
          <option value="">{t('Выберите проект', 'Select a project')}</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>{p.title}</option>
          ))}
        </select>
        {project && structure && (
          <p className="text-xs text-slate-600">
            {t(`Объектов в базе — ${structure.units.length}. `, `Units in the database: ${structure.units.length}. `)}
            {asOf
              ? t(`Данные на ${asOf}${age !== undefined ? ` (${age} дн. назад)` : ''}.`, `Data as of ${asOf}${age !== undefined ? ` (${age} days ago)` : ''}.`)
              : t('Данные ещё не сверяли с таблицей застройщика.', 'Never checked against the developer sheet.')}
            {age !== undefined && age > 14 && <span className="ml-1 font-semibold text-amber-700">{t('С последней сверки прошло больше 14 дней.', 'Data is stale.')}</span>}
          </p>
        )}
      </section>

      {project && structure && (
        <fieldset disabled={locked} className="min-w-0 space-y-3">
          <h3 className="text-base font-semibold">{t('2. Откуда загрузить данные', '2. Source')}</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <label className="text-xs font-medium text-slate-600">{t('Ссылка на Google Таблицу или файл на Google Диске', 'Google Sheet or Drive file link (shared "anyone with the link")')}</label>
              <input className={field} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://docs.google.com/spreadsheets/d/…" />
              <button
                type="button"
                disabled={busy || !url.trim()}
                className={`${btn} bg-slate-900 text-white`}
                onClick={() => guard(async () => acceptTable(await tableFromLink(url.trim()), url.trim()))}
              >
                {t('Загрузить по ссылке', 'Load from link')}
              </button>
            </div>
            <div className="space-y-2">
              <a className="block underline py-2 text-teal-800" download="property-inventory.csv"
                href={`data:text/csv;charset=utf-8,${encodeURIComponent(IMPORT_FIELDS.join(',') + '\r\n')}`}>
                {t('Скачать шаблон CSV', 'Download CSV template')}
              </a>
              <label className="text-xs font-medium text-slate-600">{t('Или выберите файл Excel или CSV', 'Or an Excel / CSV file (what was sent in Telegram)')}</label>
              <input
                className={field}
                type="file"
                accept=".xlsx,.csv,.tsv,.txt"
                disabled={busy}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void guard(async () => acceptTable(await tableFromFile(f), f.name));
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => setDriveOpen(true)}
                className={`${btn} border border-slate-300 bg-white text-slate-900 hover:bg-slate-50`}
              >
                {t('Выбрать из Google Диска', 'Pick from Google Drive')}
              </button>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600">{t('Выберите корпус, если все объекты относятся к нему', 'Building (if the file covers one building)')}</label>
              <select className={field} value={buildingId} onChange={(e) => setBuildingId(e.target.value)}>
                <option value="">{t('Все корпуса или данные из столбца «Корпус»', 'All buildings / building column in the file')}</option>
                {structure.buildings.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-slate-600">{t('Сколько единиц валюты из файла дают за 1 доллар США? Если цены в долларах, укажите 1.', 'File currency: units per 1 USD (USD = 1, THB ≈ 35)')}</label>
              <input className={field} inputMode="decimal" value={sheetPerUsd} onChange={(e) => setSheetPerUsd(e.target.value)} />
            </div>
          </div>
          <details className="rounded-xl border p-3 text-sm">
            <summary className="cursor-pointer font-semibold">{t('Вставить таблицу из сообщения', 'Paste a table from a message')}</summary>
            <p className="my-2 text-xs text-slate-600">{t('Скопируйте строки с заголовками из Telegram, WhatsApp, письма или таблицы. Сначала проверьте предпросмотр; ничего не публикуется автоматически.', 'Copy rows with headers from Telegram, WhatsApp, email or a spreadsheet. Review the preview first; nothing is published automatically.')}</p>
            <textarea className={field} rows={4} maxLength={IMPORT_PASTE_MAX_CHARS}
              aria-label={t('Таблица из сообщения', 'Table from a message')}
              value={pastedTable} onChange={e=>setPastedTable(e.target.value)}
              placeholder={'unit,status,price\nA101,available,120000'} />
            <button type="button" className={`${btn} bg-slate-900 text-white mt-2`}
              disabled={busy || !pastedTable.trim()}
              onClick={()=>guard(async()=>{
                acceptTable(parsePastedUnitTable(pastedTable), 'Pasted availability table');
                setPastedTable('');
              })}>{t('Проверить строки', 'Preview rows')}</button>
          </details>
        </fieldset>
      )}
      <DriveFilePickerModal
        open={driveOpen}
        onClose={() => setDriveOpen(false)}
        filter="spreadsheets"
        exportMode="spreadsheet"
        onPickFile={(file, item) =>
          guard(async () => acceptTable(await tableFromFile(file), `Google Drive: ${item.name}`))
        }
      />

      {table && parsed && diff && (
        <>
          <fieldset disabled={locked} className="min-w-0 space-y-3">
            <h3 className="text-base font-semibold">{t('3. Столбцы таблицы', '3. Columns')}</h3>
            <p className="text-xs text-slate-500">
              {t('Проверьте, верно ли определены столбцы по заголовкам. Настройки сохранятся для этого проекта. Номер строки с заголовками ', 'Mapping is guessed from headers and saved for this project. Header row: ')}
              <input
                className="mx-1 w-14 rounded border border-slate-300 px-1 py-0.5 text-slate-900"
                type="number"
                min={1}
                max={Math.min(10, table.length)}
                value={headerRow + 1}
                onChange={(e) => {
                  const h = Math.max(0, Math.min(9, table.length - 1, Math.floor(Number(e.target.value)) - 1));
                  setEditLine(1);setHeaderRow(h);
                  setMapping(autoMapColumns(table[h]));
                }}
              />
            </p>
            <div className="grid gap-2 sm:grid-cols-3">
              {IMPORT_FIELDS.map((f: ImportField) => (
                <label key={f} className="space-y-1 text-xs font-medium text-slate-600">
                  {IMPORT_FIELD_LABEL[f]}
                  {f === 'code' ? ' *' : ''}
                  <select
                    className={field}
                    value={mapping[f] ?? ''}
                    onChange={(e) => {
                      const next = { ...mapping };
                      if (e.target.value === '') delete next[f];
                      else next[f] = Number(e.target.value);
                      setMapping(next);
                    }}
                  >
                    <option value="">—</option>
                    {headers.map((h, i) => (
                      <option key={i} value={i}>{h || `#${i + 1}`}</option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            <div className="flex flex-wrap gap-4 text-sm">
              <label className="flex items-center gap-2"><input type="checkbox" checked={allowNew} onChange={(e) => setAllowNew(e.target.checked)} />{t('Добавлять новые объекты', 'Create new units')}</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={updateDetails} onChange={(e) => setUpdateDetails(e.target.checked)} />{t('Обновлять этаж, площадь, число спален и вид из окон', 'Update floor, area, bedrooms, view')}</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={skipJumps} onChange={(e) => setSkipJumps(e.target.checked)} />{t('Пропускать изменения цены более чем на 25 %', 'Skip price jumps over 25%')}</label>
            </div>
            <details className="rounded-xl border p-3 text-sm">
              <summary className="cursor-pointer font-semibold">{t('Исправить строку перед импортом','Edit a row before importing')}</summary>
              <p className="my-2">{t('Счёт с первой строки данных после заголовка. Изменения только в предпросмотре.', 'Row 1 follows the header. Changes affect this preview only.')}</p>
              <label>{t('Строка данных','Data row')}
                <input type="number" min={1} max={table.length-headerRow-1} className={field} value={editLine||''} onChange={e=>setEditLine(Number(e.target.value))}/>
              </label>
              {Number.isInteger(editLine)&&editLine>0&&table[headerRow+editLine]&&<div className="grid gap-2 sm:grid-cols-3">
                {IMPORT_FIELDS.map(f=>{
                  const col=mapping[f]
                  if(col===undefined||col<0||col>=headers.length)return null
                  return <label key={f}>{headers[col]||f}
                    <input className={field} value={table[headerRow+editLine][col]??''}
                      onChange={e=>setTable(editImportCell(table,headerRow,editLine,col,e.target.value))}/>
                  </label>
                })}
              </div>}
            </details>
            {parsed.errors.length > 0 && (
              <details className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
                <summary className="cursor-pointer font-semibold">{t(`Ошибок в файле — ${parsed.errors.length}. Перед сохранением исправьте их.`, `Errors: ${parsed.errors.length}. Fix before applying`)}</summary>
                <ul className="mt-1 list-disc pl-4">{parsed.errors.slice(0, 40).map((er) => <li key={er}>{er === 'duplicate_mapping' ? t('Для каждого поля выберите отдельный столбец.', 'Choose a different column for each field.') : er === 'file_row_limit' ? t('В файле больше 10 000 строк данных.', 'More than 10,000 data rows.') : er === 'invalid_exchange_rate' ? t('Укажите курс больше нуля.', 'Enter a positive exchange rate.') : er}</li>)}</ul>
              </details>
            )}
          </fieldset>

          <section className="space-y-3">
            <h3 className="text-base font-semibold">{t('4. Что изменится', '4. What will change')}</h3>
            {batches.length > 1 && <p role="status" className="rounded-lg bg-blue-50 p-3 text-sm">
              {t(`Часть ${batchIndex + 1} из ${batches.length}. Строк в файле — ${parsed.rows.length}. Каждая часть сохраняется отдельно. При отмене уже сохранённые изменения останутся в базе.`,
                `Batch ${batchIndex + 1} of ${batches.length}. File rows: ${parsed.rows.length}. Each batch commits separately. Cancel does not roll back previous batches.`)}
            </p>}
            <p className="text-sm text-slate-700">
              {t(
                `Новых объектов — ${diff.counts.new} · Изменится статус — ${diff.counts.status} · Цена — ${diff.counts.price} · Характеристики — ${diff.counts.details} · Пропущено — ${diff.counts.blocked} · Без изменений — ${diff.counts.unchanged} · Нет в файле — ${diff.counts.missing}`,
                `New ${diff.counts.new} · status ${diff.counts.status} · price ${diff.counts.price} · details ${diff.counts.details} · skipped ${diff.counts.blocked} · unchanged ${diff.counts.unchanged} · not in file ${diff.counts.missing}`
              )}
            </p>
            {changes.length > 0 && (
              <div className="max-h-80 overflow-auto rounded-lg border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-slate-100 text-slate-600">
                    <tr><th className="px-2 py-1">{t('Объект', 'Unit')}</th><th className="px-2 py-1">{t('Изменение', 'What')}</th><th className="px-2 py-1">{t('Было → стало', 'From → to')}</th><th className="px-2 py-1">{t('Примечание', 'Note')}</th></tr>
                  </thead>
                  <tbody>
                    {changes.map((c) => (
                      <tr key={`${c.code}-${c.line}`} className="border-t border-slate-100">
                        <td className="px-2 py-1 font-medium">#{c.line} · {c.code}</td>
                        <td className="px-2 py-1">{KIND_LABEL[c.kind][L]}</td>
                        <td className="px-2 py-1">
                          {c.statusTo && <span>{c.statusFrom ?? '—'} → {c.statusTo} </span>}
                          {c.priceTo !== undefined && <span>{c.priceFrom ? formatPrice(c.priceFrom) : '—'} → {formatPrice(c.priceTo)}</span>}
                          {c.kind === 'new' && c.newPriceUsd !== undefined && <span>{formatPrice(c.newPriceUsd)}</span>}
                        </td>
                        <td className="px-2 py-1 text-amber-800">{c.note ? NOTE_TEXT[c.note][L] : ''}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {diff.missing.length > 0 && (
              <p className="text-xs text-slate-600">
                {t('Эти записи есть в базе, но отсутствуют в файле. Они останутся без изменений. ', 'In the database but not in the file (untouched, nothing is deleted): ')}
                {diff.missing.slice(0, 30).join(', ')}{diff.missing.length > 30 ? '…' : ''}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" disabled={busy || !!parsed.errors.length || (writes === 0 && diff.counts.unchanged === 0)} className={`${btn} bg-emerald-700 text-white`} onClick={apply}>
                {busy ? t('Сохраняем…', 'Applying…') : t(`Применить (${writes} изменений)`, `Apply (${writes} changes)`)}
              </button>
              {hasNext && writes === 0 && !diff.counts.unchanged && (
                <button type="button" disabled={busy} className={btn} onClick={() => setBatchIndex(batchIndex + 1)}>
                  {t('Нет изменений. Перейти к следующей части', 'Nothing to save. Next batch')}
                </button>
              )}
              <button type="button" disabled={busy} className={`${btn} bg-slate-100 text-slate-700`} onClick={closeSheet}>
                {t('Отмена', 'Cancel')}
              </button>
              <span className="text-xs text-slate-500">{t('Для проверенных записей датой сверки станет сегодняшний день.', 'Confirmed rows get today\'s "data as of" mark.')}</span>
            </div>
          </section>
        </>
      )}

      {project && journal.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-base font-semibold">{t('Журнал загрузок', 'Import journal')}</h3>
          <ul className="space-y-2 text-xs">
            {journal.map((j) => (
              <li key={j.id} className="rounded-lg border border-slate-200 p-2">
                <p className="font-medium">
                  {j.sourceLabel} {j.counts.total != null && (
                    <span>{j.id.split('_')[1]?.slice(0, 8)} · {j.counts.done}/{j.counts.total}</span>
                  )} · {t('новых', 'new')} {j.counts.new} · {t('статус', 'status')} {j.counts.status} · {t('цена', 'price')} {j.counts.price}
                </p>
                {j.lines.length > 0 && (
                  <details><summary className="cursor-pointer text-slate-500">{t('Подробности', 'Details')}</summary><p className="mt-1 text-slate-600">{j.lines.join(' · ')}</p></details>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
