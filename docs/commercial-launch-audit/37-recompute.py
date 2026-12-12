"""Rebuild two local evidence views for a pinned commit. No network, browser or working-tree inputs."""
import csv
import io
import json
import subprocess
from collections import Counter
from pathlib import Path

BASE = '9be56e714adb0618daad7c3be45664444742df58'
OUT = Path(__file__).resolve().parent
DOC = 'docs/commercial-launch-audit/'


def git(*args):
    return subprocess.check_output(['git', *args], cwd=OUT, text=True).strip()


def load(name):
    return git('show', BASE + ':' + DOC + name)


def data(name):
    return json.loads(load(name))


files = set(git('ls-tree', '-r', '--full-tree', '--name-only', BASE).splitlines())
docs = {p[len(DOC):] for p in files if p.startswith(DOC)}
def ref(s):
    if s.isdigit():
        s = next(p for p in docs if p.startswith(s + '-') and p.endswith('.md'))
    if s.startswith('../../'):
        assert s[6:] in files, s
    else:
        assert s in docs, s
    return s


def refs(s):
    return [ref(k) for k in s.split()]


def links(paths):
    return ' · '.join('[' + (p[:2] if p[:2].isdigit() and p.endswith('.md') and p != '27-history.md'
                            else Path(p).stem) + '](' + p + ')' for p in paths)


old = data('readiness-scorecard.json')
prior = data('readiness-after-p1.json')
release = data('evidence/release-checks.json')
diff = git('diff', '--name-only', release['revision'], BASE).splitlines()
assert all(p.startswith(DOC) or p == '.github/workflows/ci.yml' for p in diff)
assert sum(s['passed'] for s in release['sets']) == release['uniquePassed'] == 301
assert not any(s['failed'] for s in release['sets'])
assert release['browser'] == 'PAUSED' and release['stripeProvider'] == 'NOT TESTED'
assert [s['persisted'] for s in release['bulkWrites']] == [100, 1000, 10000]
assert 'repeat PASS 13 documents' in load(ref('35'))
assert 'restore PASS 13 documents' in load(ref('35'))
assert '[no-browser]' in git('show', BASE + ':.github/workflows/ci.yml')

# Explicit evidence coding. Numbering is 1-based, in the original order PASS, FAIL, UNKNOWN.
# Each digit refers to one of eight named checks per area, never to a test count.
fresh = [
    {'1':'realEstate', '3':'ledger', '6':'direct offline'},
    {},
    {'2':'heroSearch', '3':'search'},
    {'3':'ledger'},
    {},
    {'1234':'rules', '6':'unitImportEmulator'},
    {'1':'rules', '23':'ledger', '6':'realEstate'},
    {'123':'release', '4':'realEstate', '6':'realEstate'},
    {'1':'storage', '234':'rules', '5':'ledger'},
    {'1235':'ledger', '4':'storage'},
    {},
    {'1':'realEstate', '2':'rules', '4':'ci', '5':'ledgerHealth ledger', '7':'restore'},
    {'25':'server', '4':'search'},
    {'12':'ledger', '48':'offline'},
]
previous_evidence = [
    '21 23 28', '21 23 24', '21 23 24', '21 23 27-history.md', '06 24 evidence/renders.json',
    '21 23 28', '21 23 evidence/after-p1/metrics.json', '12 21 23', '21 23 26',
    '21 26', '23 25 evidence/after-p1/performance.json', '21 23 25', '24 25 23', '21 23 26',
]
additions = {(1,6):'Спор прямого заказа блокирует приёмку до решения оператора. Закрытие чарджбэка Stripe не проверено.',
             (12,7):'Два восстановления по 13 документов только в Firestore Emulator.',
             (14,8):'Принятие, выполнение услуги, спор и подтверждение покупателем через локальный API.'}
