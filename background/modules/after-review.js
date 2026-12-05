const AR_MIN_TEXT = 6;
const AR_ORDER_TTL = 10 * 60 * 1e3;
function arNorm(value) {
  return String(value ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}
function parseProfileReviews(html) {
  const chunks = String(html ?? "").split('<div class="review-item">').slice(1);
  const reviews = [];
  for (const raw of chunks) {
    const block = raw.split('<div class="review-item-answer')[0];
    const stars = Number(block.match(/class="rating([1-5])"/)?.[1] || 0);
    const date = (block.match(/class="review-item-date">([^<]*)</)?.[1] || "").trim();
    const detail = (block.match(/class="review-item-detail">([^<]*)</)?.[1] || "").trim();
    const text = arNorm(block.match(/class="review-item-text">([\s\S]*?)<\/div>/)?.[1]);
    if (!stars || !text) continue;
    reviews.push({ stars, date, detail, text, key: [stars, detail, text].join("|") });
  }
  return reviews;
}
const AR_ORDER_RE = /funpay\.com\/orders\/([A-Z][A-Z0-9]{5,11})\//g;
const AR_ORDER_CELL_RE = /class="tc-order">#([A-Z][A-Z0-9]{5,11})</g;
function arOrderIds(ordersHtml) {
  const html = String(ordersHtml ?? "");
  let ids = [...html.matchAll(AR_ORDER_CELL_RE)].map((m) => m[1]);
  if (!ids.length) ids = [...html.matchAll(AR_ORDER_RE)].map((m) => m[1]);
  return ids.filter((id, i, a) => a.indexOf(id) === i).slice(0, 10);
}
function arOrderReviewText(orderPage) {
  const html = String(orderPage ?? "");
  const start = html.indexOf('class="review-container"');
  if (start < 0) return "";
  const block = html.slice(start, start + 2e4);
  if (/class="text-muted review-empty-text"/.test(block.slice(0, block.indexOf("review-item-text") + 200))) return "";
  const raw = block.match(/class="review-item-text">([\s\S]*?)<\/div>/)?.[1] || "";
  if (/review-empty-text/.test(raw)) return "";
  return arNorm(raw);
}
const AR_CHAT_NODE_RE = /funpay\.com\/chat\/\?node=([A-Za-z0-9_-]+)/;
function arChatNode(orderPage) {
  return String(orderPage ?? "").match(AR_CHAT_NODE_RE)?.[1] || null;
}
function arNumericNode(dialogHtml, fallback) {
  const active = String(dialogHtml ?? "").match(/class="contact-item[^"]*active[^"]*"\s+data-id="(\d+)"/)?.[1];
  if (active) return active;
  return /^\d+$/.test(String(fallback)) ? String(fallback) : null;
}
async function afterReview() {
  const config = userData?.["after-review"];
  if (!config) return;
  const texts = {};
  for (let s = 1; s <= 5; s++) {
    const t = String(config[`stars-${s}`] || "").trim();
    if (t) texts[s] = t;
  }
  if (!Object.keys(texts).length) return;
  const home = await fetch("https://funpay.com/", { credentials: "include" });
  if (!home.ok) return;
  const profileUrl = (await home.text()).match(/<a href="(.*?)" class="user-link-dropdown/)?.[1];
  if (!profileUrl) return;
  const profile = await (await fetch(profileUrl, { credentials: "include" })).text();
  const reviews = parseProfileReviews(profile);
  if (!reviews.length) return;
  let done = (await chrome.storage.local.get("afterReviewDone")).afterReviewDone || [];
  const fresh = reviews.filter((r) => !done.includes(r.key)).slice(0, 5);
  if (!fresh.length) {
    await chrome.storage.local.set({ afterReviewDone: done.slice(-300) });
    return;
  }
  const ordersHtml = await (await fetch("https://funpay.com/orders/trade", { credentials: "include" })).text();
  const orderIds = arOrderIds(ordersHtml);
  if (!orderIds.length) return;
  let orderCheck = (await chrome.storage.local.get("afterReviewOrderCheck")).afterReviewOrderCheck || {};
  const now = Date.now();
  for (const review of fresh) {
    const message = texts[review.stars];
    if (!message) {
      if (!done.includes(review.key)) done.push(review.key);
      continue;
    }
    if (review.text.length < AR_MIN_TEXT) {
      console.log(`[after-review] \u043E\u0442\u0437\u044B\u0432 ${review.stars}\u2605 \u0431\u0435\u0437 \u0442\u0435\u043A\u0441\u0442\u0430 \u2014 \u043D\u0435 \u043E\u0442\u043F\u0440\u0430\u0432\u043B\u044F\u0435\u043C (\u043D\u0435 \u043A \u0447\u0435\u043C\u0443 \u043F\u0440\u0438\u0432\u044F\u0437\u0430\u0442\u044C)`);
      if (!done.includes(review.key)) done.push(review.key);
      continue;
    }
    const needle = review.text.slice(0, 60);
    let matched = false;
    let skippedByCache = false;
    for (const orderId of orderIds) {
      if (orderCheck[orderId] && now - orderCheck[orderId] < AR_ORDER_TTL) {
        skippedByCache = true;
        continue;
      }
      orderCheck[orderId] = now;
      let orderPage;
      try {
        const res = await fetch(`https://funpay.com/orders/${orderId}`, { credentials: "include" });
        if (!res.ok) continue;
        orderPage = await res.text();
      } catch (e) {
        continue;
      }
      if (!arOrderReviewText(orderPage).includes(needle)) continue;
      const chatNode = arChatNode(orderPage);
      if (!chatNode) continue;
      const sent = await sendReviewReply(chatNode, message);
      if (sent) {
        console.log(`[after-review] \u041E\u0442\u043F\u0440\u0430\u0432\u043B\u0435\u043D\u043E \u0441\u043E\u043E\u0431\u0449\u0435\u043D\u0438\u0435 \u043F\u043E\u0441\u043B\u0435 \u043E\u0442\u0437\u044B\u0432\u0430 (${review.stars}\u2605, \u0437\u0430\u043A\u0430\u0437 ${orderId})`);
        matched = true;
        break;
      }
    }
    if (!matched && skippedByCache) continue;
    if (!done.includes(review.key)) done.push(review.key);
  }
  await chrome.storage.local.set({
    afterReviewDone: done.slice(-300),
    afterReviewOrderCheck: Object.fromEntries(Object.entries(orderCheck).slice(-100))
  });
}
async function sendReviewReply(chatNode, messageText) {
  try {
    const dialogResponse = await fetch(`https://funpay.com/chat/?node=${chatNode}`, { credentials: "include" });
    if (!dialogResponse.ok) return false;
    const dialogHtml = await dialogResponse.text();
    const token = dialogHtml.match(/csrf-token&quot;:&quot;(.*?)&quot;/)?.[1];
    if (!token) return false;
    const node = arNumericNode(dialogHtml, chatNode);
    if (!node) return false;
    const buyerName = dialogHtml.match(/<div class="media-body">.*?<a href="[^"]+">(.*?)<\/a>/s)?.[1] || "";
    const myName = dialogHtml.match(/<div class="user-link-name">(.*?)<\/div>/)?.[1] || "";
    const content = messageText.replaceAll("{username}", buyerName).replaceAll("{myusername}", myName);
    const response = await fetch("https://funpay.com/runner/", {
      credentials: "include",
      method: "POST",
      headers: {
        accept: "*/*",
        "content-type": "application/x-www-form-urlencoded; charset=UTF-8",
        "x-requested-with": "XMLHttpRequest"
      },
      body: new URLSearchParams({
        request: JSON.stringify({ action: "chat_message", data: { node, content } }),
        csrf_token: token
      })
    });
    await new Promise((resolve) => setTimeout(resolve, 1e3));
    return response.ok;
  } catch (e) {
    return false;
  }
}
if (typeof module !== "undefined" && module.exports) {
  module.exports = { parseProfileReviews, arNorm, arOrderIds, arOrderReviewText, arChatNode, arNumericNode, afterReview, sendReviewReply, AR_MIN_TEXT };
}
