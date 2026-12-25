import { askConfirm } from './ConfirmDialog';
import {CatalogIntake} from './CatalogIntake';
import React, { useState } from 'react';
import { useLanguage } from '../i18n';
import { db } from '../firebase';
import { createCharterListing } from '../services/firestoreService';
import { uploadFile, validateUpload } from '../services/uploads';
import { changeFleetListing, type FleetRow } from '../services/fleetPublication';
import { buildFleetListing, fleetDetailsValid, fleetKey, newFleetDraft, parseFleetDraft, type FleetDraft } from '../domain/fleetDraft';
import MarketplaceMedia from './MarketplaceMedia';

type Props = {
  uid: string;
  destinationId: string;
  destinationAreas?: string[];
  isAdmin: boolean;
  charters: FleetRow[];
  refresh: () => Promise<void>;
};
const field = 'mt-1 block w-full min-w-0 min-h-11 rounded-ctl border border-line bg-white p-2 text-base';
const button = 'min-h-11 rounded-card px-4 border font-semibold disabled:opacity-50';
const primary = button + ' bg-brand-hover text-white';

export default function FleetStudio(props: Props) {
  return <React.Fragment key={fleetKey(props.uid, props.destinationId)}><Studio {...props} /></React.Fragment>;
}

function Studio({ uid, destinationId, destinationAreas, isAdmin, charters, refresh }: Props) {
  const { t, lang } = useLanguage();
  const [step, setStep] = useState(0);
  const [editing, setEditing] = useState<FleetRow>();
  const [draft, setDraft] = useState(newFleetDraft());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [storageError, setStorageError] = useState(false);
  const mine = charters.filter(row => row.ownerId === uid && row.destinationId === destinationId);
  const keyFor = (row?: FleetRow) => fleetKey(uid, destinationId, row && JSON.stringify([row.id, row.updatedAt]));
  const input = buildFleetListing(draft, destinationId);

  function open(row?: FleetRow) {
    let restored: FleetDraft | null = null;
    try { restored = parseFleetDraft(localStorage.getItem(keyFor(row))); }
    catch { setStorageError(true); }
    setMessage(restored ? t('Черновик восстановлен', 'Draft restored') : '');
    setError('');
    setEditing(row);
    setDraft(restored || newFleetDraft(row));
    setStep(1);
  }
  function patch(change: Partial<FleetDraft>) {
    const next = { ...draft, ...change };
    setDraft(next);
    setError('');
    try {
      localStorage.setItem(keyFor(editing), JSON.stringify(next));
      setStorageError(false);
    } catch { setStorageError(true); }
  }
  function clearDraft() {
    try { localStorage.removeItem(keyFor(editing)); }
    catch { setStorageError(true); }
    setStep(0);
    setEditing(undefined);
    setDraft(newFleetDraft());
    setError('');
  }
  async function upload(file: File) {
    const reason = validateUpload('listing', file, lang === 'ru');
    if (reason) return setError(reason);
    setBusy(true);
    setMessage(t('Загрузка фото…', 'Uploading photo…'));
    try {
      const photo = await uploadFile('listing', 'fleet-' + crypto.randomUUID(), file);
      patch({ image: photo.downloadUrl });
    } catch { setError(t('Ошибка загрузки. Повторите или укажите ссылку.', 'Upload failed. Retry or use a link.')); }
    finally { setBusy(false); setMessage(''); }
  }
  async function save(row?: FleetRow, action?: 'withdraw' | 'resubmit') {
    if (busy) return;
    if (action === 'withdraw' && !(await askConfirm(t('Снять объявление? Существующие брони сохранятся.', 'Withdraw listing? Existing bookings will remain.')))) return;
    setBusy(true);
    setMessage('');
    setError('');
    try {
      if (row && action) await changeFleetListing(db, row, uid, action);
      else {
        if (!input || step !== 3) return;
        if (editing) await changeFleetListing(db, editing, uid, draft);
        else if (!await createCharterListing(input, uid, isAdmin)) throw Error('create');
        clearDraft();
      }
      setMessage(action === 'withdraw' ? t('Снято с публикации', 'Withdrawn') :
        action === 'resubmit' || (!editing && !isAdmin) ? t('Отправлено на проверку', 'Submitted for review') :
        editing ? t('Правки сохранены. Статус не изменился.', 'Changes saved. Status unchanged.') : t('Опубликовано', 'Published'));
      try { await refresh(); }
      catch { setError(t('Сохранено. Перезагрузите страницу, чтобы увидеть изменения.', 'Saved. Reload to see changes.')); }
    } catch {
      setError(t('Не удалось сохранить. Проверьте подключение, права и актуальность объявления.', 'Could not save. Check connection, permissions and listing status.'));
    } finally { setBusy(false); }
  }
  const car = draft.category === 'car';
  const areaList=React.useId();
  const text = (key: 'title' | 'area' | 'specs' | 'image', label: string, max: number) =>
    <label>{label}<input className={field} list={key==='area'?areaList:undefined} maxLength={max} type={key === 'image' ? 'url' : 'text'} value={draft[key]} onChange={e => patch({ [key]: e.target.value })} /></label>;
  const number = (key: 'capacity' | 'pricePerDay' | 'pricePerWeek', label: string, max: number) =>
    <label>{label}<input className={field} type="number" inputMode="numeric" min={1} max={max} step={1} value={draft[key]} onChange={e => patch({ [key]: e.target.value })} /></label>;

  return <section className="fleet-studio lg:col-span-3 min-w-0 rounded-card border border-line bg-white p-4 text-sm text-ink">
    <datalist id={areaList}>{destinationAreas?.map(name=><option key={name} value={name}/>)}</datalist>
    <h3 className="font-bold text-lg">{t('Мои автомобили и яхты', 'My cars and yachts')} · {destinationId}</h3>
    {message && <p role="status" className="text-brand py-2">{message}</p>}
    {storageError && <p role="alert">{t('Не удалось обновить локальный черновик.', 'Could not update local draft.')}</p>}
    <fieldset disabled={busy} className="min-w-0 grid gap-4 mt-3">
      {!step ? <>
        <button type="button" className={primary} onClick={() => open()}>{t('Добавить авто или яхту / продолжить черновик', 'Add car or yacht / resume draft')}</button>
        {mine.map(row => <article key={row.id} className="border-t pt-3 break-words min-w-0">
          <strong>{row.title}</strong> · {row.area} · {row.approvalStatus === 'approved' ? t('Опубликовано', 'Published') :
            row.approvalStatus === 'pending' ? t('На проверке', 'In review') : t('Снято или отклонено', 'Withdrawn or declined')}
          <div className="flex flex-wrap gap-2 mt-2">
            {row.approvalStatus !== 'approved' && <button type="button" className={button} onClick={() => open(row)}>{t('Править объявление', 'Edit listing')}</button>}
            {row.approvalStatus === 'rejected'
              ? <button type="button" className={button} onClick={() => save(row, 'resubmit')}>{t('Повторно на проверку', 'Resubmit for review')}</button>
              : <button type="button" className={button} onClick={() => save(row, 'withdraw')}>{t('Снять объявление', 'Withdraw listing')}</button>}
          </div>
        </article>)}
      </> : <>
        <p>{step}/3 · {t('Черновик хранится на этом устройстве.', 'Draft saved on this device.')}</p>
        {step === 1 && <>
          <label>{t('Тип транспорта', 'Vehicle type')}<select className={field} value={draft.category} onChange={e => patch({category: e.target.value === 'car' ? 'car' : 'yacht'})}>
            <option value="car">{t('Автомобиль', 'Car')}</option><option value="yacht">{t('Яхта', 'Yacht')}</option>
          </select></label>
          {!editing&&<CatalogIntake admin={isAdmin} apply={patch}/>}
          {text('title', t('Название и модель', 'Name and model'), 160)}
          {text('area', car ? t('Район выдачи', 'Pickup area') : t('Марина', 'Marina'), 80)}
          {text('specs', car ? t('Коробка передач, топливо', 'Transmission, fuel') : t('Длина, каюты', 'Length, cabins'), 200)}
          <label>{t('Описание, условия и включённые услуги', 'Description, terms and inclusions')}<textarea className={field} maxLength={2000} rows={4} value={draft.description} onChange={e => patch({description: e.target.value})}/></label>
        </>}
        {step === 2 && <>
          {number('capacity', t('Вместимость (1–200)', 'Capacity (1–200)'), 200)}
          {number('pricePerDay', t('Цена за день, USD', 'Daily rate, USD'), 250000)}
          {number('pricePerWeek', t('Цена за неделю, USD', 'Weekly rate, USD'), 2000000)}
          <label>{t('Публичное фото (необязательно)', 'Public photo (optional)')}<input className={field} type="file" accept="image/jpeg,image/png,image/webp" onChange={e => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (file) void upload(file);
          }}/></label>
          {text('image', t('Ссылка на фото (HTTPS)', 'Photo link (HTTPS)'), 500)}
        </>}
        {step === 3 && input && <article className="max-w-md min-w-0 break-words">
          <MarketplaceMedia kind={input.category} listing={input}/>
          <h4 className="font-bold">{input.title} · {input.area}</h4>
          <p>{input.specs} · {t('Мест', 'Capacity')} {input.capacity}</p>
          <p className="whitespace-pre-wrap">{input.description}</p>
          <strong>{input.pricePerDay} USD/{t('день','day')} · {input.pricePerWeek} USD/{t('неделя','week')}</strong>
        </article>}
        <div className="flex flex-wrap gap-2">
          {step > 1 && <button type="button" className={button} onClick={() => { setStep(step - 1); setError(''); }}>{t('Назад','Back')}</button>}
          {step < 3 ? <button type="button" className={primary} onClick={() => {
            if (step === 1 && !fleetDetailsValid(draft)) return setError(t('Заполните все поля. Название от двух символов.', 'Complete all fields. Use at least two characters for the name.'));
            if (step === 2 && !input) return setError(t('Проверьте вместимость, целые положительные цены и HTTPS-ссылку.', 'Check capacity, positive whole prices and HTTPS link.'));
            setStep(step + 1);
            setError('');
          }}>{step === 1 ? t('К тарифам', 'Set rates') : t('Предпросмотр', 'Preview')}</button> :
            <button type="button" className={primary} onClick={() => save()}>{editing ? t('Сохранить правки','Save changes') : isAdmin ? t('Опубликовать','Publish') : t('Отправить на проверку','Submit for review')}</button>}
          <button type="button" className={button} onClick={() => { setStep(0); setMessage(''); setError(''); }}>{t('Закрыть','Close')}</button>
          <button type="button" className={button} onClick={async () => {
            if ((await askConfirm(t('Удалить локальный черновик?', 'Discard local draft?')))) { clearDraft(); setMessage(''); }
          }}>{t('Удалить черновик','Discard draft')}</button>
        </div>
      </>}
    </fieldset>
    {error && <p role="alert" className="mt-2 text-danger">{error}</p>}
  </section>;
}
