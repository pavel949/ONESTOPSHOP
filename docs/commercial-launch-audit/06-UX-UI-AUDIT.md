# UX, дизайн и доступность

> [Приёмка 51](51-ACCEPTANCE.md) · 12.12.2026 · **NO-GO**. Добавлено предупреждение перед подтверждением платежа CRM. Все восемь размеров экрана остаются на паузе. Ниже сохранён предыдущий срез.

ONESTOPSHOP · 418513e · 12.12.2026 · [Оглавление](00-EXECUTIVE-SUMMARY.md)

Проверены 11 значений tab на 360, 390, 430, 768, 1024, 1280, 1440 и 1920 px. В 88 измерениях нет выхода документа за ширину или pageerror. Это включает гостевые состояния защищённых маршрутов. Пауза 950 мс не проверяет поздние изменения. [Данные](evidence/renders.json).

|Экран|390|1440|Замечания axe на телефоне|
|---|---|---|---|
|home|[PNG](evidence/home390.png)|[PNG](evidence/home1440.png)|button-name 1, color-contrast 2|
|stays|[PNG](evidence/stays390.png)|[PNG](evidence/stays1440.png)|button-name 1, color-contrast 12|
|experiences|[PNG](evidence/experiences390.png)|[PNG](evidence/experiences1440.png)|button-name 1, color-contrast 9|
|services|[PNG](evidence/services390.png)|[PNG](evidence/services1440.png)|button-name 1, color-contrast 16|
|investments|[PNG](evidence/investments390.png)|[PNG](evidence/investments1440.png)|button-name 1, color-contrast 6|
|relocation|[PNG](evidence/relocation390.png)|[PNG](evidence/relocation1440.png)|button-name 1, color-contrast 3|

DESIGN.md, index.css, MarketplacePageHeader и общие тёмно-зелёные действия дают узнаваемость. Карточки жилья ориентированы на фото, услуги на текст и контакт. Это оправдано разными задачами. Разрозненные inline-классы цвета и мелкие подписи снижают согласованность. На 1440 поиск хорошо отделён от категорий. На 390 главный CTA достижим большим пальцем, а выбор направления и следующие табы требуют больше внимания. Проверенный минимум меню 44 px не относится ко всем кнопкам. Число small в JSON — кандидаты, стандарт допускает исключения по расстоянию.

По эвристикам Нильсена критично несоответствие витрины реальности OSS-01. Существенны отсутствие обратной связи OSS-02, потеря контроля OSS-03/04 и ошибочное направление OSS-15. Локальные дефекты доступности OSS-12/13. Улучшение OSS-16. Состояния восстановления стоит проверять на сохранённой корзине с предложением повторить действие без дубля.

axe с правилами WCAG A/AA отметил имя меню и контраст. Проверить вручную обход Tab/Shift+Tab, Escape, фокус внутри диалога и после закрытия, сообщения ошибок, 200% zoom, NVDA/VoiceOver. Полное WCAG 2.2 AA не установлено.
