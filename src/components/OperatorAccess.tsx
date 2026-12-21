import { askConfirm } from './ConfirmDialog';
import React, { useState, useEffect } from 'react';
import { authHeaders } from '../services/ledgerClient';
import { phuketDay } from '../domain/guides';
const roles: Record<string, string> = {
  operator: 'Оператор',
  accountant: 'Бухгалтер',
  dispatcher: 'Диспетчер',
  sales: 'Менеджер по продажам',
  sales_dispatcher: 'Продажи и диспетчеризация',
};
const actions: Record<string, string> = {
  operator: 'Назначить оператора',
  accountant: 'Назначить бухгалтера',
  dispatcher: 'Назначить диспетчера',
  sales: 'Назначить менеджера',
  sales_dispatcher: 'Совместить продажи и диспетчеризацию',
};
type Staff = {
  role: string;
  email: string;
  uid: string;
  active: boolean;
  expires: number;
  version: number;
};
export default function OperatorAccess({
  destination,
}: {
  destination: string;
}) {
  const [role, setRole] = useState('operator');
  const [rows, load] = useState<Staff[]>([]);
  const [busy, wait] = useState(false),
    [status, say] = useState('');
  async function send(action: string, params: object = {}) {
    wait(true);
    say('');
    try {
      const r = await fetch('/api/owner/team', {
        method: 'POST',
        headers: {
          ...(await authHeaders()),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ destination, action, ...params }),
      });
      if (!r.ok) {
        say(
          r.status === 422
            ? 'Проверьте адрес. Нужен действующий аккаунт сотрудника с подтверждённой почтой без прав администратора.'
            : r.status === 409
              ? 'Доступ уже выдан или изменён. Обновите список.'
              : 'Не удалось проверить права. Проверьте соединение и доступ владельца.',
        );
        return;
      }
      if (action === 'list') load((await r.json()).rows);
      else await send('list');
    } catch {
      say('Нет связи с сервером. Обновите список перед повторной попыткой.');
    } finally {
      wait(false);
    }
  }
  useEffect(() => {
    load([]);
    void send('list');
  }, [destination]);
  return (
    <section className="border rounded-card p-4 text-sm space-y-3">
      <h3 className="text-lg font-semibold">Операционная команда</h3>
      <p>
        Диспетчер назначает и принимает задания региона. Менеджер по продажам
        берёт коммерческие обращения и отвечает клиентам. Бухгалтер видит
        расходы региона, регистрирует счета и фиксирует оплату после
        согласования администратором. Оператор видит назначенные ему задания в
        личном кабинете. На время замещения можно совместить продажи и
        диспетчеризацию. Бухгалтерия и исполнение заданий остаются раздельными.
        Доступ действует в одном регионе. Чтобы сменить регион или продлить
        срок, отзовите действующее назначение.
      </p>
      <form
        className="flex flex-wrap gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          const form = new FormData(e.currentTarget),
            email = String(form.get('email')).trim(),
            days = Number(form.get('days'));
          if (
            (await askConfirm(
              'Назначить роль «' +
                roles[role] +
                '» в регионе ' +
                destination +
                ' для ' +
                email +
                ' на ' +
                days +
                ' дн.?',
            ))
          )
            void send('grant', { email, days, role });
        }}
      >
        <select
          aria-label="Роль сотрудника"
          value={role}
          onChange={(e) => setRole(e.target.value)}
        >
          {Object.entries(roles).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
        <input
          name="email"
          className="border rounded-ctl p-3 max-w-full"
          type="email"
          placeholder="Почта сотрудника"
          aria-label="Почта сотрудника"
          required
        />
        <select
          className="border rounded-ctl p-3"
          name="days"
          aria-label="Срок работы"
        >
          {[7, 30, 90].map((k) => (
            <option key={k} value={k}>
              {k} дн.
            </option>
          ))}
        </select>
        <button
          disabled={busy}
          className="rounded-ctl px-3 py-3 bg-brand text-white"
        >
          {actions[role]}
        </button>
      </form>
      <button
        disabled={busy}
        className="min-h-11 underline"
        onClick={() => send('list')}
      >
        Обновить список
      </button>
      <p role="status">{status}</p>
      {rows.map((s) => (
        <div key={s.uid} className="border-t py-2 break-all">
          {s.email} · {roles[s.role]} ·{' '}
          {!s.active
            ? 'Доступ отозван'
            : s.expires <= Date.now()
              ? 'Срок истёк'
              : 'До ' + phuketDay(s.expires)}{' '}
          {s.active && (
            <button
              className="min-h-11 underline"
              disabled={busy}
              onClick={async () => {
                if ((await askConfirm('Отозвать доступ у ' + s.email + '?')))
                  void send('revoke', { uid: s.uid, version: s.version });
              }}
            >
              Отозвать доступ
            </button>
          )}
        </div>
      ))}
    </section>
  );
}
