// Массовые операции с лотами на странице профиля продавца (funpay.com/users/<id>/, раздел «Предложения»).

const BULK_LOTS_KEY = "bulk-lots";
const BULK_LOTS_STORE = "bulk-lots-off";
const BULK_LOTS_DEFAULTS = { delay: 700, minPrice: 1 };
// Сколько подряд «форма лота не распознана» терпим, прежде чем остановить прогон: это почти всегда сменившаяся разметка или протухшая сессия…
const BULK_LOTS_ABORT_AFTER = 3;

const bl = {
  mode: null,       // null | "discount" | "auto" | "restore"
  lots: [],         // лоты, собранные со страницы
  nodes: [],        // категории страницы
  barEl: null,      // наш div .bl-bar (клон не подходит: проверяем связность с документом)
  off: [],          // лоты, снятые этим режимом (chrome.storage.local)
  scales: {},       // node → коэффициент «цена в строке / цена лота» (см. ниже)
  busy: false,
  stop: false,
  op: "percent",    // percent | fixed | mul | div — что делаем с ценой
  value: "",
};

// ─ Цена в строке и цена в форме: коэффициент, а не «расхождение» ───────── data-s строки и поле price формы — два числа от FunPay, и на живом аккаунте они НЕ равны.
const BL_PRICE_SAME = 0.005; // ≤0,5% — это одна и та же цена, коэффициента нет
const BL_SCALE_TOL = 0.002;  // 0,2% — лоты категории кратны одному числу
const BL_DECADE_TOL = 0.02;  // ±2% от 10^N — считаем сдвигом на разряд
const BL_SCALE_MAX = 1e3;    // крупнее — уже не валюта и не комиссия

// Отношение цены в строке к цене лота. NaN (ноль или мусор в одном из источников) — это не «расхождение», сравнивать просто не с чем.
function blPriceRatio(rowPrice, formPrice) {
  const a = Number(rowPrice);
  const b = Number(formPrice);
  if (!Number.isFinite(a) || !Number.isFinite(b) || !(a > 0) || !(b > 0)) return NaN;
  return a / b;
}

// Кратен ли коэффициент степени десяти. Так выглядит разрядная ошибка («290.000» прочитали как 290 000 — отношение ровно 1000), и её нельзя принимать за конвертацию валюты.
function blIsDecadeShift(ratio) {
  if (!Number.isFinite(ratio) || !(ratio > 0)) return false;
  const k = Math.round(Math.log10(ratio));
  if (k === 0) return false;
  if (Math.abs(k) > 3) return true;
  return Math.abs(ratio / Math.pow(10, k) - 1) <= BL_DECADE_TOL;
}

// same — цены совпадают; scale — расхождение кратно одному коэффициенту (валюта смотрящего / комиссия в цене); shift — сдвиг на разряд…
function blPriceClass(rowPrice, formPrice) {
  const ratio = blPriceRatio(rowPrice, formPrice);
  if (!Number.isFinite(ratio)) return { kind: "none", ratio: NaN };
  if (Math.abs(ratio - 1) <= BL_PRICE_SAME) return { kind: "same", ratio: 1 };
  if (blIsDecadeShift(ratio)) return { kind: "shift", ratio };
  if (ratio < 1 / BL_SCALE_MAX || ratio > BL_SCALE_MAX) return { kind: "wild", ratio };
  return { kind: "scale", ratio };
}

// Во сколько раз цена в строке крупнее цены лота (1, если коэффициента нет).
function blRowScale(rowPrice, formPrice) {
  const ratio = blPriceRatio(rowPrice, formPrice);
  return Number.isFinite(ratio) && Math.abs(ratio - 1) > BL_PRICE_SAME ? ratio : 1;
}

function blMedian(values) {
  const list = values.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  return list.length ? list[Math.floor(list.length / 2)] : NaN;
}

// Коэффициент категории по лотам, у которых уже прочитана форма (baseExact).
function blLearnScales(items) {
  const seen = items || bl.lots;
  seen.forEach((lot) => {
    lot.priceOdd = "";
    lot.rowRatio = NaN;
  });
  const byNode = new Map();
  seen.forEach((lot) => {
    if (!lot.baseExact) return;
    const cls = blPriceClass(lot.dataPrice, lot.price);
    lot.rowRatio = cls.ratio;
    if (cls.kind !== "scale") return;
    if (!byNode.has(lot.node)) byNode.set(lot.node, []);
    byNode.get(lot.node).push(lot);
  });
  byNode.forEach((list, node) => {
    const ratio = blMedian(list.map((lot) => lot.rowRatio));
    if (!Number.isFinite(ratio)) return;
    bl.scales[node] = ratio;
    if (list.length < 2) return;
    list.forEach((lot) => {
      if (Math.abs(lot.rowRatio / ratio - 1) > BL_SCALE_TOL)
        lot.priceOdd =
          `цена в строке (${lot.dataText || lot.dataPrice}) относится к цене лота (${lot.price}) как ${blRatioText(lot.rowRatio)}, ` +
          `а вся категория — как ${blRatioText(ratio)}: в строке похоже на испорченную цену, цену не меняем`;
    });
  });
  blScaleNote();
  return bl.scales;
}

// Причина отказа по цене для записывающего прогона; "" — писать можно.
function blPriceRefusal(lot, formPrice) {
  if (lot.priceOdd) return lot.priceOdd;
  const cls = blPriceClass(lot.dataPrice, formPrice);
  if (cls.kind === "same" || cls.kind === "none") return "";
  const shown = lot.dataText || lot.dataPrice;
  if (cls.kind === "shift")
    return (
      `цена в строке (${shown}) отличается от цены в форме (${formPrice}) в ${blRatioText(cls.ratio)} раз — ` +
      "это сдвиг на разряд, как в ошибке ×1000 (v1.62); цену не меняем"
    );
  if (cls.kind === "wild")
    return `цена в строке (${shown}) и в форме (${formPrice}) различаются в ${blRatioText(cls.ratio)} раз — не похоже ни на валюту, ни на комиссию; цену не меняем`;
  return "";
}

// Одной строкой под действиями: в каких категориях цена в строке ≠ цена лота. Без неё предпросмотр выглядит враньем: в строке 275.00, а пишем 219.27.
function blScaleSummary() {
  const nodes = Object.keys(bl.scales);
  if (!nodes.length) return "";
  const parts = nodes.map((node) => {
    const group = bl.nodes.find((g) => g.node === node);
    return `${group ? `«${group.title}»` : `категория ${node}`} ×${blRatioText(bl.scales[node])}`;
  });
  return `цена в строке = цена лота (${parts.join(", ")}) — считаем от цены лота, строку пересчитываем тем же коэффициентом`;
}

function blScaleNote() {
  const $bar = blActionsBar();
  $bar.find(".bl-scale-note").remove();
  const text = blScaleSummary();
  if (text) $bar.prepend(`<div class="bl-scale-note">⚖️ ${escapeHtml(text)}</div>`);
}

function blSelected() {
  return bl.lots.filter((lot) => lot.selected);
}

// ─ цвета из темы страницы ──────────────────────────────────────────────── У FunPay несколько тёмных тем (black/night/cosmo) и они правят фон/текст страницы.
function blRgb(text) {
  const m = String(text || "").match(/rgba?\(([^)]+)\)/);
  if (!m) return null;
  const parts = m[1].split(/[,\s/]+/).filter((x) => x !== "").map(Number);
  const [r, g, b, a = 1] = parts;
  if (![r, g, b].every((x) => Number.isFinite(x))) return null;
  return { r, g, b, a: Number.isFinite(a) ? a : 1 };
}

function blCss(color) {
  return `rgb(${Math.round(color.r)}, ${Math.round(color.g)}, ${Math.round(color.b)})`;
}

