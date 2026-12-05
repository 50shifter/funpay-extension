if (!localStorage.getItem("users-status")) {
  localStorage.setItem("users-status", "{}");
}
;
const usersStatus = JSON.parse(localStorage.getItem("users-status"));
if (userData.translate?.active) {
  $(".chat-form form .chat-form-input").after(`<div class="send-translate">\u041F\u0435\u0440\u0435\u0432\u0435\u0441\u0442\u0438</div>`);
  $(".send-translate").on("click", async () => {
    const text = $(".chat-form-input textarea").val();
    const result = await translate(text, "ru", "en");
    $(".chat-form-input textarea").val(result);
  });
  $(".chat-message-list").on("click", ".chat-msg-item", async function() {
    if ($(this).find(".chat-msg-translate")[0]) {
      return;
    }
    const text = $(this).find(".chat-msg-text").text();
    if (/[а-яА-Я]/.test(text) || !/[a-zA-Z]/.test(text)) {
      return;
    }
    const result = await translate(text, "en", "ru");
    $(this).find(".chat-msg-body").append(`<div class="chat-msg-translate">${result}</div>`);
  });
}
if (userData["user-buy"]?.active) {
  $(".chat-detail-list.custom-scroll").append(`
        <div class="param-item">
            <h5>\u041F\u0440\u043E\u0434\u0430\u0436\u0438, \u043D\u0430\u043F\u0440\u0430\u0432\u043B\u0435\u043D\u043D\u044B\u0435 \u0432\u0430\u043C.</h5>
            <div id="buy-info">\u0412\u044B\u043F\u043E\u043B\u043D\u044F\u0435\u0442\u0441\u044F \u043F\u043E\u0434\u0441\u0447\u0451\u0442, \u043F\u043E\u0436\u0430\u043B\u0443\u0439\u0441\u0442\u0430, \u043F\u043E\u0434\u043E\u0436\u0434\u0438\u0442\u0435.</div>
        </div>
        <div class="param-item">
            <h5>\u041F\u0440\u043E\u0434\u0430\u0436\u0438, \u043D\u0430\u043F\u0440\u0430\u0432\u043B\u0435\u043D\u043D\u044B\u0435 \u043E\u043F\u043F\u043E\u043D\u0435\u043D\u0442\u0443.</h5>
            <div id="sell-info">\u0412\u044B\u043F\u043E\u043B\u043D\u044F\u0435\u0442\u0441\u044F \u043F\u043E\u0434\u0441\u0447\u0451\u0442, \u043F\u043E\u0436\u0430\u043B\u0443\u0439\u0441\u0442\u0430, \u043F\u043E\u0434\u043E\u0436\u0434\u0438\u0442\u0435.</div>
        </div>
        <div class="param-item">
            <h5>\u0420\u0435\u0439\u0442\u0438\u043D\u0433 \u043F\u043E\u043B\u044C\u0437\u043E\u0432\u0430\u0442\u0435\u043B\u044F</h5>
            <div id="rating-info">\u0412\u044B\u043F\u043E\u043B\u043D\u044F\u0435\u0442\u0441\u044F \u043F\u043E\u0434\u0441\u0447\u0451\u0442, \u043F\u043E\u0436\u0430\u043B\u0443\u0439\u0441\u0442\u0430, \u043F\u043E\u0434\u043E\u0436\u0434\u0438\u0442\u0435.</div>
        </div>
    `);
  (async () => {
    let response = await get_orders(`https://funpay.com/orders/?id=&seller=${$(".media-body").find("a").text()}&state=&game=`);
    $("#sell-info").text(`${response.transaction} \u0442\u0440\u0430\u043D\u0437\u0430\u043A\u0446\u0438\u0439, \u043D\u0430 \u043E\u0431\u0449\u0443\u044E \u0441\u0443\u043C\u043C\u0443 ${formatMoney(response.summa, response.currency)}.`);
    response = await get_orders(`https://funpay.com/orders/trade?id=&buyer=%09+${$(".media-body").find("a").text()}&state=&game=`);
    $("#buy-info").text(`${response.transaction} \u0442\u0440\u0430\u043D\u0437\u0430\u043A\u0446\u0438\u0439, \u043D\u0430 \u043E\u0431\u0449\u0443\u044E \u0441\u0443\u043C\u043C\u0443 ${formatMoney(response.summa, response.currency)}.`);
    response = await fetch($(".media-body").find("a").attr("href"));
    const userInfo = $(await response.text());
    $("#rating-info").text(`\u041D\u0430 \u0434\u0430\u043D\u043D\u044B\u0439 \u043C\u043E\u043C\u0435\u043D\u0442 \u0443 \u043F\u0440\u043E\u0434\u0430\u0432\u0446\u0430 ${userInfo.find(".text-mini.text-light.mb5").text().split(" ")[0]} \u043E\u0442\u0437\u044B\u0432\u0430 \u0441 \u043E\u0431\u0449\u0435\u0439 \u043E\u0446\u0435\u043D\u043A\u043E\u0439 ${userInfo.find(".big").eq(0).text()}\u2B50.`);
  })();
}
if (userData["bind"]?.[0]) {
  const rightPanel = $(".chat-detail-list.custom-scroll")[0];
  const panelStyle = rightPanel ? window.getComputedStyle(rightPanel) : null;
  const useRightPanel = !!rightPanel && !!panelStyle && panelStyle.display !== "none" && panelStyle.visibility !== "hidden";
  if (useRightPanel) {
    $(".chat-detail-list.custom-scroll").append(`<div id="bind-right"></div>`);
  } else {
    $(".chat-form").append(`<div id="bind-right"></div>`);
  }
  userData["bind"].forEach((element) => {
    if (element.active) {
      $("#bind-right").append(`<button class="btn_bind" value="${escapeHtml(element.value)}">${escapeHtml(element.name)}</button>`);
    }
  });
  $(".btn_bind").on("click", function() {
    const bind = $(this);
    const textarea = $(".chat-form .chat-form-input textarea").first();
    if (!textarea[0]) {
      return;
    }
    textarea.val(
      bind.attr("value").replaceAll("{name}", $(".media-body a").text()).replaceAll("{myname}", $(".user-link-name").eq(0).text()).replaceAll("{sell}", $(".badge.badge-trade")[0] ? $(".badge.badge-trade").eq(0).text() : "0")
    );
    const text_size = 37 + (bind.attr("value").split("\n").length - 1) * 17;
    textarea.css("height", text_size + "px");
    if (!String(textarea.val() || "").trim()) {
      return;
    }
    const sendBtn = textarea.closest("form").find(".btn.btn-gray.btn-round").first();
    if (sendBtn[0]) {
      sendBtn[0].click();
    }
  });
}
;
if (userData["warning-user"]?.active) {
  const registerDate = $(".param-item").eq(0).text();
  if (["\u0441\u0435\u0433\u043E\u0434\u043D\u044F", "\u0432\u0447\u0435\u0440\u0430", "2 \u0434\u043D\u044F"].some((item) => registerDate.indexOf(item) != -1)) {
    $(".param-item div").eq(0).css("background", "red").css("padding", "5px").css("color", "black");
  }
  ;
}
if (userData["key-word"]?.active) {
  $(".chat-form-input textarea").on("input", function() {
    let text = $(this).val();
    const words = userData["key-word"].value.split("\n");
    words.forEach((word) => {
      if (word.indexOf(" & ") != -1)
        text = text.replaceAll(word.split(" & ")[0] + " ", word.split(" & ")[1] + " ");
    });
    $(this).val(text);
  });
}
if (userData["notes-user"]?.active) {
  const users = Object.keys(usersStatus);
  $(".dropdown-menu-right").eq(0).append(`
        <li>
            <a class="set-status" data-color="red">\u041C\u043E\u0448\u0435\u043D\u043D\u0438\u043A</a>
        </li>
        <li>
            <a class="set-status" data-color="orange">\u041D\u0435\u0430\u0434\u0435\u043A\u0432\u0430\u0442</a>
        </li>
        <li>
            <a class="set-status" data-color="lime">\u041F\u043E\u0441\u0442\u043E\u044F\u043D\u043D\u044B\u0439</a>
        </li>
        <li>
            <a class="set-status" data-color="">\u0423\u0431\u0440\u0430\u0442\u044C \u0441\u0442\u0430\u0442\u0443\u0441</a>
        </li>
    `);
  $(".set-status").on("click", function() {
    const color = $(this).data("color");
    const contact_item = $("a.contact-item.active");
    const user = contact_item.data("id");
    if (user === void 0 || user === null) {
      return;
    }
    if (!contact_item.find(".user-status")[0])
      contact_item.append('<span class="user-status"></span>');
    contact_item.find(".user-status").css("background-color", color);
    if (color != "")
      usersStatus[user] = color;
    else
      delete usersStatus[user];
    localStorage.setItem("users-status", JSON.stringify(usersStatus));
  });
  $("a.contact-item").each((_, element) => {
    const user = $(element).data("id");
    if (users.includes(String(user))) {
      $(element).append('<span class="user-status"></span>');
      $(element).find(".user-status").css("background-color", usersStatus[user]);
    }
  });
}
async function get_orders(url) {
  const order = await fetch(url);
  const orders = $(await order.text()).find(".tc-item");
  const stats = {
    transaction: 0,
    summa: 0,
    currency: "\u20BD"
  };
  orders.each((index, element) => {
    if ($(element).find(".text-warning")[0]) {
      return;
    }
    stats.transaction++;
    const price = getPriceFromElement($(element).find(".tc-price").last(), stats.currency);
    stats.summa += price.amount;
    stats.currency = price.currency || stats.currency;
  });
  return stats;
}
