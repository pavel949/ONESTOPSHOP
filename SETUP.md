# Запуск и ключи (Google AI Studio + Firebase)

Код не содержит ни одного секрета. Все ключи читает сервер (`server.ts`) из переменных окружения.
В AI Studio они задаются в **Settings → Secrets** (имя секрета = имя переменной). Локально — в `.env`
по образцу `.env.example`.

Без ключей приложение работает в демо-режиме: каталоги, поиск, корзина и кабинет открываются,
оплата симулируется, а эскроу-статусы пишет клиент. Каждый ключ включает свой кусок «боевой» логики.

## 1. Firebase: подключение сервера (главное)

Это единственный шаг, который нужен, чтобы оплаты, эскроу, защита от овербукинга и уведомления
выполнялись на сервере, а не в браузере.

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

Либо из терминала, если установлен `firebase-tools`:

```bash
npx firebase-tools deploy --only firestore:rules,storage --project gen-lang-client-0840393886
```

## 3. Остальные секреты

| Секрет | Где взять | Что включает |
|---|---|---|
| `PAYMENT_SIGNING_SECRET` | Любая случайная строка ≥ 32 символов, например `openssl rand -hex 32` | Подпись платёжных сессий и чеков |
| `STRIPE_SECRET_KEY` | Stripe Dashboard → Developers → API keys → Secret key (`sk_live_…` / `sk_test_…`) | Реальная оплата картой / Apple Pay через Stripe Checkout |
| `STRIPE_WEBHOOK_SECRET` | Stripe → Developers → Webhooks → Add endpoint `https://<ваш-домен>/api/stripe/webhook`, событие `checkout.session.completed` → Signing secret (`whsec_…`) | Подтверждение оплаты сервером |
| `GEMINI_API_KEY` | [aistudio.google.com/apikey](https://aistudio.google.com/apikey) | AI-гид и инвест-аналитика |
| `GOOGLE_MAPS_API_KEY` | Google Cloud Console → APIs & Services → Credentials → API key. Включите **Maps JavaScript API** и **Places API (New)**. Ограничение: HTTP referrers = ваш домен | Карты и поиск адресов/районов/мест во всех формах |
| `APP_URL` | Публичный адрес приложения | Возврат из Stripe после оплаты |
| `ALLOW_SIMULATED_PAYMENTS` | `false` после запуска Stripe | Отключает демо-кнопку «Оплатить» |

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
