/* ГАРАЖ 23 — демо-сайт. Онлайн-запись работает без бэкенда: данные никуда не отправляются. */
(function () {
  "use strict";

  // ---------- Данные ----------
  var SERVICES = [
    { id: "to", name: "ТО и замена масла", desc: "Масло, фильтры, проверка жидкостей и ходовой по регламенту", price: 1500, duration: "≈ 1 ч" },
    { id: "diag", name: "Компьютерная диагностика", desc: "Считываем ошибки всех блоков, объясняем, что срочно, а что подождёт", price: 1000, duration: "≈ 40 мин" },
    { id: "align", name: "Развал-схождение", desc: "3D-стенд, распечатка параметров до и после регулировки", price: 2000, duration: "≈ 1 ч" },
    { id: "susp", name: "Ремонт подвески", desc: "Стойки, рычаги, сайлентблоки, шаровые — находим стук и устраняем", price: 2500, duration: "от 2 ч" },
    { id: "brakes", name: "Тормозная система", desc: "Колодки, диски, суппорты, замена тормозной жидкости", price: 1500, duration: "≈ 1,5 ч" },
    { id: "elec", name: "Автоэлектрика", desc: "Проводка, генератор, стартер, свет, сигнализации", price: 1500, duration: "от 1 ч" },
    { id: "tires", name: "Сезонная замена шин", desc: "Снятие, монтаж, балансировка четырёх колёс", price: 2000, duration: "≈ 40 мин" }
  ];

  var BRANDS = ["Lada", "Kia", "Hyundai", "Toyota", "Volkswagen", "Renault", "Skoda", "Nissan", "Chevrolet", "Mitsubishi",
    "Ford", "Mazda", "Haval", "Chery", "Geely", "Lexus", "BMW", "Mercedes-Benz", "Audi", "Другая марка"];

  var FIRST_HOUR = 9;
  var LAST_HOUR = 18; // последний слот 18:00, сервис работает до 19:00
  var DAYS_AHEAD = 7;
  var STEPS = 6;

  var DOW = ["вс", "пн", "вт", "ср", "чт", "пт", "сб"];
  var DOW_FULL = ["воскресенье", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота"];
  var MONTHS_SHORT = ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
  var MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];

  var CLOCK_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';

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
  function dateKey(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function dateLong(d) { return d.getDate() + " " + MONTHS[d.getMonth()] + ", " + DOW_FULL[d.getDay()]; }
  function carLabel() {
    if (!state.brand) return "";
    return (state.brand + (state.model ? " " + state.model : "") + (state.year ? ", " + state.year : "")).trim();
  }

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
        '<div class="service__meta">' +
          '<span class="service__price">' + price(s.price) + '</span>' +
          '<span class="duration">' + CLOCK_ICON + esc(s.duration) + '</span>' +
        '</div>' +
        '<a href="#booking" class="btn btn--ghost btn--block" data-book-service="' + s.id + '">Записаться</a>' +
      '</li>';
    }).join("");
  }

  // ---------- Онлайн-запись ----------
  function emptyState() {
    return { step: 1, service: null, brand: "", model: "", year: "", problem: "", problemSeen: false, date: null, hour: null, name: "", phone: "", done: false };
  }
  var state = emptyState();

  var app = $("#bookingApp");
  var panel = $("#bookingPanel");
  var summary = $("#bookingSummary");
  var stepper = $("#stepper");

  function isComplete(step) {
    switch (step) {
      case 1: return !!state.service;
      case 2: return !!(state.brand && state.model.trim().length >= 1 && state.year);
      case 3: return state.problemSeen; // шаг необязательный, но его нужно пройти
      case 4: return !!state.date;
      case 5: return state.hour !== null;
      case 6: return false;
    }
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
    if (isComplete(2) && state.step !== 2) parts.push(carLabel());
    if (state.date && state.step > 4) parts.push(state.date.getDate() + " " + MONTHS[state.date.getMonth()]);
    if (state.hour !== null && state.step > 5) parts.push(hourLabel(state.hour));
    if (!parts.length) return "";
    return '<div class="chosen">' + parts.map(function (p) { return '<span class="chip">' + esc(p) + "</span>"; }).join("") + "</div>";
  }

  function head(n, title, hint) {
    return chips() +
      '<p class="panel__step">Шаг ' + n + ' из ' + STEPS + '</p>' +
      '<h3 class="panel__title">' + title + '</h3>' +
      (hint ? '<p class="panel__hint">' + hint + '</p>' : "");
  }

  function navButtons(nextLabel, nextEnabled) {
    var back = state.step > 1 ? '<button type="button" class="btn btn--ghost" data-action="back">Назад</button>' : "";
    return '<div class="panel__nav">' + back +
      '<button type="button" class="btn btn--primary" data-action="next"' + (nextEnabled ? "" : " disabled") + ">" + nextLabel + "</button></div>";
  }

  function renderStep1() {
    return head(1, "Выберите услугу", "Цена «от» — итог согласуем после осмотра, до начала работ.") +
      '<div class="options">' + SERVICES.map(function (s) {
        var sel = state.service === s.id;
        return '<button type="button" class="option' + (sel ? " is-selected" : "") + '" data-pick-service="' + s.id + '" aria-pressed="' + sel + '">' +
          '<span class="option__main"><span class="option__title">' + esc(s.name) + '</span><span class="option__sub">' + esc(s.duration) + "</span></span>" +
          '<span class="option__price">' + price(s.price) + "</span></button>";
      }).join("") + "</div>" +
      navButtons("Далее", isComplete(1));
  }

  function renderStep2() {
    var thisYear = new Date().getFullYear();
    var years = [];
    for (var y = thisYear; y >= 1995; y--) years.push(String(y));
    years.push("старше 1995");
    return head(2, "Ваш автомобиль", "Чтобы заранее подготовить запчасти и бокс.") +
      '<div class="form form--car">' +
        '<div class="field"><label for="selBrand">Марка</label>' +
          '<div class="select"><select id="selBrand"><option value="">Выберите марку</option>' +
          BRANDS.map(function (b) { return '<option' + (state.brand === b ? " selected" : "") + ">" + esc(b) + "</option>"; }).join("") +
          "</select></div></div>" +
        '<div class="field"><label for="inpModel">Модель</label>' +
          '<input id="inpModel" type="text" placeholder="Например, Vesta или Rio" maxlength="40" autocomplete="off" value="' + esc(state.model) + '"></div>' +
        '<div class="field"><label for="selYear">Год выпуска</label>' +
          '<div class="select"><select id="selYear"><option value="">Год</option>' +
          years.map(function (y) { return '<option' + (state.year === y ? " selected" : "") + ">" + y + "</option>"; }).join("") +
          "</select></div></div>" +
      "</div>" +
      navButtons("Далее", isComplete(2));
  }

  function renderStep3() {
    return head(3, "Что беспокоит?", "Необязательно. Пара слов поможет мастеру подготовиться.") +
      '<div class="form">' +
        '<div class="field"><label for="inpProblem">Описание проблемы</label>' +
          '<textarea id="inpProblem" rows="4" maxlength="400" placeholder="Например: стук спереди справа на кочках, горит Check Engine">' + esc(state.problem) + "</textarea></div>" +
        '<div class="hints">' + ["Стук в подвеске", "Горит Check Engine", "Скрип тормозов", "Плановое ТО"].map(function (h) {
          return '<button type="button" class="hint" data-hint="' + esc(h) + '">' + esc(h) + "</button>";
        }).join("") + "</div>" +
      "</div>" +
      navButtons(state.problem.trim() ? "Далее" : "Пропустить", true);
  }

  function renderStep4() {
    var today = dateKey(new Date());
    return head(4, "Выберите дату", "Ближайшие 7 дней. Воскресенье — выходной.") +
      '<div class="dates">' + getDates().map(function (d) {
        var key = dateKey(d);
        var free = hasFreeSlots(d);
        var selected = state.date && dateKey(state.date) === key;
        var dow = key === today ? "сегодня" : DOW[d.getDay()];
        return '<button type="button" class="date' + (selected ? " is-selected" : "") + '" data-pick-date="' + key + '"' + (free ? "" : " disabled") + ' aria-pressed="' + !!selected + '"' +
          ' aria-label="' + dateLong(d) + (free ? "" : ", нет свободного времени") + '">' +
          '<span class="date__dow">' + dow + '</span><span class="date__day">' + d.getDate() + '</span><span class="date__month">' + MONTHS_SHORT[d.getMonth()] + "</span></button>";
      }).join("") + "</div>" +
      navButtons("Далее", isComplete(4));
  }

  function renderStep5() {
    var slots = getSlots(state.date);
    return head(5, "Выберите время", esc(dateLong(state.date))) +
      '<div class="slots">' + slots.map(function (s) {
        return '<button type="button" class="slot' + (state.hour === s.hour ? " is-selected" : "") + '" data-pick-hour="' + s.hour + '"' +
          (s.free ? "" : ' disabled aria-label="' + hourLabel(s.hour) + ', занято"') + ">" + hourLabel(s.hour) + "</button>";
      }).join("") + "</div>" +
      '<div class="legend"><span><i class="free"></i>свободно</span><span><i class="busy"></i>занято</span></div>' +
      navButtons("Далее", isComplete(5));
  }

  function renderStep6() {
    return head(6, "Ваши контакты", "Мастер позвонит, только если нужно уточнить детали.") +
      '<form class="form" id="contactForm" novalidate>' +
        '<div class="field" id="fieldName"><label for="inpName">Имя</label>' +
          '<input id="inpName" name="name" type="text" autocomplete="given-name" placeholder="Как к вам обращаться" value="' + esc(state.name) + '" maxlength="40">' +
          '<p class="field__error">Введите имя</p></div>' +
        '<div class="field" id="fieldPhone"><label for="inpPhone">Телефон</label>' +
          '<input id="inpPhone" name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="+7 (___) ___-__-__" value="' + esc(state.phone) + '">' +
          '<p class="field__error">Введите номер полностью: 10 цифр после +7 или 8</p></div>' +
        '<p class="form__note">Демо-сайт: данные никуда не отправляются и не сохраняются.</p>' +
        '<div class="panel__nav"><button type="button" class="btn btn--ghost" data-action="back">Назад</button>' +
        '<button type="submit" class="btn btn--primary">Записаться</button></div>' +
      "</form>";
  }

  function summaryList() {
    var s = findService(state.service);
    function row(label, value) {
      return "<div><dt>" + label + "</dt><dd" + (value ? "" : ' class="is-empty"') + ">" + (value ? esc(value) : "не выбрано") + "</dd></div>";
    }
    return '<dl class="summary__list">' +
      row("Услуга", s ? s.name + " · " + s.duration : "") +
      row("Авто", isComplete(2) ? carLabel() : "") +
      (state.problem.trim() ? row("Проблема", state.problem.trim()) : "") +
      row("Дата", state.date ? dateLong(state.date) : "") +
      row("Время", state.hour !== null ? hourLabel(state.hour) : "") +
      (state.done ? row("Имя", state.name) + row("Телефон", state.phone) : "") +
      "</dl>" +
      '<div class="summary__total"><span>Стоимость</span><strong>' + (s ? price(s.price) : "—") + "</strong></div>";
  }

  function renderDone() {
    return '<div class="success">' +
      '<div class="success__icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div>' +
      '<h3 class="success__title">Вы записаны!</h3>' +
      '<p class="success__text">' + esc(state.name) + ", ждём вас в ГАРАЖ 23. Бокс подготовим к вашему приезду.</p>" +
      '<div class="ticket">' + summaryList() + "</div>" +
      '<aside class="pitch">' +
        '<p class="pitch__text">Так ваши клиенты будут записываться к вам — без звонков в разгар работы.</p>' +
        '<p class="pitch__text pitch__text--strong">Хотите такой сайт для своего автосервиса? Сделаю за 3-4 дня.</p>' +
        '<a class="btn btn--primary pitch__btn" href="https://t.me/avmapa" target="_blank" rel="noopener">Написать Максиму в Telegram</a>' +
      "</aside>" +
      '<button type="button" class="btn btn--ghost" data-action="restart">Новая запись</button>' +
      '<p class="success__demo">Это демо: запись никуда не отправлена.</p>' +
    "</div>";
  }

  function render(opts) {
    opts = opts || {};
    app.classList.toggle("is-done", state.done);
    stepper.classList.toggle("is-hidden", state.done);

    $all("li", stepper).forEach(function (li) {
      var n = Number(li.getAttribute("data-step"));
      var btn = $("button", li);
      li.classList.toggle("is-active", !state.done && n === state.step);
      li.classList.toggle("is-done", n !== state.step && isComplete(n));
      btn.disabled = !canOpen(n);
      if (n === state.step) btn.setAttribute("aria-current", "step"); else btn.removeAttribute("aria-current");
    });

    panel.innerHTML = state.done ? renderDone() : [null, renderStep1, renderStep2, renderStep3, renderStep4, renderStep5, renderStep6][state.step]();
    summary.innerHTML = '<p class="summary__title">Ваша запись</p>' + summaryList();

    if (!state.done) {
      if (state.step === 2) bindCar();
      if (state.step === 3) bindProblem();
      if (state.step === 6) bindForm();
    }
    if (opts.focus) focusPanel();
  }

  function refreshSide() {
    summary.innerHTML = '<p class="summary__title">Ваша запись</p>' + summaryList();
    var next = $('[data-action="next"]', panel);
    if (next) next.disabled = !isComplete(state.step) && state.step !== 3;
    $all("li", stepper).forEach(function (li) {
      var n = Number(li.getAttribute("data-step"));
      $("button", li).disabled = !canOpen(n);
      li.classList.toggle("is-done", n !== state.step && isComplete(n));
    });
  }

  function focusPanel() {
    var top = app.getBoundingClientRect().top;
    var headerH = $("#header").offsetHeight;
    if (top < headerH || top > window.innerHeight * 0.6) {
      window.scrollTo({ top: window.pageYOffset + top - headerH - 12, behavior: "smooth" });
    }
    panel.focus({ preventScroll: true });
  }

  function goTo(step) {
    if (step < 1 || step > STEPS || !canOpen(step)) return;
    state.step = step;
    render({ focus: true });
  }

  function advanceAfterPick() {
    render();
    setTimeout(function () { goTo(Math.min(firstIncomplete(), STEPS)); }, 180);
  }

  panel.addEventListener("click", function (e) {
    var t = e.target.closest("button");
    if (!t || t.disabled) return;

    if (t.hasAttribute("data-pick-service")) {
      state.service = t.getAttribute("data-pick-service");
      advanceAfterPick();
    } else if (t.hasAttribute("data-pick-date")) {
      var key = t.getAttribute("data-pick-date");
      var picked = getDates().filter(function (d) { return dateKey(d) === key; })[0];
      if (!state.date || dateKey(state.date) !== key) state.hour = null;
      state.date = picked;
      advanceAfterPick();
    } else if (t.hasAttribute("data-pick-hour")) {
      state.hour = Number(t.getAttribute("data-pick-hour"));
      advanceAfterPick();
    } else if (t.hasAttribute("data-hint")) {
      var ta = $("#inpProblem");
      var h = t.getAttribute("data-hint");
      ta.value = ta.value.trim() ? ta.value.trim() + ", " + h.toLowerCase() : h;
      ta.dispatchEvent(new Event("input"));
      ta.focus();
    } else if (t.getAttribute("data-action") === "next") {
      saveForm();
      if (state.step === 3) state.problemSeen = true;
      goTo(state.step + 1);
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
    if (!li) return;
    saveForm();
    goTo(Number(li.getAttribute("data-step")));
  });

  function bindCar() {
    var b = $("#selBrand"), m = $("#inpModel"), y = $("#selYear");
    function sync() { state.brand = b.value; state.model = m.value.trim(); state.year = y.value; refreshSide(); }
    b.addEventListener("change", function () { sync(); if (b.value && !m.value) m.focus(); });
    m.addEventListener("input", sync);
    y.addEventListener("change", sync);
    m.addEventListener("keydown", function (e) { if (e.key === "Enter" && isComplete(2)) goTo(3); });
  }

  function bindProblem() {
    var ta = $("#inpProblem");
    ta.addEventListener("input", function () {
      state.problem = ta.value;
      var next = $('[data-action="next"]', panel);
      if (next) next.textContent = ta.value.trim() ? "Далее" : "Пропустить";
      refreshSide();
    });
  }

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

  function saveForm() {
    var n = $("#inpName"), p = $("#inpPhone");
    if (n) state.name = n.value.trim();
    if (p) state.phone = p.value;
  }

  function bindForm() {
    var form = $("#contactForm");
    var name = $("#inpName");
    var phone = $("#inpPhone");

    phone.addEventListener("focus", function () { if (!phone.value) phone.value = "+7 "; });
    phone.addEventListener("blur", function () { if (phoneDigits(phone.value) <= 1) phone.value = ""; });
    var prev = phoneDigits(phone.value);
    phone.addEventListener("input", function () {
      var d = phone.value.replace(/\D/g, "");
      // Набор с «8…» или «+7…»: первую 8/7 считаем кодом страны
      if (prev <= 1 && d.length >= 2 && d[0] === "7" && (d[1] === "8" || d[1] === "7")) d = "7" + d.slice(2);
      else if (d.length > 11 && d[0] === "7" && (d[1] === "8" || d[1] === "7")) d = "7" + d.slice(2);
      if (d[0] === "8") d = "7" + d.slice(1);
      else if (d.length && d[0] !== "7") d = "7" + d;
      d = d.slice(0, 11);
      phone.value = d.length ? formatPhone(d) : "";
      prev = phoneDigits(phone.value);
      $("#fieldPhone").classList.remove("has-error");
    });
    name.addEventListener("input", function () { $("#fieldName").classList.remove("has-error"); });

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      saveForm();
      var okName = state.name.length >= 2;
      var okPhone = phoneDigits(state.phone) === 11;
      $("#fieldName").classList.toggle("has-error", !okName);
      $("#fieldPhone").classList.toggle("has-error", !okPhone);
      if (!okName) { name.focus(); return; }
      if (!okPhone) { phone.focus(); return; }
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
    window.scrollTo({ top: top, behavior: "smooth" });
    panel.focus({ preventScroll: true });
    var s = findService(state.service);
    if (s) toast("Услуга выбрана: " + s.name);
  });

  // ---------- Демо-кнопки мессенджеров ----------
  $all("[data-demo]").forEach(function (a) {
    a.addEventListener("click", function (e) {
      e.preventDefault();
      toast("Демо: здесь будет ссылка на " + a.getAttribute("data-demo"));
    });
  });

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
