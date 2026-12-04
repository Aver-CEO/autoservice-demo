/* ГАРАЖ 23, демо-сайт. Онлайн-запись работает без бэкенда: данные никуда не отправляются. */
(function () {
  "use strict";

  // ---------- Данные ----------
  var SERVICES = [
    { id: "to", name: "ТО и замена масла", desc: "Масло, фильтры, проверка жидкостей и ходовой по регламенту", price: 1500, duration: "~ 1 ч" },
    { id: "diag", name: "Компьютерная диагностика", desc: "Считываем ошибки всех блоков, объясняем, что срочно, а что подождёт", price: 1000, duration: "~ 40 мин" },
    { id: "align", name: "Развал-схождение", desc: "3D-стенд, распечатка параметров до и после регулировки", price: 2000, duration: "~ 1 ч" },
    { id: "susp", name: "Ремонт подвески", desc: "Стойки, рычаги, сайлентблоки, шаровые. Находим стук и устраняем", price: 2500, duration: "от 2 ч" },
    { id: "brakes", name: "Тормозная система", desc: "Колодки, диски, суппорты, замена тормозной жидкости", price: 1500, duration: "~ 1,5 ч" },
    { id: "elec", name: "Автоэлектрика", desc: "Проводка, генератор, стартер, свет, сигнализации", price: 1500, duration: "от 1 ч" },
    { id: "tires", name: "Сезонная замена шин", desc: "Снятие, монтаж, балансировка четырёх колёс", price: 2000, duration: "~ 40 мин" }
  ];

  var PROBLEM_HINTS = ["Стук в подвеске", "Горит Check Engine", "Скрип тормозов", "Плановое ТО"];

  var FIRST_HOUR = 9;
  var LAST_HOUR = 18; // последний слот 18:00, сервис работает до 19:00
  var DAYS_AHEAD = 7;
  var STEPS = 3;

  var DOW = ["вс", "пн", "вт", "ср", "чт", "пт", "сб"];
  var DOW_FULL = ["воскресенье", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота"];
  var MONTHS_SHORT = ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
  var MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];

  // ---------- Утилиты ----------
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function price(n) { return "от " + n.toLocaleString("ru-RU").replace(/\s/g, " ") + " ₽"; }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function hourLabel(h) { return pad(h) + ":00"; }
  function findService(id) {
    for (var i = 0; i < SERVICES.length; i++) if (SERVICES[i].id === id) return SERVICES[i];
    return null;
  }
  // Плавная прокрутка только если человек не просил убрать анимацию
  var reducedMotion = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  function scrollBehavior() { return reducedMotion && reducedMotion.matches ? "auto" : "smooth"; }
  function dateKey(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function dateLong(d) { return d.getDate() + " " + MONTHS[d.getMonth()] + ", " + DOW_FULL[d.getDay()]; }

  // Детерминированный «рандом»: занятые слоты одного дня не меняются при повторном открытии
  function seeded(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return function () {
      h += 0x6d2b79f5;
      var t = h;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function isSunday(d) { return d.getDay() === 0; }

  function getDates() {
    var out = [], now = new Date();
    for (var i = 0; i < DAYS_AHEAD; i++) out.push(new Date(now.getFullYear(), now.getMonth(), now.getDate() + i));
    return out;
  }

  function getSlots(date) {
    var rnd = seeded("garage23|" + dateKey(date));
    var now = new Date();
    var isToday = dateKey(now) === dateKey(date);
    var slots = [];
    for (var h = FIRST_HOUR; h <= LAST_HOUR; h++) {
      var busy = rnd() < 0.4;
      var past = isToday && h <= now.getHours();
      slots.push({ hour: h, free: !busy && !past && !isSunday(date) });
    }
    return slots;
  }
  function hasFreeSlots(date) { return getSlots(date).some(function (s) { return s.free; }); }

  // ---------- Услуги ----------
  function renderServices() {
    $("#servicesList").innerHTML = SERVICES.map(function (s, i) {
      return '<li class="service">' +
        '<span class="service__num">' + pad(i + 1) + '</span>' +
        '<h3 class="service__name">' + esc(s.name) + '</h3>' +
        '<p class="service__desc">' + esc(s.desc) + '</p>' +
        '<span class="service__time">' + esc(s.duration) + '</span>' +
        '<span class="service__price">' + price(s.price) + '</span>' +
        '<a href="#booking" class="btn btn--ghost service__book" data-book-service="' + s.id + '" aria-label="Записаться: ' + esc(s.name) + '">Записаться</a>' +
      '</li>';
    }).join("");
  }

  // ---------- Онлайн-запись: услуга, время, контакты ----------
  function emptyState() {
    return { step: 1, service: null, date: null, hour: null, name: "", phone: "", car: "", problem: "", consent: false, done: false };
  }
  var state = emptyState();

  var app = $("#bookingApp");
  var panel = $("#bookingPanel");
  var summary = $("#bookingSummary");
  var stepper = $("#stepper");

  function isComplete(step) {
    if (step === 1) return !!state.service;
    if (step === 2) return !!state.date && state.hour !== null;
    return false;
  }
  function firstIncomplete() {
    for (var i = 1; i <= STEPS; i++) if (!isComplete(i)) return i;
    return STEPS;
  }
  function canOpen(step) {
    for (var i = 1; i < step; i++) if (!isComplete(i)) return false;
    return true;
  }

  function chips() {
    var parts = [];
    var s = findService(state.service);
    if (s && state.step !== 1) parts.push(s.name);
    if (isComplete(2) && state.step === 3) parts.push(state.date.getDate() + " " + MONTHS[state.date.getMonth()] + ", " + hourLabel(state.hour));
    if (!parts.length) return "";
    return '<div class="chosen">' + parts.map(function (p) { return '<span class="chip">' + esc(p) + "</span>"; }).join("") + "</div>";
  }

  function head(n, title, hint) {
    return chips() +
      '<p class="panel__step">Шаг ' + n + " из " + STEPS + "</p>" +
      '<h3 class="panel__title">' + title + "</h3>" +
      (hint ? '<p class="panel__hint">' + hint + "</p>" : "");
  }

  function backButton() {
    return '<button type="button" class="btn btn--ghost" data-action="back">Назад</button>';
  }

  function renderStep1() {
    return head(1, "Выберите услугу", "Цена «от»: итог согласуем после осмотра, до начала работ.") +
      '<div class="options">' + SERVICES.map(function (s) {
        var sel = state.service === s.id;
        return '<button type="button" class="option' + (sel ? " is-selected" : "") + '" data-pick-service="' + s.id + '" aria-pressed="' + sel + '">' +
          '<span class="option__main"><span class="option__title">' + esc(s.name) + '</span><span class="option__sub">' + esc(s.duration) + "</span></span>" +
          '<span class="option__price">' + price(s.price) + "</span></button>";
      }).join("") + "</div>";
  }

  function renderStep2() {
    var today = dateKey(new Date());
    var dates = '<div class="dates">' + getDates().map(function (d) {
      var key = dateKey(d);
      var free = hasFreeSlots(d);
      var selected = state.date && dateKey(state.date) === key;
      var dow = key === today ? "сегодня" : DOW[d.getDay()];
      return '<button type="button" class="date' + (selected ? " is-selected" : "") + '" data-pick-date="' + key + '"' + (free ? "" : " disabled") + ' aria-pressed="' + !!selected + '"' +
        ' aria-label="' + dateLong(d) + (free ? "" : ", нет свободного времени") + '">' +
        '<span class="date__dow">' + dow + '</span><span class="date__day">' + d.getDate() + '</span><span class="date__month">' + MONTHS_SHORT[d.getMonth()] + "</span></button>";
    }).join("") + "</div>";

    var times;
    if (!state.date) {
      times = '<p class="slots-empty">Выберите дату</p>';
    } else {
      times = '<p class="slots-day">' + esc(dateLong(state.date)) + "</p>" +
        '<div class="slots">' + getSlots(state.date).map(function (s) {
          return '<button type="button" class="slot' + (state.hour === s.hour ? " is-selected" : "") + '" data-pick-hour="' + s.hour + '"' +
            (s.free ? "" : ' disabled aria-label="' + hourLabel(s.hour) + ', занято"') + ">" + hourLabel(s.hour) + "</button>";
        }).join("") + "</div>" +
        '<div class="legend"><span><i class="free"></i>свободно</span><span><i class="busy"></i>занято</span></div>';
    }

    return head(2, "Выберите время", "Ближайшие 7 дней. Воскресенье выходной.") +
      dates + '<div class="times" id="times">' + times + "</div>" +
      '<div class="panel__nav">' + backButton() + "</div>";
  }

  function renderStep3() {
    return head(3, "Ваши контакты", "Мастер позвонит, только если нужно уточнить детали.") +
      '<form class="form" id="contactForm" novalidate>' +
        '<div class="field" id="fieldName"><label for="inpName">Имя</label>' +
          '<input id="inpName" name="name" type="text" autocomplete="given-name" placeholder="Как к вам обращаться" value="' + esc(state.name) + '" maxlength="40" required>' +
          '<p class="field__error">Введите имя</p></div>' +
        '<div class="field" id="fieldPhone"><label for="inpPhone">Телефон</label>' +
          '<input id="inpPhone" name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="+7 (___) ___-__-__" value="' + esc(state.phone) + '" required>' +
          '<p class="field__error">Введите номер полностью: 10 цифр после +7 или 8</p></div>' +
        '<div class="field"><label for="inpCar">Автомобиль <span class="field__opt">необязательно</span></label>' +
          '<input id="inpCar" name="car" type="text" autocomplete="off" placeholder="Например, Kia Rio 2017" value="' + esc(state.car) + '" maxlength="60"></div>' +
        '<div class="field"><label for="inpProblem">Что беспокоит <span class="field__opt">необязательно</span></label>' +
          '<textarea id="inpProblem" name="problem" rows="3" maxlength="400" placeholder="Например: стук спереди справа на кочках">' + esc(state.problem) + "</textarea>" +
          '<div class="hints">' + PROBLEM_HINTS.map(function (h) {
            return '<button type="button" class="hint" data-hint="' + esc(h) + '">' + esc(h) + "</button>";
          }).join("") + "</div></div>" +
        '<div class="field consent" id="fieldConsent">' +
          '<label class="check">' +
            '<input type="checkbox" class="check__input" id="inpConsent" name="consent" aria-describedby="consentError"' + (state.consent ? " checked" : "") + ">" +
            '<span class="check__box" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>' +
            '<span class="check__text">Даю <a href="consent.html" target="_blank" rel="noopener">согласие на обработку персональных данных</a> и принимаю <a href="privacy.html" target="_blank" rel="noopener">политику конфиденциальности</a></span>' +
          "</label>" +
          '<p class="field__error" id="consentError">Нужно согласие на обработку данных</p></div>' +
        '<p class="form__note">Демо-сайт: данные никуда не отправляются и не сохраняются.</p>' +
        '<div class="panel__nav">' + backButton() +
        '<button type="submit" class="btn btn--primary">Записаться</button></div>' +
      "</form>";
  }

  function summaryList() {
    var s = findService(state.service);
    var car = state.car.trim(), problem = state.problem.trim();
    // Цифры (время, длительность, телефон) моноширинным, слова обычным шрифтом
    function row(label, value, num) {
      var cls = value ? (num ? "is-num" : "") : "is-empty";
      return "<div><dt>" + label + "</dt><dd" + (cls ? ' class="' + cls + '"' : "") + ">" + (value ? esc(value) : "не выбрано") + "</dd></div>";
    }
    return '<dl class="summary__list">' +
      row("Услуга", s ? s.name : "") +
      (s ? row("Длительность", s.duration, true) : "") +
      row("Дата", state.date ? dateLong(state.date) : "") +
      row("Время", state.hour !== null ? hourLabel(state.hour) : "", true) +
      (car ? row("Авто", car) : "") +
      (problem ? row("Проблема", problem) : "") +
      (state.done ? row("Имя", state.name) + row("Телефон", state.phone, true) : "") +
      "</dl>" +
      '<div class="summary__total"><span>Итого</span><strong' + (s ? "" : ' class="is-empty"') + ">" + (s ? price(s.price) : "не выбрано") + "</strong></div>";
  }

  // Номер записи: один и тот же для одной даты и часа
  function bookingNumber() {
    var n = Math.floor(seeded("garage23|no|" + dateKey(state.date) + "|" + state.hour)() * 10000);
    return "23-" + ("000" + n).slice(-4);
  }

  function renderDone() {
    return '<div class="success">' +
      '<p class="success__no">Запись № <span class="mono">' + bookingNumber() + "</span></p>" +
      '<h3 class="success__title">Вы записаны</h3>' +
      '<p class="success__text">' + esc(state.name) + ", ждём вас в ГАРАЖ 23. Бокс подготовим к вашему приезду.</p>" +
      '<div class="ticket">' + summaryList() + "</div>" +
      '<aside class="pitch">' +
        '<p class="pitch__text">Так к вам будут записываться клиенты. Без звонков в разгар работы.</p>' +
        '<p class="pitch__text pitch__text--strong">Хотите такой сайт для своего автосервиса? Сделаю за 3-4 дня.</p>' +
        '<a class="btn btn--primary pitch__btn" href="https://t.me/avmapa" target="_blank" rel="noopener">Написать Максиму в Telegram</a>' +
      "</aside>" +
      '<button type="button" class="btn btn--ghost" data-action="restart">Новая запись</button>' +
      '<p class="success__demo">Это демо: запись никуда не отправлена.</p>' +
    "</div>";
  }

  function renderSummary() {
    summary.innerHTML = '<p class="summary__title">Заказ-наряд</p>' + summaryList();
  }

  function renderStepper() {
    $all("li", stepper).forEach(function (li) {
      var n = Number(li.getAttribute("data-step"));
      var btn = $("button", li);
      li.classList.toggle("is-active", !state.done && n === state.step);
      li.classList.toggle("is-done", n !== state.step && isComplete(n));
      btn.disabled = !canOpen(n);
      if (n === state.step) btn.setAttribute("aria-current", "step"); else btn.removeAttribute("aria-current");
    });
  }

  function render(opts) {
    opts = opts || {};
    app.classList.toggle("is-done", state.done);
    stepper.classList.toggle("is-hidden", state.done);
    renderStepper();
    panel.innerHTML = state.done ? renderDone() : [null, renderStep1, renderStep2, renderStep3][state.step]();
    renderSummary();
    if (!state.done && state.step === 3) bindForm();
    if (opts.focus) focusPanel();
  }

  function focusPanel() {
    var top = app.getBoundingClientRect().top;
    var headerH = $("#header").offsetHeight;
    if (top < headerH || top > window.innerHeight * 0.6) {
      window.scrollTo({ top: window.pageYOffset + top - headerH - 12, behavior: scrollBehavior() });
    }
    panel.focus({ preventScroll: true });
  }

  function goTo(step) {
    if (step < 1 || step > STEPS || !canOpen(step)) return;
    state.step = step;
    render({ focus: true });
  }

  // Короткая пауза, чтобы было видно выбранный вариант, затем следующий шаг
  function advanceTo(step) {
    render();
    setTimeout(function () { goTo(step); }, 180);
  }

  panel.addEventListener("click", function (e) {
    var t = e.target.closest("button");
    if (!t || t.disabled) return;

    if (t.hasAttribute("data-pick-service")) {
      state.service = t.getAttribute("data-pick-service");
      advanceTo(2);
    } else if (t.hasAttribute("data-pick-date")) {
      var key = t.getAttribute("data-pick-date");
      if (!state.date || dateKey(state.date) !== key) state.hour = null;
      state.date = getDates().filter(function (d) { return dateKey(d) === key; })[0];
      render();
      // На телефоне слоты оказываются под датами: подтягиваем их в зону видимости
      var times = $("#times");
      var r = times.getBoundingClientRect();
      if (r.bottom > window.innerHeight) {
        window.scrollTo({ top: window.pageYOffset + r.bottom - window.innerHeight + 24, behavior: scrollBehavior() });
      }
    } else if (t.hasAttribute("data-pick-hour")) {
      state.hour = Number(t.getAttribute("data-pick-hour"));
      advanceTo(3);
    } else if (t.hasAttribute("data-hint")) {
      var ta = $("#inpProblem");
      var h = t.getAttribute("data-hint");
      ta.value = ta.value.trim() ? ta.value.trim() + ", " + h.toLowerCase() : h;
      ta.dispatchEvent(new Event("input", { bubbles: true }));
      ta.focus();
    } else if (t.getAttribute("data-action") === "back") {
      saveForm();
      goTo(state.step - 1);
    } else if (t.getAttribute("data-action") === "restart") {
      state = emptyState();
      render({ focus: true });
    }
  });

  stepper.addEventListener("click", function (e) {
    var li = e.target.closest("li");
    if (!li || $("button", li).disabled) return;
    saveForm();
    goTo(Number(li.getAttribute("data-step")));
  });

  // ---------- Форма контактов ----------
  function formatPhone(d) {
    var r = "+7";
    if (d.length > 1) r += " (" + d.slice(1, 4);
    if (d.length >= 4) r += ")";
    if (d.length > 4) r += " " + d.slice(4, 7);
    if (d.length > 7) r += "-" + d.slice(7, 9);
    if (d.length > 9) r += "-" + d.slice(9, 11);
    return r;
  }
  function phoneDigits(v) { return v.replace(/\D/g, "").length; }

  // Номер всегда +7 и 10 цифр. Лишнюю 8 или 7 после «+7» убираем, только когда цифр больше 11:
  // так «+7» + «8918…» и «+7» + «+7 918…» превращаются в +7 (918), а код 861 не теряет восьмёрку.
  function normalizePhone(value) {
    var d = value.replace(/\D/g, "");
    if (d.length > 11 && d[0] === "7" && (d[1] === "8" || d[1] === "7")) d = "7" + d.slice(2);
    if (d[0] === "8") d = "7" + d.slice(1);
    else if (d.length && d[0] !== "7") d = "7" + d;
    return d.slice(0, 11);
  }

  function saveForm() {
    var n = $("#inpName"), p = $("#inpPhone"), c = $("#inpCar"), pr = $("#inpProblem");
    if (n) state.name = n.value.trim();
    if (p) state.phone = p.value;
    if (c) state.car = c.value;
    if (pr) state.problem = pr.value;
    var cb = $("#inpConsent");
    if (cb) state.consent = cb.checked;
  }

  function bindForm() {
    var form = $("#contactForm");
    var name = $("#inpName");
    var phone = $("#inpPhone");

    phone.addEventListener("focus", function () { if (!phone.value) phone.value = "+7 "; });
    phone.addEventListener("blur", function () { if (phoneDigits(phone.value) <= 1) phone.value = ""; });
    phone.addEventListener("input", function () {
      var d = normalizePhone(phone.value);
      phone.value = d.length ? formatPhone(d) : "";
      $("#fieldPhone").classList.remove("has-error");
    });
    name.addEventListener("input", function () { $("#fieldName").classList.remove("has-error"); });
    var consent = $("#inpConsent");
    consent.addEventListener("change", function () {
      state.consent = consent.checked;
      if (consent.checked) { $("#fieldConsent").classList.remove("has-error"); consent.removeAttribute("aria-invalid"); }
    });

    // Автомобиль и проблема сразу появляются в «Ваша запись»
    form.addEventListener("input", function (e) {
      if (e.target.id === "inpCar" || e.target.id === "inpProblem") { saveForm(); renderSummary(); }
    });

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      saveForm();
      var okName = state.name.length >= 2;
      var okPhone = phoneDigits(state.phone) === 11;
      var okConsent = state.consent;
      $("#fieldName").classList.toggle("has-error", !okName);
      $("#fieldPhone").classList.toggle("has-error", !okPhone);
      $("#fieldConsent").classList.toggle("has-error", !okConsent);
      if (okConsent) consent.removeAttribute("aria-invalid"); else consent.setAttribute("aria-invalid", "true");
      if (!okName) { name.focus(); return; }
      if (!okPhone) { phone.focus(); return; }
      if (!okConsent) { consent.focus(); return; }
      state.done = true;
      render({ focus: true });
    });
  }

  // ---------- Кнопки «Записаться» из других блоков ----------
  document.addEventListener("click", function (e) {
    var t = e.target.closest("[data-book-service]");
    if (!t) return;
    e.preventDefault();
    if (state.done) state = emptyState();
    state.service = t.getAttribute("data-book-service");
    state.step = Math.min(firstIncomplete(), STEPS);
    render();
    var top = app.getBoundingClientRect().top + window.pageYOffset - $("#header").offsetHeight - 12;
    window.scrollTo({ top: top, behavior: scrollBehavior() });
    panel.focus({ preventScroll: true });
    var s = findService(state.service);
    if (s) toast("Услуга выбрана: " + s.name);
  });

  // ---------- Демо-кнопки мессенджеров и телефона ----------
  $all("[data-demo], [data-demo-text]").forEach(function (a) {
    a.addEventListener("click", function (e) {
      e.preventDefault();
      toast(a.getAttribute("data-demo-text") || "Демо: здесь будет ссылка на " + a.getAttribute("data-demo"));
    });
  });

  // ---------- Карта по нажатию ----------
  var mapLoad = $("#mapLoad");
  if (mapLoad) {
    mapLoad.addEventListener("click", function () {
      var frame = document.createElement("iframe");
      frame.src = mapLoad.getAttribute("data-src");
      frame.title = "Карта";
      frame.loading = "lazy";
      frame.width = "100%";
      frame.height = "100%";
      frame.setAttribute("allowfullscreen", "");
      $("#map").replaceChild(frame, mapLoad);
      frame.focus();
    });
  }

  var toastEl = $("#toast"), toastTimer;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove("is-visible"); }, 2600);
  }

  // ---------- Плавающая кнопка: прячем на первом экране и у блока записи ----------
  var sticky = $("#stickyCta");
  if ("IntersectionObserver" in window) {
    var visible = new Set();
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) visible.add(en.target); else visible.delete(en.target);
      });
      sticky.classList.toggle("is-hidden", visible.size > 0);
    }, { threshold: 0.02 });
    io.observe($("#hero"));
    io.observe($("#booking"));
  } else {
    sticky.classList.remove("is-hidden");
  }

  // ---------- Старт ----------
  renderServices();
  render();
})();
