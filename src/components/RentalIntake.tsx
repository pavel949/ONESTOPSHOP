import {useState} from 'react';
import {authHeaders} from '../services/ledgerClient';
import {localRentalDraft,publicRentalText,rentalDraft} from '../domain/rentalIntake';

export function RentalIntake({t,apply}:{t:(ru:string,en:string)=>string;apply:(v:NonNullable<ReturnType<typeof rentalDraft>>)=>void}){
  const [source,setSource]=useState('');
  const [draft,setDraft]=useState<ReturnType<typeof rentalDraft>>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  async function parse(ai:boolean){
    setBusy(true);setError('');setDraft(null);
    try{
      let result=localRentalDraft(source);
      if(ai){
        if(!publicRentalText(source)){
          setError(t('Удалите контакты, ссылки и номера документов перед отправкой в ИИ.','Remove contacts, URLs and document numbers before sending to AI.'));
          return;
        }
        const response=await fetch('/api/gemini/rental-intake',{method:'POST',headers:{...await authHeaders(),'Content-Type':'application/json'},body:JSON.stringify({source})});
        if(!response.ok)throw Error();
        result=rentalDraft(source,await response.json());
      }
      if(!result)setError(t('Проверьте формат текста. Не включайте контакты, ссылки и номера документов в поля объявления.','Check the text format. Keep contacts, URLs and document numbers out of listing fields.'));
      setDraft(result);
    }catch{setError(t('Не удалось обработать текст с помощью ИИ. Используйте шаблон.','AI unavailable. Use the template.'))}
    finally{setBusy(false)}
  }
  return <details className="rounded-card border p-3 space-y-3">
    <summary className="cursor-pointer font-semibold">{t('Заполнить из текста','Import listing text')} · AI Intake</summary>
    <p>{t('Используйте только открытые описания без контактов и данных документов. При обработке с помощью ИИ текст будет передан в Gemini.','Public text only, without contacts or documents. AI sends text to Gemini.')}</p>
    <textarea aria-label={t('Текст объявления','Listing text')} className="w-full border rounded p-2" rows={4} maxLength={4000} disabled={busy} value={source} placeholder={t('Название: …\nРайон: …\nОписание: …','Title: …\nArea: …\nDescription: …')} onChange={e=>{setSource(e.target.value);setDraft(null);setError('')}}/>
    <div className="flex flex-wrap gap-3">{[false,true].map(ai=><button key={String(ai)} type="button" className="border rounded-ctl p-3" disabled={busy||!source.trim()} onClick={()=>parse(ai)}>{ai?'Gemini AI':t('По шаблону','Use template')}</button>)}</div>
    <p role="status">{busy?'…':error}</p>
    {draft&&<div className="break-words"><strong>{draft.title}</strong><p>{draft.area}</p><p>{draft.description}</p>
      <button type="button" className="bg-brand rounded-ctl p-3 text-white" onClick={()=>{apply(draft);setDraft(null)}}>{t('Подставить данные в форму','Replace previewed fields')}</button></div>}
  </details>
}
