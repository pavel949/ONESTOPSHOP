import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLanguage } from '../i18n';
import { trips } from '../data/phuketTrips';
import { phuketServices } from '../data/phuketServices';
import {
  cleanOfferEdit,
  listingForm,
  listingPatch,
  offerEditLimits,
  type ListingForm,
  type ListingKind,
  type OfferEdit,
} from '../domain/offerEdits';
import {
  fetchCatalogOfferings,
  fetchCharters,
  fetchServiceProviders,
  fetchStays,
  saveOfferEdit,
  updateListing,
} from '../services/firestoreService';
import { refreshOfferEdits } from '../services/offerEditsLive';

const input = 'w-full rounded-ctl border border-field-line bg-field px-3 py-2 text-sm min-h-[40px]';
const label = 'block text-xs text-muted space-y-1';
const button = 'min-h-[40px] rounded-ctl px-4 text-sm disabled:opacity-40';

/** Every offer on the platform, editable by an admin: bundled cards and stored listings. */
export default function AdminOffers({ currentUid }: { currentUid: string }) {
  const { t } = useLanguage();
  const [part, setPart] = useState<'cards' | 'listings'>('cards');
  return (
    <div className="space-y-4">
      <p className="text-sm text-body">
        {t(
          'Цены, тексты, фото и видимость всех предложений. Изменения видны гостям сразу после сохранения.',
          'Prices, texts, photos and visibility of every offer. Guests see changes as soon as you save.',
        )}
      </p>
      <div className="flex flex-wrap gap-2" role="tablist">
        {(
          [
            ['cards', t('Впечатления и услуги', 'Experiences and services')],
            ['listings', t('Жильё, яхты, партнёры', 'Stays, charters, partners')],
          ] as const
        ).map(([id, name]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={part === id}
            onClick={() => setPart(id)}
            className={`${button} border ${part === id ? 'border-brand bg-brand text-white' : 'border-line bg-white text-ink'}`}
          >
            {name}
          </button>
        ))}
      </div>
      {part === 'cards' ? <CardEditor currentUid={currentUid} /> : <ListingEditor currentUid={currentUid} />}
    </div>
  );
}

// --- Bundled enquiry cards --------------------------------------------------------------

interface CardDraft {
  titleRu: string;
  titleEn: string;
  textRu: string;
  textEn: string;
  priceThb: string;
  onRequest: boolean;
  image: string;
  hidden: boolean;
}

const cards = [
  ...trips.map((r) => ({ ...r, group: 'trip' as const })),
  ...phuketServices.map((r) => ({ ...r, group: 'service' as const })),
];

function draftFrom(edit: OfferEdit | undefined): CardDraft {
  return {
    titleRu: edit?.titleRu ?? '',
    titleEn: edit?.titleEn ?? '',
    textRu: edit?.textRu ?? '',
    textEn: edit?.textEn ?? '',
    priceThb: typeof edit?.priceThb === 'number' ? String(edit.priceThb) : '',
    onRequest: edit?.priceThb === null,
    image: edit?.image ?? '',
    hidden: edit?.hidden === true,
  };
}

