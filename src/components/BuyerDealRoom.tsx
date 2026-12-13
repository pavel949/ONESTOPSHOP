import { useCallback, useEffect, useMemo, useState } from 'react';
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
export default function BuyerDealRoom({ onOpenProject }: { onOpenProject?: (projectId: string) => void }) {
  const { t, lang } = useLanguage();
  const L = lang === 'ru' ? 'ru' : 'en';
  const { formatPrice } = useCurrency();
  const uid = auth.currentUser?.uid ?? '';
  const [deals, setDeals] = useState<Deal[] | null>(null);
  const [dealId, setDealId] = useState('');
  const [entries, setEntries] = useState<DealEntry[]>([]);
  const [updates, setUpdates] = useState<ProjectUpdate[]>([]);
  const [projectDocs, setProjectDocs] = useState<DocumentRecord[]>([]);
  const [tab, setTab] = useState<RoomTab>('overview');
  const [error, setError] = useState('');

  const deal = deals?.find((d) => d.id === dealId);

  useEffect(() => {
    if (!uid) return setDeals([]);
    fetchDeals(uid, false)
      .then((all) => {
        const mine = all.filter((d) => d.stage !== 'lost' || ('saleCancelled' in d && d.saleCancelled === true)).sort((a, b) => Number(a.stage === 'lost') - Number(b.stage === 'lost') || b.id.localeCompare(a.id));
        setDeals(mine);
        if (mine[0]) setDealId(mine[0].id);
      })
      .catch(() => {
        setDeals([]);
        setError(t('Не удалось загрузить сделки. Обновите страницу.', 'Could not load your deals. Please refresh.'));
      });
  }, [uid]); // eslint-disable-line react-hooks/exhaustive-deps

  const load = useCallback(async (d: Deal) => {
    setError('');
    const owner = becomesOwnerAt(d.stage);
    const [e, u, docs] = await Promise.all([
      fetchDealEntries(d.id, uid, false).catch(() => [] as DealEntry[]),
      fetchProjectUpdates(d.projectId, owner).catch(() => [] as ProjectUpdate[]),
      fetchProjectDocuments(d.projectId, owner).catch(() => [] as DocumentRecord[]),
    ]);
    setEntries(e);
    setUpdates(u.filter((x) => x.kind !== 'offer'));
    setProjectDocs(docs);
  }, [uid]);

  useEffect(() => {
    if (deal) void load(deal);
  }, [deal?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const today = todayLocal();
  const pay = useMemo(() => paymentSummary(entries, deal?.agreedPriceUsd, today), [entries, deal?.agreedPriceUsd, today]);
  const snags = handoverProgress(entries);

  if (deals === null) return <p className="text-sm text-[#5E666E]">{t('Загружаем данные сделки…', 'Loading your purchase…')}</p>;
  if (!deal) {
    return (
      <div className="rounded-2xl border border-[#14171A]/[0.08] bg-white p-6 text-sm text-[#5E666E]">
        <p className="font-semibold text-[#14171A]">{t('Здесь появятся ваши сделки', 'Your purchase will appear here')}</p>
        <p className="mt-1">{t('Оставьте заявку на странице проекта. Мы поможем подобрать жильё. Здесь вы сможете следить за ходом строительства, проверять платежи и смотреть документы.', 'Send an enquiry from a project page. We will line up a unit, and here you will follow payments, construction and documents.')}</p>
        {error && <p className="mt-2 text-red-700">{error}</p>}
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
  const card = 'rounded-2xl border border-[#14171A]/[0.08] bg-white p-5';
  const muted = 'text-xs text-[#5E666E]';

  return (
    <div className="space-y-5 text-[#14171A]">
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      {deals.length > 1 && (
        <select className="w-full rounded-lg border border-[#14171A]/[0.14] bg-white px-3 py-2 text-sm" value={dealId} onChange={(e) => { setDealId(e.target.value); setTab('overview'); }} aria-label={t('Выбор сделки', 'Choose a deal')}>
          {deals.map((d) => (
            <option key={d.id} value={d.id}>{d.projectTitle}{d.unitName ? ` · ${d.unitName}` : ''}{d.stage === 'lost' ? t(' · расторгнут', ' · cancelled') : ''}</option>
          ))}
        </select>
      )}

      {cancellation ? <section className={card}>
        <h3 className="font-semibold">{deal.projectTitle} · {t('Договор расторгнут', 'Contract cancelled')}</h3>
        <p>{t('График платежей отменён. По документам поставщика возвращено', 'Instalments cancelled. Supplier records show a refund of')} {(refund / 100).toFixed(2)} USD.</p>
        <p>{t('Если деньги не поступили, свяжитесь с нами.', 'Contact us if you have not received the refund.')}</p>
        <ContactActions topic={{projectCode:deal.projectCode || deal.projectId, projectTitle:deal.projectTitle, unitName:deal.unitName}} compact />
      </section> : <>
      <header className={card}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-lg font-semibold">{deal.projectTitle}{deal.unitName ? ` · ${deal.unitName}` : ''}</p>
            <p className={muted}>
              {deal.agreedPriceUsd ? `${t('Согласованная цена', 'Agreed price')}: ${formatPrice(deal.agreedPriceUsd)}` : `${t('Ваш бюджет', 'Your budget')}: ${formatPrice(deal.budgetUsd)}`}
            </p>
          </div>
          {onOpenProject && (
            <button type="button" className="rounded-lg border border-[#14171A]/[0.14] px-3 py-2 text-xs font-semibold" onClick={() => onOpenProject(deal.projectId)}>
              {t('Страница проекта', 'Project page')}
            </button>
          )}
        </div>
        <ol className="mt-4 grid grid-cols-7 gap-1" aria-label={t('Этапы сделки', 'Deal stages')}>
          {BUYER_STAGES.map((s, i) => (
            <li key={s} className="text-center" aria-current={i === stageIdx ? 'step' : undefined}>
              <div className={`mx-auto flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold ${i < stageIdx ? 'bg-[#0F4C4C] text-white' : i === stageIdx ? 'bg-[#0F4C4C] text-white ring-4 ring-[#0F4C4C]/20' : 'bg-[#14171A]/[0.08] text-[#5E666E]'}`}>
                {i < stageIdx ? <Check className="h-3.5 w-3.5" /> : i + 1}
              </div>
              <p className={`mt-1 text-[10px] leading-tight ${i === stageIdx ? 'font-semibold' : 'text-[#5E666E]'}`}>{DEAL_STAGE_LABEL[s][L]}</p>
            </li>
          ))}
        </ol>
        {deal.stage !== 'lost' && <p className="mt-3 text-sm">{BUYER_STAGE_HELP[deal.stage as Exclude<typeof deal.stage, 'lost'>][L]}</p>}
      </header>

      <nav className="flex gap-1 overflow-x-auto rounded-xl bg-[#14171A]/[0.04] p-1" role="tablist">
        {tabs.map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`whitespace-nowrap rounded-lg px-3.5 py-2 text-xs ${tab === id ? 'bg-[#0F4C4C] font-semibold text-white' : 'text-[#5E666E]'}`}>
            {label}
          </button>
        ))}
      </nav>

      {tab === 'overview' && (
        <div className="grid gap-4 md:grid-cols-2">
          <section className={card}>
            <h3 className="text-sm font-semibold">{t('Ближайший платёж', 'Next payment')}</h3>
            {pay.next ? (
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
            {updates.length === 0 && <p className={`mt-2 ${muted}`}>{t('Новостей пока нет.', 'No news yet.')}</p>}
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

      {tab === 'payments' && (
        <section className={card}>
          {entriesOfKind(entries, 'payment').length === 0 ? (
            <p className="text-sm text-[#5E666E]">{t('График платежей появится после подписания договора. Оплачивайте покупку напрямую застройщику. Платформа не принимает эти платежи.', 'The schedule appears once the contract is signed. You pay the developer directly, not through the platform.')}</p>
          ) : (
            <>
              <div className="flex flex-wrap items-end justify-between gap-2">
                <p className="text-2xl font-bold tabular-nums">{pay.paidPct}% <span className="text-sm font-normal text-[#5E666E]">{t('оплачено', 'paid')}</span></p>
                <p className={muted}>{formatPrice(pay.paidUsd)} {t('из', 'of')} {formatPrice(pay.paidUsd + pay.remainingUsd)}</p>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#14171A]/[0.08]" role="progressbar" aria-valuenow={pay.paidPct} aria-valuemin={0} aria-valuemax={100}>
                <div className="h-full rounded-full bg-[#0F4C4C]" style={{ width: `${pay.paidPct}%` }} />
              </div>
              <ul className="mt-4 divide-y divide-[#14171A]/[0.06]">
                {sortEntries(entriesOfKind(entries, 'payment'), 'soonest').map((p) => {
                  const late = p.status !== 'paid' && p.date < today;
                  return (
                    <li key={p.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                      <div><p className="font-medium">{localizedEntry(p, L).title}</p><p className={muted}>{p.date}</p></div>
                      <div className="text-right">
                        <p className="font-semibold tabular-nums">{formatPrice(p.amountUsd ?? 0)}</p>
                        <p className={`text-xs ${p.status === 'paid' ? 'text-emerald-700' : late ? 'text-amber-700' : 'text-[#5E666E]'}`}>{late ? t('Просрочен', 'Overdue') : ENTRY_STATUS_LABEL[p.status ?? 'due'][L]}</p>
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
          {!owner && <p className="rounded-lg bg-[#14171A]/[0.04] px-3 py-2 text-xs text-[#5E666E]">{t('После подписания договора вам станут доступны отчёты для собственников.', 'Owners-only reports open after the contract is signed.')}</p>}
          {updates.length === 0 && <p className="text-sm text-[#5E666E]">{t('Новостей пока нет.', 'No news yet.')}</p>}
          <ul className="space-y-3">
            {updates.map((u) => {
              const p = localizedPost(u, L);
              return (
                <li key={u.id} className="border-b border-[#14171A]/[0.06] pb-3 last:border-0">
                  <p className={muted}>{u.date} · {POST_KIND_LABEL[u.kind][L]}{u.audience === 'owners' ? ` · ${t('для владельцев', 'owners only')}` : ''}</p>
                  <p className="font-medium">{p.title}</p>
                  {p.body && <p className="mt-1 whitespace-pre-line text-sm text-[#3C434A]">{p.body}</p>}
                  {u.attachments?.map((a) => (<a key={a.url} href={a.url} target="_blank" rel="noopener noreferrer" className="mr-3 text-xs font-semibold text-[#0F4C4C] underline">{a.name}</a>))}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {tab === 'meetings' && (
        <section className={card}>
          {entriesOfKind(entries, 'meeting').length === 0 && <p className="text-sm text-[#5E666E]">{t('Встреч пока нет. Напишем вам, когда согласуем дату с застройщиком.', 'No meetings yet. We will message you when a date is agreed with the developer.')}</p>}
          <ul className="space-y-3">
            {sortEntries(entriesOfKind(entries, 'meeting'), 'soonest').map((m) => (
              <li key={m.id} className="text-sm">
                <p className="font-medium">{m.date >= today ? '' : `${t('Прошла', 'Past')} · `}{m.date} · {localizedEntry(m, L).title}</p>
                {localizedEntry(m, L).body && <p className="text-[#3C434A]">{localizedEntry(m, L).body}</p>}
                {m.url && <a href={m.url} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-[#0F4C4C] underline">{t('Ссылка на встречу', 'Meeting link')}</a>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {tab === 'documents' && (
        <section className={`${card} space-y-4`}>
          <div>
            <h3 className="text-sm font-semibold">{t('Ваши документы', 'Your documents')}</h3>
            {docEntries.length === 0 && <p className={`mt-1 ${muted}`}>{t('Договор, чеки и акты появятся здесь.', 'Your contract, receipts and acts will appear here.')}</p>}
            <ul className="mt-2 space-y-1">
              {docEntries.map((d) => (<li key={d.id}><a href={d.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-sm text-[#0F4C4C] underline"><FileText className="h-4 w-4" />{localizedEntry(d, L).title} <span className={muted}>{d.date}</span></a></li>))}
            </ul>
          </div>
          <div>
            <h3 className="text-sm font-semibold">{t('Документы проекта', 'Project documents')}</h3>
            {projectDocs.length === 0 && <p className={`mt-1 ${muted}`}>{t('Пока нет.', 'None yet.')}</p>}
            <ul className="mt-2 space-y-1">
              {projectDocs.map((d) => (<li key={d.id}><a href={d.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-sm text-[#0F4C4C] underline"><FileText className="h-4 w-4" />{d.title} <span className={muted}>{DOC_TYPE_LABEL[d.docType][L]}</span></a></li>))}
            </ul>
          </div>
        </section>
      )}

      {tab === 'handover' && (
        <section className={card}>
          {snags.total === 0 ? (
            <p className="text-sm text-[#5E666E]">{t('Здесь будут замечания по итогам приёмки. Если заметили недочёт, напишите нам. Мы добавим его в список.', 'The snag list appears at handover. If you spot a defect, message us and we will add it.')}</p>
          ) : (
            <>
              <p className="text-sm font-semibold">{t(`Устранено ${snags.done} из ${snags.total}`, `${snags.done} of ${snags.total} fixed`)}</p>
              <ul className="mt-3 space-y-2">
                {sortEntries(entriesOfKind(entries, 'handover'), 'soonest').map((s) => (
                  <li key={s.id} className="flex items-start gap-2 text-sm">
                    <span className={`mt-0.5 flex h-4 w-4 items-center justify-center rounded border ${s.status === 'done' ? 'border-[#0F4C4C] bg-[#0F4C4C] text-white' : 'border-[#14171A]/[0.3]'}`}>{s.status === 'done' && <Check className="h-3 w-3" />}</span>
                    <span className={s.status === 'done' ? 'text-[#5E666E] line-through' : ''}>{localizedEntry(s, L).title}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          <RentalOnboarding deal={deal} uid={uid} projectDocs={projectDocs} />
          <div className="mt-4"><ContactActions topic={{ projectCode: deal.projectCode || deal.projectId, projectTitle: deal.projectTitle, unitName: deal.unitName }} compact /></div>
        </section>
      )}
      </>}
    </div>
  );
}
