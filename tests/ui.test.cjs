// Runs the real index.html and scripts in jsdom (no browser, no network) and walks through Pet Life: adding a pet,
// meals, medicines, vaccines, a vet visit, weight, routines, the food bag, Today's buttons and Undo, the sitter sheet,
// the poster, the safe-food check, the pet questions library and its vet card, reminders, household, backups, Back,
// delete and wipe. Then it tries to break it with junk saved data and checks nothing goes online unless Send on
// Report a bug (which goes only to the bug intake) is tapped.
//   npm test
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { JSDOM, VirtualConsole } = require("jsdom");

const root = path.resolve(__dirname, "..");
const KEY = "victis-pet-life";

function open(seed, opts) {
  opts = opts || {};
  let html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  // A closing script tag inside a file's comments (victis-report-bug.js has one) would end the inlined script early.
  html = html.replace(/<script src="([^"]+)"><\/script>/g, (m, src) => "<script>" + fs.readFileSync(path.join(root, src), "utf8").replace(/<\/script/gi, "<\\/script") + "</script>");
  const errors = [], sent = [], downloads = [], native = [];
  const vc = new VirtualConsole();
  vc.on("jsdomError", (err) => { if (!/Not implemented/.test(err.message)) errors.push(err.message); });
  const dom = new JSDOM(html, {
    runScripts: "dangerously",
    url: "http://localhost/",
    pretendToBeVisual: true,
    virtualConsole: vc,
    beforeParse(w) {
      if (seed !== undefined) w.localStorage.setItem(KEY, typeof seed === "string" ? seed : JSON.stringify(seed));
      w.scrollTo = () => {};
      // opts.reply fakes the bug intake for the Report a bug test; everything else fails as if offline.
      w.fetch = (url, o) => { sent.push({ url, opts: o }); return opts.reply ? Promise.resolve(opts.reply(url, o)) : Promise.reject(new Error("offline")); };
      w.XMLHttpRequest = function () { this.open = (m, url) => sent.push({ url, xhr: true }); this.send = () => {}; this.setRequestHeader = () => {}; };
      w.navigator.sendBeacon = (url) => { sent.push({ url, beacon: true }); return true; };
      w.URL.createObjectURL = (blob) => { downloads.push(blob); return "blob:x"; };
      w.URL.revokeObjectURL = () => {};
      w.addEventListener("error", (e) => errors.push(e.message));
      if (opts.native) {
        w.Capacitor = {
          isNativePlatform: () => true,
          nativePromise: (plugin, method, args) => {
            native.push({ plugin, method, args });
            if (method === "allowNotifications") return Promise.resolve({ granted: true });
            if (method === "takeAction") return Promise.resolve(opts.action ? { action: opts.action } : {});
            return Promise.resolve({});
          },
        };
      }
    },
  });
  const w = dom.window, d = w.document;
  open.all.push(w);
  return {
    w, d, errors, sent, downloads, native,
    click(sel) { const el = d.querySelector(sel); assert.ok(el, "missing " + sel); el.click(); },
    clickText(sel, text) { const el = [...d.querySelectorAll(sel)].find((x) => x.textContent.includes(text)); assert.ok(el, "missing " + sel + " with " + text); el.click(); },
    set(id, v) { const el = d.getElementById(id); assert.ok(el, "missing #" + id); if (el.type === "checkbox") el.checked = v; else el.value = v; el.dispatchEvent(new w.Event("input", { bubbles: true })); el.dispatchEvent(new w.Event("change", { bubbles: true })); },
    text() { return d.getElementById("app").textContent.replace(/\s+/g, " "); },
    sheet() { return d.getElementById("sheet").textContent.replace(/\s+/g, " "); },
    toast() { return d.getElementById("toast").hidden ? "" : d.getElementById("toast").textContent; },
    stored() { return JSON.parse(w.localStorage.getItem(KEY)); },
  };
}
open.all = [];
test.after(() => open.all.forEach((w) => w.close()));
const tick = (ms) => new Promise((r) => setTimeout(r, ms || 0));

