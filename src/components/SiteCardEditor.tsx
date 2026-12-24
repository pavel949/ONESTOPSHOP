import { useEffect, useState } from 'react';
import { useLanguage } from '../i18n';
import { trips } from '../data/phuketTrips';
import { phuketServices } from '../data/phuketServices';
import { cleanOfferEdit, offerEditLimits, type OfferEdit } from '../domain/offerEdits';
import { saveOfferEdit } from '../services/firestoreService';
import { refreshOfferEdits } from '../services/offerEditsLive';

const input = 'mt-1 block w-full rounded-ctl border border-line bg-white px-3 py-2 text-base min-h-11';
const label = 'block text-sm font-medium';
const button = 'min-h-11 rounded-ctl px-4 text-sm font-semibold disabled:opacity-40';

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

const cards = [...trips, ...phuketServices];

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

/** Edits one of myUNO's own cards. The site ships the defaults; Firestore keeps only what an operator changed. */
export default function SiteCardEditor({ id, currentUid, saved }: { id: string; key?: string; currentUid: string; saved: (edits: Record<string, OfferEdit>) => void }) {
  const { t } = useLanguage();
  const [edits, setEdits] = useState<Record<string, OfferEdit>>();
  const [draft, setDraft] = useState<CardDraft>(draftFrom(undefined));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const c = cards.find((x) => x.id === id);

  async function load() {
    setMessage('');
    const next = await refreshOfferEdits();
    // Saving replaces the whole stored edit, so the form opens only over the current one.
    if (!next) return setMessage(t('Не удалось загрузить сохранённые правки.', 'Saved changes could not be loaded.'));
    setDraft(draftFrom(next[id]));
    setEdits(next);
  }
  useEffect(() => { void load(); }, [id]);

  async function save(reset = false) {
    const { edit, errors } = reset
      ? { edit: {} as OfferEdit, errors: [] }
      : cleanOfferEdit({ ...draft, priceThb: draft.onRequest ? null : draft.priceThb });
    if (errors.length) return setMessage(t('Проверьте поля: ', 'Check the fields: ') + errors.join(', '));
    setBusy(true);
    setMessage('');
    try {
      await saveOfferEdit(id, edit, currentUid);
    } catch {
      setBusy(false);
      return setMessage(t('Не удалось сохранить.', 'Could not save.'));
    }
    const next = { ...edits, [id]: edit };
    if (reset) delete next[id];
    saved((await refreshOfferEdits()) ?? next);
  }

  if (!c) return null;
  if (!edits)
    return (
      <p role="status" className="py-4 text-sm text-muted">
        {message || t('Загрузка…', 'Loading…')}{' '}
        {message && <button type="button" className="min-h-11 font-semibold text-brand underline" onClick={() => void load()}>{t('Повторить', 'Retry')}</button>}
      </p>
    );
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">
        {t('Пустое поле — остаётся исходный текст.', 'An empty field keeps the default text.')}
      </p>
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
        <button type="button" disabled={busy} onClick={() => void save()} className={`${button} bg-brand text-white`}>
          {busy ? t('Сохраняю…', 'Saving…') : t('Сохранить', 'Save')}
        </button>
        {edits[id] && (
          <button type="button" disabled={busy} onClick={() => void save(true)} className={`${button} border border-line text-ink`}>
            {t('Вернуть исходное', 'Restore default')}
          </button>
        )}
        {message && <span role="alert" className="text-sm text-danger">{message}</span>}
      </div>
    </div>
  );
}
