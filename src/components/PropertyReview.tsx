import { askConfirm } from './ConfirmDialog';
import React, { useState } from 'react';
import { db } from '../firebase';
import type { Results } from '../domain/businessResults';
import {
  ownerStatement,
  realEstate,
  statementCsv,
} from '../domain/ownerStatement';
import { linkUnit, scanUnits, type Candidate } from '../services/legacyReview';
import { invoiceUsd } from '../domain/financialSummary';

const field = 'block w-full border rounded-card p-3 bg-white';
export function PropertyReview({ data }: { data: Results }) {
  const [owner, setOwner] = useState(''),
    [asset, setAsset] = useState(''),
    [contract, choose] = useState(''),
    [period, month] = useState('');
  const properties = data.contracts.filter((c) => realEstate(c.assetSource));
  const owners = new Set(properties.map((c) => c.ownerId));
  const agreements = properties.filter(
    (c) =>
      c.ownerId === owner &&
      (!asset || c.assetSource + ':' + c.assetId === asset),
  );
  const selected = agreements.find((c) => c.id === contract);
  const assets = new Map(
    properties
      .filter((c) => c.ownerId === owner)
      .map((c) => [c.assetSource + ':' + c.assetId, c.title]),
  );
  const s = owner ? ownerStatement(data, owner, asset, period, contract) : null;
  return (
    <details className="rounded-card border p-4 space-y-3 [overflow-wrap:anywhere]">
      <summary className="cursor-pointer font-semibold text-lg">
        Отчёт по недвижимости и сверка квартир
      </summary>
      <p>
        Внутренняя ведомость по действующим записям договоров. ID владельца
        объявления может принадлежать агенту. Перед отправкой сверьте
        контрагента.
      </p>
      <label>
        Владелец объявления
        <select
          style={{ maxWidth: '100%' }}
          className={field}
          value={owner}
          onChange={(e) => {
            setOwner(e.target.value);
            setAsset('');
            choose('');
          }}
        >
          <option value="">Выберите владельца</option>
          {[...owners].map((id) => (
            <option key={id} value={id}>
              {id}
            </option>
          ))}
        </select>
      </label>
      {s && (
        <>
          <label>
            Объект
            <select
              style={{ maxWidth: '100%' }}
              className={field}
              value={asset}
              onChange={(e) => {
                setAsset(e.target.value);
                choose('');
              }}
            >
              <option value="">Все объекты владельца</option>
              {[...assets].map(([id, title]) => (
                <option key={id} value={id}>
                  {title} · {id}
                </option>
              ))}
            </select>
          </label>
          <label>
            Договор и получатель отчёта
            <select
              className={field}
              value={contract}
              onChange={(e) => choose(e.target.value)}
            >
              <option value="">Сводка по всем договорам без выгрузки</option>
              {agreements.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.counterparty} · {c.reference} · {c.title} · {c.start} —{' '}
                  {c.end} · {c.id}
                </option>
              ))}
            </select>
          </label>
          <label>
            Месяц начисления в UTC, пусто — всё время
            <input
              className={field}
              type="month"
              value={period}
              onChange={(e) => month(e.target.value)}
            />
          </label>
          <dl>
            {(
              [
                ['Получено за аренду до возвратов', s.collected],
                ['Возвращено по этим начислениям', s.refunded],
                ['Оборот прямых заказов у поставщика', s.direct],
                ['Комиссии платформы, включая продажи', s.fee],
                ['Перечислено получателю', s.paid],
                ['В очереди выплат', s.due],
                ['Выплата приостановлена', s.blocked],
                ['Согласованные расходы, включая оплаченные', s.expenses],
                ['Из них оплачено', s.paidExpenses],
              ] as const
            ).map(([name, n]) => (
              <div
                key={name}
                className="flex flex-wrap justify-between gap-2 border-b py-2"
              >
                <dt>{name}</dt>
                <dd>{invoiceUsd(n / 100)}</dd>
              </div>
            ))}
          </dl>
          <p>
            Только признанные операции. Выплаты сгруппированы по месяцу
            начисления. Расходы относятся к объекту или заказу по дате документа
            и не удерживаются автоматически. Депозиты не включены.
          </p>
          <p>
            Без распределения или начисления в регионе, включая записи без
            региона — {s.missing}. Расходы без договора — {s.unmatched}.
          </p>
          <button type="button"
            disabled={!selected || (!s.lines.length && !s.costs.length)}
            className="underline"
            onClick={async () => {
              if (
                !selected ||
                !(await askConfirm(
                  'Сверили собственника и полномочия получателя по договору ' +
                    selected.reference +
                    ' с контрагентом «' +
                    selected.counterparty +
                    '»? Сохранить ведомость?',
                ))
              )
                return;
              const url = URL.createObjectURL(
                new Blob([statementCsv(s)], { type: 'text/csv;charset=utf-8' }),
              );
              const a = document.createElement('a');
              a.href = url;
              a.download =
                'property-' + selected.id + '-' + (period || 'all') + '.csv';
              a.click();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
            }}
          >
            Скачать CSV · операций {s.lines.length}, расходов {s.costs.length}
          </button>
        </>
      )}
      <Review region={data.report.destination} />
    </details>
  );
}
function Review({ region }: { region: string }) {
  const [id, edit] = useState(''),
    [items, set] = useState<Candidate[]>([]),
    [busy, lock] = useState(false),
    [status, say] = useState('');
  async function refresh(c?: Candidate) {
    if (busy) return;
    lock(true);
    say('');
    set([]);
    let linked = false;
    try {
      if (c) {
        await linkUnit(db, region, c);
        linked = true;
      }
      const rows = await scanUnits(db, region, id.trim());
      set(rows);
      say(
        (linked ? 'Связь сохранена. ' : '') +
          'Одобренных объявлений без связи или с расхождениями — ' +
          rows.length,
      );
    } catch {
      say(
        (linked ? 'Связь сохранена. ' : '') +
          'Проверьте ID проекта, доступ и актуальность данных. Повторите сверку.',
      );
    } finally {
      lock(false);
    }
  }
  return (
    <div className="border-t pt-3 space-y-2">
      <h4 className="font-semibold">Сверка старых объявлений</h4>
      <label>
        ID проекта из реестра недвижимости
        <input
          className={field}
          disabled={busy}
          value={id}
          onChange={(e) => {
            edit(e.target.value);
            set([]);
            say('');
          }}
        />
      </label>
      <button type="button"
        className="underline py-2"
        disabled={busy || !id.trim()}
        onClick={() => refresh()}
      >
        Проверить квартиры
      </button>
      <p role="status">{busy ? 'Проверяем…' : status}</p>
      {items.map((c) => (
        <article className="p-3 rounded-card bg-mist" key={c.listing.id}>
          <p>
            Корпус {c.listing.buildingId || 'не указан'} · №{' '}
            {c.listing.unitCode} · объявление {c.listing.id}
          </p>
          {c.unit ? (
            <button type="button"
              className="underline min-h-11"
              disabled={busy}
              onClick={async () => {
                if (
                  (await askConfirm(
                    'Вы сверили документы и адрес? Закрепить квартиру ' +
                      c.unit!.id +
                      ' за объявлением ' +
                      c.listing.id +
                      '? Отмена в интерфейсе недоступна.',
                  ))
                )
                  void refresh(c);
              }}
            >
              Связать с квартирой {c.unit.id}
            </button>
          ) : (
            c.problem
          )}
        </article>
      ))}
    </div>
  );
}
