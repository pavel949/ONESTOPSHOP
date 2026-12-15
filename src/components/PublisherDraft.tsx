import { askConfirm } from './ConfirmDialog';
import {useState} from 'react';
import {useLanguage} from '../i18n';
import {uploadFile} from '../services/uploads';

// Consoles remounts on account or destination change. Keep unfinished listings in this tab only.
export function usePublisherDraft<T extends {image:string}>(scope: unknown[], initial:T) {
  const key = 'publish-v1:'+JSON.stringify(scope);
  const [warning, warn] = useState(false);
  const [review, preview] = useState(false);
  const [busy, uploading] = useState(false);
  const [value, set] = useState<T>(() => {
    try {
      const parsed = JSON.parse(sessionStorage.getItem(key) || 'null');
      if (parsed && Object.keys(initial).every(k => ['string','number'].includes(typeof parsed[k])))
        return parsed;
    } catch {}
    return initial;
  });
  function update(next:T) {
    set(next);
    preview(false);
    try {
      if(next===initial) sessionStorage.removeItem(key);
      else sessionStorage.setItem(key,JSON.stringify(next));
      warn(false);
    } catch { warn(true); }
  }
  return {value,update,review,preview,busy,uploading,warning,clear:()=>update(initial)};
}

export function PublisherTools<T extends {image:string}>({draft,scope,summary}:{
  draft:ReturnType<typeof usePublisherDraft<T>>,scope:string,summary:string
}) {
  const {t}=useLanguage();
  const [error,fail]=useState(false);
  const {image}=draft.value;
  return <section className="space-y-2 rounded-lg bg-slate-50 p-3">
    <strong>{draft.review?t('2. Проверьте предложение','2. Review listing'):t('1. Данные предложения','1. Listing details')}</strong>
    {draft.review ? <p className="whitespace-pre-wrap break-words">{summary}</p> : <>
      <p role="status">{draft.warning?t('Черновик не сохранён','Draft storage unavailable'):t('Черновик сохраняется в этой вкладке до отправки','Draft saved in this tab until submission')}</p>
      <button type="button" disabled={draft.busy} className="underline" onClick={async ()=>{
        if((await askConfirm(t('Очистить форму и черновик?','Clear this draft?')))) {draft.clear();fail(false)}
      }}>{t('Очистить черновик','Discard draft')}</button>
      <label className="block">{t('Обложка','Cover photo')}
        <input className="block w-full py-2" type="file" accept="image/jpeg,image/png,image/webp" disabled={draft.busy}
          onChange={async e=>{
            const file=e.target.files?.[0]; if(!file)return;
            e.target.value=''; draft.uploading(true); fail(false);
            try {
              const {downloadUrl}=await uploadFile('listing',scope,file);
              if(downloadUrl.length>500 || !downloadUrl.startsWith('https://'))throw Error();
              draft.update({...draft.value,image:downloadUrl});
            } catch { fail(true) } finally {draft.uploading(false)}
          }}/>
      </label>
      <input className="w-full rounded border p-2" aria-label={t('Ссылка на фото','Photo URL')} type="url" pattern="https://.+" maxLength={500} placeholder="https://" value={image} disabled={draft.busy}
        onChange={e=>{fail(false);draft.update({...draft.value,image:e.target.value.trim()})}}/>
      {draft.busy && <p role="status">{t('Загрузка…','Uploading…')}</p>}
      {error && <p role="alert">{t('Фото не добавлено. Повторите или укажите ссылку.','Upload failed. Retry or paste a link.')}</p>}
    </>}
    {image.startsWith('https://') && <img referrerPolicy="no-referrer" src={image} className="w-full h-36 object-cover rounded" alt={t('Обложка','Cover')}/>}
    {draft.review && <button type="button" className="underline" onClick={()=>draft.preview(false)}>{t('Изменить','Edit')}</button>}
  </section>
}