function CardEditor({ currentUid }: { currentUid: string }) {
  const { t, language } = useLanguage();
  const [edits, setEdits] = useState<Record<string, OfferEdit>>({});
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState('');
  const [draft, setDraft] = useState<CardDraft>(draftFrom(undefined));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    void refreshOfferEdits().then((e) => e && setEdits(e));
  }, []);

  const shown = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return cards.filter((c) => {
      const e = edits[c.id];
      const text = [c.id, c.ru, c.en, e?.titleRu, e?.titleEn].join(' ').toLowerCase();
      return words.every((w) => text.includes(w));
    });
  }, [query, edits]);

  function start(id: string) {
    setOpen(open === id ? '' : id);
    setDraft(draftFrom(edits[id]));
    setMessage('');
  }

  async function save(id: string, reset = false) {
    const { edit, errors } = reset
      ? { edit: {} as OfferEdit, errors: [] }
      : cleanOfferEdit({ ...draft, priceThb: draft.onRequest ? null : draft.priceThb });
    if (errors.length) {
      setMessage(t('Проверьте поля: ', 'Check the fields: ') + errors.join(', '));
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      await saveOfferEdit(id, edit, currentUid);
      const next = await refreshOfferEdits();
      setEdits(next ?? { ...edits, [id]: edit });
      setDraft(draftFrom(reset ? undefined : edit));
      setMessage(reset ? t('Возвращён исходный вариант.', 'Default restored.') : t('Сохранено.', 'Saved.'));
    } catch {
      setMessage(t('Не удалось сохранить.', 'Could not save.'));
    } finally {
      setBusy(false);
    }
  }

  const ru = language === 'ru';
  return (
    <div className="space-y-3">
      <input
        className={input}
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={t('Поиск по названию', 'Search by title')}
        aria-label={t('Поиск по названию', 'Search by title')}
      />
      <p className="text-xs text-muted">
        {t('Показано', 'Shown')} {shown.length} {t('из', 'of')} {cards.length}.{' '}
        {t('Пустое поле — остаётся исходный текст.', 'An empty field keeps the default text.')}
      </p>
      <ul className="space-y-2">
        {shown.map((c) => {
          const e = edits[c.id];
          const price = e && 'priceThb' in e ? e.priceThb : c.price;
          const title = (ru ? e?.titleRu : e?.titleEn) ?? (ru ? c.ru : c.en);
          return (
            <li key={c.id} className="rounded-card border border-line bg-white p-3 space-y-2">
              <button type="button" onClick={() => start(c.id)} aria-expanded={open === c.id} className="w-full text-left space-y-1">
                <span className="flex flex-wrap items-center gap-2 text-xs text-muted">
                  <span>{c.group === 'trip' ? t('Впечатление', 'Experience') : t('Услуга', 'Service')}</span>
                  {e && <span className="text-brand">{t('изменено', 'edited')}</span>}
                  {e?.hidden && <span className="text-danger">{t('скрыто', 'hidden')}</span>}
                </span>
                <span className="block text-sm font-medium text-ink">{title}</span>
                <span className="block text-xs text-body">
                  {typeof price === 'number' ? `${price.toLocaleString('ru-RU')} ฿` : t('Цена по запросу', 'Price on request')}
                </span>
              </button>
              {open === c.id && (
                <div className="space-y-3 border-t border-line-soft pt-3">
                  <div className="grid gap-3 md:grid-cols-2">
                    <label className={label}>
                      <span>{t('Название по-русски', 'Title in Russian')}</span>
                      <input className={input} maxLength={offerEditLimits.title} placeholder={c.ru} value={draft.titleRu}
                        onChange={(ev) => setDraft({ ...draft, titleRu: ev.target.value })} />
                    </label>
                    <label className={label}>
                      <span>{t('Название по-английски', 'Title in English')}</span>
                      <input className={input} maxLength={offerEditLimits.title} placeholder={c.en} value={draft.titleEn}
                        onChange={(ev) => setDraft({ ...draft, titleEn: ev.target.value })} />
                    </label>
                    <label className={label}>
                      <span>{t('Описание по-русски', 'Description in Russian')}</span>
                      <textarea className={input} rows={5} maxLength={offerEditLimits.text} placeholder={c.detailRu} value={draft.textRu}
                        onChange={(ev) => setDraft({ ...draft, textRu: ev.target.value })} />
                    </label>
                    <label className={label}>
                      <span>{t('Описание по-английски', 'Description in English')}</span>
                      <textarea className={input} rows={5} maxLength={offerEditLimits.text} placeholder={c.detailEn} value={draft.textEn}
                        onChange={(ev) => setDraft({ ...draft, textEn: ev.target.value })} />
                    </label>
                    <label className={label}>
                      <span>{t('Цена, ฿', 'Price, THB')}</span>
                      <input className={input} inputMode="numeric" disabled={draft.onRequest}
                        placeholder={c.price === null ? t('по запросу', 'on request') : String(c.price)} value={draft.priceThb}
                        onChange={(ev) => setDraft({ ...draft, priceThb: ev.target.value })} />
                    </label>
                    <label className={label}>
                      <span>{t('Фото (ссылка https)', 'Photo (https link)')}</span>
                      <input className={input} type="url" maxLength={offerEditLimits.image} placeholder="https://" value={draft.image}
                        onChange={(ev) => setDraft({ ...draft, image: ev.target.value })} />
                    </label>
                  </div>
                  <div className="flex flex-wrap gap-4 text-sm text-ink">
                    <label className="flex items-center gap-2">
                      <input type="checkbox" checked={draft.onRequest} onChange={(ev) => setDraft({ ...draft, onRequest: ev.target.checked })} />
                      {t('Цена по запросу', 'Price on request')}
                    </label>
                    <label className="flex items-center gap-2">
                      <input type="checkbox" checked={draft.hidden} onChange={(ev) => setDraft({ ...draft, hidden: ev.target.checked })} />
                      {t('Скрыть с витрины', 'Hide from the storefront')}
                    </label>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button type="button" disabled={busy} onClick={() => void save(c.id)} className={`${button} bg-brand text-white`}>
                      {busy ? t('Сохраняю…', 'Saving…') : t('Сохранить', 'Save')}
                    </button>
                    {e && (
                      <button type="button" disabled={busy} onClick={() => void save(c.id, true)} className={`${button} border border-line text-ink`}>
                        {t('Вернуть исходное', 'Restore default')}
                      </button>
                    )}
                    {message && <span role="status" className="text-sm text-body">{message}</span>}
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// --- Stored listings --------------------------------------------------------------------

interface Listing {
  kind: ListingKind;
  id: string;
  data: Record<string, unknown>;
}

const kindNames: Record<ListingKind, [string, string]> = {
  catalogOfferings: ['Впечатления из базы', 'Catalog offerings'],
  serviceProviders: ['Услуги партнёров', 'Partner services'],
  charters: ['Яхты и авто', 'Charters'],
  stays: ['Жильё', 'Stays'],
};
const priceNames: Record<ListingKind, [string, string]> = {
  catalogOfferings: ['Цена, USD', 'Price, USD'],
  serviceProviders: ['Цена, USD', 'Price, USD'],
  charters: ['Цена за день, USD', 'Price per day, USD'],
  stays: ['Цена за ночь, USD', 'Price per night, USD'],
};

function ListingEditor({ currentUid }: { currentUid: string }) {
  const { t } = useLanguage();
  const [rows, setRows] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [kind, setKind] = useState<ListingKind | 'all'>('all');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState('');
  const [form, setForm] = useState<ListingForm>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [off, prov, ch, st] = await Promise.all([
        fetchCatalogOfferings(currentUid, true),
        fetchServiceProviders(currentUid, true),
        fetchCharters(currentUid, true),
        fetchStays(currentUid, true),
      ]);
      const wrap = (k: ListingKind, list: { id: string }[]) =>
        list.map((d) => ({ kind: k, id: d.id, data: d as unknown as Record<string, unknown> }));
      setRows([
        ...wrap('catalogOfferings', off),
        ...wrap('serviceProviders', prov),
        ...wrap('charters', ch),
        ...wrap('stays', st),
      ]);
    } catch {
      setMessage(t('Не удалось загрузить предложения.', 'Could not load offers.'));
    } finally {
      setLoading(false);
    }
  }, [currentUid, t]);

  useEffect(() => {
    void load();
  }, [load]);

  const shown = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return rows.filter((r) => {
      if (kind !== 'all' && r.kind !== kind) return false;
      const d = r.data;
      const text = [r.id, d.title, d.name, d.titleRu, d.nameRu, d.area].join(' ').toLowerCase();
      return words.every((w) => text.includes(w));
    });
  }, [rows, kind, query]);

  const key = (r: Listing) => r.kind + '/' + r.id;
  function start(r: Listing) {
    const k = key(r);
    setOpen(open === k ? '' : k);
    setForm(listingForm(r.kind, r.data));
    setMessage('');
  }

  async function save(r: Listing) {
    if (!form) return;
    const { patch, errors } = listingPatch(r.kind, form);
    if (errors.length) {
      setMessage(t('Проверьте поля: ', 'Check the fields: ') + errors.join(', '));
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      await updateListing(r.kind, r.id, patch);
      setRows((prev) => prev.map((x) => (key(x) === key(r) ? { ...x, data: { ...x.data, ...patch } } : x)));
      setMessage(t('Сохранено.', 'Saved.'));
    } catch {
      setMessage(t('Не удалось сохранить. Проверьте поля и права администратора.', 'Could not save. Check the fields and admin access.'));
    } finally {
      setBusy(false);
    }
  }

  const set = (patch: Partial<ListingForm>) => form && setForm({ ...form, ...patch });
  return (
    <div className="space-y-3">
      <div className="grid gap-2 md:grid-cols-[1fr_16rem]">
        <input className={input} type="search" value={query} onChange={(e) => setQuery(e.target.value)}
          placeholder={t('Поиск по названию или району', 'Search by title or area')}
          aria-label={t('Поиск по названию или району', 'Search by title or area')} />
        <select className={input} value={kind} onChange={(e) => setKind(e.target.value as ListingKind | 'all')}
          aria-label={t('Тип предложения', 'Offer type')}>
          <option value="all">{t('Все типы', 'All types')}</option>
          {(Object.keys(kindNames) as ListingKind[]).map((k) => (
            <option key={k} value={k}>{t(...kindNames[k])}</option>
          ))}
        </select>
      </div>
      {loading ? (
        <p className="text-sm text-muted">{t('Загрузка…', 'Loading…')}</p>
      ) : (
        <p className="text-xs text-muted">{t('Показано', 'Shown')} {shown.length} {t('из', 'of')} {rows.length}</p>
      )}
      <ul className="space-y-2">
        {shown.map((r) => {
          const d = r.data;
          const status = d.approvalStatus as string;
          return (
            <li key={key(r)} className="rounded-card border border-line bg-white p-3 space-y-2">
              <button type="button" onClick={() => start(r)} aria-expanded={open === key(r)} className="w-full text-left space-y-1">
                <span className="flex flex-wrap items-center gap-2 text-xs text-muted">
                  <span>{t(...kindNames[r.kind])}</span>
                  <span className={status === 'approved' ? 'text-confirmed' : status === 'rejected' ? 'text-danger' : 'text-ochre'}>
                    {status === 'approved' ? t('на витрине', 'live') : status === 'rejected' ? t('скрыто', 'hidden') : t('на проверке', 'pending')}
                  </span>
                </span>
                <span className="block text-sm font-medium text-ink">{String(d.title ?? d.name ?? r.id)}</span>
              </button>
              {open === key(r) && form && (
                <div className="space-y-3 border-t border-line-soft pt-3">
                  <div className="grid gap-3 md:grid-cols-2">
                    <label className={label}>
                      <span>{t('Название (англ.)', 'Title (English)')}</span>
                      <input className={input} maxLength={160} value={form.title} onChange={(e) => set({ title: e.target.value })} />
                    </label>
                    {r.kind !== 'stays' && (
                      <label className={label}>
                        <span>{t('Название по-русски', 'Title in Russian')}</span>
                        <input className={input} maxLength={160} value={form.titleRu} onChange={(e) => set({ titleRu: e.target.value })} />
                      </label>
                    )}
                    <label className={label}>
                      <span>{t('Описание (англ.)', 'Description (English)')}</span>
                      <textarea className={input} rows={5} value={form.description} onChange={(e) => set({ description: e.target.value })} />
                    </label>
                    {r.kind !== 'stays' && (
                      <label className={label}>
                        <span>{t('Описание по-русски', 'Description in Russian')}</span>
                        <textarea className={input} rows={5} value={form.descriptionRu} onChange={(e) => set({ descriptionRu: e.target.value })} />
                      </label>
                    )}
                    <label className={label}>
                      <span>{t(...priceNames[r.kind])}</span>
                      <input className={input} inputMode="decimal" value={form.price} onChange={(e) => set({ price: e.target.value })} />
                    </label>
                    {(r.kind === 'stays' || r.kind === 'charters') && (
                      <label className={label}>
                        <span>{r.kind === 'stays' ? t('Цена за месяц, USD', 'Price per month, USD') : t('Цена за неделю, USD', 'Price per week, USD')}</span>
                        <input className={input} inputMode="decimal" value={form.price2} onChange={(e) => set({ price2: e.target.value })} />
                      </label>
                    )}
                    {r.kind === 'catalogOfferings' && (
                      <>
                        <label className={label}>
                          <span>{t('Единица цены', 'Price unit')}</span>
                          <select className={input} value={form.unit} onChange={(e) => set({ unit: e.target.value })}>
                            <option value="per_person">{t('за человека', 'per person')}</option>
                            <option value="per_trip">{t('за поездку', 'per trip')}</option>
                            <option value="per_hour">{t('за час', 'per hour')}</option>
                            <option value="per_day">{t('за день', 'per day')}</option>
                            <option value="per_visit">{t('за визит', 'per visit')}</option>
                            <option value="monthly">{t('в месяц', 'monthly')}</option>
                          </select>
                        </label>
                        <label className={label}>
                          <span>{t('Длительность', 'Duration')}</span>
                          <input className={input} maxLength={60} value={form.durationLabel} onChange={(e) => set({ durationLabel: e.target.value })} />
                        </label>
                      </>
                    )}
                    {r.kind === 'serviceProviders' && (
                      <label className={label}>
                        <span>{t('Подпись к цене', 'Price label')}</span>
                        <input className={input} maxLength={64} value={form.unit} onChange={(e) => set({ unit: e.target.value })} />
                      </label>
                    )}
                    {(r.kind === 'catalogOfferings' || r.kind === 'charters') && (
                      <label className={label}>
                        <span>{t('Вместимость, гостей', 'Capacity, guests')}</span>
                        <input className={input} inputMode="numeric" value={form.capacity} onChange={(e) => set({ capacity: e.target.value })} />
                      </label>
                    )}
                    <label className={label}>
                      <span>{t('Фото (ссылка)', 'Photo (link)')}</span>
                      <input className={input} maxLength={500} value={form.image} onChange={(e) => set({ image: e.target.value })} />
                    </label>
                    <label className={label}>
                      <span>{t('Видимость', 'Visibility')}</span>
                      <select className={input} value={form.approvalStatus}
                        onChange={(e) => set({ approvalStatus: e.target.value as ListingForm['approvalStatus'] })}>
                        <option value="approved">{t('На витрине', 'Live')}</option>
                        <option value="pending">{t('На проверке', 'Pending')}</option>
                        <option value="rejected">{t('Скрыто', 'Hidden')}</option>
                      </select>
                    </label>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button type="button" disabled={busy} onClick={() => void save(r)} className={`${button} bg-brand text-white`}>
                      {busy ? t('Сохраняю…', 'Saving…') : t('Сохранить', 'Save')}
                    </button>
                    {message && <span role="status" className="text-sm text-body">{message}</span>}
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