index_rows = [[2],[3],[2,3],[4],[6,7],[7],[7,4],[7,14],[6],[1,9],[9],[10],[5,11],[13],[9,11],[14]]
weights = [7,10,12,9,6,9,9,7,7,9,5,5,3,2]
assert len(old['areas']) == len(prior['areas']) == len(weights)
criteria = []
for i,(a,b,w) in enumerate(zip(old['areas'],prior['areas'],weights),1):
    assert a['area'] == b['area'] and a['weight'] == b['weight'] == w
    def states(area):
        return {item:status for status in ('PASS','FAIL','UNKNOWN') for item in area['checks'][status]}
    start, prev = states(a), states(b)
    assert len(start) == 8 and set(start) == set(prev)
    for j,label in enumerate(start,1):
        keys = next((v for k,v in fresh[i-1].items() if str(j) in k), '')
        sources = []
        for key in keys.split():
            if key == 'ci':
                sources.append(ref('../../.github/workflows/ci.yml'))
            elif key == 'restore':
                sources.append(ref('35'))
            else:
                sources.extend(refs('36 evidence/release-checks.json'))
                if key != 'release':
                    sources.append(ref('../../tests/'+key+'.test.'+('mjs' if key=='unitImportEmulator' else 'ts')))
        if (i,j) in additions:
            assert prev[label] == 'UNKNOWN' and sources
        elif sources:
            assert prev[label] == 'PASS'
        criteria.append(dict(area=i,id=f'{i}.{j}',name=label,original=start[label],prior=prev[label],
                             cumulative='PASS' if sources else prev[label],recent='PASS' if sources else 'UNKNOWN',
                             recentSources=list(dict.fromkeys(sources)),change=additions.get((i,j))))


def score(view):
    rows = []
    for n,area in enumerate(old['areas'],1):
        c = Counter(r[view] for r in criteria if r['area']==n)
        rows.append(dict(area=area['area'], weight=area['weight'], score=12.5*c['PASS'],
                         upper=100-12.5*c['FAIL'], checked=8-c['UNKNOWN'], passed=c['PASS'],
                         failed=c['FAIL'], unknown=c['UNKNOWN'], priorEvidence=refs(previous_evidence[n-1])))
    checked = sum(a['checked'] for a in rows)
    def total(field):
        return sum(a['weight']*a[field]/100 for a in rows)
    indices = {key:sum(rows[j-1]['score'] for j in group)/len(group)
               for key,group in zip(prior['indices'],index_rows)}
    return dict(lower=total('score'),upper=total('upper'),coverage=round(100*checked/112,2),
                weightedCoverage=sum(a['weight']*a['checked']/8 for a in rows),
                checked=checked,unknown=112-checked,areas=rows,indices=indices)


assert score('original')['lower'] == 49.875
assert score('prior')['lower'] == 75.5 and score('prior')['indices'] == prior['indices']
cum, new = score('cumulative'), score('recent')

