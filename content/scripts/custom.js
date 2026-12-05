if (userData["custom"] && window.location.href != "https://funpay.com/extension") {
  let buildPath2 = function($el) {
    let path = [];
    let current = $el;
    while (current.length) {
      let tag = current.prop("tagName").toLowerCase();
      let cls = current.attr("class");
      if ($el.is(current)) {
        if (current.attr("id")) {
          tag += "#" + current.attr("id");
        } else if (cls) {
          tag += "." + cls.trim().replace(/\s+/g, ".");
        }
        path.unshift(tag);
      } else {
        if (cls && !cls.split(/\s+/).includes("hv")) {
          path.unshift(tag + "." + cls.trim().replace(/\s+/g, "."));
          break;
        } else {
          path.unshift(tag);
        }
      }
      current = current.parent();
    }
    return path.join(" ").replace(".hv", "");
  }, buildTheme2 = function() {
    const background = {
      active: $(".bg-active").val(),
      color: $(".bg-color").val(),
      borderRange: $(".bg-border").val(),
      url: $(".bg-url").val()
    };
    const result = {
      "default": {},
      ":hover": {}
    };
    $(".theme-panel .checkbox-activate").each((index, element) => {
      const key = $(element).data("key");
      const part = $(element).parents(".part").data("key");
      result[part][key] = {
        active: $(element).find("label input").prop("checked"),
        color: $(element).find("> input").val()
      };
    });
    $(".theme-panel .range-box").each((index, element) => {
      const key = $(element).data("key");
      const part = $(element).parents(".part").data("key");
      if (result[part][key])
        result[part][key].range = $(element).val();
      else
        result[part][key] = { range: $(element).val() };
    });
    return [result, background];
  };
  var buildPath = buildPath2, buildTheme = buildTheme2;
  let selectedElement;
  $(document).on("mouseenter", "*", function(event) {
    if (this.tagName !== "HTML" && this.tagName !== "BODY" && $(this).closest(".custom-panels").length === 0) {
      $(".hv").removeClass("hv");
      $(this).addClass("hv");
      selectedElement = $(this);
    }
  });
  $(document).on("mouseleave", "*", function(event) {
    if (this.tagName !== "HTML" && this.tagName !== "BODY") {
      $(this).removeClass("hv");
      selectedElement = null;
    }
  });
  $(document).on("click", ".class-swap", function() {
    $(".theme-custom h4").text($(this).text());
    $(".theme-custom").addClass("edit");
  });
  $(document).on("input", ".custom-panels input", function() {
    if ($(this).attr("type") != "checkbox") {
      if ($(this).attr("type") == "color")
        $(this).parents(".checkbox-activate").find("label input").prop("checked", true);
      else
        $(this).parents(".checkbox-label").find(".checkbox-activate label input").prop("checked", true);
    }
    let custom_theme = localStorage.getItem("custom-theme-json");
    custom_theme = custom_theme ? JSON.parse(custom_theme) : {};
    custom_theme[$(".theme-panel").data("element")] = buildTheme2()[0];
    custom_theme["body"] = buildTheme2()[1];
    $(".theme-css").html(buildCss(custom_theme));
  });
  $(document).on("input", ".body-custom input", function() {
    if (!$(this).hasClass("bg-active"))
      $(".bg-active").prop("checked", true);
  });
  $(document).on("input", ".border-all > input", function() {
    const block = $(this).parents(".checkbox-label").find(".range-px");
    const wall_border = block.find(".checkbox-activate");
    wall_border.each((index, element) => {
      $(element).find("> input").val($(this).val());
      $(element).find("label input").prop("checked", true);
    });
  });
  $(document).on("click", ".settings-action button", () => {
    const theme = buildTheme2();
    const element = $(".theme-panel").data("element");
    let custom_theme = localStorage.getItem("custom-theme-json");
    custom_theme = custom_theme ? JSON.parse(custom_theme) : {};
    custom_theme[element] = theme[0];
    if (theme[1].active)
      custom_theme["body"] = theme[1];
    console.log(custom_theme);
    localStorage.setItem("custom-theme-json", JSON.stringify(custom_theme));
    const css = buildCss(custom_theme);
    const allCss = JSON.parse(localStorage.getItem("extension_css"));
    allCss["custom"] = css;
    localStorage.setItem("extension_css", JSON.stringify(allCss));
  });
  $(document).on("change", ".switch-themes input", function() {
    const state = $(this).prop("checked");
    $(".default-settings").css("display", state ? "none" : "flex");
    $(".hover-settings").css("display", state ? "flex" : "none");
  });
  $(document).on("keydown", function(event) {
    if (selectedElement) {
      const el = event.target;
      const editable = el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(String(el.tagName || "")));
      if (editable || event.ctrlKey || event.metaKey || event.altKey) return;
      switch (event.key) {
        case "x":
          selectedElement.remove();
          break;
        case "ArrowDown":
          event.preventDefault();
          const newSelect = selectedElement.children();
          if (newSelect[0]) {
            selectedElement = newSelect.eq(0);
            $(".hv").removeClass("hv");
            selectedElement.addClass("hv");
          }
          break;
        case "ArrowUp":
          event.preventDefault();
          selectedElement = selectedElement.parent();
          $(".hv").removeClass("hv");
          selectedElement.addClass("hv");
          break;
        case "ArrowRight":
          event.preventDefault();
          const nextElement = selectedElement.next();
          if (nextElement[0]) {
            selectedElement = nextElement;
            $(".hv").removeClass("hv");
            selectedElement.addClass("hv");
          }
          break;
        case "ArrowLeft":
          event.preventDefault();
          const prevElement = selectedElement.prev();
          if (prevElement[0]) {
            selectedElement = prevElement;
            $(".hv").removeClass("hv");
            selectedElement.addClass("hv");
          }
          break;
        case "z":
          if ($(".custom-panels")[0]) {
            $($(".theme-panel").data("element")).attr("style", "");
            $(".custom-panels").remove();
            return;
          }
          const element = buildPath2(selectedElement);
          let element_config = localStorage.getItem("custom-theme-json");
          element_config = element_config ? JSON.parse(element_config) : {};
          $(element).css("border", "1px solid red");
          $("body").append(`
                        <div class="custom-panels">
                            <div>
                                <p>\u0418\u043D\u043E\u0433\u0434\u0430 \u043F\u043E\u0441\u043B\u0435 \u0432\u043D\u0435\u0441\u0451\u043D\u043D\u044B\u0445 \u0438\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u0439 \u044D\u043B\u0435\u043C\u0435\u043D\u0442\u044B \u043C\u043E\u0433\u0443\u0442 \u043E\u0442\u043E\u0431\u0440\u0430\u0436\u0430\u0442\u044C\u0441\u044F \u043D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u043E. \u0427\u0442\u043E\u0431\u044B \u0443\u0432\u0438\u0434\u0435\u0442\u044C \u043F\u0440\u0430\u0432\u0438\u043B\u044C\u043D\u044B\u0439 \u0440\u0435\u0437\u0443\u043B\u044C\u0442\u0430\u0442, \u043E\u0431\u043D\u043E\u0432\u0438\u0442\u0435 \u0441\u0442\u0440\u0430\u043D\u0438\u0446\u0443.</p>
                            </div>
                            <div class="body-custom">
                                <div class="checkbox-label">
                                    <span>\u0426\u0432\u0435\u0442 \u0444\u043E\u043D\u0430</span>
                                    <input class="bg-url" placeholder="\u0421\u0441\u044B\u043B\u043A\u0430 \u043D\u0430 \u0438\u0437\u043E\u0431\u0440\u0430\u0436\u0435\u043D\u0438\u0435" value="\${escapeHtml(element_config["body"] ? element_config["body"].url : "")}">
                                    <div class="checkbox-activate">
                                        <label><input type="checkbox" class="bg-active" ${element_config["body"] ? element_config["body"].active ? "checked" : "" : ""}></label>
                                        <input class="color-mark bg-color" type="color" value="\${escapeHtml(element_config["body"] ? element_config["body"].color : "0")}">
                                    </div>
                                </div>
                                <div class="checkbox-label">
                                    <span>\u0417\u0430\u0442\u0435\u043C\u043D\u0435\u043D\u0438\u0435 \u043A\u0440\u0430\u0435\u0432</span>
                                    <input class="range-box bg-border" type="range" data-key="background" max="100" value="\${escapeHtml(element_config["body"] ? element_config["body"].borderRange : "0")}">
                                </div>
                            </div>
                            <div class="theme-panel" data-element="${escapeHtml(element)}">
                                <div class="default-settings part" data-key="default">
                                    <div class="checkbox-label">
                                        <span>\u0426\u0432\u0435\u0442 \u0444\u043E\u043D\u0430</span>
                                        <input class="range-box" type="range" data-key="background" max="1000" value="\${escapeHtml(element_config[element] ? element_config[element].default.background.range : "1000")}">
                                        <div class="checkbox-activate bg" data-key="background">
                                            <label><input type="checkbox" ${element_config[element] ? element_config[element].default.background.active ? "checked" : "" : ""}></label>
                                            <input class="color-mark" type="color" value="\${escapeHtml(element_config[element] ? element_config[element].default.background.color : "")}">
                                        </div>
                                    </div>
                                    <div class="checkbox-label">
                                        <span>\u0426\u0432\u0435\u0442 \u0442\u0435\u043A\u0441\u0442\u0430</span>
                                        <div class="checkbox-activate" data-key="color">
                                            <label><input type="checkbox" ${element_config[element] ? element_config[element].default.color.active ? "checked" : "" : ""}></label>
                                            <input class="color-mark" type="color" value="\${escapeHtml(element_config[element] ? element_config[element].default.color.color : "")}">
                                        </div>
                                    </div>
                                    <div class="checkbox-label">
                                        <span>\u041E\u0431\u0432\u043E\u0434\u043A\u0430</span>
                                        <div class="checkbox-activate border-active" data-key="border">
                                            <label><input type="checkbox" checked></label>
                                        </div>
                                        <div class="checkbox-activate border-all" data-key="nulls">
                                            <label><input type="checkbox"></label>
                                            <input class="color-mark" type="color">
                                        </div>
                                        <div class="box-h range-px">
                                            <div class="checkbox-activate" data-key="border-left">
                                                <label><input type="checkbox" ${element_config[element] ? element_config[element].default["border-left"].active ? "checked" : "" : ""}></label>
                                                <input class="color-mark" type="color" value="\${escapeHtml(element_config[element] ? element_config[element].default["border-left"].color : "")}">
                                            </div>
                                            <div class="checkbox-activate" data-key="border-top">
                                                <label><input type="checkbox" ${element_config[element] ? element_config[element].default["border-top"].active ? "checked" : "" : ""}></label>
                                                <input class="color-mark" type="color" value="\${escapeHtml(element_config[element] ? element_config[element].default["border-top"].color : "")}">
                                            </div>
                                            <div class="checkbox-activate" data-key="border-right">
                                                <label><input type="checkbox" ${element_config[element] ? element_config[element].default["border-right"].active ? "checked" : "" : ""}></label>
                                                <input class="color-mark" type="color" value="\${escapeHtml(element_config[element] ? element_config[element].default["border-right"].color : "")}">
                                            </div>
                                            <div class="checkbox-activate" data-key="border-bottom">
                                                <label><input type="checkbox" ${element_config[element] ? element_config[element].default["border-bottom"].active ? "checked" : "" : ""}></label>
                                                <input class="color-mark" type="color" value="\${escapeHtml(element_config[element] ? element_config[element].default["border-bottom"].color : "")}">
                                            </div>
                                        </div>
                                    </div>
                                    <div class="checkbox-label"  data-key="border-radius">
                                        <span>\u0417\u0430\u043A\u0440\u0443\u0433\u043B\u0435\u043D\u0438\u0435 \u043A\u0440\u0430\u0435\u0432</span>
                                        <div class="checkbox-activate" data-key="border-radius">
                                            <label><input type="checkbox" ${element_config[element] ? element_config[element].default["border-radius"].active ? "checked" : "" : ""}></label>
                                        </div>
                                        <input class="range-box" type="range" data-key="border-radius" max="20" value="\${escapeHtml(element_config[element] ? element_config[element].default["border-radius"].range : "0")}">
                                    </div>
                                    <div class="checkbox-label">
                                        <span>\u0420\u0430\u0441\u0442\u043E\u044F\u043D\u0438\u0435 \u043A\u0440\u0430\u0435\u0432</span>
                                        <div class="checkbox-activate" data-key="padding">
                                            <label><input type="checkbox" ${element_config[element] ? element_config[element].default["padding"].active ? "checked" : "" : ""}></label>
                                        </div>
                                        <input class="range-box" type="range" data-key="padding" max="30" value="\${escapeHtml(element_config[element] ? element_config[element].default["padding"].range : "0")}">
                                    </div>
                                    <div class="checkbox-label">
                                        <span>\u0420\u0430\u0437\u043C\u0435\u0440 \u0442\u0435\u043A\u0441\u0442\u0430</span>
                                        <div class="checkbox-activate" data-key="font-size">
                                            <label><input type="checkbox" ${element_config[element] ? element_config[element].default["font-size"].active ? "checked" : "" : ""}></label>
                                        </div>
                                        <input class="range-box" type="range" data-key="font-size" min="10" max="30" value="\${escapeHtml(element_config[element] ? element_config[element].default["font-size"].range : "0")}">
                                    </div>
                                    <div class="checkbox-label">
                                        <span>\u041F\u0440\u043E\u0437\u0440\u0430\u0447\u043D\u043E\u0441\u0442\u044C</span>
                                        <div class="checkbox-activate" data-key="opacity">
                                            <label><input type="checkbox" ${element_config[element] ? element_config[element].default["opacity"].active ? "checked" : "" : ""}></label>
                                        </div>
                                        <input class="range-box" type="range" data-key="opacity" min="0" max="10" value="\${escapeHtml(element_config[element] ? element_config[element].default["opacity"].range : "0")}">
                                    </div>
                                    ${$(element)[0].scrollHeight > $(element)[0].clientHeight ? `
                                                <div class="checkbox-label">
                                                    <span>\u0421\u043A\u0440\u043E\u043B\u043B \u0431\u0430\u0440</span>
                                                    <div class="box-h scroll">
                                                        <div class="checkbox-activate" data-key="scroll-bar">
                                                            <label><input type="checkbox" ${element_config[element] ? element_config[element].default["scroll-bar"].active ? "checked" : "" : ""}></label>
                                                            <input class="color-mark" type="color" value="\${escapeHtml(element_config[element] ? element_config[element].default["scroll-bar"].color : "")}">
                                                        </div>
                                                        <div class="checkbox-activate" data-key="scroll-bg">
                                                            <label><input type="checkbox" ${element_config[element] ? element_config[element].default["scroll-bg"].active ? "checked" : "" : ""}></label>
                                                            <input class="color-mark" type="color" value="\${escapeHtml(element_config[element] ? element_config[element].default["scroll-bg"].color : "")}">
                                                        </div>
                                                    </div>
                                                </div>
                                            ` : ""}
                                </div>
                                <div class="hover-settings part" data-key=":hover">
                                    <div class="checkbox-label">
                                        <span>\u0426\u0432\u0435\u0442 \u0444\u043E\u043D\u0430</span>
                                        <input class="range-box" type="range" data-key="background" max="1000" value="\${escapeHtml(element_config[element] ? element_config[element][":hover"].background.range : "1000")}">
                                        <div class="checkbox-activate bg" data-key="background">
                                            <label><input type="checkbox" ${element_config[element] ? element_config[element][":hover"].background.active ? "checked" : "" : ""}></label>
                                            <input class="color-mark" type="color" value="\${escapeHtml(element_config[element] ? element_config[element][":hover"].background.color : "")}">
                                        </div>
                                    </div>
                                    <div class="checkbox-label">
                                        <span>\u0426\u0432\u0435\u0442 \u0442\u0435\u043A\u0441\u0442\u0430</span>
                                        <div class="checkbox-activate" data-key="color">
                                            <label><input type="checkbox" ${element_config[element] ? element_config[element][":hover"].color.active ? "checked" : "" : ""}></label>
                                            <input class="color-mark" type="color" value="\${escapeHtml(element_config[element] ? element_config[element][":hover"].color.color : "")}">
                                        </div>
                                    </div>
                                    <div class="checkbox-label">
                                        <span>\u041E\u0431\u0432\u043E\u0434\u043A\u0430</span>
                                        <div class="checkbox-activate border-active" data-key="border">
                                            <label><input type="checkbox" checked></label>
                                        </div>
                                        <div class="checkbox-activate border-all" data-key="nulls">
                                            <label><input type="checkbox"></label>
                                            <input class="color-mark" type="color">
                                        </div>
                                        <div class="box-h range-px">
                                            <div class="checkbox-activate" data-key="border-left">
                                                <label><input type="checkbox" ${element_config[element] ? element_config[element][":hover"]["border-left"].active ? "checked" : "" : ""}></label>
                                                <input class="color-mark" type="color" value="\${escapeHtml(element_config[element] ? element_config[element][":hover"]["border-left"].color : "")}">
                                            </div>
                                            <div class="checkbox-activate" data-key="border-top">
                                                <label><input type="checkbox" ${element_config[element] ? element_config[element][":hover"]["border-top"].active ? "checked" : "" : ""}></label>
                                                <input class="color-mark" type="color" value="\${escapeHtml(element_config[element] ? element_config[element][":hover"]["border-top"].color : "")}">
                                            </div>
                                            <div class="checkbox-activate" data-key="border-right">
                                                <label><input type="checkbox" ${element_config[element] ? element_config[element][":hover"]["border-right"].active ? "checked" : "" : ""}></label>
                                                <input class="color-mark" type="color" value="\${escapeHtml(element_config[element] ? element_config[element][":hover"]["border-right"].color : "")}">
                                            </div>
                                            <div class="checkbox-activate" data-key="border-bottom">
                                                <label><input type="checkbox" ${element_config[element] ? element_config[element][":hover"]["border-bottom"].active ? "checked" : "" : ""}></label>
                                                <input class="color-mark" type="color" value="\${escapeHtml(element_config[element] ? element_config[element][":hover"]["border-bottom"].color : "")}">
                                            </div>
                                        </div>
                                    </div>
                                    <div class="checkbox-label"  data-key="border-radius">
                                        <span>\u0417\u0430\u043A\u0440\u0443\u0433\u043B\u0435\u043D\u0438\u0435 \u043A\u0440\u0430\u0435\u0432</span>
                                        <div class="checkbox-activate" data-key="border-radius">
                                            <label><input type="checkbox" ${element_config[element] ? element_config[element][":hover"]["border-radius"].active ? "checked" : "" : ""}></label>
                                        </div>
                                        <input class="range-box" type="range" data-key="border-radius" max="20" value="\${escapeHtml(element_config[element] ? element_config[element][":hover"]["border-radius"].range : "0")}">
                                    </div>
                                    <div class="checkbox-label">
                                        <span>\u0420\u0430\u0441\u0442\u043E\u044F\u043D\u0438\u0435 \u043A\u0440\u0430\u0435\u0432</span>
                                        <div class="checkbox-activate" data-key="padding">
                                            <label><input type="checkbox" ${element_config[element] ? element_config[element][":hover"]["padding"].active ? "checked" : "" : ""}></label>
                                        </div>
                                        <input class="range-box" type="range" data-key="padding" max="30" value="\${escapeHtml(element_config[element] ? element_config[element][":hover"]["padding"].range : "0")}">
                                    </div>
                                    <div class="checkbox-label">
                                        <span>\u0420\u0430\u0437\u043C\u0435\u0440 \u0442\u0435\u043A\u0441\u0442\u0430</span>
                                        <div class="checkbox-activate" data-key="font-size">
                                            <label><input type="checkbox" ${element_config[element] ? element_config[element][":hover"]["font-size"].active ? "checked" : "" : ""}></label>
                                        </div>
                                        <input class="range-box" type="range" data-key="font-size" min="10" max="30" value="\${escapeHtml(element_config[element] ? element_config[element][":hover"]["font-size"].range : "0")}">
                                    </div>
                                    <div class="checkbox-label">
                                        <span>\u041F\u0440\u043E\u0437\u0440\u0430\u0447\u043D\u043E\u0441\u0442\u044C</span>
                                        <div class="checkbox-activate" data-key="opacity">
                                            <label><input type="checkbox" ${element_config[element] ? element_config[element][":hover"]["opacity"].active ? "checked" : "" : ""}></label>
                                        </div>
                                        <input class="range-box" type="range" data-key="opacity" min="0" max="10" value="\${escapeHtml(element_config[element] ? element_config[element][":hover"]["opacity"].range : "0")}">
                                    </div>
                                    ${$(element)[0].scrollHeight > $(element)[0].clientHeight ? `
                                                <div class="checkbox-label">
                                                    <span>\u0421\u043A\u0440\u043E\u043B\u043B \u0431\u0430\u0440</span>
                                                    <div class="box-h scroll">
                                                        <div class="checkbox-activate" data-key="scroll-bar">
                                                            <label><input type="checkbox" ${element_config[element] ? element_config[element][":hover"]["scroll-bar"].active ? "checked" : "" : ""}></label>
                                                            <input class="color-mark" type="color" value="\${escapeHtml(element_config[element] ? element_config[element][":hover"]["scroll-bar"].color : "")}">
                                                        </div>
                                                        <div class="checkbox-activate" data-key="scroll-bg">
                                                            <label><input type="checkbox" ${element_config[element] ? element_config[element][":hover"]["scroll-bg"].active ? "checked" : "" : ""}></label>
                                                            <input class="color-mark" type="color" value="\${escapeHtml(element_config[element] ? element_config[element][":hover"]["scroll-bg"].color : "")}">
                                                        </div>
                                                    </div>
                                                </div>
                                            ` : ""}
                                </div>
                                <div class="settings-action">
                                    <button>\u0421\u043E\u0445\u0440\u0430\u043D\u0438\u0442\u044C</button>
                                    <label class="switch-themes">
                                        \u041D\u0430\u0432\u0435\u0434\u0435\u043D\u0438\u0435
                                        <input type="checkbox">
                                    </label>
                                </div>
                            </div>
                        </div>
                    `);
          break;
      }
    }
  });
}
