import { useLanguage } from '../i18n';
import { hasWork, inFollowUp } from '../domain/crmQueue';
import { resortThread } from '../domain/guestThread';
import { CrmShift } from './CrmShift';
import {CrmPartnerQueue} from './CrmPartnerQueue'
import {segment,segments,partnerIdentity,checkPartnerLink,partnerKey,partnerDealId,partnerCapability} from '../domain/partnerQueue'
import {initialProduct,supplierProducts,supplierBrief,type Product} from '../domain/supplierBrief'
import {outcomes,blankHandoff,checkHandoff,expired,handoffLabel,type Handoff} from '../domain/supplierHandoff'
import {portfolioSales} from '../data/managedPortfolio'
import { staySummary } from '../domain/crmRequests';
import { askConfirm } from './ConfirmDialog';
import {ResortRequest} from './ResortRequest'
import {ResortDesk} from './Layantara'
import {authHeaders} from '../services/ledgerClient';
import CrmMarketing from './CrmMarketing';
import { lifecycle, states, tags } from '../domain/crmMarketing';
import CrmReport from './CrmReport';
import { addDaysToIso } from '../utils/pricingCalendar';
import { CrmOrders } from './CrmOrders';
import React, { useState, useEffect } from 'react';
import {
  collection,getDocFromServer,
  doc,
  onSnapshot,
  query,
  where,
  limit,
  orderBy,
} from 'firebase/firestore';
import { db } from '../firebase';
import type {
  PartnerAccount,
  CustomerEnquiry as Case,
  BookingRecord,
  ServiceTicket,
  Invoice,
  CrmLead,
} from '../types';
import { destinationDay } from '../domain/destinationClock';

import {
  initial,
  stages,
  title,
  totals,
  draft,
  type Opportunity,
  type Pipeline,
  type Stage,
} from '../domain/crm';
import { persist } from '../services/crm';
import CrmCases from './CrmCases';

const SalesBoard = React.lazy(() => import('./BusinessTasks').then(m=>({default:m.SalesBoard})));
function SalesAssignment({region,id}:{region:string; id:string; key?:string}) {
  const { t } = useLanguage();
  const [visible, show] = useState(false);
  return <details className={box} onToggle={e=>show(e.currentTarget.open)}>
    <summary className="py-2 cursor-pointer font-medium">{t('Отдел продаж · назначение и срок ответа','Sales team · assignment and reply deadline')}</summary>
    <p>{t('Сотрудник отвечает за переписку. Администратор сделки остаётся в CRM.','The salesperson handles replies. The CRM deal administrator stays the same.')}</p>
    {visible && <React.Suspense fallback={<p>{t('Обновляем…','Updating…')}</p>}><SalesBoard destination={region} supervisor focus={id}/></React.Suspense>}
  </details>;
}

type Contact = {
  rev: number;
  uid: string;
  name: string;
  email: string;
  phone: string;
  roles: string[];
  kind: string;
  company: string;
  tags: string;
  preferences: string;
  contact: string;
};
type Props = {
  entry?: import('./CrmOverview').CrmEntry;
  key?: string;
  actor: string;
  region: string;
  leads: CrmLead[];
  bookings: BookingRecord[];
  tickets: ServiceTicket[];
  invoices: Invoice[];
  ready: boolean;
  ops: boolean;
  rows: Case[];
  open: (id: string) => void;
  showBooking: (id: string) => void;
  profile?: (id: string) => void;
};
const btn =
  'min-h-11 px-3 rounded-ctl text-sm font-medium border border-line bg-white aria-pressed:bg-brand aria-pressed:text-white disabled:opacity-50';
const field =
  'w-full min-w-0 rounded-ctl bg-white border border-line px-3 py-2 min-h-11 mt-1';
const grid = 'grid sm:grid-cols-2 gap-4';
const box = 'rounded-card border border-line p-4 space-y-3 min-w-0 bg-white';
const money = (n: number, c: string) =>
  new Intl.NumberFormat('ru-RU', { style: 'currency', currency: c }).format(
    n / 100,
  );
