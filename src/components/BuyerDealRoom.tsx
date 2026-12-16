import {watchPurchase} from '../domain/buyerSnapshot';
import { useEffect, useMemo, useState } from 'react';
import { Check, FileText } from 'lucide-react';
import { useLanguage } from '../i18n';
import { useCurrency } from '../currency';
import { auth } from '../firebase';
import ContactActions from './ContactActions';
import RentalOnboarding from './RentalOnboarding';
import {
  BUYER_STAGES,
  BUYER_STAGE_HELP,
  ENTRY_KIND_LABEL,
  ENTRY_STATUS_LABEL,
  buyerStageIndex,
  entriesOfKind,
  handoverProgress,
  localizedEntry,
  paymentSummary,
  sortEntries,
  todayLocal,
} from '../domain/dealRoom';
import { DEAL_STAGE_LABEL } from '../domain/deals';
import { becomesOwnerAt, localizedPost, POST_KIND_LABEL, DOC_TYPE_LABEL } from '../domain/projectContent';
import { fetchDealEntries, fetchDeals, fetchProjectDocuments, fetchProjectUpdates } from '../services/projectChain';
import type { Deal, DealEntry, DocumentRecord, ProjectUpdate } from '../types';

type RoomTab = 'overview' | 'payments' | 'build' | 'meetings' | 'documents' | 'handover';

