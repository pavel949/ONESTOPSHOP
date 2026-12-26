import { OnboardingSignals } from './OnboardingSignals';
import {shopLabel} from '../domain/storefrontSignals'
import React, { useEffect, useState } from 'react';
import { authHeaders } from '../services/ledgerClient';
import type { marketSnapshot } from '../../server/marketSignals';
type Snapshot = Awaited<ReturnType<typeof marketSnapshot>>;
const titles: Record<string, string> = {
  stays: 'Аренда жилья',
  properties: 'Объекты недвижимости',
  serviceProviders: 'Поставщики услуг',
  charters: 'Яхты и транспорт',
  catalogOfferings: 'Каталог услуг и впечатлений',
  partnerAccounts: 'Заявки партнёров',
  bookings: 'Бронирования',
  serviceTickets: 'Заказы услуг',
  directOrders: 'Прямые заказы',
  enquiries: 'Обращения',
};
const rate = (n: number, d: number) =>
  d
    ? ((100 * n) / d).toLocaleString('ru-RU', { maximumFractionDigits: 1 }) +
      ' %'
    : '—';
/** The number the business lives on: do people who stay with us come back to buy. */
function RentToBuy({ data }: { data: Snapshot['rentToBuy'] }) {
  return (
    <section data-rent-to-buy="" className="space-y-3">
      <h3 className="font-semibold text-lg">От аренды к покупке</h3>
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {(
          [
            ['Бронировали или спрашивали жильё', data.guests],
            ['Интересовались покупкой', data.buyers],
            ['Из них сначала было жильё', data.fromStay],
            ['Из них уже купили', data.closedFromStay],
          ] as const
        ).map(([k, v]) => (
          <div key={k} className="rounded-card p-3 border">
            <strong className="block text-xl">{v}</strong>
            {k}
          </div>
        ))}
      </div>
      <p>
        {data.buyers
          ? <>Доля покупателей, пришедших через жильё, — {rate(data.fromStay, data.buyers)}. Всего закрытых покупок у этих покупателей — {data.closed}.</>
          : 'За период никто не оставил запрос на покупку.'}{' '}
        Блок о покупке на странице жилья увидели в {data.seen} сеансах, откликнулись в {data.opened} ({rate(data.opened, data.seen)}).
      </p>
      <p className="text-muted">
        Считаем людей по сохранённым заявкам, бронированиям и сделкам. Жильё могло быть и раньше выбранного периода.
        Аккаунт и заявка без аккаунта считаются одним человеком, если совпал телефон. Переписка только в мессенджере
        и сделки, заведённые в CRM вручную, сюда не входят.
      </p>
    </section>
  );
}
export default function MarketSignals({
  destination,
}: {
  destination: string;
}) {
  const [snapshot, set] = useState<Snapshot>(),
    [days, period] = useState(30),
    [error, fail] = useState(false),
    [reload, retry] = useState(0);
  useEffect(() => {
    const ctl = new AbortController();
    fail(false);
    set(undefined);
    async function load() {
      try {
        const r = await fetch(
          '/api/owner/market-signals?destination=' +
            encodeURIComponent(destination) +
            '&days=' +
            days,
          {
            signal: ctl.signal,
            headers: await authHeaders(),
            cache: 'no-store',
          },
        );
        if (!r.ok) throw Error();
        const data = await r.json();
        if (!ctl.signal.aborted) set(data);
      } catch {
        if (!ctl.signal.aborted) fail(true);
      }
    }
    void load();
    return () => ctl.abort();
  }, [destination, days, reload]);
  const a = snapshot?.traffic;
  return (
    <section className="space-y-4 text-sm">
      <div className="flex gap-2 flex-wrap">
        {[7, 30, 90].map((d) => (
          <button type="button"
            className="py-3 px-4 border rounded-ctl aria-pressed:bg-ink aria-pressed:text-white"
            aria-pressed={d === days}
            key={d}
            onClick={() => period(d)}
          >
            {d} дней
          </button>
        ))}
        <button type="button" className="p-2 underline" onClick={() => retry((n) => n + 1)}>
          Обновить
        </button>
      </div>
      {error ? (
        <p role="alert">
          Не удалось получить полную выборку. Попробуйте меньший период или
          проверьте подключение к серверу.
        </p>
      ) : !a || !snapshot ? (
        <p role="status">Собираем данные…</p>
      ) : (
        <>
          <p>
            На{' '}
            {new Date(snapshot.asOf).toLocaleString('ru-RU', {
              timeZone: 'Asia/Bangkok',
            })}{' '}
            · время Пхукета
          </p>
          {snapshot.rentToBuy && <RentToBuy data={snapshot.rentToBuy} />}
          <h3 className="font-semibold text-lg">Что делают посетители</h3>
          {!a.visits ? (
            <p>
              Нет зарегистрированных посещений за период. Проверьте сбор событий
              перед оценкой спроса.
            </p>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
                {(
                  [
                    ['Сеансы', a.visits],
                    ['Искали', a.search],
                    ['Без результатов хотя бы раз', a.zero],
                    ['Нажали «Связаться»', a.contact],
                    ['Отправили обращение', a.enquiries],
                    ['Оформили заказ', a.orders],
                    ['Открыли анкету партнёра', a.partner],
                    ['Подали заявку из анкеты', a.applied],
                  ] as const
                ).map(([k, v]) => (
                  <div key={k} className="rounded-card p-3 border">
                    <strong className="block text-xl">{v}</strong>
                    {k}
                  </div>
                ))}
              </div>
              <p>
                Доля сеансов с пустой выдачей среди искавших —{' '}
                {rate(a.zero, a.search)}. Заполнили анкету партнёра —{' '}
                {rate(a.applied, a.partner)}.
              </p>
              {!!snapshot.storefronts?.length&&<section className="space-y-2 min-w-0">
                <h3 className="font-semibold">Конверсия витрин</h3>
                <p className="text-sm">Сеансы с обращением или заказом на той же витрине. Один сеанс может посетить несколько витрин. Оплата и подтверждение учитываются отдельно.</p>
                <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                  {snapshot.storefronts.map(row=><article className="border rounded-card p-3 space-y-1" key={row.id}>
                    <h4 className="font-semibold">{shopLabel(row.id)}</h4>
                    <strong className="text-xl">{rate(row.converted,row.visits)}</strong>
                    <p className="text-sm">Сеансов {row.visits} · С обращением {row.requests} · С заказом {row.orders}</p>
                  </article>)}
                </div>
              </section>}
              <h3 className="font-semibold">Переходы и заявки по источникам</h3>
              {a.channels.map((c) => (
                <div key={c.origin} className="border-b py-2">
                  <b>
                    {c.origin === 'organic'
                      ? 'Без метки'
                      : c.origin === 'other'
                        ? 'Другие'
                        : c.origin}
                  </b>{' '}
                  · {c.requests} из {c.visits} ({rate(c.requests, c.visits)})
                  <div className="h-2 rounded bg-wash">
                    <div
                      className="h-full rounded bg-brand-hover"
                      style={{ width: (100 * c.requests) / c.visits + '%' }}
                    />
                  </div>
                </div>
              ))}
              <p>
                Источник — utm_source первого просмотра за период. Учитываются
                сеансы, в которых было обращение или заказ. Повторные действия в
                одном сеансе считаются один раз.
              </p>
            </>
          )}
          {snapshot.onboarding && <OnboardingSignals data={snapshot.onboarding} />}
          <p className="text-muted">
            События браузера могут быть заблокированы или повторены. Поиск
            отражает подсказки главной страницы. Клики и отправка формы не
            подтверждают оплату.
          </p>
          <h3 className="text-lg font-semibold">Документы за период</h3>
          {snapshot.groups.slice(5).map((g) => (
            <div className="border-b py-2" key={g.source}>
              <b>
                {titles[g.source]} · {g.created}
              </b>
              {!['partnerAccounts', 'enquiries'].includes(g.source) && (
                <p>
                  Исполнено или принято — {g.completed} · отменено или
                  возвращено — {g.cancelled}
                </p>
              )}
            </div>
          ))}
          <p>
            Считаем текущее состояние записей с датой создания и выбранным
            регионом. Копии прямых заказов в календаре исключены.
          </p>
          <h3 className="text-lg font-semibold">Предложение сейчас</h3>
          {snapshot.groups.slice(0, 6).map((g) => (
            <div className="border-b py-2" key={g.source}>
              <b>{titles[g.source]}</b>
              <p>
                Одобрено — {g.approved} · на проверке — {g.pending} · разных
                владельцев одобренных записей — {g.owners}
              </p>
            </div>
          ))}
          <p>
            Одобрение карточки не гарантирует наличие свободного времени или
            квартиры. Одна запись может описывать комплекс. Справочные карточки
            и известные демонстрационные ID исключены.
          </p>
        </>
      )}
    </section>
  );
}
