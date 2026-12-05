if (!localStorage.getItem("extension")) {
  localStorage.setItem("extension", "{}");
}
;
const userData = JSON.parse(localStorage.getItem("extension"));
function saveUserData() {
  let raw = "{}";
  try {
    raw = JSON.stringify(userData);
  } catch {
    return raw;
  }
  localStorage.setItem("extension", raw);
  mirrorConfig(raw);
  return raw;
}
function mirrorConfig(raw) {
  (async () => {
    let incoming;
    try {
      incoming = JSON.parse(raw);
    } catch {
      return;
    }
    let current = null;
    try {
      ({ extension: current } = await chrome.storage.local.get("extension"));
    } catch {
      return;
    }
    const base = current && typeof current === "object" ? current : {};
    const merged = { ...base, ...incoming };
    for (const key of Object.keys(merged)) {
      const a = base[key], b = incoming[key];
      const isPlain = (v) => v && typeof v === "object" && !Array.isArray(v);
      if (isPlain(a) && isPlain(b)) merged[key] = { ...a, ...b };
    }
    try {
      chrome.storage.local.set({ extension: merged });
    } catch {
    }
  })();
}
function csrfToken() {
  const data = $("body").data("app-data");
  const token = data && data["csrf-token"];
  return typeof token === "string" && token ? token : null;
}
async function getAccountList() {
  const res = await chrome.runtime.sendMessage({ key: "listAccounts" });
  return res && res.accounts ? res.accounts : [];
}
(async () => {
  const old = localStorage.getItem("accounts");
  if (!old) return;
  try {
    const arr = JSON.parse(old);
    if (Array.isArray(arr) && arr.length)
      chrome.runtime.sendMessage({ key: "importAccounts", accounts: arr.map((a) => ({ name: String(a?.[0] ?? ""), cookie: String(a?.[1] ?? "") })) });
  } catch {
  }
  localStorage.removeItem("accounts");
})();
if (userData.theme && userData.theme[0] != "default") {
  const themeCss = () => inlineStyleCss(JSON.parse(localStorage.getItem("extension_css"))?.[userData.theme[0]] ?? "");
  $("html").append(`<style type="text/css" class="theme-css">${themeCss()}</style>`);
  const getBody = new MutationObserver(() => {
    if ($("body")[0]) {
      $(".theme-css").remove();
      $("html").append(`<style type="text/css" class="theme-css">${themeCss()}</style>`);
      getBody.disconnect();
    }
    ;
  });
  getBody.observe(document, {
    childList: true,
    subtree: true
  });
}
;
const loadFunpay = new MutationObserver(function() {
  if (!$(".nav.navbar-nav.navbar-right.logged")[0]) {
    return;
  }
  this.disconnect();
  $(".nav.navbar-nav.navbar-right.logged").prepend(`<li><a href="https://funpay.com/extension" class="redirection-extension">Extension</a></li>`);
  const price = userData["target-price"];
  if (price?.active) {
    const element = $(".badge.badge-balance");
    if (element[0]) {
      const balance = parseMoney(element.text());
      const target = parseMoney(price.summa, balance.currency).amount;
      element.text(
        formatMoney(balance.amount, balance.currency) + (price.money ? ` | ${formatMoney(target - balance.amount, balance.currency)}` : "") + (price.procent && target ? ` | ${(balance.amount / target * 100).toFixed(1)}%` : "") + (price.name ? ` | ${price["collection-name"]}` : "")
      );
    }
  }
  if (userData["calculator"]?.active) {
    $(".dropdown.hidden-sm.hidden-xs li").eq(0).after(`<li class="dropdown"><input placeholder="\u041A\u0430\u043B\u044C\u043A\u0443\u043B\u044F\u0442\u043E\u0440" id="calculator" /></li>`);
    $("#calculator").on("keyup", function(event) {
      if (event.key === "=") {
        const expression = $(this).val().replace(/=/g, "").replace(/:/g, "/");
        try {
          const result = evaluateExpression(expression);
          $(this).val(result);
        } catch {
          $(this).val("\u041E\u0448\u0438\u0431\u043A\u0430");
        }
      }
    });
  }
  if (userData["multy-accounts"]?.active) {
    let addAccountNode2 = function(account) {
      const $item = $("<button class='loadAccount'></button>");
      $("<span>").attr("value", account.id).text(account.name || "\u0410\u043A\u043A\u0430\u0443\u043D\u0442").appendTo($item);
      $("<button class='multy-delete'>\u0423\u0434\u0430\u043B\u0438\u0442\u044C</button>").appendTo($item);
      $(".account-list").prepend($item);
    };
    var addAccountNode = addAccountNode2;
    $(".menu-item-logout").text("\u0412\u044B\u0439\u0442\u0438 \u0438 \u0443\u0434\u0430\u043B\u0438\u0442\u044C \u043A\u0443\u043A\u0438");
    $(".menu-item-logout").eq(0).parent("li").before(`<li><a class="logout">\u0412\u044B\u0439\u0442\u0438</a></li>`);
    $(".logout").on("click", () => {
      chrome.runtime.sendMessage({ key: "delete_cookie" });
    });
    $(".dropdown.hidden-sm.hidden-xs > .dropdown-menu").append(`
            <div class="accounts">
                <div class="account-list"></div>
                <button class="add-multy-account">\u0414\u043E\u0431\u0430\u0432\u0438\u0442\u044C \u043D\u043E\u0432\u044B\u0439 \u0430\u043A\u043A\u0430\u0443\u043D\u0442</dutton>
            </div>
        `);
    (async () => {
      for (const account of await getAccountList())
        addAccountNode2(account);
    })();
    $(".add-multy-account").on("click", async () => {
      const res = await chrome.runtime.sendMessage({ key: "saveAccount", name: $(".user-link-name").eq(0).text().trim() });
      if (res && res.ok) addAccountNode2({ id: res.id, name: res.name });
    });
    $(".accounts").on("click", ".loadAccount span", function() {
      chrome.runtime.sendMessage({ key: "applyAccount", id: $(this).attr("value") });
    });
    $(".accounts").on("click", ".multy-delete", function() {
      const id = $(this).parents(".loadAccount").find("span").attr("value");
      $(this).parents(".loadAccount").remove();
      if (id) chrome.runtime.sendMessage({ key: "deleteAccount", id });
    });
    $(".accounts").on("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
    });
  }
  if (userData["anim-logo"]?.active) {
    $(".logo-color").addClass("logo-anim");
  }
  if (userData["custom-cursor"]?.active) {
    const cursorUrl = userData["custom-cursor"]?.["cursor-url"];
    const safeCursor = typeof cursorUrl === "string" && /^https?:\/\/[^\s"'<>\\]+$/.test(cursorUrl) ? cursorUrl.replace(/\\'"()<>]/g, "") : "https://img.icons8.com/tiny-color/16/middle-finger.png";
    $("html").append(`<style type="text/css" class="theme-css">* { cursor: url("${safeCursor}"), auto !important; }</style>`);
  }
  if (userData["snow-cursore"]?.active) {
    $(document).mousemove((cursor) => {
      for (let i = 0; i < 5; i++) {
        const snow = $(`<div class="snow"></div>`);
        const offsetX = Math.random() * 20 - 20;
        const offsetY = Math.random() * 20 - 20;
        snow.css({
          left: cursor.pageX + offsetX + "px",
          top: cursor.pageY + 10 + offsetY + "px"
        });
        $("body").append(snow);
        setTimeout(() => {
          snow.remove();
        }, 500);
      }
    });
  }
});
loadFunpay.observe(document, {
  childList: true,
  subtree: true
});
async function translate(text, from = "en", to = "ru") {
  const fromText = text.replace(/[^a-zA-Zа-яА-Я0-9\s]/g, " ").replaceAll("\n", " 96300112 ").replace(/\s{2,}/g, " ");
  const response = await fetch(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=${from}&tl=${to}&dt=t&q=${encodeURIComponent(fromText)}`);
  const data = await response.json();
  return data[0].map((innerArray) => innerArray[0]).join("").replaceAll("96300112", "\n");
}
function parseMoney(text, fallbackCurrency = "\u20BD") {
  const normalized = String(text ?? "").replace(/\u00a0/g, " ").replace(/\s+/g, " ").trim();
  const currencyMatch = normalized.match(/(₽|руб\.?|rub|\$|usd|€|eur)/i);
  const currency = normalizeCurrency(currencyMatch ? currencyMatch[0] : fallbackCurrency);
  const numberMatch = normalized.match(/-?\d[\d\s.,]*/);
  const numberText = numberMatch ? numberMatch[0].trim() : "0";
  return {
    amount: parseLocaleNumber(numberText),
    currency
  };
}
function parseLocaleNumber(value) {
  let text = String(value ?? "").replace(/\u00a0/g, "").replace(/\s/g, "");
  if (!text) {
    return 0;
  }
  const lastComma = text.lastIndexOf(",");
  const lastDot = text.lastIndexOf(".");
  if (lastComma !== -1 && lastDot !== -1) {
    const decimal = lastComma > lastDot ? "," : ".";
    const thousands = decimal == "," ? "." : ",";
    text = text.replaceAll(thousands, "").replace(decimal, ".");
  } else if (lastComma !== -1) {
    text = normalizeSingleSeparatorNumber(text, ",");
  } else if (lastDot !== -1) {
    text = normalizeSingleSeparatorNumber(text, ".");
  }
  return Number(text) || 0;
}
function normalizeSingleSeparatorNumber(text, separator) {
  const parts = text.split(separator);
  if (parts.length > 2) {
    return parts.join("");
  }
  const fraction = parts[1] || "";
  const isThousands = fraction.length === 3 && parts[0].length > 1;
  return isThousands ? parts.join("") : parts.join(".");
}
function normalizeCurrency(currency) {
  const value = String(currency || "").toLowerCase();
  if (value.includes("$") || value.includes("usd")) {
    return "$";
  }
  if (value.includes("\u20AC") || value.includes("eur")) {
    return "\u20AC";
  }
  return "\u20BD";
}
function formatMoney(amount, currency = "\u20BD") {
  const value = Number(amount) || 0;
  const digits = currency == "\u20BD" && Number.isInteger(value) ? 0 : 2;
  return `${value.toLocaleString("ru-RU", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits
  })} ${currency}`;
}
function getPriceFromElement(element, fallbackCurrency = "\u20BD") {
  const price = $(element);
  const value = price.data("s") ?? price.text();
  const unit = price.find(".unit").first().text();
  return parseMoney(`${value} ${unit}`, unit || fallbackCurrency);
}
function serializeOfferForm(root, options = {}) {
  const params = new URLSearchParams();
  const exclude = new Set(options.exclude || []);
  const wrapper = typeof root == "string" ? $("<div>").html(root) : $(root);
  wrapper.find(options.selector || "[name]").each((_, element) => {
    const input = $(element);
    const name = input.attr("name");
    if (!name || exclude.has(name)) {
      return;
    }
    const type = (input.attr("type") || "").toLowerCase();
    if ((type == "checkbox" || type == "radio") && !input.prop("checked")) {
      return;
    }
    if (input.is("select[multiple]")) {
      (input.val() || []).forEach((value) => params.append(name, value));
      return;
    }
    params.append(name, input.val() ?? "");
  });
  Object.entries(options.overrides || {}).forEach(([name, value]) => {
    params.set(name, value);
  });
  return params;
}
function evaluateExpression(expression) {
  const tokens = expression.match(/(\d+(\.\d+)?|[+\-*/()])/g);
  if (!tokens) throw "\u041D\u0435\u0432\u0435\u0440\u043D\u043E\u0435 \u0432\u044B\u0440\u0430\u0436\u0435\u043D\u0438\u0435";
  const outputQueue = [];
  const operatorStack = [];
  const precedence = { "+": 1, "-": 1, "*": 2, "/": 2 };
  for (const token of tokens) {
    if (!isNaN(token)) {
      outputQueue.push(Number(token));
    } else if ("+-*/".includes(token)) {
      while (operatorStack.length && "*/+-".includes(operatorStack.at(-1)) && precedence[operatorStack.at(-1)] >= precedence[token]) {
        outputQueue.push(operatorStack.pop());
      }
      operatorStack.push(token);
    } else if (token === "(") {
      operatorStack.push(token);
    } else if (token === ")") {
      while (operatorStack.at(-1) !== "(") {
        outputQueue.push(operatorStack.pop());
      }
      operatorStack.pop();
    }
  }
  outputQueue.push(...operatorStack.reverse());
  const evaluationStack = [];
  for (const token of outputQueue) {
    if (typeof token === "number") {
      evaluationStack.push(token);
    } else {
      const b = evaluationStack.pop();
      const a = evaluationStack.pop();
      switch (token) {
        case "+":
          evaluationStack.push(a + b);
          break;
        case "-":
          evaluationStack.push(a - b);
          break;
        case "*":
          evaluationStack.push(a * b);
          break;
        case "/":
          evaluationStack.push(a / b);
          break;
      }
    }
  }
  return evaluationStack[0];
}
async function getParams(id) {
  const lot = await fetch(`https://funpay.com/lots/offerEdit?node=${id.part}&offer=${id.lot}&location=offer`);
  const data = serializeOfferForm(await lot.text(), {
    selector: ".form-control[name]",
    exclude: ["csrf_token"]
  });
  return [...data.entries()].map(([name, value]) => `${encodeURIComponent(name)}=${encodeURIComponent(value)}`);
}
function buildCss(theme) {
  let css = "";
  Object.entries(theme || {}).forEach(([element, styles]) => {
    const selector = safeSelector(element);
    const pseudo = (key) => key == ":hover" ? ":hover" : "";
    console.log(element, styles);
    if (!selector || !styles || typeof styles != "object") return;
    if (element == "body") {
      const bgUrl = safeCssUrl(styles.url);
      const range = safeRange(styles.borderRange);
      css += `body {
background: ${safeColor(styles.color)} !important;
` + (bgUrl ? `background-image: radial-gradient(circle, rgba(0,0,0,0.5) ${range}%, rgba(0,0,0,0.9) 100%), url("${bgUrl}") !important;
` : "") + (bgUrl ? `background-repeat: no-repeat !important;
` : "") + (bgUrl ? `background-size: cover !important;
` : "") + (bgUrl ? `background-position: center center !important;
` : "") + (bgUrl ? `background-attachment: fixed !important;
` : "") + `}

`;
      return;
    }
    Object.entries(styles).forEach(([key, value]) => {
      if (!value || typeof value != "object") return;
      const background = value["background"] || {};
      const borderBottom = value["border-bottom"] || {};
      const borderTop = value["border-top"] || {};
      const borderLeft = value["border-left"] || {};
      const borderRight = value["border-right"] || {};
      const border = value["border"] || {};
      const color = value["color"] || {};
      const radius = value["border-radius"] || {};
      const padding = value["padding"] || {};
      const fontSize = value["font-size"] || {};
      const opacity = value["opacity"] || {};
      const bg = safeColor(background.color);
      css += `${selector}${pseudo(key)} {
` + (background.active && bg ? `background: rgb(${hexToRgb(bg).join(", ")}, ${safeRange(background.range) / 1e3}) !important;
` : "") + (borderBottom.active ? `border-bottom: ${border.active ? `1px solid ${safeColor(borderBottom.color)}` : "none"} !important;
` : "") + (borderTop.active ? `border-top: ${border.active ? `1px solid ${safeColor(borderTop.color)}` : "none"} !important;
` : "") + (borderLeft.active ? `border-left: ${border.active ? `1px solid ${safeColor(borderLeft.color)}` : "none"} !important;
` : "") + (borderRight.active ? `border-right: ${border.active ? `1px solid ${safeColor(borderRight.color)}` : "none"} !important;
` : "") + (color.active ? `color: ${safeColor(color.color)} !important;
` : "") + (radius.active ? `border-radius: ${safeRange(radius.range)}px !important;
` : "") + (padding.active ? `padding: ${safeRange(padding.range)}px !important;
` : "") + (fontSize.active ? `font-size: ${safeRange(fontSize.range)}px !important;
` : "") + (opacity.active ? `opacity: ${safeRange(opacity.range) / 10} !important;
` : "") + (key != ":hover" ? `transition: border-radius 0.2s ease-in-out;` : "") + "}\n\n";
      if (value["scroll-bar"] && typeof value["scroll-bar"] == "object") {
        css += `${selector}::-webkit-scrollbar${pseudo(key)} {
background-color: ${safeColor(value["scroll-bar"].color)} !important;
}

`;
      }
      if (value["scroll-bg"] && typeof value["scroll-bg"] == "object") {
        css += `${selector}::-webkit-scrollbar-thumb${pseudo(key)} {
background-color: ${safeColor(value["scroll-bg"].color)} !important;
}

`;
      }
    });
  });
  return css;
}
function hexToRgb(hex) {
  hex = String(hex ?? "").replace(/^#/, "");
  if (hex.length === 3) {
    hex = hex.split("").map((x) => x + x).join("");
  }
  if (!/^[0-9a-fA-F]{6}$/.test(hex)) return [0, 0, 0];
  let bigint = parseInt(hex, 16);
  let r = bigint >> 16 & 255;
  let g = bigint >> 8 & 255;
  let b = bigint & 255;
  return [r, g, b];
}
function escapeHtml(value) {
  return String(value ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}
function safeColor(value) {
  const v = String(value ?? "").trim();
  return /^#[0-9a-f]{3,8}$/i.test(v) ? v.toLowerCase() : "";
}
function safeRange(value) {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 && n <= 1e6 ? n : 0;
}
function safeSelector(value) {
  return String(value ?? "").replace(/[^a-zA-Z0-9#.[\]:>*+_ ,:-]/g, "").trim().slice(0, 300);
}
function safeCssUrl(value) {
  const v = String(value ?? "").replace(/[\r\n"'<>\\]/g, " ").trim();
  if (/^data:image\/[a-z0-9.+-]+;base64,[a-z0-9+/=]+$/i.test(v)) return v;
  if (/^https?:\/\/[a-z0-9]([a-z0-9.-]*[a-z0-9])?([/:?#][^\s]*)?$/i.test(v)) return v;
  return "";
}
function sanitizeCssText(css) {
  return String(css ?? "").replace(/@import[^;]*;?/gi, "").replace(/@-moz-document[^{]*\{[^}]*\}/gi, "").replace(/url\(\s*["']?\s*(javascript|vbscript|data:text\/html)[^)]*\)/gi, "url(#none)").replace(/-moz-binding\s*:[^;]*;?/gi, "").replace(/behavior\s*:[^;]*;?/gi, "").replace(/expression\s*\([^)]*\)/gi, "");
}
function inlineStyleCss(css) {
  return sanitizeCssText(css).replaceAll("</", "<\\/");
}
function sanitizeRemoteHtml(rawHtml) {
  const doc = new DOMParser().parseFromString(String(rawHtml ?? ""), "text/html");
  doc.querySelectorAll("script, iframe, frame, frameset, object, embed, link, base, source, track, template, portal, meta[http-equiv]").forEach((node) => node.remove());
  doc.querySelectorAll("form").forEach((form) => {
    while (form.firstChild) form.parentNode.insertBefore(form.firstChild, form);
    form.remove();
  });
  doc.querySelectorAll("*").forEach((el) => {
    for (const attr of [...el.attributes]) {
      const name = attr.name.toLowerCase();
      if (name.startsWith("on")) {
        el.removeAttribute(attr.name);
      } else if (name === "href") {
        const v = attr.value.trim();
        if (!(v === "" || v.startsWith("#") || v.startsWith("mailto:") || /^https:\/\/funpay\.com([/?#]|$)/i.test(v)))
          el.setAttribute("href", "#");
      } else if (name === "src") {
        const v = attr.value.trim();
        if (!/^(https:\/\/(funpay\.com|fpextension\.biz)[/?#]?|data:image\/[a-z0-9.+-]+;base64,)/i.test(v))
          el.removeAttribute(attr.name);
      } else if (name === "srcset") {
        el.removeAttribute(attr.name);
      } else if (name === "style") {
        el.setAttribute("style", sanitizeCssText(attr.value));
      }
    }
  });
  doc.querySelectorAll("style").forEach((styleEl) => {
    styleEl.textContent = sanitizeCssText(styleEl.textContent);
  });
  const body = doc.body;
  const hasMarkers = !!doc.querySelector(".settings-menu, #bind-container, #config-generation, #active-theme, .stats-update");
  return { ok: !!(body && body.hasChildNodes()) && hasMarkers, html: body ? body.innerHTML : "" };
}
const HB_PERIOD_MS = 6e4;
const HB_FIRST_DELAY_MS = 5e3;
function hbBanner() {
  let box = document.getElementById("fp-hb-warning");
  if (box) return box;
  box = document.createElement("div");
  box.id = "fp-hb-warning";
  box.style.cssText = "position:fixed;left:16px;bottom:16px;z-index:2147483647;max-width:340px;padding:12px 14px;border-radius:10px;background:#2b1214;color:#ffd9dc;border:1px solid #b3363f;font:13px/1.45 system-ui,sans-serif;box-shadow:0 8px 24px rgba(0,0,0,.45)";
  const title = document.createElement("b");
  title.textContent = "\u0424\u043E\u043D\u043E\u0432\u044B\u0435 \u043C\u043E\u0434\u0443\u043B\u0438 FunPay \u043D\u0435 \u0440\u0430\u0431\u043E\u0442\u0430\u044E\u0442";
  const text = document.createElement("div");
  text.id = "fp-hb-text";
  text.style.marginTop = "6px";
  const btn = document.createElement("button");
  btn.textContent = "\u041F\u043E\u0447\u0438\u043D\u0438\u0442\u044C";
  btn.style.cssText = "margin-top:10px;padding:6px 12px;border-radius:6px;cursor:pointer;border:1px solid #b3363f;background:#3a1a1e;color:#ffd9dc;font:13px system-ui,sans-serif";
  btn.addEventListener("click", () => heartbeat(true));
  box.append(title, text, btn);
  (document.body || document.documentElement).appendChild(box);
  return box;
}
function hbShow(message) {
  const box = hbBanner();
  box.querySelector("#fp-hb-text").textContent = message;
  box.style.display = "";
}
function hbHide() {
  const box = document.getElementById("fp-hb-warning");
  if (box) box.remove();
}
async function heartbeat(manual) {
  let res;
  try {
    res = await chrome.runtime.sendMessage({ key: "heartbeat" });
  } catch (e) {
    hbShow("\u0420\u0430\u0441\u0448\u0438\u0440\u0435\u043D\u0438\u0435 \u0431\u044B\u043B\u043E \u043E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u043E \u0438\u043B\u0438 \u0432\u044B\u043A\u043B\u044E\u0447\u0435\u043D\u043E, \u0430 \u044D\u0442\u0430 \u0441\u0442\u0440\u0430\u043D\u0438\u0446\u0430 \u043F\u043E\u043C\u043D\u0438\u0442 \u0441\u0442\u0430\u0440\u0443\u044E \u0432\u0435\u0440\u0441\u0438\u044E. \u041F\u0440\u043E\u0441\u0442\u043E \u043E\u0431\u043D\u043E\u0432\u0438 \u0441\u0442\u0440\u0430\u043D\u0438\u0446\u0443 (F5).");
    return;
  }
  if (!res || !res.ok) {
    hbShow("\u0424\u043E\u043D \u043E\u0442\u0432\u0435\u0442\u0438\u043B \u043E\u0448\u0438\u0431\u043A\u043E\u0439: " + String(res && res.error || "\u043F\u0443\u0441\u0442\u043E\u0439 \u043E\u0442\u0432\u0435\u0442") + ". \u041E\u0442\u043A\u0440\u043E\u0439 funpay.com \u0432 \u043D\u043E\u0432\u043E\u0439 \u0432\u043A\u043B\u0430\u0434\u043A\u0435 \u2014 \u0435\u0441\u043B\u0438 \u043D\u0435 \u043F\u043E\u043C\u043E\u0436\u0435\u0442, \u043F\u0435\u0440\u0435\u0437\u0430\u0433\u0440\u0443\u0437\u0438 \u0440\u0430\u0441\u0448\u0438\u0440\u0435\u043D\u0438\u0435 \u0432 chrome://extensions.");
    return;
  }
  if (!res.active || !res.active.length) {
    hbHide();
    return;
  }
  if (res.missing && res.missing.length) {
    hbShow("\u0412\u043A\u043B\u044E\u0447\u0435\u043D\u043E: " + res.active.join(", ") + ". \u041D\u0435 \u0437\u0430\u043F\u0443\u0441\u043A\u0430\u0435\u0442\u0441\u044F: " + res.missing.join(", ") + ". \u0410\u043B\u0430\u0440\u043C\u043E\u0432 \u043D\u0435\u0442 \u0434\u0430\u0436\u0435 \u043F\u043E\u0441\u043B\u0435 \u043F\u043E\u043F\u044B\u0442\u043A\u0438 \u0432\u043E\u0441\u0441\u0442\u0430\u043D\u043E\u0432\u0438\u0442\u044C \u2014 \u0432\u043E\u0440\u043A\u0435\u0440 \u043D\u0435 \u043C\u043E\u0436\u0435\u0442 \u0438\u0445 \u0441\u043E\u0437\u0434\u0430\u0442\u044C.");
    return;
  }
  hbHide();
  if (manual) console.info("[funpay] \u0444\u043E\u043D \u0436\u0438\u0432, \u0430\u043B\u0430\u0440\u043C\u044B:", (res.alarms || []).join(", "));
}
setTimeout(heartbeat, HB_FIRST_DELAY_MS);
setInterval(heartbeat, HB_PERIOD_MS);