test("a first pet, end to end", async () => {
  const a = open();
  assert.match(a.text(), /Add your first pet/);
  a.click('[data-act="pet-new"]');
  assert.match(a.sheet(), /Pet details/);
  a.click('[data-act="pet-save"]');
  assert.match(a.sheet(), /Give your pet a name/);
  a.set("s-name", "Biscuit");
  a.set("s-kind", "dog");
  a.set("s-breed", "Beagle");
  a.set("s-age", "lots");
  a.click('[data-act="pet-save"]');
  assert.match(a.sheet(), /number of years/);
  assert.equal(a.d.getElementById("s-name").value, "Biscuit"); // what was typed stays after an error
  a.set("s-age", "3");
  a.set("s-vetphone", "555-0100");
  a.click('[data-act="pet-save"]');
  assert.ok(a.d.getElementById("sheet").hidden);
  assert.match(a.text(), /Biscuit is added/);
  const pet = a.stored().pets[0];
  assert.equal(pet.name, "Biscuit");
  assert.ok(U_isYmd(pet.birthday));

  // A meal, then Fed on Today, then Undo.
  a.click('[data-act="section"][data-id="feeding"]');
  a.click('[data-act="meal-new"]');
  a.set("s-label", "Breakfast");
  a.set("s-time", "00:01");
  a.set("s-food", "kibble");
  a.click('[data-act="meal-save"]');
  a.click('#nav [data-tab="today"]');
  assert.match(a.text(), /Breakfast/);
  a.click('[data-act="meal-fed"]');
  assert.match(a.text(), /Fed/);
  assert.equal(a.stored().fedLog.length, 1);
  a.click('[data-act="meal-undo"]');
  assert.equal(a.stored().fedLog.length, 0);
  a.click('[data-act="extra-meal"]');
  a.click('[data-extrapick="Treat"]');
  a.click('[data-act="extra-save"]');
  assert.equal(a.stored().fedLog[0].note, "Treat");

  // A medicine with two times. A bad "every" number is caught.
  a.click('[data-act="pet-open"]');
  a.click('[data-act="section"][data-id="meds"]');
  a.click('[data-act="med-new"]');
  a.set("s-name", "Ear drops");
  a.set("s-how", "every");
  assert.equal(a.d.querySelector('[data-show-how="every"]').hidden, false);
  a.set("s-every", "0");
  a.click('[data-act="med-save"]');
  assert.match(a.sheet(), /from 1 to 365/);
  a.set("s-how", "daily");
  a.set("s-t0", "00:02");
  a.set("s-t1", "23:58");
  a.set("s-left", "10");
  a.set("s-refill", "9");
  a.click('[data-act="med-save"]');
  const med = a.stored().meds[0];
  assert.deepEqual(med.times, ["00:02", "23:58"]);
  a.click('#nav [data-tab="today"]');
  a.click('[data-act="dose-give"]');
  assert.equal(a.stored().meds[0].left, 9);
  assert.match(a.toast(), /refill/i);
  a.click('#toast [data-act="undo"]');
  assert.equal(a.stored().meds[0].left, 10);
  assert.equal(a.stored().medLog.length, 0);

  // As-needed needs no time.
  a.click('[data-act="pet-open"]');
  a.click('[data-act="section"][data-id="meds"]');
  a.click('[data-act="med-new"]');
  a.set("s-name", "Calming chew");
  a.set("s-how", "asneeded");
  a.set("s-t0", "");
  a.click('[data-act="med-save"]');
  assert.equal(a.stored().meds.length, 2);
  a.click('[data-act="dose-now"]');
  assert.equal(a.stored().medLog.length, 1);
  a.click('[data-act="med-history"][data-id="' + a.stored().meds[1].id + '"]');
  assert.match(a.sheet(), /Given/);
  a.click('[data-act="dose-del"]');
  assert.equal(a.stored().medLog.length, 0);
  a.click('[data-act="close-sheet-btn"]');

  // Vaccine due in a year, a visit with a weight, a weight, a routine, food.
  a.click('[data-act="section"][data-id="health"]');
  a.click('[data-act="vac-new"]');
  a.set("s-name", "Rabies");
  a.click('[data-act="due-in"][data-years="1"]');
  assert.ok(U_isYmd(a.d.getElementById("s-due").value));
  a.click('[data-act="vac-save"]');
  assert.match(a.text(), /Rabies/);
  a.click('[data-act="visit-new"]');
  a.set("s-weight", "heavy");
  a.click('[data-act="visit-save"]');
  assert.match(a.sheet(), /should be a number/);
  a.set("s-weight", "24,5");
  a.set("s-reason", "Checkup");
  a.click('[data-act="visit-save"]');
  assert.equal(a.stored().weights.length, 1);
  assert.ok(Math.abs(a.stored().weights[0].kg - 11.113) < 0.01);
  a.click('[data-act="section"][data-id="weight"]');
  a.click('[data-act="weight-new"]');
  a.set("s-day", "2026-01-01");
  a.set("s-weight", "20");
  a.click('[data-act="weight-save"]');
  assert.match(a.text(), /Up|Down|No change/);
  assert.ok(a.d.querySelector("svg.chart"));
  a.click('[data-act="section"][data-id="routines"]');
  a.click('[data-act="routine-new"]');
  a.click("[data-routinepick]");
  assert.ok(a.d.getElementById("s-name").value);
  a.click('[data-act="routine-save"]');
  a.click('[data-act="routine-done"]');
  assert.ok(a.stored().routines[0].last);
  a.click('[data-act="section"][data-id="feeding"]');
  a.click('[data-act="food-new"]');
  a.set("s-name", "Kibble");
  a.set("s-size", "30");
  a.set("s-per", "1");
  a.click('[data-act="food-save"]');
  assert.match(a.text(), /left/);

  // Share and print.
  a.click('[data-act="section"][data-id="overview"]');
  a.click('[data-act="sitter"]');
  a.d.querySelectorAll("[data-sitterpet]").forEach((x) => { x.checked = false; });
  a.click('[data-act="sitter-file"]');
  assert.match(a.sheet(), /Tick at least one pet/);
  a.d.querySelector("[data-sitterpet]").checked = true;
  a.set("s-phone", "555-0199");
  a.click('[data-act="sitter-file"]');
  assert.equal(a.downloads.length, 1);
  assert.equal(a.stored().settings.owner.phone, "555-0199");
  a.click('[data-act="sitter-print"]');
  assert.ok(a.d.getElementById("print-frame"));
  a.click('[data-act="close-sheet-btn"]');
  a.click('[data-act="poster"]');
  a.set("s-phone", "");
  a.click('[data-act="poster-file"]');
  assert.match(a.sheet(), /Add a phone number/);
  a.set("s-phone", "555-0199");
  a.click('[data-act="poster-file"]');
  assert.equal(a.downloads.length, 2);
  a.click('[data-act="close-sheet-btn"]');
  a.click('[data-act="record"]');
  a.click('[data-act="share-file"]');
  assert.equal(a.downloads.length, 3);
  a.click('[data-act="close-sheet-btn"]');

  // Coming up opens the right thing.
  a.click('#nav [data-tab="today"]');
  a.d.querySelectorAll('[data-act="up-open"]').forEach((b, i) => {
    a.click('#nav [data-tab="today"]');
    const now = a.d.querySelectorAll('[data-act="up-open"]')[i];
    if (now) now.click();
    if (!a.d.getElementById("sheet").hidden) a.click('[data-act="close-sheet-btn"]');
  });
  await tick(20);
  assert.deepEqual(a.errors, []);
  assert.equal(a.sent.length, 0, "nothing goes online");
});

