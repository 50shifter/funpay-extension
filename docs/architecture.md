# Архитектура и зависимости

Проект — MV3-расширение Chrome. Три изолированных мира: **service worker**
(фон), **контент-скрипты** (страницы FunPay), **страницы расширения**
(настройки). Общаются через `chrome.runtime.sendMessage` и
`chrome.storage.local`.

```
                     chrome.storage.local  ← единый источник правды
                              ▲
        ┌─────────────────────┼─────────────────────┐
        │                     │                     │
  service worker        контент-скрипты        страницы настроек
  background/           content/               assets/settings/
        │                     │                     │
  алармы MODULE_ALARMS   манифест content_scripts   chrome-extension://
  ходят GET на funpay    живут в DOM FunPay         их открывает человек
```

Ни общей памяти, ни прямых вызовов. Всё, что один мир знает о другом, — то, что
лежит в `storage` или прилетело сообщением.

---

## 1. Service worker

`background/service_worker.js` — единственная точка входа, `importScripts`
спрашивает модули вручную (ES-модули в SW этого манифеста недоступны).

```
service_worker.js
├── MODULE_ALARMS          ← единственное место, где задаются интервалы
├── syncAlarms()           ← включает/выключает алармы по active-флагам
├── onMessage              ← обычный слушатель (для контент-скриптов, у них есть sender.tab)
├── onMessage #2           ← отдельный слушатель для hooks-* (у страниц расширения sender.tab === undefined)
└── storage.onChanged      ← на смену конфига пересобирает алармы
```

Модули:

| файл | роль |
|---|---|
| `modules/auto-up.js` | продление лотов |
| `modules/auto-answer.js` | ответы в чатах |
| `modules/auto-review.js` | отзывы покупателям |
| `modules/after-review.js` | сообщения за отзывы |

Каждый модуль — объект с `run()` (или эквивалентом), читает свой кусок
`chrome.storage.local`, пишет своё состояние. Общий контракт: **молчать, если
выключен**, и **не падать**, если ответа нет.

### Правила, без которых SW ломается

- **`DOMParser` недоступен.** Он `[Exposed=Window]`, в service worker его нет.
  Разбор HTML — только терпимыми регулярками. Это не «пока так», это ограничение
  платформы.
- **SW умирает в любой момент.** Между алармами он спит, при обновлении
  перезапускается. Всё состояние — в `storage`, никаких модульных переменных
  «как памяти».
- **`saveUserData()` вызывается после записи состояния.** Иначе SW успеет уснуть
  до сброса, и водораздел потеряется.
- **`importScripts` резолвится от папки самого воркера** (`background/`), а не
  от корня расширения. Путь `background/modules/x.js` даёт
  `background/background/modules/x.js` → 404 → мёртвой строкой оказывается весь
  service worker. Тестовый шим (`node:vm`) обязан делать то же самое, иначе
  тесты проверяют не тот код, что исполняется.

### Границы доверия в onMessage

```js
if (sender && sender.frameId > 0) return false;   // iframe на странице — не наш
if (!sender.tab) return false;                    // не контент-скрипт
```

Отдельный слушатель для `hooks-*` пропускает сообщения **только** от самого
расширения (`sender.id === chrome.runtime.id`), потому что страницам расширения
поле `tab` не положено по определению.

---

## 2. Контент-скрипты

Порядок в `manifest.json` — это порядок исполнения. Он же и граф зависимостей.

| match | файлы | что делает |
|---|---|---|
| `https://funpay.com/**` | `jquery.js`, `funpay.js`, `custom.js` | ядро: конфиг, шаблоны, темы, CSS |
| `https://funpay.com/*extension` | `content/main/index.js` | панель управления на FunPay |
| `…/*lots/offerEdit?node=*` | `page/fonts.js`, `page/offerEdit.js` | редактирование лота |
| `…/*chat/?node=*` | `page/chat.js` | чат |
| `…/*lots/*/` | `page/lots.js` | карточка лота |
| `…/*users/*` | `export-body.js`, `page/profile.js`, `page/bulk-lots.js` | профиль продавца |
| `…/*lots/*/trade` | `page/trade.js` | оформление заказа |

### Невидимая связь, которая всё ломает

`content/scripts/funpay.js` объявляет **глобалы**, и все `page/*.js` их
используют. Это не модули, это общие переменные окна:

| файл | зависит от |
|---|---|
| `page/chat.js` | `escapeHtml` `formatMoney` `getPriceFromElement` `translate` `userData` |
| `page/lots.js` | `formatMoney` `getPriceFromElement` `userData` |
| `page/offerEdit.js` | `escapeHtml` `formatMoney` `getPriceFromElement` `parseLocaleNumber` `parseMoney` `translate` `userData` |
| `page/profile.js` | `csrfToken` `getParams` `serializeOfferForm` `userData` |
| `page/bulk-lots.js` | `csrfToken` `escapeHtml` `getPriceFromElement` `parseMoney` `serializeOfferForm` `userData` — цены при этом через **свои** `blParseMoney`/`blFormatMoney`, см. rules.md §17 |
| `page/trade.js` | `formatMoney` `getPriceFromElement` `parseLocaleNumber` `userData` |
| `custom.js` | `buildCss` `escapeHtml` `userData` |
| `main/index.js` | `buildCss` `csrfToken` `escapeHtml` `formatMoney` `getPriceFromElement` `parseMoney` `saveUserData` `userData` |

Отсюда два жёстких правила:

1. **`funpay.js` всегда идёт первым** в любом `content_scripts`, где есть ещё
   что-то. Переставил в манифесте — получил `ReferenceError` на живой странице
   и молча мёртвый модуль.
