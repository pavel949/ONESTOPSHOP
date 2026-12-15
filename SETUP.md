# Запуск и ключи (Google AI Studio + Firebase)

Код не содержит ни одного секрета. Все ключи читает сервер (`server.ts`) из переменных окружения.
В AI Studio они задаются в **Settings → Secrets** (имя секрета = имя переменной). Локально — в `.env`
по образцу `.env.example`.

## Прямые платежи и офлайн-расчёты

* [Настройки владельца и проверка реквизитов](docs/commercial-launch-audit/30-OWNER-SETUP.md)
* [Работа с заказами поставщика и его задолженностью](docs/commercial-launch-audit/31-DIRECT-COMMISSIONS.md)
* [Платформа принимает платёж целиком](docs/commercial-launch-audit/29-OFFLINE-OPERATIONS.md)

Оба офлайн-режима работают без Stripe. В production нужны работающая серверная БД и подпись. Без них оформление не готово. Используйте `npm run check:settlement` для проверки настроек. Демонстрационные данные предназначены только для разработки.

## 1. Firebase: подключение сервера

На проверяемой базе убедитесь, что правила, проект клиентского SDK и серверный проект согласованы. Принимайте заказы только после проверки полномочий и `/readyz`.

1. Откройте [console.firebase.google.com](https://console.firebase.google.com) → проект
   `gen-lang-client-0840393886` (это проект, который создал AI Studio; он виден в `firebase-applet-config.json`).
   Если проекта нет в списке — войдите тем же Google-аккаунтом, что и в AI Studio.
2. ⚙ **Project settings → Service accounts → Generate new private key**. Скачается JSON-файл.
3. В AI Studio: **Settings → Secrets → Add secret**:
   - имя `FIREBASE_SERVICE_ACCOUNT_JSON`;
   - значение — всё содержимое JSON-файла целиком (можно в одну строку).
4. Перезапустите приложение. В логе сервера появится `[ledger] server-enforced settlement is active`. Сервер сам
   опубликует `appMeta/ledger { serverEnforced: true }`. После этого правила Firestore запрещают
   клиенту менять статусы оплат.

Файл ключа никому не пересылайте и не кладите в репозиторий: это полный админ-доступ к базе.

## 2. Правила Firestore и Storage

Правила лежат в репозитории (`firestore.rules`, `storage.rules`). Их нужно один раз опубликовать —
AI Studio делает это не всегда.

- **Storage**: Firebase console → **Build → Storage → Get started** (если ещё не включён). Затем вкладка
  **Rules** → вставьте содержимое `storage.rules` → **Publish**.
- **Firestore**: **Build → Firestore Database** → выберите базу
  `ai-studio-phuketonestopabr-…` (не `(default)`) → **Rules** → вставьте `firestore.rules` → **Publish**.

Для именованной базы сначала сверьте ID в клиентской конфигурации и цель публикации. Локальный firebase.json предназначен для эмуляторов. Выбор проекта без явного выбора базы не подтверждает правильность цели.

## 3. Остальные секреты

| Секрет | Где взять | Что включает |
|---|---|---|
| `PAYMENT_SIGNING_SECRET` | Любая случайная строка ≥ 32 символов, например `openssl rand -hex 32` | Подпись платёжных сессий и чеков |
| `STRIPE_SECRET_KEY` | Stripe Dashboard → Developers → API keys → Secret key (`sk_live_…` / `sk_test_…`) | Реальная оплата картой / Apple Pay через Stripe Checkout |
| `STRIPE_WEBHOOK_SECRET` | Stripe → Developers → Webhooks → Add endpoint `https://<ваш-домен>/api/stripe/webhook`, события `checkout.session.completed` и `checkout.session.expired` → Signing secret (`whsec_…`) | Подтверждение оплаты сервером |
| `OWNER_EMAIL` | Единственный владелец для owner-only эндпоинтов (финансы, CRM, касса). Пусто = встроенный адрес | Доступ владельца |
| `ADMIN_EMAILS` | Через запятую: email администраторов, которым разрешён серверный возврат `/api/ledger/refund` (дополнительно к документам `admins/{uid}`) | Возвраты денег |
| `GEMINI_API_KEY` | [aistudio.google.com/apikey](https://aistudio.google.com/apikey) | AI-гид и инвест-аналитика |
| `GOOGLE_MAPS_API_KEY` | Google Cloud Console → APIs & Services → Credentials → API key. Включите **Maps JavaScript API** и **Places API (New)**. Ограничение: HTTP referrers = ваш домен | Карты и поиск адресов/районов/мест во всех формах |
| `APP_URL` | Публичный адрес приложения | Возврат из Stripe после оплаты |
| `BANK_WIRE_BANK_NAME`, `BANK_WIRE_SWIFT`, `BANK_WIRE_ACCOUNT_NAME`, `BANK_WIRE_ACCOUNT_NUMBER` | Реквизиты вашего расчётного счёта (все четыре) | Способ оплаты «Банк / SWIFT». Пока не заданы, в продакшене способ скрыт |
| `THB_PER_USD` | Курс, по которому вы реально принимаете оплату | Сумма в батах на экране оплаты (по умолчанию 34.5) |
| `ALLOW_SIMULATED_PAYMENTS` | `false` в рабочем окружении | Отключает демо-кнопку «Оплатить» |

`GOOGLE_MAPS_API_KEY` — браузерный ключ: сервер отдаёт его фронтенду через `/api/public-config`.
Поэтому обязательно ограничьте его вашим доменом. Без него формы работают с подсказками по
районам из встроенного справочника, без карты Google.

## 4. Проверка

```bash
npm install
npm run lint
npm run build
npm test
```

Для `npm test` нужна Java 11+ (эмуляторы Firebase). Те же проверки запускает GitHub Actions
(`.github/workflows/ci.yml`) на каждый pull request.

## 5. Перед внесением реальных данных

Порядок важен. Каждый пункт можно отметить галочкой.

1. [ ] `FIREBASE_SERVICE_ACCOUNT_JSON` задан, в логе есть `[ledger] server-enforced settlement is active`,
   а `/api/ledger/status` отвечает `serverEnforced: true`. При выключенном ledger для старых записей может действовать клиентский режим. Для новых прямых заказов запись через клиентский SDK закрыта.
2. [ ] Опубликованы `firestore.rules` и `storage.rules` (раздел 2).
3. [ ] Включены ежедневные бэкапы: Firebase console → Firestore → **Disaster recovery** → Scheduled backups
   (и Point-in-time recovery, если доступно).
4. [ ] Второй администратор: в коллекции `admins` создан документ с id = uid второго человека
   (поля `uid`, `email`, `createdAt`). Включена двухфакторная защита на всех Google-аккаунтах владельцев.
5. [ ] Демо-каталог удалён: войдите администратором и нажмите **«Удалить демо-каталог»** (панель вверху).
   Удаляются только встроенные демо-объекты по их идентификаторам; ваши записи остаются.
6. [ ] `ALLOW_SIMULATED_PAYMENTS=false`, `NODE_ENV=production`, заданы `PAYMENT_SIGNING_SECRET`, `APP_URL`.
7. [ ] Реквизиты банка и `THB_PER_USD` заданы или способ «Банк / SWIFT» сознательно оставлен выключенным.
   PromptPay в продакшене выключен до подключения настоящего QR-кода.
8. [ ] Ключ `GEMINI_API_KEY` ограничен по квоте в Google Cloud. Сервер требует вход для AI-запросов, когда
   активен леджер, и ограничивает число запросов (8 в час без входа, 40 с входом).
9. [ ] Мониторинг: проверка живости `GET /healthz` подключена к uptime-монитору.

Известное ограничение: админ-аккаунт по email (`pavel@ignatevestate.com`) остаётся резервным способом входа
в `firestore.rules`. Уберите его только после того, как у вас есть рабочий документ `admins/{uid}`
(пункт 4), иначе можно потерять доступ.

### Как вынести email владельца из кода (без потери доступа)
Сейчас адрес по умолчанию зашит как запасной. Порядок, при котором доступ не теряется:
1. Войдите под своим аккаунтом и создайте документ `admins/{ваш uid}` с полем `active: true` (пункт 4).
2. Задайте на сервере `OWNER_EMAIL` (ваш адрес владельца) и `ADMIN_EMAILS`; в сборке клиента задайте `VITE_OWNER_EMAIL` (только подсказка интерфейсу) и при необходимости `INBOX_RECIPIENT`.
3. Проверьте: вход, финансы, CRM и кассу под своим аккаунтом.
4. Только после этого просите убрать запасной адрес из кода и из `firestore.rules`; правила публикуете вы сами.
Пока `OWNER_EMAIL` пуст, поведение прежнее. Если задать его чужим адресом, прежний адрес перестаёт быть владельцем.

## Деньги: возвраты, выпуск средств, выплаты

- `POST /api/ledger/refund` (только админ) — возврат платежа; карта возвращается через Stripe.
- `POST /api/ledger/release` (плательщик или админ) — выпуск эскроу партнёру: инвойс → `paid`, в `payouts/{invoiceId}` создаётся запись `queued`. Сами деньги партнёру пока переводятся вручную по очереди `payouts` (Stripe Connect — отдельный этап). При включённом сервере партнёр сам освободить свои средства не может.
- Перед расчётом сервер сверяет комиссию платформы с реестром `platformRegistries/commissions`, одобренным партнёрским override и override листинга.
