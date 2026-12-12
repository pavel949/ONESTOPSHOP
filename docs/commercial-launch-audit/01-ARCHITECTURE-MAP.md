# Архитектура и исходная точка

> [Приёмка 51](51-ACCEPTANCE.md) · 12.12.2026 · **NO-GO**. Для прямой аренды срок хранится в заказе. Сервер отменяет просроченную заявку транзакцией с проверкой блокировок. Экспорт iCal читает inventoryLocks. Ниже сохранён предыдущий срез.

ONESTOPSHOP · 418513e · 12.12.2026 · [Оглавление](00-EXECUTIVE-SUMMARY.md)

[pavel949/ONESTOPSHOP](https://github.com/pavel949/ONESTOPSHOP/tree/418513ebf66a92d1a383476ade495b0d48b00f19) · main → audit/commercial-launch. SHA 418513ebf66a92d1a383476ade495b0d48b00f19. 149 файлов, 66 коммитов. [История](evidence/history.txt) показывает переход от старых объектов к проектам, изменения комиссий af6e9b8 и главной 508acff. SETUP, DESIGN, security_spec, firebase-blueprint и два прежних аудита дают контекст. Старые оценки не переносились.

```text
GET / → Express 4 → prerender → React 19 / Vite 6 / Tailwind 4
                       ↓ App.tsx, URL + state + i18n + currency + tripBundle
главная → federatedSearch → RealEstateHub / ExperiencesAndCatalog / ServicesMarketplace
                           ↘ InvestmentRealEstate / RelocationHub / LifeSituationsHub
Google Auth → Firebase JS → firestoreService + realtime → Firestore rules → документы
медиа → uploads → Storage rules          ↕ Consoles / CrmProfileHub / Partner portal
checkout → Express → Admin SDK → paymentSessions → invoices → payouts + auditLog
                         ↑ Stripe webhook                  ↘ notifications
Express → Gemini / импорт / SEO / iCal / события    браузер → Google Maps
```

[Пофайловый реестр с импортами и экспортами](evidence/files.csv) · [19 регистраций HTTP, обращения к БД, области правил и переменные со строками](evidence/references.csv). Реестр статический, динамические пути раскрыты частично. REST не охватывает прямые записи из браузера. Модерация и исполнение зависят от правил Firestore, Admin SDK требует собственных проверок. В firebase.json заданы Firestore, Storage, эмуляторы. Прямых подтверждений использования RTDB, Functions, Hosting, App Hosting, App Check или Firebase Analytics в этом дереве нет. События идут на собственный /api/events. AI Studio нужно для ключа Gemini или разработки, приложение запускается самостоятельно.
