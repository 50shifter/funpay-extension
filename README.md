# Funpay Extension (Free)

Русский / Russian — [English below](#english-)

Бесплатное расширение для работы с [FunPay](https://funpay.com): автоматизация
рутины продавца — ответы в чатах, отзывы, поднятие лотов, уведомления о продажах
во внешнюю систему. Работает поверх страниц сайта через content-scripts;
планировщик живёт в service worker.

**Всё локально.** Настройки, шаблоны, состояние и очередь событий хранятся в
`chrome.storage.local` в вашем браузере. Расширение не имеет своего сервера и
ничего на него не шлёт. Страница настроек раньше грузилась с
`https://fpextension.biz/runner` — теперь она внутри расширения, этого хоста в
манифесте нет.

---

## Документация

| документ | о чём |
|---|---|
| [`docs/modules.md`](docs/modules.md) | **что делает каждый модуль**, чем управляется, где ломается |
| [`docs/architecture.md`](docs/architecture.md) | карта файлов, невидимые зависимости контент-скриптов, как добавить модуль |
| [`docs/rules.md`](docs/rules.md) | правила разработки — свод того, на чём этот проект горел |
| [`CODE-REVIEW.md`](CODE-REVIEW.md) | разбор известных жалоб, найденные баги, backlog |

## Модули

| модуль | период | что делает |
|---|---|---|
| **Авто-поднятие** | 5 мин | продлевает активные лоты, чтобы они оставались в выдаче |
| **Авто-ответ** | 1 мин | отвечает покупателю. Три разных текста: приветствие, «спасибо за оплату», «спасибо за покупку» — последние два строго один раз на заказ. Не отвечает, если сообщение старше часа или если в заказе вы покупатель |
| **Авто-отзыв** | 1 мин | оставляет отзыв покупателю после закрытия сделки |
| **Сообщение после отзыва** | 5 мин | шлёт покупателю ответ на его отзыв, текст по количеству звёзд |
| **Массовые операции с лотами** | по кнопке | на странице вашего профиля: пересчёт цен (−%, −сумма, ×N, ÷N) у выбранных лотов и категорий, снятие активности у лотов без автовыдачи и возврат их в активность |

Все включаются по отдельности: Настройки → Модули.

## Установка

1. `chrome://extensions`
2. Включить **режим разработчика**
3. **Загрузить распакованное расширение** → выбрать папку проекта

Настройки: любая страница FunPay → иконка расширения (или `…/#extension`) →
Модули.

## Разрешения

`storage`, `cookies`, `alarms` и `host_permissions` **только** `https://funpay.com/*`.

## Отладка

`chrome://extensions` → карточка расширения → **Service worker** — консоль фоновых
модулей. Там же консоль любой страницы FunPay покажет ошибки контент-скриптов.

Модуль, который «ничего не делает», почти всегда либо выключен, либо тихо
получает пустой разбор страницы. В логах это видно: парсеры обязаны писать
`console.warn`, когда находят ноль там, где контент есть.

### Авто-ответ молчит — диагностика

`tools/diagnose-auto-answer.js` — вставить целиком в консоль **любой страницы
расширения** (например `chrome-extension://<id>/assets/settings/runner.html`) или
вкладки FunPay. Специально не требует активного service worker: когда он спит, в
его консоли нечего копировать. Ничего не отправляет и не меняет.

Проходит по цепочке конфиг → алармы → сессия → маркер → список диалогов →
возраст сообщений, печатает один JSON-блок и **сам копирует его в буфер**:

```json
{
  "auto-answer включён": false,
  "алармы": [],
  "сессия golden_key": "есть",
  "проблемы": [
    "МОДУЛЬ ВЫКЛЮЧЕН. Настройки → Модули → Авто-ответ.",
    "Аларма auto-answer НЕТ — воркер не просыпается, авто-ответ не запустится сам."
  ],
  "диалоги": ["узел 700000001: самому свежему сообщению 2950 мин → СТАРШЕ окна 60 мин → МОЛЧИМ"],
  "часовой пояс браузера": "Europe/Minsk (UTC+3)",
  "ВЕРДИКТ": "модуль выключен"
}
```

Покрывает: модуль выключен · конфиг вообще пуст · нет аларма (воркер не
просыпается) · нет сессии `golden_key` · FunPay отдал страницу входа · сломан
парсер списка · маркер уехал вперёд · окно свежести глушит всё из-за поясов.

## Безопасность и приватность

Подробно — [`docs/rules.md`](docs/rules.md) §8 и `CODE-REVIEW.md` §1.

- Сессии (`golden_key`) не попадают ни в DOM страницы, ни в URL, ни в логи, ни в
  `localStorage` — только в `chrome.storage.local`.
- Весь HTML из внешнего конфига проходит санитайзер; все динамические значения в
  настройках экранируются.
- Перевод сообщений — только по клику пользователя, как в оригинале.

## Лицензия

Используйте код на свой страх и риск. При публикации уважайте авторские права и
условия использования сайтов, с которыми работает расширение.

---

## English

> To run the extension in Google Chrome (or Chromium-based browsers):
>
> 1. Open `chrome://extensions`.
> 2. Turn on **Developer mode**.
> 3. Click **Load unpacked** and select the folder that contains this extension.

A free FunPay seller helper: auto-replies in chats, auto reviews, listing
refresh, and bulk lot tools on your own
profile page (percent or fixed discount over selected lots and categories,
deactivate lots without auto-delivery, put them back). Everything is stored
locally in `chrome.storage.local`; the extension has no server of its own.

Manifest permissions are `storage`, `cookies`, `alarms` and
`https://funpay.com/*` only.

Sessions never reach the page DOM, URL or logs.

```bash
npm test        # 14 suites, 885 assertions
```

Docs: [`docs/modules.md`](docs/modules.md) ·
[`docs/architecture.md`](docs/architecture.md) ·
[`docs/rules.md`](docs/rules.md)

---

## История изменений

Дальше — журнал локальных правок по версиям, от новых к старым.

## Исправления и изменения (v1.63)

- **Пересчёт цен перестал отказывать на исправном аккаунте.** Живой отчёт:
  «отказов 5» из 5 лотов, у каждого — «цена в форме (230.812) и в строке лота
  (275.000041) разошлись на 16.1%». Данные не испорчены: `data-s` строки кратен
  полю `price` формы одним коэффициентом на всю категорию (230.812 ↔ 275.000041,
  294.6 ↔ 351, 2098.291 ↔ 2500.000479, 402.872 ↔ 480.000244, 495.197 ↔
  590.000499 — во всех ×1.191446 с точностью до 1e-6): в строке FunPay показывает
  цену в валюте смотрящего. Прежнее правило «расошлись больше чем на 0,5% — лот
  не пишем» на аккаунте с коэффициентом ≠ 1 отклоняло поэтому вообще все лоты.
- **Коэффициент категории изучается и показывается.** После «Уточнить цены
  лотов» (или скана автовыдачи) расширение считает его медианой по лотам
  категории, печатает под строкой действий «цена в строке = цене лота
  («Аккаунты» ×1,191446) — считаем от цены лота», и после записи пересчитывает
  цену в строке этим же коэффициентом, а не числом из поля формы.
- **Отказ по цене остался ровно там, где расхождение что-то значит:** сдвиг на
  разряд (отношение цен кратно 10^N — тот самый след ошибки ×1000 из v1.62) или
  лот, чьё отношение не совпадает с коэффициентом его категории. Оба видны в
  «Отказов и пропусков» и POST не получают.
- **Пересчёт читает цены лотов до подтверждения.** `−%`, «−сумма», `×` и `÷`
  применяются к цене из формы лота, а предпросмотр, пропуски «ниже минимума» и
  окно подтверждения считались по цене из строки — то есть по числу в другой
  единице. Теперь «Применить» сначала перечитывает формы отмеченных лотов,
  которых ещё не видел (только GET), и уже по ним показывает, что изменится.
  Отказ в подтверждении больше не оставлял панель «занятой» до перезагрузки.
- **Обрыв чтения и лимит запросов больше не отменяют пересчёт.** Живой прогон
  21 лота: «Пересчёт не начат: цены прочитаны у 15 из 21 — прогон аварийно
  остановлен… отмеченные лоты не тронуты» — отменялись и те 15, с которыми всё
  было в порядке. Теперь по прочитанному считаем, остальные лоты идут в «Отказов
  и пропусков» со своей причиной; пересчёт отменяется, только если не прочитана
  ни одна форма, и тогда настоящая причина печатается в статусной строке, а не
  живёт только в консоли.
- **HTTP 429/5xx — не «форма не та»** (`blIsThrottle`): такой GET повторяется
  один раз с паузой, после лимита пауза между лотами удваивается, и ни то ни
  другое не идёт в счётчик аварии прогона. Тем же одним повтором лечится «200,
  но полей формы нет» — так выглядит anti-bot-страница вместо лота. Третьей
  попытки нет. В тексте отказа появились код ответа и то, что вернулось
  («Доступ запрещен», страница логина вместо формы).
- **«Остановить», нажатая на чтении форм, останавливает всё**: `blStart`
  пересчёта больше не сбрасывал флаг остановки (после «Стоп» ушло ещё три
  POSTа), и окно подтверждения после такой кнопки больше не открывается.
- **Мелочи разбора:** убран дубль `blMoneyText` (второе определение молча
  перекрывало первое).
- **Тесты: 977 проверок, в наборе bulk-lots — 220 вместо 168.** Добавлены
  живые пары цен из отчёта (классификация «это коэффициент, писать можно»),
  запись −5% от цены лота, пересчёт строки тем же коэффициентом, лот с чужим
  коэффициентом в категории (не пишется), отказ по сдвигу разряда, повтор GETа
  после 429 и получастного ответа, пересчёт по прочитанной части лотов, «Стоп» во время чтения,
  проверка, что отказ в подтверждении не оставляет прогон занятым. Набор
  `test_live_conversation.js` больше не привязан к «сегодняшней» дате: часы
  якорятся на дату внутри фикстуры, иначе он протухал на следующий день и
  молчание бота объяснялось возрастом переписки.

## Исправления и изменения (v1.62)

- **Цены больше не уезжают в ×1000.** Реальный инцидент: скидка −5% по лотам с
  ценой ~300 ₽ записала ~275 500 ₽. FunPay кладёт в поле формы цену с тремя
  знаками (`290.000`), а общий разбор чисел видит в дроби из трёх цифр
  разделитель тысяч и получает 290 000. В модуле «Массовые операции с лотами»
  разбор цены теперь строгий (`blParseMoney`: один десятичный разделитель,
  никаких догадок по длине дроби), а цена отдаётся на сервер **в том же
  формате** (тот же разделитель), но всегда с копейками: `290.000 → 275.50`,
  а не `275.500349` и не `275500.00`. Перед отправкой цена проверяется
  обратной сборкой.
- **Лоты с несовпадающей ценой не пишутся.** Если цена в форме лота расходится
  с ценой в строке больше чем на 0,5% (конвертация в валюту смотрящего или
  сменившийся формат), лот отклоняется целиком. *(v1.63: правило
  слишком широкое — на аккаунте, где строка кратна форме коэффициентом
  категории, оно отклоняло все лоты подряд; см. v1.63 выше.)*
- **Причины отказов видно на странице.** После прогона под строкой действий
  появляется список «Отказов и пропусков»: id лота, название и причина (раньше
  это было только в консоли, и «почему 4 лота отклонил» приходилось искать в
  F12).
- **Пересчёт цен умеет не только снижать.** Переключатель действия: `−%`,
  `−сумма`, `×`, `÷`. Делитель — это и способ починить уехавшие цены: отметить
  пострадавшие лоты и применить `÷ 1000`. В подтверждении показывается вилка
  «во сколько раз изменятся цены», множитель вне 1e-6…1e6 отклоняется.
- **Цена всегда с копейками.** Результат округляется до двух знаков после
  разделителя и в расчёте, и в записи: `450.000367 −5% → 427.50`, а не
  `427.500349`. Если после округления цена не изменилась («−0,004 ₽» по лоту за
  10 ₽), лот отклоняется, а не пишется тем же числом.
- **После записи строка лота сразу показывает новую цену** (раньше менялся
  только служебный `data-s`, и страница продолжала рисовать старые числа).
- **Тёмные темы FunPay.** Панель, нижняя строка действий, поле ввода и панель
  списка снятых лотов берут фон и текст из темы страницы, а не белый
  захардкоженный; кнопки закреплены `!important`, иначе правило темы
  `button { background-color: … !important }` красило их в свой цвет.
- **Внешний вид виджета приведён к странице FunPay.** Шрифт наследуется от
  страницы (своего «Franklin Gothic» больше нет), подписи кнопок без жирного и
  без внутренней белой рамки-«свечения», включённый режим теперь просто залит,
  выключенные — контурные.
- **Панель режимов — столбиком.** Три кнопки режимов на странице профиля стоят
  каждая на своей строке: включённый режим залит, остальные контурные, переключать
  их одной кнопкой однострочного меню было неудобно. Нижняя строка действий не
  тронута — кнопки там как были, в строку с переносом.
- **Выход из режима переименован в «Закрыть меню»** (было «Отмена»): к моменту
  закрытия записи уже на FunPay, и кнопка ничего не откатывает — прежнее
  название обещало то, чего не делала. Кнопка режима переименована в «Скидки и
  пересчёт цен».
- **Тесты: 947 проверок (было 885), в наборе bulk-lots — 168 вместо 106.** В `.tests/test_bulk_lots.js` добавлены
  набор на сам инцидент (от `data-s` до строки в POST: `290.000` → `275.50`,
  ни одной цены > 1000), разбор/форматирование денег, `÷1000` как способ
  починки, отказ по расхождению цен с проверкой текста на странице, и цвета
  виджета в тёмной и светлой темах.

## Функциональные изменения (v1.61)

- **Новый модуль: «Массовые операции с лотами».** На странице вашего профиля,
  в разделе «Предложения», появляются три переключаемые кнопки-режима.
  **1) «Сделать скидки»** — у включённого режима у каждой категории и у каждого
  лота появляется квадратик отметки (у лота — в правом столбце строки с подписью
  «Выбрать», как у существующих пакетных операций профиля), ниже лотов — строка
  значения: процент или фиксированная сумма (переключатель `%` / фикс) и
  предпросмотр новой цены у отмеченных. Отметить категорию целиком — одним
  кликом. **2) «Снять активность
  (без автовыдачи)»** — расширение заглядывает в форму каждого лота, помечает
  строки `ОТСУТСТВУЕТ АВТОВЫДАЧА`, сами эти лоты отмечает и по кнопке снимает их
  с продажи. **3) «Вернуть активность»** — включает обратно ровно то, что снял
  предыдущий режим (список хранится в `chrome.storage.local` под ключом
  аккаунта). Режим переключаемый: «Отмена» или Esc убирают квадратики и нижнюю
  панель, ничего не оставив на странице. Чужие профили инструмент не трогает
  вовсе.