function blLum(color) {
  const lin = (v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(color.r) + 0.7152 * lin(color.g) + 0.0722 * lin(color.b);
}

// Первый непрозрачный фон на пути вверх — это и есть то, на что ложится виджет.
function blOver(top, under) {
  const a = Math.min(Math.max(top.a, 0), 1);
  return {
    r: top.r * a + under.r * (1 - a),
    g: top.g * a + under.g * (1 - a),
    b: top.b * a + under.b * (1 - a),
    a: 1,
  };
}

const BL_LIGHT = { r: 255, g: 255, b: 255, a: 1 };
const BL_DARK_BASE = { r: 24, g: 26, b: 28, a: 1 };

function blTextColor(el, fallback) {
  for (let node = el; node && node.nodeType === 1; node = node.parentElement) {
    const c = blRgb(getComputedStyle(node).color);
    if (c) return c;
  }
  return fallback;
}

function blPageColors(probe) {
  const layers = [];
  let wallpaper = false;
  for (let node = probe; node && node.nodeType === 1; node = node.parentElement) {
    const cs = getComputedStyle(node);
    if (/url\(/.test(cs.backgroundImage || "")) {
      wallpaper = true;
      break;
    }
    const c = blRgb(cs.backgroundColor);
    if (c && c.a > 0) {
      layers.push(c);
      if (c.a >= 0.95) break;
    }
  }
  const fg = blTextColor(probe, BL_LIGHT);
  // Текст светлый → страница тёмная, даже если её фон — картинка или полностью задан чужими слоями.
  const darkByText = blLum(fg) > 0.5;
  const opaqueTop = layers.length > 0 && layers[layers.length - 1].a >= 0.95;
  let base = null;
  if (!opaqueTop) base = wallpaper || darkByText ? { ...BL_DARK_BASE } : { ...BL_LIGHT };
  let bg = base || { ...layers[layers.length - 1], a: 1 };
  for (let i = (base ? layers.length : layers.length - 1) - 1; i >= 0; i--) bg = blOver(layers[i], bg);
  return { bg, fg, dark: blLum(bg) < 0.45 };
}

function blApplyTheme() {
  const probe = $(".tc-item")[0] || $(".offer")[0] || document.body;
  if (!probe || typeof getComputedStyle !== "function") return;
  const { bg, fg, dark } = blPageColors(probe);
  const root = document.documentElement;
  if (!root || !root.style || !root.style.setProperty) return;
  const soft = dark ? 0.09 : 0.05;
  const set = (name, value) => root.style.setProperty(name, value);
  const lift = (c) =>
    dark
      ? { r: c.r + (255 - c.r) * soft, g: c.g + (255 - c.g) * soft, b: c.b + (255 - c.b) * soft, a: 1 }
      : { r: c.r * (1 - soft), g: c.g * (1 - soft), b: c.b * (1 - soft), a: 1 };
  set("--bl-panel", blCss(bg));
  // Поле ввода — тот же оттенок, что панель, но сдвинутый, чтобы рамка не сливалась: в тёмной теме чуть светлее, в светлой чуть темнее.
  set("--bl-input-bg", blCss(lift(bg)));
  set("--bl-fg", blCss(fg));
  // Акцент в тёмной теме светлее: #4f9aef на чёрном фоне — это ~4.4:1, для 12-пиксельных подписей (предпросмотр цены, «минимум 5» в отказах) мало.
  set("--bl-accent", dark ? "#79b1ef" : "#4f9aef");
  set("--bl-accent-strong", dark ? "#96c6f7" : "#4384d0");
  // Заливка кнопок в обеих темах остаётся насыщенной: белый текст на подсвеченном акценте читался бы плохо.
  set("--bl-fill", "#4f9aef");
  set("--bl-fill-strong", "#4384d0");
  set("--bl-line", dark ? "rgba(255, 255, 255, .26)" : "rgba(79, 154, 239, .6)");
  set("--bl-soft", dark ? "rgba(255, 255, 255, .08)" : "rgba(79, 154, 239, .06)");
  set("--bl-shadow", dark ? "rgba(0, 0, 0, .6)" : "rgba(0, 0, 0, .14)");
}

function blCfg() {
  const cfg = userData[BULK_LOTS_KEY] || {};
  const rawDelay = blParseMoney(cfg.delay);
  const rawPrice = blParseMoney(cfg.minPrice);
  const write = Math.max(250, Math.min(Math.round(Number.isFinite(rawDelay.value) ? rawDelay.value : BULK_LOTS_DEFAULTS.delay), 10000));
  const minPrice = Number.isFinite(rawPrice.value) ? rawPrice.value : BULK_LOTS_DEFAULTS.minPrice;
  return {
    // Пауза между ЗАПИСЯМИ. Чтения — вдвое меньше, но не меньше 150 мс: агрессивнее = жалоба от анти-бота (см. docs/modules.md про auto-up).
    write,
    read: Math.max(150, Math.round(write / 2)),
    minPrice: Math.max(0.01, Math.min(minPrice, 1000000)),
  };
}

function blSleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// «лоту / лотам» — одна форма, склонение только для читаемости счётчика.
function blPlural(n) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return "лоту";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return "лотам";
  return "лотам";
}

// Чужой профиль не трогаем никогда.
function blOwnProfile() {
  // Владелец: FunPay печатает кнопку управления у каждого блока категории; на публичной версии профиля её нет (проверено на живом дампе).
  if ($(".offer-list-title-button").length) return true;
  const app = $("body").data("app-data");
  const uid = Number(app && app.userId);
  const page = String(location.pathname).match(/\/users\/(\d+)/);
  return !!(uid && page && String(uid) === page[1]);
}

function blStoreKey() {
  const app = $("body").data("app-data");
  const uid =
    Number(app && app.userId) || (String(location.pathname).match(/\/users\/(\d+)/) || [])[1] || "0";
  return `${BULK_LOTS_STORE}:${uid}`;
}

// Список снятых лотов живёт в chrome.storage.local, а не в localStorage страницы: это единственный путь назад для снятого лота…
function blNormOff(raw) {
  const arr = Array.isArray(raw) ? raw : [];
  return arr
    .filter((x) => x && x.offer && x.node)
    .map((x) => ({
      offer: String(x.offer),
      node: String(x.node),
      title: String(x.title || ""),
      at: Number(x.at) || 0,
    }));
}

function blLoadOff() {
  const key = blStoreKey();
  return new Promise((resolve) => {
    try {
      chrome.storage.local.get([key], (res) => {
        const err = chrome.runtime.lastError;
        if (err) {
          console.warn(`[bulk-lots] не удалось прочитать список снятых лотов: ${err.message}`);
          return resolve([]);
        }
        resolve(blNormOff(res && res[key]));
      });
    } catch (e) {
      console.warn(`[bulk-lots] чтение списка снятых лотов упало: ${String((e && e.message) || e)}`);
      resolve([]);
    }
  });
}

// Перечитать список из хранилища и обновить всё, что на него смотрит.
function blRefreshOff() {
  return blLoadOff().then((list) => {
    bl.off = list;
    $(".bl-bar").find(".bl-count-off").text(String(list.length));
    if (bl.mode === "restore") blRestorePanel();
    if (bl.mode === "auto") bl.lots.forEach((lot) => blFlagLot(lot));
    return list;
  });
}

function blSaveOff(list) {
  bl.off = blNormOff(list);
  const key = blStoreKey();
  const warn = (msg) =>
    blLog(`Список снятых лотов не сохранился (${msg}) — после перезагрузки страницы возвращать будет нечего.`);
  try {
    chrome.storage.local.set({ [key]: bl.off.slice(-2000) }, () => {
      if (chrome.runtime.lastError) warn(chrome.runtime.lastError.message);
    });
  } catch (e) {
    warn(String((e && e.message) || e));
  }
  $(".bl-bar").find(".bl-count-off").text(String(bl.off.length));
}

function blFindOff(offer) {
  return bl.off.find((x) => x.offer === String(offer));
}

// Модель страницы: категории (.offer) и лоты (a.tc-item)
function blCollect() {
  bl.lots = [];
  bl.nodes = [];
  $(".offer").each((_, offerEl) => {
    const $offer = $(offerEl);
    const $title = $offer.find(".offer-list-title").first();
    const node = ($title.find("a").first().attr("href") || "").match(/\/lots\/(\d+)/)?.[1];
    // .offer на странице профиля — не только категории лотов: тем же классом обёрнут блок отзывов (проверено на живом дампе).
    if (!node) return;
    const group = {
      node,
      title: $title.find("a").first().text().trim() || `Категория ${node}`,
      $offer,
      $box: null,
      lots: [],
    };
    $offer.find("a.tc-item").each((__, rowEl) => {
      const $row = $(rowEl);
      const offer = ($row.attr("href") || "").match(/(?:^|[?&])(?:offer_id|offer|id)=(\d+)/)?.[1];
      if (!offer) return;
      if (group.lots.some((x) => x.offer === offer)) return;
      const $price = $row.find(".tc-price").first();
      // data-s — машинное число от FunPay («290.000», «450.000367»), разбираем строго: parseLocaleNumber съедает дробь из трёх знаков как тысячи.
      const dataRaw = String($price.attr("data-s") ?? "").trim();
      const dataNum = blParseMoney(dataRaw);
      const shown = parseMoney($price.text(), getPriceFromElement($price).currency);
      group.lots.push({
        offer,
        node,
        nodeTitle: group.title,
        title: $row.find(".tc-desc-text").first().text().trim() || `Лот ${offer}`,
        price: Number.isFinite(dataNum.value) ? dataNum.value : shown.amount,
        dataPrice: Number.isFinite(dataNum.value) ? dataNum.value : 0,
        dataLike: Number.isFinite(dataNum.value) ? dataNum : { decimals: 2, sep: "." },
        dataText: dataRaw,
        priceLike: Number.isFinite(dataNum.value) ? dataNum : { decimals: 2, sep: "." },
        currency: shown.currency,
        baseExact: false,
        // цена строки / цена формы и «эта цена выбивается из коэффициента категории» — заполняются blLearnScales после чтения форм
        rowRatio: NaN,
        priceOdd: "",
        $row,
        $box: null,
        selected: false,
        auto: null,
        active: null,
        scanned: false,
      });
    });
    if (!group.lots.length) {
      console.warn(
        `[bulk-lots] категория ${node} («${group.title}») — заголовок со ссылкой есть, а a.tc-item с offer?id= внутри нет. Раздел перерисован или разметка сменилась.`
      );
      return;
    }
    bl.nodes.push(group);
    bl.lots.push(...group.lots);
  });
  if (!bl.lots.length)
    console.warn(
      "[bulk-lots] на странице нет ни одного лота: .offer c a.tc-item[href*='offer?id='] не найден. Убедитесь, что это профиль продавца и раздел «Предложения» на месте."
    );
  return bl.lots.length;
}

// Квадратики с галочкой: у категории целиком и у отдельного лота Квадратики ищем в DOM по data-*…
function blBoxOf(lot) {
  return $(`.bl-box[data-lot="${CSS.escape(lot.offer)}"]`);
}
function blCatBoxOf(group) {
  return $(`.bl-box-cat[data-node="${CSS.escape(group.node)}"]`);
}

function blMakeBoxes() {
  // FunPay пересобирает раздел AJAX'ом, и часть старых узелков может пережить пересборку: перед созданием нового всё своё убираем, иначе квадратик и подпись задвоятся.
  $(".bl-box, .bl-choice-head").remove();
  bl.nodes.forEach((group) => {
    const $box = $(
      `<div class="bl-box bl-box-cat" data-node="${group.node}" title="Отметить всю категорию"><span class="bl-mark"></span></div>`
    );
    group.$box = $box;
    group.$offer.find(".offer-list-title").first().after($box);
    if (!group.$offer.find(".offer-list-title").length) group.$offer.prepend($box);
    // Подпись правого столбца — как «Выбрать» у пакетных операций профиля, иначе квадратик в конце строки выглядит случайным.
    group.$offer.find(".tc-header").first().append(`<div class="bl-choice-head">Выбрать</div>`);
  });
  bl.lots.forEach((lot) => {
    const $box = $(`<div class="bl-box" data-lot="${lot.offer}" title="Отметить лот"><span class="bl-mark"></span></div>`);
    lot.$box = $box;
    // В конец строки, правее цены: так же ставится колонка отметки у пакетных операций профиля (.action-lots), и этот вариант живёт на живой странице.
    lot.$row.append($box);
  });
}

function blDestroyBoxes() {
  $(".bl-box, .bl-flag, .bl-preview, .bl-panel").remove();
  bl.nodes.forEach((group) => (group.$box = null));
  bl.lots.forEach((lot) => {
    lot.$box = null;
    lot.selected = false;
  });
}

function blSyncBoxes() {
  bl.lots.forEach((lot) => blBoxOf(lot).toggleClass("is-on", !!lot.selected));
  bl.nodes.forEach((group) => {
    const $cat = blCatBoxOf(group);
    if (!$cat.length) return;
    const all = group.lots.every((lot) => lot.selected);
    $cat.toggleClass("is-on", all);
    $cat.toggleClass("is-part", !all && group.lots.some((lot) => lot.selected));
  });
}

bl.afterSelectionChange = function() {
  blSyncBoxes();
  blRenderControls();
  blPreview();
};

// Верхняя панель режимов и нижняя панель действий
function blToolbar() {
  // Клон нашей панели (страница пересобралась через innerHTML) выглядит как живая, но ссылки на неё у нас нет — убираем и ставим свою.
  const existing = $(".bl-bar")[0];
  if (existing && existing !== bl.barEl) $(existing).remove();
  if (bl.barEl && $.contains(document, bl.barEl)) return;
  // Первый блок с лотами, а не первый .offer: первым на странице профиля может оказаться и блок отзывов в той же обёртке.
  const $first = bl.nodes.length ? bl.nodes[0].$offer : $(".offer").first();
  if (!$first.length) return;
  $first.before(`
    <div class="bl-bar">
        <span class="bl-bar-title">Массовые операции с лотами:</span>
        <button type="button" class="bl-btn bl-mode" data-mode="discount">💸 Скидки и пересчёт цен</button>
        <button type="button" class="bl-btn bl-mode" data-mode="auto">⛔ Снять активность (без автовыдачи)</button>
        <button type="button" class="bl-btn bl-mode" data-mode="restore">↩ Вернуть активность <span class="bl-count-off">${bl.off.length}</span></button>
        <span class="bl-bar-hint">режим переключаемый: «Закрыть меню» или Esc выключает, применённое не откатывается</span>
    </div>`);
  bl.barEl = $(".bl-bar")[0];
}

const BL_MODE_LABELS = {
  discount: "Режим скидок",
  auto: "Режим снятия активности",
  restore: "Возврат активности",
};

function blActionsBar() {
  let $bar = $(".bl-actions");
  if (!$bar.length) {
    $("body").append(`<div class="bl-actions"><span class="bl-log"></span><div class="bl-controls"></div></div>`);
    $bar = $(".bl-actions");
  }
  return $bar;
}

function blLog(text) {
  const $bar = blActionsBar();
  $bar.css("display", "flex");
  $bar.find(".bl-log").text(text);
}

function blEnter(mode) {
  if (!["discount", "auto", "restore"].includes(mode)) return;
  // Тема могла смениться на открытой странице без перезагрузки.
  blApplyTheme();
  if (!blCollect()) {
    blLog("На странице не найдено ни одного лота — обновите страницу профиля.");
    return;
  }
  bl.mode = mode;
  $(".bl-bar").find(".bl-mode").removeClass("is-on");
  $(".bl-bar").find(`.bl-mode[data-mode="${mode}"]`).addClass("is-on");
  blMakeBoxes();
  if (mode === "restore") blFlagStoredLots();
  blRenderControls();
  blPreview();
  blScaleNote();
  blLog(
    `${BL_MODE_LABELS[mode]}: отметьте категории или лоты. На странице лотов — ${bl.lots.length}, категорий — ${bl.nodes.length}.`
  );
  // Список снятых приходит из хранилища асинхронно: счётчик на кнопке и панель возврата дорисовываются, когда он действительно на руках.
  blRefreshOff().then(() => {
    if (bl.mode !== mode) return;
    if (mode === "restore") blRestorePanel();
    blRenderControls();
  });
}


function blExit() {
  bl.mode = null;
  bl.stop = true;
  blDestroyBoxes();
  $(".bl-choice-head").remove();
  $(".bl-bar").find(".bl-mode").removeClass("is-on");
  $(".bl-actions").css("display", "none");
}

function blControls() {
  return blActionsBar().find(".bl-controls");
}

function blRenderControls() {
  if (!bl.mode) return;
  const sel = blSelected().length;
  const found = bl.lots.filter((lot) => lot.scanned && lot.auto === false).length;
  const chooser = `
        <button type="button" class="bl-btn bl-ghost bl-all">Выбрать все (${bl.lots.length})</button>
        <button type="button" class="bl-btn bl-ghost bl-none">Снять отметки</button>`;
  const tail = `
        <button type="button" class="bl-btn bl-ghost bl-stop" style="display:none">Остановить</button>
        <button type="button" class="bl-btn bl-ghost bl-cancel">Закрыть меню</button>`;
  if (bl.mode === "discount") {
    const seg = BL_OPS.map(
      (op) =>
        `<button type="button" class="bl-seg-btn ${bl.op === op ? "is-on" : ""}" data-kind="${op}" title="${BL_OP_HINTS[op]}">${BL_OP_LABELS[op]}</button>`
    ).join("");
    blControls().html(`
        <div class="bl-seg">${seg}</div>
        <input type="text" class="bl-input" placeholder="${BL_OP_PLACEHOLDERS[bl.op] || "значение"}" inputmode="decimal">
        <button type="button" class="bl-btn bl-primary bl-apply">Применить к ${sel} ${blPlural(sel)}</button>
        <button type="button" class="bl-btn bl-ghost bl-read">Уточнить цены лотов</button>
        ${chooser}${tail}`);
    blControls().find(".bl-input").val(bl.value);
  } else if (bl.mode === "auto") {
    blControls().html(`
        <button type="button" class="bl-btn bl-primary bl-scan">Проверить автовыдачу (${sel || bl.lots.length})</button>
        <button type="button" class="bl-btn bl-danger bl-deactivate" ${found ? "" : "disabled"}>Снять активность (${sel})</button>
        <button type="button" class="bl-btn bl-ghost bl-flagged">Отметить без автовыдачи (${found})</button>
        ${chooser}${tail}`);
  } else {
    const marked = $(".bl-list .bl-row input:checked").length || bl.off.length;
    blControls().html(`
        <button type="button" class="bl-btn bl-primary bl-restore">Вернуть активность (${marked})</button>
        <button type="button" class="bl-btn bl-ghost bl-clear">Очистить список</button>${tail}`);
    blRestorePanel();
    return;
  }
}

// Кнопки нижнего бара перерисовываются на каждое действие, поэтому обработчик один и делегированный.
$(document).on("click", ".bl-actions .bl-controls button", function(event) {
  event.preventDefault();
  const $b = $(this);
  if ($b.hasClass("bl-stop")) {
    bl.stop = true;
    blLog("Останавливаю после текущего лота…");
    return;
  }
  if (bl.busy || $b.prop("disabled")) return;
  if ($b.hasClass("bl-cancel")) return blExit();
  if ($b.hasClass("bl-all")) {
    bl.lots.forEach((lot) => (lot.selected = true));
    return bl.afterSelectionChange();
  }
  if ($b.hasClass("bl-none")) {
    bl.lots.forEach((lot) => (lot.selected = false));
    return bl.afterSelectionChange();
  }
  if ($b.hasClass("bl-flagged")) {
    bl.lots.forEach((lot) => (lot.selected = lot.scanned && lot.auto === false));
    return bl.afterSelectionChange();
  }
  if ($b.hasClass("bl-seg-btn")) {
    bl.value = $(".bl-input").val() ?? bl.value;
    const kind = String($b.data("kind"));
    if (!BL_OPS.includes(kind)) return;
    bl.op = kind;
    blRenderControls();
    blPreview();
    return;
  }
  if ($b.hasClass("bl-read")) return blReadPrices();
  if ($b.hasClass("bl-apply")) return blApplyDiscount();
  if ($b.hasClass("bl-scan")) return blScanAuto();
  if ($b.hasClass("bl-deactivate")) return blDeactivate();
  if ($b.hasClass("bl-restore")) return blRestore();
  if ($b.hasClass("bl-clear")) return blClearList();
});

$(document).on("input", ".bl-input", function() {
  bl.value = $(this).val();
  blPreview();
});

$(document).on("change", ".bl-list input", function() {
  const marked = $(".bl-list .bl-row input:checked").length || bl.off.length;
  $(".bl-controls .bl-restore").text(`Вернуть активность (${marked})`);
});

$(document).on("keydown", (event) => {
  if (event.key === "Escape" && bl.mode && !bl.busy) blExit();
});

// Арифметика цены
function blValue() {
  const $input = $(".bl-input");
  const raw = ($input.length ? $input.val() : bl.value) ?? "";
  const parsed = blParseMoney(raw);
  return Number.isFinite(parsed.value) ? parsed.value : 0;
}

// Возвращает {price} либо {skip: причина}. Причина обязательна: «пропустили молча» неотличимо от «сломалось».
function blParseMoney(raw) {
  let text = String(raw ?? "").replace(/[ \s]/g, "").replace(/[^\d.,-]/g, "");
  if (!text.replace(/[.,-]/g, "")) return { value: NaN, error: "в цене нет цифр" };
  const neg = (text.match(/-/g) || []).length % 2 === 1;
  text = text.replace(/-/g, "");
  const seps = text.match(/[.,]/g) || [];
  if (seps.length > 1) return { value: NaN, error: "в цене больше одного разделителя" };
  let int = text,
    frac = "",
    sep = "";
  if (seps.length === 1) {
    sep = seps[0];
    const at = text.indexOf(sep);
    int = text.slice(0, at);
    frac = text.slice(at + 1);
    if (!/^\d*$/.test(frac)) return { value: NaN, error: "после разделителя не цифры" };
  }
  const value = Number(`${int || "0"}.${frac || "0"}`);
  if (!Number.isFinite(value)) return { value: NaN, error: "не число" };
  return { value: neg ? -value : value, decimals: frac.length, sep: sep || "." };
}

// Цену отдаём в ТОМ же виде, в каком поле прислало FunPay (тот же разделитель), но всегда с копейками: два знака после него.
function blRound(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function blFormatMoney(value, like) {
  const sep = (like && like.sep) || ".";
  let text = blRound(value).toFixed(2);
  if (sep === ",") text = text.replace(".", ",");
  return text;
}

// Для предпросмотра: человек должен видеть ровно то число, которое уйдёт в форму, поэтому форматирование то же, что и при записи.
function blMoneyText(value, like) {
  return blFormatMoney(value, like && like.sep ? like : { decimals: 2, sep: "." });
}

const BL_OPS = ["percent", "fixed", "mul", "div"];
// Подписи в сегменте держим короткими (место в нижней строке ограниченно), пояснения — в title и в placeholder поля.
const BL_OP_LABELS = { percent: "−%", fixed: "−сумма", mul: "×", div: "÷" };
const BL_OP_PLACEHOLDERS = {
  percent: "скидка, %",
  fixed: "насколько снизить (валюта лота)",
  mul: "увеличить в N раз, напр. 1000",
  div: "уменьшить в N раз, напр. 1000",
};
const BL_OP_HINTS = {
  percent: "снизить цену на процент",
  fixed: "снизить цену на фиксированную сумму в валюте лота",
  mul: "умножить цену на число — точечная правка, не скидка",
  div: "разделить цену на число — этим же возвращают цены, уехавшие в ×1000",
};

// Возвращает { price, ratio } либо { skip: "почему не трогаем" }.
function blTarget(current, value, op, minPrice) {
  if (!(current > 0)) return { skip: "нет цены" };
  if (!(value > 0)) return { skip: "значение не введено" };
  let next;
  if (op === "percent") {
    if (value >= 100) return { skip: "скидка ≥100%" };
    next = current * (1 - value / 100);
  } else if (op === "fixed") {
    next = current - value;
  } else if (op === "mul") {
    next = current * value;
  } else if (op === "div") {
    if (value === 1) return { skip: "÷1 — цена не меняется" };
    next = current / value;
  } else {
    return { skip: "не выбрано действие" };
  }
  if (!Number.isFinite(next)) return { skip: "не число" };
  if (next <= 0) return { skip: "цена уходит в ноль" };
  // Скидка обязана снижать. Любое «не снизилось» — признак, что мы что-то поняли про цену неправильно, и писать это нельзя.
  if ((op === "percent" || op === "fixed") && next >= current) return { skip: "цена не снижается" };
  const ratio = next / current;
  if (ratio > 1e6 || ratio < 1e-6) return { skip: "множитель слишком большой" };
  next = blRound(next);
  if (next < minPrice) return { skip: `ниже минимума (${minPrice})` };
  // Скидка после округления не должна «съехать» обратно в исходную цену.
  if ((op === "percent" || op === "fixed") && next >= current) return { skip: "цена не снижается" };
  return { price: next, ratio: next / current };
}

// 0.95 → «0,95», 0.001 → «0,001», 1000 → «1000» — без хвоста нулей.
function blRatioText(ratio) {
  const digits = Math.abs(ratio) >= 100 ? 0 : Math.abs(ratio) >= 1 ? 3 : 4;
  return String(Number(ratio.toFixed(digits))).replace(".", ",");
}

// После успешной правки строка лота обязана показать новую цену: иначе человек листает страницу и видит старые числа, а «правильные» только в запросе.
function blUpdateRowPrice(lot, value, like, scale = 1) {
  const $price = lot.$row.find(".tc-price").first();
  if (!$price.length) return;
  const shown = value * (Number.isFinite(scale) && scale > 0 ? scale : 1);
  $price.attr("data-s", blFormatMoney(shown, { decimals: like.decimals ?? 2, sep: "." }));
  const $unit = $price.find(".unit").first();
  const unit = $unit.length ? $unit.text().trim() : lot.currency || "";
  $price
    .children("div")
    .first()
    .html(`${escapeHtml(blMoneyText(shown, like))} <span class="unit">${escapeHtml(unit)}</span>`);
}

// Причины отказов — на странице, а не только в консоли: «почему 4 лота отклонил» должно быть видно сразу, без F12.
function blShowRefusals(bad, skipped) {
  const rows = [];
  (bad || []).forEach((x) => rows.push({ id: blItemId(x.item), title: x.item && (x.item.title || (x.item.lot && x.item.lot.title)), error: x.error }));
  (skipped || []).forEach((x) => rows.push({ id: x.id, title: x.title, error: `пропущен: ${x.error}` }));
  $(".bl-refusals").remove();
  if (!rows.length) return;
  const shown = rows.slice(0, 40);
  const html =
    `<div class="bl-refusals"><div class="bl-refusals-head">Отказов и пропусков: ${rows.length}` +
    (rows.length > shown.length ? ` (показаны первые ${shown.length})` : "") +
    `</div>` +
    shown
      .map(
        (x) =>
          `<div class="bl-refusal"><b>${escapeHtml(String(x.id || "?"))}</b> ${escapeHtml(String(x.title || "").slice(0, 60))} <span>— ${escapeHtml(String(x.error || ""))}</span></div>`
      )
      .join("") +
    `</div>`;
  blActionsBar().prepend(html);
}

function blPreview() {
  if (bl.mode !== "discount") return;
  const cfg = blCfg();
  const value = blValue();
  let will = 0;
  bl.lots.forEach((lot) => {
    lot.$row.find(".bl-preview").remove();
    if (!lot.selected) return;
    const res = blTarget(lot.price, value, bl.op, cfg.minPrice);
    if (res.price) will++;
    // Пока цена не подтверждена из формы лота, предпросмотр приблизительный: отображаемая цена может быть в валюте смотрящего (своим коэффициентом).
    const mark = lot.baseExact ? "" : "≈";
    const from = blMoneyText(lot.price, lot.priceLike);
    const odd = !!lot.priceOdd;
    let text = res.price
      ? `${mark}${from} → ${blMoneyText(res.price, lot.priceLike)}  (×${blRatioText(res.ratio)})`
      : `пропуск: ${res.skip}`;
    if (odd && res.price) text += "  ⚠ цена под вопросом";
    lot.$row.find(".tc-price").first().append(
      `<div class="bl-preview ${res.price && !odd ? "" : "is-warn"}">${escapeHtml(text)}</div>`
    );
  });
  const rest = blSelected().length - will;
  $(".bl-controls .bl-apply").text(
    `Применить к ${will} ${blPlural(will)}${rest ? ` (ещё ${rest} — пропуск)` : ""}`
  );
}

// Форма лота: чтение (GET offerEdit) и запись (POST offerSave) Один GET offerEdit, без логики повтор: решает blReadForm.
async function blGetOfferEdit(lot) {
  const res = await fetch(`https://funpay.com/lots/offerEdit?node=${lot.node}&offer=${lot.offer}&location=offer`, {
    headers: { accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.01" },
  });
  return { status: res.status, html: res.ok ? await res.text() : "" };
}

// Читает и разбирает форму лота.
async function blReadForm(lot) {
  let reason = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    const got = await blGetOfferEdit(lot);
    let again = false;
    const $f = got.html ? $("<div>").html(got.html) : null;
    if (!$f) {
      reason =
        `offerEdit ответил HTTP ${got.status}` +
        (got.status === 429 ? " (упор в лимит запросов — пауза между лотами меньше, чем просит FunPay)" : "");
      again = got.status === 429 || got.status === 503 || got.status >= 500;
    } else {
      const missing = ["offer_id", "node_id", "price"].filter((name) => !$f.find(`[name="${name}"]`).length);
      if (missing.length) {
        // Что именно вернулось важнее самого факта: «Доступ запрещен», страница логина и заглушка anti-bot требуют разных действий.
        const head = (String($f.find("title").text()).trim() || $f.text().replace(/\s+/g, " ").trim()).slice(0, 80);
        reason =
          `в ответе на HTTP ${got.status} нет полей ${missing.join(", ")} — форма лота не распознана ` +
          `(что вернулось: «${head}»)`;
        again = true;
      } else {
        const offerId = String($f.find('[name="offer_id"]').first().val() || "").trim();
        // Единственная по-настоящему опасная ошибка здесь — отправить форму без offer_id: FunPay создаст новый лот вместо правки.
        if (offerId && offerId !== String(lot.offer))
          throw new Error(`в форме offer_id=${offerId}, ожидался ${lot.offer} — не та форма`);
        if (!offerId) throw new Error("поле offer_id пустое — форма лота не распознана");
        const priceRaw = String($f.find('[name="price"]').first().val() ?? "").trim();
        const priceNum = blParseMoney(priceRaw);
        if (!Number.isFinite(priceNum.value))
          throw new Error(`не удалось разобрать цену «${priceRaw.slice(0, 24)}» из поля формы: ${priceNum.error}`);
        return {
          html: got.html,
          price: priceNum.value,
          priceRaw,
          priceLike: priceNum,
          active: blFlag($f, "active"),
          auto: blFlag($f, "auto_delivery"),
          secrets: String($f.find('[name="secrets"]').first().val() ?? "").trim(),
        };
      }
    }
    if (again && attempt === 0) {
      console.warn(`[bulk-lots] лот ${lot.offer}: ${reason} — повторяю GET через 1.5 с`);
      await blSleep(1500);
      continue;
    }
    throw new Error(reason);
  }
  throw new Error(reason);
}

// null = поля нет в форме (не знаю), true/false = прочитали.
function blFlag($f, name) {
  const $el = $f.find(`[name="${name}"]`).first();
  if (!$el.length) return null;
  const tag = String($el[0].tagName || "").toLowerCase();
  if (tag === "select") {
    const value = String($el.val() ?? "").trim().toLowerCase();
    return !["", "0", "off", "no", "none", "false"].includes(value);
  }
  if ($el[0].hasAttribute("checked")) return true;
  return !!$el[0].checked;
}

// Round-trip всей формы так, как её отправил бы браузер (тот же путь, что у «Отключить» в page/profile.js), с точечными overrides.csrf берётся из app-data страницы…
async function blWriteForm(lot, form, overrides) {
  const token = csrfToken();
  if (!token) throw new Error("на странице нет csrf-токена — обновите страницу");
  const params = serializeOfferForm(form.html, {
    exclude: ["csrf_token"],
    overrides: { deleted: "", location: "offer", ...overrides },
  });
  const res = await fetch("https://funpay.com/lots/offerSave", {
    method: "POST",
    headers: {
      accept: "application/json, text/javascript, */*; q=0.01",
      "content-type": "application/x-www-form-urlencoded; charset=UTF-8",
      "x-requested-with": "XMLHttpRequest",
    },
    body: `csrf_token=${encodeURIComponent(token)}&${params.toString()}&`,
  });
  return blParseSave(await res.text(), res.status);
}

// Успех явный (done / url), отказ явный (errors / error / msg).
function blParseSave(text, status) {
  const head = String(text ?? "").replace(/\s+/g, " ").trim();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = null;
  }
  if (!json || typeof json != "object") {
    if (status != 200) return { ok: false, error: `HTTP ${status}` };
    if (/<!doctype|<html|<form/i.test(head)) return { ok: false, error: "в ответе HTML вместо JSON (сессия протухла?)" };
    return { ok: true, note: `ответ не JSON, принят по статусу 200: ${head.slice(0, 60)}` };
  }
  for (const box of [json, json.response, json.data]) {
    if (!box || typeof box != "object") continue;
    if (box.done === true || box.done === 1) return { ok: true };
    if (typeof box.url === "string" && box.url) return { ok: true };
    const errors = box.errors;
    if (errors && typeof errors == "object" && Object.keys(errors).length)
      return {
        ok: false,
        error: Object.entries(errors)
          .map(([k, v]) => `${k}: ${typeof v == "object" ? JSON.stringify(v) : v}`)
          .join("; "),
      };
    const msg = box.error ?? box.msg;
    if (msg !== undefined && msg !== null && msg !== 0 && msg !== "0" && msg !== false && String(msg).length)
      return { ok: false, error: String(msg) };
  }
  return { ok: true, note: `в ответе нет done/url — принято как успех: ${head.slice(0, 60)}` };
}

// Движок прогона: по одному лоту, с паузой, с кнопкой «Остановить» и аварийной остановкой на пачке одинаковых «форма не распознана».
function blItemId(item) {
  return String((item && (item.offer ?? (item.lot && item.lot.offer))) ?? "?");
}
function blItemTitle(item) {
  return String((item && (item.title ?? (item.lot && item.lot.title))) ?? blItemId(item));
}

// «Формы не те» — повод остановить прогон: сменившаяся разметка или протухшая сессия, дальше идут только бесполезные запросы.
function blIsThrottle(text) {
  return /HTTP 429|HTTP 50[0-9]|HTTP 5[1-9][0-9]/.test(String(text || ""));
}

function blFormLooksBroken(text) {
  const s = String(text || "");
  if (blIsThrottle(s)) return false;
  return /не распознана|не та форма|HTTP 4|HTTP 5|протухла/.test(s);
}

// Первая причина отказа — её обязательно надо показать человеку: «аварийно остановлен» без ответа «почему» гоняет его в консоль (rules.md §3).
function blFirstReason(bad) {
  const seen = [];
  (bad || []).forEach((x) => {
    const e = String((x && x.error) || "").slice(0, 160);
    if (e && !seen.includes(e)) seen.push(e);
  });
  return seen.join(" | ");
}

async function blRun(items, worker, delay) {
  const done = [];
  const bad = [];
  let unknown = 0;
  let aborted = false;
  for (let i = 0; i < items.length; i++) {
    if (bl.stop) {
      blLog(`Остановлено на ${i} из ${items.length}; готово ${done.length}, отказов ${bad.length}.`);
      break;
    }
    const item = items[i];
    blLog(`[${i + 1}/${items.length}] ${blItemTitle(item)} (${blItemId(item)}) …`);
    let failed = "";
    try {
      const res = await worker(item);
      if (res && res.ok === false) {
        failed = String(res.error || "");
        bad.push({ item, error: res.error });
        console.warn(`[bulk-lots] лот ${blItemId(item)}: ${res.error}`);
      } else {
        done.push({ item, note: res && res.note });
      }
    } catch (e) {
      failed = String((e && e.message) || e);
      bad.push({ item, error: failed });
      console.warn(`[bulk-lots] лот ${blItemId(item)}: ${failed}`);
    }
    unknown = blFormLooksBroken(failed) ? unknown + 1 : 0;
    if (unknown >= BULK_LOTS_ABORT_AFTER) {
      aborted = true;
      blLog(
        `Прогон остановлен на ${i + 1}/${items.length}: ${unknown} лота подряд с ошибкой «${bad[bad.length - 1].error}». Разметка формы или сессия не те — дальше не иду.`
      );
      break;
    }
    // После лимита ждём вдвое дольше: стучаться чаще — снова получить 429.
    if (i + 1 < items.length) await blSleep(blIsThrottle(failed) ? delay * 2 : delay);
  }
  return { done, bad, stopped: bl.stop, aborted };
}

// Хвост итогового сообщения: ручная остановка и авария — разные беды, и их надо различать.
function blRunSuffix(res) {
  if (res && res.aborted) return " — прогон аварийно остановлен: формы лотов не распознаются, дальше не шли";
  if (res && res.stopped) return " — ПРОГОН ОСТАНОВЛЕН кнопкой, часть лотов не тронута";
  return "";
}

// keepStop — НЕ сбрасывать флаг остановки.
function blStart(label, keepStop) {
  const stopped = bl.stop;
  bl.busy = true;
  bl.stop = keepStop ? stopped : false;
  blControls().find(".bl-stop").css("display", "");
  blControls()
    .find("button")
    .not(".bl-stop")
    .prop("disabled", true);
  blLog(`${label}: старт, лотов — ${bl._total || 0}.`);
}

function blFinish(text) {
  bl.busy = false;
  bl.stop = false;
  blRenderControls();
  blLog(text);
}

// Режим 1 — скидки
async function blReadPrices() {
  const cfg = blCfg();
  const items = blSelected().length ? blSelected() : bl.lots;
  if (!items.length) return blLog("Отметьте лоты, которым нужно уточнить цену.");
  bl._total = items.length;
  blStart("Уточнение цен");
  const res = await blRun(items, async (lot) => {
    const form = await blReadForm(lot);
    // Расхождение цены строки и цены формы здесь НЕ отказ: чтение ничего не меняет, а этот прогон за тем и нужен…
    lot.price = form.price;
    lot.priceLike = form.priceLike;
    lot.baseExact = true;
    return { ok: true };
  }, cfg.read);
  blLearnScales(items);
  const odd = items.filter((lot) => lot.priceOdd);
  const scale = blScaleSummary();
  blFinish(
    `Цены уточнены у ${res.done.length} лот(ов), отказов ${res.bad.length}` +
      `${odd.length ? `, подозрительных цен ${odd.length}` : ""}${blRunSuffix(res)}. ` +
      `Предпросмотр ниже по реальной цене лота${scale ? `; ${scale}` : ", расхождения с ценой в строке нет."}`
  );
  blShowRefusals(res.bad, odd.map((lot) => ({ id: lot.offer, title: lot.title, error: lot.priceOdd })));
  blPreview();
}

async function blApplyDiscount() {
  const cfg = blCfg();
  const value = blValue();
  if (!(value > 0)) return blLog("Введите положительное число — процент, сумму или множитель.");
  const chosen = blSelected();
  if (!chosen.length) return blLog("Отметьте лоты или категории — пересчитывать нечего.");
  // Цена строки ≠ цена лота (см.
  const stale = chosen.filter((lot) => !lot.baseExact);
  let readNote = "";
  const readErrors = new Map();
  if (stale.length) {
    bl._total = stale.length;
    blStart(`Читаем цены лотов перед пересчётом (${stale.length})`);
    const read = await blRun(stale, async (lot) => {
      const form = await blReadForm(lot);
      lot.price = form.price;
      lot.priceLike = form.priceLike;
      lot.baseExact = true;
      return { ok: true };
    }, cfg.read);
    blLearnScales(stale);
    if (read.bad.length)
      console.warn("[bulk-lots] формы не прочитаны, лоты в план не войдут:", read.bad.map((x) => `${blItemId(x.item)}: ${x.error}`));
    read.bad.forEach((x) => readErrors.set(blItemId(x.item), String(x.error)));
    // «Остановить» на чтении — это «ничего не пиши»: окно подтверждения после такой кнопки было бы издевательством, поэтому выходим до первой записи.
    if (read.stopped) {
      blFinish(
        `Пересчёт не начат: остановлено по кнопке, формы прочитаны у ${read.done.length} из ${stale.length}. Отмеченные лоты не тронуты.`
      );
      blShowRefusals(read.bad);
      return;
    }
    // Прерванное ЧТЕНИЕ — ещё не причина отменять пересчёт: считаем по тому, что прочитали, а прочие лоты идут в список отказов со своей причиной.
    if (!read.done.length) {
      blFinish(
        `Пересчёт не начат: ни одна форма лота не прочитана (${blFirstReason(read.bad) || "нет ответа"})${blRunSuffix(read)}. Отмеченные лоты не тронуты.`
      );
      blShowRefusals(read.bad);
      return;
    }
    if (read.bad.length)
      readNote = `формы не прочитаны у ${read.bad.length}${read.aborted ? " (чтение остановлено)" : ""}`;
  }
  blLearnScales(chosen);
  // После чтения форм прогон всё ещё «занят»: любой выход ДО blStart записи обязан освободить busy, иначе кнопки останутся выключенными до перезагрузки страницы.
  const bail = (text) => (stale.length ? blFinish(text) : blLog(text));
  const unreadable = chosen.filter((lot) => !lot.baseExact);
  const plan = [];
  const skipped = [];
  unreadable.forEach((lot) =>
    skipped.push({ id: lot.offer, title: lot.title, error: readErrors.get(String(lot.offer)) || "форму лота не прочитал — цены не знаю" })
  );
  chosen
    .filter((lot) => lot.baseExact)
    .forEach((lot) => {
      if (lot.priceOdd) {
        skipped.push({ id: lot.offer, title: lot.title, error: lot.priceOdd });
        return;
      }
      const res = blTarget(lot.price, value, bl.op, cfg.minPrice);
      if (res.price) plan.push({ lot, from: lot.price, to: res.price, ratio: res.ratio });
      else skipped.push({ id: lot.offer, title: lot.title, error: res.skip });
    });
  if (!plan.length)
    return bail(`Нечего менять. Пропущено: ${skipped.length ? skipped.map((x) => `${x.title}: ${x.error}`).join(" | ") : "отмеченных лотов нет"}.`);
  // Показываем ровно те строки, которые уйдут в форму, а не «примерно» — по ним видно, куда едут знаки.
  const sample = plan
    .slice(0, 4)
    .map((x) => `${blMoneyText(x.from, x.lot.priceLike)} → ${blMoneyText(x.to, x.lot.priceLike)}`)
    .join(", ");
  const ratios = plan.map((x) => x.ratio);
  const lo = Math.min(...ratios);
  const hi = Math.max(...ratios);
  if (
    !confirm(
      `Пересчитать цены у ${plan.length} лот(ов): ${BL_OP_LABELS[bl.op]} ${value}.\n\n` +
        `Например: ${sample}.\n` +
        `Все цены изменятся в ${blRatioText(lo)}…${blRatioText(hi)} раза.\n\n` +
        `За основу берётся цена из формы лота, её же и отдаём обратно в ту же форму — ` +
        `поэтому цена в строке (она в валюте смотрящего) на расчёт не влияет.\n` +
        (blScaleSummary() ? `${blScaleSummary()}.\n` : "") +
        `Откажем только там, где отношение цен похоже на сдвиг разряда (×10/×100/×1000) ` +
        `или на испорченное число в конкретном лоте.\n` +
        `Значение применяется к цене в валюте лота. Пропущено заранее: ${skipped.length}.\n\n` +
        `Первый раз на аккаунте — прогоните на одном лоте и сверьте на сайте.`
    )
  )
    return bail("Пересчёт отменён — цены лотов перечитаны, сами лоты не тронуты.");
  bl._total = plan.length;
  blStart(`Пересчёт цен (${BL_OP_LABELS[bl.op]} ${value})`, true);
  const res = await blRun(plan, async ({ lot }) => {
    const form = await blReadForm(lot);
    // Последняя проверка перед записью: форма могла прийти не той, что в предпросмотре (лот правили в другой вкладке), — сдвиг разряда ловится и здесь…
    const refusal = blPriceRefusal(lot, form.price);
    if (refusal) return { ok: false, error: refusal };
    // Считаем от цены ИЗ ФОРМЫ: цена в строке — она же, умноженная на коэффициент категории, и процент от неё дал бы чужую цену.
    const target = blTarget(form.price, value, bl.op, cfg.minPrice);
    if (!target.price) return { ok: false, error: `пересчёт от цены формы (${form.price}): ${target.skip}` };
    // Отдаём в ТОМ же формате, в котором поле пришло: тот же разделитель и то же число знаков. Иначе FunPay дописывает/съедает знаки.
    const sent = blFormatMoney(target.price, form.priceLike);
    const back = blParseMoney(sent);
    const step = 0.005;
    if (!Number.isFinite(back.value) || Math.abs(back.value - target.price) > step + 1e-9)
      return { ok: false, error: `цена «${sent}» не подтвердила сама себя (${back.value} ≠ ${target.price}) — не пишу` };
    const r = await blWriteForm(lot, form, {
      price: sent,
      // Отдаем ровно то состояние активности, что принесли из формы: случайное «""» сняло бы лот с публикации.
      active: form.active === false ? "" : "on",
    });
    if (r.ok) {
      // Считаем коэффициент ДО перезаписи модели: он живёт в паре (dataPrice, старая цена формы), а старая цена вот-вот станет новой.
      const scale = blRowScale(lot.dataPrice, form.price);
      lot.price = target.price;
      lot.priceLike = form.priceLike;
      lot.dataPrice = target.price * scale;
      lot.dataText = blFormatMoney(lot.dataPrice, { decimals: 2, sep: "." });
      lot.rowRatio = scale;
      lot.baseExact = true;
      blUpdateRowPrice(lot, target.price, form.priceLike, scale);
    }
    return r;
  }, cfg.write);
  const unclear = res.done.filter((x) => x.note).length;
  blFinish(
    `Пересчёт цен (${BL_OP_LABELS[bl.op]} ${value}): изменено ${res.done.length}, отклонено ${res.bad.length}` +
      `${unclear ? `, принято без явного подтверждения — сверьте руками (${unclear})` : ""}` +
      `${skipped.length ? `, пропущено ${skipped.length}${readNote ? ` (${readNote})` : ""}` : ""}` +
      `${blRunSuffix(res)}.`
  );
  if (skipped.length) console.warn("[bulk-lots] пропущено заранее:", skipped.map((x) => `${x.id} «${x.title}»: ${x.error}`));
  blLearnScales(bl.lots);
  blShowRefusals(res.bad, skipped);
  blPreview();
}

// Режим 2 — снятие активности у лотов без автовыдачи
async function blScanAuto() {
  const cfg = blCfg();
  const items = blSelected().length ? blSelected() : bl.lots;
  if (!items.length) return blLog("Отметьте лоты или категории.");
  bl._total = items.length;
  blStart("Скан автовыдачи");
  const res = await blRun(items, async (lot) => {
    const form = await blReadForm(lot);
    // auto === null — поля auto_delivery в форме нет. Второй признак — непустые secrets.
    lot.auto = form.auto === null ? !!form.secrets : form.auto;
    lot.active = form.active;
    if (form.price > 0) {
      lot.price = form.price;
      lot.baseExact = true;
    }
    lot.scanned = true;
    blFlagLot(lot);
    if (form.auto === null)
      console.warn(
        `[bulk-lots] лот ${lot.offer}: поля auto_delivery в форме нет, решаю по secrets (автовыдача=${lot.auto}). Проверьте разметку offerEdit.`
      );
    return { ok: true };
  }, cfg.read);
  // Скан и так заглянул в форму каждого лота — заодно учится коэффициент «цена строки / цена лота», чтобы режим скидок стартовал уже с ним.
  blLearnScales(items);
  const noAuto = bl.lots.filter((lot) => lot.scanned && lot.auto === false);
  const inactive = bl.lots.filter((lot) => lot.scanned && lot.active === false);
  bl.lots.forEach((lot) => {
    if (lot.scanned && lot.auto === false && !blFindOff(lot.offer)) lot.selected = true;
  });
  blFinish(
    `Скан: проверено ${res.done.length}, отказов ${res.bad.length}. Без автовыдачи — ${noAuto.length} (отмечены), уже неактивных — ${inactive.length}${blRunSuffix(res)}. Жмите «Снять активность».`
  );
}

function blFlagLot(lot) {
  lot.$row.find(".bl-flag").remove();
  if (!lot.scanned) return;
  const bits = [];
  if (lot.auto === false) bits.push("ОТСУТСТВУЕТ АВТОВЫДАЧА");
  else if (lot.auto === true) bits.push("автовыдача есть");
  if (lot.active === false) bits.push("неактивен");
  else if (lot.active === true) bits.push("активен");
  if (!bits.length) return;
  lot.$row.find(".tc-desc").first().append(`<div class="bl-flag">${escapeHtml(bits.join(" · "))}</div>`);
}

function blFlagStoredLots() {
  bl.lots.forEach((lot) => {
    if (!blFindOff(lot.offer)) return;
    lot.$row.find(".bl-flag").remove();
    lot.$row.find(".tc-desc").first().append(`<div class="bl-flag is-ok">снят нами — можно вернуть</div>`);
  });
}

async function blDeactivate() {
  const cfg = blCfg();
  const items = blSelected().filter((lot) => !blFindOff(lot.offer));
  if (!items.length) return blLog("Отметьте лоты, которым нужно снять активность.");
  const unchecked = blSelected().filter((lot) => !(lot.scanned && lot.auto === false));
  const message = unchecked.length
    ? `Среди отмеченных ${unchecked.length} лот(ов), где автовыдача НЕ помечена как отсутствующая. Снять активность всем ${items.length} отмеченным?`
    : `Снять активность у ${items.length} лот(ов)? Лоты уйдут из продажи; вернуть — кнопкой «Вернуть активность».`;
  if (!confirm(message)) return;
  bl._total = items.length;
  blStart("Снятие активности");
  const res = await blRun(items, async (lot) => {
    const form = await blReadForm(lot);
    if (form.active === false) return { ok: false, error: "уже неактивен" };
    const res = await blWriteForm(lot, form, { active: "" });
    if (res.ok) {
      lot.active = false;
      blFlagLot(lot);
      blSaveOff([...bl.off, { offer: lot.offer, node: lot.node, title: lot.title, at: Date.now() }]);
    }
    return res;
  }, cfg.write);
  blFinish(
    `Снятие активности: снято ${res.done.length}, отказов ${res.bad.length}${blRunSuffix(res)}. ` +
      `Список для возврата сохранён (${bl.off.length}) — кнопка «Вернуть активность».`
  );
  if (res.bad.length) console.warn("[bulk-lots] отказы при снятии:", res.bad.map((x) => `${blItemId(x.item)}: ${x.error}`));
}

// Режим 3 — вернуть активность
function blRestorePanel() {
  if (!$(".bl-panel").length)
    blActionsBar().before(
      `<div class="bl-panel"><div class="bl-panel-head">Снятые этим режимом лоты <span class="bl-panel-note">список в этом браузере, по id аккаунта</span></div><div class="bl-list"></div></div>`
    );
  if (!bl.off.length) {
    $(".bl-panel .bl-list").html(`<div class="bl-empty">Список пуст — этот режим ещё ничего не снимал.</div>`);
  } else {
    $(".bl-panel .bl-list").html(
      bl.off
        .map(
          (x) =>
            `<label class="bl-row"><input type="checkbox" checked data-offer="${escapeHtml(x.offer)}" data-node="${escapeHtml(x.node)}">` +
            `<span class="bl-row-title">${escapeHtml(x.title || `Лот ${x.offer}`)}</span>` +
            `<span class="bl-row-sub">кат. ${escapeHtml(x.node)} · ${escapeHtml(new Date(x.at || Date.now()).toLocaleDateString("ru-RU"))}</span></label>`
        )
        .join("")
    );
  }
  $(".bl-panel").css("display", "flex");
  blActionsBar().css("display", "flex");
}

function blChosenRestore() {
  const picked = [];
  $(".bl-list .bl-row input:checked").each((_, el) => {
    const offer = String($(el).data("offer"));
    const node = String($(el).data("node"));
    const entry = bl.off.find((x) => x.offer === offer && x.node === node);
    if (entry && !picked.includes(entry)) picked.push(entry);
  });
  return picked.length ? picked : bl.off.slice();
}

function blRestore() {
  const cfg = blCfg();
  const items = blChosenRestore();
  if (!items.length) return blLog("Список снятых лотов пуст.");
  if (!confirm(`Вернуть активность ${items.length} лот(ам)? Они снова появятся в продаже.`)) return;
  const rest = bl.off.slice();
  bl._total = items.length;
  blStart("Возврат активности");
  blRun(
    items,
    async (entry) => {
      const lot = { offer: entry.offer, node: entry.node, title: entry.title || `Лот ${entry.offer}` };
      const form = await blReadForm(lot);
      if (form.active === true) return { ok: false, error: "уже активен" };
      const res = await blWriteForm(lot, form, { active: "on" });
      if (res.ok) {
        const at = rest.findIndex((x) => x.offer === entry.offer && x.node === entry.node);
        if (at >= 0) rest.splice(at, 1);
        blSaveOff(rest);
      }
      return res;
    },
    cfg.write
  ).then((res) => {
    blFinish(
      `Возврат активности: включено ${res.done.length}, отказов ${res.bad.length}${blRunSuffix(res)}. В списке осталось ${bl.off.length}.`
    );
    blRestorePanel();
    if (res.bad.length) console.warn("[bulk-lots] отказы при возврате:", res.bad.map((x) => `${blItemId(x.item)}: ${x.error}`));
  });
}

function blClearList() {
  if (!bl.off.length) return blLog("Список уже пуст.");
  if (!confirm(`Забыть список снятых лотов (${bl.off.length})? Сами лоты не изменятся, но вернуть их этой кнопкой уже нельзя.`)) return;
  blSaveOff([]);
  blRestorePanel();
  blRenderControls();
  blLog("Список очищен.");
}

// Вход Раздел «Предложения» FunPay пересобирает сам.
function blNeedsRebuild() {
  if (!$(".offer").length) return false;
  if (!bl.barEl || !$.contains(document, bl.barEl)) return true;
  if (!bl.mode) return false;
  const row = bl.lots.length && bl.lots[0].$row && bl.lots[0].$row[0];
  if (row && !$.contains(document, row)) return true;
  return !$(".bl-box").length;
}

function blInit() {
  blApplyTheme();
  blRefreshOff();
  if (!blCollect()) return;
  blToolbar();
  // FunPay подгружает вкладки профиля через AJAX: если раздел пересобрали, режим нужно пересобрать, иначе чекбоксы останутся на мёртвых узлах.
  let timer = null;
  const observer = new MutationObserver(() => {
    if (timer || !$(".offer").length) return;
    timer = setTimeout(() => {
      timer = null;
      const keep = bl.mode;
      if (!blNeedsRebuild()) return;
      console.info("[bulk-lots] раздел лотов перерисован — режим пересобран");
      // Сначала перечитать лоты: панель вставляется перед блоком из bl.nodes, а старые ссылки после пересборки висят в отсоединённом поддереве.
      blCollect();
      blApplyTheme();
      blToolbar();
      blRefreshOff();
      if (keep) blEnter(keep);
    }, 500);
  });
  observer.observe(document.body || document.documentElement, { childList: true, subtree: true });
}

// Отметка лота и всей категории — делегированные обработчики: переживают и пересборку раздела, и сотни строк без сотен слушателей.
$(document).on("click", "a.tc-item .bl-box", function(event) {
  event.preventDefault();
  event.stopPropagation();
  if (bl.busy) return blLog("Прогон ещё идёт — сначала «Остановить».");
  const offer = String($(this).data("lot"));
  const lot = bl.lots.find((x) => x.offer === offer);
  if (!lot) return blLog(`Лот ${offer} не найден среди лотов страницы — обновите страницу профиля.`);
  lot.selected = !lot.selected;
  bl.afterSelectionChange();
});

$(document).on("click", ".bl-box-cat", function(event) {
  event.preventDefault();
  event.stopPropagation();
  if (bl.busy) return blLog("Прогон ещё идёт — сначала «Остановить».");
  const node = String($(this).data("node"));
  const group = bl.nodes.find((g) => g.node === node);
  if (!group) return blLog(`Категория ${node} не найдена среди блоков страницы — обновите страницу профиля.`);
  const on = !$(this).hasClass("is-on");
  group.lots.forEach((lot) => (lot.selected = on));
  bl.afterSelectionChange();
});

// Верхняя панель вешается один раз: кнопки режимов живут в ней.
$(document).on("click", ".bl-bar .bl-mode", function(event) {
  event.preventDefault();
  const mode = String($(this).data("mode"));
  if (bl.busy) return blLog("Прогон ещё идёт — сначала «Остановить».");
  if (bl.mode === mode) blExit();
  else if (bl.mode) {
    blExit();
    blEnter(mode);
  } else blEnter(mode);
});

if (userData[BULK_LOTS_KEY]?.active && blOwnProfile()) {
  blInit();
}
