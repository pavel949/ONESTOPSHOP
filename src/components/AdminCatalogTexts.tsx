import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLanguage } from '../i18n';
import { lacksRussian } from '../domain/localize';
import {
  fetchCatalogOfferings,
  fetchCharters,
  fetchServiceProviders,
  saveCatalogTranslation,
} from '../services/firestoreService';

type Kind = 'serviceProviders' | 'charters' | 'catalogOfferings';

interface Row {
  kind: Kind;
  id: string;
  title: string;
  description: string;
  titleRu?: string;
  descriptionRu?: string;
}

/** Lists catalog entries a Russian reader would see in English and lets an admin add the Russian text. */
export default function AdminCatalogTexts({ currentUid }: { currentUid: string }) {
  const { t } = useLanguage();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [onlyMissing, setOnlyMissing] = useState(true);
  const [draft, setDraft] = useState<Record<string, { title: string; description: string }>>({});
  const [savingId, setSavingId] = useState('');
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [prov, ch, off] = await Promise.all([
        fetchServiceProviders(currentUid, true),
        fetchCharters(currentUid, true),
        fetchCatalogOfferings(currentUid, true),
      ]);
      setRows([
        ...prov.map((p): Row => ({ kind: 'serviceProviders', id: p.id, title: p.name, description: p.description, titleRu: p.nameRu, descriptionRu: p.descriptionRu })),
        ...ch.map((p): Row => ({ kind: 'charters', id: p.id, title: p.title, description: p.description, titleRu: p.titleRu, descriptionRu: p.descriptionRu })),
        ...off.map((p): Row => ({ kind: 'catalogOfferings', id: p.id, title: p.title, description: p.description, titleRu: p.titleRu, descriptionRu: p.descriptionRu })),
      ]);
    } catch {
      setMessage(t('Не удалось загрузить каталог.', 'Could not load the catalog.'));
    } finally {
      setLoading(false);
    }
  }, [currentUid, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const missing = useMemo(
    () => rows.filter((r) => lacksRussian(r.title, r.titleRu) || lacksRussian(r.description, r.descriptionRu)),
    [rows]
  );
  const shown = onlyMissing ? missing : rows;

  async function save(row: Row) {
    const d = draft[row.id];
    if (!d) return;
    setSavingId(row.id);
    setMessage('');
    try {
      await saveCatalogTranslation(
        row.kind,
        row.id,
        row.kind === 'serviceProviders'
          ? { nameRu: d.title, descriptionRu: d.description }
          : { titleRu: d.title, descriptionRu: d.description }
      );
      setRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, titleRu: d.title, descriptionRu: d.description } : r)));
      setMessage(t('Перевод сохранён.', 'Translation saved.'));
    } catch {
      setMessage(t('Не удалось сохранить.', 'Could not save.'));
    } finally {
      setSavingId('');
    }
  }

  const input = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm min-h-[40px]';
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm text-slate-700">
          {t('Без русского текста:', 'Without Russian text:')}{' '}
          <strong>{missing.length}</strong> {t('из', 'of')} {rows.length}
        </p>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={onlyMissing} onChange={(e) => setOnlyMissing(e.target.checked)} />
          {t('Только без перевода', 'Only untranslated')}
        </label>
        {message && <span role="status" className="text-sm text-slate-600">{message}</span>}
      </div>
      {loading && <p className="text-sm text-slate-500">{t('Загрузка…', 'Loading…')}</p>}
      <ul className="space-y-3">
        {shown.map((r) => {
          const d = draft[r.id] ?? { title: r.titleRu ?? '', description: r.descriptionRu ?? '' };
          return (
            <li key={r.id} className="rounded-xl border border-slate-200 p-3 space-y-2">
              <p className="text-xs text-slate-500">{r.id}</p>
              <p className="text-sm font-medium">{r.title}</p>
              <input
                className={input}
                aria-label={t('Название по-русски', 'Title in Russian')}
                placeholder={t('Название по-русски', 'Title in Russian')}
                value={d.title}
                maxLength={160}
                onChange={(e) => setDraft((p) => ({ ...p, [r.id]: { ...d, title: e.target.value } }))}
              />
              <p className="text-xs text-slate-600">{r.description}</p>
              <textarea
                className={input}
                rows={3}
                aria-label={t('Описание по-русски', 'Description in Russian')}
                placeholder={t('Описание по-русски', 'Description in Russian')}
                value={d.description}
                maxLength={1500}
                onChange={(e) => setDraft((p) => ({ ...p, [r.id]: { ...d, description: e.target.value } }))}
              />
              <button
                type="button"
                disabled={savingId === r.id || !d.title.trim() || !d.description.trim()}
                onClick={() => void save(r)}
                className="min-h-[40px] rounded-lg bg-slate-900 px-4 text-sm text-white disabled:opacity-40"
              >
                {savingId === r.id ? t('Сохраняю…', 'Saving…') : t('Сохранить перевод', 'Save translation')}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
