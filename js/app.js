/*
 * Pet Life: the screens. Plain JavaScript, no build step, no libraries.
 *
 * Tabs: Today (meals, doses and routines due today, and what's coming up), Pets (each pet's details, feeding,
 * medicines, vet visits and vaccines, weight and routines), Questions (an offline library of everyday pet-care
 * answers with links to their sources, is it safe, and when to call the vet), More (reminders, pet sitter sheet,
 * household, backup, look, learn).
 * Everything lives on the phone in localStorage. The only network call is Report a bug on More
 * (js/victis-report-bug.js), only when the person taps Send. Links (sources, videos) open in the phone's own browser
 * only when tapped.
 */
(function () {
  "use strict";
  var PL = window.PetLife, U = PL.util, C = PL.care, SF = PL.safety, SH = PL.sheets;
  var APP = "Pet Life";
  var VERSION = "1.1.0";
  var store = PL.store.createStore("victis-pet-life");
  var e = U.esc;

  var ui = { tab: "today", petId: null, section: "overview", sheet: null, flash: null, busy: {}, safeQ: "", safeKind: "", signsKind: "", libQ: "", libKind: null, libTopic: "", libOpen: null, recordsOpen: {} };

  function data() { return store.data; }
  function S() { return store.data.settings; }
  function today() { return U.ymd(); }
  function c24() { return !!S().clock24; }
  function units() { return S().units === "kg" ? "kg" : "lb"; }
  function me() { return typeof S().me === "string" ? S().me : ""; }

  var saveTimer = null;
  function save() {
    if (!store.save()) toast("Couldn't save on this phone. Is its storage full?");
    clearTimeout(saveTimer);
    saveTimer = setTimeout(syncReminders, 600);
  }

  // ---- Look: light or dark, and text size ---------------------------------------------------------------------
  var THEMES = [{ id: "auto", label: "Follow my phone" }, { id: "dark", label: "Dark" }, { id: "light", label: "Light" }];
  var SIZES = [{ id: "normal", label: "Normal", aria: "Normal text" }, { id: "large", label: "Large", aria: "Large text" }, { id: "xl", label: "Extra large", aria: "Extra large text" }];
  function applyLook() {
    var s = S(), root = document.documentElement;
    var theme = s.theme || "dark", size = s.textSize || "normal";
    root.setAttribute("data-theme", theme);
    root.setAttribute("data-size", size);
    var light = theme === "light" || (theme === "auto" && window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", light ? "#f6f8fb" : "#0b0d12");
  }
  function chips(group, list, current, attr) {
    return '<div class="chips" role="group" aria-label="' + e(group) + '">' + list.map(function (c) {
      var on = c.id === current;
      return '<button type="button" class="chip' + (on ? " on" : "") + '" ' + attr + '="' + e(c.id) + '" aria-pressed="' + on + '"' + (c.aria ? ' aria-label="' + e(c.aria) + '"' : "") + ">" + (c.icon ? '<span aria-hidden="true">' + c.icon + "</span> " : "") + e(c.label) + "</button>";
    }).join("") + "</div>";
  }

  // ---- Small helpers ----------------------------------------------------------------------------------------
  var toastTimer = null, toastUndo = null;
  function toast(text, undo) {
    var t = document.getElementById("toast");
    t.innerHTML = "<span>" + e(text) + "</span>" + (undo ? '<button type="button" data-act="undo">Undo</button>' : "");
    toastUndo = undo || null;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; toastUndo = null; }, undo ? 7000 : 3200);
  }
  function native(plugin, method, args) {
    var cap = window.Capacitor;
    if (!cap || typeof cap.nativePromise !== "function" || !(cap.isNativePlatform && cap.isNativePlatform())) return null;
    try { return cap.nativePromise(plugin, method, args || {}); } catch (err) { return null; }
  }
  function isAndroid() { return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()); }
  function download(name, mime, content) {
    var blob = content instanceof Blob ? content : new Blob([content], { type: mime });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }
  function fileName(base, ext) { return String(base || "pet-life").replace(/[^A-Za-z0-9 _-]+/g, "").trim().replace(/\s+/g, "-").toLowerCase().slice(0, 40) + "-" + today() + "." + ext; }
  /** Prints a stand-alone page: Android's print screen in the app (with Save as PDF), the browser's print otherwise. */
  function printPage(html, name) {
    var p = native("VictisPrint", "print", { html: html, name: name });
    if (p) { p.catch(function () { toast("Couldn't open the print screen. Try Save as a file."); }); return; }
    var old = document.getElementById("print-frame");
    if (old) old.remove();
    var f = document.createElement("iframe");
    f.id = "print-frame";
    f.setAttribute("aria-hidden", "true");
    f.style.cssText = "position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0";
    f.onload = function () { try { f.contentWindow.focus(); f.contentWindow.print(); } catch (err) { toast("This browser can't print from here. Use Save as a file."); } };
    document.body.appendChild(f);
    f.srcdoc = html;
  }
  function copyText(text, done) {
    function fallback() {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.cssText = "position:fixed;top:-1000px;opacity:0";
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (err) { ok = false; }
      ta.remove();
      toast(ok ? done || "Copied. Paste it into a message." : "Couldn't copy on this phone.");
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { toast(done || "Copied. Paste it into a message."); }, fallback);
    } else fallback();
  }
  function flashHtml(place) {
    var f = ui.flash;
    if (!f || f.place !== place) return "";
    return '<div class="' + (f.kind === "error" ? "error" : "notice") + '" role="alert">' + e(f.text) + "</div>";
  }
  function setFlash(place, kind, text) { ui.flash = { place: place, kind: kind, text: text }; }
  function avatar(p, size) {
    var k = C.kind(p && p.kind);
    var img = p && p.photo && /^data:image\/(png|jpeg|webp);base64,/.test(p.photo) ? '<img src="' + p.photo + '" alt="">' : '<span aria-hidden="true">' + k.icon + "</span>";
    return '<span class="avatar' + (size ? " " + size : "") + '">' + img + "</span>";
  }
  function pname(p) { return p ? p.name || C.kind(p.kind).label : "Pet"; }
  function timeOf(iso) { var d = new Date(iso); return isNaN(d.getTime()) ? "" : U.fmtTime(U.hhmm(d), c24()); }
  function agoText(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    var mins = Math.round((Date.now() - d.getTime()) / 60000);
    if (mins < 1) return "just now";
    if (mins < 60) return mins + " min ago";
    var h = Math.round(mins / 60);
    if (h < 24) return U.plural(h, "hour") + " ago";
    return U.relDay(U.ymd(d), today());
  }
  function weightText(kg) { return SH.weightText(kg, units()); }
  function sorted(list, key, desc) {
    return list.slice().sort(function (a, b) { var x = String(a[key] || ""), y = String(b[key] || ""); return (x < y ? -1 : x > y ? 1 : 0) * (desc ? -1 : 1); });
  }
  function field(id) { var el = document.getElementById(id); return el ? el.value : ""; }
  function checked(id) { var el = document.getElementById(id); return !!(el && el.checked); }
  function help(topic) { return '<button type="button" class="help-link" data-act="help" data-topic="' + topic + '" aria-label="Help for this screen">? Help</button>'; }

  // ---- Reminders on the phone -------------------------------------------------------------------------------
  function syncReminders() {
    var list = C.reminders(data(), new Date(), 10, 110);
    var p = native("VictisPet", "update", { reminders: list });
    if (p) p.catch(function () { /* the next save tries again */ });
  }
  function takeAction() {
    var p = native("VictisPet", "takeAction");
    if (!p) return;
    p.then(function (r) {
      var a = r && r.action;
      if (!a) return;
      // A tap on a reminder opens Today, where the meal, dose or routine has its button.
      ui.sheet = null;
      ui.tab = "today";
      ui.petId = null;
      render();
    }).catch(function () {});
  }
  window.__petAction = takeAction;

  // ---- Today ------------------------------------------------------------------------------------------------
  function whoBar() {
    var h = data().household;
    if (!h.length) return "";
    return '<div class="who"><span class="faint">Who\'s doing it:</span>' + h.map(function (n) {
      var on = n === me();
      return '<button type="button" class="chip' + (on ? " on" : "") + '" data-act="me" data-name="' + e(n) + '" aria-pressed="' + on + '">' + e(n) + "</button>";
    }).join("") + "</div>";
  }
  function byText(by) { return by ? " by " + e(by) : ""; }

  function renderToday() {
    var d = data(), day = today(), now = new Date();
    var pets = C.active(d);
    var h = '<div class="head"><h1 tabindex="-1">Today</h1>' + help("today") + "</div><p class=\"soft\">" + e(U.fmtDate(day)) + "</p>" + flashHtml("today");
    if (!d.pets.length) {
      return h + '<div class="welcome"><ol>' +
        '<li><span class="i" aria-hidden="true">🐾</span><div><b>Add your pets</b>Name, kind, birthday, vet and microchip, all kept on this phone.</div></li>' +
        '<li><span class="i" aria-hidden="true">🥣</span><div><b>Set meals and medicines</b>Tap Fed or Given, so the whole family can see it\'s done.</div></li>' +
        '<li><span class="i" aria-hidden="true">💉</span><div><b>Keep vet visits and vaccines</b>See what\'s due, and get a reminder before it is.</div></li>' +
        '</ol><button type="button" class="btn primary big" data-act="pet-new" style="width:100%">Add your first pet</button>' +
        '<p class="faint">No account, no ads and no tracking. Nothing leaves your phone.</p></div>';
    }
    h += whoBar();
    if (!pets.length) h += '<div class="card"><p>All your pets are marked as not at home. Open one in Pets to change that.</p></div>';
    var meals = C.mealsOn(d, day, now), doses = C.dosesOn(d, day, now);
    var routines = d.routines.filter(function (r) { return r.active !== false && !(C.petById(d, r.petId) || {}).away && U.daysBetween(C.routineDue(r, day), day) >= 0; });
    var any = false;
    pets.forEach(function (p) {
      var pm = meals.filter(function (m) { return m.pet.id === p.id; });
      var pd = doses.filter(function (x) { return x.pet.id === p.id; });
      var pr = routines.filter(function (r) { return r.petId === p.id; });
      var last = C.lastFed(d, p.id);
      var rows = "";
      pm.forEach(function (m) {
        var f = m.feeding;
        var what = "<b>" + e(f.label || "Meal") + "</b><span>" + e([f.amount, f.food].filter(Boolean).join(" ")) + "</span>";
        if (m.log) rows += '<div class="item done"><span class="when">' + e(U.fmtTime(m.time, c24())) + '</span><span class="what">' + what + '<span class="done-mark">✓ Fed ' + e(timeOf(m.log.at)) + byText(m.log.by) + '</span></span><span class="acts"><button type="button" class="btn ghost" data-act="meal-undo" data-id="' + e(m.log.id) + '" aria-label="Undo fed">Undo</button></span></div>';
        else rows += '<div class="item' + (m.late ? " late" : "") + '"><span class="when">' + e(U.fmtTime(m.time, c24())) + '</span><span class="what">' + what + '</span><span class="acts"><button type="button" class="btn primary" data-act="meal-fed" data-id="' + e(f.id) + '">Fed</button></span></div>';
      });
      pd.forEach(function (x) {
        var m = x.med;
        var what = "<b>💊 " + e(C.medText(m)) + "</b><span>" + e([m.withFood ? "With food" : "", m.notes].filter(Boolean).join(". ")) + "</span>";
        if (x.log) rows += '<div class="item done"><span class="when">' + e(U.fmtTime(x.time, c24())) + '</span><span class="what">' + what + '<span class="done-mark">' + (x.log.given ? "✓ Given " + e(timeOf(x.log.at)) : "Skipped") + byText(x.log.by) + '</span></span><span class="acts"><button type="button" class="btn ghost" data-act="dose-undo" data-id="' + e(x.log.id) + '" aria-label="Undo">Undo</button></span></div>';
        else rows += '<div class="item' + (x.late ? " late" : "") + '"><span class="when">' + e(U.fmtTime(x.time, c24())) + '</span><span class="what">' + what + '</span><span class="acts"><button type="button" class="btn ghost" data-act="dose-skip" data-med="' + e(m.id) + '" data-slot="' + e(x.slot) + '">Skip</button><button type="button" class="btn primary" data-act="dose-give" data-med="' + e(m.id) + '" data-slot="' + e(x.slot) + '">Given</button></span></div>';
      });
      pr.forEach(function (r) {
        var due = C.routineDue(r, day), late = U.daysBetween(due, day) > 0;
        rows += '<div class="item' + (late ? " late" : "") + '"><span class="when">' + (late ? "Late" : "Today") + '</span><span class="what"><b>🧽 ' + e(r.name || "Routine") + "</b><span>" + (late ? "Was due " + e(U.relDay(due, day)) : "Every " + e(U.plural(Math.max(1, Math.round(Number(r.everyDays) || 7)), "day"))) + '</span></span><span class="acts"><button type="button" class="btn primary" data-act="routine-done" data-id="' + e(r.id) + '">Done</button></span></div>';
      });
      if (!rows && !last) return;
      any = true;
      h += '<div class="card"><div class="spread"><button type="button" class="link" data-act="pet-open" data-id="' + e(p.id) + '" style="text-decoration:none;display:flex;gap:10px;align-items:center;padding:0">' + avatar(p, "small") + "<b>" + e(pname(p)) + "</b></button>" +
        '<button type="button" class="help-link" data-act="extra-meal" data-pet="' + e(p.id) + '">+ Treat or snack</button></div>' +
        (last ? '<p class="faint">Last fed ' + e(agoText(last.at)) + byText(last.by) + (last.extra && last.note ? " (" + e(last.note) + ")" : "") + "</p>" : "") + rows + "</div>";
    });
    if (pets.length && !any) {
      h += '<div class="card"><p>Nothing set for today yet.</p><p class="soft">Open a pet to add meal times, medicines or care routines, and they\'ll show here each day with a tap to mark them done.</p><button type="button" class="btn primary" data-act="tab" data-tab="pets">Open Pets</button></div>';
    }
    var up = C.comingUp(d, day, 30);
    if (up.length) {
      h += "<h2>Coming up</h2><div class=\"card\">" + up.map(function (u) {
        var p = C.petById(d, u.petId);
        var icon = { vaccine: "💉", visit: "🩺", "visit-past": "🩺", routine: "🧽", food: "🥣", refill: "💊", "med-end": "💊", birthday: "🎂" }[u.kind] || "•";
        var when = u.kind === "food" || u.kind === "refill" ? "" : (u.urgent ? "was due " : "") + U.relDay(u.day, day) + (u.time ? " at " + U.fmtTime(u.time, c24()) : "");
        return '<button type="button" class="up' + (u.urgent ? " urgent" : "") + '" data-act="up-open" data-kind="' + e(u.kind) + '" data-pet="' + e(u.petId) + '" data-ref="' + e(u.ref || "") + '"><span aria-hidden="true">' + icon + '</span><span class="what"><b>' + (p ? e(pname(p)) + ": " : "") + e(u.title) + "</b><span>" + e([when, u.detail].filter(Boolean).join(" · ")) + "</span></span></button>";
      }).join("") + "</div>";
    }
    if (!S().reminders.on && d.pets.length) h += '<div class="notice">Want a nudge at feeding and medicine times? <button type="button" class="link" data-act="tab" data-tab="more">Turn on reminders in More</button></div>';
    return h;
  }

  // ---- Pets -------------------------------------------------------------------------------------------------
  function petBadges(p) {
    var d = data(), day = today(), out = [];
    C.latestVaccines(d, p.id).forEach(function (v) {
      var st = C.vaccineState(v, day);
      if (st === "overdue") out.push('<span class="badge bad">' + e(v.name) + " overdue</span>");
      else if (st === "soon") out.push('<span class="badge warn">' + e(v.name) + " due " + e(U.relDay(v.due, day)) + "</span>");
    });
    var meds = d.meds.filter(function (m) { return m.petId === p.id && m.active !== false && (!U.isYmd(m.end) || U.daysBetween(day, m.end) >= 0); }).length;
    if (meds) out.push('<span class="badge">💊 ' + e(U.plural(meds, "medicine")) + "</span>");
    if (p.allergies) out.push('<span class="badge warn">Allergies</span>');
    return out.join("");
  }
  function renderPets() {
    var d = data();
    var h = '<div class="head"><h1 tabindex="-1">Pets</h1>' + help("pets") + "</div>" + flashHtml("pets");
    var home = d.pets.filter(function (p) { return !p.away; }), away = d.pets.filter(function (p) { return p.away; });
    if (!d.pets.length) h += '<p class="soft">No pets yet.</p>';
    home.forEach(function (p) {
      h += '<button type="button" class="petrow" data-act="pet-open" data-id="' + e(p.id) + '">' + avatar(p) + '<span><span class="nm">' + e(pname(p)) + '</span><span class="ln">' + e(SH.petLine(p, d)) + "</span>" + petBadges(p) + "</span></button>";
    });
    h += '<div class="row"><button type="button" class="btn primary" data-act="pet-new">+ Add a pet</button></div>';
    if (away.length) {
      h += "<h2>Not at home now</h2><p class=\"faint\">Staying elsewhere, rehomed or passed away. Their records are kept, and they're left out of Today and reminders.</p>";
      away.forEach(function (p) {
        h += '<button type="button" class="petrow" data-act="pet-open" data-id="' + e(p.id) + '">' + avatar(p) + '<span><span class="nm">' + e(pname(p)) + '</span><span class="ln">' + e(SH.petLine(p, d)) + "</span></span></button>";
      });
    }
    return h;
  }

  var SECTIONS = [
    { id: "overview", label: "About" }, { id: "feeding", label: "Feeding" }, { id: "meds", label: "Medicines" },
    { id: "health", label: "Vet & vaccines" }, { id: "weight", label: "Weight" }, { id: "routines", label: "Routines" },
  ];
  function renderPet(p) {
    var h = '<button type="button" class="back" data-act="pet-close">← All pets</button>';
    h += '<div class="pethead">' + avatar(p, "big") + '<div><h1 tabindex="-1">' + e(pname(p)) + '</h1><p class="soft" style="margin:2px 0">' + e(SH.petLine(p, data())) + "</p></div></div>";
    if (p.away) h += '<div class="notice">Marked as not at home. <button type="button" class="link" data-act="pet-home" data-id="' + e(p.id) + '">They\'re back home</button></div>';
    h += '<div class="tabs" role="tablist">' + SECTIONS.map(function (s) {
      var on = s.id === ui.section;
      return '<button type="button" role="tab" class="chip' + (on ? " on" : "") + '" aria-selected="' + on + '" data-act="section" data-id="' + s.id + '">' + e(s.label) + "</button>";
    }).join("") + "</div>" + flashHtml("pet");
    switch (ui.section) {
      case "feeding": return h + petFeeding(p);
      case "meds": return h + petMeds(p);
      case "health": return h + petHealth(p);
      case "weight": return h + petWeight(p);
      case "routines": return h + petRoutines(p);
      default: return h + petOverview(p);
    }
  }
  function infoRow(label, value, href) {
    if (!value) return "";
    return '<div class="spread" style="padding:6px 0;border-bottom:1px solid var(--line)"><span class="soft">' + e(label) + "</span><span style=\"text-align:right\">" + (href ? '<a href="' + e(href) + '">' + e(value) + "</a>" : e(value)) + "</span></div>";
  }
  function petOverview(p) {
    var k = C.kind(p.kind);
    var h = '<div class="card">' +
      infoRow("Kind", k.label) + infoRow("Breed", p.breed) + (p.birthdayApprox ? infoRow("Age", U.isYmd(p.birthday) ? "About " + U.ageText(p.birthday) : "") : infoRow("Born", U.isYmd(p.birthday) ? U.fmtDate(p.birthday) + " (" + U.ageText(p.birthday) + ")" : "")) +
      infoRow("Sex", p.sex === "f" ? "Female" : p.sex === "m" ? "Male" : "") + infoRow("Spayed or neutered", p.fixed === true ? "Yes" : p.fixed === false ? "No" : "") +
      infoRow("Color and markings", p.color) + infoRow("Microchip", p.chip) + infoRow("Insurance", p.insurance) +
      '<div class="row"><button type="button" class="btn" data-act="pet-edit" data-id="' + e(p.id) + '">Edit details</button></div></div>';
    if (p.allergies) h += '<div class="error"><b>Allergies and never give:</b> ' + e(p.allergies) + "</div>";
    if (p.notes) h += '<div class="card"><h3 style="margin-top:0">Good to know</h3><p style="white-space:pre-wrap">' + e(p.notes) + "</p></div>";
    var vet = p.vetName || p.vetPhone || p.emergencyPhone;
    h += '<div class="card"><h3 style="margin-top:0">Vet</h3>' + (vet ?
      infoRow("Vet", p.vetName) + infoRow("Phone", p.vetPhone, U.telHref(p.vetPhone)) + infoRow("Address", p.vetAddress) +
      infoRow("Emergency vet", p.emergencyName) + infoRow("Emergency phone", p.emergencyPhone, U.telHref(p.emergencyPhone)) :
      '<p class="soft">Add your vet and the nearest emergency vet, so their numbers are one tap away (and on the pet sitter sheet).</p><button type="button" class="btn" data-act="pet-edit" data-id="' + e(p.id) + '">Add vet details</button>') + "</div>";
    h += "<h2>Share and print</h2><div class=\"row stack\">" +
      '<button type="button" class="btn" data-act="sitter" data-pet="' + e(p.id) + '">🏠 Pet sitter sheet</button>' +
      '<button type="button" class="btn" data-act="record" data-pet="' + e(p.id) + '">📄 Health record</button>' +
      '<button type="button" class="btn danger" data-act="poster" data-pet="' + e(p.id) + '">📣 Lost pet poster</button></div>';
    h += "<h2>Other</h2><div class=\"row stack\">" +
      (p.away ? "" : '<button type="button" class="btn ghost" data-act="pet-away" data-id="' + e(p.id) + '">Not at home now</button>') +
      '<button type="button" class="btn danger" data-act="pet-delete" data-id="' + e(p.id) + '">Delete ' + e(pname(p)) + " and all records</button></div>";
    return h;
  }

  function petFeeding(p) {
    var d = data(), day = today();
    var meals = sorted(d.feedings.filter(function (f) { return f.petId === p.id; }), "time");
    var h = "<h2>Meal times</h2>";
    if (!meals.length) h += '<p class="soft">Add each meal with its time, so it shows on Today with a Fed button.</p>';
    meals.forEach(function (f) {
      h += '<button type="button" class="rec' + (f.active === false ? "" : " ok") + '" data-act="meal-edit" data-id="' + e(f.id) + '"><span class="t">' + e(U.fmtTime(f.time, c24())) + " · " + e(f.label || "Meal") + (f.active === false ? " (paused)" : "") + '</span><span class="x">' + e([f.amount, f.food].filter(Boolean).join(" ") || "Tap to add what and how much") + "</span></button>";
    });
    h += '<div class="row"><button type="button" class="btn primary" data-act="meal-new" data-pet="' + e(p.id) + '">+ Add a meal time</button><button type="button" class="btn" data-act="extra-meal" data-pet="' + e(p.id) + '">+ Log a treat or snack</button></div>';
    var foods = d.foods.filter(function (f) { return (f.petIds || []).indexOf(p.id) >= 0; });
    h += "<h2>Food on hand</h2>";
    if (!foods.length) h += '<p class="soft">Add the bag or box you\'re using, and Pet Life tells you when it\'s time to buy more.</p>';
    foods.forEach(function (f) { h += foodCard(f, day); });
    h += '<div class="row"><button type="button" class="btn" data-act="food-new" data-pet="' + e(p.id) + '">+ Add food on hand</button></div>';
    var log = sorted(d.fedLog.filter(function (l) { return l.petId === p.id; }), "at", true).slice(0, 14);
    if (log.length) {
      h += "<h2>Recently fed</h2><div class=\"card\"><ul class=\"plain\">" + log.map(function (l) {
        var f = C.find(d.feedings, l.feedingId);
        var dd = new Date(l.at);
        return "<li>" + e(U.relDay(U.ymd(dd), day).replace(/^./, function (c) { return c.toUpperCase(); })) + " " + e(timeOf(l.at)) + ": " + e(l.extra ? (l.note || "Treat or snack") : (f && f.label) || "Meal") + byText(l.by) + "</li>";
      }).join("") + "</ul></div>";
    }
    return h;
  }
  function foodCard(f, day) {
    var left = C.foodLeft(f, day);
    var meter = "";
    if (left) {
      var pct = Math.max(0, Math.min(100, Math.round(left.left / Number(f.size) * 100)));
      var low = left.days <= (Number(f.lowDays) >= 0 && f.lowDays !== "" && f.lowDays != null ? Number(f.lowDays) : 5);
      meter = '<span class="meter' + (low ? " low" : "") + '" style="display:block"><span style="width:' + pct + '%"></span></span><span class="x">About ' + e(String(left.left)) + " " + e(f.unit || "") + " left, " + e(left.days > 0 ? "runs out " + U.relDay(left.runsOut, day) : "used up") + "</span>";
    }
    return '<button type="button" class="rec" data-act="food-edit" data-id="' + e(f.id) + '"><span class="t">🥣 ' + e(f.name || "Food") + "</span>" + (meter || '<span class="x">Add the size and how much a day to see when it runs out.</span>') + "</button>";
  }

  function petMeds(p) {
    var d = data(), day = today();
    var meds = d.meds.filter(function (m) { return m.petId === p.id; });
    var current = meds.filter(function (m) { return m.active !== false && (!U.isYmd(m.end) || U.daysBetween(day, m.end) >= 0); });
    var past = meds.filter(function (m) { return current.indexOf(m) < 0; });
    var h = "<h2>Medicines</h2>";
    if (!current.length) h += '<p class="soft">Add a medicine, flea or worming treatment with when it\'s given. Doses show on Today with Given and Skip.</p>';
    current.forEach(function (m) {
      var next = m.how === "asneeded" ? "" : C.nextDoseDay(m, day);
      var info = [C.howText(m, c24()), typeof m.left === "number" ? m.left + " left" : "", next && next !== day ? "next " + U.relDay(next, day) : ""].filter(Boolean).join(" · ");
      h += '<div class="rec ok"><span class="t">💊 ' + e(C.medText(m)) + '</span><span class="x">' + e(info) + "</span>" +
        '<div class="row">' + (m.how === "asneeded" ? '<button type="button" class="btn primary" data-act="dose-now" data-med="' + e(m.id) + '">Gave a dose now</button>' : "") +
        '<button type="button" class="btn ghost" data-act="med-edit" data-id="' + e(m.id) + '">Edit</button><button type="button" class="btn ghost" data-act="med-history" data-id="' + e(m.id) + '">History</button></div></div>';
    });
    h += '<div class="row"><button type="button" class="btn primary" data-act="med-new" data-pet="' + e(p.id) + '">+ Add a medicine</button></div>';
    h += '<p class="faint">Pet Life keeps the schedule your vet gave you. It never suggests doses. Ask your vet before giving any medicine, and never give a human one unless they say so.</p>';
    if (past.length) {
      h += "<h2>Finished or stopped</h2>" + past.map(function (m) {
        return '<button type="button" class="rec" data-act="med-edit" data-id="' + e(m.id) + '"><span class="t">' + e(C.medText(m)) + '</span><span class="x">' + e([U.isYmd(m.start) ? "From " + U.fmtDate(m.start) : "", U.isYmd(m.end) ? "until " + U.fmtDate(m.end) : m.active === false ? "stopped" : ""].filter(Boolean).join(" ")) + "</span></button>";
      }).join("");
    }
    return h;
  }

  function petHealth(p) {
    var d = data(), day = today();
    var visits = d.visits.filter(function (v) { return v.petId === p.id; });
    var upcoming = sorted(visits.filter(function (v) { return !v.done && U.isYmd(v.day) && U.daysBetween(day, v.day) >= 0; }), "day");
    var past = sorted(visits.filter(function (v) { return upcoming.indexOf(v) < 0; }), "day", true);
    var h = "<h2>Vet visits</h2>";
    upcoming.forEach(function (v) {
      h += '<button type="button" class="rec soon" data-act="visit-edit" data-id="' + e(v.id) + '"><span class="t">🩺 ' + e(U.fmtDate(v.day)) + (v.time ? " at " + e(U.fmtTime(v.time, c24())) : "") + " · " + e(U.relDay(v.day, day)) + '</span><span class="x">' + e([v.clinic, v.reason].filter(Boolean).join(": ")) + "</span></button>";
    });
    h += '<div class="row"><button type="button" class="btn primary" data-act="visit-new" data-pet="' + e(p.id) + '">+ Add a vet visit</button></div>';
    var vac = C.latestVaccines(d, p.id);
    h += "<h2>Vaccines</h2>";
    if (!vac.length) h += '<p class="soft">Copy the vaccines from your vet\'s papers with their due dates. You\'ll see what\'s due here and on Today.</p>';
    vac.forEach(function (v) {
      var st = C.vaccineState(v, day);
      var due = U.isYmd(v.due) ? (st === "overdue" ? "Overdue since " : "Due ") + U.fmtDate(v.due) + " (" + U.relDay(v.due, day) + ")" : "No due date";
      h += '<button type="button" class="rec ' + (st === "none" ? "" : st) + '" data-act="vac-edit" data-id="' + e(v.id) + '"><span class="t">💉 ' + e(v.name || "Vaccine") + '</span><span class="x">' + e(due + (U.isYmd(v.given) ? " · last given " + U.fmtDate(v.given) : "")) + "</span></button>";
    });
    h += '<div class="row"><button type="button" class="btn" data-act="vac-new" data-pet="' + e(p.id) + '">+ Add a vaccine</button></div>';
    var older = d.vaccines.filter(function (v) { return v.petId === p.id && vac.indexOf(v) < 0; });
    if (older.length) h += '<details class="help"><summary>Earlier shots (' + older.length + ')</summary>' + sorted(older, "given", true).map(function (v) {
      return '<button type="button" class="rec" data-act="vac-edit" data-id="' + e(v.id) + '"><span class="t">' + e(v.name) + '</span><span class="x">' + e(U.isYmd(v.given) ? "Given " + U.fmtDate(v.given) : "") + "</span></button>";
    }).join("") + "</details>";
    if (past.length) {
      h += "<h2>Past visits</h2>" + past.map(function (v) {
        return '<button type="button" class="rec" data-act="visit-edit" data-id="' + e(v.id) + '"><span class="t">' + e(U.isYmd(v.day) ? U.fmtDate(v.day) : "Visit") + " · " + e(v.reason || v.clinic || "Vet visit") + '</span><span class="x">' + e([v.notes, v.cost ? "Cost " + v.cost : ""].filter(Boolean).join(" · ").slice(0, 140)) + "</span></button>";
      }).join("");
    }
    return h;
  }

  function chartSvg(points) {
    if (points.length < 2) return "";
    var W = 320, H = 140, L = 40, R = 10, T = 12, B = 24;
    var xs = points.map(function (p) { return U.parseYmd(p.day).getTime(); });
    var ys = points.map(function (p) { return U.fromKg(p.kg, units()); });
    var x0 = Math.min.apply(null, xs), x1 = Math.max.apply(null, xs), y0 = Math.min.apply(null, ys), y1 = Math.max.apply(null, ys);
    var pad = Math.max((y1 - y0) * 0.15, y1 * 0.03, 0.2);
    y0 -= pad; y1 += pad;
    if (x1 === x0) x1 = x0 + 86400000;
    function X(v) { return L + (v - x0) / (x1 - x0) * (W - L - R); }
    function Y(v) { return T + (1 - (v - y0) / (y1 - y0)) * (H - T - B); }
    var path = points.map(function (p, i) { return (i ? "L" : "M") + X(xs[i]).toFixed(1) + "," + Y(ys[i]).toFixed(1); }).join(" ");
    var dots = points.map(function (p, i) { return '<circle class="dot" cx="' + X(xs[i]).toFixed(1) + '" cy="' + Y(ys[i]).toFixed(1) + '" r="3.5"/>'; }).join("");
    var g = "";
    [y0 + (y1 - y0) * 0.15, (y0 + y1) / 2, y1 - (y1 - y0) * 0.15].forEach(function (v) {
      g += '<line class="grid" x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '"/><text x="4" y="' + (Y(v) + 4).toFixed(1) + '">' + U.round(v, v < 10 ? 1 : 0) + "</text>";
    });
    g += '<text x="' + L + '" y="' + (H - 6) + '">' + e(U.fmtDate(points[0].day)) + '</text><text x="' + (W - R) + '" y="' + (H - 6) + '" text-anchor="end">' + e(U.fmtDate(points[points.length - 1].day)) + "</text>";
    return '<svg class="chart" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Weight over time">' + g + '<path class="lineP" d="' + path + '"/>' + dots + "</svg>";
  }
  function petWeight(p) {
    var d = data(), w = C.weightsOf(d, p.id);
    var h = "<h2>Weight</h2>";
    if (!w.length) h += '<p class="soft">Weigh your pet now and then (or copy it from the vet\'s papers). A steady change you\'d miss day to day shows up here.</p>';
    else {
      var last = w[w.length - 1];
      h += '<div class="card"><p style="font-size:1.5rem;margin:0"><b>' + e(weightText(last.kg)) + '</b> <span class="faint">' + e(U.fmtDate(last.day)) + "</span></p>";
      var ch = C.weightChange(d, p.id, 90);
      if (ch) h += '<p class="soft">' + (ch.kg === 0 ? "No change" : (ch.kg > 0 ? "Up " : "Down ") + e(weightText(Math.abs(ch.kg))) + " (" + Math.abs(ch.pct) + "%)") + " since " + e(U.fmtDate(ch.from)) + ".</p>";
      if (ch && Math.abs(ch.pct) >= 10) h += '<div class="notice">That\'s a change of 10% or more. Worth mentioning to your vet.</div>';
      h += chartSvg(w.slice(-24)) + "</div>";
    }
    h += '<div class="row"><button type="button" class="btn primary" data-act="weight-new" data-pet="' + e(p.id) + '">+ Add a weight</button></div>';
    if (w.length) h += '<div class="card"><ul class="plain">' + w.slice().reverse().slice(0, 30).map(function (x) {
      return '<li class="spread"><span>' + e(U.fmtDate(x.day)) + "</span><span><b>" + e(weightText(x.kg)) + '</b> <button type="button" class="link" data-act="weight-del" data-id="' + e(x.id) + '" aria-label="Delete this weight">Delete</button></span></li>';
    }).join("") + "</ul></div>";
    return h;
  }

  function petRoutines(p) {
    var d = data(), day = today();
    var list = d.routines.filter(function (r) { return r.petId === p.id; });
    var h = "<h2>Care routines</h2>";
    if (!list.length) h += '<p class="soft">Nail trims, litter changes, tank cleaning, flea treatment: anything that comes round every so many days. Due ones show on Today with a Done button.</p>';
    sorted(list.map(function (r) { return { r: r, due: C.routineDue(r, day) }; }), "due").forEach(function (x) {
      var r = x.r, k = U.daysBetween(day, x.due);
      var cls = r.active === false ? "" : k < 0 ? "overdue" : k <= 2 ? "soon" : "ok";
      h += '<div class="rec ' + cls + '"><span class="t">🧽 ' + e(r.name || "Routine") + (r.active === false ? " (paused)" : "") + '</span><span class="x">Every ' + e(U.plural(Math.max(1, Math.round(Number(r.everyDays) || 7)), "day")) + " · " + (U.isYmd(r.last) ? "last done " + e(U.relDay(r.last, day)) + " · " : "") + (k < 0 ? "was due " : "next ") + e(U.relDay(x.due, day)) + "</span>" +
        '<div class="row"><button type="button" class="btn primary" data-act="routine-done" data-id="' + e(r.id) + '">Done today</button><button type="button" class="btn ghost" data-act="routine-edit" data-id="' + e(r.id) + '">Edit</button></div></div>';
    });
    h += '<div class="row"><button type="button" class="btn primary" data-act="routine-new" data-pet="' + e(p.id) + '">+ Add a routine</button></div>';
    return h;
  }

  // ---- Pet questions ----------------------------------------------------------------------------------------
  // An offline library of everyday pet-care answers (answers.js), with "Is it safe?" and "Call a vet now".
  // Health questions get the vet card, never an answer. Nothing here goes online; source links open in the browser.
  var AN = PL.answers;
  function helpLines() {
    return '<ul class="plain">' + AN.HELP_LINES.map(function (x) {
      return "<li><b>" + e(x.name) + '</b>: <a href="' + e(U.telHref(x.phone)) + '">' + e(x.phone) + "</a>. " + e(x.note) + "</li>";
    }).join("") + "</ul>";
  }
  function kindChoices(current, attr) {
    var seen = {}, list = [{ id: "", label: "Any pet" }];
    data().pets.forEach(function (p) { if (!seen[p.kind || "other"]) { seen[p.kind || "other"] = true; var k = C.kind(p.kind); list.push({ id: k.id, label: k.label, icon: k.icon }); } });
    if (list.length === 1) C.KINDS.slice(0, 4).forEach(function (k) { list.push({ id: k.id, label: k.label, icon: k.icon }); });
    return chips("Kind of pet", list, current, attr);
  }
  var LIB_KINDS = ["dog", "cat", "rabbit", "small", "bird", "fish", "reptile"];
  function libKindChoices(current) {
    var seen = {}, list = [{ id: "", label: "Any pet" }];
    function add(id) { if (seen[id]) return; seen[id] = true; var k = C.kind(id); list.push({ id: k.id, label: k.label, icon: k.icon }); }
    data().pets.forEach(function (p) { add(p.kind || "other"); });
    LIB_KINDS.forEach(add);
    return chips("Kind of pet", list, current, "data-libkind");
  }
  /** The kind picked for the library: what the person chose, or the first pet at home's kind. */
  function libKind() {
    if (ui.libKind !== null) return ui.libKind;
    var p = C.active(data())[0] || data().pets[0];
    return p ? p.kind || "other" : "";
  }
  function safeResults() {
    var q = ui.safeQ.trim();
    if (q.length < 3) return '<p class="faint">Type at least 3 letters, like grapes, lily or ibuprofen.</p>';
    var found = SF.check(q, ui.safeKind);
    if (!found.length) return '<div class="safe-result"><p><b>Not on Pet Life\'s list.</b> That doesn\'t mean it\'s safe. If your pet already ate it, call your vet or a pet poison line now.</p></div>';
    var mine = found.filter(function (x) { return x.forThisPet; }), other = found.filter(function (x) { return !x.forThisPet; });
    var h = mine.map(function (x) { return '<div class="safe-result bad" role="alert"><p><b>⚠️ ' + e(x.name) + ":</b> " + e(x.why) + "</p></div>"; }).join("");
    if (other.length) h += '<div class="safe-result"><p class="soft">Listed as dangerous for other kinds of pet: ' + e(other.map(function (x) { return x.name; }).join(", ")) + ". Still ask your vet before giving it.</p></div>";
    if (mine.length) h += '<p><b>If your pet ate it, call your vet or a poison line now.</b> Don\'t make them throw up unless a vet tells you to.</p>';
    return h;
  }
  function vetButtons() {
    var out = [], seen = {};
    C.active(data()).forEach(function (p) {
      [[p.vetName || "Vet", p.vetPhone], [p.emergencyName || "Emergency vet", p.emergencyPhone]].forEach(function (x) {
        var href = U.telHref(x[1]);
        if (!href || seen[href]) return;
        seen[href] = true;
        out.push('<a class="btn' + (out.length ? "" : " primary") + '" href="' + e(href) + '">📞 ' + e(x[0]) + "</a>");
      });
    });
    return out.length ? '<div class="row stack">' + out.join("") + "</div>" : '<p class="faint">Add your vet and the nearest emergency vet to a pet (Pets, then Edit details) to call them from here with one tap.</p>';
  }
  function outLink(url, label) {
    var href = U.safeHttps(url);
    return href ? '<a href="' + e(href) + '" target="_blank" rel="noopener noreferrer">' + e(label) + "</a>" : e(label);
  }
  /** Shown first whenever the words sound like a symptom, an illness, a medicine or an emergency. */
  function healthCard(kindId) {
    return '<div class="card health" role="alert" id="health-card"><h3>This sounds like a health question</h3>' +
      '<p>Pet Life doesn\'t answer health questions. <b>Call your local vet.</b> If it could be an emergency, go to an emergency vet now.</p>' + vetButtons() +
      '<p><b>Go to a vet now if you see:</b></p><ul class="signs">' + SF.emergencySigns(kindId).map(function (x) { return "<li>" + e(x) + "</li>"; }).join("") + "</ul>" +
      "<p><b>If your pet might have eaten something poisonous</b>, these lines are open day and night:</p>" + helpLines() +
      '<p class="faint">Outside the US and Canada, call your local vet or emergency vet.</p>' +
      '<p class="soft">Worried about the cost? ' + AN.LOW_COST.map(function (x) { return outLink(x.url, x.name) + " (" + e(x.site) + "). " + e(x.note); }).join(" ") + "</p></div>";
  }
  function libResults() {
    var q = ui.libQ.trim(), kind = libKind(), h = "";
    var health = AN.isHealthQuestion(q);
    if (health) h += healthCard(kind);
    if (!q && !ui.libTopic) {
      return h + '<p class="soft">Or pick a topic:</p><div class="topics">' + AN.TOPICS.map(function (t) {
        var n = AN.search("", kind, t.id).length;
        return n ? '<button type="button" class="btn topic" data-libtopic="' + e(t.id) + '"><span aria-hidden="true">' + t.icon + "</span> " + e(t.label) + "</button>" : "";
      }).join("") + "</div>";
    }
    var found = AN.search(q, kind, ui.libTopic);
    if (ui.libTopic) h += '<div class="row"><b>' + e(AN.topicLabel(ui.libTopic)) + '</b><button type="button" class="link" data-act="lib-topics">All topics</button></div>';
    if (!found.length) {
      return h + (health ? "" : '<p class="soft">No answer for that yet. Try other words' + (kind ? ', or pick "Any pet"' : "") + ".</p>");
    }
    var shown = q ? found.slice(0, 12) : found;
    if (health) h += '<p class="soft">Everyday care answers that may still help:</p>';
    return h + '<ul class="plain qlist">' + shown.map(function (en) {
      return '<li><button type="button" class="qbtn" data-libopen="' + e(en.id) + '">' + e(en.question) + "</button></li>";
    }).join("") + "</ul>";
  }
  function renderEntry(en) {
    var kind = libKind();
    var h = '<button type="button" class="back" data-act="lib-back">← All questions</button><h2 tabindex="-1" id="entry-q">' + e(en.question) + "</h2>";
    if (AN.isHealthQuestion(en.question)) h += healthCard(kind);
    h += '<div class="card"><p class="answer">' + e(en.answer) + '</p><div class="row stack">' + en.sources.map(function (s) {
      return outLink(s.url, "Read the full article · " + s.site).replace("<a ", '<a class="btn" ');
    }).join("") + "</div>";
    h += '<p class="faint">' + en.sources.map(function (s) { return e(s.title) + " (" + e(s.site) + ")"; }).join("; ") + ". Checked " + e(U.MONTHS[+en.checked.slice(5, 7) - 1] + " " + en.checked.slice(0, 4)) + ". Opens in your browser.</p>" +
      '<p class="faint">Everyday care only, not medical advice. For anything about your pet\'s health, call your vet.</p></div>';
    return h;
  }
  function renderAsk() {
    var d = data();
    var open = ui.libOpen ? AN.byId(ui.libOpen) : null;
    if (ui.libOpen && !open) ui.libOpen = null;
    var h = '<div class="head"><h1 tabindex="-1">Pet questions</h1>' + help("ask") + "</div>";
    if (open) return h + renderEntry(open);
    h += '<div class="card"><label for="lib-q">Search everyday pet care</label><input type="search" id="lib-q" maxlength="80" autocomplete="off" value="' + e(ui.libQ) + '" placeholder="For example, puppy biting" />' +
      libKindChoices(libKind()) + '<div id="lib-out" aria-live="polite">' + libResults() + "</div>" +
      '<p class="faint">' + AN.ENTRIES.length + " answers kept on this phone, each with a link to the article it comes from. No health or medicine answers: for those, call your vet.</p></div>";
    h += '<h2>Is it safe for my pet?</h2><div class="card">' + kindChoices(ui.safeKind, "data-safekind") +
      '<label for="safe-q">Food, plant or thing</label><input type="text" id="safe-q" maxlength="60" autocomplete="off" value="' + e(ui.safeQ) + '" placeholder="For example, grapes" />' +
      '<div id="safe-out" aria-live="polite">' + safeResults() + "</div>" +
      '<p class="faint">A short list of common dangers, kept on this phone. It can\'t list everything.</p></div>';
    var signsKind = ui.signsKind || (C.active(d)[0] ? C.active(d)[0].kind || "other" : "");
    h += '<h2>Call a vet now if</h2><div class="card">' + kindChoices(signsKind, "data-signskind") +
      '<ul class="signs">' + SF.emergencySigns(signsKind).map(function (x) { return "<li>" + e(x) + "</li>"; }).join("") + "</ul>" + vetButtons() +
      '<details class="help"><summary>Pet poison lines</summary>' + helpLines() + "</details></div>";
    return h;
  }

  function focusEl(id) { var el = document.getElementById(id); if (el) el.focus(); }
  function libOpen(id) {
    if (!AN.byId(id)) return;
    ui.libOpen = id;
    render();
    window.scrollTo(0, 0);
    focusEl("entry-q");
  }
  function libClose() {
    var was = ui.libOpen;
    ui.libOpen = null;
    render();
    var b = was && document.querySelector('[data-libopen="' + was + '"]');
    if (b) b.focus(); else focusEl("lib-q");
  }

  // ---- More -------------------------------------------------------------------------------------------------
  var LEARN = [
    { label: "Training a new puppy", q: "puppy training basics" },
    { label: "Trimming a dog's or cat's nails at home", q: "how to trim pet nails at home" },
    { label: "Litter box tips for cats", q: "cat litter box tips" },
    { label: "Brushing your pet's teeth", q: "how to brush dog or cat teeth" },
    { label: "Giving a pill to a cat or dog", q: "how to give a pill to a cat or dog" },
    { label: "Setting up a fish tank the right way", q: "aquarium nitrogen cycle for beginners" },
    { label: "Pet first aid basics", q: "pet first aid basics" },
  ];
  var REM_KINDS = [
    { id: "feeding", label: "Feeding times" }, { id: "meds", label: "Medicine doses" },
    { id: "health", label: "Vaccines due and vet visits" }, { id: "routines", label: "Care routines" }, { id: "food", label: "Food running low" },
  ];
  function renderMore() {
    var d = data(), s = S(), r = s.reminders;
    var h = '<div class="head"><h1 tabindex="-1">More</h1>' + help("more") + "</div>" + flashHtml("more");
    h += '<h2>Reminders</h2><div class="card"><label class="switch"><input type="checkbox" id="rem-on"' + (r.on ? " checked" : "") + " /> Remind me on this phone</label>";
    if (r.on) {
      h += REM_KINDS.map(function (k) { return '<label class="switch small"><input type="checkbox" data-rem="' + k.id + '"' + (r[k.id] ? " checked" : "") + " /> " + e(k.label) + "</label>"; }).join("") +
        '<label for="rem-time">Time for vaccine, routine and food reminders</label><input type="time" id="rem-time" value="' + e(U.isTime(r.healthTime) ? r.healthTime : "09:00") + '" />';
      h += isAndroid() ? '<div class="row"><button type="button" class="btn ghost" data-act="rem-allow">Allow notifications</button><button type="button" class="btn ghost" data-act="rem-settings">Notification settings</button></div>' +
        '<p class="faint">Reminders are worked out on this phone for the next 10 days. Open Pet Life now and then so they keep coming. The lock screen shows only "Pet care reminder" unless you allow more.</p>'
        : '<p class="faint">Reminders pop up in the Android app. In a browser, Today still shows what\'s due.</p>';
    }
    h += "</div>";
    h += '<h2>Pet sitter sheet</h2><div class="card"><p class="soft" style="margin-top:0">One page with meals, medicines, routines, vets and your number, for a sitter, a neighbor or a boarding place.</p><button type="button" class="btn" data-act="sitter">Make a pet sitter sheet</button></div>';
    h += '<h2>Who feeds and cares</h2><div class="card"><p class="soft" style="margin-top:0">Add the people in your home, so Today shows who fed or gave a medicine. Then each person picks their name on their own phone.</p>';
    if (d.household.length) h += '<ul class="plain">' + d.household.map(function (n) { return '<li class="spread"><span>' + e(n) + (n === me() ? ' <span class="faint">(this phone)</span>' : "") + '</span><button type="button" class="link" data-act="hh-del" data-name="' + e(n) + '" aria-label="Remove ' + e(n) + '">Remove</button></li>'; }).join("") + "</ul>";
    h += '<label for="hh-name">Name</label><div class="row"><input type="text" id="hh-name" maxlength="30" style="flex:1;min-width:160px" placeholder="For example, Sam" /><button type="button" class="btn" data-act="hh-add">Add</button></div></div>';
    h += '<h2>Units</h2><div class="card"><p class="soft" style="margin-top:0">Weight</p>' + chips("Weight", [{ id: "lb", label: "Pounds" }, { id: "kg", label: "Kilograms" }], units(), "data-look-units") +
      '<p class="soft">Clock</p>' + chips("Clock", [{ id: "12", label: "1:30 PM" }, { id: "24", label: "13:30" }], c24() ? "24" : "12", "data-look-clock") + "</div>";
    h += '<h2>Look</h2><div class="card"><p class="soft" style="margin-top:0">Text size</p>' + chips("Text size", SIZES, s.textSize || "normal", "data-look-size") +
      '<p class="soft">Light or dark</p>' + chips("Light or dark", THEMES, s.theme || "dark", "data-look-theme") + "</div>";
    var hasData = d.pets.length > 0;
    var stale = !s.lastBackup || U.daysBetween(String(s.lastBackup).slice(0, 10), today()) > 30;
    h += '<h2>Backup</h2><div class="card"><p class="soft" style="margin-top:0">Everything lives only on this phone. Save a backup now and then and keep it somewhere safe. To share with another phone in your home, save a backup there and use Add from another phone here.</p>' +
      (hasData ? '<p class="' + (stale ? "notice" : "faint") + '">' + (s.lastBackup ? "Last backup " + e(U.fmtDate(String(s.lastBackup).slice(0, 10))) + "." : "No backup saved yet.") + "</p>" : "") +
      '<div class="row stack"><button type="button" class="btn" data-act="backup-save">Save a backup</button><button type="button" class="btn ghost" data-act="backup-merge">Add from another phone</button><button type="button" class="btn ghost" data-act="backup-restore">Replace with a backup</button></div>' +
      '<input type="file" id="f-merge" accept="application/json,.json" hidden /><input type="file" id="f-restore" accept="application/json,.json" hidden />' + flashHtml("backup") + "</div>";
    h += '<h2>Learn</h2><div class="card"><ul class="plain">' + LEARN.map(function (l) {
      return '<li><a href="https://www.youtube.com/results?search_query=' + encodeURIComponent(l.q).replace(/%20/g, "+") + '" target="_blank" rel="noopener noreferrer">' + e(l.label) + "</a></li>";
    }).join("") + '</ul><p class="faint">These open YouTube search results in your browser.</p></div>';
    h += '<h2>Give back</h2><div class="card small">' +
      "<p style=\"margin-top:0\">We have all had times in our life that we have struggled and have barely gotten by. It is with the support of our friends and our community that we succeed every day.</p>" +
      "<p>Not everyone can afford drastic acts of charity. But if you can afford $1 a month, I would invite you to join me in giving to the Dollar Donation Club, where collectively everyone giving $1 can change the world. Every month they mega donate to projects and you get a monthly update on what we have achieved together.</p>" +
      '<a class="btn" href="https://dollardonationclub.com/" target="_blank" rel="noopener noreferrer">Visit Dollar Donation Club</a></div>';
    h += '<h2>Report a bug</h2><div class="card"><p class="soft" style="margin-top:0">Something not working? Tell us what happened. You see exactly what gets sent before you send it.</p><button type="button" class="btn" data-act="report-bug">Report a bug</button></div>';
    h += '<h2>About</h2><div class="card small">' +
      '<p style="margin-top:0">' + APP + " " + VERSION + " is a Victis app. No account, no ads, no tracking.</p>" +
      "<p>Your pets, their records and your household stay on this phone. The pet questions are kept on this phone, and their links open the source article in your browser only when you tap one.</p>" +
      "<p>The internet permission is optional and is only ever used to send a bug report you write. Nothing else in the app goes online, and your data stays on your phone. Report a bug sends your words, the app version and the Android version to the Victis bug intake (bugs.victis.systems), only when you tap Send. A report written with no connection waits on the phone and goes when it's back online.</p>" +
      "<p>Pet Life keeps the schedule you or your vet set. It isn't a vet and it never gives medical advice or doses. In an emergency, call your vet or an emergency vet.</p>" +
      "<p>On a computer, open Pet Life in a web browser and move your pets across with a backup file.</p>" +
      '<p><a href="https://github.com/victis-systems/victis-pet-life" target="_blank" rel="noopener noreferrer">Source code</a> (Apache-2.0)</p></div>';
    h += '<div style="margin-top:12px"><button type="button" class="btn danger" data-act="wipe">Delete everything in this app</button></div>';
    return h;
  }
  function saveBackup() {
    download(fileName("pet-life-backup", "json"), "application/json", store.backupText());
    S().lastBackup = new Date().toISOString();
    save();
    setFlash("backup", "ok", "Backup saved. Keep the file somewhere safe.");
    render();
  }
  function readBackup(file, mode) {
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) { setFlash("backup", "error", "That file is too big to be a Pet Life backup."); render(); return; }
    var r = new FileReader();
    r.onload = function () {
      try {
        if (mode === "merge") {
          var n = store.merge(String(r.result));
          setFlash("backup", "ok", n ? "Added " + U.plural(n, "record") + " from the other phone. Nothing here was changed." : "Nothing new in that backup. This phone already has it all.");
        } else {
          store.restore(String(r.result));
          ui.petId = null;
          setFlash("backup", "ok", "Restored from the backup.");
        }
        save();
        applyLook();
      } catch (err) { setFlash("backup", "error", err.message || "That file isn't a Pet Life backup."); }
      render();
    };
    r.onerror = function () { setFlash("backup", "error", "Couldn't read that file."); render(); };
    r.readAsText(file);
  }

  // ---- Sheets (forms) ---------------------------------------------------------------------------------------
  var HELP = {
    today: "<p>Today shows every meal, medicine dose and care routine due today for the pets at home. Tap Fed, Given, Skip or Done, and Undo if you tapped by mistake. Late ones turn orange after an hour.</p><p>Coming up lists vaccines, vet visits, birthdays, food running low and medicines to refill. Tap one to open it.</p><p>If more than one person cares for your pets, add everyone in More, then pick your name at the top so the log says who did it.</p>",
    pets: "<p>Each pet has its own details, meal times, medicines, vet visits and vaccines, weight and routines. Open a pet and use the buttons along the top.</p><p>Pets staying elsewhere, rehomed or passed away can be marked as not at home. Their records are kept, and they stop showing on Today and in reminders.</p><p>From a pet's About page you can print a pet sitter sheet, a health record for a new vet or a boarding place, and a lost pet poster.</p>",
    ask: "<p><b>Pet questions</b> are short answers to everyday care questions, like feeding, training, grooming and toys, kept on this phone. Type a few words or pick a topic. Each answer links to the article it comes from, which opens in your browser.</p><p>There are no health or medicine answers. If your words sound like a health problem, you'll see who to call instead: your vet, an emergency vet, or a pet poison line.</p><p><b>Is it safe</b> checks a short list of common dangers. It can't list everything, so ask your vet when unsure.</p><p><b>Call a vet now if</b> lists signs that can't wait, with one-tap buttons for your vets.</p>",
    more: "<p>Turn on reminders, make a pet sitter sheet, add the people who care for your pets, pick pounds or kilograms, and change the look.</p><p>Save a backup now and then. Everything lives only on this phone, so a backup is how you move to a new phone or share with someone in your home.</p>",
  };
  var SHEET_TITLES = { pet: "Pet details", meal: "Meal time", extra: "Treat or snack", med: "Medicine", "med-history": "Medicine history", vac: "Vaccine", visit: "Vet visit", weight: "Weight", routine: "Care routine", food: "Food on hand", sitter: "Pet sitter sheet", share: "", poster: "Lost or found poster", help: "Help", confirm: "Are you sure?" };

  function openSheet(sheet) { ui.sheet = sheet; ui.flash = null; render(); }
  function closeSheet() { ui.sheet = null; render(); }
  function sheetErr(text) { ui.sheet.error = text; renderSheetKeep(); var el = document.querySelector(".sheet .error"); if (el && el.scrollIntoView) el.scrollIntoView({ block: "nearest" }); }
  var kept = {};
  function keepSheet() {
    kept = {};
    document.querySelectorAll(".sheet input, .sheet textarea, .sheet select").forEach(function (el) { if (el.id && el.type !== "file") kept[el.id] = el.type === "checkbox" ? el.checked : el.value; });
  }
  function renderSheetKeep() {
    keepSheet();
    render();
    Object.keys(kept).forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      if (el.type === "checkbox") el.checked = kept[id]; else el.value = kept[id];
    });
    toggleHow();
  }

  function inp(id, label, value, opts) {
    opts = opts || {};
    return '<label for="' + id + '">' + e(label) + (opts.optional ? ' <span class="faint">(optional)</span>' : "") + "</label>" +
      '<input type="' + (opts.type || "text") + '" id="' + id + '" value="' + e(value == null ? "" : value) + '"' + (opts.max ? ' maxlength="' + opts.max + '"' : ' maxlength="120"') +
      (opts.placeholder ? ' placeholder="' + e(opts.placeholder) + '"' : "") + (opts.list ? ' list="' + opts.list + '"' : "") + (opts.mode ? ' inputmode="' + opts.mode + '"' : "") + (opts.type === "date" || opts.type === "time" ? "" : ' autocomplete="off"') + " />";
  }
  function area(id, label, value, opts) {
    opts = opts || {};
    return '<label for="' + id + '">' + e(label) + (opts.optional ? ' <span class="faint">(optional)</span>' : "") + '</label><textarea id="' + id + '" rows="' + (opts.rows || 3) + '" maxlength="' + (opts.max || 1000) + '"' + (opts.placeholder ? ' placeholder="' + e(opts.placeholder) + '"' : "") + ">" + e(value || "") + "</textarea>";
  }
  function sel(id, label, value, list) {
    return '<label for="' + id + '">' + e(label) + '</label><select id="' + id + '">' + list.map(function (o) { return '<option value="' + e(o[0]) + '"' + (String(o[0]) === String(value == null ? "" : value) ? " selected" : "") + ">" + e(o[1]) + "</option>"; }).join("") + "</select>";
  }
  function box(id, label, on) { return '<label class="switch"><input type="checkbox" id="' + id + '"' + (on ? " checked" : "") + " /> " + e(label) + "</label>"; }
  function numText(v) { return v === "" || v == null || isNaN(Number(v)) ? "" : String(v); }
  function weightInput(kg) { return Number(kg) > 0 ? String(U.round(U.fromKg(Number(kg), units()), 1)) : ""; }
  function saveRow(act, del) {
    return '<div class="row" style="margin-top:16px"><button type="button" class="btn primary big" data-act="' + act + '">Save</button>' + (del ? '<button type="button" class="btn danger" data-act="' + del + '">Delete</button>' : "") + "</div>";
  }
  function datalist(id, items) { return '<datalist id="' + id + '">' + items.map(function (x) { return '<option value="' + e(x) + '"></option>'; }).join("") + "</datalist>"; }

  function viewSheet() {
    var sh = ui.sheet, d = data(), x;
    var title = sh.title || SHEET_TITLES[sh.kind] || "";
    var h = '<div class="sheet-head"><h2 id="sheet-title" tabindex="-1">' + e(title) + '</h2><button type="button" class="x-btn" data-act="close-sheet-btn" aria-label="Close">✕</button></div>';
    if (sh.error) h += '<div class="error" role="alert">' + e(sh.error) + "</div>";
    var pet = C.petById(d, sh.petId);
    switch (sh.kind) {
      case "pet":
        x = sh.id ? C.petById(d, sh.id) || {} : {};
        if (sh.photo === undefined) sh.photo = x.photo || "";
        h += '<div class="photo-pick"><span class="avatar big" id="s-photo-view">' + (sh.photo ? '<img src="' + sh.photo + '" alt="">' : '<span aria-hidden="true">' + C.kind(x.kind).icon + "</span>") + "</span>" +
          '<div class="row"><label class="btn" for="s-photo" style="margin:0">' + (sh.photo ? "Change photo" : "Add a photo") + '</label><input type="file" id="s-photo" accept="image/*" hidden />' +
          '<button type="button" class="btn ghost" data-act="photo-del"' + (sh.photo ? "" : " hidden") + ">Remove photo</button></div></div>";
        h += inp("s-name", "Name", x.name, { max: 40, placeholder: "For example, Biscuit" }) +
          sel("s-kind", "Kind", x.kind || "dog", C.KINDS.map(function (k) { return [k.id, k.icon + " " + k.label + (k.hint ? " (" + k.hint + ")" : "")]; })) +
          inp("s-breed", "Breed", x.breed, { optional: true, max: 60 }) +
          '<div class="two"><div>' + inp("s-birthday", "Birthday", x.birthdayApprox ? "" : x.birthday, { type: "date", optional: true }) + "</div><div>" + inp("s-age", "Or about how old (years)", x.birthdayApprox ? approxYears(x.birthday) : "", { optional: true, max: 4, mode: "decimal", placeholder: "For example, 3" }) + "</div></div>" +
          '<div class="two"><div>' + sel("s-sex", "Sex", x.sex || "", [["", "Not set"], ["f", "Female"], ["m", "Male"]]) + "</div><div>" + sel("s-fixed", "Spayed or neutered", x.fixed === true ? "y" : x.fixed === false ? "n" : "", [["", "Not set"], ["y", "Yes"], ["n", "No"]]) + "</div></div>" +
          inp("s-color", "Color and markings", x.color, { optional: true, max: 80 }) + inp("s-chip", "Microchip number", x.chip, { optional: true, max: 40 }) +
          area("s-allergies", "Allergies and never give", x.allergies, { optional: true, rows: 2, max: 300 }) +
          area("s-notes", "Good to know", x.notes, { optional: true, rows: 3, max: 1500, placeholder: "For example, scared of thunder, hides under the bed" }) +
          "<h3>Vet</h3>" + inp("s-vetname", "Vet or clinic", x.vetName, { optional: true }) + inp("s-vetphone", "Vet phone", x.vetPhone, { optional: true, type: "tel", max: 30 }) +
          inp("s-vetaddr", "Vet address", x.vetAddress, { optional: true, max: 200 }) + inp("s-ername", "Emergency vet", x.emergencyName, { optional: true }) +
          inp("s-erphone", "Emergency vet phone", x.emergencyPhone, { optional: true, type: "tel", max: 30 }) + inp("s-ins", "Pet insurance and policy number", x.insurance, { optional: true, max: 120 }) +
          saveRow("pet-save");
        break;
      case "meal":
        x = sh.id ? C.find(d.feedings, sh.id) || {} : {};
        h += '<p class="soft">' + e(pname(pet)) + "</p>" + inp("s-label", "Name", x.label || (sh.id ? "" : "Breakfast"), { max: 30, placeholder: "Breakfast, Dinner" }) +
          inp("s-time", "Time", x.time || "08:00", { type: "time" }) + inp("s-food", "Food", x.food, { optional: true, max: 80, placeholder: "For example, dry kibble" }) +
          inp("s-amount", "How much", x.amount, { optional: true, max: 40, placeholder: "For example, 1 cup" }) + (sh.id ? box("s-active", "Show on Today", x.active !== false) : "") + saveRow("meal-save", sh.id ? "meal-del" : "");
        break;
      case "extra":
        h += '<p class="soft">' + e(pname(pet)) + ", " + e(U.fmtTime(U.hhmm(new Date()), c24())) + "</p>" +
          chips("Quick pick", [{ id: "Treat", label: "Treat" }, { id: "Extra meal", label: "Extra meal" }, { id: "Chew", label: "Chew" }, { id: "Table scraps", label: "Table scraps" }], "", "data-extrapick") +
          inp("s-note", "What", "", { max: 80, placeholder: "For example, two biscuits" }) + saveRow("extra-save");
        break;
      case "med":
        x = sh.id ? C.find(d.meds, sh.id) || {} : {};
        var times = (x.times || []).filter(U.isTime);
        h += '<p class="soft">' + e(pname(pet)) + "</p>" + inp("s-name", "Medicine or treatment", x.name, { max: 80, placeholder: "For example, flea drops" }) +
          inp("s-dose", "Dose, as your vet wrote it", x.dose, { optional: true, max: 60, placeholder: "For example, 1 tablet" }) +
          sel("s-how", "How often", x.how || "daily", C.HOW.map(function (o) { return [o.id, o.label]; })) +
          '<div data-show-how="every">' + inp("s-every", "Every how many days", numText(x.everyDays) || "2", { max: 3, mode: "numeric" }) + "</div>" +
          '<div data-hide-how="asneeded"><label>Time' + '<span data-show-how="daily"> (up to 4 a day)</span></label><div class="row">' +
          [0, 1, 2, 3].map(function (i) { return '<input type="time" id="s-t' + i + '" aria-label="Time ' + (i + 1) + '" value="' + e(times[i] || (i === 0 && !sh.id ? "08:00" : "")) + '"' + (i ? ' data-show-how="daily"' : "") + " />"; }).join("") + "</div>" +
          '<div class="two"><div>' + inp("s-start", "Starts", x.start || today(), { type: "date" }) + "</div><div>" + inp("s-end", "Last day", x.end, { type: "date", optional: true }) + "</div></div></div>" +
          box("s-food", "Give with food", x.withFood) +
          '<div class="two"><div>' + inp("s-left", "How many left", numText(x.left), { optional: true, max: 6, mode: "decimal" }) + "</div><div>" + inp("s-per", "Used per dose", numText(x.perDose) || "1", { max: 5, mode: "decimal" }) + "</div></div>" +
          inp("s-refill", "Remind me to refill when this many are left", numText(x.refillAt), { optional: true, max: 6, mode: "decimal" }) +
          area("s-notes", "Notes", x.notes, { optional: true, rows: 2, max: 500 }) + (sh.id ? box("s-active", "Still giving it", x.active !== false) : "") +
          '<p class="faint">Enter the dose and schedule your vet gave you. Pet Life never suggests doses.</p>' + saveRow("med-save", sh.id ? "med-del" : "");
        break;
      case "med-history":
        x = C.find(d.meds, sh.id) || {};
        var log = sorted(d.medLog.filter(function (l) { return l.medId === sh.id; }), "at", true).slice(0, 60);
        h += '<p class="soft">' + e(C.medText(x)) + "</p>" + (log.length ? '<ul class="plain">' + log.map(function (l) {
          return '<li class="spread"><span>' + e(U.fmtDate(U.ymd(new Date(l.at)))) + " " + e(timeOf(l.at)) + ": " + (l.given ? "Given" : "Skipped") + byText(l.by) + '</span><button type="button" class="link" data-act="dose-del" data-id="' + e(l.id) + '">Remove</button></li>';
        }).join("") + "</ul>" : '<p class="soft">No doses marked yet.</p>');
        break;
      case "vac":
        x = sh.id ? C.find(d.vaccines, sh.id) || {} : sh.prefill || {};
        var k = pet ? pet.kind : "";
        h += '<p class="soft">' + e(pname(pet)) + "</p>" + inp("s-name", "Vaccine", x.name, { max: 60, list: "vac-names", placeholder: "Pick or type" }) + datalist("vac-names", C.VACCINES[k] || []) +
          inp("s-given", "Given on", x.given || (sh.id ? "" : today()), { type: "date", optional: true }) +
          inp("s-due", "Due next", x.due, { type: "date", optional: true }) +
          '<div class="row"><button type="button" class="btn ghost" data-act="due-in" data-years="1">In 1 year</button><button type="button" class="btn ghost" data-act="due-in" data-years="3">In 3 years</button></div>' +
          inp("s-vet", "Given by", x.vet, { optional: true, max: 80 }) + inp("s-lot", "Lot or tag number", x.lot, { optional: true, max: 40 }) +
          area("s-notes", "Notes", x.notes, { optional: true, rows: 2, max: 500 }) + saveRow("vac-save", sh.id ? "vac-del" : "") +
          (sh.id ? '<div class="row"><button type="button" class="btn" data-act="vac-again">Got it again</button></div>' : "");
        break;
      case "visit":
        x = sh.id ? C.find(d.visits, sh.id) || {} : {};
        var vw = x.id ? d.weights.filter(function (w) { return w.visitId === x.id; })[0] : null;
        h += '<p class="soft">' + e(pname(pet)) + "</p>" + '<div class="two"><div>' + inp("s-day", "Date", x.day || today(), { type: "date" }) + "</div><div>" + inp("s-time", "Time", x.time, { type: "time", optional: true }) + "</div></div>" +
          inp("s-clinic", "Where", x.clinic || (pet && pet.vetName) || "", { optional: true, max: 80 }) + inp("s-reason", "Why", x.reason, { optional: true, max: 120, placeholder: "For example, yearly checkup" }) +
          area("s-notes", "What the vet said", x.notes, { optional: true, rows: 4, max: 2000 }) +
          '<div class="two"><div>' + inp("s-weight", "Weight at the visit (" + units() + ")", vw ? weightInput(vw.kg) : x.weightKg ? weightInput(x.weightKg) : "", { optional: true, max: 7, mode: "decimal" }) + "</div><div>" + inp("s-cost", "Cost", x.cost, { optional: true, max: 20 }) + "</div></div>" +
          (sh.id ? box("s-done", "This visit has happened", !!x.done || U.daysBetween(x.day || today(), today()) > 0) : "") + saveRow("visit-save", sh.id ? "visit-del" : "");
        break;
      case "weight":
        h += '<p class="soft">' + e(pname(pet)) + "</p>" + inp("s-day", "Date", today(), { type: "date" }) + inp("s-weight", "Weight (" + units() + ")", "", { max: 7, mode: "decimal" }) + saveRow("weight-save");
        break;
      case "routine":
        x = sh.id ? C.find(d.routines, sh.id) || {} : {};
        var pre = (C.ROUTINES[pet ? pet.kind : "other"] || C.ROUTINES.other);
        if (!sh.id) h += '<p class="soft">' + e(pname(pet)) + "</p>" + chips("Ideas", pre.map(function (r) { return { id: r[0] + "|" + r[1], label: r[0] }; }), "", "data-routinepick");
        h += inp("s-name", "What", x.name, { max: 60 }) + inp("s-every", "Every how many days", numText(x.everyDays) || "7", { max: 4, mode: "numeric" }) +
          inp("s-last", "Last done", x.last, { type: "date", optional: true }) + inp("s-time", "Reminder time", x.time, { type: "time", optional: true }) +
          (sh.id ? box("s-active", "Keep it going", x.active !== false) : "") + saveRow("routine-save", sh.id ? "routine-del" : "");
        break;
      case "food":
        x = sh.id ? C.find(d.foods, sh.id) || {} : { petIds: [sh.petId] };
        h += inp("s-name", "Food", x.name, { max: 80, placeholder: "For example, Salmon dry food" }) +
          '<div class="two"><div>' + inp("s-size", "Bag or box size", numText(x.size), { max: 7, mode: "decimal", placeholder: "For example, 30" }) + "</div><div>" + inp("s-unit", "Unit", x.unit || (units() === "kg" ? "kg" : "lb"), { max: 12, list: "food-units" }) + "</div></div>" + datalist("food-units", ["lb", "kg", "cups", "cans", "oz", "g", "scoops", "pouches"]) +
          inp("s-per", "How much a day, all pets together, in the same unit", numText(x.perDay), { max: 7, mode: "decimal" }) +
          '<div class="two"><div>' + inp("s-started", "Opened on", x.started || today(), { type: "date" }) + "</div><div>" + inp("s-low", "Warn me with this many days left", numText(x.lowDays) || "5", { max: 3, mode: "numeric" }) + "</div></div>" +
          "<label>Who eats it</label>" + d.pets.map(function (p) { return '<label class="switch small"><input type="checkbox" data-foodpet="' + e(p.id) + '"' + ((x.petIds || []).indexOf(p.id) >= 0 ? " checked" : "") + " /> " + e(pname(p)) + "</label>"; }).join("") +
          saveRow("food-save", sh.id ? "food-del" : "") + (sh.id ? '<div class="row"><button type="button" class="btn" data-act="food-newbag">Opened a new one today</button></div>' : "");
        break;
      case "sitter":
        var s = S(), home = C.active(d);
        h += '<p class="soft">Pick the pets, add your number, and print it, save it or copy it into a message.</p><label>Pets</label>' +
          d.pets.map(function (p) { return '<label class="switch small"><input type="checkbox" data-sitterpet="' + e(p.id) + '"' + ((sh.petIds ? sh.petIds.indexOf(p.id) >= 0 : home.indexOf(p) >= 0) ? " checked" : "") + " /> " + e(pname(p)) + "</label>"; }).join("") +
          inp("s-owner", "Your name", s.owner.name, { optional: true, max: 60 }) + inp("s-phone", "Your phone", s.owner.phone, { optional: true, type: "tel", max: 30 }) +
          area("s-home", "Around the home", s.sitter.home, { optional: true, rows: 3, max: 1500, placeholder: "Where the food, leashes and litter are kept" }) +
          area("s-snotes", "Other notes for the sitter", s.sitter.notes, { optional: true, rows: 2, max: 1500 }) +
          '<p class="faint">Keep door codes and alarm codes off a sheet that could be lost. Tell your sitter those yourself.</p>' +
          '<div class="row stack"><button type="button" class="btn primary" data-act="sitter-print">Print or save as PDF</button><button type="button" class="btn" data-act="sitter-file">Save as a file</button><button type="button" class="btn ghost" data-act="sitter-copy">Copy as text</button></div>';
        break;
      case "share":
        h += '<p class="soft">' + e(sh.about || "") + '</p><div class="row stack"><button type="button" class="btn primary" data-act="share-print">Print or save as PDF</button><button type="button" class="btn" data-act="share-file">Save as a file</button></div>';
        break;
      case "poster":
        h += '<p class="soft">' + e(pname(pet)) + (pet && pet.photo ? "" : ". Add a photo in Edit details first, so people know who to look for.") + "</p>" +
          box("s-found", "This is a pet I found", false) + inp("s-where", "Last seen", "", { optional: true, max: 120, placeholder: "For example, near Oak Park, Tuesday evening" }) +
          area("s-details", "Anything else", "", { optional: true, rows: 2, max: 300, placeholder: "For example, wearing a red collar, shy, don't chase" }) +
          inp("s-phone", "Phone number to call", S().owner.phone, { type: "tel", max: 30 }) + box("s-reward", "Reward offered", false) +
          '<div class="row stack"><button type="button" class="btn primary" data-act="poster-print">Print or save as PDF</button><button type="button" class="btn" data-act="poster-file">Save as a file</button></div>' +
          '<p class="faint">Also call nearby shelters and vets, and check that your microchip details are up to date with the chip company.</p>';
        break;
      case "help":
        h += HELP[sh.topic] || "";
        break;
      case "confirm":
        h += "<p>" + e(sh.text) + '</p><div class="row"><button type="button" class="btn danger big" data-act="confirm-yes">' + e(sh.yes || "Delete") + '</button><button type="button" class="btn ghost" data-act="close-sheet-btn">Keep it</button></div>';
        break;
    }
    return h;
  }

  function toggleHow() {
    var how = document.getElementById("s-how");
    if (!how) return;
    var v = how.value;
    document.querySelectorAll(".sheet [data-show-how]").forEach(function (el) { el.hidden = el.getAttribute("data-show-how") !== v; });
    document.querySelectorAll(".sheet [data-hide-how]").forEach(function (el) { el.hidden = el.getAttribute("data-hide-how") === v; });
  }

  /** Shrinks a picked photo to a small square-ish JPEG, so it fits easily in the phone's storage and backups. */
  function readPhoto(file) {
    if (!file || !/^image\//.test(file.type || "image/")) { sheetErr("That isn't a picture."); return; }
    if (file.size > 30 * 1024 * 1024) { sheetErr("That picture is too big."); return; }
    var r = new FileReader();
    r.onload = function () {
      var img = new Image();
      img.onload = function () {
        var max = 320, w = img.naturalWidth || img.width, hgt = img.naturalHeight || img.height;
        if (!w || !hgt) { sheetErr("Couldn't read that picture."); return; }
        var k = Math.min(1, max / Math.max(w, hgt));
        var c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(w * k));
        c.height = Math.max(1, Math.round(hgt * k));
        var ctx = c.getContext && c.getContext("2d");
        if (!ctx) { sheetErr("Couldn't read that picture."); return; }
        ctx.drawImage(img, 0, 0, c.width, c.height);
        var url = "";
        try { url = c.toDataURL("image/jpeg", 0.82); } catch (err) { url = ""; }
        if (!/^data:image\/jpeg;base64,/.test(url)) { sheetErr("Couldn't read that picture."); return; }
        if (!ui.sheet) return;
        ui.sheet.photo = url;
        renderSheetKeep();
      };
      img.onerror = function () { sheetErr("Couldn't read that picture."); };
      img.src = String(r.result);
    };
    r.onerror = function () { sheetErr("Couldn't read that picture."); };
    r.readAsDataURL(file);
  }

  // ---- Saving the forms -------------------------------------------------------------------------------------
  function txt(id, max) { return String(field(id) || "").trim().slice(0, max || 200); }
  function optNum(id, label) {
    var raw = txt(id, 20);
    if (!raw) return { v: "" };
    var v = U.num(raw);
    if (isNaN(v) || v < 0 || v > 1e6) return { err: label + " should be a number." };
    return { v: v };
  }
  function optDate(id) { var v = txt(id, 10); return U.isYmd(v) ? v : ""; }
  function optTime(id) { var v = txt(id, 5); return U.isTime(v) ? v : ""; }

  /** An estimated age in years for the edit form ("3", "0.5"), from the date it was worked out from. */
  function approxYears(birthday) {
    if (!U.isYmd(birthday)) return "";
    var y = U.daysBetween(birthday, today()) / 365.25;
    return String(y >= 2 ? Math.round(y) : Math.round(y * 10) / 10);
  }

  function savePet() {
    var d = data(), sh = ui.sheet;
    var name = txt("s-name", 40);
    if (!name) return sheetErr("Give your pet a name.");
    var birthday = optDate("s-birthday");
    var age = txt("s-age", 4);
    // An age typed as "about how old" is kept as an estimate: no exact birth date and no birthday on Today.
    var approx = false;
    if (!birthday && age) {
      var years = U.num(age);
      if (isNaN(years) || years < 0 || years > 80) return sheetErr("About how old should be a number of years, like 3 or 0.5.");
      var p0 = sh.id ? C.petById(data(), sh.id) : null;
      // Unchanged estimate on an edit: keep the date it was worked out from, so the age keeps counting up.
      birthday = p0 && p0.birthdayApprox && approxYears(p0.birthday) === age ? p0.birthday : U.addDays(today(), -Math.round(years * 365.25));
      approx = true;
    }
    if (birthday && U.daysBetween(birthday, today()) < 0) return sheetErr("The birthday can't be in the future.");
    var p = sh.id ? C.petById(d, sh.id) : null;
    var isNew = !p;
    if (!p) { p = { id: U.uid("p"), createdAt: new Date().toISOString() }; d.pets.push(p); }
    var fixed = field("s-fixed");
    Object.assign(p, {
      name: name, kind: field("s-kind") || "other", breed: txt("s-breed", 60), birthday: birthday, birthdayApprox: approx, sex: field("s-sex") || "",
      fixed: fixed === "y" ? true : fixed === "n" ? false : null, color: txt("s-color", 80), chip: txt("s-chip", 40),
      allergies: txt("s-allergies", 300), notes: txt("s-notes", 1500), vetName: txt("s-vetname"), vetPhone: txt("s-vetphone", 30),
      vetAddress: txt("s-vetaddr"), emergencyName: txt("s-ername"), emergencyPhone: txt("s-erphone", 30), insurance: txt("s-ins"),
      photo: sh.photo || "",
    });
    if (p.away === undefined) p.away = false;
    save();
    ui.sheet = null;
    ui.tab = "pets";
    ui.petId = p.id;
    if (isNew) { ui.section = "overview"; setFlash("pet", "ok", name + " is added. Next, add meal times in Feeding."); }
    render();
  }
  function saveMeal() {
    var d = data(), sh = ui.sheet;
    var time = optTime("s-time");
    if (!time) return sheetErr("Pick a time for this meal.");
    var f = sh.id ? C.find(d.feedings, sh.id) : null;
    if (!f) { f = { id: U.uid("f"), petId: sh.petId, active: true }; d.feedings.push(f); }
    Object.assign(f, { label: txt("s-label", 30) || "Meal", time: time, food: txt("s-food", 80), amount: txt("s-amount", 40) });
    if (sh.id) f.active = checked("s-active");
    save();
    closeSheet();
    toast("Saved");
  }
  function saveMed() {
    var d = data(), sh = ui.sheet;
    var name = txt("s-name", 80);
    if (!name) return sheetErr("What's the medicine or treatment called?");
    var how = field("s-how") || "daily";
    var times = [0, 1, 2, 3].map(function (i) { return optTime("s-t" + i); }).filter(Boolean);
    if (how !== "daily") times = times.slice(0, 1);
    if (how !== "asneeded" && !times.length) return sheetErr("Pick the time it's given.");
    var every = Math.round(U.num(txt("s-every", 3)));
    if (how === "every" && !(every >= 1 && every <= 365)) return sheetErr("Every how many days should be a number from 1 to 365.");
    var start = optDate("s-start") || today(), end = optDate("s-end");
    if (end && U.daysBetween(start, end) < 0) return sheetErr("The last day is before the first day.");
    var left = optNum("s-left", "How many left"), per = optNum("s-per", "Used per dose"), refill = optNum("s-refill", "The refill number");
    var bad = [left, per, refill].filter(function (x) { return x.err; })[0];
    if (bad) return sheetErr(bad.err);
    var m = sh.id ? C.find(d.meds, sh.id) : null;
    if (!m) { m = { id: U.uid("m"), petId: sh.petId, active: true }; d.meds.push(m); }
    Object.assign(m, {
      name: name, dose: txt("s-dose", 60), how: how, times: Array.from(new Set(times)).sort(), everyDays: how === "every" ? every : "",
      start: start, end: end, withFood: checked("s-food"), left: left.v === "" ? "" : left.v, perDose: per.v === "" ? 1 : per.v || 1,
      refillAt: refill.v, notes: txt("s-notes", 500),
    });
    if (sh.id) m.active = checked("s-active");
    save();
    closeSheet();
    toast("Saved");
  }
  function saveVac() {
    var d = data(), sh = ui.sheet;
    var name = txt("s-name", 60);
    if (!name) return sheetErr("Which vaccine?");
    var given = optDate("s-given"), due = optDate("s-due");
    if (given && due && U.daysBetween(given, due) < 0) return sheetErr("The due date is before the day it was given.");
    var v = sh.id ? C.find(d.vaccines, sh.id) : null;
    if (!v) { v = { id: U.uid("v"), petId: sh.petId }; d.vaccines.push(v); }
    Object.assign(v, { name: name, given: given, due: due, vet: txt("s-vet", 80), lot: txt("s-lot", 40), notes: txt("s-notes", 500) });
    save();
    closeSheet();
    toast("Saved");
  }
  function saveVisit() {
    var d = data(), sh = ui.sheet;
    var day = optDate("s-day");
    if (!day) return sheetErr("Pick the date of the visit.");
    var wt = optNum("s-weight", "The weight");
    if (wt.err) return sheetErr(wt.err);
    if (wt.v !== "" && !(wt.v > 0 && wt.v < 5000)) return sheetErr("That weight doesn't look right.");
    var v = sh.id ? C.find(d.visits, sh.id) : null;
    if (!v) { v = { id: U.uid("vi"), petId: sh.petId, done: false }; d.visits.push(v); }
    Object.assign(v, { day: day, time: optTime("s-time"), clinic: txt("s-clinic", 80), reason: txt("s-reason", 120), notes: txt("s-notes", 2000), cost: txt("s-cost", 20) });
    if (sh.id) v.done = checked("s-done");
    var old = d.weights.filter(function (w) { return w.visitId === v.id; })[0];
    if (wt.v !== "") {
      var kg = U.round(U.toKg(wt.v, units()), 3);
      if (old) { old.kg = kg; old.day = day; } else d.weights.push({ id: U.uid("w"), petId: v.petId, day: day, kg: kg, visitId: v.id });
    } else if (old) d.weights.splice(d.weights.indexOf(old), 1);
    save();
    closeSheet();
    toast("Saved");
  }
  function saveWeight() {
    var d = data(), sh = ui.sheet;
    var day = optDate("s-day") || today();
    var wt = optNum("s-weight", "The weight");
    if (wt.err || wt.v === "") return sheetErr(wt.err || "Type the weight.");
    if (!(wt.v > 0 && wt.v < 5000)) return sheetErr("That weight doesn't look right.");
    d.weights.push({ id: U.uid("w"), petId: sh.petId, day: day, kg: U.round(U.toKg(wt.v, units()), 3) });
    save();
    closeSheet();
    toast("Saved");
  }
  function saveRoutine() {
    var d = data(), sh = ui.sheet;
    var name = txt("s-name", 60);
    if (!name) return sheetErr("What's the routine?");
    var every = Math.round(U.num(txt("s-every", 4)));
    if (!(every >= 1 && every <= 3650)) return sheetErr("Every how many days should be a number from 1 to 3650.");
    var last = optDate("s-last");
    if (last && U.daysBetween(last, today()) < 0) return sheetErr("Last done can't be in the future.");
    var r = sh.id ? C.find(d.routines, sh.id) : null;
    if (!r) { r = { id: U.uid("r"), petId: sh.petId, active: true }; d.routines.push(r); }
    Object.assign(r, { name: name, everyDays: every, last: last, time: optTime("s-time") });
    if (sh.id) r.active = checked("s-active");
    save();
    closeSheet();
    toast("Saved");
  }
  function saveFood() {
    var d = data(), sh = ui.sheet;
    var name = txt("s-name", 80);
    if (!name) return sheetErr("What's the food called?");
    var size = optNum("s-size", "The size"), per = optNum("s-per", "How much a day"), low = optNum("s-low", "The warning days");
    var bad = [size, per, low].filter(function (x) { return x.err; })[0];
    if (bad) return sheetErr(bad.err);
    var petIds = [];
    document.querySelectorAll(".sheet [data-foodpet]").forEach(function (el) { if (el.checked) petIds.push(el.getAttribute("data-foodpet")); });
    if (!petIds.length) return sheetErr("Tick at least one pet who eats it.");
    var f = sh.id ? C.find(d.foods, sh.id) : null;
    if (!f) { f = { id: U.uid("fd") }; d.foods.push(f); }
    Object.assign(f, { name: name, size: size.v, unit: txt("s-unit", 12), perDay: per.v, started: optDate("s-started") || today(), lowDays: low.v === "" ? 5 : Math.round(low.v), petIds: petIds });
    save();
    closeSheet();
    toast("Saved");
  }
  function sitterPick() {
    var ids = [];
    document.querySelectorAll(".sheet [data-sitterpet]").forEach(function (el) { if (el.checked) ids.push(el.getAttribute("data-sitterpet")); });
    var s = S();
    s.owner.name = txt("s-owner", 60);
    s.owner.phone = txt("s-phone", 30);
    s.sitter.home = txt("s-home", 1500);
    s.sitter.notes = txt("s-snotes", 1500);
    save();
    if (!ids.length) { sheetErr("Tick at least one pet."); return null; }
    ui.sheet.petIds = ids;
    return ids;
  }
  function posterOpts() {
    return { found: checked("s-found"), where: txt("s-where", 120), details: txt("s-details", 300), phone: txt("s-phone", 30), reward: checked("s-reward") };
  }

  // ---- Drawing ----------------------------------------------------------------------------------------------
  var TAB_NAMES = { today: "Today", pets: "Pets", ask: "Pet questions", more: "More" };
  function render() {
    var app = document.getElementById("app");
    var sh = document.getElementById("sheet");
    var hadSheet = !sh.hidden;
    applyLook();
    if (!TAB_NAMES[ui.tab]) ui.tab = "today";
    var pet = ui.tab === "pets" && ui.petId ? C.petById(data(), ui.petId) : null;
    if (ui.tab === "pets" && ui.petId && !pet) ui.petId = null;
    app.innerHTML = ui.tab === "pets" ? (pet ? renderPet(pet) : renderPets()) : ui.tab === "ask" ? renderAsk() : ui.tab === "more" ? renderMore() : renderToday();
    document.title = (pet ? pname(pet) : TAB_NAMES[ui.tab]) + " · " + APP;
    document.querySelectorAll("#nav button").forEach(function (b) {
      var on = b.getAttribute("data-tab") === ui.tab;
      b.classList.toggle("on", on);
      b.setAttribute("aria-current", on ? "page" : "false");
    });
    if (ui.sheet) {
      sh.innerHTML = '<div class="sheet-back" data-act="close-sheet"><div class="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title">' + viewSheet() + "</div></div>";
      sh.hidden = false;
      toggleHow();
      if (!hadSheet) { var st = document.getElementById("sheet-title"); if (st) st.focus(); }
    } else {
      sh.innerHTML = "";
      sh.hidden = true;
    }
  }
  function go(tab) {
    ui.tab = tab;
    ui.petId = null;
    ui.libOpen = null;
    ui.sheet = null;
    render();
    window.scrollTo(0, 0);
    var h1 = document.querySelector("#app h1");
    if (h1) h1.focus();
  }
  function openPet(id, section) {
    ui.tab = "pets";
    ui.petId = id;
    ui.section = section || "overview";
    ui.sheet = null;
    render();
    window.scrollTo(0, 0);
  }
  function hideToast() { document.getElementById("toast").hidden = true; toastUndo = null; }

  /** Deletes one record with an Undo in the toast. */
  function removeWithUndo(list, item, also) {
    var d = data(), i = d[list].indexOf(item);
    if (i < 0) return;
    d[list].splice(i, 1);
    var extra = (also || []).map(function (a) { var j = d[a.list].indexOf(a.item); if (j >= 0) d[a.list].splice(j, 1); return a; });
    save();
    ui.sheet = null;
    render();
    toast("Deleted", function () {
      d[list].push(item);
      extra.forEach(function (a) { d[a.list].push(a.item); });
    });
  }

  function upOpen(t) {
    var kind = t.getAttribute("data-kind"), petId = t.getAttribute("data-pet"), ref = t.getAttribute("data-ref");
    var d = data();
    if (kind === "vaccine") { openPet(petId, "health"); if (C.find(d.vaccines, ref)) openSheet({ kind: "vac", id: ref, petId: petId }); }
    else if (kind === "visit" || kind === "visit-past") { openPet(petId, "health"); if (C.find(d.visits, ref)) openSheet({ kind: "visit", id: ref, petId: petId }); }
    else if (kind === "routine") openPet(petId, "routines");
    else if (kind === "food") { var f = C.find(d.foods, ref); if (petId) openPet(petId, "feeding"); if (f) openSheet({ kind: "food", id: ref, petId: petId }); }
    else if (kind === "refill" || kind === "med-end") { openPet(petId, "meds"); if (C.find(d.meds, ref)) openSheet({ kind: "med", id: ref, petId: petId }); }
    else if (petId) openPet(petId, "overview");
  }

  function onAct(act, t, ev) {
    var d = data(), id = t.getAttribute("data-id"), petId = t.getAttribute("data-pet"), x;
    switch (act) {
      case "close-sheet": if (ev.target === t) closeSheet(); return;
      case "close-sheet-btn": closeSheet(); return;
      case "undo": var u = toastUndo; hideToast(); if (u) { u(); save(); render(); toast("Undone"); } return;
      case "tab": go(t.getAttribute("data-tab")); return;
      case "help": openSheet({ kind: "help", topic: t.getAttribute("data-topic") }); return;
      case "me": var nm = t.getAttribute("data-name"); S().me = S().me === nm ? "" : nm; save(); render(); return;

      case "pet-new": openSheet({ kind: "pet" }); return;
      case "pet-edit": openSheet({ kind: "pet", id: id }); return;
      case "pet-open": openPet(id); return;
      case "pet-close": ui.petId = null; render(); window.scrollTo(0, 0); return;
      case "section": ui.section = id; render(); return;
      case "pet-home": x = C.petById(d, id); if (x) { x.away = false; save(); render(); toast(pname(x) + " is back on Today"); } return;
      case "pet-away":
        x = C.petById(d, id);
        if (!x) return;
        x.away = true;
        save();
        render();
        toast(pname(x) + " is left out of Today and reminders", function () { x.away = false; });
        return;
      case "pet-delete":
        x = C.petById(d, id);
        if (x) openSheet({ kind: "confirm", run: "pet-delete", id: id, yes: "Delete " + pname(x), text: "This deletes " + pname(x) + " with every meal, medicine, vaccine, visit, weight and routine kept for them. Save a backup first if you might want them back." });
        return;
      case "confirm-yes": return confirmYes();
      case "photo-del":
        if (!ui.sheet) return;
        ui.sheet.photo = "";
        renderSheetKeep();
        return;
      case "pet-save": return savePet();

      case "meal-fed":
        x = C.find(d.feedings, id);
        if (!x) return;
        C.logMeal(d, x, today(), me());
        save();
        render();
        return;
      case "meal-undo":
        x = C.find(d.fedLog, id);
        if (x) { d.fedLog.splice(d.fedLog.indexOf(x), 1); save(); render(); }
        return;
      case "extra-meal": openSheet({ kind: "extra", petId: petId }); return;
      case "extra-save":
        var note = txt("s-note", 80);
        if (!note) return sheetErr("What did they have?");
        var l = C.logExtra(d, ui.sheet.petId, note, me());
        save();
        closeSheet();
        toast("Noted", function () { var i = d.fedLog.indexOf(l); if (i >= 0) d.fedLog.splice(i, 1); });
        return;
      case "meal-new": openSheet({ kind: "meal", petId: petId }); return;
      case "meal-edit": x = C.find(d.feedings, id); if (x) openSheet({ kind: "meal", id: id, petId: x.petId }); return;
      case "meal-save": return saveMeal();
      case "meal-del": x = C.find(d.feedings, ui.sheet.id); if (x) removeWithUndo("feedings", x); return;

      case "dose-give": case "dose-skip":
        x = C.find(d.meds, t.getAttribute("data-med"));
        if (!x) return;
        var dl = C.logDose(d, x, t.getAttribute("data-slot"), act === "dose-give", me());
        save();
        render();
        if (typeof x.left === "number" && x.refillAt !== "" && x.refillAt != null && act === "dose-give" && x.left <= Number(x.refillAt)) toast((x.left <= 0 ? "That was the last one. " : U.plural(x.left, "dose") + " left. ") + "Time to refill " + (x.name || "it") + ".", function () { C.undoDose(d, dl); });
        return;
      case "dose-undo": x = C.find(d.medLog, id); if (x) { C.undoDose(d, x); save(); render(); } return;
      case "dose-now":
        x = C.find(d.meds, t.getAttribute("data-med"));
        if (!x) return;
        var dn = C.logDose(d, x, "", true, me());
        save();
        render();
        toast("Dose noted " + timeOf(dn.at), function () { C.undoDose(d, dn); });
        return;
      case "dose-del": x = C.find(d.medLog, id); if (x) { C.undoDose(d, x); save(); render(); } return;
      case "med-new": openSheet({ kind: "med", petId: petId }); return;
      case "med-edit": x = C.find(d.meds, id); if (x) openSheet({ kind: "med", id: id, petId: x.petId }); return;
      case "med-history": x = C.find(d.meds, id); if (x) openSheet({ kind: "med-history", id: id, petId: x.petId }); return;
      case "med-save": return saveMed();
      case "med-del": x = C.find(d.meds, ui.sheet.id); if (x) removeWithUndo("meds", x); return;

      case "routine-done":
        x = C.find(d.routines, id);
        if (!x) return;
        var rl = C.logRoutine(d, x, today(), me());
        save();
        render();
        toast((x.name || "Routine") + " done", function () { C.undoRoutine(d, rl); });
        return;
      case "routine-new": openSheet({ kind: "routine", petId: petId }); return;
      case "routine-edit": x = C.find(d.routines, id); if (x) openSheet({ kind: "routine", id: id, petId: x.petId }); return;
      case "routine-save": return saveRoutine();
      case "routine-del": x = C.find(d.routines, ui.sheet.id); if (x) removeWithUndo("routines", x); return;

      case "food-new": openSheet({ kind: "food", petId: petId }); return;
      case "food-edit": x = C.find(d.foods, id); if (x) openSheet({ kind: "food", id: id, petId: ui.petId || (x.petIds || [])[0] }); return;
      case "food-save": return saveFood();
      case "food-del": x = C.find(d.foods, ui.sheet.id); if (x) removeWithUndo("foods", x); return;
      case "food-newbag":
        x = C.find(d.foods, ui.sheet.id);
        if (!x) return;
        var was = x.started;
        x.started = today();
        save();
        closeSheet();
        toast("New " + (x.name || "food") + " started today", function () { x.started = was; });
        return;

      case "visit-new": openSheet({ kind: "visit", petId: petId }); return;
      case "visit-edit": x = C.find(d.visits, id); if (x) openSheet({ kind: "visit", id: id, petId: x.petId }); return;
      case "visit-save": return saveVisit();
      case "visit-del":
        x = C.find(d.visits, ui.sheet.id);
        if (x) removeWithUndo("visits", x, d.weights.filter(function (w) { return w.visitId === x.id; }).map(function (w) { return { list: "weights", item: w }; }));
        return;
      case "vac-new": openSheet({ kind: "vac", petId: petId }); return;
      case "vac-edit": x = C.find(d.vaccines, id); if (x) openSheet({ kind: "vac", id: id, petId: x.petId }); return;
      case "vac-save": return saveVac();
      case "vac-del": x = C.find(d.vaccines, ui.sheet.id); if (x) removeWithUndo("vaccines", x); return;
      case "vac-again":
        x = C.find(d.vaccines, ui.sheet.id);
        if (x) openSheet({ kind: "vac", petId: x.petId, prefill: { name: x.name, vet: x.vet } });
        return;
      case "due-in":
        var from = optDate("s-given") || today(), due = document.getElementById("s-due");
        if (due) due.value = U.addMonths(from, 12 * Number(t.getAttribute("data-years") || 1));
        return;

      case "weight-new": openSheet({ kind: "weight", petId: petId }); return;
      case "weight-save": return saveWeight();
      case "weight-del": x = C.find(d.weights, id); if (x) removeWithUndo("weights", x); return;

      case "sitter": openSheet({ kind: "sitter", petIds: petId ? [petId] : null }); return;
      case "sitter-print": case "sitter-file": case "sitter-copy":
        var ids = sitterPick();
        if (!ids) return;
        if (act === "sitter-copy") copyText(SH.sitterText(d, ids));
        else if (act === "sitter-print") printPage(SH.sitterHtml(d, ids), "Pet sitter sheet");
        else download(fileName("pet-sitter-sheet", "html"), "text/html", SH.sitterHtml(d, ids));
        return;
      case "record":
        x = C.petById(d, petId);
        if (x) openSheet({ kind: "share", title: pname(x) + "'s health record", about: "Details, vaccines, medicines, weights and vet visits on one page, for a new vet, a groomer or a boarding place.", html: SH.recordHtml(d, petId), name: pname(x) + " health record" });
        return;
      case "share-print": printPage(ui.sheet.html, ui.sheet.name); return;
      case "share-file": download(fileName(ui.sheet.name, "html"), "text/html", ui.sheet.html); return;
      case "poster": if (C.petById(d, petId)) openSheet({ kind: "poster", petId: petId }); return;
      case "poster-print": case "poster-file":
        var po = posterOpts();
        if (!po.phone) return sheetErr("Add a phone number, so people can call you.");
        var html = SH.posterHtml(d, ui.sheet.petId, po);
        if (act === "poster-print") printPage(html, (po.found ? "Found " : "Lost ") + pname(C.petById(d, ui.sheet.petId)));
        else download(fileName((po.found ? "found-" : "lost-") + pname(C.petById(d, ui.sheet.petId)), "html"), "text/html", html);
        return;
      case "up-open": upOpen(t); return;

      case "lib-back": libClose(); return;
      case "lib-topics": ui.libTopic = ""; render(); focusEl("lib-q"); return;

      case "hh-add":
        var hn = txt("hh-name", 30);
        if (!hn) return;
        if (d.household.indexOf(hn) < 0) d.household.push(hn);
        if (!S().me) S().me = hn;
        save();
        render();
        return;
      case "hh-del":
        var hd = t.getAttribute("data-name");
        d.household = d.household.filter(function (n) { return n !== hd; });
        if (S().me === hd) S().me = "";
        save();
        render();
        return;
      case "rem-allow":
        var pa = native("VictisPet", "allowNotifications");
        if (pa) pa.then(function (r) { toast(r && r.granted === false ? "Notifications are off. Use Notification settings to turn them on." : "Notifications are on"); }, function () { toast("Couldn't ask for notifications."); });
        return;
      case "rem-settings": var ps = native("VictisPet", "openNotificationSettings"); if (ps) ps.catch(function () {}); return;
      case "backup-save": saveBackup(); return;
      case "report-bug": if (window.VictisReportBug) window.VictisReportBug.open(); return;
      case "backup-merge": document.getElementById("f-merge").click(); return;
      case "backup-restore": openSheet({ kind: "confirm", run: "restore", yes: "Pick the backup file", text: "Replacing with a backup removes everything on this phone now and puts the backup's pets and records in its place. To keep both, use Add from another phone." }); return;
      case "wipe": openSheet({ kind: "confirm", run: "wipe", yes: "Delete everything", text: "This deletes every pet, record and setting in Pet Life on this phone. It can't be undone. Save a backup first if you might want them." }); return;
    }
  }

  function confirmYes() {
    var sh = ui.sheet, d = data();
    if (!sh) return;
    if (sh.run === "pet-delete") {
      var gone = C.removePet(d, sh.id);
      ui.sheet = null;
      ui.petId = null;
      save();
      render();
      toast("Deleted " + pname(gone.pet), function () { C.restorePet(d, gone); });
    } else if (sh.run === "wipe") {
      store.wipe();
      store.save();
      ui = { tab: "today", petId: null, section: "overview", sheet: null, flash: null, busy: {}, safeQ: "", safeKind: "", signsKind: "", libQ: "", libKind: null, libTopic: "", libOpen: null, recordsOpen: {} };
      syncReminders();
      render();
      toast("Everything is deleted");
    } else if (sh.run === "restore") {
      ui.sheet = null;
      render();
      var f = document.getElementById("f-restore");
      if (f) f.click();
    }
  }

  // ---- Events -----------------------------------------------------------------------------------------------
  var LOOK = { "data-look-units": "units", "data-look-clock": "clock", "data-look-size": "size", "data-look-theme": "theme" };
  document.addEventListener("click", function (ev) {
    var t = ev.target.closest("[data-act],[data-tab],[data-look-units],[data-look-clock],[data-look-size],[data-look-theme],[data-safekind],[data-signskind],[data-libkind],[data-libtopic],[data-libopen],[data-extrapick],[data-routinepick]");
    if (!t || t.disabled) return;
    var act = t.getAttribute("data-act");
    if (act !== "undo" && act !== "close-sheet") ui.flash = null;
    if (act) { onAct(act, t, ev); return; }
    if (t.hasAttribute("data-tab")) { go(t.getAttribute("data-tab")); return; }
    for (var a in LOOK) {
      if (!t.hasAttribute(a)) continue;
      var v = t.getAttribute(a), s = S();
      if (LOOK[a] === "units") s.units = v === "kg" ? "kg" : "lb";
      else if (LOOK[a] === "clock") s.clock24 = v === "24";
      else if (LOOK[a] === "size") s.textSize = v;
      else s.theme = v;
      save();
      render();
      return;
    }
    if (t.hasAttribute("data-safekind")) { ui.safeKind = t.getAttribute("data-safekind"); render(); return; }
    if (t.hasAttribute("data-signskind")) { ui.signsKind = t.getAttribute("data-signskind"); render(); return; }
    if (t.hasAttribute("data-libkind")) { ui.libKind = t.getAttribute("data-libkind"); render(); return; }
    if (t.hasAttribute("data-libtopic")) { ui.libTopic = t.getAttribute("data-libtopic"); render(); return; }
    if (t.hasAttribute("data-libopen")) { libOpen(t.getAttribute("data-libopen")); return; }
    if (t.hasAttribute("data-extrapick")) { var n = document.getElementById("s-note"); if (n) { n.value = t.getAttribute("data-extrapick"); n.focus(); } return; }
    if (t.hasAttribute("data-routinepick")) {
      var parts = t.getAttribute("data-routinepick").split("|");
      var nm = document.getElementById("s-name"), ev2 = document.getElementById("s-every");
      if (nm) nm.value = parts[0];
      if (ev2) ev2.value = parts[1];
      return;
    }
  });
  document.addEventListener("input", function (ev) {
    var t = ev.target;
    if (t.id === "safe-q") { ui.safeQ = t.value.slice(0, 60); var o = document.getElementById("safe-out"); if (o) o.innerHTML = safeResults(); }
    else if (t.id === "lib-q") { ui.libQ = t.value.slice(0, 80); var lo = document.getElementById("lib-out"); if (lo) lo.innerHTML = libResults(); }
  });
  document.addEventListener("change", function (ev) {
    var t = ev.target, r = S().reminders;
    if (t.id === "rem-on") {
      r.on = t.checked;
      save();
      render();
      if (r.on) { var p = native("VictisPet", "allowNotifications"); if (p) p.catch(function () {}); }
      return;
    }
    if (t.hasAttribute("data-rem")) { r[t.getAttribute("data-rem")] = t.checked; save(); return; }
    if (t.id === "rem-time") { if (U.isTime(t.value)) { r.healthTime = t.value; save(); } return; }
    if (t.id === "s-how") { toggleHow(); return; }
    if (t.id === "s-photo" && t.files && t.files[0]) { readPhoto(t.files[0]); t.value = ""; return; }
    if (t.id === "f-merge" && t.files && t.files[0]) { readBackup(t.files[0], "merge"); t.value = ""; return; }
    if (t.id === "f-restore" && t.files && t.files[0]) { readBackup(t.files[0], "restore"); t.value = ""; return; }
  });

  // Android back: close the top layer first.
  window.petLifeBack = function () {
    if (!document.getElementById("toast").hidden) hideToast();
    // The Report a bug screen sits on top of everything: Back closes it first (it closes on Escape).
    if (document.querySelector(".vrb-back")) { document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); return true; }
    if (ui.sheet) { closeSheet(); return true; }
    if (ui.tab === "pets" && ui.petId) { ui.petId = null; render(); return true; }
    if (ui.tab === "ask" && ui.libOpen) { libClose(); return true; }
    if (ui.tab !== "today") { go("today"); return true; }
    return false;
  };
  window.addEventListener("keydown", function (ev) { if (ev.key === "Escape" && ui.sheet) closeSheet(); });

  // "Follow my phone" switches when the phone does.
  if (window.matchMedia) {
    var mq = window.matchMedia("(prefers-color-scheme: light)");
    if (mq.addEventListener) mq.addEventListener("change", applyLook); else if (mq.addListener) mq.addListener(applyLook);
  }

  // A new day while the app is open, or coming back to it: redraw Today (unless a form is open) and the reminders.
  var shownDay = today();
  function refresh() {
    if (today() !== shownDay) { shownDay = today(); if (!ui.sheet) render(); }
    syncReminders();
  }
  document.addEventListener("visibilitychange", function () { if (!document.hidden) { refresh(); takeAction(); } });
  setInterval(function () { if (today() !== shownDay) refresh(); }, 60000);

  render();
  setTimeout(syncReminders, 300);
  takeAction();
  // Report a bug (More): sends only on Send; one written offline waits on the phone and goes when it's back online.
  if (window.VictisReportBug) window.VictisReportBug.init({ app: "victis-pet-life", name: APP, version: VERSION });
})();
