import { useEffect, useState } from 'react';
import { useLanguage } from '../i18n';
import { siteCard, siteCardRecord } from '../domain/siteCards';
import { cleanOfferEdit, offerEditLimits, type OfferEdit } from '../domain/offerEdits';
import { saveOfferEdit } from '../services/firestoreService';
import { refreshOfferEdits } from '../services/offerEditsLive';
import PhotoUploadButton from './PhotoUploadButton';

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

/** Edits one card that ships with the site. The site ships the defaults; Firestore keeps only what an operator changed. */
export default function SiteCardEditor({ id, currentUid, saved }: { id: string; key?: string; currentUid: string; saved: (edits: Record<string, OfferEdit>) => void }) {
  const { t } = useLanguage();
  const [edits, setEdits] = useState<Record<string, OfferEdit>>();
  const [draft, setDraft] = useState<CardDraft>(draftFrom(undefined));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const c = siteCard(id);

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
      : cleanOfferEdit({ ...draft, priceThb: draft.onRequest ? null : draft.priceThb }, id);
    if (errors.length) return setMessage(t('Проверьте поля: ', 'Check the fields: ') + errors.join(', '));
    const snapshot = siteCardRecord(id);
    const stored: OfferEdit = snapshot ? {...snapshot, ...edit} : edit;
    setBusy(true);
    setMessage('');
    try {
      await saveOfferEdit(id, stored, currentUid);
    } catch {
      setBusy(false);
      return setMessage(t('Не удалось сохранить.', 'Could not save.'));
    }
    const next = { ...edits, [id]: stored };
    if (!Object.keys(stored).length) delete next[id];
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
  const field = (title: string, key: 'titleRu' | 'titleEn' | 'textRu' | 'textEn' | 'image', max: number, standard: string, rows = 0) => {
    const props = { className: input, maxLength: max, placeholder: standard, value: draft[key] };
    return (
      <label className={label}>
        <span>{title}</span>
        {rows ? <textarea {...props} rows={rows} onChange={(ev) => setDraft({ ...draft, [key]: ev.target.value })} />
          : <input {...props} onChange={(ev) => setDraft({ ...draft, [key]: ev.target.value })} />}
      </label>
    );
  };
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted">
        {t('Пустое поле — остаётся исходное значение.', 'An empty field keeps the default.')}
      </p>
      <div className="grid gap-3 md:grid-cols-2">
        {c.kind === 'offer' && field(t('Название по-русски', 'Title in Russian'), 'titleRu', offerEditLimits.title, c.ru)}
        {c.kind !== 'sale' && field(c.kind === 'offer' ? t('Название по-английски', 'Title in English') : t('Название', 'Name'), 'titleEn', offerEditLimits.title, c.en)}
        {c.kind !== 'sale' && field(t('Описание по-русски', 'Description in Russian'), 'textRu', offerEditLimits.text, c.detailRu, 5)}
        {c.kind !== 'sale' && field(t('Описание по-английски', 'Description in English'), 'textEn', offerEditLimits.text, c.detailEn, 5)}
        {(c.kind === 'offer' || c.price !== null) && (
          <label className={label}>
            <span>{t('Цена, ฿', 'Price, THB')}</span>
            <input className={input} inputMode="numeric" disabled={draft.onRequest}
              placeholder={c.price === null ? t('по запросу', 'on request') : String(c.price)} value={draft.priceThb}
              onChange={(ev) => setDraft({ ...draft, priceThb: ev.target.value })} />
          </label>
        )}
        {c.kind !== 'sale' && (
          <div className="space-y-2">
            {field(t('Фото (ссылка https)', 'Photo (https link)'), 'image', offerEditLimits.image, 'https://')}
            <PhotoUploadButton compact scope={'card-' + id} remaining={1} onUploaded={(image) => setDraft((d) => ({ ...d, image }))} />
            {draft.image && <img src={draft.image} alt={t('Новое фото карточки', 'New card photo')} className="aspect-[4/3] w-full rounded-ctl bg-mist object-cover" />}
          </div>
        )}
      </div>
      {(c.kind === 'offer' || c.kind === 'place') && (
        <div className="flex flex-wrap gap-4 text-sm text-ink">
          {c.kind === 'offer' && (
            <label className="flex min-h-11 items-center gap-2">
              <input type="checkbox" checked={draft.onRequest} onChange={(ev) => setDraft({ ...draft, onRequest: ev.target.checked })} />
              {t('Цена по запросу', 'Price on request')}
            </label>
          )}
          <label className="flex min-h-11 items-center gap-2">
            <input type="checkbox" checked={draft.hidden} onChange={(ev) => setDraft({ ...draft, hidden: ev.target.checked })} />
            {t('Скрыть с витрины', 'Hide from the storefront')}
          </label>
        </div>
      )}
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