/** The buyer's side of a deal: where it stands, what to pay, what is happening on site, and who to call. */
export default function BuyerDealRoom({ onOpenProject, requested }: { requested?: {inquiryId:string}; onOpenProject?: (projectId: string) => void }) {
  const { t, lang } = useLanguage();
  const L = lang === 'ru' ? 'ru' : 'en';
  const { formatPrice } = useCurrency();
  const uid = auth.currentUser?.uid ?? '';
  const [deals, setDeals] = useState<Deal[] | null>(null);
  const [dealId, setDealId] = useState('');
  const [unlinked,missing]=useState(false);
  const [reload,retry]=useState(0);
  const [tab, setTab] = useState<RoomTab>('overview');
  const [error, setError] = useState(false);
  const [snapshot,show]=useState<{
    key:string;
    entries:DealEntry[] | null;
    updates:ProjectUpdate[] | null;
    docs:DocumentRecord[] | null;
  }>();
  const deal=deals?.find(d=>d.id===dealId && d.userId===uid);
  const key=JSON.stringify([uid,deal?.id,reload]);
  const data=snapshot?.key===key?snapshot:null;
  const entries=data?.entries??[],updates=data?.updates??[],projectDocs=data?.docs??[];

  useEffect(()=>{
    setError(false);
    if(!uid){setDeals([]);return}
    setDeals(null);
    return watchPurchase(()=>fetchDeals(uid,false),all=>{
      const mine=all.filter(d=>d.userId===uid && (d.stage!=='lost'||('saleCancelled' in d&&d.saleCancelled===true)))
        .sort((a,b)=>Number(a.stage==='lost')-Number(b.stage==='lost')||b.id.localeCompare(a.id));
      setDealId(id=>mine.some(d=>d.id===id)?id:mine[0]?.id||'');
      setDeals(mine);
    },()=>{setDeals([]);setError(true)});
  },[uid,reload]);

  useEffect(()=>{
    if(!requested || !deals)return
    const linked=deals.find(d=>d.userId===uid && d.inquiryId===requested.inquiryId)
    missing(!linked)
    if(linked){
      setDealId(linked.id)
      setTab('overview')
    }
  },[requested,deals,uid])

  useEffect(()=>{
    if(!deal||unlinked||deal.stage==='lost')return;
    const owner=becomesOwnerAt(deal.stage);
    return watchPurchase(()=>Promise.all([
      fetchDealEntries(deal.id,uid,false).catch(()=>null),
      fetchProjectUpdates(deal.projectId,owner).catch(()=>null),
      fetchProjectDocuments(deal.projectId,owner).catch(()=>null),
    ]),([e,u,d])=>{
      show({key,entries:e,updates:u?.filter(post=>post.kind!=='offer')??null,docs:d});
    },()=>show({key,entries:null,updates:null,docs:null}));
  },[deal,key,uid,unlinked]);

  const retryButton=<button type="button" className="min-h-11 px-2 underline text-brand" onClick={()=>retry(n=>n+1)}>{t('Повторить','Retry')}</button>;
  const today = todayLocal();
  const pay = useMemo(() => paymentSummary(entries, deal?.agreedPriceUsd, today), [entries, deal?.agreedPriceUsd, today]);
  const snags = handoverProgress(entries);

  if (deals === null) return <p className="text-sm text-muted">{t('Загружаем данные сделки…', 'Loading your purchase…')}</p>;
  if(error)return <div role="alert">{t('Не удалось загрузить сделки.','Could not load purchases.')} {retryButton}</div>
  if (!deal) {
    return (
      <div className="rounded-2xl border border-line bg-white p-6 text-sm text-muted">
        <p className="font-semibold text-ink">{t('Здесь появятся ваши сделки', 'Your purchase will appear here')}</p>
        <p className="mt-1">{t('Оставьте заявку на странице проекта. Мы поможем подобрать жильё. Здесь вы сможете следить за ходом строительства, проверять платежи и смотреть документы.', 'Send an enquiry from a project page. We will line up a unit, and here you will follow payments, construction and documents.')}</p>
      </div>
    );
  }

  const cancellation = deal.stage === 'lost' && 'saleCancelled' in deal && deal.saleCancelled === true;
  const refund = cancellation && 'saleRefundCents' in deal && typeof deal.saleRefundCents === 'number' ? deal.saleRefundCents : 0;
  const stageIdx = buyerStageIndex(deal.stage);
  const owner = becomesOwnerAt(deal.stage);
  const docEntries = sortEntries(entriesOfKind(entries, 'document'), 'newest');
  const tabs: Array<[RoomTab, string]> = [
    ['overview', t('Обзор', 'Overview')],
    ['payments', t('Платежи', 'Payments')],
    ['build', t('Строительство', 'Construction')],
    ['meetings', t('Встречи', 'Meetings')],
    ['documents', t('Документы', 'Documents')],
    ['handover', t('Приёмка', 'Handover')],
  ];
  const card = 'rounded-2xl border border-line bg-white p-5';
  const muted = 'text-xs text-muted';

  return (
    <div className="space-y-5 text-ink">

      {unlinked&&<p role="status">{t('К этой заявке нет доступной сделки. Выберите другую сделку.','No accessible deal for this enquiry. Select another deal.')}</p>}
      {(unlinked||deals.length > 1) && (
        <select className="w-full rounded-lg border border-ink/[0.14] bg-white px-3 py-2 text-sm" value={unlinked?'':dealId} onChange={(e) => { missing(false);show(undefined);setDealId(e.target.value); setTab('overview'); }} aria-label={t('Выбор сделки', 'Choose a deal')}>
          {unlinked&&<option value="" disabled>{t('Выберите сделку','Choose a deal')}</option>}
          {deals.map((d) => (
            <option key={d.id} value={d.id}>{d.projectTitle}{d.unitName ? ` · ${d.unitName}` : ''}{' · '+d.id.slice(-8)}{d.stage === 'lost' ? t(' · расторгнут', ' · cancelled') : ''}</option>
          ))}
        </select>
      )}

      {unlinked?null:cancellation ? <section className={card}>
        <h3 className="font-semibold">{deal.projectTitle} · {t('Договор расторгнут', 'Contract cancelled')}</h3>
        <p>{t('График платежей отменён. По документам поставщика возвращено', 'Instalments cancelled. Supplier records show a refund of')} {(refund / 100).toFixed(2)} USD.</p>
        <p>{t('Если деньги не поступили, свяжитесь с нами.', 'Contact us if you have not received the refund.')}</p>
        <ContactActions topic={{projectCode:deal.projectCode || deal.projectId, projectTitle:deal.projectTitle, unitName:deal.unitName}} compact />
      </section> : <>
      <header className={card}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-sm text-muted">{t('Сделка','Deal')} · {deal.id.slice(-8)}</p>
            <p className="text-lg font-semibold">{deal.projectTitle}{deal.unitName ? ` · ${deal.unitName}` : ''}</p>
            <p className={muted}>
              {deal.agreedPriceUsd ? `${t('Согласованная цена', 'Agreed price')}: ${formatPrice(deal.agreedPriceUsd)}` : `${t('Ваш бюджет', 'Your budget')}: ${formatPrice(deal.budgetUsd)}`}
            </p>
          </div>
          {onOpenProject && (
            <button type="button" className="rounded-lg border border-ink/[0.14] px-3 py-2 text-xs font-semibold" onClick={() => onOpenProject(deal.projectId)}>
              {t('Страница проекта', 'Project page')}
            </button>
          )}
        </div>
        <ol className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7 [overflow-wrap:anywhere]" aria-label={t('Этапы сделки', 'Deal stages')}>
          {BUYER_STAGES.map((s, i) => (
            <li key={s} className="text-center" aria-current={i === stageIdx ? 'step' : undefined}>
              <div className={`mx-auto flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${i < stageIdx ? 'bg-brand text-white' : i === stageIdx ? 'bg-brand text-white ring-4 ring-brand/20' : 'bg-ink/[0.08] text-muted'}`}>
                {i < stageIdx ? <Check className="h-3.5 w-3.5" /> : i + 1}
              </div>
              <p className={`mt-1 text-xs leading-tight ${i === stageIdx ? 'font-semibold' : 'text-muted'}`}>{DEAL_STAGE_LABEL[s][L]}</p>
            </li>
          ))}
        </ol>
        {deal.stage !== 'lost' && <p className="mt-3 text-sm">{BUYER_STAGE_HELP[deal.stage as Exclude<typeof deal.stage, 'lost'>][L]}</p>}
      </header>

      <nav className="flex gap-1 overflow-x-auto rounded-xl bg-ink/[0.04] p-1" role="tablist">
        {tabs.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`whitespace-nowrap rounded-lg px-3.5 py-2 text-xs ${tab === id ? 'bg-brand font-semibold text-white' : 'text-muted'}`}>
            {label}
          </button>
        ))}
      </nav>

      {!data?<p role="status">{t('Загружаем данные сделки…','Loading purchase details…')}</p>:<>
      {(!data.entries||!data.updates||!data.docs)&&<div role="alert" className="rounded-xl bg-amber-50 p-3">
        {t('Не удалось загрузить','Could not load')} · {[!data.entries&&t('операции и платежи','activity and payments'),!data.updates&&t('ход строительства','construction updates'),!data.docs&&t('документы проекта','project documents')].filter(Boolean).join(', ')} {retryButton}
      </div>}
      {tab === 'overview' && (
        <div className="grid gap-4 md:grid-cols-2">
          <section className={card}>
            <h3 className="text-sm font-semibold">{t('Ближайший платёж', 'Next payment')}</h3>
            {!data.entries?<p>{t('Платежи недоступны','Payments unavailable')}</p>:pay.next ? (
              <>
                <p className="mt-2 text-2xl font-bold tabular-nums">{formatPrice(pay.next.amountUsd ?? 0)}</p>
                <p className={muted}>{localizedEntry(pay.next, L).title} · {t('до', 'by')} {pay.next.date}</p>
                {pay.overdue.length > 0 && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">{t('Есть просроченные платежи. Если хотите обсудить перенос срока, напишите нам.', 'You have overdue payments. Message us if you need to move one.')}</p>}
              </>
            ) : (
              <p className={`mt-2 ${muted}`}>{entriesOfKind(entries, 'payment').length ? t('Все платежи по графику внесены.', 'Every scheduled payment is paid.') : t('График платежей появится после подписания договора.', 'The payment schedule appears once the contract is signed.')}</p>
            )}
          </section>
          <section className={card}>
            <h3 className="text-sm font-semibold">{t('Новости строительства', 'Latest construction news')}</h3>
            {data.updates && updates.length === 0 && <p className={`mt-2 ${muted}`}>{t('Новостей пока нет.', 'No news yet.')}</p>}
            <ul className="mt-2 space-y-2">
              {updates.slice(0, 2).map((u) => (
                <li key={u.id} className="text-sm"><span className={muted}>{u.date} · {POST_KIND_LABEL[u.kind][L]}</span><br />{localizedPost(u, L).title}</li>
              ))}
            </ul>
          </section>
          {entriesOfKind(entries, 'note').length > 0 && (
            <section className={`${card} md:col-span-2`}>
              <h3 className="text-sm font-semibold">{t('Сообщения от менеджера', 'Messages from your manager')}</h3>
              <ul className="mt-2 space-y-2">
                {sortEntries(entriesOfKind(entries, 'note'), 'newest').slice(0, 3).map((n) => (
                  <li key={n.id} className="text-sm"><span className={muted}>{n.date}</span><br /><span className="font-medium">{localizedEntry(n, L).title}</span>{localizedEntry(n, L).body && <span className="block text-[#3C434A]">{localizedEntry(n, L).body}</span>}</li>
                ))}
              </ul>
            </section>
          )}
          <section className={`${card} md:col-span-2`}>
            <h3 className="text-sm font-semibold">{t('Нужна помощь?', 'Need help?')}</h3>
            <p className={`mb-3 ${muted}`}>{t('Выберите удобный способ связи. Данные о сделке повторно заполнять не нужно.', 'One tap, no forms: we already know the project and unit.')}</p>
            <ContactActions topic={{ projectCode: deal.projectCode || deal.projectId, projectTitle: deal.projectTitle, unitName: deal.unitName }} compact />
          </section>
        </div>
      )}

      {tab === 'payments' && data.entries && (
        <section className={card}>
          {entriesOfKind(entries, 'payment').length === 0 ? (
            <p className="text-sm text-muted">{t('График платежей появится после подписания договора. Оплачивайте покупку напрямую застройщику. Платформа не принимает эти платежи.', 'The schedule appears once the contract is signed. You pay the developer directly, not through the platform.')}</p>
          ) : (
            <>
              <div className="flex flex-wrap items-end justify-between gap-2">
                <p className="text-2xl font-bold tabular-nums">{pay.paidPct}% <span className="text-sm font-normal text-muted">{t('оплачено', 'paid')}</span></p>
                <p className={muted}>{formatPrice(pay.paidUsd)} {t('из', 'of')} {formatPrice(pay.paidUsd + pay.remainingUsd)}</p>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-ink/[0.08]" role="progressbar" aria-valuenow={pay.paidPct} aria-valuemin={0} aria-valuemax={100}>
                <div className="h-full rounded-full bg-brand" style={{ width: `${pay.paidPct}%` }} />
              </div>
              <ul className="mt-4 divide-y divide-[#14171A]/[0.06]">
                {sortEntries(entriesOfKind(entries, 'payment'), 'soonest').map((p) => {
                  const late = p.status !== 'paid' && p.date < today;
                  return (
                    <li key={p.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                      <div><p className="font-medium">{localizedEntry(p, L).title}</p><p className={muted}>{p.date}</p></div>
                      <div className="text-right">
                        <p className="font-semibold tabular-nums">{formatPrice(p.amountUsd ?? 0)}</p>
                        <p className={`text-xs ${p.status === 'paid' ? 'text-emerald-700' : late ? 'text-amber-700' : 'text-muted'}`}>{late ? t('Просрочен', 'Overdue') : ENTRY_STATUS_LABEL[p.status ?? 'due'][L]}</p>
                      </div>
                    </li>
                  );
                })}
              </ul>
              <p className={`mt-3 ${muted}`}>{t('Менеджер обновит статус платежа, когда застройщик подтвердит его получение.', 'Our manager marks each payment after the developer confirms it.')}</p>
            </>
          )}
        </section>
      )}

      {tab === 'build' && (
        <section className={`${card} space-y-3`}>
          {!owner && <p className="rounded-lg bg-ink/[0.04] px-3 py-2 text-xs text-muted">{t('После подписания договора вам станут доступны отчёты для собственников.', 'Owners-only reports open after the contract is signed.')}</p>}
          {data.updates && updates.length === 0 && <p className="text-sm text-muted">{t('Новостей пока нет.', 'No news yet.')}</p>}
          <ul className="space-y-3">
            {updates.map((u) => {
              const p = localizedPost(u, L);
              return (
                <li key={u.id} className="border-b border-ink/[0.06] pb-3 last:border-0">
                  <p className={muted}>{u.date} · {POST_KIND_LABEL[u.kind][L]}{u.audience === 'owners' ? ` · ${t('для владельцев', 'owners only')}` : ''}</p>
                  <p className="font-medium">{p.title}</p>
                  {p.body && <p className="mt-1 whitespace-pre-line text-sm text-[#3C434A]">{p.body}</p>}
                  {u.attachments?.map((a) => (<a key={a.url} href={a.url} target="_blank" rel="noopener noreferrer" className="mr-3 text-xs font-semibold text-brand underline">{a.name}</a>))}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {tab === 'meetings' && data.entries && (
        <section className={card}>
          {entriesOfKind(entries, 'meeting').length === 0 && <p className="text-sm text-muted">{t('Встреч пока нет. Напишем вам, когда согласуем дату с застройщиком.', 'No meetings yet. We will message you when a date is agreed with the developer.')}</p>}
          <ul className="space-y-3">
            {sortEntries(entriesOfKind(entries, 'meeting'), 'soonest').map((m) => (
              <li key={m.id} className="text-sm">
                <p className="font-medium">{m.date >= today ? '' : `${t('Прошла', 'Past')} · `}{m.date} · {localizedEntry(m, L).title}</p>
                {localizedEntry(m, L).body && <p className="text-[#3C434A]">{localizedEntry(m, L).body}</p>}
                {m.url && <a href={m.url} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-brand underline">{t('Ссылка на встречу', 'Meeting link')}</a>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {tab === 'documents' && (
        <section className={`${card} space-y-4`}>
          <div>
            <h3 className="text-sm font-semibold">{t('Ваши документы', 'Your documents')}</h3>
            {data.entries && docEntries.length === 0 && <p className={`mt-1 ${muted}`}>{t('Договор, чеки и акты появятся здесь.', 'Your contract, receipts and acts will appear here.')}</p>}
            <ul className="mt-2 space-y-1">
              {docEntries.map((d) => (<li key={d.id}><a href={d.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-sm text-brand underline"><FileText className="h-4 w-4" />{localizedEntry(d, L).title} <span className={muted}>{d.date}</span></a></li>))}
            </ul>
          </div>
          <div>
            <h3 className="text-sm font-semibold">{t('Документы проекта', 'Project documents')}</h3>
            {data.docs && projectDocs.length === 0 && <p className={`mt-1 ${muted}`}>{t('Пока нет.', 'None yet.')}</p>}
            <ul className="mt-2 space-y-1">
              {projectDocs.map((d) => (<li key={d.id}><a href={d.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-sm text-brand underline"><FileText className="h-4 w-4" />{d.title} <span className={muted}>{DOC_TYPE_LABEL[d.docType][L]}</span></a></li>))}
            </ul>
          </div>
        </section>
      )}

      {tab === 'handover' && data.entries && (
        <section className={card}>
          {snags.total === 0 ? (
            <p className="text-sm text-muted">{t('Здесь будут замечания по итогам приёмки. Если заметили недочёт, напишите нам. Мы добавим его в список.', 'The snag list appears at handover. If you spot a defect, message us and we will add it.')}</p>
          ) : (
            <>
              <p className="text-sm font-semibold">{t(`Устранено ${snags.done} из ${snags.total}`, `${snags.done} of ${snags.total} fixed`)}</p>
              <ul className="mt-3 space-y-2">
                {sortEntries(entriesOfKind(entries, 'handover'), 'soonest').map((s) => (
                  <li key={s.id} className="flex items-start gap-2 text-sm">
                    <span className={`mt-0.5 flex h-4 w-4 items-center justify-center rounded border ${s.status === 'done' ? 'border-brand bg-brand text-white' : 'border-ink/[0.3]'}`}>{s.status === 'done' && <Check className="h-3 w-3" />}</span>
                    <span className={s.status === 'done' ? 'text-muted line-through' : ''}>{localizedEntry(s, L).title}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          {data.docs&&<RentalOnboarding deal={deal} uid={uid} projectDocs={projectDocs} />}
          <div className="mt-4"><ContactActions topic={{ projectCode: deal.projectCode || deal.projectId, projectTitle: deal.projectTitle, unitName: deal.unitName }} compact /></div>
        </section>
      )}
      </>}
      </>}
    </div>
  );
}
