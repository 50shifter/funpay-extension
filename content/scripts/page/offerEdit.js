if (userData["translate-product"]?.active) {
  $(".form-group.lot-field.bg-light-color.modal-custom-bg-block.modal-custom-bg-block-top").append(`<label class="translate-state control-label">\u0410\u0432\u0442\u043E\u043C\u0430\u0442\u0438\u0447\u0435\u0441\u043A\u0438\u0439 \u043F\u0435\u0440\u0435\u0432\u043E\u0434\u0447\u0438\u043A \u0432\u043A\u043B\u044E\u0447\u0435\u043D</label>`);
  $(`[name="fields[desc][ru]"], [name="fields[summary][ru]"], [name="fields[payment_msg][ru]"]`).on("change", async function() {
    const type = $(this).attr("name").split("[")[1].split("]")[0];
    const result = await translate($(`[name="fields[${type}][ru]"]`).val(), "ru", "en");
    $(`[name="fields[${type}][en]"]`).val(result);
  });
}
if (userData["exact-price"]?.active) {
  const inputPrice = $(`input[name="price"]`);
  inputPrice.after(`<div class="set-exact-price">\u0421\u0434\u0435\u043B\u0430\u0442\u044C \u0446\u0435\u043D\u0443 \u0440\u043E\u0432\u043D\u043E\u0439</div>`);
  $(".set-exact-price").on("click", () => {
    const price = parseLocaleNumber(inputPrice.val());
    const commisia = parseMoney($(".js-calc-table-body").find("tr").eq(3).find("td").text()).amount;
    if (!/[0-9]/.test(price.toString()) || commisia === 0) {
      return;
    }
    inputPrice.val((price / (1 + (commisia - price) / price)).toFixed(2));
  });
}
if (userData["sale-panel"]?.active) {
  (async () => {
    const res = await fetch($(".js-back-link").attr("href").split("trade")[0]);
    const lots = await res.text();
    $(".btn.btn-primary.btn-block.js-btn-save").parent(".margin-top").after(buildSalePanel(lots));
    $(".set-price").on("click", function() {
      const price = parseMoney($(this).parents(".panel-product").find(".product-price").text()).amount;
      $(`.form-control[name="price"]`).val(Math.max(price - 0.01, 0).toFixed(2));
    });
  })();
}
function buildSalePanel(html) {
  const page = $(html);
  const products = page.find(".tc-item").map((_, element) => {
    const lot = $(element);
    const price = getPriceFromElement(lot.find(".tc-price").first());
    const name = lot.find(".tc-desc-text").text().trim() || lot.find(".tc-title").text().trim() || "\u041B\u043E\u0442";
    const seller = lot.find(".media-user-name, .media-body a, .media-body span").first().text().trim();
    const url = lot.attr("href") || "#";
    if (!price.amount) {
      return null;
    }
    return {
      name,
      seller,
      url,
      amount: price.amount,
      currency: price.currency
    };
  }).get().sort((a, b) => a.amount - b.amount);
  const rows = products.slice(0, 20).map((product) => `
        <div class="panel-product">
            <a class="product-name" href="${product.url}" target="_blank">${escapeHtml(product.seller || "\u041F\u0440\u043E\u0434\u0430\u0432\u0435\u0446")}</a>
            <span class="product-description">${escapeHtml(product.name)}</span>
            <span class="product-price">${formatMoney(product.amount, product.currency)}</span>
            <button type="button" class="set-price btn btn-xs btn-default">-0.01</button>
        </div>
    `).join("");
  return `
        <div class="sale-panel">
            <div class="title-block">\u041B\u043E\u043A\u0430\u043B\u044C\u043D\u044B\u0439 \u0430\u043D\u0430\u043B\u0438\u0437 \u0440\u044B\u043D\u043A\u0430</div>
            <div class="settings-block background-info">\u041F\u043E\u043A\u0430\u0437\u0430\u043D\u044B \u0431\u043B\u0438\u0436\u0430\u0439\u0448\u0438\u0435 \u0446\u0435\u043D\u044B \u0441 \u0442\u0435\u043A\u0443\u0449\u0435\u0439 \u0441\u0442\u0440\u0430\u043D\u0438\u0446\u044B \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u0438.</div>
            <div class="panel-products">
                ${rows || "<span>\u041B\u043E\u0442\u044B \u0434\u043B\u044F \u0441\u0440\u0430\u0432\u043D\u0435\u043D\u0438\u044F \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u044B.</span>"}
            </div>
        </div>
    `;
}
if (userData["set-word"]?.active) {
  $(".lot-fields-multilingual").append(`
        <div class="form-group modal-custom-bg-block bg-light-color">
            <label class="control-label">\u0448\u0440\u0438\u0444\u0442</label>
            <select class="form-control select-shrift">
                <option value="">\u0412\u044B\u0431\u0435\u0440\u0438\u0442\u0435 \u0448\u0440\u0438\u0444\u0442</option>
                    <option value="small">\u1D28\u043E\u1D28\u1D29\u043E\u0431\u0443\u0439 \u03F6\u1D1B\u043E\u1D1B \u026F\u1D29\u0438\u0278\u1D1B</option>
                    <option value="canad">\u1D28\u15DD\u1D28\u1D29\u15DD\u161C\u13BD\u156B \u03F6\u1D1B\u15DD\u1D1B \u026F\u1D29\u144C\u0278\u1D1B</option>
                    <option value="runi">\u16A2\u16DC\u16A2\u16B9\u16DC\u13B6\u16B4\u16CB \u2C05\u16E0\u16DC\u16E0 \u2C1E\u16B9\u16CB\u16C4\u16E0</option>
                    <option value="efilopia">\u12A8\u12D0\u12A8\u12E8\u12D0\u1354\u1290\u1205 \u1313\u1350\u12D0\u1350 \u1220\u12E8\u1200\u12CB\u1350</option>
                    <option value="angle">\u29FC\u043F\u29FD\u29FC\u043E\u29FD\u29FC\u043F\u29FD\u29FC\u0440\u29FD\u29FC\u043E\u29FD\u29FC\u0431\u29FD\u29FC\u0443\u29FD\u29FC\u0439\u29FD \u29FC\u044D\u29FD\u29FC\u0442\u29FD\u29FC\u043E\u29FD\u29FC\u0442\u29FD \u29FC\u0448\u29FD\u29FC\u0440\u29FD\u29FC\u0438\u29FD\u29FC\u0444\u29FD\u29FC\u0442\u29FD</option>
            </select>
        </div>
    `);
  $(".lot-field-input").on("input", function(event) {
    const text = event.originalEvent.data;
    if (!text) {
      return;
    }
    const newFonts = fonts[$(".select-shrift").val()][text.toLowerCase()];
    $(this).val(
      $(this).val().slice(0, -1) + (newFonts ? newFonts : text)
    );
  });
}