function U_isYmd(s) { return /^\d{4}-\d{2}-\d{2}$/.test(s); }

test("Pet questions: search, topics, an answer with its source links, and Back", async () => {
  const seed = { pets: [{ id: "p1", name: "Miso", kind: "cat" }] };
  const a = open(seed);
  a.click('#nav [data-tab="ask"]');
  assert.match(a.d.querySelector("#app h1").textContent, /Pet questions/);
  // The kind is picked from the pets.
  assert.equal(a.d.querySelector('[data-libkind="cat"]').getAttribute("aria-pressed"), "true");
  // Browse a topic.
  a.click('[data-libtopic="food"]');
  const qs = [...a.d.querySelectorAll("[data-libopen]")].map((b) => b.getAttribute("data-libopen"));
  assert.ok(qs.length >= 3 && qs.includes("cat-feed-often"));
  assert.ok(!qs.includes("dog-puppy-meals"), "only cat answers for a cat");
  a.click('[data-act="lib-topics"]');
  // Search by words; typing keeps the box (no full redraw).
  const box = a.d.getElementById("lib-q");
  a.set("lib-q", "scratching the couch");
  assert.equal(a.d.getElementById("lib-q"), box);
  assert.match(a.d.getElementById("lib-out").textContent, /scratching the sofa/);
  assert.equal(a.d.getElementById("health-card"), null);
  a.click('[data-libopen="cat-scratch-sofa"]');
  assert.match(a.text(), /scratching post/);
  const links = [...a.d.querySelectorAll("#app a[target=_blank]")];
  assert.ok(links.length >= 1);
  links.forEach((l) => {
    assert.match(l.getAttribute("href"), /^https:\/\//);
    assert.equal(l.getAttribute("rel"), "noopener noreferrer");
    assert.match(l.textContent, /Read the full article · PDSA/);
  });
  // Android Back closes the answer first, then goes to Today.
  assert.equal(a.w.petLifeBack(), true);
  assert.ok(a.d.getElementById("lib-q"));
  assert.equal(a.d.getElementById("lib-q").value, "scratching the couch");
  assert.equal(a.w.petLifeBack(), true);
  assert.match(a.d.querySelector("#app h1").textContent, /Today/);
  // Any pet shows every kind.
  a.click('#nav [data-tab="ask"]');
  a.click('[data-libkind=""]');
  a.set("lib-q", "puppy biting");
  assert.ok(a.d.querySelector('[data-libopen="dog-puppy-biting"]'));
  await tick(20);
  assert.equal(a.sent.length, 0);
  assert.deepEqual(a.errors, []);
});

test("Pet questions: a health question gets the vet card, the emergency signs and the poison lines, never an answer", async () => {
  const seed = { pets: [{ id: "p1", name: "Biscuit", kind: "dog", vetName: "Oak Vet", vetPhone: "555-0100", emergencyName: "City ER", emergencyPhone: "555-0199" }] };
  const a = open(seed);
  a.click('#nav [data-tab="ask"]');
  a.set("lib-q", "my dog keeps vomiting");
  const card = a.d.getElementById("health-card");
  assert.ok(card, "the vet card shows");
  const t = card.textContent;
  assert.match(t, /This sounds like a health question/);
  assert.match(t, /Call your local vet/);
  assert.match(t, /emergency vet now/);
  assert.match(t, /bloat/i, "the dog's emergency signs from safety.js");
  assert.match(t, /\(888\) 426-4435/);
  assert.match(t, /\(855\) 764-7661/);
  assert.match(t, /fee/i);
  assert.ok(card.querySelector('a[href="tel:5550100"]') && card.querySelector('a[href="tel:5550199"]'));
  assert.ok(card.querySelector('a[href="tel:8884264435"]') && card.querySelector('a[href="tel:8557647661"]'));
  // Words that only match the pet's kind bring up no everyday answers under it.
  assert.equal(a.d.querySelectorAll("#lib-out [data-libopen]").length, 0);
  // Everyday words take the card away again.
  a.set("lib-q", "crate training");
  assert.equal(a.d.getElementById("health-card"), null);
  // Safe check and the call-a-vet list still work.
  a.set("safe-q", "grapes");
  assert.match(a.d.getElementById("safe-out").textContent, /Grape/i);
  a.set("safe-q", "zzzz");
  assert.match(a.d.getElementById("safe-out").textContent, /Not on Pet Life/);
  assert.ok(a.d.querySelector('a[href="tel:5550100"]'));
  await tick(20);
  assert.equal(a.sent.length, 0);
  assert.deepEqual(a.errors, []);
});

test("More: reminders reach the phone, household, units, backups and wipe", async () => {
  const a = open({ pets: [{ id: "p1", name: "Biscuit", kind: "dog" }], feedings: [{ id: "f1", petId: "p1", time: "23:59", label: "Late snack" }] }, { native: true });
  await tick(400);
  a.click('#nav [data-tab="more"]');
  a.set("rem-on", true);
  await tick(700);
  const upd = a.native.filter((n) => n.method === "update").pop();
  assert.ok(upd.args.reminders.length >= 2);
  assert.equal(upd.args.reminders[upd.args.reminders.length - 1].id, "keepalive");
  assert.ok(a.native.some((n) => n.method === "allowNotifications"));
  a.set("hh-name", "Sam");
  a.click('[data-act="hh-add"]');
  assert.deepEqual(a.stored().household, ["Sam"]);
  assert.equal(a.stored().settings.me, "Sam");
  a.click('[data-look-units="kg"]');
  assert.equal(a.stored().settings.units, "kg");
  a.click('[data-look-clock="24"]');
  assert.equal(a.stored().settings.clock24, true);
  a.click('[data-look-theme="light"]');
  assert.equal(a.d.documentElement.getAttribute("data-theme"), "light");
  a.click('[data-act="backup-save"]');
  const text = await new Promise((res) => { const r = new a.w.FileReader(); r.onload = () => res(String(r.result)); r.readAsText(a.downloads[0]); });
  assert.match(text, /victis-pet-backup/);
  assert.match(a.text(), /Backup saved/);

  // Add from another phone, then a junk file.
  const other = JSON.parse(text);
  other.data.pets.push({ id: "p2", name: "Miso", kind: "cat" });
  const inp = a.d.getElementById("f-merge");
  Object.defineProperty(inp, "files", { value: [new a.w.File([JSON.stringify(other)], "b.json", { type: "application/json" })], configurable: true });
  inp.dispatchEvent(new a.w.Event("change", { bubbles: true }));
  await tick(50);
  assert.equal(a.stored().pets.length, 2);
  assert.match(a.text(), /Added 1 record/);
  const inp2 = a.d.getElementById("f-restore");
  Object.defineProperty(inp2, "files", { value: [new a.w.File(["not a backup"], "x.json")], configurable: true });
  inp2.dispatchEvent(new a.w.Event("change", { bubbles: true }));
  await tick(50);
  assert.match(a.text(), /isn't a Pet Life backup/);
  assert.equal(a.stored().pets.length, 2);

  // Back closes the top layer first.
  a.click('[data-act="help"]');
  assert.equal(a.w.petLifeBack(), true);
  assert.ok(a.d.getElementById("sheet").hidden);
  assert.equal(a.w.petLifeBack(), true);
  assert.match(a.text(), /Today/);
  assert.equal(a.w.petLifeBack(), false);

  a.click('#nav [data-tab="more"]');
  a.click('[data-act="wipe"]');
  a.click('[data-act="confirm-yes"]');
  assert.equal(a.stored().pets.length, 0);
  assert.match(a.text(), /Add your first pet/);
  assert.deepEqual(a.errors, []);
  assert.ok(!a.sent.length);
});

test("delete a pet with Undo, and mark one not at home", () => {
  const a = open({ pets: [{ id: "p1", name: "Biscuit", kind: "dog" }, { id: "p2", name: "Miso", kind: "cat" }], feedings: [{ id: "f1", petId: "p1", time: "08:00" }] });
  a.click('#nav [data-tab="pets"]');
  a.clickText('[data-act="pet-open"]', "Biscuit");
  a.click('[data-act="pet-delete"]');
  a.click('[data-act="confirm-yes"]');
  assert.equal(a.stored().pets.length, 1);
  assert.equal(a.stored().feedings.length, 0);
  a.click('#toast [data-act="undo"]');
  assert.equal(a.stored().pets.length, 2);
  assert.equal(a.stored().feedings.length, 1);
  a.clickText('[data-act="pet-open"]', "Miso");
  a.click('[data-act="pet-away"]');
  assert.match(a.text(), /not at home/i);
  a.click('[data-act="pet-home"]');
  assert.equal(a.stored().pets.find((p) => p.id === "p2").away, false);
  assert.deepEqual(a.errors, []);
});

test("junk saved data never crashes any screen or form", async () => {
  const junk = {
    pets: [
      { id: "p1", name: '<img src=x onerror="window.__pwned=1">', kind: "dragon", birthday: "2099-99-99", photo: "javascript:alert(1)", vetPhone: "javascript:alert(1)", fixed: "maybe", allergies: "<b>x</b>" },
      { id: "p2", name: 42, kind: null, away: "yes" },
      null, "text", { name: "no id" },
    ],
    feedings: [{ id: "f1", petId: "p1", time: "25:99" }, { id: "f2", petId: "p1", time: "08:00", label: { a: 1 } }, { id: "f3", petId: "nobody", time: "09:00" }],
    meds: [{ id: "m1", petId: "p1", how: "weird", times: "08:00", start: "bad", left: "ten", refillAt: null }, { id: "m2", petId: "p1", how: "every", everyDays: -5, times: ["08:00"] }, { id: "m3", petId: "p1", how: "monthly", times: [], start: "2026-02-30" }],
    medLog: [{ id: "l", medId: "m2", slot: 5, at: "never" }],
    fedLog: [{ id: "fl", petId: "p1", at: "nope", extra: true }],
    vaccines: [{ id: "v1", petId: "p1", name: null, due: "soon" }, { id: "v2", petId: "p1", name: "Rabies", due: "2000-01-01" }],
    visits: [{ id: "vi", petId: "p1", day: "2026-12-07", time: "99:00" }, { id: "vi2", petId: "p1" }],
    weights: [{ id: "w1", petId: "p1", day: "2026-01-01", kg: "heavy" }, { id: "w2", petId: "p1", day: "2026-02-01", kg: 0 }, { id: "w3", petId: "p1", day: "2026-03-01", kg: 5 }, { id: "w4", petId: "p1", day: "2026-03-01", kg: 5 }],
    routines: [{ id: "r1", petId: "p1", everyDays: "x", last: "2026-13-01" }],
    foods: [{ id: "fd", petIds: "p1", size: -1, perDay: 0 }, { id: "fd2", petIds: ["p1"], size: 10, perDay: 100, started: "2026-01-01" }],
    household: ["Sam", 7, null],
    settings: { reminders: "on", units: "stones", theme: 5, textSize: "huge", owner: null, me: { x: 1 } },
  };
  const a = open(junk, { native: true });
  await tick(400);
  const kinds = ["today", "pets", "ask", "more"];
  kinds.forEach((k) => { a.click('#nav [data-tab="' + k + '"]'); });
  a.click('#nav [data-tab="pets"]');
  const ids = [...a.d.querySelectorAll('[data-act="pet-open"]')].map((b) => b.getAttribute("data-id"));
  for (const id of ids) {
    a.click('#nav [data-tab="pets"]');
    a.click('[data-act="pet-open"][data-id="' + id + '"]');
    for (const s of ["overview", "feeding", "meds", "health", "weight", "routines"]) {
      a.click('[data-act="section"][data-id="' + s + '"]');
      // Open every form on this page, then close it.
      const acts = [...new Set([...a.d.querySelectorAll("#app [data-act]")].map((b) => b.getAttribute("data-act")))].filter((x) => /-(new|edit|history)$|^(sitter|record|poster)$/.test(x));
      for (const act of acts) {
        a.click('#app [data-act="' + act + '"]');
        if (!a.d.getElementById("sheet").hidden) a.click('[data-act="close-sheet-btn"]');
      }
    }
  }
  a.click('#nav [data-tab="today"]');
  [...a.d.querySelectorAll('#app [data-act="meal-fed"], #app [data-act="dose-give"], #app [data-act="routine-done"]')].forEach((b) => { if (b.isConnected) b.click(); });
  await tick(700);
  assert.equal(a.w.__pwned, undefined);
  assert.equal(a.d.querySelector("#app img[src=x]"), null);
  assert.equal(a.d.querySelector('a[href^="javascript"]'), null);
  assert.deepEqual(a.errors, []);
  assert.equal(a.sent.length, 0);
});

test("a broken saved copy opens as a fresh app", () => {
  const a = open("{broken");
  assert.match(a.text(), /Add your first pet/);
  assert.deepEqual(a.errors, []);
});

test("a tap on a reminder opens Today", async () => {
  const a = open({ pets: [{ id: "p1", name: "Biscuit", kind: "dog" }] }, { native: true, action: "health" });
  a.click('#nav [data-tab="more"]');
  a.d.dispatchEvent(new a.w.Event("visibilitychange"));
  await tick(20);
  assert.match(a.d.querySelector("#app h1").textContent, /Today/);
  assert.deepEqual(a.errors, []);
});

test("Report a bug: nothing goes online until Send, then only the bug intake; offline it waits", async () => {
  let online = true;
  const a = open({ pets: [{ id: "p1", name: "Biscuit", kind: "dog" }] }, { reply: () => ({ ok: true, status: 202 }) });
  Object.defineProperty(a.w.navigator, "onLine", { configurable: true, get: () => online });
  const vrb = (sel) => a.d.querySelector(".vrb " + sel);
  const write = (words) => { const ta = a.d.getElementById("vrb-text"); assert.ok(ta, "the report screen is open"); ta.value = words; ta.dispatchEvent(new a.w.Event("input", { bubbles: true })); };
  a.click('#nav [data-tab="more"]');
  assert.ok(a.w.VictisReportBug, "the kit is loaded");
  a.click('[data-act="report-bug"]');
  assert.equal(vrb(".vrb-send").disabled, true, "Send is off until there are real words");
  write("Marked a meal as fed and Today did not change.");
  assert.match(vrb(".vrb-what").textContent, /Pet Life/);
  assert.match(vrb(".vrb-what").textContent, /1\.1\.0/);
  assert.equal(a.sent.length, 0, "nothing goes before Send");
  vrb(".vrb-send").click();
  await tick(50);
  assert.equal(a.sent.length, 1);
  assert.equal(a.sent[0].url, "https://bugs.victis.systems/report");
  assert.equal(a.sent[0].opts.method, "POST");
  const body = JSON.parse(a.sent[0].opts.body);
  assert.deepEqual(Object.keys(body).sort(), ["android", "app", "description", "version"]);
  assert.deepEqual([body.app, body.version, body.description], ["victis-pet-life", "1.1.0", "Marked a meal as fed and Today did not change."]);
  assert.doesNotMatch(a.sent[0].opts.body, /Biscuit/, "no pet name");
  assert.match(vrb("[role=status]").textContent, /it is sent/);
  assert.equal(a.w.petLifeBack(), true, "Back closes the report screen first");
  assert.equal(a.d.querySelector(".vrb-back"), null);
  assert.match(a.d.querySelector("#app h1").textContent, /More/, "and More stays open");

  // Offline: it waits on the phone, then goes when the phone is back online.
  online = false;
  a.click('[data-act="report-bug"]');
  write("The pet sitter sheet leaves out the evening dose.");
  vrb(".vrb-send").click();
  await tick(50);
  assert.equal(a.sent.length, 1, "nothing tried while offline");
  assert.equal(a.w.VictisReportBug.pendingCount(), 1);
  assert.match(vrb("[role=status]").textContent, /offline/);
  online = true;
  a.w.dispatchEvent(new a.w.Event("online"));
  await tick(50);
  assert.equal(a.sent.length, 2);
  assert.equal(JSON.parse(a.sent[1].opts.body).description, "The pet sitter sheet leaves out the evening dose.");
  assert.equal(a.w.VictisReportBug.pendingCount(), 0);
  assert.ok(a.sent.every((x) => x.url === "https://bugs.victis.systems/report"), "only the bug intake");
  assert.deepEqual(a.errors, []);
});
