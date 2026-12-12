# Протокол испытаний

> [Приёмка 51](51-ACCEPTANCE.md) · 12.12.2026 · **NO-GO**. Для повторения пяти наборов на чистых эмуляторах добавлена команда npm run test:acceptance. См. отдельные результаты и ограничения. Ниже сохранён предыдущий срез.

ONESTOPSHOP · 418513e · 12.12.2026 · [Оглавление](00-EXECUTIVE-SUMMARY.md)

**198 из 198 штатных тестов прошли.** Отдельные проверки аудита содержат провалы. [Имена и результаты](test-results.json) · [Дополнительные измерения](evidence/) · [Сценарии](tests/).

|Группа|Запущено|PASS|FAIL|
|---|---|---|---|
|test:search|4|4|0|
|test:domain|83|83|0|
|test:server|14|14|0|
|test:e2e|6|6|0|
|rules|62|62|0|
|ledger|26|26|0|
|stor|3|3|0|

Node 24.22.3, Java 21, Linux, Chromium. CI проекта использует Node 22. Bun отсутствовал. npm установил зависимости из диапазонов package.json в отдельный каталог, подключённый временной ссылкой. Версии в evidence/npm.json, проверки с точным bun.lock не выполнялись. Сборка успешна за 9.43 с для Vite, tsc exit 0, ESLint 0 ошибок и одно предупреждение. В изначальной песочнице tsx получил EPERM на IPC. После разрешения локального запуска исходные проверки повторены без правок. CLI Firebase 14, эмуляторы Firestore 1.19.8, Storage 1.1.3.

### Воспроизведение
В отдельной копии без настоящих секретов использовать только demo-onestop. Установить зависимости проекта, firebase-tools@14, axe-core и lighthouse. В runtime аудита QA-инструменты находились в /tmp/qa, исполняемые файлы firebase и tsx должны быть в PATH. Для штатного e2e задать E2E_CHROMIUM на обёртку системного Chromium, передающую флаг `--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost`. Дополнительно ограничить исходящий трафик стенда loopback. Нельзя использовать рабочий Firebase.

```bash
D=docs/commercial-launch-audit
npm run build
npm run lint
npx eslint .
npm run test:domain
npm run test:server
npm run test:search
npm run test:e2e
firebase emulators:exec --project demo-onestop --only firestore 'tsx --test tests/rules.test.ts'
firebase emulators:exec --project demo-onestop --only storage 'tsx --test tests/storage.test.ts'
firebase emulators:exec --project demo-onestop --only firestore,auth 'tsx --test tests/ledger.test.ts'
firebase emulators:exec --project demo-onestop --only firestore "bash $D/tests/catalog.sh"
firebase emulators:exec --project demo-onestop --only firestore,auth "node --import tsx $D/tests/live.mts"
firebase emulators:exec --project demo-onestop --only firestore,auth "node --import tsx $D/tests/ops.mts"
node --import tsx "$D/tests/dates.mts"
python "$D/tests/scan.py"
NODE_ENV=production PORT=3199 node dist/server.cjs
# В другом терминале из корня
node docs/commercial-launch-audit/tests/browser.mjs
node docs/commercial-launch-audit/tests/search.mjs
lighthouse http://localhost:3199/ --chrome-flags='--headless --host-resolver-rules="MAP * ~NOTFOUND, EXCLUDE localhost"' --blocked-url-patterns='https://*' --only-categories=performance,accessibility,seo
```

browser и search используют production bundle без внешних запросов. Снимки отражают встроенный preview, не живой ассортимент. live и ops подменяют только инициализацию SDK на локальные Auth и Firestore и предоставляют тестовый вход в памяти Vite. Данные сохраняются настоящим эмулятором. Вход по паролю исключительно тестовый. catalog.sh извлекает функцию загрузки по строкам исходного SHA и использует синтетическую схему. Для другого SHA сначала проверить диапазоны. Скрипты аудита записывают наблюдения, код 0 сам по себе не означает PASS.

Первый запуск браузера с запрещённым резолвингом 127.0.0.1 повторён через localhost. Первоначальный селектор покупки захватывал соседнюю кнопку, повтор ограничен формой. Для live исключена перезагрузка Vite при записи отчёта и уточнён селектор карточки. Результаты финальных прогонов отдельно от штатных тестов. Никакие проверки приложения не ослаблялись.

### Открытое покрытие
BLOCKED без внешнего окружения — Google OAuth и восстановление, Stripe sandbox, карты, AI, реальные уведомления, права IAM, резервные копии, RUM. NOT TESTED — все пары фильтров, все формы UI, одновременные изменения, обновление во время оплаты, реальная потеря сети после отправки, ручной диктор, полный OWASP, многоязычная и юридическая проверка. Другие направления размечены в матрице. Вывод о production из локального запуска недопустим.