print(cum['lower'],new['lower'],new['checked'])
# Text judgments remain explicit for review. Status concerns the original acceptance criterion.
retest = """01|LOCAL|21 28 evidence/retest.json|Пусто → проверка → одобрено → скрыто дали 0/0/1/0, offlineAlert=true. Проверить реальные записи и режим сборки.
02|PARTIAL|21 23 evidence/after-p1/markets.json|Пустой запрос объяснён. Один символ оставил главную, явная подсказка для него отдельно не подтверждена.
03|PARTIAL|21 24 34|Четыре гостя и дата проверялись в турах. Нужна аренда с теми же датами после изменения heroSearch.
04|PARTIAL|21 evidence/retest-search.json|Back и обновление проверялись выборочно. Повторить оба действия в каждом из пяти режимов.
05|LOCAL|21 evidence/retest.json|Последний ID и уникальность до 10000 проектов проверены. Импорт лотов 36 не заменяет повтор каталога.
06|PARTIAL|21 evidence/retest.json tests/ops.mts|121 обращение, 101 бронь при чтении и подписке. Обе выборки броней после записи. Проверить новую бронь после начала подписки.
07|PARTIAL|21 34 36 evidence/after-p1/metrics.json|101 счёт и месячные срезы USD. Нет независимой сверки полного периода и валют с банком.
08|LOCAL|21 36 ../../tests/realEstate.test.ts|Проверены конец января, високосный февраль и ночи. Подтвердить правило договором.
09|LOCAL|21 36 evidence/release-checks.json|После 350 восстановлено 351, позднее импортировано 10000 с 30 записями журнала. Проверить закрытие окна.
10|LOCAL|21 evidence/retest.json|Синтетический отказ обезличен. Перепроверить журналы текущего развёртывания.
11|PARTIAL|23 evidence/after-p1/performance.json|Медиана лабораторного LCP 2,05 с. Полевой p75 отсутствует.
17|PARTIAL|21 tests/ops.mts|Повтор ID дал одну запись, новое намерение создало ещё одну. Проверить потерю ответа сервера и повтор после перезагрузки.
18|PARTIAL|23 evidence/after-p1/markets.json|Счётчики 5/5/7. Проверить минимумы и ID по трём городам.
19|PARTIAL|23 evidence/after-p1/markets.json|Найдены катамаран и уборка. Проверить обе фразы в обеих локалях.
20|LOCAL|23 evidence/after-p1/dates.json|Яхта и катамаран скрыты 2 июня, видны 1 и 3 июня. Не доказана синхронизация внешнего календаря.
21|PARTIAL|23 evidence/after-p1/volume.json|401/401 у трёх ролей. Повторить 51, 201 и сверить уникальные ID на каждой границе.
22|PARTIAL|23 evidence/after-p1/backoffice.json|u0 и u99 исправлены до 42. Нужны последняя запись и одновременная правка.
23|PARTIAL|23 evidence/after-p1/volume.json|152 партнёра видны. Проверить 151 и открытие последнего профиля.
24|PARTIAL|23 evidence/after-p1/control.json|При нуле отзывов балл скрыт. Нужны один и два отзыва.
25|PARTIAL|23 evidence/after-p1/backoffice.json|В очереди только pending. Проверить исчезновение после завершения и сохранение в истории."""
registry = {}
for name in ('defects.csv','deep-defects.csv'):
    for item in csv.DictReader(io.StringIO(load(name))):
        if item['Приоритет'] in ('P0','P1'):
            registry[item['ID']] = dict(priority=item['Приоритет'],module=item['Модуль'],source=name,
                                        acceptance=item.get('Приёмка и повтор') or item['Критерий приёмки и повтор'])
for line in retest.splitlines():
    num,status,paths,result = line.split('|')
    registry['OSS-'+num].update(status=status,evidence=refs(paths),result=result)
assert len(registry)==20 and all('status' in k for k in registry.values())
counts = {p:dict(Counter(k['status'] for k in registry.values() if k['priority']==p)) for p in ('P0','P1')}

