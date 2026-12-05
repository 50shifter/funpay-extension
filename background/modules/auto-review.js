const AR_ORDER_ID_RE = /^[A-Z][A-Z0-9]{5,11}$/;
const AR_ORDER_SHAPES = [

  { name: "review-item-order", re: /<div class="review-item-order"><a href="[^"]*?\/orders\/([A-Za-z0-9]+)\/?"/g },

  { name: "tc-order", re: /class="tc-order">#([A-Z][A-Z0-9]{5,11})</g },

  { name: "orders-link", re: /href="https:\/\/funpay\.com\/orders\/([A-Z][A-Z0-9]{5,11})\/?"/g }
];
const AR_MAX_FAIL_TRIES = 3;
const AR_SEEN_LIMIT = 500;
function arOrderIds(html) {
  for (const shape of AR_ORDER_SHAPES) {
    const found = [];
    shape.re.lastIndex = 0;
    let m;
    while ((m = shape.re.exec(html)) !== null) {
      const id = m[1];
      if (AR_ORDER_ID_RE.test(id) && !found.includes(id)) found.push(id);
    }
    if (found.length) return { ids: found, shape: shape.name };
  }
  return { ids: [], shape: null };
}
function arAuth(html) {
  const attr = html.match(/data-app-data="([^"]*)"/);
  if (attr) {
    try {
      const data = JSON.parse(attr[1].replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&#39;/g, "'"));
      if (data["csrf-token"] && data.userId) {
        return { token: String(data["csrf-token"]), userId: String(data.userId) };
      }
    } catch (e) {
    }
  }
  const token = html.match(/csrf-token&quot;:\s*&quot;(.*?)&quot;/)?.[1];
  const userId = html.match(/userId&quot;:\s*(?:&quot;)?(\d+)/)?.[1];
  return token && userId ? { token, userId } : null;
}
async function arLoad() {
  const raw = (await chrome.storage.local.get("lastReviewId")).lastReviewId;
  if (Array.isArray(raw)) return { seen: raw.slice(0, AR_SEEN_LIMIT), failed: {} };
  return {
    seen: Array.isArray(raw?.seen) ? raw.seen.slice(0, AR_SEEN_LIMIT) : [],
    failed: raw?.failed && typeof raw.failed === "object" ? raw.failed : {}
  };
}
async function arSave(state) {
  if (state.seen.length > AR_SEEN_LIMIT) state.seen = state.seen.slice(-AR_SEEN_LIMIT);
  await chrome.storage.local.set({ lastReviewId: state });
}
function arConfig() {
  const cfg = typeof userData !== "undefined" && userData && userData["auto-review"] || {};
  const raw = Number(cfg.rating);
  const rating = Number.isFinite(raw) ? Math.min(5, Math.max(1, Math.round(raw))) : 5;
  return { text: String(cfg.value || "").trim(), rating };
}
async function arSend(orderId, token, userId, config) {
  let res;
  try {
    res = await fetch("https://funpay.com/orders/review", {
      credentials: "include",
      method: "POST",
      headers: {
        "x-requested-with": "XMLHttpRequest",
        "sec-fetch-site": "same-origin"
      },
      body: new URLSearchParams({
        authorId: userId,
        text: config.text,
        rating: String(config.rating),
        csrf_token: token,
        orderId
      })
    });
  } catch (e) {
    return { ok: false, why: `\u0441\u0435\u0442\u044C: ${e?.message || e}` };
  }
  const body = await res.text().catch(() => "");
  if (!res.ok) {
    return { ok: false, why: `HTTP ${res.status}: ${body.slice(0, 160)}` };
  }
  let data = null;
  try {
    data = JSON.parse(body);
  } catch (e) {
  }
  if (data && typeof data === "object") {
    if (data.error) return { ok: false, why: `error=${data.error} ${JSON.stringify(data).slice(0, 160)}` };
    if (data.success === false) return { ok: false, why: `success:false ${body.slice(0, 160)}` };
  }
  return { ok: true };
}
const arPause = (ms = 2e3) => new Promise((resolve) => setTimeout(resolve, ms));
async function autoReview(forceUpdate) {
  const home = await fetch("https://funpay.com/", { credentials: "include" });
  if (!home.ok) return;
  const funpay = await home.text();
  const profileUrl = funpay.match(/<a href="(.*?)" class="user-link-dropdown/)?.[1];
  if (!profileUrl) return;
  const resProfile = await fetch(profileUrl, { credentials: "include" });
  if (!resProfile.ok) return;
  const profile = await resProfile.text();
  const { ids, shape } = arOrderIds(profile);
  const state = await arLoad();
  if (!ids.length) {
    const hasReviews = /class="review-item["\s]/.test(profile);
    if (hasReviews) {
      console.warn(
        "[auto-review] \u043D\u0430 \u0441\u0442\u0440\u0430\u043D\u0438\u0446\u0435 \u0435\u0441\u0442\u044C \u0431\u043B\u043E\u043A\u0438 review-item, \u043D\u043E \u043D\u0438 \u043E\u0434\u043D\u043E\u0433\u043E id \u0437\u0430\u043A\u0430\u0437\u0430 \u043D\u0430\u0439\u0442\u0438 \u043D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C (\u043F\u0440\u043E\u0432\u0435\u0440\u0435\u043D\u044B \u0444\u043E\u0440\u043C\u044B: " + AR_ORDER_SHAPES.map((s) => s.name).join(", ") + "). \u0412 \u0436\u0438\u0432\u043E\u0439 \u0432\u0451\u0440\u0441\u0442\u043A\u0435 FunPay \u0431\u043B\u043E\u043A \u043E\u0442\u0437\u044B\u0432\u0430 \u0437\u0430\u043A\u0430\u0437\u0430 \u043D\u0435 \u0441\u043E\u0434\u0435\u0440\u0436\u0438\u0442 \u0441\u0441\u044B\u043B\u043A\u0438 \u043D\u0430 \u0437\u0430\u043A\u0430\u0437 \u0432\u043E\u0432\u0441\u0435 \u2014 \u0441\u043C. .tests/fixtures/profile-reviews.html. \u041D\u0443\u0436\u0435\u043D \u0434\u0430\u043C\u043F \u0430\u0432\u0442\u043E\u0440\u0438\u0437\u043E\u0432\u0430\u043D\u043D\u043E\u0439 \u0441\u0442\u0440\u0430\u043D\u0438\u0446\u044B. \u041C\u0430\u0440\u043A\u0435\u0440 \u043D\u0435 \u0441\u0434\u0432\u0438\u043D\u0443\u0442, \u043E\u0442\u0437\u044B\u0432\u044B \u043D\u0435 \u043E\u0442\u043F\u0440\u0430\u0432\u043B\u0435\u043D\u044B."
      );
    }
    return;
  }
  if (forceUpdate || !state.seen.length) {
    state.seen = ids.slice(-AR_SEEN_LIMIT);
    await arSave(state);
    return;
  }
  const auth = arAuth(profile);
  const config = arConfig();
  if (!auth || !config.text) return;
  let sent = 0;
  let skipped = 0;
  for (const id of ids) {
    if (state.seen.includes(id)) continue;
    const tries = state.failed[id] || 0;
    if (tries >= AR_MAX_FAIL_TRIES) {
      state.seen.push(id);
      delete state.failed[id];
      continue;
    }
    const result = await arSend(id, auth.token, auth.userId, config);
    if (result.ok) {
      state.seen.push(id);
      delete state.failed[id];
      sent++;
    } else {
      state.failed[id] = tries + 1;
      skipped++;
      console.warn(
        `[auto-review] \u043E\u0442\u0437\u044B\u0432 \u043F\u043E \u0437\u0430\u043A\u0430\u0437\u0443 ${id} \u043D\u0435 \u043E\u0442\u043F\u0440\u0430\u0432\u043B\u0435\u043D (\u043F\u043E\u043F\u044B\u0442\u043A\u0430 ${tries + 1}/${AR_MAX_FAIL_TRIES}): ${result.why}`
      );
    }
    await arPause();
  }
  await arSave(state);
  if (sent || skipped) {
    console.log(`[auto-review] \u043E\u0442\u043F\u0440\u0430\u0432\u043B\u0435\u043D\u043E: ${sent}, \u0441 \u043E\u0448\u0438\u0431\u043A\u043E\u0439: ${skipped}, \u0444\u043E\u0440\u043C\u0430 \u043F\u043E\u0438\u0441\u043A\u0430: ${shape}`);
  }
}
if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    arOrderIds,
    arAuth,
    arConfig,
    arLoad,
    arSave,
    arSend,
    autoReview,
    AR_ORDER_ID_RE,
    AR_MAX_FAIL_TRIES
  };
}
