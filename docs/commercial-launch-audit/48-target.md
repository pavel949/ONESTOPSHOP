# Проверка целевой конфигурации и запросов Firestore

**Локально PASS. Облако NOT TESTED.** Рабочая копия ONESTOPSHOP, ветка audit/acceptance-next. Без развёртывания, браузера, запросов к Firebase или Stripe. В [предыдущей сверке](FIREBASE-TARGET.md) было три индекса. Теперь их **четыре**. Добавленная пара stayId и status соответствует проверке доступности прямой аренды без фильтра unitId.

## Цель выпуска

[firebase.target.json](../../firebase.target.json) указывает на именованную базу из firebase-applet-config.json, [правила Firestore](../../firestore.rules), [индексы](../../firestore.indexes.json) и [правила Storage](../../storage.rules). Оба файла правил непустые. Локальная проверка вернула PASS для project, database, cliTarget, storageTarget, rulesFiles и compositeManifest. Для этой сверки ID взяты из клиентской конфигурации. Это проверяет внутреннее совпадение. Владелец должен независимо подтвердить назначение проекта, базы и бакета.

Клиент использует имя БД в [src/firebase.ts](../../src/firebase.ts#L7). Сервер допускает LEDGER_PROJECT_ID и при эмуляции выбирает (default) в [server/ledger.ts](../../server/ledger.ts#L40). Стандартный firebase.json без именованной цели оставить для эмуляторов. При вводе в эксплуатацию отдельно подтвердить серверные права и чтение appMeta/ledger.serverEnforced через [/readyz](../../server.ts#L49). Успешный healthz не подтверждает доступ к базе.

## Составные индексы

Сигнатуры сверены локально по коллекциям, порядку полей, области COLLECTION и направлению ASCENDING. Отдельная проверка Node assert подтвердила точный набор четырёх сигнатур и пустой fieldOverrides.

|Коллекция и поля в порядке манифеста|Запрос и назначение|
|---|---|
|bookings · status, createdAt|[ledger.ts:521](../../server/ledger.ts#L521) — просроченные pending, createdAt меньше границы|
|bookings · stayId, unitId, status|[ledger.ts:291](../../server/ledger.ts#L291) — занятые лоты проекта с фильтром in по состоянию|
|invoices · paymentReference, userId|[ledger.ts:311](../../server/ledger.ts#L311), [подтверждение:621](../../server/ledger.ts#L621), [offline.ts:184](../../server/offline.ts#L184), [stripe.ts:89](../../server/stripe.ts#L89), [stripeReview.ts:60](../../server/stripeReview.ts#L60) — счета сессии конкретного пользователя|
|bookings · stayId, status|[rentalQuote.ts:66](../../server/rentalQuote.ts#L66) — пересечения прямой аренды. Трёхпольный индекс содержит дополнительный unitId между этими полями|

Остаются две пары равенств без явного композитного индекса. [relocationTasks](../../src/services/firestoreService.ts#L360) использует userId и destinationId, [developers](../../src/services/projectChain.ts#L25) использует status и destinationId. Firestore может объединять однополевые индексы при простых равенствах. Эти пары не классифицированы как доказанный отказ. На стенде проверить обе с заполненными полями и действующими настройками индексации. Для [очереди Stripe](../../server/ledger.ts#L735) сортировка createdAt и ID идёт по убыванию, для [блокировок](../../server/rentalQuote.ts#L48) читается диапазон ID. Проверить вторую страницу и границы диапазона. Статическое сопоставление не доказывает готовность удалённых индексов или отсутствие других динамических сочетаний.

## Прогоны

На Node 24.22.3 из корня проекта. Первая попытка в ограниченном процессе дала 2/4 checkStripe из-за пустого stdout двух дочерних процессов. Первый checkSettlement прерван после зависания. Подтверждён запрет listen EPERM на 127.0.0.1. При повторе с доступом к локальным подпроцессам и loopback без изменения тестов получены следующие результаты. Для Firebase учтён первый успешный запуск.

|Набор|Пройдено|
|---|---:|
|checkFirebaseTarget|6/6|
|checkStripe|4/4|
|checkSettlement|2/2|
|checkReadiness|5/5|
|cardConfig|2/2|
|ledgerHealth|2/2|
|Всего по последнему результату каждой группы|21/21|

```bash
node scripts/checkFirebaseTarget.mjs --config firebase.target.json --project "$APP_PROJECT" --database "$APP_DATABASE"
for f in tests/checkFirebaseTarget.test.mjs tests/checkStripe.test.mjs tests/checkSettlement.test.mjs tests/checkReadiness.test.mjs tests/cardConfig.test.ts tests/ledgerHealth.test.ts; do
  node --import tsx --test --test-isolation=none "$f" || exit 1
done
```

До допуска отдельно проверить опубликованные правила по содержимому, состояние READY индексов и реальные запросы на согласованном стенде. Использовать [инструкцию для разрешённой проверки](FIREBASE-TARGET.md). Скрипт сравнивает набор строго, поэтому дополнительные индексы сначала нужно изучить. Автоматически удалять их нельзя. Локальные результаты не подтверждают облачные права, готовность ключей, банковские операции или доставку оповещений.