- **Цены считаются от цены лота, а не от цены в строке.** FunPay показывает
  цену в валюте смотрящего, поэтому перед записью открывается форма лота, и
  процент/фикс берётся из неё; есть нижняя граница цены и отказ уводить цену в
  ноль.
- **Запись только через полную форму лота.** Каждый лот: прочитать
  `offerEdit`, изменить нужное, отправить `offerSave` со всеми остальными
  полями как было. Без распознанного `offer_id` запрос не уходит вовсе (иначе
  FunPay создал бы новый лот вместо правки), а три нераспознанные формы подряд
  останавливают весь прогон. Все действия — с `confirm` и кнопкой «Остановить».
- **Стилистически** инструмент наследует оформление страницы FunPay и
  существующие цвета расширения: отдельная раскладка только в нижней строке
  действий (`content/style.css`), никаких новых зависимостей.
- **Тесты: 14 наборов вместо 13, 885 проверок.** Новый
  `.tests/test_bulk_lots.js` (106 проверок) идёт по обезличенному срезу живой
  страницы профиля: находит лоты и категории, отмечает их, сверяет тело
  `offerSave` (csrf, `offer_id`, секреты, многоязычные поля), проверяет снятие и
  возврат активности, остановку прогона и то, что чужой профиль не трогается.
  Форма `offerEdit` в тесте собрана вручную — живьём она недоступна без входа
  авторизованного продавца, это единственная непроверенная живьём часть; первый
  прогон на аккаунте делайте на одном лоте.

