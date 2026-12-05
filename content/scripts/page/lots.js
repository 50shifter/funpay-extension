if (userData.analitik?.active) {
  const parent = $(".col-md-3.col-sm-4.hidden-xs .pull-right");
  parent.prepend(`<a class="btn btn-default btn-wide analitik">\u0410\u043D\u0430\u043B\u0438\u0437\u0438\u0440\u043E\u0432\u0430\u0442\u044C \u0440\u044B\u043D\u043E\u043A</a>`);
  $(".col-md-3.col-sm-4.hidden-xs").append(`<div class="analitik-table"><table class="analitik-block"><tr><th>\u041F\u0440\u043E\u0430\u043D\u0430\u043B\u0438\u0437\u0438\u0440\u043E\u0432\u0430\u043D\u043E \u043B\u043E\u0442\u043E\u0432</th><td id="count"></td></tr><tr><th>\u041C\u0430\u043A\u0441\u0438\u043C\u0430\u043B\u044C\u043D\u0430\u044F \u0446\u0435\u043D\u0430</th><td id="max-price"></td></tr><tr><th>\u041C\u0438\u043D\u0438\u043C\u0430\u043B\u044C\u043D\u0430\u044F \u0446\u0435\u043D\u0430</th><td id="min-price"></td></tr><tr><th>\u0421\u0440\u0435\u0434\u043D\u044F\u044F \u0446\u0435\u043D\u0430</th><td id="average"></td>        </tr>        <tr>            <th>\u0420\u0430\u0437\u043B\u0438\u0447\u043D\u044B\u0445 \u043F\u0440\u043E\u0434\u0430\u0432\u0446\u043E\u0432</th>            <td id="individual-sellers"></td>        </tr>        <tr>            <th>\u041D\u0435 \u0440\u0443\u0431\u043B\u0435\u0432\u043A\u0438</th>            <td id="ruble-plus"></td>        </tr>        <tr>            <th>\u041F\u0440\u043E\u0432\u0435\u0440\u0435\u043D\u043D\u044B\u0445 \u043F\u0440\u043E\u0434\u0430\u0432\u0446\u043E\u0432</th>            <td id="verified-sellers"></td>        </tr>    </table>    <button class="hide-parent">\u0421\u043A\u0440\u044B\u0442\u044C</button></div>`);
  $(".analitik").on("click", async () => {
    const data = analyzeLots($(".tc-item"));
    Object.keys(data).forEach((element) => {
      $(`.analitik-table #${element}`).text(data[element]);
    });
    $(".analitik-table").css("display", "flex");
  });
  $(".hide-parent").on("click", function() {
    $(this).parents(".analitik-table").css("display", "none");
  });
}
function analyzeLots(lots) {
  const prices = [];
  const sellers =  new Set();
  let currency = "\u20BD";
  let rublePlus = 0;
  let verifiedSellers = 0;
  lots.each((_, element) => {
    const lot = $(element);
    const priceElement = lot.find(".tc-price").first();
    if (!priceElement.length) {
      return;
    }
    const price = getPriceFromElement(priceElement, currency);
    const seller = lot.find(".media-user-name, .media-body a, .media-body span").first().text().trim();
    const hasVerifiedMark = lot.find(".label-success, .media-user-status, .rating-mini-count").filter((_2, mark) => {
      const text = $(mark).text().trim();
      return text && text != "0";
    }).length > 0;
    prices.push(price.amount);
    currency = price.currency || currency;
    if (seller) {
      sellers.add(seller);
    }
    if (!Number.isInteger(price.amount)) {
      rublePlus++;
    }
    if (hasVerifiedMark) {
      verifiedSellers++;
    }
  });
  const sum = prices.reduce((result, price) => result + price, 0);
  const max = prices.length ? Math.max(...prices) : 0;
  const min = prices.length ? Math.min(...prices) : 0;
  const average = prices.length ? sum / prices.length : 0;
  return {
    count: prices.length,
    "max-price": formatMoney(max, currency),
    "min-price": formatMoney(min, currency),
    average: formatMoney(average, currency),
    "individual-sellers": sellers.size,
    "ruble-plus": rublePlus,
    "verified-sellers": verifiedSellers
  };
}
if (userData["download-lots"]?.active) {
  const parent = $(".col-md-3.col-sm-4.hidden-xs .pull-right");
  const data = {};
  $(".tc-item").each((index, element) => {
    const lot = $(element);
    data[lot.find(".tc-desc-text").text()] = {
      url: lot.attr("href"),
      price: lot.find(".tc-price").data("s"),
      seller: lot.find(".media-body span").text(),
      sellerReview: lot.find(".rating-mini-count").text()
    };
  });
  const blob = new Blob([JSON.stringify(data, null, 4)], { type: "text/plain" });
  const url = URL.createObjectURL(blob);
  parent.prepend(`<a href="${url}" download="lots.json" class="btn btn-default btn-wide export-lot">\u042D\u043A\u0441\u043F\u043E\u0440\u0442 \u043B\u043E\u0442\u043E\u0432</a>`);
}
