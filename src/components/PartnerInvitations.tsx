import {useState,useEffect} from 'react';
import {invitation} from '../services/partnerInvites';
import {supplierHref} from '../domain/invite';
import {useLanguage} from '../i18n';
import type {Locale} from '../locales';
import type {SupplyLane} from '../domain/supplyIntent';
import {partnerLanes} from './PartnerLanes';

type Row={id:string;partnerId?:string;email:string;dest:string;lang:Locale;lane:SupplyLane;created:number;expires:number;sent?:number;opened?:number;started?:number;submitted?:number;revoked?:number;sending?:number;unconfirmed?:number};
export default function PartnerInvitations({dest,lang,lane,progress}:{progress?:(id:string)=>string;key?:string;dest:string;lang:Locale;lane:SupplyLane}){
  const {t}=useLanguage(),lanes=partnerLanes(t);
  const [email,setEmail]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
  const [rows,setRows]=useState<Row[]>([]),[ready,setReady]=useState(false);
  async function run(action='list',id=''){
    setBusy(true);setMessage('');
    try{
      if(action!=='list')await invitation(action,{id,dest,lang,lane,email:email.trim()});
      if(action==='create')setEmail('');
      const result=await invitation('list',{dest});
      const all:Row[]=result.items;
      let cursor=result.cursor;
      while(cursor){
        const page=await invitation('list',{dest,cursor});
        all.push(...page.items);
        cursor=page.cursor;
      }
      setRows(all.sort((a,b)=>b.created-a.created));setReady(result.ready);
    }catch{setMessage(t('Не удалось подтвердить операцию. Обновите список перед повтором.','Operation unconfirmed. Refresh the list before retrying.'))}
    finally{setBusy(false)}
  }
  useEffect(()=>{void run()},[dest]);
  const [filter,search]=useState('')
  const [dueOnly,toggle]=useState(false)
  const due=(r:Row)=>!r.revoked&&!r.submitted&&r.expires>Date.now()&&!!(r.sent||r.opened||r.started)&&Date.now()-Math.max(r.sent||0,r.opened||0,r.started||0)>=3*86400000
  const btn='min-h-11 px-3 rounded-ctl border border-line bg-white disabled:opacity-50';
  return <section className="mt-4 border-t border-line pt-4 space-y-2">
    <h3 className="font-bold">{t('Персональные приглашения','Personal invitations')} · {lanes[lane].title}</h3>
    <p>{t('Привязка к заявке действует 14 дней при входе с указанной почтой. Общая анкета доступна всегда.','Tracking lasts 14 days for the invited email. The public form remains available.')}</p>
    <form className="flex gap-2 flex-wrap" onSubmit={e=>{e.preventDefault();void run('create')}}>
      <input type="email" required maxLength={254} placeholder="Email" aria-label="Email" className={btn+' min-w-0'} value={email} onChange={e=>setEmail(e.target.value)}/>
      <button className={btn} disabled={busy}>{t('Создать приглашение','Create invitation')}</button>
      <button className={btn} type="button" disabled={busy} onClick={()=>void run()}>{t('Обновить','Refresh')}</button>
    </form>
    {!ready&&<p>{t('Серверная отправка недоступна. Используйте почтовое приложение или мессенджер.','Server email unavailable. Use your email app or messenger.')}</p>}
    <p role="status">{message}</p>
    <p>{t('Всего','Total')} {rows.length} · {t('Открыли','Opened')} {rows.filter(r=>r.opened).length} · {t('Начали','Started')} {rows.filter(r=>r.started).length} · {t('Заявок','Applications')} {rows.filter(r=>r.submitted).length}</p>
    <input className={btn+' w-full'} type="search" placeholder={t('Почта или направление','Email or category')} value={filter} onChange={e=>search(e.target.value)}/>
    <label className="block"><input type="checkbox" checked={dueOnly} onChange={e=>toggle(e.target.checked)}/> {t('Без заявки 3 дня и более','No application for 3+ days')} · {rows.filter(due).length}</label>
    {rows.filter(r=>(!dueOnly||due(r))&&(r.email+' '+lanes[r.lane].title).toLowerCase().includes(filter.trim().toLowerCase())).map(r=>{
      const inactive=r.revoked||r.submitted||r.expires<=Date.now();
      const url='https://myunoglobal.com'+supplierHref(dest,r.lang,r.lane)+'&invitation='+r.id;
      const text=encodeURIComponent((r.lang==='ru'?'Приглашаем заполнить анкету партнёра myUNO. ':'Please complete your myUNO partner application. ')+url);
      return <article key={r.id} className="border-t border-line py-2 break-words">
        <strong>{r.email} · {lanes[r.lane].title}</strong> · {r.revoked?t('Отозвано','Revoked'):r.submitted?t('Заявка получена','Submitted'):r.expires<=Date.now()?t('Истекло','Expired'):r.started?t('Начато','Started'):r.opened?t('Ссылка открыта','Link opened'):r.sent?t('Принято почтовым сервисом','Accepted by mail service'):r.sending||r.unconfirmed?t('Отправка не подтверждена','Delivery unconfirmed'):t('Создано','Created')}
        {r.partnerId&&progress&&<p className="text-sm text-brand">{progress(r.partnerId)}</p>}
        {!inactive&&<div className="flex flex-wrap gap-2 items-center">
          {ready&&!r.sent&&!r.sending&&<button className={btn} disabled={busy} onClick={()=>{if(confirm(t('Отправить приглашение на ','Send invitation to ')+r.email+'?'))void run('send',r.id)}}>{t('Отправить email','Send email')}</button>}
          <a className={btn+' py-3'} href={'mailto:'+encodeURIComponent(r.email)+'?subject=myUNO&body='+text}>{due(r)?t('Напомнить по почте','Email reminder'):'Email'}</a>
          <a className={btn+' py-3'} target="_blank" rel="noreferrer" href={'https://wa.me/?text='+text}>WhatsApp</a>
          <a className={btn+' py-3'} target="_blank" rel="noreferrer" href={'https://t.me/share/url?url='+encodeURIComponent(url)}>Telegram</a>
          <button className={btn} onClick={()=>navigator.clipboard.writeText(url).then(()=>setMessage(t('Скопировано','Copied')),()=>setMessage(url))}>{t('Скопировать ссылку','Copy URL')}</button>
          <button className={btn} disabled={busy} onClick={()=>{if(confirm(t('Отозвать приглашение?','Revoke invitation?')))void run('revoke',r.id)}}>{t('Отозвать','Revoke')}</button>
        </div>}
      </article>
    })}
  </section>
}