### Security hardening (local changes)

Local privacy/security fixes applied on top of the public source (functionality preserved):

- **The settings page is fully local.** The layout previously fetched from
  `https://fpextension.biz/runner` is now bundled with the extension
  (`assets/settings/runner.html`) and loaded via `chrome.runtime.getURL` —
  no remote server, no network request, nothing leaves the device.
  `fpextension.biz` was removed from `host_permissions`.
  A DOMParser-based sanitizer (`sanitizeRemoteHtml`) is kept as a defensive
  utility: any future remote content would be stripped of scripts, frames,
  inline handlers and dangerous URLs before injection.
- **Sessions no longer stored in the page's `localStorage`.** Cookies now live only in `chrome.storage.local`
  (background/service worker). The content script works with opaque account ids; the `golden_key`
  value never reaches the page DOM, URL or logs. Old `localStorage` entries with sessions are
  auto-migrated and removed on first load.
- **Remote/external HTML is sanitized** (defensive): the `sanitizeRemoteHtml` utility strips
  `<script>`, `<iframe>`, `<object>`, `<embed>`, `<base>`, `<meta http-equiv>`, `<link>`, inline
  `on*` handlers, `javascript:`/external URLs and dangerous CSS. It is kept for future use;
  the settings page itself no longer needs it because it is local.
- **XSS on settings page fixed.** All dynamic values (commands, binds, config, cursor URL, account
  names, theme selectors) are escaped/validated (`escapeHtml`, `safeColor`, `safeRange`, `safeSelector`,
  `safeCssUrl`) before reaching HTML/attributes/CSS.
- **Custom themes and config import are validated.** Theme CSS is sanitized (`@import`,
  `javascript:`/`data:text/html` urls, `-moz-binding`, `behavior` removed); imported config keys are
  size/depth-checked before use.
- **Alarm fall-through bug fixed** in the service worker (`break` added after `auto-up`,
  `auto-answer`, `auto-review` cases).

Translation of messages remains opt-in (user clicks translate and the chosen text is sent to
`translate.googleapis.com`), as in the original design.

## Functional changes (v1.41)

- **Chat binds: new placement.** Bind buttons now appear at the **bottom of the right
  buyer-info panel** in chat (`.chat-detail-list.custom-scroll`), not above the message
  input. On narrow/mobile layouts where the panel is hidden they fall back to the
  input area. The separate orders-page injection (`content/scripts/page/orders.js`)
  was removed — binds are chat-only.
