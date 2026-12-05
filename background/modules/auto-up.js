let pattern_orders = {};
let get_orders = [];
let auLoaded = false;
async function auLoad() {
  if (auLoaded) return;
  const { auState } = await chrome.storage.local.get("auState");
  get_orders = Array.isArray(auState?.get_orders) ? auState.get_orders : [];
  pattern_orders = auState?.pattern_orders && typeof auState.pattern_orders === "object" ? auState.pattern_orders : {};
  auLoaded = true;
}
async function auSave() {
  const patterns = {};
  for (const [k, v] of Object.entries(pattern_orders))
    patterns[k] = v instanceof URLSearchParams ? v.toString() : String(v);
  await chrome.storage.local.set({
    auState: { get_orders: get_orders.slice(-500), pattern_orders: patterns }
  });
}
async function autoUp() {
  await auLoad();
  const ResFunpay = await fetch("https://funpay.com/", { credentials: "include" });
  if (!ResFunpay.ok) return;
  const funpay = await ResFunpay.text();
  const profileUrl = funpay.match(/<a href="(.*?)" class="user-link-dropdown/)?.[1];
  if (!profileUrl) return;
  const ResProfile = await fetch(profileUrl, { credentials: "include" });
  if (!ResProfile.ok) return;
  const profile = await ResProfile.text();
  const orders = [...profile.matchAll(/<a href="https:\/\/funpay\.com\/lots\/(.*?)\/trade/g)].map((item) => item[1]);
  let dirty = false;
  for (let i of orders) {
    if (get_orders.includes(i)) {
      if (pattern_orders[i])
        await upLots(pattern_orders[i]);
      continue;
    }
    const ResTrade = await fetch(`https://funpay.com/lots/${i}/trade`, { credentials: "include" });
    if (!ResTrade.ok) continue;
    const trade = await ResTrade.text();
    const gameId = trade.match(/data-game="(.*?)"/)?.[1];
    if (!gameId) continue;
    let raise = await upLots(`game_id=${gameId}&node_id=${i}`);
    if (!raise.modal) {
      get_orders.push(i);
      dirty = true;
      if (raise?.error != 1)
        pattern_orders[i] = `game_id=${gameId}&node_id=${i}`;
      continue;
    }
    const ids = [...raise.modal.matchAll(/value="(.*?)"/g)].map((m) => m[1]);
    get_orders = [...get_orders, ...ids];
    dirty = true;
    const data = new URLSearchParams();
    data.append("game_id", gameId);
    data.append("node_id", i);
    get_orders.forEach((el) => {
      data.append("node_ids[]", el);
    });
    raise = await upLots(data);
    if (raise?.error == 0)
      pattern_orders[i] = data;
  }
  if (dirty) await auSave();
}
async function upLots(data) {
  await new Promise((resolve) => setTimeout(resolve, 1e3));
  try {
    const ResUpLot = await fetch("https://funpay.com/lots/raise", {
      credentials: "include",
      "method": "POST",
      "headers": {
        "x-requested-with": "XMLHttpRequest",
        "content-type": "application/x-www-form-urlencoded; charset=UTF-8"
      },
      "body": data
    });
    if (ResUpLot.ok)
      return await ResUpLot.json();
  } catch (e) {
    console.warn(`[auto-up] raise: ${e?.message || e}`);
  }
  return { error: 1 };
}
