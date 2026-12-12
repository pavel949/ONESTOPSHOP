# Приёмка по доказательствам на 9be56e7

**NO-GO.** Услуги прошли локальную проверку исполнения и разрешения спора. Приложение умеет записывать оплату поставщику. Реальность платежа и выписки эта запись не доказывает. Проверки карты у провайдера, рабочей инфраструктуры, полного доступа по ролям и облачного восстановления остаются открытыми.

**77.25/100** по накопленным локальным доказательствам, 85/112 критериев (75.89 %). Это нижняя граница при сохранении прежних результатов. Только для **42/112** (37.5 %) удалось сопоставить доказательства последней серии без переноса старых результатов. Их вклад 36.5/100. Разница показывает зависимость оценки от старых проверок. Она не измеряет ухудшение приложения. Точный балл актуальной сборки неизвестен. Уверенность в коммерческой готовности низкая, в решении отложить запуск высокая.

## Метод

Срез Git ONESTOPSHOP `9be56e714adb0618daad7c3be45664444742df58`. Изменения в рабочем дереве не учитывались. После [тестового протокола](evidence/release-checks.json) a536e97 до 9be56e7 менялись документация и CI. Исходные результаты групп на 6af3d03 дополнены повтором финансовой группы и сборки на a536e97. Сумма последних успешных результатов девяти групп равна 301. Первый прогон финансов 50/51, повтор 51/51. Дополнительные три прогона исключены. [CI](../../.github/workflows/ci.yml) пропускает этапы Chromium на push с меткой [no-browser]. Это условие не отключает Chromium для pull_request. [CI для 9be56e7](https://github.com/pavel949/ONESTOPSHOP/actions/runs/48927816132) завершился успешно без Chromium.

Выполнена сверка протоколов и сценариев, без запуска браузера, сети и новых тестов приложения. Пересчёт из корня репозитория с Python 3 и доступной историей Git

```sh
python3 docs/commercial-launch-audit/37-recompute.py
```

[Генератор](37-recompute.py) проверяет совпадение имён 112 критериев и весов в двух исходных файлах, пересчитывает обе старые оценки, сверяет сумму групп и формирует этот отчёт и [JSON](release-scorecard.json). Привязка протоколов к критериям выполнена вручную и записана в генераторе. По одной лишь сумме успешных тестов баллы не присваивались. В группе без полного журнала сопоставлен состав заданий package.json и тексты тестов с протоколом группы. Детализация проверки каждого утверждения ограничена этим допущением.

[Первичная оценка](18-COMMERCIAL-READINESS-SCORECARD.md) 49,875, [предыдущая](23-PLATFORM-REASSESSMENT.md) 75,5. Каждый подтверждённый критерий даёт вес направления / 8. UNKNOWN и FAIL дают 0. Верхняя граница предполагает успех всех UNKNOWN. Повторяющиеся критерии, включая KYC, сохранились для сопоставимости. В накопительном срезе 85 PASS, 0 FAIL и 27 UNKNOWN, в последней серии 42 PASS, 0 FAIL и 70 UNKNOWN. Это статусы критериев узкой шкалы. Внешние конфигурационные проверки не прошли полностью (Stripe 3/9, расчёты 3/10). Провайдер не проверен. Пределы 77,25–100 и 36,5–100 условны, не являются прогнозом. Взвешенное покрытие равно нижней границе соответствующего среза в процентах.

Три новых зачёта относительно отчёта 23

* 1.6 · Спор прямого заказа блокирует приёмку до решения оператора. Закрытие чарджбэка Stripe не проверено. [36](36-RELEASE-DECISION.md) · [release-checks](evidence/release-checks.json) · [direct.test](../../tests/direct.test.ts) · [offline.test](../../tests/offline.test.ts)
* 12.7 · Два восстановления по 13 документов только в Firestore Emulator. [35](35-RESTORE.md)
* 14.8 · Принятие, выполнение услуги, спор и подтверждение покупателем через локальный API. [36](36-RELEASE-DECISION.md) · [release-checks](evidence/release-checks.json) · [offline.test](../../tests/offline.test.ts)

Проверка синтетической CSV не доказывает сверку с банком. Запись выплаты не подтверждает перевод партнёру. Тайм-аут readiness не измеряет работу продукта на медленной сети. Загрузка 10000 лотов не подтверждает прохождение 10000 карточек проекта в интерфейсе. Смена ветки, сборка и отсутствие ошибок в последних тестах не обновляют прежнюю приёмку интерфейсов.

## Оценки

Накоплено и серия — баллы из 100 в направлении. Проверено — число критериев из восьми в каждом срезе соответственно. Ноль в последней серии означает отсутствие засчитанного подтверждения. Детали всех 112 строк и их источников находятся в checks файла JSON.

|Направление|Вес|Накоплено|Серия|Проверено|Исторические материалы|
|---|---:|---:|---:|---:|---|
|Продукт|7|62.5|37.5|5 / 3|[21](21-P0-P1-RETEST.md) · [23](23-PLATFORM-REASSESSMENT.md) · [28](28-SUPPLIER.md)|
|Главная|10|87.5|0|7 / 0|[21](21-P0-P1-RETEST.md) · [23](23-PLATFORM-REASSESSMENT.md) · [24](24-UX.md)|
|Маркетплейсы|12|75|25|6 / 2|[21](21-P0-P1-RETEST.md) · [23](23-PLATFORM-REASSESSMENT.md) · [24](24-UX.md)|
|Путь и UX|9|87.5|12.5|7 / 1|[21](21-P0-P1-RETEST.md) · [23](23-PLATFORM-REASSESSMENT.md) · [27-history](27-history.md)|
|UI|6|87.5|0|7 / 0|[06](06-UX-UI-AUDIT.md) · [24](24-UX.md) · [renders](evidence/renders.json)|
|Наполнение|9|75|62.5|6 / 5|[21](21-P0-P1-RETEST.md) · [23](23-PLATFORM-REASSESSMENT.md) · [28](28-SUPPLIER.md)|
|Администрирование|9|87.5|50|7 / 4|[21](21-P0-P1-RETEST.md) · [23](23-PLATFORM-REASSESSMENT.md) · [metrics](evidence/after-p1/metrics.json)|
|Код|7|75|62.5|6 / 5|[12](12-CODE-QUALITY-AUDIT.md) · [21](21-P0-P1-RETEST.md) · [23](23-PLATFORM-REASSESSMENT.md)|
|Firebase|7|75|62.5|6 / 5|[21](21-P0-P1-RETEST.md) · [23](23-PLATFORM-REASSESSMENT.md) · [26](26-FINANCE.md)|
|Безопасность|9|75|62.5|6 / 5|[21](21-P0-P1-RETEST.md) · [26](26-FINANCE.md)|
|Скорость|5|50|0|4 / 0|[23](23-PLATFORM-REASSESSMENT.md) · [25](25-OPS.md) · [performance](evidence/after-p1/performance.json)|
|Тесты и эксплуатация|5|75|62.5|6 / 5|[21](21-P0-P1-RETEST.md) · [23](23-PLATFORM-REASSESSMENT.md) · [25](25-OPS.md)|
|Международность|3|87.5|37.5|7 / 3|[24](24-UX.md) · [25](25-OPS.md) · [23](23-PLATFORM-REASSESSMENT.md)|
|Коммерция|2|62.5|50|5 / 4|[21](21-P0-P1-RETEST.md) · [23](23-PLATFORM-REASSESSMENT.md) · [26](26-FINANCE.md)|

Производные индексы по формулам отчёта 18, повторно в итог не входят.

|Индекс|Накоплено|Серия|
|---|---:|---:|
|Homepage|87.5|0|
|Marketplace|75|25|
|Search|81.25|12.5|
|Customer|87.5|12.5|
|Supplier|81.25|56.25|
|Admin|87.5|50|
|CRM|87.5|31.25|
|Dashboard|75|50|
|DataEntry|75|62.5|
|Integration|68.75|50|
|Firebase|75|62.5|
|Security|75|62.5|
|Mobile|68.75|0|
|International|87.5|37.5|
|Scalability|62.5|31.25|
|Commercial|62.5|50|

## Все P0 и P1 из двух исходных реестров

[Первый реестр](defects.csv) и [углублённый](deep-defects.csv) содержат 2 P0 и 18 P1. LOCAL означает локальное свидетельство выполнения указанного узкого условия. PARTIAL означает частичное соответствие исходному условию повтора. Эти статусы не объявляют дефект повторно воспроизведённым или окончательно закрытым. Значения исходного поля приёмки сохранены в JSON.

* P0 — 1 LOCAL, 1 PARTIAL. Повторить изменение списка во время активной подписки.
* P1 — 5 LOCAL, 13 PARTIAL. Перепроверить все запускаемые функции на одном стенде.
* Реестр ограничен исходными ID. Новые риски из отчёта 36 не получили произвольных номеров. Точное число открытых дефектов на текущей сборке неизвестно.

|ID|Приоритет|Состояние|Проверка и остаток|Доказательства|
|---|---|---|---|---|
|OSS-01|P0|LOCAL|Пусто → проверка → одобрено → скрыто дали 0/0/1/0, offlineAlert=true. Проверить реальные записи и режим сборки.|[21](21-P0-P1-RETEST.md) · [28](28-SUPPLIER.md) · [retest](evidence/retest.json)|
|OSS-02|P1|PARTIAL|Пустой запрос объяснён. Один символ оставил главную, явная подсказка для него отдельно не подтверждена.|[21](21-P0-P1-RETEST.md) · [23](23-PLATFORM-REASSESSMENT.md) · [markets](evidence/after-p1/markets.json)|
|OSS-03|P1|PARTIAL|Четыре гостя и дата проверялись в турах. Нужна аренда с теми же датами после изменения heroSearch.|[21](21-P0-P1-RETEST.md) · [24](24-UX.md) · [34](34-NEXT-ACCEPTANCE.md)|
|OSS-04|P1|PARTIAL|Back и обновление проверялись выборочно. Повторить оба действия в каждом из пяти режимов.|[21](21-P0-P1-RETEST.md) · [retest-search](evidence/retest-search.json)|
|OSS-05|P1|LOCAL|Последний ID и уникальность до 10000 проектов проверены. Импорт лотов 36 не заменяет повтор каталога.|[21](21-P0-P1-RETEST.md) · [retest](evidence/retest.json)|
|OSS-06|P0|PARTIAL|121 обращение, 101 бронь при чтении и подписке. Обе выборки броней после записи. Проверить новую бронь после начала подписки.|[21](21-P0-P1-RETEST.md) · [retest](evidence/retest.json) · [ops](tests/ops.mts)|
|OSS-07|P1|PARTIAL|101 счёт и месячные срезы USD. Нет независимой сверки полного периода и валют с банком.|[21](21-P0-P1-RETEST.md) · [34](34-NEXT-ACCEPTANCE.md) · [36](36-RELEASE-DECISION.md) · [metrics](evidence/after-p1/metrics.json)|
|OSS-08|P1|LOCAL|Проверены конец января, високосный февраль и ночи. Подтвердить правило договором.|[21](21-P0-P1-RETEST.md) · [36](36-RELEASE-DECISION.md) · [realEstate.test](../../tests/realEstate.test.ts)|
|OSS-09|P1|LOCAL|После 350 восстановлено 351, позднее импортировано 10000 с 30 записями журнала. Проверить закрытие окна.|[21](21-P0-P1-RETEST.md) · [36](36-RELEASE-DECISION.md) · [release-checks](evidence/release-checks.json)|
|OSS-10|P1|LOCAL|Синтетический отказ обезличен. Перепроверить журналы текущего развёртывания.|[21](21-P0-P1-RETEST.md) · [retest](evidence/retest.json)|
|OSS-11|P1|PARTIAL|Медиана лабораторного LCP 2,05 с. Полевой p75 отсутствует.|[23](23-PLATFORM-REASSESSMENT.md) · [performance](evidence/after-p1/performance.json)|
|OSS-17|P1|PARTIAL|Повтор ID дал одну запись, новое намерение создало ещё одну. Проверить потерю ответа сервера и повтор после перезагрузки.|[21](21-P0-P1-RETEST.md) · [ops](tests/ops.mts)|
|OSS-18|P1|PARTIAL|Счётчики 5/5/7. Проверить минимумы и ID по трём городам.|[23](23-PLATFORM-REASSESSMENT.md) · [markets](evidence/after-p1/markets.json)|
|OSS-19|P1|PARTIAL|Найдены катамаран и уборка. Проверить обе фразы в обеих локалях.|[23](23-PLATFORM-REASSESSMENT.md) · [markets](evidence/after-p1/markets.json)|
|OSS-20|P1|LOCAL|Яхта и катамаран скрыты 2 июня, видны 1 и 3 июня. Не доказана синхронизация внешнего календаря.|[23](23-PLATFORM-REASSESSMENT.md) · [dates](evidence/after-p1/dates.json)|
|OSS-21|P1|PARTIAL|401/401 у трёх ролей. Повторить 51, 201 и сверить уникальные ID на каждой границе.|[23](23-PLATFORM-REASSESSMENT.md) · [volume](evidence/after-p1/volume.json)|
|OSS-22|P1|PARTIAL|u0 и u99 исправлены до 42. Нужны последняя запись и одновременная правка.|[23](23-PLATFORM-REASSESSMENT.md) · [backoffice](evidence/after-p1/backoffice.json)|
|OSS-23|P1|PARTIAL|152 партнёра видны. Проверить 151 и открытие последнего профиля.|[23](23-PLATFORM-REASSESSMENT.md) · [volume](evidence/after-p1/volume.json)|
|OSS-24|P1|PARTIAL|При нуле отзывов балл скрыт. Нужны один и два отзыва.|[23](23-PLATFORM-REASSESSMENT.md) · [control](evidence/after-p1/control.json)|
|OSS-25|P1|PARTIAL|В очереди только pending. Проверить исчезновение после завершения и сохранение в истории.|[23](23-PLATFORM-REASSESSMENT.md) · [backoffice](evidence/after-p1/backoffice.json)|

## 37 разделов

DOCUMENTED подтверждает наличие решения, протокола или расчёта. HISTORICAL означает устаревший план. PARTIAL означает незавершённую проверку. Подтверждение материала не гарантирует готовность соответствующей функции. Очередь A — обязательные условия допуска, B — до переоценки, C — сопровождение.

|§|Раздел|Статус|Очередь|Свидетельства|Следующая проверка|Материалы|
|---|---|---|---|---|---|---|
|1|Цель аудита|PARTIAL|A|Сопоставлены изменения кода, тесты и решение. Браузер на паузе|Повторить независимую приёмку неизменяемого кандидата|[00](00-EXECUTIVE-SUMMARY.md) · [22](22-DEEP-ACCEPTANCE.md) · [31](31-DIRECT-COMMISSIONS.md) · [36](36-RELEASE-DECISION.md)|
|2|Продукт|PARTIAL|B|Прямые услуги, касса платформы и отдельный адаптер Stripe|Утвердить матрицу рынков и доступных способов оплаты|[01](01-ARCHITECTURE-MAP.md) · [02](02-FUNCTIONAL-INVENTORY.md) · [31](31-DIRECT-COMMISSIONS.md) · [33](33-STRIPE.md) · [36](36-RELEASE-DECISION.md)|
|3|Исходное состояние|PARTIAL|B|Дельта после a536e97 проверена по Git. Менялись отчёты и CI|Актуализировать инвентарь API и сущностей после доработки Stripe|[01](01-ARCHITECTURE-MAP.md) · [files](evidence/files.csv) · [31](31-DIRECT-COMMISSIONS.md) · [34](34-NEXT-ACCEPTANCE.md) · [36](36-RELEASE-DECISION.md)|
|4|Бизнес-модель|PARTIAL|A|Есть локальные тесты двух моделей, частичного возврата и удержания спорных сумм|Согласовать налоги, финальные проводки и закрытие претензий|[29](29-OFFLINE-OPERATIONS.md) · [31](31-DIRECT-COMMISSIONS.md) · [34](34-NEXT-ACCEPTANCE.md) · [36](36-RELEASE-DECISION.md)|
|5|Главная|PARTIAL|B|Уточнены вместимость, месячные ставки и маршрутизация покупки. Доменная проверка|Повторить поиск с главной, 30 ночей, сброс, возврат, Places и заказ на мобильном|[03](03-HOMEPAGE-AUDIT.md) · [23](23-PLATFORM-REASSESSMENT.md) · [24](24-UX.md) · [34](34-NEXT-ACCEPTANCE.md) · [36](36-RELEASE-DECISION.md)|
|6|Маркетплейсы|PARTIAL|B|11 тестов поиска, включая фильтры покупки и ограничения вместимости|Сверить каждый фильтр и комбинации по ID с БД, календарём и карточкой|[04](04-MARKETPLACE-AUDIT.md) · [23](23-PLATFORM-REASSESSMENT.md) · [dates](evidence/after-p1/dates.json) · [34](34-NEXT-ACCEPTANCE.md) · [36](36-RELEASE-DECISION.md)|
|7|Пути ролей|PARTIAL|A|История и три роли проверялись ранее. Новые серверные тесты без Chromium|21 сценарий на одном стенде, включая восстановление входа, продажу, возврат и уведомление|[05](05-USER-JOURNEY-AUDIT.md) · [27-history](27-history.md) · [31](31-DIRECT-COMMISSIONS.md) · [34](34-NEXT-ACCEPTANCE.md) · [36](36-RELEASE-DECISION.md)|
|8|UX|PARTIAL|B|Проверяли смену языка, гостей и неверную сумму|Восстановить черновики и проверить повтор после обрыва на каждой форме|[06](06-UX-UI-AUDIT.md) · [24](24-UX.md) · [31](31-DIRECT-COMMISSIONS.md)|
|9|UI|PARTIAL|B|Новый цикл проверял разные роли на 390/768/1280 px|Повторить каждую роль на 360/390/430/768/1024/1280/1440/1920 px|[renders](evidence/renders.json) · [24](24-UX.md) · [31](31-DIRECT-COMMISSIONS.md)|
|10|Ввод данных|PARTIAL|B|100, 1000, 10000 лотов с журналами 1/3/30, восстановление на 1000 через SDK|Через UI проверить подтверждения по 2000, закрытие окна, конфликт записи, фото, модерацию и архив|[07](07-DATA-ENTRY-AUDIT.md) · [28](28-SUPPLIER.md) · [34](34-NEXT-ACCEPTANCE.md) · [36](36-RELEASE-DECISION.md)|
|11|Администрирование|PARTIAL|B|Очередь споров Stripe проверена через API с ограничением роли и страницами|Проверить кабинет, историю действий и регламент закрытия спора без подмены состояний|[08](08-ADMIN-CRM-DASHBOARD-AUDIT.md) · [23](23-PLATFORM-REASSESSMENT.md) · [31](31-DIRECT-COMMISSIONS.md) · [36](36-RELEASE-DECISION.md)|
|12|CRM и отчётность|PARTIAL|A|Исправлен подсчёт обращений. Локальная сверка USD по CSV в пределах загруженных заказов|Пройти путь каждого канала в CRM. Сверить весь реестр с независимой выпиской|[crm](evidence/after-p1/crm.json) · [metrics](evidence/after-p1/metrics.json) · [31](31-DIRECT-COMMISSIONS.md) · [34](34-NEXT-ACCEPTANCE.md) · [36](36-RELEASE-DECISION.md)|
|13|Архитектура|PARTIAL|B|Сериализация доставки на сессию в одном процессе, транзакции между процессами|Проверить конкуренцию нескольких инстансов и обновить карту зависимостей|[01](01-ARCHITECTURE-MAP.md) · [12](12-CODE-QUALITY-AUDIT.md) · [31](31-DIRECT-COMMISSIONS.md) · [36](36-RELEASE-DECISION.md)|
|14|Firebase|PARTIAL|A|74 теста правил, 3 Storage, 10000 записей, восстановление Firestore Emulator|Подтвердить правила именованной БД, индексы, права файлов, стоимость и лимиты|[09](09-FIREBASE-AUDIT.md) · [26](26-FINANCE.md) · [direct-tests](evidence/direct-tests.json) · [35](35-RESTORE.md) · [36](36-RELEASE-DECISION.md)|
|15|Безопасность|PARTIAL|A|Проверены права на очередь, подписи, блокировка при недоступном ledger|Подтвердить всю матрицу доступа и политику окружения|[10](10-SECURITY-AUDIT.md) · [26](26-FINANCE.md) · [31](31-DIRECT-COMMISSIONS.md) · [34](34-NEXT-ACCEPTANCE.md) · [36](36-RELEASE-DECISION.md)|
|16|Секреты|PARTIAL|A|Локальные конфигурационные проверки Stripe 3/9, расчёты 3/10. Без секретов|Проверить изолированные настройки выбранных методов. Stripe test обязателен для карт|[11](11-SECRETS-AND-INTEGRATIONS.md) · [30](30-OWNER-SETUP.md) · [direct-tests](evidence/direct-tests.json) · [33](33-STRIPE.md) · [36](36-RELEASE-DECISION.md)|
|17|AI|PARTIAL|B|Проверены ответы без ключа. Живая модель BLOCKED|Проверить качество, затраты, персональные данные и тайм-ауты либо отключить|[25](25-OPS.md) · [27-ai-results](27-ai-results.json)|
|18|Код|PARTIAL|C|Сборка и типы прошли. Предупреждения о публичном чтении фото и размере сборки|Проверить покрытие ESLint, сложность, неиспользуемые пути и циклы|[12](12-CODE-QUALITY-AUDIT.md) · [26](26-FINANCE.md) · [direct-tests](evidence/direct-tests.json) · [36](36-RELEASE-DECISION.md)|
|19|Скорость|PARTIAL|B|Импорт 10000 лотов за 56,439 с локально. Нет нового браузерного замера|Проверить нагрузку, память, пиковую очередь и полевые LCP/INP/CLS|[13](13-PERFORMANCE-AUDIT.md) · [performance](evidence/after-p1/performance.json) · [31](31-DIRECT-COMMISSIONS.md) · [36](36-RELEASE-DECISION.md)|
|20|Международность|PARTIAL|B|RU/EN сохранялись, прямые расчёты в USD|Проверить валюты, адреса, локальные даты, часовые пояса и возвраты|[14](14-SEO-GEO-INTERNATIONALIZATION.md) · [24](24-UX.md) · [31](31-DIRECT-COMMISSIONS.md)|
|21|SEO и GEO|PARTIAL|B|Express различал 404 и 503, выдавал языковые ссылки|На хостинге проверить снятые записи, индексацию, превью и URL городов|[14](14-SEO-GEO-INTERNATIONALIZATION.md) · [25](25-OPS.md) · [ops-after](evidence/ops-after.json)|
|22|Доступность|PARTIAL|B|Повтор axe охватил два правила на шести страницах в деморежиме|Полный axe, клавиатура, фокус, диктор и ошибки новых кабинетов|[06](06-UX-UI-AUDIT.md) · [24](24-UX.md)|
|23|Финансы|PARTIAL|A|51 финансовый тест после повтора. Спор удерживает выплату. Stripe test не запускался|Подтвердить независимую выписку, тестовые webhooks, возврат, сторно и закрытие спора|[26](26-FINANCE.md) · [29](29-OFFLINE-OPERATIONS.md) · [31](31-DIRECT-COMMISSIONS.md) · [offline-tests](evidence/offline-tests.json) · [direct-tests](evidence/direct-tests.json) · [33](33-STRIPE.md) · [34](34-NEXT-ACCEPTANCE.md) · [36](36-RELEASE-DECISION.md)|
|24|Отказы|PARTIAL|A|Первый прогон 50/51, после исправления 51/51. Дополнительные повторы исключены|Проверить конкуренцию инстансов, потерю подтверждения, токен и одновременное изменение цены|[25](25-OPS.md) · [26](26-FINANCE.md) · [31](31-DIRECT-COMMISSIONS.md) · [36](36-RELEASE-DECISION.md)|
|25|Эксплуатация|PARTIAL|A|Два импорта 13/13 в эмуляторе. CI ограничивает Chromium на push с меткой, не на PR|Подтвердить фактический CI, резервирование Auth и Storage, RPO/RTO, оповещения и откат|[19](19-LAUNCH-CHECKLIST.md) · [25](25-OPS.md) · [31](31-DIRECT-COMMISSIONS.md) · [35](35-RESTORE.md) · [36](36-RELEASE-DECISION.md) · [ci](../../.github/workflows/ci.yml)|
|26|Правовые процессы|PARTIAL|A|Есть вопросы юристу и сценарий спора|Подтвердить условия, согласия, возвраты, копию и удаление данных, жалобы по юрисдикциям|[19](19-LAUNCH-CHECKLIST.md) · [27](27-MASTER-COVERAGE.md) · [30](30-OWNER-SETUP.md) · [31](31-DIRECT-COMMISSIONS.md)|
|27|Тесты|PARTIAL|A|Сумма последних результатов групп 301. Браузер на паузе|Повторить полный комплект на одном SHA, сохранить сырые логи и браузерные свидетельства после снятия паузы|[15](15-TEST-RESULTS.md) · [direct-tests](evidence/direct-tests.json) · [36](36-RELEASE-DECISION.md) · [release-checks](evidence/release-checks.json)|
|28|Общий балл|DOCUMENTED|B|Пересчитаны 112 критериев в двух срезах, неизвестные не дают баллов|Обновить после единого прогона|[18](18-COMMERCIAL-READINESS-SCORECARD.md) · [23](23-PLATFORM-REASSESSMENT.md) · [readiness-after-p1](readiness-after-p1.json) · [36](36-RELEASE-DECISION.md)|
|29|Частные оценки|DOCUMENTED|B|Пересчитаны 16 производных индексов по первоначальным формулам|Проверить кабинеты и новые расчёты перед бизнес-решением|[18](18-COMMERCIAL-READINESS-SCORECARD.md) · [23](23-PLATFORM-REASSESSMENT.md)|
|30|Дефекты|PARTIAL|A|Сопоставлены 2 P0 и 18 P1 с условиями первоначального повтора|Закрыть остаток в таблице 37 и повторить на кандидате|[16](16-DEFECT-REGISTER.md) · [defects](defects.csv) · [deep-defects](deep-defects.csv) · [23](23-PLATFORM-REASSESSMENT.md) · [36](36-RELEASE-DECISION.md)|
|31|Матрица функций|PARTIAL|B|Матрица 218 строк предшествует изменениям Stripe, импорта и отчётов|Дополнить реестр новыми функциями и отдельными результатами UI, API, прав и БД|[functional-matrix](functional-matrix.csv) · [27-evidence-matrix](27-evidence-matrix.csv) · [27-history](27-history.md) · [31](31-DIRECT-COMMISSIONS.md) · [34](34-NEXT-ACCEPTANCE.md) · [36](36-RELEASE-DECISION.md)|
|32|Полномочия|DOCUMENTED|C|Использованы локальные протоколы, пауза браузера учтена|Требовать отдельное разрешение перед публикацией|[27](27-MASTER-COVERAGE.md) · [31](31-DIRECT-COMMISSIONS.md) · [direct-tests](evidence/direct-tests.json) · [35](35-RESTORE.md) · [36](36-RELEASE-DECISION.md)|
|33|Материалы|DOCUMENTED|C|Документы 00–20, четыре реестра и evidence присутствуют|Архивировать новые результаты отдельно с SHA|[00](00-EXECUTIVE-SUMMARY.md) · [20](20-FINAL-GO-NO-GO.md) · [test-results](test-results.json) · [readiness-scorecard](readiness-scorecard.json)|
|34|План|HISTORICAL|B|Исходные шесть этапов дополнены условиями допуска|Обновить трудоёмкость и сроки по остаткам|[17](17-REMEDIATION-ROADMAP.md) · [30](30-OWNER-SETUP.md) · [31](31-DIRECT-COMMISSIONS.md) · [36](36-RELEASE-DECISION.md)|
|35|Решение|DOCUMENTED|A|NO-GO. Порог не достигнут, обязательные условия остаются открыты|Подтвердить все обязательные условия и минимум 90|[19](19-LAUNCH-CHECKLIST.md) · [20](20-FINAL-GO-NO-GO.md) · [23](23-PLATFORM-REASSESSMENT.md) · [31](31-DIRECT-COMMISSIONS.md) · [36](36-RELEASE-DECISION.md)|
|36|Отчёт владельцу|PARTIAL|B|Решение и пересчёт опубликованы в локальных документах|Подготовить единый итог с актуальными P2/P3 и ответами владельцу|[00](00-EXECUTIVE-SUMMARY.md) · [23](23-PLATFORM-REASSESSMENT.md) · [30](30-OWNER-SETUP.md) · [31](31-DIRECT-COMMISSIONS.md) · [36](36-RELEASE-DECISION.md)|
|37|Завершение|PARTIAL|A|Сверены 37 разделов по версии 9be56e7|Независимая итоговая приёмка не завершена|[21](21-P0-P1-RETEST.md) · [22](22-DEEP-ACCEPTANCE.md) · [23](23-PLATFORM-REASSESSMENT.md) · [31](31-DIRECT-COMMISSIONS.md) · [36](36-RELEASE-DECISION.md)|

## Условия решения

1. Настроить отдельную именованную БД и подтверждённые роли. Проверить отказ при потере серверного контроля. Сверить рабочий режим без демоданных.
2. Финансам подтвердить независимую ведомость, возврат, завершение спора, комиссию, выплату и повтор без двойного движения. Для карт обязателен Stripe test.
3. После снятия паузы пройти сквозные сценарии в браузере на одной версии. Приоритет у главной, поиска, ввода, администрирования и CRM. Подтвердить текущий статус каждого P0/P1.
4. Испытать мониторинг, восстановление и откат на стенде, завершить правовую проверку. Повторно принять по [условиям запуска](19-LAUNCH-CHECKLIST.md) при результате от 90/100 и выполнении всех обязательных требований.
