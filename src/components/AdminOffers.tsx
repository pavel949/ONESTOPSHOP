import { useEffect, useMemo, useState } from 'react';
import { useLanguage } from '../i18n';
import { trips } from '../data/phuketTrips';
import { phuketServices } from '../data/phuketServices';
import { cleanOfferEdit, offerEditLimits, type OfferEdit } from '../domain/offerEdits';
import { saveOfferEdit } from '../services/firestoreService';
import { refreshOfferEdits } from '../services/offerEditsLive';

const input = 'w-full rounded-ctl border border-field-line bg-field px-3 py-2 text-sm min-h-[40px]';
const label = 'block text-xs text-muted space-y-1';
const button = 'min-h-[40px] rounded-ctl px-4 text-sm disabled:opacity-40';

/**
 * Edits myUNO's own bundled cards (experiences and local services).
 * Partner and database listings have one flow for partners and admins: SupplierPublications
 * (services and experiences), FleetStudio (charters) and the property studio (homes).
 */
export default function AdminOffers({ currentUid }: { currentUid: string }) {
  const { t } = useLanguage();
  return (
    <div className="space-y-4">
      <p className="text-sm text-body">
        {t(
          'Собственные карточки myUNO: впечатления и услуги. Цены, тексты, фото и видимость; гости видят правку сразу после сохранения. Предложения партнёров правятся в консоли, в разделе модерации услуг и программ.',
          "myUNO's own cards: experiences and services. Prices, texts, photos and visibility; guests see a change as soon as you save. Partner listings are edited in the console, under service and experience review.",
        )}
      </p>
      <CardEditor currentUid={currentUid} />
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
  const { t, lang: language } = useLanguage();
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
