/*
 * Pet Life core: small helpers for dates, times, numbers and safe HTML. No libraries.
 * Dates are kept as "YYYY-MM-DD" and times as "HH:MM", both in the phone's own time zone.
 */
(function (root) {
  "use strict";
  var PL = (root.PetLife = root.PetLife || {});

  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  var n = 0;
  function uid(prefix) {
    n = (n + 1) % 1e6;
    return (prefix || "x") + Date.now().toString(36) + Math.random().toString(36).slice(2, 7) + n.toString(36);
  }
  function pad(v) { return (v < 10 ? "0" : "") + v; }
  /** Date -> "YYYY-MM-DD" in local time. */
  function ymd(d) { d = d || new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  function isYmd(s) { return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(parseYmd(s).getTime()); }
  /** "YYYY-MM-DD" -> Date at local midnight. Bad input gives an invalid Date. */
  function parseYmd(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ""));
    if (!m) return new Date(NaN);
    var d = new Date(+m[1], +m[2] - 1, +m[3]);
    if (d.getMonth() !== +m[2] - 1) return new Date(NaN); // 2026-02-31
    return d;
  }
  function isTime(s) { return typeof s === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(s); }
  /** A day ("YYYY-MM-DD") and a time ("HH:MM") -> Date. */
  function at(day, time) {
    var d = parseYmd(day);
    var t = isTime(time) ? time : "09:00";
    d.setHours(+t.slice(0, 2), +t.slice(3, 5), 0, 0);
    return d;
  }
  function addDays(day, k) {
    var d = parseYmd(day);
    d.setDate(d.getDate() + k);
    return ymd(d);
  }
  function addMonths(day, k) {
    var d = parseYmd(day), want = d.getDate();
    d.setDate(1);
    d.setMonth(d.getMonth() + k);
    var last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(want, last));
    return ymd(d);
  }
  /** Whole days from a to b (b - a), both "YYYY-MM-DD". Safe across daylight-saving changes. */
  function daysBetween(a, b) {
    var x = parseYmd(a), y = parseYmd(b);
    return Math.round((Date.UTC(y.getFullYear(), y.getMonth(), y.getDate()) - Date.UTC(x.getFullYear(), x.getMonth(), x.getDate())) / 86400000);
  }
  /** "Mon, Dec 8" (with the year when it isn't this year). */
  function fmtDate(day, today) {
    var d = parseYmd(day);
    if (isNaN(d.getTime())) return "";
    var t = parseYmd(today || ymd());
    var s = DAYS[d.getDay()] + ", " + MONTHS[d.getMonth()] + " " + d.getDate();
    if (d.getFullYear() !== t.getFullYear()) s += ", " + d.getFullYear();
    return s;
  }
  /** "Today", "Tomorrow", "Yesterday", "in 5 days", "3 days ago". */
  function relDay(day, today) {
    var k = daysBetween(today || ymd(), day);
    if (isNaN(k)) return "";
    if (k === 0) return "today";
    if (k === 1) return "tomorrow";
    if (k === -1) return "yesterday";
    if (k > 1) return k < 60 ? "in " + k + " days" : "on " + fmtDate(day, today);
    return -k < 60 ? -k + " days ago" : "on " + fmtDate(day, today);
  }
  /** "7:30 AM" or "07:30". */
  function fmtTime(t, clock24) {
    if (!isTime(t)) return "";
    if (clock24) return t;
    var h = +t.slice(0, 2), m = t.slice(3, 5);
    return (h % 12 || 12) + ":" + m + (h < 12 ? " AM" : " PM");
  }
  function hhmm(d) { return pad(d.getHours()) + ":" + pad(d.getMinutes()); }
  /** A birthday -> "3 years", "7 months", "2 weeks". */
  function ageText(birthday, today) {
    if (!isYmd(birthday)) return "";
    var days = daysBetween(birthday, today || ymd());
    if (days < 0) return "";
    if (days < 14) return days + (days === 1 ? " day" : " days");
    if (days < 70) return Math.floor(days / 7) + " weeks";
    var b = parseYmd(birthday), t = parseYmd(today || ymd());
    var months = (t.getFullYear() - b.getFullYear()) * 12 + (t.getMonth() - b.getMonth()) - (t.getDate() < b.getDate() ? 1 : 0);
    if (months < 24) return months + " months";
    var years = Math.floor(months / 12);
    return years + " years";
  }
  /** Age in whole years (0 for under one), or null. */
  function ageYears(birthday, today) {
    if (!isYmd(birthday)) return null;
    var days = daysBetween(birthday, today || ymd());
    return days < 0 ? null : Math.floor(days / 365.25);
  }
  var LB_PER_KG = 2.20462;
  function toKg(v, units) { v = Number(v); return units === "lb" ? v / LB_PER_KG : v; }
  function fromKg(kg, units) { return units === "lb" ? kg * LB_PER_KG : kg; }
  /** A number typed with a comma or a dot -> number, or NaN. */
  function num(s) {
    if (typeof s === "number") return s;
    s = String(s == null ? "" : s).trim().replace(",", ".");
    if (!/^-?\d*\.?\d+$/.test(s)) return NaN;
    return parseFloat(s);
  }
  function round(v, places) { var f = Math.pow(10, places || 0); return Math.round(v * f) / f; }
  function plural(k, one, many) { return k + " " + (k === 1 ? one : many || one + "s"); }
  /** Only plain https links are ever opened from the app. */
  function safeHttps(u) { return /^https:\/\/[^\s"'<>]+$/.test(String(u || "")) ? String(u) : ""; }
  /** A phone number made safe for a tel: link (digits, +, *, #). */
  function telHref(p) { var s = String(p || "").replace(/[^\d+*#]/g, ""); return s ? "tel:" + s : ""; }

  PL.util = {
    esc: esc, uid: uid, ymd: ymd, isYmd: isYmd, parseYmd: parseYmd, isTime: isTime, at: at, addDays: addDays,
    addMonths: addMonths, daysBetween: daysBetween, fmtDate: fmtDate, relDay: relDay, fmtTime: fmtTime, hhmm: hhmm,
    ageText: ageText, ageYears: ageYears, toKg: toKg, fromKg: fromKg, num: num, round: round, plural: plural,
    safeHttps: safeHttps, telHref: telHref, MONTHS: MONTHS, DAYS: DAYS,
  };
})(typeof window !== "undefined" ? window : globalThis);
