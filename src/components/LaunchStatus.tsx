import { useState } from 'react';

type Row = [string, string, boolean];
export default function LaunchStatus() {
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  async function check() {
    setBusy(true);
    setRows([]);
    const request = async (path: string) => {
      const res = await fetch(path, {
        cache: 'no-store',
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) throw Error();
      return res.json();
    };
    try {
      const [release, config] = await Promise.all([
        request('/api/release').catch(() => null),
        request('/api/public-config').catch(() => null),
      ]);
      const local = document.querySelector<HTMLMetaElement>(
        'meta[name="oss-release"]',
      )?.content;
      const match = !!local && local === release?.sourceId;
      const rails = config?.paymentRails;
      const rail = (label: string, value: unknown): Row => [
        label,
        !rails ? 'Нет данных' : value ? 'Доступно по настройкам' : 'Отключено',
        !!value,
      ];
      setRows([
        [
          'Сайт и сервер',
          match
            ? 'Версии совпадают'
            : !release
              ? 'Сервер не ответил'
              : !local || !release.sourceId
                ? 'Нет метки сборки'
                : 'Версии различаются',
          match,
        ],
        rail('Счёт от менеджера', rails?.managerInvoice),
        rail('Заказы у партнёров', rails?.directSupplier),
        rail('Банковский перевод', rails?.bankWire),
        rail('Оплата картой', rails?.card),
        rail('Google Maps', config?.mapsApiKey),
      ]);
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="rounded-2xl border border-stone-200 p-4">
      <summary className="cursor-pointer font-semibold">
        Состояние платформы
      </summary>
      <p className="my-3 text-stone-600">
        Проверим версии сайта и сервера и покажем, какие способы оплаты
        включены. Проверка не проводит платежи и не подтверждает права доступа к
        базе.
      </p>
      <button
        type="button"
        disabled={busy}
        onClick={check}
        className="rounded-xl bg-teal-800 px-4 py-3 font-medium text-white disabled:opacity-60"
      >
        {busy
          ? 'Проверяем…'
          : rows.length
            ? 'Проверить ещё раз'
            : 'Проверить настройки'}
      </button>
      <dl aria-live="polite">
        {rows.map(([label, state, ok]) => (
          <div
            key={label}
            className="mt-3 flex flex-wrap justify-between gap-2 border-t pt-3"
          >
            <dt>{label}</dt>
            <dd className={ok ? 'text-teal-800' : 'text-stone-600'}>{state}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
