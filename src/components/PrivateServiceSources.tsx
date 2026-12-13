import { trips } from '../data/phuketTrips';
import { dining } from '../data/bangDining';
import { useState } from 'react';
import {
  collection,
  getDocsFromServer,
  doc,
  runTransaction,
} from 'firebase/firestore';
import { db } from '../firebase';
import { phuketServices } from '../data/phuketServices';
import { flowers } from '../data/bangFlowers';
import { useLanguage } from '../i18n';

type Source = {
  id: string;
  name: string;
  source: string;
  contact: string;
  reviewedOn: string;
};
const supported = new Set([...phuketServices, ...flowers, ...dining, ...trips].map((r) => r.id));
function parse(value: unknown): Source[] {
  if (!Array.isArray(value) || !value.length || value.length > supported.size)
    throw Error();
  const keys = new Set();
  return value.map(({ id, name, source, contact, reviewedOn }) => {
    if (
      !supported.has(id) ||
      keys.has(id) ||
      typeof name !== 'string' ||
      !name.trim() ||
      name.length > 150 ||
      typeof source !== 'string' ||
      source.length > 1500 ||
      new URL(source).protocol !== 'https:' ||
      typeof contact !== 'string' ||
      contact.length > 500 ||
      !/^\d{4}-\d{2}-\d{2}$/.test(reviewedOn)
    )
      throw Error();
    keys.add(id);
    return { id, name, source, contact, reviewedOn };
  });
}

export function PrivateServiceSources() {
  const { lang, t } = useLanguage();
  const [rows, setRows] = useState<Source[]>([]);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [search, query] = useState('');
  const labels = new Map([
    ...[...flowers,...dining].map((r) => [r.id, r.name] as const),
    ...[...phuketServices,...trips].map((r) => [r.id, t(r.ru, r.en)] as const),
  ]);
  async function load(file?: File) {
    if (busy) return;
    setBusy(true);
    setRows([]);
    setStatus('');
    try {
      const col = collection(db, 'privateServiceSources');
      let added = 0;
      if (file) {
        if (file.size > 100000) throw Error();
        const incoming = parse(JSON.parse(await file.text()));
        added = await runTransaction(db, async (tx) => {
          const refs = incoming.map((r) => doc(col, r.id));
          const found = await Promise.all(refs.map((ref) => tx.get(ref)));
          let count = 0;
          found.forEach((s, i) => {
            if (!s.exists()) {
              tx.set(refs[i], incoming[i]);
              count++;
            }
          });
          return count;
        });
      }
      const records = (await getDocsFromServer(col)).docs
        .filter((d) => supported.has(d.id) && d.data().id === d.id)
        .map((d) => d.data());
      setRows(records.length ? parse(records) : []);
      setStatus(
        (file ? t('Добавлено ', 'Added ') + added + ' · ' : '') +
          t('Всего ', 'Total ') +
          records.length,
      );
    } catch {
      setStatus(
        t(
          'Не удалось прочитать записи. Проверьте формат JSON, доступ администратора и сеть.',
          'Could not load records. Check JSON format, admin access and connection.',
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="space-y-3 rounded-xl border p-4 bg-white mb-4">
      <summary className="font-semibold cursor-pointer">
        {t(
          'Контакты поставщиков Пхукета · для администрации',
          'Phuket supplier contacts · admins only',
        )}
      </summary>
      <p className="text-sm">
        {t(
          'Загрузите приватный JSON. Будут добавлены только отсутствующие источники. Перед заказом проверьте условия и согласие поставщика.',
          'Load the private JSON. Only missing entries are added. Verify terms and supplier consent before ordering.',
        )}
      </p>
      <label className="block text-sm">
        {t('Добавить контакты', 'Import contacts')}
        <input
          className="w-full p-2"
          type="file"
          accept=".json"
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void load(file);
          }}
        />
      </label>
      <button
        type="button"
        disabled={busy}
        className="rounded-xl bg-teal-900 text-white px-4 min-h-11"
        onClick={() => load()}
      >
        {t('Открыть справочник', 'Load directory')}
      </button>
      <p role="status">{busy ? t('Загрузка…', 'Loading…') : status}</p>
      {!!rows.length && (
        <input
          aria-label={t('Поиск поставщика', 'Search supplier')}
          placeholder={t('ID, услуга или поставщик', 'ID, service or supplier')}
          className="border w-full p-2 rounded-xl"
          value={search}
          onChange={(e) => query(e.target.value)}
        />
      )}
      {rows
        .filter((r) =>
          [r.id, r.name, labels.get(r.id)]
            .join(' ')
            .toLowerCase()
            .includes(search.toLowerCase().trim()),
        )
        .map((r) => (
          <div key={r.id} className="border-t py-2 break-words text-sm">
            <p className="font-semibold">{labels.get(r.id)}</p>
            <p>
              {r.id} · {r.reviewedOn}
            </p>
            <a
              href={r.source}
              target="_blank"
              rel="noopener noreferrer"
              className="underline text-teal-800"
            >
              {r.name}
            </a>
            <p>{r.contact}</p>
          </div>
        ))}
    </details>
  );
}
