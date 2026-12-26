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
      const demoBank =
        rails?.bankWire &&
        (/demo|sandbox/i.test(String(rails.bankWire.bankName || '')) ||
          rails.bankWire.accountNumber === '000-0-00000-0');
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
        [
          'Банковский перевод',
          !rails
            ? 'Нет данных'
            : demoBank
              ? 'Песочница (укажите реальный счёт в «Оплате» или .env)'
              : rails.bankWire
                ? 'Настроен боевой счёт'
                : 'Отключено',
          Boolean(rails?.bankWire && !demoBank),
        ],
        [
          'Оплата картой (Stripe)',
          !rails
            ? 'Нет данных'
            : rails.card
              ? 'Подключён'
              : 'Отключено (требуются STRIPE_SECRET_KEY и STRIPE_WEBHOOK_SECRET)',
          Boolean(rails?.card),
        ],
        [
          'Живой календарь Layantara',
          !rails
            ? 'Нет данных'
            : rails.layantaraLive
              ? 'Синхронизация активна'
              : 'Режим «по запросу» (LAYANTARA_ENABLED не включён)',
          Boolean(rails?.layantaraLive),
        ],
        rail('Google Maps', config?.mapsApiKey),
      ]);
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="rounded-card border border-line p-4">
      <summary className="cursor-pointer font-semibold">
        Состояние платформы
      </summary>
      <p className="my-3 text-muted">
        Проверим версии сайта и сервера и покажем, какие способы оплаты
        включены. Проверка не проводит платежи и не подтверждает права доступа к
        базе.
      </p>
      <button
        type="button"
        disabled={busy}
        onClick={check}
        className="rounded-ctl bg-brand-hover px-4 py-3 font-medium text-white disabled:opacity-60"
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
            <dd className={ok ? 'text-brand' : 'text-muted'}>{state}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}
