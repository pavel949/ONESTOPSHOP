import PartnerInvitations from './PartnerInvitations';
import { useState } from 'react';
import { Copy, ExternalLink, Link2 } from 'lucide-react';
import { useLanguage } from '../i18n';
import { languages, type Locale } from '../locales';
import { hubs, salesHub, monthly, niches } from '../domain/marketHubs';
import { isSupplyLane, type SupplyLane } from '../domain/supplyIntent';
import { customerHref, supplierHref } from '../domain/invite';
import { partnerLanes } from './PartnerLanes';

export default function InviteLinks({ destination, progress }: { destination: string; progress?:(id:string)=>string }) {
  const { t, locale } = useLanguage();
  const [lang, change] = useState<Locale>(locale);
  const [supply, setSupply] = useState<SupplyLane>('stays');
  const [audience, setAudience] = useState('partners');
  const [market, setMarket] = useState('stays');
  const [feedback, setFeedback] = useState<{ url: string, copied: boolean }>();
  const lanes = partnerLanes(t);
  const options = [
    ...[...hubs, salesHub].map(h => ({ label: t(h.ru,h.en), route:h.id, id:h.id })),
    { label:t('Жизнь на острове','Island life'), route:'situations' as const, id:'situations' },
    ...[...niches,monthly].map(n => ({ label:t(n[2],n[3]), route:n, id:n[1] })),
  ];
  const partner = audience === 'partners';
  const path = partner ? supplierHref(destination,lang,supply)
    : customerHref(destination,lang,options.find(o => o.id === market)!.route);
  const url = new URL(path,window.location.origin).href;
  const control = 'w-full mt-1 rounded-ctl bg-white border border-line px-3 min-h-11 font-normal text-ink';
  return <details data-invite className="mb-4 rounded-card border border-line bg-mist p-3 text-sm">
    <summary className="cursor-pointer text-brand font-bold min-h-11 py-3"><Link2 className="inline mx-2" size={18}/>
      {t('Создать ссылку для партнёра или гостя','Create a partner or guest link')}
    </summary>
    <div className="grid gap-3 sm:grid-cols-3 py-3 font-semibold">
      <label>{t('Получатель','Audience')}<select className={control} value={audience} onChange={e=>setAudience(e.target.value)}>
        <option value="partners">{t('Партнёр','Partner')}</option><option value="guests">{t('Гость','Guest')}</option>
      </select></label>
      <label>{partner ? t('Что предлагает партнёр','Partner offering') : t('Куда ведёт ссылка','Landing page')}
        {partner ? <select className={control} value={supply} onChange={e=>{if(isSupplyLane(e.target.value))setSupply(e.target.value)}}>
          {Object.entries(lanes).map(([id,lane])=><option key={id} value={id}>{lane.title}</option>)}
        </select> : <select className={control} value={market} onChange={e=>setMarket(e.target.value)}>
          {options.map(o=><option key={o.id} value={o.id}>{o.label}</option>)}
        </select>}
      </label>
      <label>{t('Язык','Language')}<select className={control} value={lang} onChange={e=>change(e.target.value as Locale)}>
        {Object.entries(languages).map(([id,label])=><option key={id} value={id}>{label}</option>)}
      </select></label>
    </div>
    <p>{t('Ссылка открывает этот сайт. Для закрытой версии нужен доступ. Права партнёра выдаются после проверки.','The link opens this site. Private previews require access. Partner access requires approval.')}</p>
    <div className="flex flex-wrap gap-2 mt-3">
      <input aria-label={t('Ссылка','Link')} readOnly value={url} onFocus={e=>e.target.select()} className="flex-auto min-w-0 w-full sm:w-52 min-h-11 rounded-ctl bg-white px-3 border border-line"/>
      <button type="button" className="inline-flex items-center gap-2 px-4 min-h-11 bg-brand text-white font-semibold rounded-ctl" onClick={async()=>{
        try { await navigator.clipboard.writeText(url); setFeedback({url,copied:true}); }
        catch { setFeedback({url,copied:false}); }
      }}><Copy size={16}/>{t('Скопировать','Copy link')}</button>
      <a rel="noreferrer" target="_blank" className="text-brand inline-flex items-center gap-2 min-h-11 px-2 font-semibold" href={url}>
        {t('Проверить','Preview')}<ExternalLink size={16}/>
      </a>
    </div>
    <div role="status">{feedback?.url === url && (feedback.copied ? t('Ссылка скопирована','Link copied') : t('Выделите и скопируйте ссылку вручную.','Select and copy the link manually.'))}</div>
    {partner&&<PartnerInvitations key={destination} dest={destination} lang={lang} lane={supply} progress={progress}/>}
  </details>;
}
