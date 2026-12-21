import {samePublicationScope} from '../domain/partnerJourney'
import { askConfirm } from './ConfirmDialog';
import React, { useState } from 'react';
import { db } from '../firebase';
import { useLanguage } from '../i18n';
import { lacksRussian } from '../domain/localize';
import type { ApprovalStatus, CatalogOffering, ServiceProvider } from '../types';
import { archivePublications, changePublication, supplierCollection, type PublicationAction, type SupplierListing } from '../services/supplierPublication';

type Props = {
  key?: string;
  uid: string;
  admin?: boolean;
  providers: ServiceProvider[];
  offerings: CatalogOffering[];
  refresh: () => Promise<void>;
};

const button = 'min-h-11 max-w-full rounded-lg border border-slate-300 px-3 py-2 font-semibold disabled:opacity-50';
const field = 'min-h-11 max-w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base sm:text-sm min-w-0';
const title = (row: SupplierListing) => 'name' in row ? row.name : row.title;
const pageSize = 15;

export default function SupplierPublications({ uid, admin, providers, offerings, refresh }: Props) {
  const { t } = useLanguage();
  const [status, setStatus] = useState<ApprovalStatus | ''>(admin ? 'pending' : '');
  const [untranslated, setUntranslated] = useState(false);
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(pageSize);
  const [draft, setDraft] = useState<SupplierListing>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [archive,setArchive]=useState<SupplierListing[]>([]);
  const sameRow=(a:SupplierListing,b:SupplierListing)=>a.id===b.id && supplierCollection(a)===supplierCollection(b);
  const labels = {
    pending: t('На модерации', 'Pending review'),
    approved: t('Одобрено', 'Approved'),
    rejected: t('Снято или отклонено', 'Withdrawn or rejected'),
  };
  const own: SupplierListing[] = [...providers, ...offerings].filter(row => admin || row.ownerId === uid);
  const query = search.trim().toLowerCase();
  const needsRussian = (row: SupplierListing) =>
    lacksRussian(title(row), 'name' in row ? row.nameRu : row.titleRu) || lacksRussian(row.description, row.descriptionRu);
  const results = own.filter(row => (!status || row.approvalStatus === status) && (!untranslated || needsRussian(row)) &&
    [title(row), row.id, row.destinationId, row.ownerId, row.partnerId].some(value => value?.toLowerCase().includes(query)));

  async function withdrawSelected() {
    if (!admin || busy || !archive.length) return;
    const list=archive.map(r=>title(r)+' · '+r.id).join('\n');
    if (!(await askConfirm(t('Снять выбранные предложения с публикации? Заказы сохранятся. Для возврата понадобится повторная проверка.',
      'Withdraw selected listings? Existing orders remain. Republishing requires review.')+'\n'+archive[0].destinationId+' · '+archive[0].ownerId+' · '+(archive[0].partnerId||t('Без договора','Unlinked'))+'\n'+list))) return;
    setBusy(true);
    setMessage('');
    try {
      await archivePublications(db,archive);
      const done=t('Снято с публикации','Withdrawn')+' · '+archive.length;
      setMessage(done);
      try { await refresh(); }
      catch { setMessage(done+' · '+t('Обновите страницу.','Reload the page.')); }
    } catch {
      setMessage(t('Не удалось подтвердить снятие. Обновите список и проверьте права и статус каждой записи.',
        'Withdrawal not confirmed. Refresh and check your permissions and the status of each listing.'));
    } finally { setArchive([]); setBusy(false); }
  }

  async function run(row: SupplierListing, action: PublicationAction) {
    if (busy) return;
    if (action.type === 'withdraw' && !(await askConfirm(t('Снять предложение с публикации? Существующие заказы сохранятся.',
      'Withdraw this listing? Existing orders will be retained.')))) return;
    setBusy(true);
    setMessage('');
    try {
      await changePublication(db, row, action);
      setDraft(undefined);
      setMessage(t('Изменение сохранено.', 'Change saved.'));
      try {
        await refresh();
      } catch {
        setMessage(t('Сохранено. Обновите страницу, чтобы увидеть изменения.', 'Saved. Reload to see the changes.'));
      }
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      setMessage(code === 'stale' ? t('Запись изменилась. Обновите список и проверьте данные.', 'Listing changed. Refresh and review it again.')
        : code === 'inactive' ? t('Направление отключено или удалено.', 'Category unavailable or disabled.')
        : code === 'rate' ? t('Проверьте нестандартный тариф с администратором.', 'Contact the administrator to update this custom rate.')
        : code === 'invalid' ? t('Проверьте цену, название, описание и ссылку на фото.', 'Check price, title, description and photo link.')
        : t('Сохранение не подтверждено. Обновите список и проверьте права.', 'Save not confirmed. Refresh and check permissions.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="lg:col-span-3 min-w-0 rounded-xl border border-slate-200 bg-white p-4 space-y-3 text-sm">
      <h3 className="font-semibold">{admin ? t('Услуги и программы: модерация и правка', 'Services and experiences: review and edit')
        : t('Мои услуги и программы', 'My services and experiences')} ({results.length})</h3>
      <div className="flex flex-wrap gap-2">
        <select aria-label={t('Статус публикации', 'Publication status')} className={field} value={status} disabled={busy || !!draft}
          onChange={e => { setArchive([]); setStatus(e.target.value as ApprovalStatus | ''); setLimit(pageSize); }}>
          <option value="">{t('Все статусы', 'All statuses')}</option>
          {Object.entries(labels).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
        <input type="search" className={field} placeholder={t('Название, ID, локация', 'Title, ID, destination')}
          aria-label={t('Найти предложение', 'Find listing')} value={search} disabled={busy || !!draft}
          onChange={e => { setArchive([]); setSearch(e.target.value); setLimit(pageSize); }} />
        {admin && <label className="min-h-11 flex items-center gap-2">
          <input type="checkbox" checked={untranslated} disabled={busy || !!draft}
            onChange={e => { setArchive([]); setUntranslated(e.target.checked); setLimit(pageSize); }} />
          {t('Без русского текста', 'Missing Russian text')}
        </label>}
        <button className={button} type="button" disabled={busy || !!draft} onClick={async () => {
          setBusy(true);
          try { setArchive([]); await refresh(); setMessage(''); setDraft(undefined); }
          catch { setMessage(t('Список недоступен.', 'Listings unavailable.')); }
          finally { setBusy(false); }
        }}>{t('Обновить', 'Refresh')}</button>
      </div>
      {admin && (archive.length>0 || results.some(r=>r.approvalStatus==='approved')) && (
        <div className="space-y-2">
          <p>{t('Для массового снятия отметьте до 15 опубликованных предложений одного поставщика в одном регионе по одному договору.',
            'Select up to 15 published listings for one supplier, agreement and region to withdraw together.')}</p>
          <button type="button" disabled={busy || !archive.length} className={button} onClick={withdrawSelected}>
            {t('Снять выбранные с публикации','Withdraw selected listings')} ({archive.length})
          </button>
          {!!archive.length && <button type="button" disabled={busy} className={button} onClick={()=>setArchive([])}>
            {t('Сбросить выбор','Clear selection')}
          </button>}
        </div>
      )}
      {message && <p role="status">{message}</p>}
      {!admin && <p className="text-xs text-slate-600">{t(
        'Для изменения опубликованного предложения попросите администратора снять его с публикации. После исправления снятой записи запросите повторную проверку.',
        'Ask an administrator to withdraw a published listing before editing. Request a new review after correcting a withdrawn listing.')}</p>}
      {!results.length && <p>{t('Предложений по этим условиям нет.', 'No matching listings.')}</p>}
      {results.slice(0, limit).map(row => {
        const provider = 'name' in row;
        const selected=archive.some(r=>sameRow(r,row));
        const eligible=!archive.length || samePublicationScope(archive[0],row);
        const pending = row.approvalStatus === 'pending';
        const live = row.approvalStatus === 'approved';
        const editing = draft && draft.id === row.id && supplierCollection(draft) === supplierCollection(row);
        return (
          <article key={supplierCollection(row) + row.id} className="space-y-2 border-t pt-3 [overflow-wrap:anywhere]">
            <div>
              {admin && live && (
                <label className="min-h-11 flex items-center gap-2">
                  <input type="checkbox" checked={selected} disabled={busy || (!selected && (!eligible || archive.length>=15 || !row.updatedAt))}
                    onChange={e=>setArchive(e.target.checked ? [...archive,row] : archive.filter(r=>!sameRow(r,row)))}/>
                  {t('Снять с публикации','Withdraw')} · {title(row)}
                </label>
              )}
              <strong>{title(row)}</strong>
              <p>{labels[row.approvalStatus]} · {row.destinationId} · {provider ? row.category : row.subcategory}
                {' · '}{row.priceAmount} USD · {provider ? row.priceRate : row.pricingUnit}</p>
              <p className="text-xs text-slate-600">{row.id}{admin && ' · ' + row.ownerId}{' · '}{row.partnerId || t('Без договора','Unlinked')}</p>
              <p>{row.description}</p>
            </div>
            {admin && ('nameRu' in row || 'titleRu' in row || row.descriptionRu) && (
              <p lang="ru">{'name' in row ? row.nameRu : row.titleRu} {row.descriptionRu}</p>
            )}
            {editing && draft ? (
              <form className="grid gap-2" onSubmit={e => {
                e.preventDefault();
                const form = new FormData(e.currentTarget);
                const text = (k: string) => String(form.get(k) ?? '');
                void run(draft, { type: 'edit', title: text('title'), description: text('description'),
                  priceAmount: Number(form.get('price')),
                  ...(admin ? { admin: { titleRu: text('titleRu'), descriptionRu: text('descriptionRu'), image: text('image') } } : {}) });
              }}>
                {admin && live && <p className="text-xs text-muted">{t(
                  'Предложение на витрине: правка видна гостям сразу после сохранения.',
                  'This listing is live: guests see the change as soon as you save.')}</p>}
                <label>{t('Название', 'Title')} <input className={field} required minLength={2} maxLength={160} name="title" defaultValue={title(draft)} /></label>
                {admin && <label>{t('Название по-русски', 'Title in Russian')} <input className={field} maxLength={160} name="titleRu"
                  defaultValue={('name' in draft ? draft.nameRu : draft.titleRu) ?? ''} /></label>}
                <label>{t('Цена, USD', 'Price, USD')} <input className={field} type="number" required min={1} max={provider ? 100000 : 1000000}
                  step={1} name="price" defaultValue={draft.priceAmount} /></label>
                <label>{t('Описание', 'Description')} <textarea className={field + ' block w-full'} required maxLength={provider ? 1500 : 2000}
                  name="description" defaultValue={draft.description} /></label>
                {admin && <label>{t('Описание по-русски', 'Description in Russian')} <textarea className={field + ' block w-full'}
                  maxLength={provider ? 1500 : 2000} name="descriptionRu" defaultValue={draft.descriptionRu ?? ''} /></label>}
                {admin && <label>{t('Фото (ссылка https)', 'Photo (https link)')} <input className={field} type="url" maxLength={500}
                  name="image" placeholder="https://" defaultValue={draft.image ?? ''} /></label>}
                <div className="flex gap-2">
                  <button disabled={busy} className={button} type="submit">{t('Сохранить', 'Save')}</button>
                  <button disabled={busy} className={button} type="button" onClick={() => setDraft(undefined)}>{t('Отмена', 'Cancel')}</button>
                </div>
              </form>
            ) : admin ? (
              <div className="flex flex-wrap gap-2">
                {pending && <button type="button" disabled={busy || !!archive.length} className={button} onClick={() => run(row, { type: 'approve' })}>
                  {provider ? t('Проверить и опубликовать','Verify & Publish') : t('Одобрить и опубликовать', 'Approve and publish')}
                </button>}
                <button type="button" disabled={busy || !!archive.length} className={button}
                  onClick={() => run(row, { type: pending ? 'reject' : live ? 'withdraw' : 'resubmit' })}>
                  {pending ? t('Отклонить', 'Reject') : live ? t('Снять с публикации', 'Withdraw listing') : t('Вернуть на проверку', 'Return for review')}
                </button>
                <button type="button" disabled={busy || !!draft || !!archive.length || !row.updatedAt} className={button}
                  onClick={() => setDraft(row)}>{t('Изменить', 'Edit')}</button>
              </div>
            ) : !live && <div className="flex flex-wrap gap-2">
              <button type="button" disabled={busy || !!draft} className={button} onClick={() => setDraft(row)}>{t('Изменить', 'Edit')}</button>
              {!pending && <button type="button" disabled={busy || !!draft} className={button}
                onClick={() => run(row, { type: 'resubmit' })}>
                {t('Отправить на повторную проверку', 'Resubmit for review')}
              </button>}
            </div>}
          </article>
        );
      })}
      {results.length > limit && <button type="button" className={button} onClick={() => setLimit(limit + pageSize)}>{t('Показать ещё', 'Show more')}</button>}
    </section>
  );
}
