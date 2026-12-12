# Подключения и инструкция владельца

> [Приёмка 51](51-ACCEPTANCE.md) · 12.12.2026 · **NO-GO**. DIRECT_REQUEST_HOLD_MINUTES — необязательная серверная настройка, пустая по умолчанию. Внешние платёжные ключи не использовались. Ниже сохранён предыдущий срез.

ONESTOPSHOP · 418513e · 12.12.2026 · [Оглавление](00-EXECUTIVE-SUMMARY.md)

[Безопасный шаблон](.env.example) содержит 26 имён, собранных по обращениям к env в исходниках и тестах. Корневой шаблон не менялся. Разделить test, staging и production. Секреты хранить в Secret Manager с выдачей сервису, серверные настройки в защищённом окружении процесса, публичные переменные в сборке или public-config, dev и тестовые только локально. Не копировать целиком в релиз.

|Имя|Класс|Когда нужно|Получение и влияние|Проверка|Использование|
|---|---|---|---|---|---|
|NODE_ENV|runtime|релиз|production включает HSTS и отключает демореквизиты|проверить заголовки|server.ts:85, server.ts:608, server/ledger.ts:120, server/paymentConfig.ts:13, server/security.ts:5|
|PORT|runtime|опция|порт процесса, по умолчанию 3000|healthz|server.ts:33|
|APP_URL|runtime|релиз|публичный origin от инфраструктуры, риск неверных ссылок|canonical и sitemap|server.ts:39, server.ts:621, server/ledger.ts:613|
|DISABLE_HMR|dev|опция|управление Vite watch|перезапуск Vite|vite.config.ts:32, vite.config.ts:34|
|FIREBASE_SERVICE_ACCOUNT_JSON|секрет|один из двух|IAM Firebase Admin, иначе client mode|активный ledger и правильный проект|server/ledger.ts:35|
|GOOGLE_APPLICATION_CREDENTIALS|сервер|альтернатива|путь к защищённому файлу ADC из IAM|доступ к тестовой БД|server/ledger.ts:41|
|LEDGER_PROJECT_ID|сервер|опция|ID Firebase из консоли, ошибочная среда при несовпадении|сверить с Web App|server/ledger.ts:36|
|ADMIN_EMAILS|сервер|опция|разрешённый список оператора для ledger|сверить admins и отрицательную роль|server/ledger.ts:817|
|PAYMENT_SIGNING_SECRET|секрет|платежи|случайное значение из CSPRNG, без него нет котировки в production|подпись сессии|server.ts:82|
|STRIPE_SECRET_KEY|секрет|карты|Stripe Dashboard, checkout и возвраты|test checkout плюс отказ|server/ledger.ts:113|
|STRIPE_WEBHOOK_SECRET|секрет|карты|Stripe endpoint для /api/stripe/webhook|подпись и повтор test event|server/ledger.ts:555|
|ALLOW_SIMULATED_PAYMENTS|сервер|только тест|переключатель симуляции, на релизе false|без ключей disabled|server.ts:85, server/ledger.ts:118, server/ledger.ts:119|
|THB_PER_USD|сервер|THB|курс от финансовой службы, иначе 34.5|сверить контрольную сумму|server/paymentConfig.ts:26|
|GEMINI_API_KEY|секрет|AI|AI Studio, без него недоступны чат и оценка|синтетический вопрос и квота|server.ts:197|
|GOOGLE_MAPS_API_KEY|публичный|карта|Google Cloud Maps через public-config|карта и Places по разрешённому домену|server.ts:217|
|VITE_GOOGLE_MAPS_API_KEY|публичный|альтернатива|Google Cloud, приоритет при сборке|проверить origin и квоту|src/services/mapsKey.ts:8|
|VITE_TELEGRAM_HANDLE|публичный|опция|имя канала от поддержки|сверить ссылку без отправки|src/components/ContactActions.tsx:8|
|FIRESTORE_EMULATOR_HOST|тест|локально|Firebase CLI, иначе риск неверной БД|loopback 8080|server/ledger.ts:37, server/ledger.ts:49|
|FIREBASE_AUTH_EMULATOR_HOST|тест|локально|Firebase CLI, изолирует пользователей|loopback 9099|tests/ledger.test.ts:15|
|E2E_BASE_URL|тест|локально|адрес тестового Vite|ответ локального стенда|tests/e2e/smoke.test.ts:10|
|E2E_PORT|тест|опция|порт runner|доступен до теста|tests/e2e/run.ts:4|
|E2E_CHROMIUM|тест|опция|локальный бинарник Playwright|headless launch|tests/e2e/smoke.test.ts:17, tests/e2e/smoke.test.ts:17|
|BANK_WIRE_BANK_NAME|сервер|банковский перевод|реквизиты по справке банка, отсутствие любого отключает перевод|сверить получателя без перевода|server/paymentConfig.ts:31|
|BANK_WIRE_SWIFT|сервер|банковский перевод|реквизиты по справке банка, отсутствие любого отключает перевод|сверить получателя без перевода|server/paymentConfig.ts:32|
|BANK_WIRE_ACCOUNT_NAME|сервер|банковский перевод|реквизиты по справке банка, отсутствие любого отключает перевод|сверить получателя без перевода|server/paymentConfig.ts:33|
|BANK_WIRE_ACCOUNT_NUMBER|сервер|банковский перевод|реквизиты по справке банка, отсутствие любого отключает перевод|сверить получателя без перевода|server/paymentConfig.ts:34|

### До допуска
- [ ] В Firebase Console создать независимые конфигурации Web App. Поля firebase-applet-config.json — projectId, appId, apiKey, authDomain, firestoreDatabaseId, storageBucket, messagingSenderId, measurementId, oAuthClientId, recaptchaSiteKey. Это публичная конфигурация. Сверить databaseId, bucket, Auth authorized domains, OAuth, ограничения ключей, квоты, опубликованные правила и индексы.
- [ ] Назначить минимальную серверную идентичность, сверить флаг ledger в тестовом проекте. Проверить отсутствие тестовых переключателей в релизе.
- [ ] Получить тестовый комплект Stripe и независимую подпись сессий. Пройти отказ, успех, повтор, возврат и реестр выплаты на sandbox.
- [ ] Для Maps ограничить домены и API. Для Gemini ограничить бюджет и доступ. Для неиспользуемых функций скрыть CTA.
- [ ] Утвердить банковские данные, валюту и контакты. Отдельный SMTP либо SMS credential в env не установлен как требование кода. Ссылка на WhatsApp не подтверждает доставку.
- [ ] Зафиксировать владельца и дату ротации каждого секрета. Проверять только признаки доступности сервисов.

[Поиск сигнатур](evidence/scan.json) охватил 478 исторических blob исходного коммита и предков и локальную сборку. Google key candidate встречается в конфигурации Firebase и сборке. По проверенным форматам приватных ключей совпадений не выявлено. Это не исключает иных форматов, удалённых веток, секретов в рабочих логах или опубликованных артефактах. Реальные значения и настройки внешних проектов не запрашивались.