sections = data('gap-review.json')['sections']
# Start with 42d517a and replace stale findings. Unchanged rows retain their evidence and gaps.
changes = """1|36|Сопоставлены изменения кода, тесты и решение. Браузер на паузе|Повторить независимую приёмку неизменяемого кандидата
2|33 36|Прямые услуги, касса платформы и отдельный адаптер Stripe|Утвердить матрицу рынков и доступных способов оплаты
3|34 36|Дельта после a536e97 проверена по Git. Менялись отчёты и CI|Актуализировать инвентарь API и сущностей после доработки Stripe
4|34 36|Есть локальные тесты двух моделей, частичного возврата и удержания спорных сумм|Согласовать налоги, финальные проводки и закрытие претензий
5|34 36|Уточнены вместимость, месячные ставки и маршрутизация покупки. Доменная проверка|Повторить поиск с главной, 30 ночей, сброс, возврат, Places и заказ на мобильном
6|34 36|11 тестов поиска, включая фильтры покупки и ограничения вместимости|Сверить каждый фильтр и комбинации по ID с БД, календарём и карточкой
7|34 36|История и три роли проверялись ранее. Новые серверные тесты без Chromium|21 сценарий на одном стенде, включая восстановление входа, продажу, возврат и уведомление
10|34 36|100, 1000, 10000 лотов с журналами 1/3/30, восстановление на 1000 через SDK|Через UI проверить подтверждения по 2000, закрытие окна, конфликт записи, фото, модерацию и архив
11|36|Очередь споров Stripe проверена через API с ограничением роли и страницами|Проверить кабинет, историю действий и регламент закрытия спора без подмены состояний
12|34 36|Исправлен подсчёт обращений. Локальная сверка USD по CSV в пределах загруженных заказов|Пройти путь каждого канала в CRM. Сверить весь реестр с независимой выпиской
13|36|Сериализация доставки на сессию в одном процессе, транзакции между процессами|Проверить конкуренцию нескольких инстансов и обновить карту зависимостей
14|35 36|74 теста правил, 3 Storage, 10000 записей, восстановление Firestore Emulator|Подтвердить правила именованной БД, индексы, права файлов, стоимость и лимиты
15|34 36|Проверены права на очередь, подписи, блокировка при недоступном ledger|Подтвердить всю матрицу доступа и политику окружения
16|33 36|Локальные конфигурационные проверки Stripe 3/9, расчёты 3/10. Без секретов|Проверить изолированные настройки выбранных методов. Stripe test обязателен для карт
18|36|Сборка и типы прошли. Предупреждения о публичном чтении фото и размере сборки|Проверить покрытие ESLint, сложность, неиспользуемые пути и циклы
19|36|Импорт 10000 лотов за 56,439 с локально. Нет нового браузерного замера|Проверить нагрузку, память, пиковую очередь и полевые LCP/INP/CLS
23|33 34 36|51 финансовый тест после повтора. Спор удерживает выплату. Stripe test не запускался|Подтвердить независимую выписку, тестовые webhooks, возврат, сторно и закрытие спора
24|36|Первый прогон 50/51, после исправления 51/51. Дополнительные повторы исключены|Проверить конкуренцию инстансов, потерю подтверждения, токен и одновременное изменение цены
25|35 36 ../../.github/workflows/ci.yml|Два импорта 13/13 в эмуляторе. CI ограничивает Chromium на push с меткой, не на PR|Подтвердить фактический CI, резервирование Auth и Storage, RPO/RTO, оповещения и откат
27|36 evidence/release-checks.json|Сумма последних результатов групп 301. Браузер на паузе|Повторить полный комплект на одном SHA, сохранить сырые логи и браузерные свидетельства после снятия паузы
28|18 23 36|Пересчитаны 112 критериев в двух срезах, неизвестные не дают баллов|Обновить после единого прогона
29|18 23|Пересчитаны 16 производных индексов по первоначальным формулам|Проверить кабинеты и новые расчёты перед бизнес-решением
30|36|Сопоставлены 2 P0 и 18 P1 с условиями первоначального повтора|Закрыть остаток в таблице 37 и повторить на кандидате
31|34 36|Матрица 218 строк предшествует изменениям Stripe, импорта и отчётов|Дополнить реестр новыми функциями и отдельными результатами UI, API, прав и БД
32|35 36|Использованы локальные протоколы, пауза браузера учтена|Требовать отдельное разрешение перед публикацией
34|36|Исходные шесть этапов дополнены условиями допуска|Обновить трудоёмкость и сроки по остаткам
35|36|NO-GO. Порог не достигнут, обязательные условия остаются открыты|Подтвердить все обязательные условия и минимум 90
36|36|Решение и пересчёт опубликованы в локальных документах|Подготовить единый итог с актуальными P2/P3 и ответами владельцу
37|36|Сверены 37 разделов по версии 9be56e7|Независимая итоговая приёмка не завершена"""
for line in changes.splitlines():
    n,paths,finding,task = line.split('|')
    row=sections[int(n)-1]
    assert row['section']==int(n)
    row.update(finding=finding,nextStep=task,evidence=list(dict.fromkeys(row['evidence']+refs(paths))))
    if int(n) in [28,29]:
        row['status']='DOCUMENTED'
    if int(n)==36:
        row['status']='PARTIAL'
assert len(sections)==37

