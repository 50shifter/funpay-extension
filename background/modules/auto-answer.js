const AA_ONE_HOUR_MS = 60 * 60 * 1e3;
const AA_MAX_SENDS_PER_RUN = 6;
const AA_OWN_MATCH_MS = 3 * 60 * 1e3;
// Пауза повторного приветствия в одном диалоге. Считается в тех же миллисекундах, что и lastGreetAt (оба — aaNow(), а это Date.now()).
const AA_GREET_COOLDOWN_MS = AA_ONE_HOUR_MS;
const AA_MAX_OWN_SENDS = 30;
const AA_DEFAULT_MAX_AGE_MS = 60 * 60 * 1e3;
let aaNow = () => Date.now();
let AA_RUN_SENT = 0;
let AA_INFLIGHT = 0;
let AA_RUN_STALE = [];
let AA_CFG_OVERRIDE = null;
function aaCfg() {
  if (AA_CFG_OVERRIDE) return AA_CFG_OVERRIDE;
  return typeof userData !== "undefined" && userData ? userData : {};
}
const AA_MONTHS_RU = {
  "\u044F\u043D\u0432\u0430\u0440\u044F": 0,
  "\u0444\u0435\u0432\u0440\u0430\u043B\u044F": 1,
  "\u043C\u0430\u0440\u0442\u0430": 2,
  "\u0430\u043F\u0440\u0435\u043B\u044F": 3,
  "\u043C\u0430\u044F": 4,
  "\u0438\u044E\u043D\u044F": 5,
  "\u0438\u044E\u043B\u044F": 6,
  "\u0430\u0432\u0433\u0443\u0441\u0442\u0430": 7,
  "\u0441\u0435\u043D\u0442\u044F\u0431\u0440\u044F": 8,
  "\u043E\u043A\u0442\u044F\u0431\u0440\u044F": 9,
  "\u043D\u043E\u044F\u0431\u0440\u044F": 10,
  "\u0434\u0435\u043A\u0430\u0431\u0440\u044F": 11
};
const AA_MONTHS_EN = {
  "january": 0,
  "february": 1,
  "march": 2,
  "april": 3,
  "may": 4,
  "june": 5,
  "july": 6,
  "august": 7,
  "september": 8,
  "october": 9,
  "november": 10,
  "december": 11
};
const AA_MONTHS = Object.assign({}, AA_MONTHS_RU, AA_MONTHS_EN);
function parseFpDate(str) {
  if (!str) return null;
  const m = String(str).match(/^(\d{1,2})\s+([А-Яа-яЁёA-Za-z]+)(?:\s*,\s*(\d{4}))?\s*,\s*(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (!m) return null;
  const month = AA_MONTHS[m[2].toLowerCase()];
  if (month === void 0) return null;
  const now = new Date(aaNow());
  const mk = (year) => new Date(year, month, Number(m[1]), Number(m[4]), Number(m[5]), m[6] ? Number(m[6]) : 0);
  let d;
  if (m[3]) {
    d = mk(Number(m[3]));
  } else {
    d = mk(now.getFullYear());
    if (d.getTime() - aaNow() > 3 * 24 * 3600 * 1e3) d = mk(now.getFullYear() - 1);
  }
  return d;
}
function parseChatList(html) {
  const out = [];
  const tags = html.match(/<a[^>]*class="contact-item[^"]*"[^>]*>/g) || [];
  for (const tag of tags) {
    const nm = tag.match(/data-node-msg="(\d+)"/);
    const id = tag.match(/data-id="(\d+)"/);
    if (nm && id) out.push([nm[1], id[1]]);
  }
  return out;
}
const AA_AUTHOR_RE = /users\/(\d+)\/"[^>]*?chat-msg-author-link[^>]*?>\s*([^<]+)</;
function parseDialogMessages(html) {
  const text = String(html ?? "");
  const chunks = text.split('<div class="chat-message">').slice(1);
  // id сообщения висит на ВНЕШНЕМ div (chat-msg-item id="message-N"), а режем мы по внутреннему (chat-message) — из чанка его не достать.
  const ids = [];
  for (const m of text.matchAll(/<div class="chat-msg-item[^>]*id="message-(\d+)"/g))
    ids.push([m.index, m[1]]);
  const MARK = '<div class="chat-message">'.length;
  let offset = 0;
  const offsets = [];
  for (let i = 0; i < chunks.length; i++) {
    const at = text.indexOf('<div class="chat-message">', offset);
    if (at < 0) { offsets.push(text.length); continue; }
    offset = at + MARK;
    offsets.push(offset);
  }
  const idBefore = (at) => {
    let found = null;
    for (const [pos, id] of ids) {
      if (pos >= at) break;
      found = id;
    }
    return found;
  };
  const messages = [];
  let lastAuthor = null, lastAuthorId = null, lastDate = null, lastMsgId = null;
  for (let ci = 0; ci < chunks.length; ci++) {
    const chunk = chunks[ci];
    const nearId = idBefore(offsets[ci]);
    if (nearId) lastMsgId = nearId;
    const authorMatch = chunk.match(AA_AUTHOR_RE);
    const dateMatch = chunk.match(/chat-msg-date" title="([^"]+)"/);
    const idMatch = chunk.match(/id="message-(\d+)"/) || (nearId ? [null, nearId] : null);
    const textMatch = chunk.match(/<div class="chat-msg-text">([\s\S]*?)<\/div>/);
    const labelMatch = chunk.match(/chat-msg-author-label[^>]*>([^<]+)</);
    const label = labelMatch ? labelMatch[1].trim().toLowerCase() : "";
    const isAuto = label === "\u0430\u0432\u0442\u043E\u043E\u0442\u0432\u0435\u0442";
    const isSystem = label === "\u043E\u043F\u043E\u0432\u0435\u0449\u0435\u043D\u0438\u0435";
    const isStaff = /поддержка|арбитраж|модератор|support/.test(label);
    if (dateMatch) lastDate = dateMatch[1];
    if (idMatch) lastMsgId = idMatch[1];
    if (authorMatch) {
      lastAuthor = authorMatch[2];
      lastAuthorId = authorMatch[1];
    }
    if (!textMatch) continue;
    const msg = {
      isSystem,
      isAuto,
      isStaff,
      author: isSystem ? "FunPay" : authorMatch ? authorMatch[2] : lastAuthor,
      authorId: isSystem ? null : authorMatch ? authorMatch[1] : lastAuthorId,
      date: dateMatch ? dateMatch[1] : lastDate,
      msgId: idMatch ? idMatch[1] : lastMsgId,
      text: textMatch[1]
    };
    if (isSystem) {
      const paid = msg.text.match(/Покупатель\s+<a href="[^"]*users\/(\d+)\/">([^<]+)<\/a>\s+оплатил\s+<a href="[^"]*orders\/([A-Z0-9]+)\/">/i);
      if (paid) {
        msg.type = "paid";
        msg.buyerId = paid[1];
        msg.buyerName = paid[2];
        msg.order = paid[3];
      } else {
        const settled = msg.text.match(/подтвердил успешное выполнение\s+(?:<a[^>]*>)?заказа? #([A-Z0-9]+)(?:<\/a>)?\s+и отправил деньги продавцу\s+(?:<a[^>]*users\/(\d+)\/">)?([^<.]+)(?:<\/a>)?\s*\.?/i);
        if (settled) {
          msg.type = "settled";
          msg.order = settled[1];
          msg.sellerId = settled[2] || null;
          msg.sellerName = settled[3].trim();
          const b = msg.text.match(/Покупатель\s+<a href="[^"]*users\/(\d+)\/">([^<]+)<\/a>/);
          if (b) {
            msg.buyerId = b[1];
            msg.buyerName = b[2];
          }
        } else if (/написал отзыв/i.test(msg.text)) msg.type = "review";
        else if (/возврат|вернул\w*\s+деньги/i.test(msg.text)) {
          msg.type = "refund";
          const order = msg.text.match(/заказ(?:а|у|е|ом)? #([A-Z0-9]+)/i);
          if (order) msg.order = order[1];
          const b = msg.text.match(/покупателю\s+(?:<a[^>]*users\/(\d+)\/>\s*)?([^<.]+?)(?:<\/a>)?\s+по\s+заказу/i);
          if (b) {
            msg.buyerId = b[1] || null;
            msg.buyerName = b[2].trim();
          }
        } else if (/перейти в Discord/i.test(msg.text)) msg.type = "discord";
        else msg.type = "other";
      }
    }
    messages.push(msg);
  }
  return messages;
}
function hash32(str) {
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = (h << 5) + h + str.charCodeAt(i) >>> 0;
  return h.toString(36);
}
async function aaAccountKey() {
  try {
    if (typeof chrome === "undefined" || typeof chrome?.cookies?.get !== "function") return null;
    const cookie = await chrome.cookies.get({ url: "https://funpay.com", name: "golden_key" });
    return cookie?.value ? hash32(String(cookie.value)) : null;
  } catch (e) {
    return null;
  }
}
function aaChatTag(page) {
  for (const tag of page.match(/<div\b[^>]*class="[^"]*\bchat\b[^"]*"[^>]*>/g) || []) {
    const cls = (tag.match(/class="([^"]*)"/) || [])[1] || "";
    if (cls.split(/\s+/).includes("chat")) return tag;
  }
  return null;
}
function aaAttr(tag, name) {
  if (!tag) return null;
  const m = tag.match(new RegExp(`data-${name}="([^"]*)"`));
  return m ? m[1] : null;
}
function extractDialogMeta(html, dialogId) {
  const page = html.replace(/<a[^>]*class="contact-item[\s\S]*?<\/a>/gi, " ");
  let token = null, myUserId = null;
  const appDataTags = page.match(/data-app-data="([^"]*)"/g) || [];
  for (const tag of appDataTags) {
    const raw = tag.slice('data-app-data="'.length, -1).replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
    try {
      const data = JSON.parse(raw);
      if (data["csrf-token"]) {
        token = data["csrf-token"];
        myUserId = data.userId ? String(data.userId) : null;
        break;
      }
    } catch (e) {
    }
  }
  if (!token) token = html.match(/csrf-token&quot;:&quot;(.*?)&quot;/)?.[1] || null;
  if (!myUserId) myUserId = html.match(/userId&quot;:\s*(?:&quot;)?(\d+)/)?.[1] || null;
  const peerName = page.match(/<div class="media-body">[\s\S]{0,400}?<a href="[^"]+">([^<]+)<\/a>/)?.[1] || null;
  const myusername = page.match(/<div class="user-link-name">([^<]*)<\/div>/)?.[1] ?? null;
  const chatTag = aaChatTag(page);
  const name = aaAttr(chatTag, "name");
  // data-name = "users-<собеседник>-<я>" (или наоборот).
  let peerId = null;
  if (name) {
    const ids = String(name).split("-").filter((x) => /^\d+$/.test(x));
    peerId = ids.find((x) => !myUserId || x !== String(myUserId)) || null;
  }
  const msgIds = [...page.matchAll(/id="message-(\d+)"/g)].map((m) => Number(m[1]));
  const lastMessage = msgIds.length ? String(Math.max(...msgIds)) : null;
  return {
    token,
    id: String(dialogId),
    name,
    username: peerName,
    peerId,
    myusername,
    myUserId,
    lastMessage,

    offerId: aaAttr(chatTag, "offer"),
    sellerId: aaAttr(chatTag, "seller"),
    compact: aaAttr(chatTag, "compact"),
    showAvatar: aaAttr(chatTag, "show_avatar")
  };
}
async function aaGetState() {
  const { aaState } = await chrome.storage.local.get("aaState");
  return aaState && typeof aaState === "object" ? aaState : { dialogs: {} };
}
async function aaSetDialog(dialogId, patch) {
  const state = await aaGetState();
  state.dialogs = state.dialogs || {};
  const d = state.dialogs[dialogId] || {};
  Object.assign(d, patch);
  const prune = (o) => {
    const keys = Object.keys(o || {});
    if (keys.length <= 200) return o;
    for (const k of keys.slice(0, keys.length - 200)) delete o[k];
    return o;
  };
  if (d.orders) d.orders = prune(d.orders);
  if (d.settled) d.settled = prune(d.settled);
  state.dialogs[dialogId] = d;
  const dkeys = Object.keys(state.dialogs);
  if (dkeys.length > 500)
    for (const k of dkeys.slice(0, dkeys.length - 500)) delete state.dialogs[k];
  await chrome.storage.local.set({ aaState: state });
  return state;
}
async function handleChat(dialogId, lastMsgId) {
  const dialogResponse = await fetch(`https://funpay.com/chat/?node=${dialogId}`, { credentials: "include" });
  if (!dialogResponse.ok) return;
  const html = await dialogResponse.text();
  const meta = extractDialogMeta(html, dialogId);
  if (!meta.token || !meta.username || !(meta.myUserId || meta.myusername)) {
    console.warn(`[auto-answer] узел ${dialogId}: страница разобрана не полностью (token=${!!meta.token}, username=${JSON.stringify(meta.username)}, myUserId=${meta.myUserId}) — пропуск`);
    return;
  }
  if (!meta.name) {
    console.warn(`[auto-answer] \u0443\u0437\u0435\u043B ${dialogId}: \u043D\u0430 \u0441\u0442\u0440\u0430\u043D\u0438\u0446\u0435 \u0434\u0438\u0430\u043B\u043E\u0433\u0430 \u043D\u0435\u0442 .chat[data-name] \u2014 \u043E\u0442\u043F\u0440\u0430\u0432\u043B\u044F\u0442\u044C \u043D\u0435\u0447\u0435\u043C`);
    return;
  }
  const messages = parseDialogMessages(html);
  if (!messages.length) {
    console.warn(`[auto-answer] узел ${dialogId}: на странице не найдено ни одного сообщения — пропуск`);
    return;
  }
  const myName = (meta.myusername || "").trim();
  const peerName = (meta.username || "").trim();
  const maxAgeMs = aaMaxAgeMs();
  if (maxAgeMs) {
    let newest = null;
    for (const m of messages) {
      const d = parseFpDate(m.date);
      if (d && (newest === null || d.getTime() > newest)) newest = d.getTime();
    }
    if (newest !== null) {
      const ageMin = Math.round((aaNow() - newest) / 6e4);
      if (ageMin > Math.round(maxAgeMs / 6e4)) {
        AA_RUN_STALE.push(ageMin);
        return;
      }
    }
  }
  const isMine = (m) => meta.myUserId && m.authorId === meta.myUserId || (m.author || "").trim() === myName;
  const isPeer = (m) => meta.peerId ? String(m.authorId ?? "") === String(meta.peerId) : (m.author || "").trim() === peerName;
  const iAmBuyer = messages.some((m) => m.isSystem && (m.type === "paid" && (meta.myUserId && m.buyerId && String(m.buyerId) === String(meta.myUserId) || m.buyerName === myName) || m.type === "settled" && (() => {
    const sellerIsMe = m.sellerId && meta.myUserId && String(m.sellerId) === String(meta.myUserId) || m.sellerName && m.sellerName === myName;
    return !!(m.sellerId || m.sellerName) && !sellerIsMe;
  })() || m.type === "refund" && (() => {
    const buyerIsMe = m.buyerId && meta.myUserId && String(m.buyerId) === String(meta.myUserId) || m.buyerName && m.buyerName === myName;
    return !!(m.buyerId || m.buyerName) && buyerIsMe;
  })()));
  if (iAmBuyer) {
    await aaSetDialog(dialogId, { myBuyer: true, pending: null });
    return;
  }
  const dState = (await aaGetState()).dialogs[dialogId] || {};
  if (dState.myBuyer) {
    console.log(`[auto-answer] узел ${dialogId}: я там покупатель — не отвечаю сам себе`);
    return;
  }
  const myOrders = dState.orders || {};
  const mySettled = dState.settled || {};
  const closingIdxByOrder = {};
  messages.forEach((m, i) => {
    if (m.isSystem && (m.type === "settled" || m.type === "refund") && m.order)
      closingIdxByOrder[m.order] = Math.max(closingIdxByOrder[m.order] || -1, i);
  });
  const isClosedAt = (m, i) => !!(m.order && (closingIdxByOrder[m.order] || 0) > i);
  const purchaseFresh = (() => {
    let best = null;
    messages.forEach((m, i) => {
      if (!m.isSystem || m.type !== "paid") return;
      const atMe = m.buyerName && m.buyerName !== myName;
      if (!atMe) return;
      if (isClosedAt(m, i)) return;
      const t = parseFpDate(m.date);
      const orderKnown = !!m.order;
      const already = orderKnown ? !!myOrders[m.order] : dState.lastSentAt && t && dState.lastSentAt >= t.getTime();
      if (already) return;
      if (best === null || t && best.time && t.getTime() > best.time)
        best = { order: m.order || null, time: t ? t.getTime() : null };
    });
    return best;
  })();
  const settledFresh = (() => {
    let best = null;
    messages.forEach((m, i) => {
      if (!m.isSystem || m.type !== "settled") return;
      const atMe = m.sellerId && meta.myUserId && String(m.sellerId) === String(meta.myUserId) || m.sellerName === myName;
      if (!atMe) return;
      if (m.order && mySettled[m.order]) return;
      if (isClosedAt(m, i)) return;
      const t = parseFpDate(m.date);
      if (best === null || t && best.time && t.getTime() > best.time)
        best = { order: m.order || null, time: t ? t.getTime() : null };
    });
    return best;
  })();
  const humans = messages.filter((m) => !m.isSystem && !m.isAuto && !m.isStaff && m.author);
  const last = humans[humans.length - 1] || null;
  let lastPeerHumanIdx = -1;
  for (let i = 0; i < messages.length; i++) {
    const m = messages[i];
    if (!m.isSystem && !m.isAuto && !m.isStaff && m.author && isPeer(m))
      lastPeerHumanIdx = i;
  }
  let lastClosingIdx = -1;
  for (let i = 0; i < messages.length; i++) {
    const m = messages[i];
    if (m.isSystem && (m.type === "settled" || m.type === "refund"))
      lastClosingIdx = i;
  }
  const closedForReply = lastPeerHumanIdx >= 0 && lastClosingIdx > lastPeerHumanIdx;
  const iHaveMessages = humans.some(isMine) || messages.some((m) => m.isAuto);
  const lastTime = last ? parseFpDate(last.date) : null;
  const fresh = iHaveMessages && lastTime && aaNow() - lastTime.getTime() < AA_ONE_HOUR_MS;
  let lastMyIdx = -1;
  for (let i = 0; i < messages.length; i++) {
    const m = messages[i];
    if (m.isSystem || m.isStaff) continue;
    if (m.isAuto || isMine(m)) lastMyIdx = i;
  }
  // Кто последний — решает ПОРЯДОК В РАЗМЕТКЕ, а не сравнение дат.
  const answeredLast = lastMyIdx > lastPeerHumanIdx;
  const lastPeerTime = lastPeerHumanIdx >= 0 ? parseFpDate(messages[lastPeerHumanIdx].date) : null;
  const lastPeerMsgId = lastPeerHumanIdx >= 0 ? messages[lastPeerHumanIdx].msgId || null : null;
  const replyWindow = !!(last && !isMine(last) && isPeer(last));
  const cfg = aaCfg()["auto-answer"];
  if (!cfg) {
    console.warn(`[auto-answer] узел ${dialogId}: конфиг модуля пуст — отвечать нечем`);
    return;
  }
  const clean = (s) => String(s || "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim().toLowerCase();
  const normText = clean;
  // FunPay НЕ помечает наши сообщения: для разметки они неотличимы от напечатанных продавцом руками.
  const ownSends = Array.isArray(dState.autoSends) ? dState.autoSends.slice(-AA_MAX_OWN_SENDS) : [];
  const isOurOwn = (m) => {
    if (m.isAuto) return true;
    const t = parseFpDate(m.date);
    if (!t) return false;
    const h = normText(m.text);
    return ownSends.some((x) => x && x.h === h && Math.abs(x.t - t.getTime()) < AA_OWN_MATCH_MS);
  };
  const humanOwned = messages.some((m) => !m.isSystem && !m.isStaff && !m.isAuto && isMine(m) && !isOurOwn(m));
  const lastClean = last ? clean(last.text) : "";
  const fill = (s) => String(s || "").replaceAll("{username}", meta.username).replaceAll("{myusername}", meta.myusername);
  const send = async (text, reason) => {
    if (!text || !text.trim()) return false;
    if (AA_RUN_SENT >= AA_MAX_SENDS_PER_RUN) return false;
    AA_RUN_SENT++;
    console.log(`[auto-answer] \u0443\u0437\u0435\u043B ${meta.id} (${meta.username}): ${reason}`);
    const res = await sendReply(meta, text);
    if (res.ok) ownSends.push({ t: aaNow(), h: normText(text) });
    if (!res.ok) {
      console.error(`[auto-answer] \u041E\u0422\u041F\u0420\u0410\u0412\u041A\u0410 \u041D\u0415 \u0421\u041E\u0421\u0422\u041E\u042F\u041B\u0410\u0421\u042C (\u0443\u0437\u0435\u043B ${meta.name}): ${res.error}. \u0414\u0438\u0430\u043B\u043E\u0433 \u043D\u0435 \u043F\u043E\u043C\u0435\u0447\u0435\u043D \u043E\u0442\u0432\u0435\u0447\u0435\u043D\u043D\u044B\u043C \u2014 \u043F\u043E\u0432\u0442\u043E\u0440\u0438\u043C \u0432 \u0441\u043B\u0435\u0434\u0443\u044E\u0449\u0435\u043C \u043F\u0440\u043E\u0433\u043E\u043D\u0435.`);
      return false;
    }
    return true;
  };
  let sent = 0;
  if (replyWindow && !answeredLast && !closedForReply)
    for (const c of cfg.commands || []) {
      if (c && c.command && c.message && clean(c.command) === lastClean) {
        if (await send(fill(c.message), `\u043A\u043E\u043C\u0430\u043D\u0434\u0430 \xAB${c.command}\xBB`)) sent++;
        break;
      }
    }
  if (purchaseFresh) {
    const purchaseText = (cfg.purchaseMessage || "").trim();
    if (purchaseText && await send(fill(purchaseText), `\u043F\u043E\u043A\u0443\u043F\u043A\u0430 \u0437\u0430\u043A\u0430\u0437\u0430 ${purchaseFresh.order || "?"}`)) {
      sent++;
      if (purchaseFresh.order) myOrders[purchaseFresh.order] = aaNow();
    }
  }
  if (settledFresh && (cfg.settlementMessage || "").trim()) {
    if (await send(fill(cfg.settlementMessage), `\u0432\u044B\u043F\u043B\u0430\u0442\u0430 \u043F\u043E \u0437\u0430\u043A\u0430\u0437\u0443 ${settledFresh.order || "?"}`)) {
      sent++;
      if (settledFresh.order) mySettled[settledFresh.order] = aaNow();
    }
  }
  const greetReady = !!(cfg.value || "").trim();
  let greetSent = false;
  // «Отвечали ли уже» по id СООБЩЕНИЯ СОБЕСЕДНИКА нужно хотя бы для того…
  const greetedPeerMsgId = dState.greetedPeerMsgId == null ? null : String(dState.greetedPeerMsgId);
  const greetedThisMsg = !!(lastPeerMsgId && greetedPeerMsgId !== null && greetedPeerMsgId === String(lastPeerMsgId));
  // Метка по id сообщения клиента сама по себе флуд и пропускала: каждое новое сообщение несёт новый id, значит «на это ещё не отвечали», и автоответ уходил заново.
  const lastGreetAtNum = Number(dState.lastGreetAt);
  const greetAgeMs = aaNow() - lastGreetAtNum;
  // Отрицательный «возраст» значит, что метка оказалась в будущем: часы машины отмотались (смена пояса вручную, возврат из сна ВМ, правка даты).
  const greetAtUsable = Number.isFinite(lastGreetAtNum) && lastGreetAtNum > 0 && greetAgeMs >= 0;
  const greetCooldownLeft = greetAtUsable ? AA_GREET_COOLDOWN_MS - greetAgeMs : 0;
  const greetedRecently = greetCooldownLeft > 0;
  const greetedAfterPeerMsg = !!(greetAtUsable && lastPeerTime && lastGreetAtNum >= lastPeerTime.getTime());
  const greetEligible = replyWindow && !answeredLast && !closedForReply && greetReady && !greetedThisMsg && !greetedAfterPeerMsg && !greetedRecently && !humanOwned;
  if (greetEligible && sent === 0) {
    const why = iHaveMessages && fresh ? "покупатель написал в активном диалоге" : iHaveMessages ? "холодное возобновление (>1 ч)" : "первое сообщение";
    // Метка ДО отправки: пока идёт сетевой запрос, любой другой прогон обязан видеть, что приветствие уже уходит. Не дошло — снимаем метку.
    await aaSetDialog(dialogId, { greetedPeerMsgId: lastPeerMsgId });
    if (await send(fill(cfg.value), why)) { sent++; greetSent = true; }
    else await aaSetDialog(dialogId, { greetedPeerMsgId: greetedPeerMsgId });
  } else if (replyWindow && greetReady && sent === 0) {
    const mute = answeredLast ? "я уже ответил последним" : closedForReply ? "заказ закрыт" : greetedRecently ? `приветие уже уходило ${Math.round((AA_GREET_COOLDOWN_MS - greetCooldownLeft) / 60000)} мин назад, пауза ещё ${Math.round(greetCooldownLeft / 60000)} мин` : greetedThisMsg ? "на это сообщение уже отвечали" : greetedAfterPeerMsg ? "приветие уже уходило после этого сообщения клиента" : humanOwned ? "диалог ведёт продавец вручную" : "последнее сообщение не от собеседника";
    console.log(`[auto-answer] узел ${meta.id}: отвечаем молча (${mute})`);
  }
  await aaSetDialog(dialogId, {
    orders: myOrders,
    settled: mySettled,
    ...sent ? { lastSentAt: aaNow(), lastSentMsgId: lastMsgId } : {},
    ...greetSent ? { lastGreetAt: aaNow() } : {},
    ...ownSends.length ? { autoSends: ownSends.slice(-AA_MAX_OWN_SENDS) } : {}
  });
}
// Прогоны НЕ должны перекрываться: между «прочитали состояние» и «записали состояние» лежит сеть и sleep по секунде на каждую отправку.
async function autoAnswer(forceUpdate) {
  if (AA_INFLIGHT) {
    console.warn(`[auto-answer] предыдущий прогон идёт ${Math.round((Date.now() - AA_INFLIGHT) / 1000)} с — этот пропущен, чтобы не отправить дважды`);
    return;
  }
  AA_INFLIGHT = Date.now();
  try {
    return await autoAnswerRun(forceUpdate);
  } finally {
    AA_INFLIGHT = 0;
  }
}
function aaMaxAgeMs() {
  const raw = aaCfg()["auto-answer"]?.maxAgeMinutes;
  if (raw === void 0 || raw === null || raw === "") return AA_DEFAULT_MAX_AGE_MS;
  const minutes = Number(raw);
  if (!Number.isFinite(minutes) || minutes < 0) return AA_DEFAULT_MAX_AGE_MS;
  if (minutes === 0) return 0;
  return Math.min(minutes, 7 * 24 * 60) * 60 * 1e3;
}
async function autoAnswerRun(forceUpdate) {
  AA_RUN_SENT = 0;
  AA_RUN_STALE = [];
  const chatListResponse = await fetch("https://funpay.com/chat/", { credentials: "include" });
  if (!chatListResponse.ok) return;
  const chatListHtml = await chatListResponse.text();
  const chatEntries = parseChatList(chatListHtml);
  const acct = await aaAccountKey();
  const stored = (await chrome.storage.local.get("lastChatId")).lastChatId;
  const sameAccount = !stored || String(stored.acct ?? "") === String(acct ?? "");
  let lastMessageId = sameAccount ? stored?.id : void 0;
  const state = await aaGetState();
  state.dialogs = state.dialogs || {};
  let pruned = false;
  for (const st of Object.values(state.dialogs))
    if (st && st.pending) {
      st.pending = null;
      pruned = true;
    }
  if (pruned) await chrome.storage.local.set({ aaState: state });
  if (forceUpdate || !lastMessageId) {
    const newest = chatEntries.reduce((max, [msgId]) => max === null || Number(msgId) > Number(max) ? msgId : max, null);
    if (newest !== null)
      await chrome.storage.local.set({ "lastChatId": { "id": newest, acct } });
    return;
  }
  const work =  new Map();
  for (const [msgId, dialogId] of chatEntries)
    if (Number(msgId) > Number(lastMessageId))
      work.set(dialogId, msgId);
  if (!work.size) return;
  let handledUpTo = Number(lastMessageId);
  for (const [dialogId, msgId] of work)
    try {
      await handleChat(dialogId, msgId);
      if (Number(msgId) > handledUpTo) handledUpTo = Number(msgId);
    } catch (e) {
      console.warn(`[auto-answer] \u0434\u0438\u0430\u043B\u043E\u0433 ${dialogId}: ${e?.message || e}`);
    }
  if (handledUpTo !== Number(lastMessageId))
    await chrome.storage.local.set({ lastChatId: { id: String(handledUpTo), acct } });
  console.log(`[auto-answer] прогон: диалогов ${work.size}, отправлено ${AA_RUN_SENT}, устаревших ${AA_RUN_STALE.length}, водораздел ${handledUpTo}`);
  if (AA_RUN_STALE.length && AA_RUN_SENT === 0) {
    const limit = Math.round(aaMaxAgeMs() / 6e4);
    const oldest = Math.max(...AA_RUN_STALE);
    console.warn(
      `[auto-answer] \u0440\u0430\u0441\u0441\u043C\u043E\u0442\u0440\u0435\u043D\u043E \u0434\u0438\u0430\u043B\u043E\u0433\u043E\u0432: ${work.size}, \u043E\u0442\u043F\u0440\u0430\u0432\u043B\u0435\u043D\u043E: 0, \u043E\u0442\u0431\u0440\u043E\u0448\u0435\u043D\u043E \u043A\u0430\u043A \xAB\u0441\u0442\u0430\u0440\u0448\u0435 ${limit} \u043C\u0438\u043D\xBB: ${AA_RUN_STALE.length} (\u0441\u0430\u043C\u043E\u0435 \xAB\u0441\u0432\u0435\u0436\u0435\u0435\xBB \u0438\u0437 \u043D\u0438\u0445 \u0432\u044B\u0433\u043B\u044F\u0434\u0438\u0442 \u0432\u043E\u0437\u0440\u0430\u0441\u0442\u043E\u043C ${oldest} \u043C\u0438\u043D).
  FunPay \u043F\u0435\u0447\u0430\u0442\u0430\u0435\u0442 \u0432\u0440\u0435\u043C\u044F \u0432 \u0447\u0430\u0441\u043E\u0432\u043E\u043C \u043F\u043E\u044F\u0441\u0435 \u0430\u043A\u043A\u0430\u0443\u043D\u0442\u0430, \u0430 \u0441\u0440\u0430\u0432\u043D\u0435\u043D\u0438\u0435 \u0438\u0434\u0451\u0442 \u0441 \u0447\u0430\u0441\u0430\u043C\u0438 \u0431\u0440\u0430\u0443\u0437\u0435\u0440\u0430. \u0415\u0441\u043B\u0438 \u043F\u043E\u044F\u0441\u0430 \u0440\u0430\u0437\u043B\u0438\u0447\u0430\u044E\u0442\u0441\u044F \u2014 \u0441\u043E\u043E\u0431\u0449\u0435\u043D\u0438\u044F \u0432\u0441\u0435\u0433\u0434\u0430 \u0431\u0443\u0434\u0443\u0442 \u043A\u0430\u0437\u0430\u0442\u044C\u0441\u044F \u0434\u0440\u0435\u0432\u043D\u0438\u043C\u0438. \u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u043F\u043E\u044F\u0441 \u0432 \u043F\u0440\u043E\u0444\u0438\u043B\u0435 FunPay \u0438 \u0432 \u0441\u0438\u0441\u0442\u0435\u043C\u0435, \u0430 \u0434\u043B\u044F \u043F\u043E\u043B\u043D\u043E\u0433\u043E \u043E\u0442\u043A\u043B\u044E\u0447\u0435\u043D\u0438\u044F \u043E\u0433\u0440\u0430\u043D\u0438\u0447\u0435\u043D\u0438\u044F \u043F\u043E\u0441\u0442\u0430\u0432\u044C\u0442\u0435 \xAB\u043D\u0435 \u0431\u043E\u043B\u044C\u0448\u0435 (\u043C\u0438\u043D\u0443\u0442)\xBB = 0.`
    );
  }
}
async function markChatWatermarkStale() {
  await chrome.storage.local.remove("lastChatId");
}
async function sendReply(meta, messageText) {
  const data = { node: meta.name, content: messageText };
  if (meta.lastMessage) data.last_message = meta.lastMessage;
  if (meta.compact) data.compact = meta.compact;
  if (meta.showAvatar) data.show_avatar = meta.showAvatar;
  if (meta.offerId && meta.sellerId) {
    data.offer_id = meta.offerId;
    data.seller_id = meta.sellerId;
  }
  const request = { action: "chat_message", data };
  const response = await fetch("https://funpay.com/runner/", {
    credentials: "include",
    method: "POST",
    headers: {
      accept: "*/*",
      "content-type": "application/x-www-form-urlencoded; charset=UTF-8",
      "x-requested-with": "XMLHttpRequest"
    },
    body: new URLSearchParams({
      objects: JSON.stringify([{ type: "chat_node", id: meta.id, tag: "00000000", data: { node: meta.id, last_message: -1, content: "" } }]),
      request: JSON.stringify(request),
      csrf_token: meta.token
    })
  });
  const body = await response.text();
  await new Promise((resolve) => {
    setTimeout(() => {
      resolve();
    }, 1e3);
  });
  if (!response.ok)
    return { ok: false, error: `HTTP ${response.status}`, body };
  let json = null;
  try {
    json = JSON.parse(body);
  } catch (e) {
  }
  if (!json) {
    return { ok: false, error: `\u043E\u0442\u0432\u0435\u0442 \u043D\u0435 JSON (${String(body).slice(0, 80)})`, body };
  }
  const resp = json.response;
  if (resp && resp.url)
    return { ok: false, error: `\u0441\u0435\u0440\u0432\u0435\u0440 \u0432\u0435\u0440\u043D\u0443\u043B \u0440\u0435\u0434\u0438\u0440\u0435\u043A\u0442 \u043D\u0430 ${resp.url} (\u0441\u0435\u0441\u0441\u0438\u044F/\u043C\u043E\u0434\u0435\u0440\u0430\u0446\u0438\u044F?)`, body };
  if (resp && resp.error)
    return { ok: false, error: String(resp.error), body };
  if (!resp)
    return { ok: false, error: "\u0432 \u043E\u0442\u0432\u0435\u0442\u0435 \u043D\u0435\u0442 \u043F\u043E\u043B\u044F response", body };
  return { ok: true, body };
}
if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    parseFpDate,
    parseChatList,
    parseDialogMessages,
    handleChat,
    autoAnswer,
    markChatWatermarkStale,
    extractDialogMeta,
    aaMaxAgeMs,
    sendReply,
    aaGetState,
    aaSetDialog,
    setAANow(fn) {
      aaNow = typeof fn === "function" ? fn : () => Date.now();
    },
    setCfg(o) {
      AA_CFG_OVERRIDE = o && typeof o === "object" ? o : null;
    },
    aaCfg,
    aaRunStats() {
      return { sent: AA_RUN_SENT, stale: AA_RUN_STALE.slice() };
    },
    AA_ONE_HOUR_MS,
    AA_MAX_SENDS_PER_RUN,
    AA_DEFAULT_MAX_AGE_MS
  };
}