const roles = [
  'Гость',
  'Собственник',
  'Агент',
  'Поставщик',
  'Туроператор',
  'Покупатель',
  'Застройщик',
  'Сотрудник',
];
const clean = (v: string) => v.toLowerCase().trim();
const phone = (v: string) => v.replace(/\D/g, '');
function LinkContact({source,account,sourceRev,close}:{source:string;account:Contact;sourceRev:number;close:()=>void}){
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  async function submit(){
    if(!(await askConfirm('Перенести сделки и данные контакта в аккаунт '+account.email+' ('+account.uid+')? Отдельная карточка будет удалена. Согласие на рассылки не меняется.')))return;
    setBusy(true);
    try{
      const result=await fetch('/api/crm/link-contact',{method:'POST',headers:{...await authHeaders(),'Content-Type':'application/json'},
        body:JSON.stringify({source,sourceRev,uid:account.uid,targetRev:account.rev})});
      if(!result.ok||!Number.isInteger((await result.json()).count))throw Error();
      close();
    }catch{
      setError('Не удалось подтвердить перенос. Проверьте права, подтверждение почты и расхождения полей. Перечитайте карточки перед повтором.');
      setBusy(false);
    }
  }
  return <div><button type="button" disabled={busy} className={btn} onClick={submit}>Связать с подтверждённым аккаунтом · {account.email}</button>
    {error&&<p role="alert">{error}</p>}</div>
}
const blank = (uid = '', name = '', email = '', tel = ''): Contact => ({
  uid,
  name,
  email,
  phone: tel,
  roles: [],
  kind: 'person',
  company: '',
  tags: '',
  preferences: '',
  contact: '',
  rev: 0,
});
const groupNames = {
  property_question: 'Недвижимость',
  booking_inquiry: 'Бронирование',
  rental_booking: 'Аренда',
  purchase_inquiry: 'Покупка',
  service_enquiry: 'Услуги',
  experience_enquiry: 'Досуг и экскурсии',
  life_situation: 'Жизнь на острове',
  partner_application: 'Партнёрство',
};
function Input({
  label,
  value,
  set,
  max = 120,
  type = 'text',
  required = false,
}: {
  label: string;
  value: string;
  set: (s: string) => void;
  max?: number;
  type?: string;
  required?: boolean;
}) {
  return (
    <label className="block min-w-0">
      {label}
      <input
        className={field}
        type={type}
        required={required}
        value={value}
        maxLength={max}
        onChange={(e) => set(e.target.value)}
      />
    </label>
  );
}
function Editor({
  save,
  close,
  children,
}: {
  save: () => Promise<void>;
  close: () => void;
  children: React.ReactNode;
}) {
  const [busy, wait] = useState(false),
    [error, say] = useState('');
  return (
    <form
      className={box}
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        wait(true);
        say('');
        try {
          await save();
          close();
        } catch (err) {
          const msg = (err as Error).message;
          say(
            msg === 'conflict'
              ? 'Запись уже изменена. Закройте карточку и откройте её снова.'
              : msg.startsWith('Проверьте')
                ? msg
                : 'Не удалось сохранить. Проверьте доступ и соединение.',
          );
        } finally {
          wait(false);
        }
      }}
    >
      <fieldset disabled={busy} className="min-w-0 space-y-4">
        {children}
      </fieldset>
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button className={btn} aria-pressed="true" disabled={busy}>
          {busy ? 'Сохраняем…' : 'Сохранить'}
        </button>
        <button type="button" className={btn} disabled={busy} onClick={close}>
          Отмена
        </button>
      </div>
    </form>
  );
}
function SupplierPreview({row}:{row:Case}){
  const [lang,setLang]=useState<'th'|'en'>('th')
  const [product,setProduct]=useState<Product>(()=>initialProduct(row))
  const [result,setResult]=useState<{text:string;ok:boolean}>()
  const preview=React.useRef<HTMLTextAreaElement>(null)
  const text=supplierBrief(row,product,lang)
  async function copy(){
    try{
      await navigator.clipboard.writeText(text)
      setResult({text,ok:true})
    }catch{
      preview.current?.focus()
      preview.current?.select()
      setResult({text,ok:false})
    }
  }
  return <details className="min-w-0 rounded-card bg-mist p-3 space-y-2">
    <summary className="cursor-pointer py-2 font-semibold">Запросить наличие и нетто-цену · ไทย / EN</summary>
    <p className="text-sm">Проверьте услугу, даты и количество гостей. При отправке уточните объект и время отдельно. Контакты гостя и заметки в текст не входят.</p>
    <div className={grid}>
      <label>Язык запроса<select className={field} value={lang} onChange={e=>{setLang(e.target.value==='th'?'th':'en');setResult(undefined)}}>
        <option value="th">ไทย · Тайский</option><option value="en">English · Английский</option>
      </select></label>
      <label>Что запрашиваем<select className={field} value={product} onChange={e=>{setProduct(e.target.value as Product);setResult(undefined)}}>
        {Object.entries(supplierProducts).map(([k,names])=><option key={k} value={k}>{names[0]}</option>)}
      </select></label>
    </div>
    <textarea ref={preview} readOnly lang={lang} aria-label="Текст для поставщика" className={field+' block w-full text-base leading-relaxed'} rows={9} value={text}/>
    <button type="button" className={btn} onClick={copy}>Скопировать запрос</button>
    <p role="status" className="text-sm">{result?.text===text?(result.ok?'Скопировано. Отправьте вручную и запишите результат контакта.':'Скопируйте выделенный текст вручную.'):'Копирование не отправляет сообщение.'}</p>
  </details>
}
function History({ id, p, team }: { id: string; p: Pipeline; team: Record<string,string> }) {
  const { t } = useLanguage();
  const [rows, set] = useState<
    (Opportunity & { editor: string; updated: { toDate(): Date } })[]
  >([]);
  const [error, fail] = useState(false);
  useEffect(
    () =>
      onSnapshot(
        query(
          collection(db, 'crmOpportunities', id, 'history'),
          orderBy('rev', 'desc'),
          limit(15),
        ),
        (s) => {
          if (!s.metadata.hasPendingWrites)
            set(s.docs.map((d) => d.data() as (typeof rows)[number]));
        },
        () => fail(true),
      ),
    [id],
  );
  return (
    <details>
      <summary className="cursor-pointer">
        Последние изменения · {rows.length}
      </summary>
      {error && 'История недоступна'}
      {rows.map((d) => (
        <p className="border-t py-2" key={d.rev}>
          {d.updated?.toDate().toLocaleString('ru-RU')} · {title(p, d.stage)} ·{' '}
          {money(d.amount, d.currency)} · {d.action} · {d.reason} · Автор{' '}
          {team[d.editor] || d.editor}
          <span className="block">{t('Ответственный','Assigned to')} · {team[d.assigned] || d.assigned || t('Не назначен','Unassigned')} · {d.due || t('Без срока','No deadline')}</span>
          {d.handoff && <span className="block">{handoffLabel(d.handoff,'')} · {d.handoff.details}</span>}
        </p>
      ))}
    </details>
  );
}
export default function CommercialCRM(props: Props) {
  const { t } = useLanguage();
  const tabLabels: Record<string,string> = {
    'Обращения': t('Обращения','Enquiries'), 'Сделки': t('Сделки','Deals'),
    'Передача смены': t('Передача смены','Shift handover'), 'Контакты': t('Контакты','Contacts'),
    'Партнёры': t('Партнёры','Partners'), 'Кампании': t('Кампании','Campaigns')
  };
  const {
    actor,
    region,
    ready,
    open,
    showBooking,
    profile,
    bookings,
    invoices,
    leads,
  } = props;
  const rows = props.rows.filter((r) => r.destinationId === region);
  const direct =
    props.entry && props.entry !== 'Новые' ? props.entry : undefined;
  const [tab, select] = useState(direct ? 'Сделки' : 'Обращения'),
    [q, search] = useState(''),
    [filter, choose] = useState<string>(direct ?? 'Все');
  const [p, config] = useState<Pipeline>(initial),
    [options, edit] = useState<Pipeline | null>(null);
  const [deals, index] = useState<Record<string, Opportunity>>({}),
    [people, directory] = useState<Record<string, Contact>>({});
  const [team, staff] = useState<Record<string, string>>({}),
    [loaded, mark] = useState(0),
    [failed, fail] = useState(false);
  const [deal, setDeal] = useState<{ id: string; data: Opportunity } | null>(
      null,
    ),
    [person, setPerson] = useState<{ id: string; data: Contact } | null>(null);
  const [supplierFilter,setSupplierFilter]=useState('')
  const [ownerFilter,setOwnerFilter]=useState('')
  const [sum, price] = useState('');
  useEffect(() => {
    const error = () => fail(true);
    const done = (n: number, cache: boolean) =>
      mark((old) => (cache ? old & ~n : old | n));
    const opts = { includeMetadataChanges: true };
    const stops = [
      onSnapshot(
        doc(db, 'crmPipelines', region),
        opts,
        (s) => {
          config(
            s.exists() ? { ...initial, ...(s.data() as Pipeline) } : initial,
          );
          done(1, s.metadata.fromCache);
        },
        error,
      ),
      onSnapshot(
        query(
          collection(db, 'crmOpportunities'),
          where('destinationId', '==', region),
        ),
        opts,
        (s) => {
          index(
            Object.fromEntries(
              s.docs.map((d) => [d.id, d.data() as Opportunity]),
            ),
          );
          done(2, s.metadata.fromCache);
        },
        error,
      ),
      onSnapshot(
        collection(db, 'crmClients'),
        opts,
        (s) => {
          directory(
            Object.fromEntries(s.docs.map((d) => [d.id, d.data() as Contact])),
          );
          done(4, s.metadata.fromCache);
        },
        error,
      ),
      onSnapshot(
        collection(db, 'admins'),
        opts,
        (s) => {
          staff(
            Object.fromEntries([
              [actor, 'Я'],
              ...s.docs
                .filter((d) => d.id !== actor && d.get('active') !== false)
                .map((d) => [d.id, d.get('email') || d.id]),
            ]),
          );
          done(8, s.metadata.fromCache);
        },
        error,
      ),
    ];
    return () => stops.forEach((f) => f());
  }, [actor, region]);
  const [partners,setPartners]=useState<PartnerAccount[]>([])
  useEffect(()=>onSnapshot(query(collection(db,'partnerAccounts'),where('destinationId','==',region)),s=>{
    setPartners(s.docs.map(d=>({...d.data(),id:d.id} as PartnerAccount)))
  },()=>setPartners([])),[region,actor])
  const clients = new Map<string, Contact>();
  for (const l of leads)
    if (l.userId)
      clients.set('u_' + l.userId, blank(l.userId, l.name, l.email));
  for (const r of rows)
    if (r.userId) {
      const k = 'u_' + r.userId;
      const old = clients.get(k);
      clients.set(
        k,
        blank(
          r.userId,
          old?.name || r.clientName,
          old?.email || r.clientEmail,
          old?.phone || r.clientPhone,
        ),
      );
    }
  for(const [uid,a] of partnerIdentity(partners,region)){
    const key='u_'+uid
    if(people[key]&&!clients.has(key))clients.set(key,blank(uid,a.contactName,a.email,a.phone))
  }
  for (const [k, c] of Object.entries(people as Record<string, Contact>)) {
    const u = clients.get(k);
    clients.set(
      k,
      u ? { ...c, name: u.name, email: u.email, phone: u.phone } : c,
    );
  }
  const change = (t: string) => {
    select(t);
    setSupplierFilter('');
    setOwnerFilter('');
    choose('Все');
    search('');
    setDeal(null);
    edit(null);
    setPerson(null);
  };
  const close = () => {
    setPerson(null);
    setDeal(null);
    edit(null);
  };
  const contact = (id: string) => {
    change('Контакты');
    setPerson({ id, data: clients.get(id) ?? blank() });
  };
  const [partnerWarning,setPartnerWarning]=useState(false)
  const opportunity = (r: Case) => {
    setPartnerWarning(false)
    if(r.enquiryType==='partner_application'&&!deals[r.id]){
      const partner=partners.find(a=>a.id===r.partnerId&&a.userId===r.userId&&a.destinationId===r.destinationId)
      if(!partner){setPartnerWarning(true);return}
      void partnerDealId(partnerKey(partner)).then(id=>startPartner(id,partner)).catch(()=>setPartnerWarning(true))
      return
    }
    change('Сделки');
    const data = deals[r.id] ?? draft(r, p);
    price(data.amount ? (data.amount / 100).toFixed(2) : '');
    setDeal({ id: r.id, data });
  };
  const today = destinationDay(region);
  const match = (...values: (string | undefined)[]) =>
    values.some((x) => x?.toLowerCase().includes(clean(q)));
  // Manual opportunities project existing contacts into the board only. No synthetic guest messages.
  function manualCase(id: string, d: Opportunity): Case {
    const c = clients.get(d.contactId!);
    return {
      id,
      userId: d.userId,
      destinationId: region,
      subjectTitle: d.subject || 'Новая сделка',
      clientName: c?.name || d.contactId!,
      clientPhone: c?.phone || '',
      clientEmail: c?.email || '',
      message: '',
      status: 'new',
      enquiryType: 'service_enquiry',
      recipientEmail: '',
      recipientWhatsApp: '',
    };
  }
  const enquiryIds = new Set(rows.map(r => r.id));
  const allCases = [
    ...rows,
    ...Object.entries(deals as Record<string, Opportunity>)
      .filter(([id, d]) => d.contactId && !enquiryIds.has(id))
      .map(([id, d]) => manualCase(id, d)),
  ];
  const enquiries = new Map(rows.map((r) => ['u_' + r.userId, r.id]));
  const contactStages = new Map<string, string[]>();
  for (const d of Object.values<Opportunity>(deals)) {
    const key = d.contactId || 'u_' + d.userId;
    const group = contactStages.get(key) ?? [];
    group.push(d.stage);
    contactStages.set(key, group);
  }
  const statusOf = (id: string) =>
    lifecycle(contactStages.get(id) ?? [], enquiries.has(id));
  const found = allCases.filter((r) => {
    const d = deals[r.id];
    return (
      d &&
      (!ownerFilter || d.assigned===ownerFilter) &&
      (!supplierFilter || (d.handoff && (supplierFilter==='expired'?expired(d.handoff,today):d.handoff.outcome===supplierFilter))) &&
      match(
        r.id,
        r.clientName,
        r.subjectTitle,
        r.propertyCode, r.propertyId, r.unitName, r.checkInDate, r.checkOutDate, staySummary(r),
        d.handoff?.supplier ?? "", r.partnerId ?? "", d.source,
        d.action,
        d.reason,
        ...Object.values<string>(d.fields ?? {}),
        team[d.assigned],
      ) &&
      (filter === 'Все' ||
        inFollowUp(d, filter, today) ||
        (filter === 'На неделю' &&
          hasWork(d) &&
          d.due >= today &&
          d.due < addDaysToIso(today, 7)) ||
        (filter === 'Мои' && d.assigned === actor))
    );
  });
  // Keep the full directory for deal linking, marketing and duplicate checks.
  // Limit rendered cards only. The directory itself spans destinations.
  const [visibleContacts, setVisibleContacts] = useState(40);
  useEffect(() => setVisibleContacts(40), [q, filter, region, tab]);
  const reviewTag = 'Проверить совпадение';
  const list = [...clients].filter(
    ([id, c]) =>
      match(
        id,
        c.name,
        c.phone,
        c.email,
        c.tags,
        clients.get(c.company)?.name,
      ) &&
      (filter === 'Все' ||
        (filter === reviewTag && c.tags.split(',').some(tag => tag.trim() === reviewTag)) ||
        c.roles.includes(filter) ||
        statusOf(id) === filter ||
        (filter === 'Компании' && c.kind === 'company')),
  );
  const toolbar = (items: string[]) => (
    <div className={grid}>
      <Input label={tab === 'Контакты' ? 'Имя, телефон, почта или компания' : 'Клиент, сделка, менеджер или поставщик'} type='search' value={q} set={search} />
      <label>
        {tab === 'Контакты' ? 'Тип, роль или статус контакта' : 'Ответственный или срок следующего шага'}
        <select
          className={field}
          value={filter}
          onChange={(e) => choose(e.target.value)}
        >
          {['Все', ...items].map((v) => (
            <option key={v} value={v}>
              {v === 'На неделю' ? 'Срок в ближайшие 7 дней' : v === 'Мои' ? 'Мои сделки' : v}
            </option>
          ))}
        </select>
      </label>
      {(q || filter !== 'Все' || supplierFilter || ownerFilter) && (
        <button type="button" className="min-h-11 text-brand underline" onClick={() => { search(''); choose('Все');setSupplierFilter('');setOwnerFilter(''); }}>
          Сбросить поиск и фильтр
        </button>
      )}
    </div>
  );
  async function startPartner(id:string,a:PartnerAccount){
      const contactId='u_'+a.userId
      const application=await getDocFromServer(doc(db,'partnerAccounts',a.id))
      if(!application.exists()||application.get('userId')!==a.userId||application.get('destinationId')!==region||partnerKey(application.data() as PartnerAccount)!==partnerKey(a)||await partnerDealId(partnerKey(a))!==id)throw Error('Application changed')
      const legacy=deals['enq_'+a.id]
      if(legacy){
        if(legacy.destinationId!==region||legacy.userId!==a.userId)throw Error('Invalid linked deal')
        change('Сделки')
        price(legacy.amount?(legacy.amount/100).toFixed(2):'')
        setDeal({id:'enq_'+a.id,data:legacy})
        return
      }
      const ref=doc(db,'crmOpportunities',id)
      const existing=await getDocFromServer(ref)
      if(!existing.exists()){
        if(application.get('status')!=='pending')throw Error('Application changed')
        if(!people[contactId]){
          try{
            await persist(db,actor,'crmClients',contactId,{...blank(a.userId,a.contactName,a.email,a.phone),roles:[segment(a)==='owner'?'Собственник':a.track==='experience_operator'?'Туроператор':'Поставщик']})
          }catch(err){
            if((await getDocFromServer(doc(db,'crmClients',contactId))).get('uid')!==a.userId)throw err
          }
        }
        const proposed:Opportunity={
          ...draft({userId:a.userId,destinationId:region} as Case,p),
          contactId,assigned:actor,subject:((partnerCapability(a)==='experience_operator'?'Досуг и экскурсии':segments[segment(a)])+' · '+a.companyName).slice(0,140),
          source:'Заявка партнёра',action:'Проверить условия подключения и ответить по заявке',due:today,
        }
        try{await persist(db,actor,'crmOpportunities',id,proposed)}
        catch(err){if(!(err instanceof Error&&err.message==='conflict'))throw err}
      }
      const data=(existing.exists()?existing:await getDocFromServer(ref)).data() as Opportunity
      checkPartnerLink(a,data)
      change('Сделки')
      price(data.amount?(data.amount/100).toFixed(2):'')
      setDeal({id,data})
  }
  const body = () => {
    if(tab==='Партнёры')return loaded!==15||failed?<p>Ожидаем данные CRM</p>:<div className="contents" key={region}><CrmPartnerQueue region={region} today={today} team={team} deals={deals} start={startPartner}/></div>
    if (tab === 'Обращения')
      return (
        <CrmCases
          initialNew={props.entry === 'Новые'}
          rows={rows}
          ready={ready}
          open={open}
          bookingIds={new Set(props.ops ? bookings.map((b) => b.id) : [])}
          showBooking={showBooking}
          deal={loaded === 15 && !failed ? opportunity : undefined}
          saved={deals}
          team={team}
        />
      );
    if (!ready || loaded !== 15 || failed)
      return (
        <p role="status">
          {failed
            ? 'CRM недоступна. Проверьте права и правила Firestore.'
            : 'Сверяем данные с сервером…'}
        </p>
      );
    if (tab === 'Передача смены')
      return <CrmShift rows={allCases} {...{ actor, today, deals, team, open }} edit={opportunity}/>;
    if (tab === 'Кампании')
      return (
        <CrmMarketing
          key={region}
          people={[...clients].map(([id, c]) => ({
            ...c,
            status: statusOf(id),
            caseId: enquiries.get(id) || '',
          }))}
          {...{ roles, actor, region, rows, deals, open }}
        />
      );
    if (options)
      return (
        <Editor
          close={close}
          save={async () => {
            if (
              new Set(options.order.map((k) => clean(options[k].title)))
                .size !== options.order.length
            )
              throw Error('Проверьте названия этапов. Они должны различаться.');
            await persist(db, actor, 'crmPipelines', region, options);
          }}
        >
          <h3 className="text-lg font-semibold">Воронка · {region}</h3>
          <p>
            Изменения действуют для всей команды. Вероятность влияет только на
            прогноз. Выигранные и отклонённые сделки в него не входят.
          </p>
          {options.order.length < 8 && (
            <button
              type="button"
              className={btn}
              onClick={() => {
                const k = (['e', 'f', 'g', 'h'] as const).find(
                  (v) => !options.order.includes(v),
                )!;
                edit({
                  ...options,
                  order: [...options.order, k],
                  [k]: {
                    title: 'Этап ' + (options.order.length + 1),
                    chance: 50,
                  },
                });
              }}
            >
              Добавить этап
            </button>
          )}
          {options.order.map((k, i) => (
            <div key={k} className="flex items-end gap-2 flex-wrap">
              <Input
                label={'Этап ' + (i + 1)}
                required
                max={36}
                value={options[k].title}
                set={(title) =>
                  edit({ ...options, [k]: { ...options[k], title } })
                }
              />
              <label>
                Вероятность, %
                <input
                  required
                  min={0}
                  max={100}
                  type="number"
                  className={field}
                  value={options[k].chance}
                  onChange={(e) =>
                    edit({
                      ...options,
                      [k]: { ...options[k], chance: Number(e.target.value) },
                    })
                  }
                />
              </label>
              <button
                disabled={!i}
                type="button"
                className={btn}
                onClick={() => {
                  const order = options.order.slice();
                  order.splice(i, 1);
                  order.splice(i - 1, 0, k);
                  edit({ ...options, order });
                }}
              >
                Выше
              </button>
            </div>
          ))}
          <h4>Дополнительные поля сделки</h4>
          <p>
            Введите название, чтобы показать поле. При скрытии значения
            сохранятся.
          </p>
          {(['x', 'y', 'z'] as const).map((k, i) => (
            <div key={k}>
              <Input
                label={'Поле ' + (i + 1)}
                value={options.fields?.[k] || ''}
                max={48}
                set={(v) =>
                  edit({ ...options, fields: { ...options.fields, [k]: v } })
                }
              />
            </div>
          ))}
        </Editor>
      );
    if (person) {
      const { id, data: c } = person;
      const patch = (x: Partial<Contact>) =>
        setPerson({ id, data: { ...c, ...x } });
      const related = rows.filter((r) => c.uid && r.userId === c.uid);
      const registered=[...clients.values()].filter(b=>b.uid && clean(c.email) && clean(c.email)===clean(b.email));
      const duplicate = [...clients].find(
        ([k, b]) =>
          k !== id &&
          ((clean(c.email) && clean(c.email) === clean(b.email)) ||
            (phone(c.phone) && phone(c.phone) === phone(b.phone))),
      );
      return (
        <Editor
          close={close}
          save={async () => {
            if (!c.name.trim() || (!c.uid && duplicate))
              throw Error('Проверьте имя и совпадающие контакты.');
            await persist(db, actor, 'crmClients', id, {
              ...c,
              ...(c.uid ? { name: '', phone: '', email: '' } : {}),
              tags: tags(c.tags).join(','),
            });
          }}
        >
          <h3 className="text-lg font-semibold">{c.name || 'Новый контакт'}</h3>
          {c.uid ? (
            <p>
              {c.email} · {c.phone} · ID {c.uid}
            </p>
          ) : (
            <>
              {!c.rev && (
                <label>
                  Тип
                  <select
                    className={field}
                    value={c.kind}
                    onChange={(e) =>
                      patch({ kind: e.target.value, company: '' })
                    }
                  >
                    <option value="person">Человек</option>
                    <option value="company">Компания</option>
                  </select>
                </label>
              )}
              <Input
                label="Имя или название"
                required
                value={c.name}
                max={140}
                set={(name) => patch({ name })}
              />
              <div className={grid}>
                <Input
                  label="Телефон"
                  max={50}
                  type="tel"
                  value={c.phone}
                  set={(phone) => patch({ phone })}
                />
                <Input
                  label="Электронная почта"
                  type="email"
                  max={160}
                  value={c.email}
                  set={(email) => patch({ email })}
                />
              </div>
              {id.startsWith('m_') && c.kind==='person' && c.rev>0 && registered.length===1 &&
                JSON.stringify(c)===JSON.stringify(clients.get(id)) &&
                <LinkContact source={id} account={registered[0]} sourceRev={c.rev} close={close}/>}
              {duplicate && (
                <p role="alert">
                  Совпадение с карточкой «{duplicate[1].name}». Откройте её
                  вместо повторного создания.
                </p>
              )}
            </>
          )}
          {c.kind === 'person' ? (
            <label className="block">
              Компания
              <select
                className={field}
                value={c.company}
                onChange={(e) => patch({ company: e.target.value })}
              >
                <option value="">Нет связи</option>
                {[...clients]
                  .filter(([, v]) => v.kind === 'company')
                  .map(([key, v]) => (
                    <option key={key} value={key}>
                      {v.name}
                    </option>
                  ))}
              </select>
            </label>
          ) : (
            <p>
              Представители ·{' '}
              {[...clients.values()]
                .filter((v) => v.company === id)
                .map((v) => v.name)
                .join(', ') || 'Пока нет'}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {roles.map((v) => (
              <button
                type="button"
                className={btn}
                key={v}
                aria-pressed={c.roles.includes(v)}
                onClick={() =>
                  patch({
                    roles: c.roles.includes(v)
                      ? c.roles.filter((x) => x !== v)
                      : [...c.roles, v],
                  })
                }
              >
                {v}
              </button>
            ))}
          </div>
          <p className="text-xs text-muted">
            Роли описывают отношения с клиентом и не меняют права доступа.
          </p>
          <p className="text-muted">
            Статус в регионе · {statusOf(id)}. Определяется по обращениям и
            сделкам. Роли и метки задаются вручную.
          </p>
          <Input
            label="Метки через запятую"
            value={c.tags}
            set={(tags) => patch({ tags })}
          />
          <Input
            label="Как и когда связаться"
            value={c.contact}
            set={(contact) => patch({ contact })}
          />
          <label className="block">
            Предпочтения и заметки команды
            <textarea
              className={field}
              maxLength={1200}
              value={c.preferences}
              onChange={(e) => patch({ preferences: e.target.value })}
            />
          </label>
          {!!c.rev && (
            <div className="space-y-2">
              <button
                type="button"
                className={btn}
                onClick={() => {
                  const key =
                    'manual_' + doc(collection(db, 'crmOpportunities')).id;
                  change('Сделки');
                  price('');
                  setDeal({
                    id: key,
                    data: {
                      ...draft(
                        { userId: c.uid, destinationId: region } as Case,
                        p,
                      ),
                      assigned: actor,
                      contactId: id,
                      subject: '',
                    },
                  });
                }}
              >
                Новая сделка с контактом
              </button>
              {allCases
                .filter((r) => deals[r.id]?.contactId === id)
                .map((r) => (
                  <button
                    type="button"
                    key={r.id}
                    className={btn + ' block'}
                    onClick={() => opportunity(r)}
                  >
                    {r.subjectTitle} · {title(p, deals[r.id].stage)}
                  </button>
                ))}
            </div>
          )}
          {c.uid && (
            <>
              <h4>Обращения в регионе · {related.length}</h4>
              {related.map((r) => (
                <button
                  type="button"
                  key={r.id}
                  className={btn + ' block'}
                  onClick={() => opportunity(r)}
                >
                  {r.subjectTitle} ·{' '}
                  {deals[r.id] ? title(p, deals[r.id].stage) : 'Без сделки'}
                </button>
              ))}
              {profile && (
                <button
                  type="button"
                  className={btn}
                  onClick={() => profile(c.uid)}
                >
                  Полная история клиента и заказов
                </button>
              )}
            </>
          )}
        </Editor>
      );
    }
    if (deal) {
      const { id, data: d } = deal,
        r = d.contactId
          ? manualCase(id, d)
          : rows.find((x) => x.id === id && x.userId === d.userId);
      if (!r)
        return (
          <button className={btn} onClick={close}>
            Обращение недоступно. Вернуться
          </button>
        );
      const patch = (x: Partial<Opportunity>) =>
        setDeal({ id, data: { ...d, ...x } });

      return (
        <>
        <Editor
          close={close}
          save={async () => {
            if(d.handoff)checkHandoff(d.handoff)
            const value = sum.trim().replace(',', '.');
            if (value && !/^\d{1,10}(\.\d{1,2})?$/.test(value))
              throw Error(
                'Проверьте сумму. Допустимо два знака после запятой.',
              );
            if (d.due && !d.action.trim())
              throw Error('Проверьте следующий шаг. Для даты нужна задача.');
            if (d.stage === 'lost' && !d.reason.trim())
              throw Error('Проверьте причину отказа.');
            await persist(db, actor, 'crmOpportunities', id, {
              ...d,
              amount: Math.round(Number(value) * 100),
              reason: d.stage === 'lost' ? d.reason : '',
            });
          }}
        >
          <p className="text-xs text-muted">
            {d.contactId ? 'Из контактов' : groupNames[r.enquiryType]} · {id}
          </p>
          <ResortRequest row={r} admin t={(ru)=>ru}/>
          {d.contactId ? (
            <Input
              label="Название сделки"
              value={d.subject || ''}
              required
              max={140}
              set={(subject) => patch({ subject })}
            />
          ) : (
            <h3 className="text-xl font-semibold">{r.subjectTitle}</h3>
          )}
          <p>
            {r.clientName} · {r.clientPhone || r.clientEmail}
          </p>
          {!d.contactId&&r.enquiryType==='purchase_inquiry'&&r.buyerBrief&&
            <p className="rounded-card bg-mist p-3">Индивидуальный подбор · {r.buyerBrief.area} · {r.buyerBrief.maxThb?'до '+r.buyerBrief.maxThb.toLocaleString('ru-RU')+' ฿':'Бюджет обсуждается'}. Согласие на связь по этому запросу.</p>}
          {!d.contactId&&r.enquiryType==='purchase_inquiry'&&portfolioSales.filter(u=>u.project===r.propertyId&&u.id===r.propertyCode).map(u=>
            <a key={u.id} href={'/?tab=investments&inv=resale&project='+u.project} className="flex min-h-12 items-center text-brand font-semibold underline">Открыть предложение · {r.unitName} · Leasehold →</a>)}
          {staySummary(r) && <p className="rounded-card bg-mist p-3 font-semibold">{staySummary(r)}</p>}
          <p>{r.message}</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={btn}
              onClick={() => contact(d.contactId || 'u_' + r.userId)}
            >
              Карточка клиента
            </button>
            {!d.contactId && (
              <button type="button" className={btn} onClick={() => open(id)}>
                Переписка по заявке
              </button>
            )}
          </div>
          <div className={grid}>
            <label>
              Этап сделки
              <select
                className={field}
                value={d.stage}
                onChange={(e) => patch({ stage: e.target.value as Stage })}
              >
                {stages(p).map((k) => (
                  <option value={k} key={k}>
                    {title(p, k)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t('Администратор сделки','Deal administrator')}
              <select
                className={field}
                disabled={resortThread(r)}
                value={d.assigned}
                onChange={(e) => patch({ assigned: e.target.value })}
              >
                <option value="">Не назначен</option>
                {d.assigned && !team[d.assigned] && <option disabled value={d.assigned}>{t('Проверить доступ','Check access')} · {d.assigned}</option>}
                {Object.entries(team).map(([uid, name]) => (
                  <option key={uid} value={uid}>
                    {name}
                  </option>
                ))}
              </select>
              {resortThread(r) && <span>{t('Для смены ответственного за бронь откройте «Передача смены».','Open Shift handover to change the reservation manager.')}</span>}
            </label>
            <Input label="Сумма предложения" value={sum} set={price} />
            <label>
              Валюта
              <select
                className={field}
                value={d.currency}
                onChange={(e) =>
                  patch({ currency: e.target.value as 'USD' | 'THB' })
                }
              >
                <option>THB</option>
                <option>USD</option>
              </select>
            </label>
            <Input
              label="Канал или партнёр"
              max={100}
              value={d.source}
              set={(source) => patch({ source })}
            />
            {d.stage === 'lost' ? (
              <Input
                label="Причина отказа"
                required
                max={240}
                value={d.reason}
                set={(reason) => patch({ reason })}
              />
            ) : (
              <>
                <Input
                  label="Следующий шаг"
                  max={240}
                  value={d.action}
                  set={(action) => patch({ action })}
                />
                <div className="flex items-end gap-2 flex-wrap">
                  <button
                    type="button"
                    className={btn}
                    onClick={() =>
                      patch({
                        action: d.action || 'Связаться с клиентом',
                        due: addDaysToIso(today, 1),
                        assigned: d.assigned || actor,
                      })
                    }
                  >
                    Связаться завтра
                  </button>
                  <button
                    type="button"
                    className={btn}
                    disabled={!d.action && !d.due}
                    onClick={() => patch({ action: '', due: '' })}
                  >
                    Завершить шаг
                  </button>
                </div>
                <Input
                  label="Срок"
                  type="date"
                  value={d.due}
                  set={(due) => patch({ due })}
                />
              </>
            )}
          </div>
          <fieldset className="rounded-card border p-3 space-y-2">
            <legend>Контакт с поставщиком</legend>
            {!d.contactId && !r.buyerBrief && r.enquiryType!=='life_situation' && r.enquiryType!=='partner_application' && <div key={id}><SupplierPreview row={r}/></div>}
            <p className="text-xs">Внутренняя запись. Бронирование и ответ гостю оформляются отдельно.</p>
            {!d.handoff ? <button type="button" className={btn} onClick={()=>patch({handoff:{...blankHandoff,supplier:r.partnerId||''}})}>Записать контакт</button> : <>
              <Input label="Поставщик или его ID" required max={120} value={d.handoff.supplier} set={supplier=>patch({handoff:{...d.handoff!,supplier}})}/>
              <label>Результат<select className={field} value={d.handoff.outcome} onChange={e=>patch({handoff:{...d.handoff!,outcome:e.target.value as Handoff['outcome']}})}>
                {Object.entries(outcomes).map(([id,name])=><option key={id} value={id}>{name}</option>)}
              </select></label>
              <Input label="Канал связи, условия или причина отказа" required max={500} value={d.handoff.details} set={details=>patch({handoff:{...d.handoff!,details}})}/>
              <Input label="Действует по (включительно)" type="date" value={d.handoff.expires} set={expires=>patch({handoff:{...d.handoff!,expires}})}/>
              {expired(d.handoff,today)&&<p role="alert">Срок истёк. Повторно уточните условия.</p>}
            </>}
          </fieldset>
          <label className="block">
            Заметки команды
            <textarea
              className={field}
              value={d.note}
              maxLength={1600}
              onChange={(e) => patch({ note: e.target.value })}
            />
          </label>
          {(['x', 'y', 'z'] as const).map((k) =>
            p.fields?.[k]?.trim() ? (
              <div key={k}>
                <Input
                  label={p.fields[k]!}
                  max={160}
                  value={d.fields?.[k] || ''}
                  set={(v) => patch({ fields: { ...d.fields, [k]: v } })}
                />
              </div>
            ) : null,
          )}
          <div className="bg-mist rounded-card p-3 space-y-2">
            <p>Этап сделки не меняет бронь и оплату.</p>
            {!d.rev ? (
              'Сохраните сделку, чтобы связать заказы.'
            ) : !d.userId ? (
              'Для связи с заказами нужен зарегистрированный клиент.'
            ) : !props.ops ? (
              'Ждём данные заказов.'
            ) : (
              <CrmOrders
                id={id}
                region={region}
                uid={d.userId}
                actor={actor}
                suggested={r.relatedBookingId}
                bookings={bookings}
                tickets={props.tickets}
                invoices={invoices}
                showBooking={showBooking}
              />
            )}
          </div>
          {d.rev > 0 && <History id={id} p={p} team={team} />}
        </Editor>
        {!d.contactId && r.status!=='closed' && !['life_situation','partner_application'].includes(r.enquiryType) &&
          <SalesAssignment key={id} id={id} region={region}/>}
        </>
      );
    }
    if (tab === 'Контакты')
      return (
        <>
          <button
            className={btn}
            onClick={() => contact('m_' + doc(collection(db, 'crmClients')).id)}
          >
            Добавить контакт
          </button>
          {region==='phuket'&&<ResortDesk open={contact}/>}
          {toolbar([reviewTag, 'Компании', ...roles, ...states])}
          <p role="status">Контакты всех направлений · {Math.min(visibleContacts,list.length)} из {list.length}</p>
          <div className={grid}>
            {list.slice(0,visibleContacts).map(([id, c]) => (
              <button
                key={id}
                className={box + ' text-left'}
                onClick={() => contact(id)}
              >
                <strong>{c.name || c.uid}</strong>
                <p className="text-brand">{statusOf(id)}</p>
                <p>
                  {tags(c.tags)
                    .map((t) => '#' + t)
                    .join(' ')}
                </p>
                <p>
                  {c.kind === 'company'
                    ? 'Компания'
                    : clients.get(c.company)?.name}{' '}
                  {c.roles.join(' · ')}
                </p>
                <p className="text-muted">{c.phone || c.email}</p>
              </button>
            ))}
          </div>
          {list.length>visibleContacts && <button type="button" className={btn} onClick={()=>setVisibleContacts(n=>n+40)}>Показать ещё контакты</button>}
          {!list.length && <p>Нет контактов по выбранным условиям.</p>}
        </>
      );
    return (
      <>
        <div className="flex justify-between gap-2 flex-wrap">
          <h3 className="font-semibold text-lg">Сделки · {found.length}</h3>
          <button className={btn} onClick={() => edit(p)}>
            Настроить воронку
          </button>
        </div>
        <div className="flex gap-2 flex-wrap">
          {[
            ['Выиграно', 'won'],
            ['Отказ', 'lost'],
          ].map(([name, stage]) => (
            <span className="rounded-card bg-mist p-3" key={stage}>
              {name} · {found.filter((r) => deals[r.id].stage === stage).length}
            </span>
          ))}
          <span className="rounded-card bg-mist p-3">
            Без следующего шага ·{' '}
            {
              found.filter(
                (r) => inFollowUp(deals[r.id], 'Без следующего шага', today),
              ).length
            }
          </span>
        </div>
        {toolbar([
          'Мои',
          'Без менеджера',
          'На сегодня',
          'На неделю',
          'Просрочены',
          'Без следующего шага',
          'Шаг без срока',
          'Истёк срок поставщика',
        ])}
        <div className={grid}>
          <label>Менеджер<select className={field} value={ownerFilter} onChange={e=>setOwnerFilter(e.target.value)}>
            <option value="">Все менеджеры</option>
            {Object.entries(team).map(([uid,name])=><option key={uid} value={uid}>{name}</option>)}
          </select></label>
          <label>Ответ поставщика<select className={field} value={supplierFilter} onChange={e=>setSupplierFilter(e.target.value)}>
            <option value="">Все сделки</option>
            {Object.entries(outcomes).map(([id,name])=><option key={id} value={id}>{name}</option>)}
            <option value="expired">Срок истёк</option>
          </select></label>
        </div>
        <CrmReport p={p} team={team} items={found.map((r) => deals[r.id])} />
        <div className={grid}>
          {['THB', 'USD'].map((c) => {
            const v = totals(
              found.map((r) => deals[r.id]),
              p,
              c,
            );
            return (
              <div key={c} className="bg-mist rounded-card p-4">
                В работе · {money(v.pipeline, c)}
                <p className="font-semibold">
                  Прогноз · {money(v.forecast, c)}
                </p>
              </div>
            );
          })}
        </div>
        {!found.length ? (
          <p>
            Сделок по этим условиям нет. Откройте обращение и выберите «Создать
            сделку».
          </p>
        ) : (
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {stages(p).map((k) => {
              const items = found.filter((r) => deals[r.id].stage === k);
              return (
                <section key={k} className="bg-mist p-3 rounded-card space-y-3">
                  <h3 className="font-semibold">
                    {title(p, k)} · {items.length}
                  </h3>
                  {items.map((r) => {
                    const d = deals[r.id];
                    return (
                      <button
                        className={box + ' w-full text-left'}
                        key={r.id}
                        onClick={() => opportunity(r)}
                      >
                        <strong>{r.subjectTitle}</strong>
                        {!d.contactId&&r.enquiryType==='purchase_inquiry'&&r.buyerBrief&&
            <p className="rounded-card bg-mist p-3">Индивидуальный подбор · {r.buyerBrief.area} · {r.buyerBrief.maxThb?'до '+r.buyerBrief.maxThb.toLocaleString('ru-RU')+' ฿':'Бюджет обсуждается'}. Согласие на связь по этому запросу.</p>}
          {!d.contactId&&r.enquiryType==='purchase_inquiry'&&portfolioSales.filter(u=>u.project===r.propertyId&&u.id===r.propertyCode).map(u=>
            <a key={u.id} href={'/?tab=investments&inv=resale&project='+u.project} className="flex min-h-12 items-center text-brand font-semibold underline">Открыть предложение · {r.unitName} · Leasehold →</a>)}
          {staySummary(r) && <p className="text-sm">{staySummary(r)}</p>}
                        <p>
                          {r.clientName} · {money(d.amount, d.currency)}
                        </p>
                        <p>{team[d.assigned] || 'Без менеджера'}</p>
                        {d.handoff&&<p className="break-words">{handoffLabel(d.handoff,today)}</p>}
                        {hasWork(d) && (
                          <p
                            className={
                              d.due && d.due < today ? 'text-danger' : ''
                            }
                          >
                            {d.due && d.due < today ? 'Просрочено · ' : ''}
                            {d.due} {d.action}
                          </p>
                        )}
                      </button>
                    );
                  })}
                </section>
              );
            })}
          </div>
        )}
      </>
    );
  };
  return (
    <section data-desk className="space-y-4 text-sm [overflow-wrap:anywhere]">
      <nav aria-label="CRM" className="flex flex-wrap gap-2">
        {['Обращения', 'Сделки', 'Передача смены', 'Контакты', 'Партнёры', 'Кампании'].map((v) => (
          <button
            key={v}
            className={btn}
            aria-pressed={tab === v}
            onClick={() => change(v)}
          >
            {tabLabels[v]}
          </button>
        ))}
      </nav>
      {failed && (
        <p role="alert">Данные сделок не загружены. Проверьте доступ к CRM.</p>
      )}
      {partnerWarning&&tab==='Обращения'&&<p role="alert">Сделка не открыта. Проверьте статус анкеты в разделе «Партнёры» и обновите данные.</p>}
      {body()}
    </section>
  );
}
