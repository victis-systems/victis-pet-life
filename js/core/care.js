/*
 * Pet Life core: what's due and when. Feeding times, medicine doses, vaccines, vet visits, care routines and the
 * food bag, worked out in plain code from what the person entered. The same lists drive the Today screen and the
 * phone's reminders. Nothing here goes online.
 */
(function (root) {
  "use strict";
  var PL = (root.PetLife = root.PetLife || {});
  var U = PL.util;

  var KINDS = [
    { id: "dog", label: "Dog", icon: "🐕" },
    { id: "cat", label: "Cat", icon: "🐈" },
    { id: "bird", label: "Bird", icon: "🐦" },
    { id: "rabbit", label: "Rabbit", icon: "🐇" },
    { id: "small", label: "Small pet", icon: "🐹", hint: "Hamster, guinea pig, rat, mouse, gerbil, chinchilla" },
    { id: "fish", label: "Fish", icon: "🐟" },
    { id: "reptile", label: "Reptile", icon: "🦎", hint: "Lizard, snake, turtle, tortoise" },
    { id: "ferret", label: "Ferret", icon: "🦦" },
    { id: "horse", label: "Horse", icon: "🐎" },
    { id: "other", label: "Other", icon: "🐾" },
  ];
  function kind(id) { for (var i = 0; i < KINDS.length; i++) if (KINDS[i].id === id) return KINDS[i]; return KINDS[KINDS.length - 1]; }

  // Common vaccine names to pick from. The person (or their vet) decides which ones and when; these only save typing.
  var VACCINES = {
    dog: ["Rabies", "DHPP (distemper combo)", "Bordetella (kennel cough)", "Leptospirosis", "Lyme", "Canine influenza"],
    cat: ["Rabies", "FVRCP (feline distemper combo)", "FeLV (feline leukemia)"],
    ferret: ["Rabies", "Distemper"],
    rabbit: ["RHDV2", "Myxomatosis"],
    horse: ["Rabies", "Tetanus", "EEE / WEE", "West Nile", "Flu / Rhino"],
  };

  // Care routines to pick from, with a starting "every so many days" the person can change.
  var ROUTINES = {
    dog: [["Nail trim", 30], ["Bath", 30], ["Brush teeth", 1], ["Grooming", 42], ["Flea and tick", 30], ["Heartworm", 30]],
    cat: [["Full litter change", 7], ["Nail trim", 21], ["Brushing", 7], ["Flea treatment", 30]],
    bird: [["Cage clean", 7], ["Fresh water", 1], ["Nail and beak check", 30]],
    rabbit: [["Hutch clean", 7], ["Nail trim", 42], ["Brushing", 7]],
    small: [["Bedding change", 7], ["Cage deep clean", 14], ["Nail check", 30]],
    fish: [["Partial water change", 7], ["Filter clean", 30], ["Test the water", 7]],
    reptile: [["Tank spot clean", 1], ["Tank deep clean", 30], ["UVB bulb change", 180]],
    ferret: [["Litter change", 2], ["Nail trim", 14], ["Bedding wash", 7]],
    horse: [["Hoof trim (farrier)", 42], ["Deworming", 90], ["Teeth check", 365]],
    other: [["Habitat clean", 7]],
  };

  function active(d) { return d.pets.filter(function (p) { return !p.away; }); }
  function petById(d, id) { for (var i = 0; i < d.pets.length; i++) if (d.pets[i].id === id) return d.pets[i]; return null; }
  function petName(d, id) { var p = petById(d, id); return p ? p.name || kind(p.kind).label : "a pet"; }
  function byTime(a, b) { return a.time < b.time ? -1 : a.time > b.time ? 1 : 0; }
  function isOn(petId, d) { var p = petById(d, petId); return !!p && !p.away; }

  // ---- Medicines --------------------------------------------------------------------------------------------
  var HOW = [
    { id: "daily", label: "Every day" },
    { id: "every", label: "Every few days" },
    { id: "weekly", label: "Once a week" },
    { id: "monthly", label: "Once a month" },
    { id: "asneeded", label: "Only when needed" },
  ];

  /** The dose times ("HH:MM") a medicine has on one day. */
  function doseTimes(m, day) {
    if (!m || m.active === false || m.how === "asneeded") return [];
    var start = U.isYmd(m.start) ? m.start : day;
    if (U.daysBetween(start, day) < 0) return [];
    if (U.isYmd(m.end) && U.daysBetween(day, m.end) < 0) return [];
    var times = (m.times || []).filter(U.isTime);
    if (!times.length) times = ["08:00"];
    if (m.how === "daily" || !m.how) return times.slice().sort();
    if (m.how === "every" || m.how === "weekly") {
      var every = m.how === "weekly" ? 7 : Math.max(1, Math.round(Number(m.everyDays) || 2));
      return U.daysBetween(start, day) % every === 0 ? [times[0]] : [];
    }
    if (m.how === "monthly") {
      var s = U.parseYmd(start), t = U.parseYmd(day);
      var months = (t.getFullYear() - s.getFullYear()) * 12 + t.getMonth() - s.getMonth();
      return months >= 0 && U.addMonths(start, months) === day ? [times[0]] : [];
    }
    return [];
  }
  /** The next day (from `from`, counting it) a medicine is due, within a year, or "". */
  function nextDoseDay(m, from) {
    for (var i = 0; i < 400; i++) {
      var day = U.addDays(from, i);
      if (doseTimes(m, day).length) return day;
      if (U.isYmd(m.end) && U.daysBetween(m.end, day) > 0) return "";
    }
    return "";
  }
  function slot(day, time) { return day + " " + time; }
  function doseLog(d, medId, s) {
    for (var i = d.medLog.length - 1; i >= 0; i--) { var l = d.medLog[i]; if (l.medId === medId && l.slot === s) return l; }
    return null;
  }
  /** Every dose on one day, for every pet that's home: { med, pet, time, slot, log, late }. */
  function dosesOn(d, day, now) {
    now = now || new Date();
    var out = [];
    d.meds.forEach(function (m) {
      if (!isOn(m.petId, d)) return;
      doseTimes(m, day).forEach(function (t) {
        var s = slot(day, t);
        var log = doseLog(d, m.id, s);
        out.push({ med: m, pet: petById(d, m.petId), time: t, slot: s, log: log, late: !log && U.at(day, t).getTime() < now.getTime() - 60 * 60 * 1000 });
      });
    });
    return out.sort(byTime);
  }
  /** Marks a dose given (or skipped). Counts the dose off what's left in the pack. Returns the log entry. */
  function logDose(d, m, s, given, by, when) {
    var old = s ? doseLog(d, m.id, s) : null;
    if (old) undoDose(d, old);
    var l = { id: U.uid("ml"), petId: m.petId, medId: m.id, slot: s || "", at: (when || new Date()).toISOString(), given: !!given, by: by || "" };
    d.medLog.push(l);
    if (given && typeof m.left === "number" && m.left > 0) m.left = Math.max(0, U.round(m.left - (Number(m.perDose) || 1), 2));
    return l;
  }
  function undoDose(d, l) {
    var i = d.medLog.indexOf(l);
    if (i < 0) return;
    d.medLog.splice(i, 1);
    var m = find(d.meds, l.medId);
    if (l.given && m && typeof m.left === "number") m.left = U.round(m.left + (Number(m.perDose) || 1), 2);
  }
  function medText(m) { return (m.name || "Medicine") + (m.dose ? " " + m.dose : ""); }
  function howText(m, clock24) {
    var times = (m.times || []).filter(U.isTime).sort();
    var at = times.length ? " at " + times.map(function (t) { return U.fmtTime(t, clock24); }).join(", ") : "";
    switch (m.how) {
      case "every": return "Every " + (Math.max(1, Math.round(Number(m.everyDays) || 2))) + " days" + (times.length ? " at " + U.fmtTime(times[0], clock24) : "");
      case "weekly": return "Once a week" + (U.isYmd(m.start) ? " on " + U.DAYS[U.parseYmd(m.start).getDay()] + "s" : "") + (times.length ? " at " + U.fmtTime(times[0], clock24) : "");
      case "monthly": return "Once a month" + (U.isYmd(m.start) ? " on day " + U.parseYmd(m.start).getDate() : "") + (times.length ? " at " + U.fmtTime(times[0], clock24) : "");
      case "asneeded": return "Only when needed";
      default: return (times.length > 1 ? times.length + " times a day" : "Every day") + at;
    }
  }

  // ---- Feeding ----------------------------------------------------------------------------------------------
  function fedFor(d, feedingId, day) {
    for (var i = d.fedLog.length - 1; i >= 0; i--) { var l = d.fedLog[i]; if (l.feedingId === feedingId && l.slot === day) return l; }
    return null;
  }
  /** Every meal on one day for pets that are home: { feeding, pet, time, log, late }. */
  function mealsOn(d, day, now) {
    now = now || new Date();
    return d.feedings.filter(function (f) { return f.active !== false && isOn(f.petId, d) && U.isTime(f.time); }).map(function (f) {
      var log = fedFor(d, f.id, day);
      return { feeding: f, pet: petById(d, f.petId), time: f.time, log: log, late: !log && U.at(day, f.time).getTime() < now.getTime() - 60 * 60 * 1000 };
    }).sort(byTime);
  }
  function logMeal(d, f, day, by, when) {
    var old = fedFor(d, f.id, day);
    if (old) return old;
    var l = { id: U.uid("fl"), petId: f.petId, feedingId: f.id, slot: day, at: (when || new Date()).toISOString(), by: by || "" };
    d.fedLog.push(l);
    return l;
  }
  function logExtra(d, petId, note, by, when) {
    var l = { id: U.uid("fl"), petId: petId, feedingId: "", slot: "", extra: true, note: note || "", at: (when || new Date()).toISOString(), by: by || "" };
    d.fedLog.push(l);
    return l;
  }
  function lastFed(d, petId) {
    var best = null;
    d.fedLog.forEach(function (l) { if (l.petId === petId && (!best || l.at > best.at)) best = l; });
    return best;
  }

  // ---- Food bag ---------------------------------------------------------------------------------------------
  /** How much is left and how many days that lasts, from the size, the amount a day and the day it was opened. */
  function foodLeft(f, today) {
    var size = Number(f.size), per = Number(f.perDay);
    if (!(size > 0) || !(per > 0) || !U.isYmd(f.started)) return null;
    var used = Math.max(0, U.daysBetween(f.started, today)) * per;
    var left = Math.max(0, size - used);
    return { left: U.round(left, 1), days: Math.floor(left / per), runsOut: U.addDays(f.started, Math.floor(size / per)) };
  }

  // ---- Routines (nail trims, litter, tank cleaning...) ---------------------------------------------------------
  function routineDue(r, today) {
    var every = Math.max(1, Math.round(Number(r.everyDays) || 7));
    return U.isYmd(r.last) ? U.addDays(r.last, every) : today;
  }
  function logRoutine(d, r, day, by) {
    var l = { id: U.uid("rl"), petId: r.petId, routineId: r.id, day: day, prev: r.last || "", at: new Date().toISOString(), by: by || "" };
    d.routineLog.push(l);
    r.last = day;
    return l;
  }
  function undoRoutine(d, l) {
    var i = d.routineLog.indexOf(l);
    if (i >= 0) d.routineLog.splice(i, 1);
    var r = find(d.routines, l.routineId);
    if (r) r.last = l.prev || "";
  }

  // ---- Vaccines and visits ----------------------------------------------------------------------------------
  /** "overdue", "soon" (within 30 days), "ok" or "none". */
  function vaccineState(v, today) {
    if (!U.isYmd(v.due)) return "none";
    var k = U.daysBetween(today, v.due);
    return k < 0 ? "overdue" : k <= 30 ? "soon" : "ok";
  }
  /** The newest record of each vaccine name for a pet (older shots of the same name are history). */
  function latestVaccines(d, petId) {
    var by = {};
    d.vaccines.filter(function (v) { return v.petId === petId; }).forEach(function (v) {
      var k = String(v.name || "").trim().toLowerCase();
      var cur = by[k];
      if (!cur || String(v.given || "") > String(cur.given || "")) by[k] = v;
    });
    return Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return String(a.due || "9999") < String(b.due || "9999") ? -1 : 1; });
  }

  // ---- Coming up --------------------------------------------------------------------------------------------
  /**
   * Everything coming up that isn't today's meals and doses: vaccines, vet visits, routines, a food bag running
   * low, medicine running out, birthdays. Each { kind, petId, day, title, detail, urgent, ref }. Sorted by day.
   */
  function comingUp(d, today, horizon) {
    horizon = horizon || 30;
    var out = [];
    active(d).forEach(function (p) {
      latestVaccines(d, p.id).forEach(function (v) {
        var st = vaccineState(v, today);
        if (st === "overdue" || st === "soon") out.push({ kind: "vaccine", petId: p.id, day: v.due, title: (v.name || "Vaccine") + " due", urgent: st === "overdue", ref: v.id });
      });
      if (U.isYmd(p.birthday) && !p.birthdayApprox) {
        var b = U.parseYmd(p.birthday), t = U.parseYmd(today);
        var next = U.ymd(new Date(t.getFullYear(), b.getMonth(), b.getDate()));
        if (U.daysBetween(today, next) < 0) next = U.ymd(new Date(t.getFullYear() + 1, b.getMonth(), b.getDate()));
        var k = U.daysBetween(today, next);
        if (k <= 14) out.push({ kind: "birthday", petId: p.id, day: next, title: "Birthday", detail: "turns " + (U.ageYears(p.birthday, next) || 1), urgent: false });
      }
    });
    d.visits.forEach(function (v) {
      if (v.done || !isOn(v.petId, d) || !U.isYmd(v.day)) return;
      var k = U.daysBetween(today, v.day);
      if (k >= 0 && k <= Math.max(horizon, 60)) out.push({ kind: "visit", petId: v.petId, day: v.day, time: v.time, title: "Vet visit" + (v.reason ? ": " + v.reason : ""), detail: v.clinic || "", urgent: false, ref: v.id });
      else if (k < 0 && k >= -14) out.push({ kind: "visit-past", petId: v.petId, day: v.day, title: "How did the vet visit go?", detail: v.reason || "", urgent: false, ref: v.id });
    });
    d.routines.forEach(function (r) {
      if (r.active === false || !isOn(r.petId, d)) return;
      var due = routineDue(r, today), k = U.daysBetween(today, due);
      if (k <= 7) out.push({ kind: "routine", petId: r.petId, day: due, title: r.name || "Routine", urgent: k < 0, ref: r.id });
    });
    d.foods.forEach(function (f) {
      var left = foodLeft(f, today);
      if (!left) return;
      var low = Number(f.lowDays) >= 0 && f.lowDays !== "" && f.lowDays !== null ? Number(f.lowDays) : 5;
      if (left.days <= low) out.push({ kind: "food", petId: (f.petIds || [])[0] || "", day: today, title: (f.name || "Food") + (left.days <= 0 ? " has run out" : " is running low"), detail: left.days > 0 ? "about " + U.plural(left.days, "day") + " left" : "", urgent: left.days <= 1, ref: f.id });
    });
    d.meds.forEach(function (m) {
      if (m.active === false || !isOn(m.petId, d)) return;
      if (typeof m.left === "number" && m.refillAt !== "" && m.refillAt !== null && m.refillAt !== undefined && m.left <= Number(m.refillAt))
        out.push({ kind: "refill", petId: m.petId, day: today, title: "Refill " + (m.name || "medicine"), detail: m.left + " left", urgent: m.left <= 0, ref: m.id });
      if (U.isYmd(m.end)) {
        var k = U.daysBetween(today, m.end);
        if (k >= 0 && k <= 3) out.push({ kind: "med-end", petId: m.petId, day: m.end, title: "Last day of " + (m.name || "medicine"), urgent: false, ref: m.id });
      }
    });
    return out.sort(function (a, b) {
      if (a.urgent !== b.urgent) return a.urgent ? -1 : 1;
      return a.day < b.day ? -1 : a.day > b.day ? 1 : 0;
    });
  }

  // ---- Phone reminders --------------------------------------------------------------------------------------
  /**
   * The phone reminders for the next `days` days, soonest first, at most `max`: { id, at (ms), title, text, action }.
   * Nothing already done is reminded. The last one tells the person to open the app so reminders keep coming,
   * because only the app can work out the next ones.
   */
  function reminders(d, now, days, max) {
    now = now || new Date();
    days = days || 10;
    max = max || 110;
    var s = d.settings.reminders || {};
    if (!s.on) return [];
    var nowMs = now.getTime(), today = U.ymd(now), out = [];
    var hTime = U.isTime(s.healthTime) ? s.healthTime : "09:00";
    function add(id, when, title, text, action) {
      var ms = when.getTime();
      if (ms > nowMs + 30000) out.push({ id: id, at: ms, title: title, text: text, action: action || "today" });
    }
    for (var i = 0; i < days; i++) {
      var day = U.addDays(today, i);
      if (s.feeding) mealsOn(d, day, now).forEach(function (m) {
        if (m.log) return;
        var f = m.feeding;
        add("feed|" + f.id + "|" + day, U.at(day, f.time), "Time to feed " + (m.pet.name || "your pet"), [f.label, f.amount, f.food].filter(Boolean).join(" · "), "today");
      });
      if (s.meds) dosesOn(d, day, now).forEach(function (x) {
        if (x.log) return;
        add("med|" + x.med.id + "|" + x.slot, U.at(day, x.time), (x.pet.name || "Your pet") + "'s medicine", medText(x.med) + (x.med.withFood ? " · with food" : ""), "today");
      });
    }
    var last = U.addDays(today, days);
    if (s.health) {
      active(d).forEach(function (p) {
        latestVaccines(d, p.id).forEach(function (v) {
          if (!U.isYmd(v.due)) return;
          [[-7, "is due in a week"], [0, "is due today"]].forEach(function (w) {
            var day = U.addDays(v.due, w[0]);
            if (U.daysBetween(day, last) >= 0) add("vac|" + v.id + "|" + w[0], U.at(day, hTime), (p.name || "Your pet") + "'s " + (v.name || "vaccine"), (v.name || "A vaccine") + " " + w[1] + ".", "health");
          });
        });
      });
      d.visits.forEach(function (v) {
        if (v.done || !isOn(v.petId, d) || !U.isYmd(v.day)) return;
        var name = petName(d, v.petId), when = U.at(v.day, U.isTime(v.time) ? v.time : "09:00");
        var eve = U.at(U.addDays(v.day, -1), "18:00");
        if (U.daysBetween(v.day, last) >= -1) {
          add("visit|" + v.id + "|eve", eve, name + " sees the vet tomorrow", (v.time ? U.fmtTime(v.time, d.settings.clock24) + " · " : "") + (v.clinic || v.reason || "Vet visit"), "health");
          if (U.isTime(v.time)) add("visit|" + v.id + "|2h", new Date(when.getTime() - 2 * 3600000), name + "'s vet visit in 2 hours", v.clinic || v.reason || "Vet visit", "health");
        }
      });
    }
    if (s.routines) d.routines.forEach(function (r) {
      if (r.active === false || !isOn(r.petId, d)) return;
      var due = routineDue(r, today);
      if (U.daysBetween(due, today) > 0) due = today; // overdue: remind today (later today if it's past the time)
      if (U.daysBetween(due, last) >= 0) add("rt|" + r.id + "|" + due, U.at(due, U.isTime(r.time) ? r.time : hTime), (r.name || "Care routine") + " for " + petName(d, r.petId), "Tap Done in Pet Life when it's done.", "today");
    });
    if (s.food) d.foods.forEach(function (f) {
      var left = foodLeft(f, today);
      if (!left) return;
      var low = Number(f.lowDays) >= 0 && f.lowDays !== "" && f.lowDays !== null ? Number(f.lowDays) : 5;
      var day = U.addDays(left.runsOut, -low);
      if (U.daysBetween(day, today) > 0) day = today;
      if (U.daysBetween(day, last) >= 0) add("food|" + f.id + "|" + day, U.at(day, hTime), "Time to buy " + (f.name || "food"), "About " + U.plural(Math.max(0, U.daysBetween(day, left.runsOut)), "day") + " of it left.", "today");
    });
    out.sort(function (a, b) { return a.at - b.at; });
    out = out.slice(0, max - 1);
    var tail = out.length ? Math.max(out[out.length - 1].at + 60000, U.at(U.addDays(today, Math.min(days, 7)), "10:00").getTime()) : U.at(U.addDays(today, 7), "10:00").getTime();
    out.push({ id: "keepalive", at: tail, title: "Open Pet Life", text: "Open the app once so your pet reminders keep coming.", action: "today" });
    return out;
  }

  // ---- Weights ----------------------------------------------------------------------------------------------
  function weightsOf(d, petId) {
    return d.weights.filter(function (w) { return w.petId === petId && U.isYmd(w.day) && Number(w.kg) > 0; }).sort(function (a, b) { return a.day < b.day ? -1 : a.day > b.day ? 1 : 0; });
  }
  /** Change in kg over about `days` days, from the reading nearest that long ago to the newest, or null. */
  function weightChange(d, petId, days) {
    var w = weightsOf(d, petId);
    if (w.length < 2) return null;
    var newest = w[w.length - 1], target = U.addDays(newest.day, -days), base = null;
    for (var i = w.length - 2; i >= 0; i--) { if (w[i].day <= target) { base = w[i]; break; } }
    if (!base) base = w[0];
    if (base === newest) return null;
    var pct = (newest.kg - base.kg) / base.kg * 100;
    return { kg: U.round(newest.kg - base.kg, 2), pct: U.round(pct, 1), from: base.day, to: newest.day };
  }

  function find(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return null; }

  /** Removes a pet and everything recorded for it. Returns what was removed, so it can be put back. */
  function removePet(d, petId) {
    var gone = { pet: petById(d, petId), lists: {} };
    PL.store.LISTS.forEach(function (k) {
      if (k === "pets") return;
      gone.lists[k] = d[k].filter(function (x) { return x.petId === petId || (k === "foods" && (x.petIds || []).length === 1 && x.petIds[0] === petId); });
      d[k] = d[k].filter(function (x) { return gone.lists[k].indexOf(x) < 0; });
    });
    d.foods.forEach(function (f) { f.petIds = (f.petIds || []).filter(function (id) { return id !== petId; }); });
    d.pets = d.pets.filter(function (p) { return p.id !== petId; });
    return gone;
  }
  function restorePet(d, gone) {
    if (!gone || !gone.pet) return;
    d.pets.push(gone.pet);
    Object.keys(gone.lists).forEach(function (k) { d[k] = d[k].concat(gone.lists[k]); });
  }

  PL.care = {
    KINDS: KINDS, kind: kind, VACCINES: VACCINES, ROUTINES: ROUTINES, HOW: HOW,
    active: active, petById: petById, petName: petName, find: find,
    doseTimes: doseTimes, nextDoseDay: nextDoseDay, slot: slot, doseLog: doseLog, dosesOn: dosesOn, logDose: logDose, undoDose: undoDose, medText: medText, howText: howText,
    fedFor: fedFor, mealsOn: mealsOn, logMeal: logMeal, logExtra: logExtra, lastFed: lastFed,
    foodLeft: foodLeft, routineDue: routineDue, logRoutine: logRoutine, undoRoutine: undoRoutine,
    vaccineState: vaccineState, latestVaccines: latestVaccines, comingUp: comingUp, reminders: reminders,
    weightsOf: weightsOf, weightChange: weightChange, removePet: removePet, restorePet: restorePet,
  };
})(typeof window !== "undefined" ? window : globalThis);