- **Chat binds: one-click sending.** Clicking a bind button inserts the phrase into the
  message field **and sends it immediately** (triggers FunPay's own send button).
  The per-bind "Авто-отправка" option is no longer needed and was removed from the
  settings UI; existing saved binds keep working unchanged.
- **Binds support placeholders** `{name}` (buyer), `{myname}` (your nickname) and
  `{sell}` (sale status), as before.

## Functional changes (v1.42)

- **Explicit «Сохранить» button for every module.** Each module settings window
  (auto-up, auto-answer, auto-review, message-after-review) now has a blue
  **Сохранить** button. Clicking it re-reads all fields of that module, writes them to
  local storage and pushes the **full** config to the service worker immediately —
  no page refresh or extension restart needed. The button flashes «Сохранено» as
  confirmation. Fields still auto-save on change as before.
- **Background config merge (bugfix).** The service worker previously replaced the whole
  stored config with whatever partial update the page sent, which could silently drop
  other modules and the token. Now partial updates are **merged** with the existing
  config, and `undefined` values are filtered out on both sides.
- **New module: «Сообщение после отзыва» (message after review).** After a buyer leaves
  a review on your order the extension automatically sends them a chat message.
  The text is configured **per star rating (1–5)** in the module settings — leave a
  field empty to skip that rating. Placeholders `{username}` / `{myusername}` are
  supported. Detection: new reviews on the profile page are matched against recent
  order pages (which contain the chat link); order pages are re-checked at most once
  per 30 minutes and processed reviews are remembered, so nothing is sent twice.
  The module is off by default.
- **Auto-answer now fires after a purchase (requested behavior).** The standard
  reply was previously suppressed when the dialog contained *any* message from
  the seller **or FunPay Support / system blocks** (a purchase dialog always has
  an author-less «товар оплачен» block, so it was never answered). Now the reply
  is suppressed **only when the seller themselves has written in the dialog** —
  Support messages and system blocks no longer block it. The sent auto-reply
  itself counts as a seller message, so it is never duplicated.
- **Auto-answer robustness fixes.** Message IDs are compared as **numbers**
  (string comparison broke when IDs changed length — `"1000001" < "9999"`
  lexicographically — so newer dialogs could be skipped forever). Chat blocks
  without parseable text are skipped instead of crashing the whole run.
- **Settings navigation and modals no longer feel "glitchy".**
  - Clicking a nav item scrolls so the section lands **just under the sticky nav bar**
    (before, the section header slid under it), and the scroll-spy highlight is
    locked during the smooth scroll — the active item no longer "runs" through the
    sections on the way.
  - Scroll-spy now uses a line right under the sticky nav instead of the viewport
    middle (short/last sections never highlighted before) and has a bottom-of-page
    fallback so the last section activates when scrolled to the end. Highlight
    updates are throttled so it doesn't flicker every frame.
  - While a modal (module settings window or the config manager) is open, the page
    background is **locked** — the wheel no longer drags the page around under the
    window. The lock is released on close (✕, backdrop, Escape, or Ctrl+Right).
    Both `<html>` and `<body>` are locked: in modern Chrome the viewport is
    scrolled by `documentElement`, so a body-only lock let the page behind the
    modal keep sliding (which made the sticky menu look like it was jumping).
- **Settings window no longer "jumps" while open (root cause).** The settings dialog
  is `position: fixed` but lives *inside* its module card in the DOM. The card had a
  hover effect `transform: translateY(-1px)` — and any CSS `transform` on an
  ancestor makes `position: fixed` children anchor to that ancestor instead of the
  viewport. Since the dialog (and its full-screen backdrop) is a descendant of the
  card, the card was effectively always in :hover while the dialog was open, so the
  window re-anchored to the card and slid around depending on where the pointer was.
  The hover effect is now a shadow/border-color change only (no transform), so the
  dialog is anchored to the viewport permanently. A regression test forbids any
  `transform` in `.function:hover`.
- **Back-to-site buttons.** The settings page now has a «← На FunPay» button in the
  header and a «← FunPay» item in the sticky section menu (always visible while
  scrolling), so you can get back to the main site in one click without the browser
  back button.

## Functional changes (v1.43)

- **Auto-answer: rewritten direction & timing logic (requested behavior).**
  Verified against the real FunPay SSR markup (chat list + `?node=` dialogs):
  - **You are the BUYER in a dialog → the auto-answer never fires there.**
    Detected from the system notifications: «Покупатель <вы> оплатил заказ #…»
    (you paid) or «…подтвердил успешное выполнение заказа #… и отправил деньги
    продавцу <кто-то другой>» (the payout went to another seller). Such dialogs are
    remembered (storage `aaState`) and stay skipped even after extension reloads.
  - **A purchase happened AT YOU (you are the seller) → the reply fires even in a
    "hot" dialog (<1 h)** — on the «Покупатель <он> оплатил…» notification or the
    payout block naming you as the seller. It fires once per purchase event
    (tracked by timestamp), so it is never spammed.
  - **Cold dialogs resume:** if the counterparty wrote the last *human* message and
    more than **1 hour** passed since it, the standard reply is sent again.
    Active dialogs (<1 h) are left alone.
  - **New first message** in a dialog where you haven't written yet → answered
    regardless of the 1-hour rule.
  - **FunPay notifications are not messages.** The «оповещение» blocks (payment,
    payout, review, Discord invite) carry the FunPay author label and are ignored
    when computing "who wrote last"; they only serve as purchase/buyer signals.
  - **FunPay Support is a separate class.** Support operators (Lina, Morris, …)
    write as regular messages but carry the «поддержка»/«арбитраж» labels (or are
    simply a third party in the dialog). You are never answered to them, and their
    messages do not count as "end of dialogue".
  - **Your sent auto-replies** (FunPay tags API-sent messages with the «автоответ»
    label) count as "I have written", so a fresh buyer message right after your
    auto-reply does not trigger a duplicate.
  - Timestamps are parsed from the real `chat-msg-date` titles
    («23 сентября, 12:04:33», Russian month names, year rollover handled).
- **Auto-answer: chat-list parsing made order-independent.** Real markup places
  `data-id` before `data-node-msg` inside the `<a class="contact-item">` tag;
  the parser now reads both attributes independently (the old positional regex
  would have found zero contacts).
- **Auto-answer: empty chat list no longer crashes** and no longer overwrites the
  stored watermark.

## Functional changes (v1.56)

**НАСТОЯЩИЙ КОРЕНЬ: SERVICE WORKER НЕ ЗАПУСКАЛСЯ ВООБЩЕ.**

Первая строка воркера падала с 404 с момента установки расширения:

```js
// было
importScripts("background/modules/auto-up.js", /* … */);
// Chrome резолвит importScripts от ПАПКИ ВОРКЕРА (background/), а не от
// корня расширения:
// → chrome-extension://<id>/background/background/modules/auto-up.js → 404
```

```
NetworkError: Failed to execute 'importScripts' on 'WorkerGlobalScope':
The script at '…/background/background/modules/auto-up.js' failed to load.
```

Воркер умирал до регистрации алармов и до любого `onMessage`. Не работало
вообще ничего — ни авто-ответ, ни авто-поднятие, — и ни одной
ошибки на странице; в профиле это видно как `serviceworkerevents: []`.
Исправлено: `importScripts("modules/…")`.

Почему это не поймали 574 зелёные проверки: **два тестовых стаба
`importScripts` резолвили пути от корня расширения, потому что в комментарии
было написано, что «именно так их трактует Chrome»**. Оба стаба закрепляли ту
же ложь, что и код, и были зелёными *потому что* проверяли выдуманное. Теперь
стабы резолвят от папки воркера и падают, если файла нет.

Найдено отказом от рассуждений в пользу эксперимента: загрузка расширения в
headless Chromium с `--enable-logging=stderr` напечатала точную ошибку первой
строкой. Проверено там же после фикса: `manifestErrors 0`, `runtimeErrors 0`,
`runtimeWarnings 0`, `installWarnings 0`, состояние ENABLED.

### Что ещё исправлено в 1.56

**Фон не отправлял куки FunPay.** `fetch` в MV3 service worker по умолчанию
идёт с `credentials: "same-origin"`, а запрос из фона кросс-доменный
(`chrome-extension://<id>` → `https://funpay.com`). Куки не прикреплялись, и
даже с живым воркером FunPay видел анонима. Исправлено во **всех** модулях
(19 запросов). Плюс `x-requested-with: XMLHttpRequest`, `accept: */*` и явный
`content-type: application/x-www-form-urlencoded; charset=UTF-8` — их шлют оба
рабочих опенсорс-клиента FunPay (`LIMBODS/FunPayAPI`, `funpayx/fpx`).

**Манифест.** Убран `update_url` (пережиток магазинной упаковки, для unpacked
бессмыслен); `version_name` доведён до `1.56 (Moded)` — он отставал от
`version`, и в списке расширений показывалась старая версия.

**Удалены все комментарии из кода расширения** (18 файлов). Они врали:
несколько из них («получатель — dialogId, а НЕ data-name», «data-name
отсутствует», «importScripts резолвится от корня расширения») были написаны
мной же и ровно в тот момент, когда были неверны.

**Новый набор `test_manifest.js`** (15 проверок): манифест так, как его видит
страница расширений — существование всех файлов, `importScripts` относительно
`background/`, разбираемость match-паттернов, совпадение версий, компиляция
каждого контент-скрипта как классического скрипта.

574 → 591 проверка, 11 наборов, всё зелёное.

**Правило из этих двух суток:** если есть сомнение в семантике платформы —
загружать расширение по-настоящему и читать лог браузера. Ни чтение исходника
вендора, ни 574 теста не заменяют одного запуска.

## Functional changes (v1.55)

**Авто-ответ отправлял сообщения не в тот узел — реальный баг, но не главный.**

Записано честно: в этот заход я объявил это *корневой причиной*. Имел в виду,
что расхождение с клиентом было, и оно было. Но настоящее молчание давали куки
(см. 1.56) — их я не проверил, потому что тестовый мок `fetch` подставлял
ответы и не требовал сессии.

`app.bundle.js` (лежит рядом со страницей чата, 205 КБ):

```js
o = { nodeId: r.data("id"), nodeName: r.data("name"), ... }   // r = $(".chat")

function H(){ return { node: o.nodeName, last_message: F.max, content: y.val(),
                       compact: o.compact, show_avatar: o.show_avatar,
                       /* + offer_id/seller_id для заказов */ } }
n.sendRequest("chat_message", H(), U, at)
```

`node` — это **`data-name`**, строка вида `users-10000001-10000001`. Числовой
`data-id` клиент использует только для ссылок `/chat/?node=…`. Три независимых
подтверждения в коде клиента: `chat_message`, `GET /chat/history` и
`addObject("chat_node", o.nodeName, …)`. `nodeName` присваивается ровно один раз
из `data("name")` и больше не меняется.

Что было у нас: `node: <числовой id>`. Плюс `sendReply` **не читал ответ**, а
`send()` возвращал успех безусловно — значит отказ помечал диалог отвеченным
(`lastSentAt`), и тот молчал навсегда. Отсюда и «иногда пишет не туда», и
«вообще не отвечает».

Ещё две находки:

- `data-name` лежит на `<div class="chat chat-float">`, а искался ровно
  `<div class="chat"` — совпадений не было **никогда**.
- Ответ FunPay — всегда HTTP 200; исход в JSON: `response.error` (отказ),
  `response.url` (редирект = тоже не отказ и не успех), иначе успех. Разбор
  — дословно по `Vt/U` из бандла.

Исправлено:

- `extractDialogMeta` читает элемент `.chat` (класс может быть `chat chat-float`)
  и отдаёт `name`, `lastMessage`, `offerId`, `sellerId`, `compact`, `showAvatar`.
- `sendReply` шлёт клиентский конверт `objects` + `request` + `csrf_token` и
  клиентский `data`: `node` = `data-name`, плюс `last_message` (max из
  `id="message-N"`), `compact`, `show_avatar`, `offer_id`/`seller_id`.
- `send()` возвращает результат сервера. Отказ → диалог НЕ помечается
  отвеченным и повторяется в следующем прогоне.
- Нет `data-name` — не отправляем ничего.

Тесты, которые враньё прятали, тоже переписаны:

- мок `/runner/` отдавал `"ok"` — не-JSON; любой честный разбор ответа давал бы
  отказ во всех тестах. Теперь отдаёт реальную форму `{"response":{},"objects":[]}`
  и позволяет имитировать `error` / `url` / HTML / HTTP 500.
- шаблон диалога содержал **мою выдумку** `<div class="chat-detail-list"
  data-name=…>` — элемента, которого на FunPay нет. Заменён на живой
  `<div class="chat chat-float" data-id data-name data-user data-tag>`.
- проверка «узел = id диалога, а не первый data-name» защищала ровно то
  неверное утверждение, из-за которого всё и сломалось. Инвариант переформулирован
  честно: `name` берётся только с `.chat`, посторонние `data-name` (модалки,
  список контактов) права голоса не имеют.
- `data-name` в шаблоне был одинаковым для всех диалогов — тест не мог
  различить, КУДА ушёл ответ. Теперь `peerId` параметризован.

Чего я этим НЕ утверждаю: что сервер принял бы и числовой `node` — это можно
проверить только живой отправкой. Утверждаю другое: теперь запрос совпадает с
официальным клиентом, а любой отказ сервера виден в логе и не приводит к
вечному молчанию.

Тестов: 11 наборов, 591 проверка.

---

## Functional changes (v1.54)

**Сердцебиение: расширение больше не может молчать.**

Диагностика по дампу живой страницы чата (`Чат _ FunPay.html`) показала, что
парсеры в порядке: `parseChatList` даёт 50 диалогов, `parseDialogMessages`
разбирает системные сообщения (`type=paid`, покупатель и заказ извлечены), а
полный прогон `autoAnswer()` на этой странице и реальном маркере отправляет 6
приветствий. Логика работала. Не работал запуск.

Профиль Chrome это подтвердил: у расширения `serviceworkerevents: []`, тогда как
у рабочих MV3-расширений в этом же профиле —
`["alarms.onAlarm","runtime.onInstalled","runtime.onStartup","storage.onChanged"]`.
Воркер не регистрировался, алармов ноль.

Ключ к размыканию круга: **`chrome.runtime.sendMessage` будит service worker**.
А вкладка FunPay у продавца открыта почти всегда. Поэтому:

- `content/scripts/funpay.js` раз в минуту шлёт фону `{key:"heartbeat"}`. Само
  сообщение будит воркер, тот вызывает `syncAlarms()` и восстанавливает алармы.
  Ничего нажимать и перезагружать не нужно.
- Если и после починки модуль остался без аларма — на FunPay появляется
  **красное предупреждение** с кнопкой «Починить». Молчаливый отказ стоил
  нескольких дней, теперь он невозможен.
- Отдельно обрабатывается `Extension context invalidated` (расширение
  обновили, а вкладка помнит старый контент-скрипт) — просьба просто нажать F5.

Найдено попутно:

- **Тестовый стаб расходился с продом: в `chrome.alarms` не было `getAll()`.**
  Реальный код зовёт его в самопроверке `syncAlarms()` и в `heartbeat` — стаб
  кидал исключение, `try/catch` его глотал, и проверки «проходили». Тот же
  класс ошибки, что и исторический `global.userData`. Стаб исправлен,
  `heartbeat` теперь покрыт тестами.
- Проверка «без конфига алармов нет» проходила только потому, что `init()` не
  успевал отработать. Заменена на корректный инвариант: модульных алармов нет,
  **сторож есть всегда**.
- Новый набор `test_sw_shared_scope.js`: грузит все модули в **одну** глобальную
  область, как `importScripts`. `require()` в остальных наборах даёт каждому
  модулю свою область и потому не видит ни коллизий `const` (падает весь
  воркер, молча), ни обращений к `window`/`document`/`DOMParser`, которых в
  воркере нет.

Тестов: 10 наборов, 540 проверок.

---

## Functional changes (v1.53)

**Само-восстановление: авто-ответ больше не может «просто перестать».**
Алармы теряются по внешним причинам (Chrome роняет их при обновлении
расширения), а восстановить их фону нечем: без аларма он не просыпается. Теперь
размыкают это два бытовых действия пользователя:

- **Открыл панель настроек на funpay.com** → `getPage` будит service worker, и
  тот вызывает `syncAlarms()` до отдачи страницы. Потерянные алармы на месте.

Плюс `tools/repair-now.js` — точечный ремонт «сейчас, без перезагрузки»:
создаёт недостающие алармы и сторож руками, пока на диске лежит версия без
само-восстановления. Идемпотентен.

Тестов: 9 наборов, 510 проверок.

---

## Functional changes (v1.52)

**Найдено диагностикой, а не догадками.** Вывод был такой: модуль включён,
приветствие заполнено, сессия `golden_key` есть, 31 диалог новее маркера — и
`"алармы": []`. Ни одного. Service worker не просыпался **никогда**, поэтому
авто-ответ не запускался вообще. Маркер `lastChatId` при этом не содержал поля
`acct` — то есть авто-ответ не работал с момента предыдущего обновления.

Почему это не рассасывалось само:

- `chrome.alarms.create(...)` вызывался **без `await`**. MV3 убивает воркер,
  как только не остаётся отслеживаемой работы, и последний `create()` в цикле
  спокойно терялся.
- Дальше круг замыкается: нет аларма → воркер не стартует → `init()` не
  выполняется → `syncAlarms()` не вызывается → аларма нет. Контент-скрипты шлют
  сообщения только по клику, так что открыть funpay.com — недостаточно.
- Chrome имеет обыкновение терять алармы при обновлении расширения. То есть
  каждое моё обновление само же и роняло авто-ответ.

Сделано:

- Все `chrome.alarms.create` / `clear` — с `await`.
- **Сторожевой аларм `funpay-watchdog` (5 мин), создаётся безусловно** — даже
  когда выключено всё. Его обработчик не зависит от конфига и вызывает
  `syncAlarms()`. Потерянные алармы восстанавливаются сами в течение 5 минут.
- `syncAlarms()` **проверяет себя**: после прогона читает `alarms.getAll()`, и
  если включённый модуль без аларма — пересоздаёт, а не помогло —
  `console.error` прямым текстом.
- При старте воркера в консоль пишется `включено: …; алармы: …` — состояние
  видно одним взглядом, без диагностики.
- Диагностика `tools/diagnose-auto-answer.js` теперь различает «аларма нет, но
  сторож живой, подожди 5 минут» и «нет ни того, ни другого — перезагрузи
  расширение».
- Тестов: 9 наборов, 509 проверок. Регресс: сторож создаётся при пустом конфиге,
  возвращает потерянный аларм и не падает на битом конфиге.

---

## Functional changes (v1.51)

- **Поле «Отвечать, только если сообщению не больше (минут)» не действовало
  вообще.** Модуль читал его как `globalThis.userData`, а `userData` объявлен в
  `service_worker.js` через `let` — лексический binding, который **не является
  свойством `globalThis`**. В service worker это `undefined`, поэтому в UI можно
  было поставить что угодно, а окно всегда было 60 минут. Остальные модули
  (`auto-review`, `after-review`) читают конфиг правильно, по цепочке областей —
  ошибка была в одной строке одной функции. Теперь конфиг берётся через `aaCfg()`.
- Тесты это **пропускали**, потому что подсунутый через `global.userData` конфиг
  попадает именно туда, куда в проде он не попадает никогда. Тестовый набор
  переведён на `AA.setCfg()`, и добавлен сторож: исходник модуля не должен
  читать конфиг через `globalThis`/`self`.
- `tools/diagnose-auto-answer.js` — диагностика «авто-ответ молчит» одним
  куском кода в консоль service worker. Вердикт покрывает выключенный модуль,
  потерянный аларм, протухшую сессию, уехавший маркер и глухое окно свежести.
- Тестов: 9 наборов, 504 проверки.

---

## Functional changes (v1.50)

**Отдельно и по делу: в v1.49 авто-ответ можно было выключить тумблером, а
можно было и «случайно» — он глох при открытом браузере.** Обе причины —
следствие борьбы с жалобой «шлёт в чат, даже если прошло больше часа после
перезапуска». Ограничение по возрасту оставлено, снос маркера убран.

- **Открытие браузера съедало ночные сообщения.** `onStartup` и `onInstalled`
  вызывали `resetChatWatermarks()`, которая поднимала маркер чтения до самого
  свежего сообщения и выходила, ничего не отправив. Итог: покупатель написал в
  3 часа, продавец открыл браузер в 9 — сообщение помечено прочитанным, ответа
  нет, в логах тишина. То же происходило при **каждом обновлении расширения**.
  Теперь на старте только пересборка алармов (`onExtensionReady`); смена
  аккаунта по-прежнему переснимает маркер, а «переключение без смены» уже
  покрыта меткой аккаунта в `lastChatId.acct`.
- **Окно свежести молча глушило всё при несовпадении часовых поясов.** FunPay
  печатает время в поясе аккаунта, сравнение идёт с часами браузера. Расхождение
  в 8 часов = «все сообщения вчерашние» = авто-ответ выключен, по мнению
  пользователя. Теперь, если за прогон отброшено всё и ни одного сообщения не
  ушло, модуль пишет в консоль предупреждение с фактическим «возрастом»
  сообщений, объяснением про пояса и подсказкой `0` для отключения окна.
- Подсказка поля «не больше (минут)» теперь говорит, что `0` — без ограничения,
  и отдельно предупреждает про часовой пояс.
- Тестов: 9 наборов, 498 проверок. Регресс на снос маркера при старте — в
  `test_service_worker.js`, регресс на молчаливое окно — в `test_auto_answer.js`.

---

## Functional changes (v1.49)

### Попутно исправлено

- **`after-review` был мёртв и починен.** id заказа на FunPay — хэш `AB12CD34`,
  а не число; узел чата на странице заказа — `users-10000001-10000002`, а не
  цифры; опрос шёл в `/orders/` («Покупки») вместо `/orders/trade`
  («Продажи»); текст отзыва не извлекался вовсе. За всё время модуль не отправил
  ни одного сообщения — теперь отправляет.
- **`myUserId` больше не `null`.** Атрибут `data-app-data` вырезался с ошибкой в
  один символ, `JSON.parse` падал всегда, и авто-ответ определял «свои»
  сообщения по нику вместо надёжного числового id.
- **Конфиг больше не перетирается.** Модули склеиваются по ключам: щелчок
  тумблера на странице настроек больше не стирает остальные поля модуля.
- **`auto-review` был мёртв по той же причине.** Блока `review-item-order` в
  живой вёрстке нет, и в отзыве заказа ссылки на заказ нет тоже — id заказа
  оттуда не извлекается в принципе. Разбор стал терпимым, ответ сервера
  разбирается (200 с `{"error":1}` раньше считался успехом и навсегда сжигал
  отзыв), маркер двигается только по успешным, а «ноль найденных отзывов» теперь
  громкое предупреждение, а не тишина. **Что именно ждёт `POST /orders/review` —
  не проверено, и в коде это написано прямым текстом.**
- **`&quot;?` — ловушка в регулярках.** Квантиатор относится только к `;`, поэтому
  `userId&quot;:\s*&quot;?(\d+)` не матчается на живом `userId&quot;:10000002`.
  Запасная ветка чтения `myUserId` была мертва в двух файлах.
- **Экспорт лотов.** Убрана «магическая строка»-плейсхолдер (совпадение с
  реальным секретом автовыдачи портило тело запроса), добавлен
  `revokeObjectURL`, имя файла больше не вставляется в HTML-атрибут. Логика
  вынесена в `content/scripts/export-body.js` и покрыта тестами.
- **Режим кастомизации:** клавиша «x» удаляла выбранный элемент прямо во время
  печати в поле; стрелки вырывали из него курсор.
- **`hexToRgb`** на пустом или мусорном цвете возвращал `NaN` → в CSS уезжало
  `rgb(NaN, NaN, NaN)`, браузер молча выбрасывал правило, тема «пропадала» без
  единой ошибки.
- Удалены `.tests/.chrome-tmp/` (13 МБ профиля Chrome) и `coverage/`, добавлен
  `.gitignore`.
- Фикстур с живой разметки — 6 (лента отзывов, `/chat/`, диалог, «Мои продажи»,
  страница заказа, заказ на 20 аккаунтов). Тестов: 9 наборов, 487 проверок.
- **Документация.** README переписан из журнала изменений в описание; заведены
  `docs/modules.md` (что делает каждый модуль и где ломается),
  `docs/architecture.md` (карта файлов и невидимые зависимости контент-скриптов
  от глобалов `funpay.js`), `docs/rules.md` (свод того, на чём этот проект
  горел). Убран вредный совет «заменить регулярки на DOMParser в фоновых
  скриптах»: `DOMParser` — `[Exposed=Window]`, в service worker его нет.

---

## Functional changes (v1.48)

**Надёжность: модули слушаются тумблера, авто-ответ не пишет «не туда» и не
отвечает на протухшее.** Полный разбор — в [`CODE-REVIEW.md`](CODE-REVIEW.md).

- **Единый источник конфига.** Страница настроек писала в `localStorage`
  страницы, фон читал `chrome.storage.local` — рассинхрон давал эффект
  «нельзя выключить» (особенно после импорта конфига по ключу, который не
  синхронизировался никогда). Появилась единственная точка записи
  `saveUserData()` + подписка фона на `chrome.storage.onChanged`.
- **Алармы живут ровно пока включён модуль.** Выключенный модуль не имеет
  будильника и не ходит на funpay.com (ни трафика, ни «призрачного» статуса
  «в сети»). При старте service worker алармы пересобираются по конфигу —
  лечит наследие после обновления расширения.
- **Окно свежести авто-ответа.** Отвечает только если самое свежее сообщение
  диалога моложе `maxAgeMinutes` (поле в настройках, по умолчанию 60, `0` —
  снять). Это закрывает «шлёт приветствие вчерашнему сообщению после
  перезапуска браузера». «Холодное возобновление» (>1 ч) стало сознательным
  переключателем, а не побочным эффектом.
- **Адресат ответа больше не берётся из страницы.** Узел чата — тот, который
  сами запросили (`?node=`), токен — из `data-app-data` контейнера диалога,
  имя собеседника — из шапки, а не из первого `.media-body` (такой блок есть
  у каждого контакта слева).
- **Маркер чтения чатов — свой на каждый аккаунт** (`lastChatId.acct` = хэш
  `golden_key`); сбрасывается при смене аккаунта, перезапуске браузера и
  обновлении расширения. Маркер = максимум `msgId`, а не «первый в списке».
- **`after-review` не пишет в первый попавшийся заказ.** Корень оказался
  хуже, чем выглядело: парсер ленты отзывов вырезал блок «подсчётом» закрытых
  `</div>`, на живой вёрстке он обрывался до `review-item-text`, и текст
  отзыва не читался **никогда** (проверено на живом профиле: 8 из 8). Без
  текста проверка «а тот ли это заказ» не срабатывала — поздравление улетало
  в чат первого заказа из `/orders/`. Разбор переписан; текст нормализуется с
  обеих сторон сравнения; из ключа дедупликации убрана дата (FunPay отдаёт её
  относительной — «3 месяца назад» — и та же реплика со временем становилась
  «новым отзывом»).
- **Бинды в чате** жмут кнопку отправки внутри формы чата, а не первую
  `.btn-gray.btn-round` на странице; пустое сообщение не отправляется.
- **Пакетные операции с лотами больше не обрываются на полуслове.**
  `$("body").data("app-data")["csrf-token"]` без атрибута давал `TypeError`
  ровно посередине дублирования/снятия/удаления лотов: часть уже изменена,
  остальное нет, на экране «ничего не произошло». Появился `csrfToken()`,
  импорт лотов при его отсутствии останавливается с текстом на кнопке.
- **Сообщения в фон принимает только основной кадр.** Раньше любой iframe на
  funpay.com получал API управления сессиями: `saveAccount`, `applyAccount`,
  `importAccounts` (чужие `golden_key`) и перезагрузку вкладки.
- **Мелочи, которые тихо ломали всё:** `importScripts` с обратным слэшем;
  `get-time` с `TypeError` при выключенном модуле; `advanced` без ответа и без
  перечитывания конфига (сохранённый текст авто-ответа применялся со второго
  раза); `setInterval`-утечка в `auto-review`; never-resolving промис в
  `auto-up`; `match(...)[1]` без null-check во всех трёх модулях (молча
  убивали модуль при разлогине); `translate()` без `encodeURIComponent`;
  дубль `escapeHtml` в `offerEdit.js`; `TypeError` в `profile.js` при клике по
  действию без выбранных лотов.
- **Тесты: 7 наборов вместо 3, 313 проверок, все зелёные.** Впервые есть
  фикстура, снятая байт-в-байт с живого funpay.com (`.tests/fixtures/`), и
  набор `.tests/test_real_markup.js`, который гоняет парсеры по ней — именно
  так и вскрылся баг с лентой отзывов. Починены два теста, которые падали сами
  по себе (дата «+3 месяца» давала прошлое; ожидание одного активного пункта
  навигации при двух навигациях), и дыра в стабе `sendMsg`, из-за которой
  хвост набора мог не выполняться, но код выхода оставался нулевым. Стаб
  `importScripts` в стабе резолвит пути от папки воркера (`background/`) — как
  Chrome, а не от корня расширения.

## Functional changes (v1.47)

**Auto-answer v5 — the «reply exactly an hour later» false trigger is gone
(dfg.txt case); greeting logic otherwise stays as v4.**

The dfg.txt bug: a dialog that ended on the buyer's remark (`seller_nick
18:02:35 «<3»` → `Marina15sok 18:02:57 «:D»`) still got a greeting at
`19:03:12` — the «cold re-check» (pending timer) parked the dialog and
fired the greeting 1 h later. That timer is what caused the false trigger.

- **The pending re-check mechanism is removed.** A dialog is now
re-processed **only when a new `msgId` arrives** (a real new message) —
there is no timer that re-opens a dead dialog «exactly an hour later».
- **Greeting logic = v4:** the standard greeting goes to
  - a **new dialog** where you have **not** yet written (first message),
  - a **cold dialog** (> 1 h of silence) — «cold resume»,
  - and **not** to an **active** dialog you are actively replying in
(don't interrupt).
- **Legacy `pending` marks are cleaned** out of `aaState` on the next run,
so stale fields from older versions don't linger in storage.
- **Keyword commands, `purchaseMessage` / `settlementMessage`** (once per
order), closed-deal (rule 12) and answered-last (rule 11) behaviour from
v1.45–v1.46 are unchanged.
- Test suite updated to the new semantics + a regression block for the
dfg.txt case (134 assertions across the whole suite, all green).

## Functional changes (v1.46)

**Auto-answer v4 — «not where needed, but where it should». Two real failure
classes fixed (from live logs): the greeting fired into a CLOSED deal, and a
buyer question («еще есть гарама?») sat unanswered for a full day.**

- **Closed deal ⇒ no greeting/commands.** If a *settled* (admin confirmed the
  order and paid out) or *refund* notification sits in the dialog AFTER the
  buyer's last human message, the dialog is “closed”: the default greeting and
  keyword commands are not sent into it (this was the 12:35 «здравствуйте, это
  авто-ответчик» after «Администратор подтвердил заказ и отправил деньги» and
  the 15:41 one after «Продавец вернул деньги покупателю»). A new buyer
  message after the event reopens the dialog. `purchaseMessage` /
  `settlementMessage` are event-driven and keep working (once per order).
- **Stale purchase events skipped.** `purchaseMessage` now fires only on a
  `paid` notification, and not at all if the same order is already settled /
  refunded in the dialog — no «спасибо за оплату» after the admin confirmed
  the order. `settlementMessage` on a settlement with a newer refund of the
  same order is skipped too.
- **Cold re-check (missed-reply fix).** When the dialog is still “hot” (<1 h
  since the buyer's last message) the greeting is deferred — but the dialog is
  now parked in a pending re-check instead of vanishing: previously the
  service worker advanced `lastChatId` past the message right after the first
  run, so the deferred reply was never re-evaluated and the question waited a
  day. The re-check fires when the 1 h window closes; if you (or the bot) have
  answered by then it is silently dropped. New buyer messages in the window
  move the re-check forward; stale re-checks (>24 h) are pruned so a dead
  dialog is never polled forever.
- **Parser: refund variant.** «Продавец X вернул деньги покупателю Y по
  заказу #ID» is now recognized as a refund (order + buyer extracted); a
  refund *to you* marks the dialog as “I am the buyer” (never reply). Dates
  with an explicit year («24 сентября, 2025, 10:12:33») parse correctly.
- **Regression tests** for all three live cases added (91 assertions in the
  auto-answer suite; 140 across the whole suite).

## Functional changes (v1.45)

**Auto-answer: false-positive fix (the «вфа» case).** The bot no longer
“answers” FunPay system notifications with the default greeting:

- **No greeting on purchase/payout notifications.** When `purchaseMessage`
  is empty the greeting is no longer sent in response to the «Покупатель…
  оплатил…» / «подтвердил заказ и отправил деньги продавцу…» notifications.
  The notification is not a buyer message — there is nothing to “reply” to.
  Purchase/payout events now trigger *only* the explicit `purchaseMessage` /
  `settlementMessage` (once per order). A silent buyer who later writes will
  get the greeting the normal way.
- **No duplicate greeting on stale dialogs.** The bot now tracks its own last
  message (human reply or «автоответ»). If it is newer than the buyer’s last
  human message, that message counts as “answered”: the standard reply and
  keyword commands are not re-fired for it when the dialog is reprocessed
  (e.g. after a payment/payout notification bumps it). First unanswered cold
  messages (>1 h) are still answered exactly once.
- Regression tests for the exact «вфа» scenario added to the auto-answer
  suite (silent buyer + payout notification → 0 sends; paid/settled after an
  existing auto-reply → no duplicate).

## Functional changes (v1.44)

Auto-answer v3 — per-order templates and spam protection (modeled on how real
selling bots handle NEW_ORDER / ORDER_STATUS_CHANGED events):

- **Separate “purchase” message.** New settings field «Ответ при покупке»
  (`purchaseMessage`). When someone buys from you the bot sends it **once per
  order** (deduplicated by order id in the `aaState` storage), instead of
  re-sending the greeting on every run. Works even when the buyer never wrote
  a message — the purchase notification alone is enough.
- **Separate “settlement” message.** «Ответ при выплате» (`settlementMessage`)
  is sent once per order when the payout notification names you as the seller
  (linked seller markup parsed; fallback to seller name).
- **No greeting duplicates.** With `purchaseMessage` empty the classic bug is
  fixed: in a hot dialog where you already wrote, a purchase no longer re-sends
  the default greeting; if the dialog is silent the greeting is sent once.
- **Purchase/settlement events are not gated by “last human message”.** The
  standard reply (greeting / 1-hour resume / command) still requires the
  buyer's last human message, but order events fire on their own.
- **Flood limit: max 6 sends per run** (guards against the FunPay rate limit).
- `parseFpDate` now understands English month names too.
- **Test suite & coverage.** `npm test` runs three suites (112 assertions):
  auto-answer on real-SSR fixtures, the service worker (alarms, messages,
  accounts, icon click) in a `vm` sandbox with `chrome` stubs, and the other
  background modules. `npm run test:coverage` (c8) reports ~99% of background
  lines covered (target was ≥ 80%).

Settings (extension icon → funpay.com/extension → Авто-ответ):

| Field | Meaning |
|---|---|
| Ответ по умолчанию (приветствие) | greeting; new dialog / cold (>1 h) resume |
| Ответ при покупке | once per order, on a purchase at you |
| Ответ при выплате | once per order, on a payout to you (empty = disabled) |
| Команды по ключевым словам | exact-keyword quick replies |
