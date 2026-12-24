# Lifestyle CMS candidate — architecture and release gates

Candidate is layered on PR #43 at `8eaf163af998717bb5fd266eec086e2d7779436f`. No production deployment, live data, real subscriptions, YouTube account, advertising network or billing changes are included.

## Implemented

- Existing React/Express application and Firebase project architecture are retained. `/lifestyle` → island → category/archive → article, RU/EN, audience/topic/search query retained on return. Legacy `/phuket/guides/:id` and the Phuket guide library remain supported.
- New server-owned `lifestyleBooks/{destination}/drafts|published/{id}` documents contain validated plain-text content. `drafts/{id}/revisions|events/{revision}` form append-only history; `slugs/{locale}-{slug}` prevents duplicate published URLs. Client access remains default-deny under existing rules. No rules migration was made.
- Auth uses existing verified Firebase ID tokens. Every mutation rechecks current admin/grant in the transaction. Existing delegated `author`/`publisher` grants remain Phuket-only, email-bound and expiring. Bali requires an existing admin. No role elevation is introduced.
- Draft → review → publication requires a different publisher from the last editing author. An administrator is exempt and publishes alone, straight from the form; every step still leaves an event. Optimistic `expectedRevision` rejects stale changes with 409. Archive removes the public projection. Published URL identity remains reserved; edits do not change the current public revision until republished.
- Guest APIs return only the validated published projection. Internal actor IDs, history and visit evidence are excluded. SSR metadata, canonical, factual Article/NewsArticle schema, source citations and published-only sitemap entries are generated from this projection. Empty/filtered pages are noindex; unknown articles are 404. LinkedIn share links carry UTM; canonical does not.
- CMS UI loads persisted server drafts, edits content/sources/media, offers preview and server history. Media validation requires alt/rights; videos require transcript. No browser storage is used as CMS persistence.

## Safe local preview

Official Firebase agent skills were not available in the supplied catalog; repository authentication instructions were read. Emulator evidence is separate from live verification.

1. `npm ci && npm run lint && npm run build`
2. `npm run test:lifestyle` runs validation, default-deny rules and real Auth/Firestore browser workflow against `demo-onestop` only.
3. For the editorial issue, run Firebase emulators on `127.0.0.1:8585` and Auth `9595`, then `FIRESTORE_EMULATOR_HOST=127.0.0.1:8585 GCLOUD_PROJECT=demo-onestop npm run preview:lifestyle:seed`. The script refuses another host/project; it uses synthetic local actors and records draft/review/publication history. It never grants real users access.

Four editorial candidates have full RU/EN text (eight locale documents). Online source review is limited to the factual claims listed in MEDIA-RELEASE.md; it does not prove a visit, current access or operational suitability. The unsupported Old Town item has been removed. No unlicensed images, asserted visits, private messages or child data are included. See [EDITORIAL-20.md](EDITORIAL-20.md). Synthetic acceptance articles are clearly labelled and are used only inside emulators.

## Open release gates and limits

This is a reviewable implementation candidate, not a declaration of a complete editorial operation. The media library now implements real authorized binary upload/download in a strictly closed demo-emulator quarantine. JPG/PNG/WebP/PDF have signature, size, quota, role and explicit rights checks; a different publisher may approve staging rights. No trusted malware/PDF/image sanitisation pipeline exists: uploaded assets remain unscanned and publication is rejected, even in the emulator. Bytes are private and process-local; restarting the server requires reupload and retained quota is not a production retention policy. The feature cannot be enabled for a production project by a flag. YouTube URL plus transcript is the only video input. Versioned issues now provide manual article ordering/pinning, review, independent publication, archive and history. Advertising drafts have explicit labels, date/limit metadata and approval/pause/archive states; there is no public ad delivery, billing or search influence. Advertising network/billing and real Island Pulse delivery remain disabled. Weekly digest is the intended default; immediate delivery needs separate explicit opt-in before any future activation.

Before deployment require exact-head CI, browser/CLI author login → persisted save → reload → independent publisher preview, private history isolation, stale edit and unauthorized denials, direct/unknown routes and 360/390/1440 evidence. Local tests cannot establish production Google provider/domain configuration or media delivery. A real editorial publisher must approve the four stories; no story is automatically published to live Firestore.

## Deployment handoff

1. Review candidate PR against PR #43, retain immutable reviewed SHA and wait for required checks on that exact SHA. Do not merge main or change AI Studio sync during review.
2. Deploy the reviewed code to an isolated staging target with emulators/test project; keep `LIFESTYLE_CMS_ENABLED` absent. Verify production-build SSR, all legacy guide routes, auth/roles, source links, media rights and mobile flows.
3. Obtain the release decision and verified existing destination roles. Prepare a backup/rollback snapshot and a separate, audited editorial import via author/review/publisher workflow. No role widening for Bali.
4. Only after the release decision, configure the approved target and explicitly enable CMS writes. AI Studio is a deployment destination only. No rules changes are required by this candidate; future rule changes need their own tested version.
5. Publish approved material through the workflow, recheck public projection/sitemap/404s, then monitor errors and revert code/disable the CMS gate if needed. Real notifications and advertising require separate release decisions.

