/*
 * Pet Life core: the data, kept on the phone in localStorage, and the backup file.
 *
 * Every record carries petId, so one phone can keep any number of pets. Nothing here goes online.
 */
(function (root) {
  "use strict";
  var PL = (root.PetLife = root.PetLife || {});

  var VERSION = 1;
  var LISTS = ["pets", "feedings", "fedLog", "meds", "medLog", "vaccines", "visits", "weights", "routines", "routineLog", "foods"];

  function blank() {
    return {
      version: VERSION,
      pets: [], // { id, name, kind, breed, sex, fixed, birthday, birthdayApprox (from "about how old", no birthday shown), color, chip, photo, allergies, notes, vetName, vetPhone, vetAddress, emergencyName, emergencyPhone, insurance, away, createdAt }
      feedings: [], // { id, petId, label, time "HH:MM", food, amount, active }
      fedLog: [], // { id, petId, feedingId, slot "YYYY-MM-DD", at ISO, by, extra: true for a treat or extra meal, note }
      meds: [], // { id, petId, name, dose, how: daily|every|weekly|monthly|asneeded, times [], everyDays, start, end, withFood, left, refillAt, notes, active }
      medLog: [], // { id, petId, medId, slot "YYYY-MM-DD HH:MM" or "", at ISO, given: true|false, by }
      vaccines: [], // { id, petId, name, given, due, vet, lot, notes }
      visits: [], // { id, petId, day, time, clinic, reason, notes, weightKg, cost, done }
      weights: [], // { id, petId, day, kg }
      routines: [], // { id, petId, name, everyDays, last, time, active }
      routineLog: [], // { id, petId, routineId, day, at, by }
      foods: [], // { id, petIds [], name, size, unit, perDay, started, lowDays }
      household: [], // names of people who feed and care, for "who fed?"
      settings: {
        theme: "dark", textSize: "normal", units: "lb", clock24: false, me: "",
        reminders: { on: false, feeding: true, meds: true, health: true, routines: true, food: true, healthTime: "09:00" },
        owner: { name: "", phone: "" }, sitter: { home: "", notes: "" }, welcomed: false, lastBackup: "",
      },
    };
  }

  /** Fills in anything an older or partial copy of the data is missing. Never drops what's there. */
  function normalize(d) {
    var b = blank();
    if (!d || typeof d !== "object" || Array.isArray(d)) return b;
    LISTS.concat(["household"]).forEach(function (k) {
      if (!Array.isArray(d[k])) d[k] = [];
      d[k] = d[k].filter(function (x) { return k === "household" ? typeof x === "string" : x && typeof x === "object"; });
    });
    if (!d.settings || typeof d.settings !== "object" || Array.isArray(d.settings)) d.settings = b.settings;
    Object.keys(b.settings).forEach(function (k) {
      if (d.settings[k] === undefined || d.settings[k] === null && b.settings[k] !== null) d.settings[k] = b.settings[k];
    });
    ["reminders", "owner", "sitter"].forEach(function (k) {
      if (typeof d.settings[k] !== "object" || !d.settings[k]) d.settings[k] = b.settings[k];
      Object.keys(b.settings[k]).forEach(function (kk) { if (d.settings[k][kk] === undefined) d.settings[k][kk] = b.settings[k][kk]; });
    });
    // Pet Life 1.0 kept an AI key and block balance here. The AI is gone, so they are dropped.
    delete d.settings.aiKey; delete d.settings.balance;
    d.pets.forEach(function (p) { if (!p.id) p.id = "p" + Math.random().toString(36).slice(2); if (typeof p.name !== "string") p.name = String(p.name || ""); });
    d.foods.forEach(function (f) { if (!Array.isArray(f.petIds)) f.petIds = f.petId ? [f.petId] : []; });
    d.meds.forEach(function (m) { if (!Array.isArray(m.times)) m.times = []; });
    d.version = VERSION;
    return d;
  }

  /**
   * @param {string} key localStorage key
   * @param {Storage|null} [storage]
   */
  function createStore(key, storage) {
    if (storage === undefined) {
      try { storage = root.localStorage; } catch (e) { storage = null; }
    }
    var data;
    try { data = normalize(JSON.parse((storage && storage.getItem(key)) || "null")); } catch (e) { data = blank(); }

    return {
      get data() { return data; },
      save: function () {
        try { if (storage) storage.setItem(key, JSON.stringify(data)); return true; } catch (e) { return false; }
      },
      /** The backup file's text. */
      backupText: function () {
        var copy = JSON.parse(JSON.stringify(data));
        return JSON.stringify({ app: "Pet Life", kind: "victis-pet-backup", savedAt: new Date().toISOString(), data: copy }, null, 1);
      },
      /** Reads a backup file's text. Throws a plain sentence when it isn't one. */
      parse: parse,
      /** Replaces everything with a backup file's data. */
      restore: function (text) {
        data = parse(text);
        return data;
      },
      /**
       * Adds what a backup file has that this phone doesn't (by id), for a second phone in the family.
       * Nothing already here is changed or removed. Returns how many records came in.
       */
      merge: function (text) {
        var incoming = parse(text), added = 0;
        LISTS.forEach(function (k) {
          var have = {};
          data[k].forEach(function (x) { have[x.id] = true; });
          incoming[k].forEach(function (x) { if (x.id && !have[x.id]) { data[k].push(x); added++; } });
        });
        incoming.household.forEach(function (h) { if (data.household.indexOf(h) < 0) data.household.push(h); });
        return added;
      },
      wipe: function () { data = blank(); },
    };
  }

  function parse(text) {
    var parsed;
    try { parsed = JSON.parse(text); } catch (e) { throw new Error("That file isn't a Pet Life backup."); }
    if (!parsed || parsed.kind !== "victis-pet-backup" || !parsed.data || typeof parsed.data !== "object") throw new Error("That file isn't a Pet Life backup.");
    return normalize(parsed.data);
  }

  PL.store = { createStore: createStore, blank: blank, normalize: normalize, LISTS: LISTS, VERSION: VERSION };
})(typeof window !== "undefined" ? window : globalThis);
