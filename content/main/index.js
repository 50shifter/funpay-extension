const cssLoad = localStorage.getItem("extension_css");
const css = cssLoad ? JSON.parse(cssLoad) : {};
const modedDate = "14.09.2026";
["black", "night", "cosmo"].forEach(async (name) => {
  const result = await fetch(chrome.runtime.getURL(`assets/css/${name}.css`));
  css[name] = await result.text();
  localStorage.setItem("extension_css", JSON.stringify(css));
});
const loadpage = new MutationObserver(async () => {
  if (!$(".cd.cd-empty.mb50")[0]) {
    return;
  }
  ;
  loadpage.disconnect();
  const FPname = $(".user-link-name").eq(0).text();
  $(".theme-css").remove();
  $(".wrapper-content").empty();
  $(".wrapper-footer").remove();
  $(".wrapper-content").append(
    `<div>
            <span class="loadSub">\u0417\u0430\u0433\u0440\u0443\u0437\u043A\u0430</span>
            <span class="descriptionSub">\u041E\u0431\u043D\u043E\u0432\u043B\u044F\u0435\u043C \u0438\u043D\u0444\u043E\u0440\u043C\u0430\u0446\u0438\u044E \u043E \u0432\u0430\u0441</span>
        </div>`
  );
  let pageHtml = "";
  try {
    const PAGE = await fetch(chrome.runtime.getURL("assets/settings/runner.html"));
    if (!PAGE.ok) throw new Error("HTTP " + PAGE.status);
    pageHtml = await PAGE.text();
    if (!pageHtml) throw new Error("\u0424\u0430\u0439\u043B \u0441\u0442\u0440\u0430\u043D\u0438\u0446\u044B \u043F\u0443\u0441\u0442");
  } catch (error) {
    console.warn("\u041F\u0440\u044F\u043C\u0430\u044F \u0437\u0430\u0433\u0440\u0443\u0437\u043A\u0430 \u0441\u0442\u0440\u0430\u043D\u0438\u0446\u044B \u043D\u0435 \u0443\u0434\u0430\u043B\u0430\u0441\u044C, \u043F\u0440\u043E\u0431\u0443\u044E \u0447\u0435\u0440\u0435\u0437 background:", error);
    try {
      const res = await chrome.runtime.sendMessage({ key: "getPage" });
      if (res && res.ok && res.html) pageHtml = res.html;
      else throw new Error(res?.error || "\u041D\u0435\u0442 \u043E\u0442\u0432\u0435\u0442\u0430 \u043E\u0442 background");
    } catch (error2) {
      console.warn("\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0437\u0430\u0433\u0440\u0443\u0437\u0438\u0442\u044C \u0441\u0442\u0440\u0430\u043D\u0438\u0446\u0443 \u043D\u0430\u0441\u0442\u0440\u043E\u0435\u043A:", error2);
    }
  }
  $(".wrapper-content").empty();
  if (pageHtml) {
    const holder = document.createElement("div");
    holder.innerHTML = pageHtml;
    const walker = document.createTreeWalker(holder, NodeFilter.SHOW_TEXT);
    const textNodes = [];
    while (walker.nextNode()) textNodes.push(walker.currentNode);
    textNodes.forEach((node) => {
      if (node.nodeValue && node.nodeValue.includes("{FPname}"))
        node.nodeValue = node.nodeValue.split("{FPname}").join(FPname);
    });
    const target = $(".wrapper-content")[0];
    while (holder.firstChild) target.appendChild(holder.firstChild);
  } else {
    $(".wrapper-content").append(
      `<div class="stack-alert" style="display:flex"><p>\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0437\u0430\u0433\u0440\u0443\u0437\u0438\u0442\u044C \u0441\u0442\u0440\u0430\u043D\u0438\u0446\u0443 \u043D\u0430\u0441\u0442\u0440\u043E\u0435\u043A (\u0444\u0430\u0439\u043B assets/settings/runner.html). \u041E\u0431\u043D\u043E\u0432\u0438\u0442\u0435 \u0441\u0442\u0440\u0430\u043D\u0438\u0446\u0443 \u0438\u043B\u0438 \u043F\u0435\u0440\u0435\u0443\u0441\u0442\u0430\u043D\u043E\u0432\u0438\u0442\u0435 \u0440\u0430\u0441\u0448\u0438\u0440\u0435\u043D\u0438\u0435.</p></div>`
    );
  }
  applyModedUi();
  $(".version").html(`${modedDate}<br><span>${chrome.runtime.getManifest().version}</span> (Moded)`);
  const stack = $(".stack-alert");
  if (stack.data("id") > (localStorage.getItem("stackId") == void 0 ? -1 : Number(localStorage.getItem("stackId")))) {
    stack.css("display", "flex");
  }
  ;
  stack.find("p").text(
    stack.find("p").text().replaceAll("{version}", chrome.runtime.getManifest().version)
  );
  stack.find("#stack-kill").on("click", () => {
    localStorage.setItem("stackId", stack.data("id"));
    stack.css("display", "none");
  });
  $("#active-theme").css("background-image", `url(${chrome.runtime.getURL(`assets/img/theme/${userData.theme ? userData.theme[0] : "default"}.png`)})`);
  $("#active-theme span span").text(userData.theme ? userData.theme[1] : "\u0411\u0435\u043B\u0430\u044F");
  $("#themes").find("div").each((index, element) => {
    const img = $(element).attr("id").split("-")[1];
    $(`#theme-${img}`).css("background-image", `url(${chrome.runtime.getURL(`assets/img/theme/${img}.png`)})`);
  });
  $("#themes div").on("click", function() {
    const newTheme = $(this).attr("id").split("-")[1];
    const explanation = $(this).find(".img-explanation").text();
    $("#active-theme").css("background-image", `url(${chrome.runtime.getURL(`assets/img/theme/${newTheme}.png`)})`);
    $("#active-theme span span").text(explanation);
    userData.theme = [newTheme, explanation];
    saveUserData();
  });
  $(".settings-menu").on("click", function(event) {
    if (["input", "textarea", "label"].includes(event.target.tagName.toLowerCase())) {
      return;
    }
    if (event.target === this) {
      event.preventDefault();
      event.stopImmediatePropagation();
      $(this).css("display", "none");
      syncBodyScrollLock();
    }
  });
  $(".settings-menu-close").on("click", function() {
    $(this).parents(".settings-menu").css("display", "none");
    syncBodyScrollLock();
  });
  $(document).on("keydown", (event) => {
    if (event.key === "Escape") {
      $(".settings-menu").css("display", "none");
      syncBodyScrollLock();
    }
  });
  let navScrollLockUntil = 0;
  $(".fp-nav a[data-target]").on("click", function(event) {
    event.preventDefault();
    const target = $($(this).attr("data-target"));
    if (!target[0]) return;
    const navEl = document.querySelector(".fp-nav");
    const navH = navEl ? navEl.offsetHeight : 60;
    const top = Math.max(0, target[0].getBoundingClientRect().top + window.scrollY - navH - 12);
    window.scrollTo({ top, behavior: "smooth" });
    const targetAttr = $(this).attr("data-target");
    $(".fp-nav a").removeClass("is-active");
    $(`.fp-nav a[data-target="${targetAttr}"]`).addClass("is-active");
    navScrollLockUntil = Date.now() + 1e3;
  });
  $(".config-manager-close").on("click", function() {
    $(".config-manager").css("display", "none");
    syncBodyScrollLock();
  });
  $(".time").on("mouseenter", async function() {
    const value = $(this).data("value");
    const time = await chrome.runtime.sendMessage({ key: "get-time", value });
    $(this).find(".get-time").text(typeof time === "number" && time >= 0 ? time : "\u2014");
  });
  setInterval(() => {
    $(".get-time").each((index, element) => {
      const time = +$(element).text() - 1;
      $(element).text(time > 0 ? time : 0);
    });
  }, 1e3);
  $(".function").each((index, element) => {
    const action = $(element);
    const status = action.find(".active");
    if (userData[status.data("key")]) {
      if (userData[status.data("key")].active) {
        status.prop("checked", true);
      }
      action.find(".settings-menu input, .settings-menu textarea").each((index2, element2) => {
        const type = $(element2).attr("type");
        if (type == "checkbox")
          $(element2).prop("checked", userData[status.data("key")][$(element2).data("key")]);
        else
          $(element2).val(userData[status.data("key")][$(element2).data("key")]);
      });
    }
  });
  if (userData["auto-answer"] && userData["auto-answer"].commands)
    userData["auto-answer"].commands.forEach((element) => {
      $(".commands").append(`
                <div class="auto-answer-block">
                    <div class="commands-pane"><input type="text" class="d-input auto-answer-key" placeholder="\u041A\u043E\u043C\u0430\u043D\u0434\u0430" value="${escapeHtml(element.command)}"><button class="settings-btn delete-commands">\u0423\u0434\u0430\u043B\u0438\u0442\u044C</button></div>
                    <textarea class="open-input d-input auto-answer-value" placeholder="\u0421\u043E\u0434\u0435\u0440\u0436\u0438\u043C\u043E\u0435 \u0430\u0432\u0442\u043E-\u043E\u0442\u0432\u0435\u0442\u0430&#10;&#10;&#10;\u041A\u043B\u044E\u0447\u0435\u043D\u044B\u0435 \u0441\u043B\u043E\u0432\u0430:&#10;{username} - \u0438\u043C\u044F \u043E\u043F\u043F\u043E\u043D\u0435\u043D\u0442\u0430&#10;{myusername} - \u0432\u0430\u0448\u0435 \u0438\u043C\u044F">${escapeHtml(element.message)}</textarea>
                </div>
            `);
    });
  userData.bind?.forEach((element) => {
    $("#bind-container").append(bindSample(element));
  });
  if (userData["custom"])
    $(".custom-active").text("\u0417\u0430\u043A\u043E\u043D\u0447\u0438\u0442\u044C \u043A\u0430\u0441\u0442\u043E\u043C\u0438\u0437\u0430\u0446\u0438\u044E");
  $(".settings-swap").on("click", function() {
    const box = $(this).parents(".function");
    const window2 = box.find(".settings-menu").css("display");
    box.find(".settings-menu").css("display", window2 == "flex" ? "none" : "flex");
    syncBodyScrollLock();
  });
  $("#bind-container").on("click", ".bind-swap, .bind", function(event) {
    if ($(event.target).hasClass("bind-swap")) {
      $(this).find(".bind-front").css("display", "flex");
      $(this).find(".bind-back").css("display", "none");
      return;
    }
    ;
    $(this).find(".bind-front").css("display", "none");
    $(this).find(".bind-back").css("display", "flex");
  });
  $("#bind-add").on("click", () => {
    $("#bind-container").append(bindSample({ "name": "\u041D\u043E\u0432\u044B\u0439 \u0431\u0438\u043D\u0434", "value": "", "active": false, "auto-send": false, "in-right": false }));
    bindSave();
  });
  $("#bind-container").on("click", ".bind-delete", function() {
    $(this).parents(".bind").remove();
    bindSave();
  });
  $(".numbers").on("input", function() {
    let value = $(this).val().replace(/\D/g, "");
    if (value) {
      value = value.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    }
    $(this).val(value);
  });
  $(".custom-buttons .custom-active").on("click", function() {
    const text = $(this).text();
    if (text == "\u041D\u0430\u0447\u0430\u0442\u044C \u043A\u0430\u0441\u0442\u043E\u043C\u0438\u0437\u0430\u0446\u0438\u044E") {
      $(this).text("\u0417\u0430\u043A\u043E\u043D\u0447\u0438\u0442\u044C \u043A\u0430\u0441\u0442\u043E\u043C\u0438\u0437\u0430\u0446\u0438\u044E");
      userData["custom"] = true;
      window.location.href = "https://funpay.com";
    } else {
      $(this).text("\u041D\u0430\u0447\u0430\u0442\u044C \u043A\u0430\u0441\u0442\u043E\u043C\u0438\u0437\u0430\u0446\u0438\u044E");
      userData["custom"] = false;
      window.location.reload();
    }
    saveUserData();
  });
  $(".custom-share").on("click", function() {
    const json = localStorage.getItem("custom-theme-json");
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = $("<a>").attr("href", url).attr("download", ".json").appendTo("body");
    a[0].click();
    a.remove();
    URL.revokeObjectURL(url);
  });
  $(".custom-load-main").on("change", function(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function(e) {
      try {
        const theme = e.target.result;
        localStorage.setItem("custom-theme-json", theme);
        css["custom"] = buildCss(JSON.parse(theme));
        localStorage.setItem("extension_css", JSON.stringify(css));
        textAlert("\u0422\u0435\u043C\u0430 \u0443\u0441\u043F\u0435\u0448\u043D\u043E \u0437\u0430\u043A\u0440\u0435\u043F\u043B\u0435\u043D\u0430 \u0438 \u0441\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u0430 \u0434\u043B\u044F \u0434\u0430\u043B\u044C\u043D\u0435\u0439\u0448\u0435\u0433\u043E \u0438\u0441\u043F\u043E\u043B\u044C\u0437\u043E\u0432\u0430\u043D\u0438\u044F.");
      } catch (err) {
        textAlert("\u0411\u044B\u043B \u0437\u0430\u0433\u0440\u0443\u0436\u0435\u043D \u043D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u044B\u0439 \u0438\u043B\u0438 \u043D\u0435\u043F\u043E\u043D\u044F\u0442\u043D\u044B\u0439 \u0444\u0430\u0439\u043B, \u043F\u043E\u044D\u0442\u043E\u043C\u0443 \u0442\u0435\u043A\u0443\u0449\u0430\u044F \u0442\u0435\u043C\u0430 \u043E\u0441\u0442\u0430\u043B\u0430\u0441\u044C \u0431\u0435\u0437 \u0438\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u0439 \u0438 \u043F\u0440\u043E\u0434\u043E\u043B\u0436\u0430\u0435\u0442 \u043E\u0442\u043E\u0431\u0440\u0430\u0436\u0430\u0442\u044C\u0441\u044F \u0432 \u043F\u0440\u0435\u0436\u043D\u0435\u043C \u0432\u0438\u0434\u0435.");
      }
    };
    reader.readAsText(file);
  });
  $(".custom-delete").on("click", () => {
    localStorage.removeItem("custom-theme-json");
    css["custom"] = "";
    localStorage.setItem("extension_css", JSON.stringify(css));
    textAlert("\u0422\u0435\u043C\u0430 \u0443\u0441\u043F\u0435\u0448\u043D\u043E \u0443\u0434\u0430\u043B\u0435\u043D\u0430 \u0438 \u0434\u043E\u0441\u0442\u0443\u043F\u043D\u0430 \u0434\u043B\u044F \u0434\u0430\u043B\u044C\u043D\u0435\u0439\u0448\u0435\u0433\u043E \u0440\u0435\u0434\u0430\u043A\u0442\u0438\u0440\u043E\u0432\u0430\u043D\u0438\u044F.");
  });
  $(`.function input, .function textarea`).on("change", function() {
    functionSave(this);
    sendFullConfig();
  });
  $("#bind-container").on("change", ".bind-back input, .bind-back textarea", function() {
    $(this).parents(".bind").find(".bind-front h3").text($(this).parents(".bind").find(".bind-name").val());
    bindSave();
  });
  $(".commands").on("change", ".auto-answer-key, .auto-answer-value", () => {
    commandsSave();
  });
  $(".add-command").on("click", () => {
    $(".commands").append(`
            <div class="auto-answer-block">
                <div class="commands-pane"><input type="text" class="d-input auto-answer-key" placeholder="\u041A\u043E\u043C\u0430\u043D\u0434\u0430" value=""><button class="settings-btn delete-commands">\u0423\u0434\u0430\u043B\u0438\u0442\u044C</button></div>
                <textarea class="open-input d-input auto-answer-value" placeholder="\u0421\u043E\u0434\u0435\u0440\u0436\u0438\u043C\u043E\u0435 \u0430\u0432\u0442\u043E-\u043E\u0442\u0432\u0435\u0442\u0430&#10;&#10;&#10;\u041A\u043B\u044E\u0447\u0435\u043D\u044B\u0435 \u0441\u043B\u043E\u0432\u0430:&#10;{username} - \u0438\u043C\u044F \u043E\u043F\u043F\u043E\u043D\u0435\u043D\u0442\u0430&#10;{myusername} - \u0432\u0430\u0448\u0435 \u0438\u043C\u044F"></textarea>
            </div>
        `);
    commandsSave();
  });
  $(".commands").on("click", ".delete-commands", function() {
    $(this).parents(".auto-answer-block").remove();
    commandsSave();
  });
  $(document).keyup((event) => {
    if (event.originalEvent.code == "ControlRight") {
      $(".config-manager").css("display", $(".config-manager").css("display") == "flex" ? "none" : "flex");
      syncBodyScrollLock();
    }
  });
  const navLinks = [...$(".fp-nav a[data-target]")].map((el) => $(el));
  function updateNavActive() {
    if (Date.now() < navScrollLockUntil) return;
    const navEl = document.querySelector(".fp-nav");
    const navH = navEl ? navEl.offsetHeight : 60;
    const line = window.scrollY + navH + 14;
    let current = null;
    navLinks.forEach((link) => {
      const section = $($(link).attr("data-target"));
      if (section.length && section.offset().top <= line) current = link;
    });
    const doc = document.documentElement;
    if (window.innerHeight + window.scrollY >= doc.scrollHeight - 4)
      current = navLinks[navLinks.length - 1];
    if (current) {
      const currentTarget = $(current).attr("data-target");
      navLinks.forEach((link) => $(link).toggleClass("is-active", $(link).attr("data-target") === currentTarget));
    }
  }
  let navScrollTimer = null;
  $(window).on("scroll", function() {
    if (navScrollTimer) return;
    navScrollTimer = setTimeout(() => {
      navScrollTimer = null;
      updateNavActive();
    }, 80);
  });
  $("#config-generation").on("click", () => {
    const key = $("#config-active-key");
    key.val(btoa(unescape(encodeURIComponent(JSON.stringify(userData)))));
    key.attr("disabled", false);
    key.select();
    document.execCommand("copy");
    window.getSelection().removeAllRanges();
    key.attr("disabled", true);
    $("body")[0].focus();
    textAlert("\u0421\u0433\u0435\u043D\u0435\u0440\u0438\u0440\u043E\u0432\u0430\u043D \u043A\u043B\u044E\u0447 \u043E\u0442 \u0432\u0430\u0448\u0435\u0433\u043E \u043A\u043E\u043D\u0444\u0438\u0433\u0430, \u043E\u043D \u0441\u043A\u043E\u043F\u0438\u0440\u043E\u0432\u0430\u043D \u0432 \u0431\u0443\u0444\u0435\u0440 \u043E\u0431\u043C\u0435\u043D\u0430");
  });
  $("#config-save").on("click", () => {
    const key = $("#config-save-key").val();
    let parsed;
    try {
      parsed = JSON.parse(decodeURIComponent(escape(atob(key))));
    } catch {
      textAlert("\u041A\u043B\u044E\u0447 \u043D\u0435 \u044F\u0432\u043B\u044F\u0435\u0442\u0441\u044F \u043F\u043E\u0434\u043B\u0435\u043D\u043D\u044B\u043C");
      return;
    }
    if (isSafeConfig(parsed)) {
      Object.keys(userData).forEach((k) => delete userData[k]);
      Object.assign(userData, parsed);
      saveUserData();
      sendFullConfig();
      location.reload();
    } else {
      textAlert("\u041A\u043B\u044E\u0447 \u043D\u0435 \u044F\u0432\u043B\u044F\u0435\u0442\u0441\u044F \u043F\u043E\u0434\u043B\u0435\u043D\u043D\u044B\u043C");
    }
  });
  $(".stats-update").on("click", async () => {
    const sell = await parseLots(true);
    const buy = await parseLots();
    const result = await fetch("https://funpay.com/account/balance");
    const profile = $(await result.text());
    const balance = profile.find(".badge-balance")[0] ? parseMoney(profile.find(".badge-balance").text()) : { amount: 0, currency: sell.currency || buy.currency || "\u20BD" };
    const currency = balance.currency || sell.currency || buy.currency || "\u20BD";
    $("#stats-name").text(profile.find(".user-link-dropdown .user-link-name").eq(0).text());
    $("#stats-balance").text(formatMoney(balance.amount - balance.amount * 0.03, currency));
    $("#total-sales").text(sell.all_order);
    $("#total-purchases").text(buy.all_order);
    $("#sales-amount").text(formatMoney(sell.summa, sell.currency || currency));
    $("#purchases-amount").text(formatMoney(buy.summa, buy.currency || currency));
    $("#max-sale").text(formatMoney(sell.max_price, sell.currency || currency));
    $("#max-purchase").text(formatMoney(buy.max_price, buy.currency || currency));
    $("#unique-sellers").text([...new Set(sell.uniq)].length);
    $("#unique-buyers").text([...new Set(buy.uniq)].length);
    textAlert("\u0421\u0442\u0430\u0442\u0438\u0441\u0442\u0438\u043A\u0430 \u0441\u043E\u0431\u0440\u0430\u043D\u0430, \u043C\u043E\u0436\u0435\u0442\u0435 \u0437\u0430\u043A\u0440\u044B\u0442\u044C \u043E\u043A\u043D\u043E");
  });
  $("#lotsInput").on("change", function(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function(event2) {
      let lots;
      try {
        lots = JSON.parse(event2.target.result);
      } catch {
        textAlert("\u0424\u0430\u0439\u043B \u0441 \u043B\u043E\u0442\u0430\u043C\u0438 \u043D\u0435 \u044F\u0432\u043B\u044F\u0435\u0442\u0441\u044F \u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u044B\u043C JSON");
        return;
      }
      if (!Array.isArray(lots)) {
        textAlert("\u0424\u0430\u0439\u043B \u0441 \u043B\u043E\u0442\u0430\u043C\u0438 \u043D\u0435 \u044F\u0432\u043B\u044F\u0435\u0442\u0441\u044F \u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u044B\u043C JSON");
        return;
      }
      importLots(lots, lots.length);
    };
    reader.readAsText(file);
  });
});
loadpage.observe(document, {
  childList: true,
  subtree: true
});
function bindSample(bind) {
  return `<div class="bind">
            <div class="bind-front bind-chapter">
                <div class="edit-text">
                    <i class="fa-solid fa-pencil"></i>
                    <p>\u041D\u0430\u0436\u043C\u0438\u0442\u0435 \u0434\u043B\u044F \u0440\u0435\u0434\u0430\u043A\u0442\u0438\u0440\u043E\u0432\u0430\u043D\u0438\u044F</p>
                </div>
                <h3>${escapeHtml(bind.name)}</h3>
                <p class="bind-hover">\u041D\u0430\u0432\u0435\u0434\u0438\u0442\u0435\u0441\u044C \u0434\u043B\u044F \u043F\u043E\u0434\u0440\u043E\u0431\u043D\u043E\u0439 \u0438\u043D\u0444\u043E\u0440\u043C\u0430\u0446\u0438\u0438</p>
                <div class="bind-stats">
                    <div class="bind-active">${bind.active ? "\u0412\u043A\u043B\u044E\u0447\u0451\u043D" : "\u0412\u044B\u043A\u043B\u044E\u0447\u0451\u043D"}</div>
                </div>
            </div>
            <div class="bind-back bind-chapter">
                <div class="bind-name-swap">
                    <input type="text" class="d-input bind-name" data-key="name" placeholder="\u041D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 \u0431\u0438\u043D\u0434\u0430" value="${escapeHtml(bind.name)}">
                    <button class="btn-btn bind-swap">\u0412\u0435\u0440\u043D\u0443\u0442\u044C\u0441\u044F</button>
                </div>
                <textarea class="open-input d-input" data-key="value" placeholder="\u0421\u043E\u0434\u0435\u0440\u0436\u0438\u043C\u043E\u0435 \u0431\u0438\u043D\u0434\u0430

\u041A\u043B\u044E\u0447\u0435\u0432\u044B\u0435 \u0441\u043B\u043E\u0432\u0430:
{name} - \u0438\u043C\u044F \u0441\u043E\u0431\u0435\u0441\u0435\u0434\u043D\u0438\u043A\u0430
{myname} - \u0432\u0430\u0448\u0435 \u0438\u043C\u044F
{sell} - \u043A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E \u0430\u043A\u0442\u0438\u0432\u043D\u044B\u0445 \u043F\u0440\u043E\u0434\u0430\u0436">${escapeHtml(bind.value)}</textarea>
                <div class="bind-settings">
                    <div class="settings-btns bind-checkbox">
                        <label class="settings-btn">
                            <input type="checkbox" data-key="active" ${bind.active ? "checked" : ""}>
                            \u0410\u043A\u0442\u0438\u0432\u0435\u043D
                        </label>
                    </div>
                    <button class="btn-btn bind-delete">\u0423\u0434\u0430\u043B\u0438\u0442\u044C</button>
                </div>
            </div>
        </div>`;
}
function functionSave(element) {
  const action = $(element).parents(".function");
  const status = action.find(".active");
  if (!userData[status.data("key")]) {
    userData[status.data("key")] = {};
  }
  userData[status.data("key")].active = status.prop("checked");
  action.find(".settings-menu input, .settings-menu textarea").each((index, element2) => {
    const element_type = $(element2).attr("type");
    userData[status.data("key")][$(element2).data("key")] = element_type == "checkbox" ? $(element2).prop("checked") : $(element2).val();
  });
  saveUserData();
}
function syncBodyScrollLock() {
  const anyOpen = document.querySelector('.settings-menu[style*="flex"], .config-manager[style*="flex"]');
  document.documentElement.style.overflow = anyOpen ? "hidden" : "";
  document.body.style.overflow = anyOpen ? "hidden" : "";
}
function sendFullConfig() {
  const value = {};
  for (const key of ["auto-up", "auto-answer", "auto-review", "after-review"])
    if (userData[key]) value[key] = userData[key];
  const token = localStorage.getItem("token");
  if (token) value.token = token;
  chrome.runtime.sendMessage({ key: "advanced", value });
}
$(document).on("click", ".save-module", function() {
  const button = $(this);
  const fn = button.closest(".function");
  const key = fn.find(".active").data("key");
  functionSave(button[0]);
  if (key === "auto-answer")
    commandsSave();
  sendFullConfig();
  button.addClass("saved").find(".save-module-label").text("\u0421\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u043E");
  setTimeout(() => {
    button.removeClass("saved").find(".save-module-label").text("\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C");
  }, 1500);
});
function bindSave() {
  userData.bind = [];
  $(".bind-back").each((index, element) => {
    const action = $(element);
    const bind = {};
    action.find("input, textarea").each((index2, element2) => {
      const element_type = $(element2).attr("type");
      bind[$(element2).data("key")] = element_type == "checkbox" ? $(element2).prop("checked") : $(element2).val();
    });
    userData.bind.push(bind);
  });
  saveUserData();
}
function commandsSave() {
  if (!userData["auto-answer"])
    userData["auto-answer"] = { active: false };
  const config = [];
  $(".auto-answer-block").each((index, element) => {
    config.push({
      command: $(element).find(".auto-answer-key").val(),
      message: $(element).find(".auto-answer-value").val()
    });
  });
  userData["auto-answer"].commands = config;
  saveUserData();
}
function isSafeConfig(obj) {
  if (!obj || typeof obj != "object" || Array.isArray(obj)) return false;
  let nodes = 0;
  function walk(value, depth) {
    if (depth > 5 || ++nodes > 5e3) return false;
    if (value === null || typeof value === "string" || typeof value === "number" || typeof value === "boolean")
      return !(typeof value === "string" && value.length > 2e4);
    if (Array.isArray(value))
      return value.length <= 1e3 && value.every((item) => walk(item, depth + 1));
    if (typeof value === "object")
      return Object.keys(value).length <= 500 && Object.values(value).every((item) => walk(item, depth + 1));
    return false;
  }
  return walk(obj, 0);
}
function parseLots(trade, stats = { summa: 0, uniq: [], max_price: 0, all_order: 0, currency: "\u20BD" }, order) {
  textAlert(
    order ? `\u041E\u0431\u0440\u0430\u0431\u043E\u0442\u043A\u0430 \u043F\u0440\u043E\u0434\u043E\u043B\u0436\u0430\u0435\u0442\u0441\u044F: \u0434\u043E\u0441\u0442\u0438\u0433\u043D\u0443\u0442 \u0437\u0430\u043A\u0430\u0437 \u0441 \u043D\u043E\u043C\u0435\u0440\u043E\u043C #${order}. \u041F\u043E\u0436\u0430\u043B\u0443\u0439\u0441\u0442\u0430, \u043F\u043E\u0434\u043E\u0436\u0434\u0438\u0442\u0435, \u043F\u043E\u043A\u0430 \u0441\u043E\u0431\u0438\u0440\u0430\u0435\u0442\u0441\u044F \u043F\u043E\u043B\u043D\u0430\u044F \u0441\u0442\u0430\u0442\u0438\u0441\u0442\u0438\u043A\u0430 \u043F\u043E \u0432\u0430\u0448\u0438\u043C \u0437\u0430\u043A\u0430\u0437\u0430\u043C.` : "\u0417\u0430\u043F\u0443\u0449\u0435\u043D \u043F\u0440\u043E\u0446\u0435\u0441\u0441 \u0441\u0431\u043E\u0440\u0430 \u0434\u0430\u043D\u043D\u044B\u0445 \u043F\u043E \u0432\u0430\u0448\u0438\u043C \u0437\u0430\u043A\u0430\u0437\u0430\u043C. \u041F\u043E\u0436\u0430\u043B\u0443\u0439\u0441\u0442\u0430, \u0434\u043E\u0436\u0434\u0438\u0442\u0435\u0441\u044C \u0437\u0430\u0432\u0435\u0440\u0448\u0435\u043D\u0438\u044F \u0430\u043D\u0430\u043B\u0438\u0437\u0430."
  );
  return new Promise(async (resolve) => {
    const result = await fetch(`https://funpay.com/orders/${trade ? "trade" : ""}`, {
      "body": order ? new URLSearchParams({ "continue": order }) : null,
      "method": order ? "POST" : "GET",
      "content-type": "application/x-www-form-urlencoded; charset=UTF-8"
    });
    const data = $(await result.text());
    data.find(".text-success").each((index, element) => {
      const lot = $(element).parents(".tc-item");
      const price = getPriceFromElement(lot.find(".tc-price").last(), stats.currency);
      stats.summa += price.amount;
      stats.currency = price.currency || stats.currency;
      if (stats.max_price < price.amount) {
        stats.max_price = price.amount;
      }
      stats.all_order++;
    });
    stats.uniq = [...stats.uniq, ...data.find(".media-body span").map((index, element) => $(element).text())];
    if (data.find(".dyn-table-continue")[0]) {
      setTimeout(async () => {
        resolve(await parseLots(trade, stats, data.find(".tc-item").eq(99).find(".tc-order").text().split("#")[1]));
      }, 1e3);
    } else {
      resolve(stats);
    }
  });
}
const alertTimeout = [];
function textAlert(text) {
  $(".alert-extension").css("display", "none");
  $(".alert-extension").removeClass("anim-hide");
  clearInterval(alertTimeout[0]);
  clearInterval(alertTimeout[1]);
  setTimeout(() => {
    $(".alert-extension").css("display", "inline-block");
    $(".alert-value").text(text);
    alertTimeout[0] = setTimeout(() => {
      $(".alert-extension").addClass("anim-hide");
    }, 3e3);
    alertTimeout[1] = setTimeout(() => {
      $(".alert-extension").removeClass("anim-hide");
      $(".alert-extension").css("display", "none");
    }, 4e3);
  });
}
function applyModedUi() {
  $('.tg-code-enter, .subscribe_btn, a[href*="fpextension.biz/advantages"]').remove();
  $("#subscribe-buy").closest("section").remove();
  $('.function input[data-key="fast-report"]').closest(".function").remove();
  $(".subscribe").removeClass("subscribe");
  $(".subscribe-icon").remove();
  $(".warning span").text("\u0412\u044B \u0438\u0441\u043F\u043E\u043B\u044C\u0437\u0443\u0435\u0442\u0435 \u043C\u043E\u0434\u0438\u0444\u0438\u0446\u0438\u0440\u043E\u0432\u0430\u043D\u043D\u0443\u044E \u0432\u0435\u0440\u0441\u0438\u044E \u0440\u0430\u0441\u0448\u0438\u0440\u0435\u043D\u0438\u044F.");
  $("a").filter(function() {
    const href = ($(this).attr("href") || "").toLowerCase();
    return href.includes("t.me") || href.includes("#subscribe-buy");
  }).remove();
  $("iframe").filter(function() {
    const frame = [
      $(this).attr("src"),
      $(this).attr("title"),
      $(this).attr("id"),
      $(this).attr("class")
    ].join(" ").toLowerCase();
    return frame.includes("subscribe") || frame.includes("t.me");
  }).remove();
}
async function importLots(lots, start) {
  let lot = lots[0];
  const token = csrfToken();
  if (!token) {
    $("#import-lots span").text(
      `\u0418\u043C\u043F\u043E\u0440\u0442 \u043E\u0441\u0442\u0430\u043D\u043E\u0432\u043B\u0435\u043D: \u043D\u0435 \u043D\u0430\u0448\u0451\u043B csrf-\u0442\u043E\u043A\u0435\u043D. \u041E\u0431\u0440\u0430\u0431\u043E\u0442\u0430\u043D\u043E ${start - lots.length} \u0438\u0437 ${start}`
    );
    return;
  }
  if (lot?.query != void 0) {
    lot = Object.entries(lot).map(([key, value]) => `${key}=${value}`).join("&") + "&";
  }
  $("#import-lots span").text("\u0418\u043C\u043F\u043E\u0440\u0442\u0438\u0440\u0443\u044E \u043B\u043E\u0442\u044B " + String(100 - lots.length / start * 100).split(".")[0] + "%");
  await fetch("https://funpay.com/lots/offerSave", {
    "headers": {
      "accept": "application/json, text/javascript, */*; q=0.01",
      "content-type": "application/x-www-form-urlencoded; charset=UTF-8"
    },
    "body": `csrf_token=${token}&` + lot,
    "method": "POST"
  });
  lots.shift();
  if (lots[0]) {
    setTimeout(() => {
      importLots(lots, start);
    }, 1500);
  } else {
    $("#import-lots span").text("\u041D\u0438\u043A\u0430\u043A\u0438\u0445 \u0434\u0435\u0439\u0441\u0442\u0432\u0438\u0439 \u043D\u0435 \u043F\u0440\u043E\u0438\u0437\u0432\u043E\u0434\u0438\u0442\u0441\u044F");
    textAlert("\u0418\u043C\u043F\u043E\u0440\u0442\u0438\u0440\u043E\u0432\u0430\u043B \u0432\u0441\u0435 \u0441\u043A\u0430\u0447\u0430\u043D\u043D\u044B\u0435 \u0432\u0430\u043C\u0438 \u043B\u043E\u0442\u044B");
  }
}