See [MEDIA-RELEASE.md](MEDIA-RELEASE.md) for the exact source checks, closed media boundary and remaining production gates.

## Original editorial design reference

# OneStopShop Lifestyle: редакционная архитектура

Начинаем с редакции, не с витрины. Запрещено создавать пустые индексируемые рубрики, искусственные новости, рейтинги без методики или дубли одного материала на соседних URL. Факты и мнения подписываются отдельно.

## Страницы
- `/lifestyle`: выбор Пхукета или Бали, подборка новых материалов по островам после публикации.
- `/lifestyle/phuket`: первое окно — заметная подборка, затем «Свежие», «Городская среда», «Куда сходить», «Семья и школы», «Собственникам», фото и чек-листы. Бали живёт отдельно; пустая страница не индексируется до содержательного выпуска.
- `/lifestyle/phuket?read=…`: интерактивный читатель, без диалога. Индексируемый адрес существующей статьи не меняется: `/phuket/guides/:id`. После прохождения миграции отдельные URL новых статей и рубрик создаются только для опубликованных и полезных материалов. Запросы поиска и UI-фильтры не индексировать. Не дублировать переводы без отдельных полноцен­ных RU/EN версий.
- Рубрика: короткое описание, избранная статья, свежие и вечнозелёные материалы, фильтры формата и района; не пустой скелет для поисковика.
- Статья: тип «Новость / Мнение / Гид», автор, дата публикации и проверки, ответ в первых двух абзацах, история изменений, источники, подписи и лицензии к медиа. Коммерческий переход ставится там, где помогает продолжить задачу. Фото, видео, редакционные блоки и прикладные инструменты не должны блокировать чтение.

## Модель и редактура
Опубликованный индекс только для гостевого чтения: destination, topic, area, type, slug, locale, editorial ID/revision, title, answer, summary, ordered blocks, author, publication date, checked date, next review, sources, media credits/rights, related articles and typed catalogue CTAs. Новость: первоисточник и стадия «объявлено / утверждено / строится / открыто» только если подтверждена. «Най Янг: что реально меняется» — отслеживать раздельно финансирование, стройку и ввод; не прогнозировать сроки без документов. Медицина: редакционная проверка профильным специалистом, источник Thai FDA для Пхукета, никаких назначений, доз или обещаний взаимозаменяемости. Неподтверждённое остаётся в черновиках.

Форматы блоков: текст, факт/мнение, источник, таблица сравнения, чек-лист, фотография/галерея, видео с транскриптом, ссылка на проверенный инструмент, следующий шаг. Никакого произвольного HTML/iframe от читателя. Для вложений — тип/размер, сканирование, отдельное хранение, проверенные лицензии; нет публикации чужой переписки. Редакционное состояние: черновик → на проверке → утверждён → опубликован → обновлён/снят. Публичный список не видит черновиков. Существующий Phuket publication feed остаётся источником для первой версии. Bali feed, версия блоков и уведомления — следующий этап, не выдумывать, что они запущены.

## Поиск
Поиск по уже опубликованным материалам активного острова: заголовок, текст, рубрика, район и алиасы. При запросе повышается совпадение заголовка, затем свежесть; точные фильтры не снимаются без запроса. Банг-Тао/Bang Tao/Layan используем как алиасы только в редакционно заданных местах, не как подмену районов. URL сохраняет параметры запроса; переход к статье и назад оставляет фильтры на месте. Следующий этап: индекс по отдельным опубликованным RU/EN документам с синонимами и весами; новости сортируются по дате публикации, практические гайды — по дате проверки. Пустой результат показывает снятие фильтра и соседнюю тему, а не статьи чужого острова.

## Island Pulse, LinkedIn и участие читателей
Короткий выпуск: «Что случилось → почему важно → читать дальше». У каждого выпуска свой URL, OG-заголовок/описание/лицензированное фото, если есть. В LinkedIn — короткий тезис и ссылка на оригинал с UTM, canonical без меток; полный источник остаётся на OneStopShop. Лёгкая подписка по острову и темам: недельный дайджест по умолчанию, отдельный opt-in для мгновенных новостей, подтверждение адреса, настройка/отписка, дедуп по версии; ничего не отправлять до запуска согласий и редакционной очереди. Нативные подписки по рубрикам в первой версии остаются внутри сайта.
Позднее: «Задать вопрос» и «Исправить информацию». Приватная модерация, минимум данных, карантин вложений, лимиты, ответ лично. Общий FAQ дополняется только обезличенными редакционными ответами. Без открытых комментариев и переписки о детях.

## Переходы и измерение
Район → список жилья нужного района; чартеры → сравнение форматов и переход в раздел яхт; открытие площадки → расписание и афиша; анализ доходности → чек-лист и необязательный запрос управления. Новость/мнение не обязаны иметь коммерческую кнопку. Отдельно отслеживать прочтения, переходы к следующей статье, подписку и переходы в каталог; добровольные запросы считать отдельно. Для поиска использовать реальные запросы из Search Console, не обещать позиции. Первая серия — 20 черновиков в EDITORIAL-20.md, из них выбрать первые опубликованные только после редакционной и правовой проверки применимых источников.