2. **Новый `page/*.js` обязан быть самодостаточным** либо явно объявлять, что
   ему нужно. Идеальный вариант — не полагаться на глобалы вовсе; если
   полагаешься, добавь файл в `match` вместе с `funpay.js`.

`page/profile.js` исторически был одним файлом и зависел от `export-body.js`
тоже через глобал. Логика сборки тела экспорта вынесена в
`content/scripts/export-body.js` и стоит в манифесте **перед** `profile.js`.

**Состояние контент-скрипта — только в `chrome.storage.local`.**
`page/bulk-lots.js` хранит там список лотов, снятых из-за отсутствия
автовыдачи (`bulk-lots-off:<id аккаунта>`), — permission `storage` даёт
контент-скрипту прямой доступ, `chrome.runtime.lastError` обязателен при
колбэк-форме. В `localStorage` страницы этот список класть нельзя: он единственный
путь назад для снятого лота, а «очистить данные сайта» на FunPay сносит
`localStorage` вместе с ним. Список живёт в одном браузере — поэтому снятый лот
второй раз «на снятие» не отмечается, а «Забыть список» предупреждает, что
вернуть лоты уже нечем.

### Ещё про контент-скрипты

- `funpay.js` живёт на **всех** страницах FunPay, поэтому любой его баг — баг
  всего продукта. `hexToRgb`, например, на мусорном вводе возвращал
  `rgb(NaN, NaN, NaN)` и молча убивал всё CSS-правило; теперь `[0,0,0]`.
- `csrfToken()` читается из `body[data-app-data]`. Разбор —
  `(?:&quot;)?`, а **не** `&quot;?`: второй вариант делает необязательной только
  `;`, и регулярка не совпадает никогда. Эта ошибка встречалась в двух файлах и
  в «исправленном» запасном пути.
- `sanitizeRemoteHtml` / `safeSelector` / `safeColor` / `safeCssUrl` — единственные
  ворота для всего, что приходит из чужого конфига. Новый путь «вставить HTML»
  обязан проходить через них.

---

## 3. Страницы расширения

| файл | что |
|---|---|
| `assets/settings/runner.html` | панель настроек, список модулей, бинды, статистика |
| `assets/css/*.css`, `content/style.css`, `content/main/main.css` | темы и панель |

`runner.html` управляет модулями через `data-module="…"` + `data-key="…"`.
Ключи, которые реально читают модули:

| модуль | ключи |
|---|---|
| `auto-up` | `auto-up.active` |
| `auto-answer` | `auto-answer.active`, `.value`, `.purchaseMessage`, `.settlementMessage`, `.maxAgeMinutes` |
| `auto-review` | `auto-review.active`, `.value` |
| `after-review` | `after-review.active`, `.stars-1` … `.stars-5` |
| `bulk-lots` | `bulk-lots.active`, `.delay`, `.minPrice` |

**Слияние конфига — глубокое, и это важно.** `applyConfig` (SW) и `mirrorConfig`
(`funpay.js`) мержат объекты модулей, а не заменяют. Иначе тумблер на `runner.html` стирал бы у модуля остальные поля. Регресс на это есть в тестах.

---

## 4. Как добавить новый модуль

1. `background/modules/<name>.js` — объект с `run()`, читает `storage`, пишет
   своё состояние, **молчит, если выключен**.
2. Прописать в `MODULE_ALARMS` (интервал) и в `importScripts`.
3. `case "<name>":` в обработчике аларма.
4. Строку в `runner.html`: `data-module="<name>"` + тумблер `data-key="<name>"`.
5. В `sendFullConfig` в `content/main/index.js` — чтобы панель видела состояние.
6. Тест в `.tests/`, **на живой фикстуре**, а не на придуманной разметке.
7. Если модуль ходит на новый домен — в `optional_host_permissions`, а не в
   `host_permissions`: разрешение должно запрашиваться по клику.

---

## 5. Тесты

`.tests/run-all.js` — точка входа (`npm test`), пятнадцать наборов.

| набор | что проверяет |
|---|---|
| `test_auto_answer.js` | водоразделы, возраст, шаблоны |
| `test_service_worker.js` | алармы, onMessage, границы доверия, слияние конфига |
| `test_modules.js` | auto-up / after-review / вспомогательные |
| `test_export_body.js` | сборка тела экспорта, имя файла |
| `test_real_markup.js` | парсеры на байт-точных дампах FunPay |
| `test_after_review.js` | связка «отзыв → заказ → чат» |
| `test_chat_binds.js` | команды по ключевым словам |
| `test_new_page.js` | контент-скрипты страниц |
| `test_bulk_lots.js` | массовые операции с лотами на живом срезе профиля: выбор, цена из формы, снятие и возврат активности, остановка прогона |
| `test_manifest.js` | манифест: версия, периметры разрешений, порядок контент-скриптов |
| `test_sw_shared_scope.js` | общее лексическое окружение SW (`const`/`let` между `importScripts`) |
| `test_live_conversation.js` | авто-ответ на живой переписке |

Фикстуры в `.tests/fixtures/` — **обезличенные**, но байт-точные копии живых
страниц. Генераторы: `make-fixtures.js`, `make-fixture-bulk.py`, `make-fixture-lots.py`. Проверка, что
в дерево не просочились реальные никнеймы/id/токены: `scrub-privacy.py`.

Живой проверки требуют парсеры. Тест на выдуманной разметке хуже отсутствия
теста: он создаёт ложную уверенность. Так было с `auto-review` — его тест
проходил три года на разметке, которой в FunPay никогда не было, пока
проверяющий не посмотрел на живую страницу.
