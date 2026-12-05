// importScripts резолвится от ПАПКИ САМОГО воркера (background/), а не от корня расширения.
importScripts("modules/auto-up.js", "modules/auto-answer.js", "modules/auto-review.js", "modules/after-review.js");
let userData = {};
const MODULE_ALARMS = {
  "auto-up": 5,
  "auto-answer": 1,
  "auto-review": 1,
  "after-review": 5
};
function generateId() {
  return typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}
async function readUserData() {
  const { extension } = await chrome.storage.local.get("extension");
  userData = extension && typeof extension === "object" ? extension : {};
  return userData;
}
const WATCHDOG_ALARM = "funpay-watchdog";
const WATCHDOG_PERIOD_MIN = 5;
async function syncAlarms() {
  const cfg = userData;
  try {
    if (!await chrome.alarms.get(WATCHDOG_ALARM))
      await chrome.alarms.create(WATCHDOG_ALARM, { periodInMinutes: WATCHDOG_PERIOD_MIN });
  } catch (e) {
    console.error("[funpay] \u043D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0441\u043E\u0437\u0434\u0430\u0442\u044C \u0441\u0442\u043E\u0440\u043E\u0436\u0435\u0432\u043E\u0439 \u0430\u043B\u0430\u0440\u043C:", e);
  }
  for (const [name, periodInMinutes] of Object.entries(MODULE_ALARMS)) {
    const shouldRun = !!cfg?.[name]?.active;
    try {
      const alarm = await chrome.alarms.get(name);
      if (shouldRun && !alarm)
        await chrome.alarms.create(name, { periodInMinutes });
      else if (!shouldRun && alarm)
        await chrome.alarms.clear(name);
    } catch (e) {
      console.error(`[funpay] \u0430\u043B\u0430\u0440\u043C \xAB${name}\xBB:`, e);
    }
  }
  try {
    const alive = new Set((await chrome.alarms.getAll()).map((a) => a.name));
    const missing = Object.keys(MODULE_ALARMS).filter((n) => cfg?.[n]?.active && !alive.has(n));
    if (missing.length) {
      console.error(
        `[funpay] \u0430\u043B\u0430\u0440\u043C\u043E\u0432 \u043D\u0435\u0442, \u0445\u043E\u0442\u044F \u043C\u043E\u0434\u0443\u043B\u0438 \u0432\u043A\u043B\u044E\u0447\u0435\u043D\u044B: ${missing.join(", ")}. \u041F\u043E\u0432\u0442\u043E\u0440\u043D\u0430\u044F \u043F\u043E\u043F\u044B\u0442\u043A\u0430\u2026`
      );
      for (const name of missing)
        await chrome.alarms.create(name, { periodInMinutes: MODULE_ALARMS[name] });
      const after = new Set((await chrome.alarms.getAll()).map((a) => a.name));
      const still = missing.filter((n) => !after.has(n));
      if (still.length)
        console.error(
          `[funpay] \u041F\u041E\u0412\u0422\u041E\u0420 \u041D\u0415 \u041F\u041E\u041C\u041E\u0413, \u0430\u043B\u0430\u0440\u043C\u043E\u0432 \u043F\u043E-\u043F\u0440\u0435\u0436\u043D\u0435\u043C\u0443 \u043D\u0435\u0442: ${still.join(", ")}. \u041C\u043E\u0434\u0443\u043B\u0438 \u043D\u0435 \u0431\u0443\u0434\u0443\u0442 \u0437\u0430\u043F\u0443\u0441\u043A\u0430\u0442\u044C\u0441\u044F \u0441\u0430\u043C\u0438. \u041F\u0435\u0440\u0435\u0437\u0430\u0433\u0440\u0443\u0437\u0438 \u0440\u0430\u0441\u0448\u0438\u0440\u0435\u043D\u0438\u0435 \u0432 chrome://extensions.`
        );
    }
  } catch (e) {
    console.error("[funpay] \u043F\u0440\u043E\u0432\u0435\u0440\u043A\u0430 \u0430\u043B\u0430\u0440\u043C\u043E\u0432:", e);
  }
}
let configQueue = Promise.resolve();
function serializeConfig(task) {
  const run = configQueue.then(task, task);
  configQueue = run.then(() => {
  }, () => {
  });
  return run;
}
async function onConfigApplied(prev, next) {
  await syncAlarms();
  const turnedOn = (key) => !!next?.[key]?.active && !prev?.[key]?.active;
  try {
    if (turnedOn("auto-answer"))
      await autoAnswer(true);
    if (turnedOn("auto-review"))
      await autoReview(true);
  } catch (e) {
    console.warn("[funpay] \u043D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0438\u043D\u0438\u0446\u0438\u0430\u043B\u0438\u0437\u0438\u0440\u043E\u0432\u0430\u0442\u044C \u043C\u043E\u0434\u0443\u043B\u044C:", e);
  }
}
async function applyConfig(incoming) {
  const prev = await readUserData();
  const patch = {};
  for (const [k, v] of Object.entries(incoming || {}))
    if (v !== void 0) patch[k] = v;
  const next = { ...prev, ...patch };
  for (const [k, v] of Object.entries(patch)) {
    const isPlain = (x) => x && typeof x === "object" && !Array.isArray(x);
    if (Object.prototype.hasOwnProperty.call(MODULE_ALARMS, k) && isPlain(v) && isPlain(prev[k]))
      next[k] = { ...prev[k], ...v };
  }
  await chrome.storage.local.set({ extension: next });
  await readUserData();
  return next;
}
(function init() {
  return serializeConfig(async () => {
    try {
      await readUserData();
      await syncAlarms();
      const on = Object.keys(MODULE_ALARMS).filter((n) => userData?.[n]?.active);
      const alive = (await chrome.alarms.getAll()).map((a) => a.name);
      const onText = on.length ? on.join(", ") : "\u041D\u0418\u0427\u0415\u0413\u041E (\u043F\u0440\u043E\u0432\u0435\u0440\u044C \u041D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0438 \u2192 \u041C\u043E\u0434\u0443\u043B\u0438)";
      const aliveText = alive.length ? alive.join(", ") : "\u041D\u0415\u0422 \u2014 \u043C\u043E\u0434\u0443\u043B\u0438 \u0441\u0430\u043C\u0438 \u043D\u0435 \u0437\u0430\u043F\u0443\u0441\u0442\u044F\u0442\u0441\u044F";
      console.info(`[funpay] \u0441\u0442\u0430\u0440\u0442: \u0432\u043A\u043B\u044E\u0447\u0435\u043D\u043E: ${onText}; \u0430\u043B\u0430\u0440\u043C\u044B: ${aliveText}`);
    } catch (e) {
      console.error("[funpay] \u0438\u043D\u0438\u0446\u0438\u0430\u043B\u0438\u0437\u0430\u0446\u0438\u044F \u0430\u043B\u0430\u0440\u043C\u043E\u0432 \u0441\u043E\u0440\u0432\u0430\u043B\u0430\u0441\u044C:", e);
    }
  });
})();
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender && sender.frameId > 0) return false;
  if (!sender.tab) return false;
  const reloadSelf = () => {
    if (sender?.tab?.id) chrome.tabs.reload(sender.tab.id);
  };
  switch (message.key) {
    case "delete_cookie":
      (async () => {
        const cookies = await chrome.cookies.getAll({ url: "https://funpay.com" });
        for (const cookie of cookies)
          await chrome.cookies.remove({
            url: "https://funpay.com",
            name: cookie.name,
            storeId: cookie.storeId
          });
        reloadSelf();
        sendResponse({ ok: true });
      })();
      return true;
    case "listAccounts":
      (async () => {
        const { accounts = [] } = await chrome.storage.local.get("accounts");
        sendResponse({ ok: true, accounts: accounts.map((a) => ({ id: a.id, name: a.name })) });
      })();
      return true;
    case "saveAccount":
      (async () => {
        const golden_key = await chrome.cookies.get({
          url: "https://funpay.com",
          name: "golden_key"
        });
        if (!golden_key) {
          sendResponse({ ok: false, error: "no_cookie" });
          return;
        }
        const { accounts = [] } = await chrome.storage.local.get("accounts");
        const account = { id: generateId(), name: String(message.name || "\u0410\u043A\u043A\u0430\u0443\u043D\u0442").slice(0, 100), cookie: golden_key.value };
        accounts.push(account);
        await chrome.storage.local.set({ accounts });
        sendResponse({ ok: true, id: account.id, name: account.name });
      })();
      return true;
    case "applyAccount":
      (async () => {
        const { accounts = [] } = await chrome.storage.local.get("accounts");
        const account = accounts.find((a) => a && a.id === message.id);
        if (!account) {
          sendResponse({ ok: false });
          return;
        }
        await chrome.cookies.set(
          {
            url: "https://funpay.com",
            name: "golden_key",
            value: account.cookie,
            domain: "funpay.com",
            path: "/",
            secure: true,
            httpOnly: true,
            expirationDate: Math.floor(Date.now() / 1e3) + 60 * 60 * 24 * 365
          }
        );
        await resetChatWatermarks();
        reloadSelf();
        sendResponse({ ok: true });
      })();
      return true;
    case "deleteAccount":
      (async () => {
        const { accounts = [] } = await chrome.storage.local.get("accounts");
        await chrome.storage.local.set({ accounts: accounts.filter((a) => a && a.id !== message.id) });
        sendResponse({ ok: true });
      })();
      return true;
    case "importAccounts":
      (async () => {
        const { accounts = [] } = await chrome.storage.local.get("accounts");
        for (const acc of message.accounts || []) {
          if (acc && typeof acc.cookie === "string" && acc.cookie)
            accounts.push({ id: generateId(), name: String(acc.name || "\u0410\u043A\u043A\u0430\u0443\u043D\u0442").slice(0, 100), cookie: acc.cookie });
        }
        await chrome.storage.local.set({ accounts });
        sendResponse({ ok: true });
      })();
      return true;
    case "get-time":
      (async () => {
        const alarm = await chrome.alarms.get(message.value);
        sendResponse(alarm?.scheduledTime ? Math.max(0, Math.round((alarm.scheduledTime - Date.now()) / 1e3)) : -1);
      })();
      return true;
    case "heartbeat":
      (async () => {
        try {
          await readUserData();
          await syncAlarms();
          const all = await chrome.alarms.getAll();
          const names = all.map((a) => a.name);
          const active = Object.keys(MODULE_ALARMS).filter((n) => userData?.[n]?.active);
          sendResponse({
            ok: true,
            active,
            alarms: names,
            missing: active.filter((n) => !names.includes(n))
          });
        } catch (e) {
          sendResponse({ ok: false, error: String(e) });
        }
      })();
      return true;
    case "getPage":
      (async () => {
        try {
          await readUserData();
          await syncAlarms();
        } catch (e) {
          console.warn("[funpay] \u043F\u043E\u0447\u0438\u043D\u043A\u0430 \u0430\u043B\u0430\u0440\u043C\u043E\u0432 \u043F\u0440\u0438 \u043E\u0442\u043A\u0440\u044B\u0442\u0438\u0438 \u043F\u0430\u043D\u0435\u043B\u0438:", e);
        }
        try {
          const r = await fetch(chrome.runtime.getURL("assets/settings/runner.html"));
          sendResponse({ ok: r.ok, html: r.ok ? await r.text() : "" });
        } catch (e) {
          sendResponse({ ok: false, error: String(e) });
        }
      })();
      return true;
    case "advanced": {
      (async () => {
        try {
          const prev = await readUserData();
          const next = await applyConfig(message.value);
          await serializeConfig(() => onConfigApplied(prev, next));
          next.userData = await readUserData();
          sendResponse({ ok: true, extension: next });
        } catch (e) {
          sendResponse({ ok: false, error: String(e?.message || e) });
        }
      })();
      return true;
    }
  }
  return false;
});
chrome.storage.onChanged.addListener((changes, area) => serializeConfig(async () => {
  if (area !== "local" || !changes.extension) return;
  const prev = userData;
  const next = changes.extension.newValue && typeof changes.extension.newValue === "object" ? changes.extension.newValue : {};
  userData = next;
  await onConfigApplied(prev, userData);
}));
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === WATCHDOG_ALARM) {
    try {
      await readUserData();
      await syncAlarms();
    } catch (e) {
      console.error("[funpay] \u0441\u0442\u043E\u0440\u043E\u0436:", e);
    }
    return;
  }
  await readUserData();
  if (!Object.keys(userData).length) return;
  switch (alarm.name) {
    case "auto-up":
      if (userData?.["auto-up"]?.active)
        await autoUp();
      break;
    case "auto-answer":
      if (userData?.["auto-answer"]?.active) {
        await autoAnswer();
        await autoAnswer(true);
      }
      break;
    case "auto-review":
      if (userData?.["auto-review"]?.active)
        await autoReview();
      break;
    case "after-review":
      if (userData?.["after-review"]?.active)
        await afterReview();
      break;
  }
});
async function resetChatWatermarks() {
  await readUserData();
  try {
    if (userData?.["auto-answer"]?.active) await autoAnswer(true);
    else await markChatWatermarkStale();
  } catch (e) {
    console.warn("[funpay] \u0441\u0431\u0440\u043E\u0441 \u043C\u0430\u0440\u043A\u0435\u0440\u043E\u0432 \u0447\u0430\u0442\u0430:", e);
  }
  try {
    if (userData?.["auto-review"]?.active) await autoReview(true);
  } catch (e) {
  }
}
async function onExtensionReady() {
  await readUserData();
  await syncAlarms();
}
chrome.runtime.onInstalled.addListener(onExtensionReady);
chrome.runtime.onStartup.addListener(onExtensionReady);
chrome.action.onClicked.addListener(() => {
  chrome.tabs.create({
    url: "https://funpay.com/extension"
  });
});
