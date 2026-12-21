import { askConfirm } from './ConfirmDialog';
import {LocalTranslation} from './LocalTranslation';
import { useState, useRef, useEffect } from 'react';
import { authHeaders } from '../services/ledgerClient';
import { useLanguage } from '../i18n';
import {
  allowed,
  overdue,
  actions,
  issues,
  outcomes,
  stages,
  type CaseRow,
  type Action,
} from '../domain/resolution';
import type { BookingRecord, ServiceTicket, ServiceProvider } from '../types';
type Props = {
  uid: string | null;
  admin: boolean;
  destination: string;
  bookings: BookingRecord[];
  tickets: ServiceTicket[];
  providers: ServiceProvider[];
  login: () => void;
  specialists: (query: string) => void;
};
type Start = { source: string; id: string };
type Entry = {
  id: string;
  time: number;
  nextUpdateAt?: number;
  by: string;
  action: Action | 'create';
  text: string;
  amount: string;
  currency: string;
  attachment: boolean;
};
async function api(input: object) {
  const r = await fetch('/api/resolution', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(await authHeaders()) },
    body: JSON.stringify(input),
  });
  if (!r.ok) throw Error(String(r.status));
  return r.json();
}
export default function Resolution(p: Props) {
  const [start, show] = useState<Start>();
  useEffect(() => {
    const open = (e: Event) => show((e as CustomEvent<Start>).detail);
    window.addEventListener('open-resolution', open);
    return () => window.removeEventListener('open-resolution', open);
  }, []);
  return start ? (
    <div key={JSON.stringify([p.uid, p.destination, start])}>
      <Panel {...p} start={start} close={() => show(undefined)} />
    </div>
  ) : null;
}
function Panel({
  uid,
  admin,
  destination,
  bookings,
  tickets,
  providers,
  login,
  specialists,
  start,
  close,
}: Props & { start: Start; close: () => void }) {
  const { locale, t } = useLanguage();
  const l = (v: string[]) => t(v[0],v[1]);
  const dialog = useRef<HTMLDialogElement>(null);
  const [rows, list] = useState<CaseRow[]>([]),
    [detail, set] = useState<{ row: CaseRow; events: Entry[] }>();
  const [source, pick] = useState(start.source),
    [issue, choose] = useState<CaseRow['issue']>(
      start.source.startsWith('serviceTickets:') ? 'service' : 'housing',
    );
  const [outcome, want] = useState<CaseRow['outcome']>('help'),
    [privateOnly, protect] = useState(false);
  const [id, select] = useState(start.id),
    [creating, create] = useState(!!start.source);
  const [error, report] = useState(''),
    [busy, lock] = useState(false),
    [file, image] = useState(''),
    [photo, view] = useState('');
  const [action, act] = useState<Action>('message'),
    [filter, search] = useState('');
  const [text, write] = useState(''),
    [amount, price] = useState(''),
    [currency, money] = useState('THB');
  const [requestId, renew] = useState(() => crypto.randomUUID());
  const c = detail?.row;
  const topic = c?.issue ?? issue;
  const advice = issues[topic];
  const links = [
    ...bookings
      .filter(
        (b) =>
          b.destinationId === destination &&
          (b.userId === uid || b.stayOwnerId === uid),
      )
      .map((b) => ['bookings:' + b.id, b.stayTitle + ' · ' + b.checkInDate]),
    ...tickets
      .filter(
        (b) =>
          b.destinationId === destination &&
          (b.userId === uid || b.providerOwnerId === uid),
      )
      .map((b) => [
        'serviceTickets:' + b.id,
        b.providerName + ' · ' + b.dateScheduled,
      ]),
  ];
  const staff = !!(admin && c && !c.members.includes(uid!));
  const [hours,setHours] = useState('');
  const [clock,tick] = useState(Date.now);
  useEffect(()=>{
    const timer = window.setInterval(()=>tick(Date.now()),60000);
    return ()=>window.clearInterval(timer);
  },[]);
  const [queue, setQueue] = useState('all');
  const matching = rows
    .filter((r) => {
      if (queue === 'overdue' && !overdue(r,clock)) return false;
      if (queue === 'mine' && r.assigned !== uid) return false;
      if (
        queue === 'unassigned' &&
        (!r.mediated || r.assigned || ['done', 'closed'].includes(r.stage))
      )
        return false;
      return [
        r.title,
        r.destination,
        r.id,
        r.source,
        r.creator,
        l(issues[r.issue]),
        l(stages[r.stage]),
        r.assigned,
      ]
        .join(' ')
        .toLowerCase()
        .includes(filter.trim().toLowerCase());
    })
    .sort((a, b) => b.updated - a.updated);
  const mayLeave = async () =>
    (!text && !amount && !file && !hours) ||
    (await askConfirm(
      t('Выйти без сохранения введённых данных?', 'Discard unsent changes?'),
    ));
  const experts = providers
    .filter(
      (p) =>
        p.destinationId === (c?.destination || destination) &&
        p.category === 'legal' &&
        p.approvalStatus === 'approved' &&
        !c?.members.includes(p.ownerId) &&
        p.ownerId !== uid,
    )
    .slice(0, 3);
  function reset() {
    setHours('');
    write('');
    price('');
    image('');
    act('message');
    view('');
    report('');
    dialog.current?.scrollTo(0, 0);
  }
  function failure(e: unknown) {
    report(
      e instanceof Error && e.message === '409'
        ? t(
            'Данные изменились или действие недоступно. Обновите обращение.',
            'Case changed or action unavailable. Refresh the case.',
          )
        : t(
            'Не удалось загрузить или сохранить данные. Проверьте вход, подтверждение почты и соединение.',
            'Unable to load or save. Check login, email verification and connection.',
          ),
    );
  }
  async function load(key: string) {
    if (!uid) return;
    lock(true);
    report('');
    try {
      let next;
      if (key) {
        next = await api({ action: 'read', id: key });
        set(next);
      } else {
        list((await api({ action: 'list' })).rows);
        set(undefined);
      }
      select(key);
      create(false);
      reset();
      if (next) act(allowed(next.row, uid, admin)[0] || 'message');
    } catch (e) {
      failure(e);
    } finally {
      lock(false);
    }
  }
  useEffect(() => {
    const d = dialog.current!;
    d.showModal();
    if (!creating) void load(start.id);
    return () => d.close();
  }, []);
  async function send() {
    if (!uid || busy) return;
    if (
      ['accept', 'close', 'done'].includes(action) &&
      !(await askConfirm(l(actions[action]) + '?'))
    )
      return;
    lock(true);
    report('');
    try {
      const result = await api({
        action: c ? action : 'create',
        id: c?.id || requestId,
        version: c?.version,
        ...(action==='schedule'?{hours:Number(hours)}:{}),
        source,
        destination,
        issue,
        outcome,
        private: privateOnly,
        text,
        amount,
        currency,
        file,
      });
      renew(crypto.randomUUID());
      reset();
      create(false);
      set(undefined);
      select(result.id);
      await load(result.id);
    } catch (e) {
      failure(e);
    } finally {
      lock(false);
    }
  }
  async function attach(f?: File) {
    image('');
    if (!f) return;
    lock(true);
    try {
      if (
        !['image/jpeg', 'image/png', 'image/webp'].includes(f.type) ||
        f.size > 10000000
      )
        throw Error();
      const b = await createImageBitmap(f),
        canvas = document.createElement('canvas'),
        scale = Math.min(1, 1280 / Math.max(b.width, b.height));
      canvas.width = b.width * scale;
      canvas.height = b.height * scale;
      canvas.getContext('2d')!.drawImage(b, 0, 0, canvas.width, canvas.height);
      b.close();
      const data = canvas.toDataURL('image/jpeg', 0.72);
      if (data.length >= 450000) throw Error();
      image(data);
      report('');
    } catch {
      report(
        t(
          'Выберите меньшее фото JPG, PNG или WebP до 10 МБ.',
          'Choose a smaller JPEG, PNG or WebP under 10 MB.',
        ),
      );
    } finally {
      lock(false);
    }
  }
  const button =
    'border border-line rounded-card px-4 min-h-11 hover:bg-brand-50 text-brand font-semibold';
  const primary = 'rounded-card px-4 min-h-11 bg-brand text-white font-semibold';
  const options = c ? allowed(c, uid!, admin) : [];
  const format = (time: number) =>
    new Date(time).toLocaleString(locale);
  const urgent = topic === 'urgent';
  return (
    <dialog
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        if (mayLeave()) close();
      }}
      aria-label={t('Центр урегулирования', 'Resolution center')}
      className="m-auto bg-white text-ink w-full max-w-2xl h-[92dvh] rounded-card backdrop:bg-black/50 overflow-y-auto"
    >
      <header className="sticky top-0 z-10 bg-white flex items-center justify-between p-4 border-b border-line">
        <h2 className="text-lg font-semibold">
          {t('Центр урегулирования', 'Resolution center')}
        </h2>
        <button
          type="button"
          className={button}
          onClick={() => {
            if (mayLeave()) close();
          }}
        >
          {t('Закрыть', 'Close')}
        </button>
      </header>
      <fieldset
        disabled={busy}
        className="p-4 sm:p-6 min-w-0 space-y-4 text-sm break-words [&_select]:w-full [&_select]:border [&_select]:rounded-card [&_select]:p-3 [&_select]:bg-white [&_label]:block [&_label]:space-y-1"
      >
        {uid && (
          <div className="flex gap-2 flex-wrap">
            <button className={button} onClick={() => mayLeave() && load('')}>
              {t('Все обращения', 'All cases')}
            </button>
            {id && (
              <button className={button} onClick={() => mayLeave() && load(id)}>
                {t('Обновить', 'Refresh')}
              </button>
            )}
          </div>
        )}
        {!c && !id && (
          <>
            <label>
              {t('Что произошло?', 'What happened?')}
              <select
                value={issue}
                onChange={(e) => choose(e.target.value as typeof issue)}
              >
                {Object.entries(issues).map(([k, v]) => (
                  <option key={k} value={k}>
                    {l(v)}
                  </option>
                ))}
              </select>
            </label>
            <div className="rounded-card p-4 bg-brand-50 leading-relaxed">
              {t(advice[2], advice[3])}
              {urgent && destination === 'phuket' && (
                <div className="flex gap-4 underline mt-3">
                  <a href="tel:1669">{t('Скорая', 'Ambulance')} 1669</a>
                  <a href="tel:191">{t('Полиция', 'Police')} 191</a>
                </div>
              )}
            </div>
            {!uid ? (
              <button
                className={primary}
                onClick={() => {
                  close();
                  login();
                }}
              >
                {t('Войти для обращения', 'Sign in to start')}
              </button>
            ) : !creating ? (
              <>
                <button
                  className={primary}
                  onClick={() => {
                    create(true);
                    pick('');
                    reset();
                  }}
                >
                  {t('Создать обращение', 'Start a case')}
                </button>
                <h3 className="font-semibold text-lg">
                  {admin
                    ? t('Очередь координатора', 'Coordinator queue')
                    : t('Мои обращения', 'My cases')}
                </h3>
                {rows.length > 0 && (
                  <input
                    className="w-full rounded-ctl border p-3"
                    placeholder={t(
                      'Поиск по теме, статусу или номеру',
                      'Search by topic, status or ID',
                    )}
                    value={filter}
                    onChange={(e) => search(e.target.value)}
                  />
                )}
                {!busy && !error && !rows.length && (
                  <p>{t('Обращений пока нет.', 'No cases yet.')}</p>
                )}
                {admin && (
                  <label>
                    {t('Очередь', 'Queue')}
                    <select
                      value={queue}
                      onChange={(e) => setQueue(e.target.value)}
                    >
                      <option value="all">
                        {t('Все обращения', 'All cases')}
                      </option>
                      <option value="unassigned">
                        {t('Ждут координатора', 'Awaiting assignment')}
                      </option>
                      <option value="overdue">{t('Просроченные обновления','Overdue updates')}</option>
                      <option value="mine">
                        {t('Назначены мне', 'Assigned to me')}
                      </option>
                    </select>
                  </label>
                )}
                {!!rows.length && !matching.length && (
                  <p>
                    {t(
                      'Нет подходящих обращений. Измените условия поиска.',
                      'No matches. Try another filter.',
                    )}
                  </p>
                )}
                {matching.map((r) => (
                  <button
                    className="block p-4 text-left rounded-ctl border border-line w-full space-y-1"
                    key={r.id}
                    onClick={() => load(r.id)}
                  >
                    <strong>
                      {l(issues[r.issue])} · {r.title || r.destination}
                    </strong>
                    <span className="block text-brand">
                      {l(stages[r.stage])} · {format(r.updated)}
                    </span>
                    {r.nextUpdateAt && <span className={overdue(r,clock)?'block text-danger':'block'}>
                      {overdue(r,clock)?t('Обновление просрочено','Update overdue'):t('Следующее обновление','Next update')} · {format(r.nextUpdateAt)}
                    </span>}
                    {r.mediated && (
                      <span>
                        {r.assigned
                          ? t('В работе', 'Assigned')
                          : t('Нужен координатор', 'Coordinator requested')}
                      </span>
                    )}
                  </button>
                ))}
              </>
            ) : (
              <>
                <label>
                  {t('Бронь или заказ', 'Booking or order')}
                  <select value={source} onChange={(e) => pick(e.target.value)}>
                    <option value="">
                      {t(
                        'Без заказа · только координатор',
                        'No order · coordinator only',
                      )}
                    </option>
                    {links.map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </label>
                {source && !urgent && topic !== 'payment' && (
                  <label>
                    <input
                      type="checkbox"
                      checked={privateOnly}
                      onChange={(e) => protect(e.target.checked)}
                    />{' '}
                    {t(
                      'Только координатор, без второй стороны',
                      'Coordinator only, exclude other party',
                    )}
                  </label>
                )}
                <label>
                  {t('Чего вы хотите добиться?', 'Desired outcome')}
                  <select
                    value={outcome}
                    onChange={(e) => want(e.target.value as typeof outcome)}
                  >
                    {Object.entries(outcomes).map(([k, v]) => (
                      <option key={k} value={k}>
                        {l(v)}
                      </option>
                    ))}
                  </select>
                </label>
              </>
            )}
          </>
        )}
        {c && detail && (
          <>
            <h3 className="font-semibold text-xl">
              {l(issues[c.issue])} · {l(stages[c.stage])}
            </h3>
            <p>
              {c.title} · {c.destination} · {l(outcomes[c.outcome])}
            </p>
            <details>
              <summary className="cursor-pointer">
                {t('Номер и условия сделки', 'Case ID and transaction')}
              </summary>
              <p className="break-all">
                {c.id} {c.source}
              </p>
              {c.terms && (
                <p>
                  {c.terms.date} · {c.terms.price} USD · {c.terms.status}
                </p>
              )}
              {staff && <p>CRM · {c.members.join(' / ')}</p>}
            </details>
            {c.mediated && (
              <p>
                {c.assigned
                  ? t('Координатор подключён', 'Coordinator assigned')
                  : t('Передано команде', 'Sent to our team')}
              </p>
            )}
            {c.nextUpdateAt && <p role="status" className={overdue(c,clock)?'text-danger':'text-brand'}>
              {overdue(c,clock)?t('Обновление просрочено','Update overdue'):t('Следующее обновление','Next update')} · {format(c.nextUpdateAt)}
            </p>}
            {detail.events.map((e) => (
              <article
                key={e.id}
                className={
                  'p-3 rounded-card whitespace-pre-wrap ' +
                  (e.action === 'note'
                    ? 'bg-ochre-50'
                    : e.by === uid
                      ? 'bg-brand-50'
                      : 'bg-mist')
                }
              >
                <small>
                  {e.by === uid
                    ? t('Вы', 'You')
                    : c.members.includes(e.by)
                      ? t('Другая сторона', 'Other party')
                      : t('Координатор', 'Coordinator')}{' '}
                  · {format(e.time)}
                </small>
                <p className="font-semibold">
                  {e.action === 'create'
                    ? l(outcomes[c.outcome])
                    : l(actions[e.action])}{' '}
                  {e.nextUpdateAt && format(e.nextUpdateAt)}
                  {e.amount && e.amount + ' ' + e.currency}
                </p>
                {e.text}<LocalTranslation text={e.text}/>
                {e.attachment && (
                  <button
                    className="block underline py-2"
                    onClick={async () => {
                      try {
                        view(
                          (await api({ action: 'read', id: c.id, file: e.id }))
                            .file,
                        );
                      } catch (e) {
                        failure(e);
                      }
                    }}
                  >
                    {t('Посмотреть фото', 'View photo')}
                  </button>
                )}
              </article>
            ))}
            {photo && <img src={photo} alt={t('Приложение', 'Evidence')} />}
            {['offer', 'agreed'].includes(c.stage) && (
              <div className="border border-brand rounded-card p-4">
                <strong>
                  {l(stages[c.stage])} {c.amount && c.amount + ' ' + c.currency}
                </strong>
                <p>{c.proposal}</p>
                <p className="text-sm mt-2">{t('Согласие фиксирует договорённость. Отмена брони и возврат денег оформляются отдельно.', 'An agreement records the terms. Booking cancellations and refunds are processed separately.')}</p>
              </div>
            )}
            {options.length > 0 && (
              <label>
                {t('Следующий шаг', 'Next step')}
                <select
                  value={action}
                  onChange={(e) => {
                    if (!mayLeave()) return;
                    reset();
                    act(e.target.value as Action);
                  }}
                >
                  {options.map((k) => (
                    <option value={k} key={k}>
                      {l(actions[k])}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </>
        )}
        {(creating || (c && options.length > 0)) && uid && (
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void send();
            }}
          >
            <p className="text-muted">
              {action === 'note'
                ? t('Видно только администрации', 'Admin only')
                : (
                      c
                        ? c.members.length === 2
                        : source &&
                          !privateOnly &&
                          !urgent &&
                          topic !== 'payment'
                    )
                  ? t(
                      'Текст увидят другая сторона и команда. Не указывайте личные данные.',
                      'Both parties and staff see this text. Omit personal data.',
                    )
                  : t(
                      'Текст увидите вы и команда.',
                      'Only you and staff see this text.',
                    )}
            </p>
            {action==='schedule' && <label className="block">
              {t('Через сколько часов вы сообщите о ходе дела? (1–720)','Hours until your next case update (1–720)')}
              <input type="number" min="1" max="720" step="1" required value={hours} onChange={e=>setHours(e.target.value)} className="block rounded-ctl border p-3"/>
            </label>}
            <textarea
              className="w-full border rounded-ctl p-3"
              maxLength={2500}
              rows={4}
              required={
                creating ||
                ['message', 'offer', 'reopen', 'note', 'schedule'].includes(action)
              }
              value={text}
              onChange={(e) => write(e.target.value)}
              placeholder={t(
                'Опишите обстоятельства или условия решения',
                'Describe what happened or propose terms',
              )}
            />
            {(creating || action === 'offer') && (
              <div className="flex gap-2">
                <input
                  type="number"
                  min="0.01"
                  max="999999999.99"
                  step="0.01"
                  value={amount}
                  onChange={(e) => price(e.target.value)}
                  placeholder={t('Сумма, если нужна', 'Optional amount')}
                  className="min-w-0 flex-1 border rounded-ctl p-3"
                />
                <label>
                  <select
                    aria-label={t('Валюта', 'Currency')}
                    value={currency}
                    onChange={(e) => money(e.target.value)}
                  >
                    {['THB', 'USD', 'EUR', 'RUB'].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </label>
              </div>
            )}
            {(creating || action === 'message') && (
              <label>
                {t(
                  'Фото увидите только вы и координатор. Скройте личные данные.',
                  'Only you and staff see photos. Redact personal details.',
                )}
                <input
                  className="block w-full py-2"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={(e) => attach(e.target.files?.[0])}
                />
                {file && '✓'}
              </label>
            )}
            <p className="text-muted">
              {t(
                'Согласование не переводит деньги. Подтверждайте исполнение только после получения результата.',
                'Agreement does not transfer funds. Confirm only after fulfillment.',
              )}
            </p>
            <button className={primary}>
              {creating
                ? t('Отправить обращение', 'Submit case')
                : action === 'message'
                  ? t('Отправить сообщение', 'Send message')
                  : l(actions[action])}
            </button>
          </form>
        )}
        {busy && <p role="status">{t('Загрузка…', 'Loading…')}</p>}
        {error && (
          <p role="alert" className="text-danger">
            {error}
          </p>
        )}
        {!urgent &&
          topic !== 'payment' &&
          (!c || c.destination === destination) && (
            <aside className="border-t pt-4 space-y-2">
              <h3 className="font-semibold">
                {t(
                  'Нужна независимая консультация?',
                  'Need independent advice?',
                )}
              </h3>
              <p>
                {t(
                  'Юрист может проверить договор и помочь подготовить обращение. Услуги могут быть платными. Материалы дела не передаются.',
                  'A lawyer can review terms or help draft a request. Fees may apply. Case information is not shared.',
                )}
              </p>
              {experts.map((p) => (
                <button
                  type="button"
                  className="block text-brand underline py-2"
                  key={p.id}
                  onClick={() => {
                    if (mayLeave()) {
                      close();
                      specialists(p.name);
                    }
                  }}
                >
                  {p.name} {p.area && ' · ' + p.area} →
                </button>
              ))}
              <button
                className={button}
                onClick={() => {
                  if (!mayLeave()) return;
                  close();
                  specialists('');
                }}
              >
                {t('Найти юриста', 'Find a lawyer')}
              </button>
            </aside>
          )}
      </fieldset>
    </dialog>
  );
}