print(counts)
assert all(p in docs or p.startswith('../../') for s in sections for p in s['evidence'])
metadata = dict(base=BASE, verdict='NO-GO', release=release, changesSinceTestRevision=diff,
                method='Fixed 14 x 8 criteria. Cumulative carries earlier local passes. Recent only credits the explicitly mapped subset of the release evidence, CI description and restore drill.',
                limitations='No browser, provider, production or new runtime tests in this review. Local records do not prove financial execution.',
                confidence={'verdict':'high','currentReadiness':'low'}, priorScore=score('prior')['lower'],
                cumulative=cum, recent=new, checks=criteria, issueCounts=counts,
                issues=registry, sectionCounts=dict(Counter(s['status'] for s in sections)), sections=sections)
(OUT/'release-scorecard.json').write_text(json.dumps(metadata,ensure_ascii=False,indent=2)+'\n')
text=f"""# Приёмка по доказательствам на 9be56e7

**NO-GO.** Услуги прошли локальную проверку исполнения и разрешения спора. Приложение умеет записывать оплату поставщику. Реальность платежа и выписки эта запись не доказывает. Проверки карты у провайдера, рабочей инфраструктуры, полного доступа по ролям и облачного восстановления остаются открытыми.

**{cum['lower']}/100** по накопленным локальным доказательствам, {cum['checked']}/112 критериев ({cum['coverage']} %). Это нижняя граница при сохранении прежних результатов. Только для **{new['checked']}/112** ({new['coverage']} %) удалось сопоставить доказательства последней серии без переноса старых результатов. Их вклад {new['lower']}/100. Разница показывает зависимость оценки от старых проверок. Она не измеряет ухудшение приложения. Точный балл актуальной сборки неизвестен. Уверенность в коммерческой готовности низкая, в решении отложить запуск высокая.

## Метод

Срез Git ONESTOPSHOP `{BASE}`. Изменения в рабочем дереве не учитывались. После [тестового протокола](evidence/release-checks.json) a536e97 до 9be56e7 менялись документация и CI. Исходные результаты групп на 6af3d03 дополнены повтором финансовой группы и сборки на a536e97. Сумма последних успешных результатов девяти групп равна 301. Первый прогон финансов 50/51, повтор 51/51. Дополнительные три прогона исключены. [CI](../../.github/workflows/ci.yml) пропускает этапы Chromium на push с меткой [no-browser]. Это условие не отключает Chromium для pull_request. [CI для 9be56e7](https://github.com/pavel949/ONESTOPSHOP/actions/runs/48927816132) завершился успешно без Chromium.

Выполнена сверка протоколов и сценариев, без запуска браузера, сети и новых тестов приложения. Пересчёт из корня репозитория с Python 3 и доступной историей Git

```sh
python3 docs/commercial-launch-audit/37-recompute.py
```

[Генератор](37-recompute.py) проверяет совпадение имён 112 критериев и весов в двух исходных файлах, пересчитывает обе старые оценки, сверяет сумму групп и формирует этот отчёт и [JSON](release-scorecard.json). Привязка протоколов к критериям выполнена вручную и записана в генераторе. По одной лишь сумме успешных тестов баллы не присваивались. В группе без полного журнала сопоставлен состав заданий package.json и тексты тестов с протоколом группы. Детализация проверки каждого утверждения ограничена этим допущением.

[Первичная оценка](18-COMMERCIAL-READINESS-SCORECARD.md) 49,875, [предыдущая](23-PLATFORM-REASSESSMENT.md) 75,5. Каждый подтверждённый критерий даёт вес направления / 8. UNKNOWN и FAIL дают 0. Верхняя граница предполагает успех всех UNKNOWN. Повторяющиеся критерии, включая KYC, сохранились для сопоставимости. В накопительном срезе 85 PASS, 0 FAIL и 27 UNKNOWN, в последней серии 42 PASS, 0 FAIL и 70 UNKNOWN. Это статусы критериев узкой шкалы. Внешние конфигурационные проверки не прошли полностью (Stripe 3/9, расчёты 3/10). Провайдер не проверен. Пределы 77,25–100 и 36,5–100 условны, не являются прогнозом. Взвешенное покрытие равно нижней границе соответствующего среза в процентах.

Три новых зачёта относительно отчёта 23

"""
for c in criteria:
    if c['change']:
        text+=f"* {c['id']} · {c['change']} {links(c['recentSources'])}\n"
