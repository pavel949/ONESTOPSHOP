# 47. Повторная модерация услуг поставщика

12 декабря 2026, ONESTOPSHOP, рабочая ветка `audit/acceptance-next`. **19/19 PASS** в локальном Firestore. Для всего пути через сайт статус PARTIAL. Тест не открывал браузер и не отправлял уведомлений.

## Что подтверждено

В [новом тесте](../../tests/newSupplier.test.ts) пройдены 11 категорий `serviceProviders` и шесть единиц тарификации `catalogOfferings` в активном разделе услуг. Это 17 отдельных сценариев для двух разных схем данных. По каждому проверены шесть состояний документа, всего 102 проверки состояния в основном цикле.

| Состояние | Исполнитель | Цена USD | Гость видит предложение в поиске на Бали |
|---|---|---:|---|
| Создание pending | Поставщик | 20 | Нет |
| Отказ rejected | Администратор | 20 | Нет |
| Исправление названия, описания и цены при rejected | Поставщик | 35 | Нет |
| Возврат в pending | Администратор | 35 | Нет |
| Публикация approved | Администратор | 35 | Один раз с новым названием и ценой |
| Снятие rejected | Администратор | 35 | Нет |

После каждого перехода проверены документ поставщика, публичный запрос approved и результат `federatedSearch` по уникальному фрагменту названия в RU/EN. При выборе Пхукета совпадений нет. Для поставщиков проверены также значок верификации и текстовый тариф. Переход прямо из rejected в approved, возврат на проверку по старой редакции, одобрение по исходному pending и применение reject к опубликованной версии отклонены.

Отдельные сценарии подтвердили, что при одновременных approve и reject по одной версии фиксируется одно решение, второе получает stale. Если раздел отсутствует, создание черновика допустимо, публикация через `changePublication` завершается inactive, черновик сохраняется.

## Операционное ограничение

Во всех 17 случаях продавец смог исправить отклонённую запись, но его собственный переход rejected → pending получил permission-denied. Только администратор вернул запись на проверку. Это соответствует [текущей панели](../../src/components/SupplierPublications.tsx#L107) и [правилам](../../firestore.rules#L1312), включая [вторую коллекцию](../../firestore.rules#L1768). Бизнесу нужна очередь исправленных предложений, ответственный и срок ответа. Проверить уведомление модератора и видимость исправлений в очереди через интерфейс следует отдельно. Снятие означает обратимый rejected, отдельного статуса архива в этом цикле нет.

## Среда и воспроизведение

Firestore Emulator 1.19.8, Firebase CLI 14.27.0, Node 24.22.3. Использованы синтетические контексты rules-unit-testing. Обход правил применялся только для начальной регистрации модераторов и раздела. Все операции с предложениями выполнялись с правилами из проекта. Auth Emulator был запущен, вход через Auth SDK не проверялся. Первая попытка в изолированном процессе не смогла запустить локальные порты, а отдельный запуск теста завершился до получения результатов сценариев. Ниже результат успешного запуска с разрешённым локальным соединением. Эмуляторы остановлены.

SHA-256 правил `d63739f8eaf6c4b20a7b99e651276c51bb034f946a9b915c9dbb5ac5c1ac6bfc`. Команды из корня при установленных Firebase CLI и зависимостях проекта.

```bash
sandbox=$(mktemp -d)
cp firestore.rules "$sandbox/"
sed -e 's/8585/8782/' -e 's/9595/9782/' -e 's/9655/9682/' -e 's/4465/4482/' -e 's/4565/4582/' firebase.direct-test.json > "$sandbox/firebase.json"
(cd "$sandbox" && firebase emulators:start --project demo-onestop --only firestore,auth)
# Во втором терминале из корня
FIRESTORE_EMULATOR_HOST=127.0.0.1:8782 node --import tsx --test tests/newSupplier.test.ts
```

## Протокол

```text
✔ legal — reject, revise, resubmit, publish, withdraw (10209.517589ms)
✔ tax — reject, revise, resubmit, publish, withdraw (744.183907ms)
✔ visa — reject, revise, resubmit, publish, withdraw (700.364433ms)
✔ cleaning — reject, revise, resubmit, publish, withdraw (459.235133ms)
✔ driver — reject, revise, resubmit, publish, withdraw (367.172684ms)
✔ tutor — reject, revise, resubmit, publish, withdraw (451.426006ms)
✔ fast_track — reject, revise, resubmit, publish, withdraw (442.264036ms)
✔ transfer — reject, revise, resubmit, publish, withdraw (395.354686ms)
✔ household — reject, revise, resubmit, publish, withdraw (516.155048ms)
✔ business — reject, revise, resubmit, publish, withdraw (313.632078ms)
✔ auto_rental — reject, revise, resubmit, publish, withdraw (241.426051ms)
✔ per_trip — reject, revise, resubmit, publish, withdraw (342.79998ms)
✔ per_day — reject, revise, resubmit, publish, withdraw (385.215849ms)
✔ per_hour — reject, revise, resubmit, publish, withdraw (496.447128ms)
✔ per_person — reject, revise, resubmit, publish, withdraw (513.96424ms)
✔ per_visit — reject, revise, resubmit, publish, withdraw (525.547542ms)
✔ monthly — reject, revise, resubmit, publish, withdraw (584.078056ms)
✔ simultaneous conflicting moderation decisions commit once (874.132602ms)
✔ missing vertical prevents approval while preserving the pending draft (107.355048ms)
ℹ tests 19
ℹ suites 0
ℹ pass 19
ℹ fail 0
ℹ cancelled 0
ℹ skipped 0
ℹ todo 0
ℹ duration_ms 19661.250102
```