text+="""
Проверка синтетической CSV не доказывает сверку с банком. Запись выплаты не подтверждает перевод партнёру. Тайм-аут readiness не измеряет работу продукта на медленной сети. Загрузка 10000 лотов не подтверждает прохождение 10000 карточек проекта в интерфейсе. Смена ветки, сборка и отсутствие ошибок в последних тестах не обновляют прежнюю приёмку интерфейсов.

## Оценки

Накоплено и серия — баллы из 100 в направлении. Проверено — число критериев из восьми в каждом срезе соответственно. Ноль в последней серии означает отсутствие засчитанного подтверждения. Детали всех 112 строк и их источников находятся в checks файла JSON.

|Направление|Вес|Накоплено|Серия|Проверено|Исторические материалы|
|---|---:|---:|---:|---:|---|
"""
for a,b in zip(cum['areas'],new['areas']):
    text+=f"|{a['area']}|{a['weight']}|{a['score']:g}|{b['score']:g}|{a['checked']} / {b['checked']}|{links(a['priorEvidence'])}|\n"
text+="\nПроизводные индексы по формулам отчёта 18, повторно в итог не входят.\n\n|Индекс|Накоплено|Серия|\n|---|---:|---:|\n"
for name,v in cum['indices'].items():
    text+=f"|{name}|{v:g}|{new['indices'][name]:g}|\n"
text+="""
## Все P0 и P1 из двух исходных реестров

[Первый реестр](defects.csv) и [углублённый](deep-defects.csv) содержат 2 P0 и 18 P1. LOCAL означает локальное свидетельство выполнения указанного узкого условия. PARTIAL означает частичное соответствие исходному условию повтора. Эти статусы не объявляют дефект повторно воспроизведённым или окончательно закрытым. Значения исходного поля приёмки сохранены в JSON.

* P0 — 1 LOCAL, 1 PARTIAL. Повторить изменение списка во время активной подписки.
* P1 — 5 LOCAL, 13 PARTIAL. Перепроверить все запускаемые функции на одном стенде.
* Реестр ограничен исходными ID. Новые риски из отчёта 36 не получили произвольных номеров. Точное число открытых дефектов на текущей сборке неизвестно.

|ID|Приоритет|Состояние|Проверка и остаток|Доказательства|
|---|---|---|---|---|
"""
for ident,r in registry.items():
    text+=f"|{ident}|{r['priority']}|{r['status']}|{r['result']}|{links(r['evidence'])}|\n"
text+="""
## 37 разделов

DOCUMENTED подтверждает наличие решения, протокола или расчёта. HISTORICAL означает устаревший план. PARTIAL означает незавершённую проверку. Подтверждение материала не гарантирует готовность соответствующей функции. Очередь A — обязательные условия допуска, B — до переоценки, C — сопровождение.

|§|Раздел|Статус|Очередь|Свидетельства|Следующая проверка|Материалы|
|---|---|---|---|---|---|---|
"""
for r in sections:
    text+='|'+'|'.join(str(r[k]) for k in ('section','topic','status','priority','finding','nextStep'))+'|'+links(r['evidence'])+'|\n'
text+="""
## Условия решения

1. Настроить отдельную именованную БД и подтверждённые роли. Проверить отказ при потере серверного контроля. Сверить рабочий режим без демоданных.
2. Финансам подтвердить независимую ведомость, возврат, завершение спора, комиссию, выплату и повтор без двойного движения. Для карт обязателен Stripe test.
3. После снятия паузы пройти сквозные сценарии в браузере на одной версии. Приоритет у главной, поиска, ввода, администрирования и CRM. Подтвердить текущий статус каждого P0/P1.
4. Испытать мониторинг, восстановление и откат на стенде, завершить правовую проверку. Повторно принять по [условиям запуска](19-LAUNCH-CHECKLIST.md) при результате от 90/100 и выполнении всех обязательных требований.
"""
(OUT/'37-RELEASE-REVIEW.md').write_text(text)
print(json.dumps(metadata['sectionCounts']))
