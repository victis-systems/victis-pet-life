// Tests the plain-code parts of Pet Life (no browser): dates, the data and backups, what's due, reminders,
// the safe-food check and the offline pet questions library.
//   npm test
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

globalThis.PetLife = {};
["util", "store", "care", "safety", "sheets", "answers"].forEach((m) => require(path.join(__dirname, "..", "js", "core", m + ".js")));
const { util: U, store: ST, care: C, safety: SF, sheets: SH, answers: AN } = globalThis.PetLife;

function memStorage() {
  const m = {};
  return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; } };
}
function sample() {
  const d = ST.blank();
  d.pets.push({ id: "p1", name: "Biscuit", kind: "dog", breed: "Beagle", birthday: "2021-03-10", sex: "m", fixed: true, vetName: "Oak Vet", vetPhone: "555-0100" });
  d.pets.push({ id: "p2", name: "Miso", kind: "cat", away: false });
  d.feedings.push({ id: "f1", petId: "p1", label: "Breakfast", time: "08:00", food: "kibble", amount: "1 cup" });
  d.feedings.push({ id: "f2", petId: "p1", label: "Dinner", time: "18:00" });
  d.meds.push({ id: "m1", petId: "p1", name: "Ear drops", how: "daily", times: ["09:00", "21:00"], start: "2026-12-01", end: "2026-12-10", left: 10, perDose: 1, refillAt: 3 });
  d.meds.push({ id: "m2", petId: "p2", name: "Flea drops", how: "monthly", times: ["10:00"], start: "2026-11-15" });
  d.vaccines.push({ id: "v1", petId: "p1", name: "Rabies", given: "2023-12-20", due: "2026-12-20" });
  d.vaccines.push({ id: "v0", petId: "p1", name: "rabies", given: "2022-12-20", due: "2023-12-20" });
  d.routines.push({ id: "r1", petId: "p2", name: "Full litter change", everyDays: 7, last: "2026-11-28" });
  d.foods.push({ id: "fd1", petIds: ["p1"], name: "Kibble", size: 30, unit: "lb", perDay: 1, started: "2026-11-10", lowDays: 5 });
  d.weights.push({ id: "w1", petId: "p1", day: "2026-06-01", kg: 10 }, { id: "w2", petId: "p1", day: "2026-12-01", kg: 11.2 });
  return d;
}

test("dates: days between, months and ages", () => {
  assert.equal(U.daysBetween("2026-03-07", "2026-03-09"), 2); // across a clock change in many places
  assert.equal(U.addMonths("2026-01-31", 1), "2026-02-28");
  assert.equal(U.isYmd("2026-02-31"), false);
  assert.equal(U.ageText("2021-03-10", "2026-12-06"), "5 years");
  assert.equal(U.ageText("2026-11-20", "2026-12-06"), "2 weeks");
  assert.equal(U.fmtTime("18:05", false), "6:05 PM");
  assert.equal(U.fmtTime("bad", false), "");
  assert.equal(U.num("2,5"), 2.5);
  assert.ok(isNaN(U.num("2kg")));
  assert.equal(U.telHref("(555) 010-0100"), "tel:5550100100");
  assert.match(U.telHref("javascript:alert(1)"), /^tel:[0-9+*#]*$/);
  assert.equal(U.esc('<img src=x onerror="1">'), "&lt;img src=x onerror=&quot;1&quot;&gt;");
});

test("store: bad saved data never crashes, and old 1.0 data with an AI key still loads", () => {
  const mem = memStorage();
  mem.setItem("k", "{not json");
  let s = ST.createStore("k", mem);
  assert.deepEqual(s.data.pets, []);
  mem.setItem("k", JSON.stringify({ pets: "nope", settings: [1], household: [1, "Sam"] }));
  s = ST.createStore("k", mem);
  assert.deepEqual(s.data.pets, []);
  assert.deepEqual(s.data.household, ["Sam"]);
  assert.equal(s.data.settings.reminders.healthTime, "09:00");
  s.data.pets.push({ id: "p1", name: "Biscuit" });
  const text = s.backupText();
  assert.throws(() => s.parse("{}"), /isn't a Pet Life backup/);
  const s2 = ST.createStore("k2", memStorage());
  s2.restore(text);
  assert.equal(s2.data.pets[0].name, "Biscuit");
  // Pet Life 1.0 saved an AI key and block balance. Its saved data and backups still open, without them.
  const old = { version: 1, pets: [{ id: "p9", name: "Rex", kind: "dog" }], settings: { aiKey: "oldkey", balance: 120, theme: "light", units: "kg" } };
  mem.setItem("old", JSON.stringify(old));
  const s3 = ST.createStore("old", mem);
  assert.equal(s3.data.pets[0].name, "Rex");
  assert.equal(s3.data.settings.theme, "light");
  assert.equal(s3.data.settings.units, "kg");
  assert.ok(!("aiKey" in s3.data.settings) && !("balance" in s3.data.settings));
  const oldBackup = JSON.stringify({ app: "Pet Life", kind: "victis-pet-backup", savedAt: "2026-11-01T00:00:00Z", data: old });
  const s4 = ST.createStore("k4", memStorage());
  s4.restore(oldBackup);
  assert.equal(s4.data.pets[0].name, "Rex");
  assert.ok(!s4.backupText().includes("oldkey"));
  assert.equal(s4.merge(oldBackup), 0);
});

test("store: adding from another phone only adds what's new", () => {
  const a = ST.createStore("a", memStorage()), b = ST.createStore("b", memStorage());
  a.data.pets.push({ id: "p1", name: "Biscuit" });
  a.data.fedLog.push({ id: "l1", petId: "p1", feedingId: "f1", slot: "2026-12-06", at: "2026-12-06T08:00:00Z" });
  b.data.pets.push({ id: "p1", name: "Changed" }, { id: "p9", name: "Rex" });
  b.data.household.push("Sam");
  const added = a.merge(b.backupText(false));
  assert.equal(added, 1);
  assert.equal(a.data.pets.find((p) => p.id === "p1").name, "Biscuit");
  assert.ok(a.data.household.includes("Sam"));
});

test("medicines: doses on a day, logging counts the pack down, undo puts it back", () => {
  const d = sample();
  const now = new Date(2026, 11, 6, 12, 0);
  const doses = C.dosesOn(d, "2026-12-06", now);
  assert.deepEqual(doses.map((x) => x.time), ["09:00", "21:00"]);
  assert.equal(doses[0].late, true);
  assert.equal(doses[1].late, false);
  const l = C.logDose(d, d.meds[0], doses[0].slot, true, "Sam");
  assert.equal(d.meds[0].left, 9);
  assert.equal(C.dosesOn(d, "2026-12-06", now)[0].log.by, "Sam");
  C.logDose(d, d.meds[0], doses[0].slot, false, "Sam"); // changing your mind replaces it
  assert.equal(d.medLog.length, 1);
  assert.equal(d.meds[0].left, 10);
  C.undoDose(d, d.medLog[0]);
  assert.equal(d.medLog.length, 0);
  assert.ok(l);
  assert.equal(C.dosesOn(d, "2026-12-11", now).length, 0); // after the last day
  // Monthly flea drops on the 15th only, and the 31st falls back to the month's end.
  assert.equal(C.doseTimes(d.meds[1], "2026-12-15").length, 1);
  assert.equal(C.doseTimes(d.meds[1], "2026-12-16").length, 0);
  assert.equal(C.doseTimes({ how: "monthly", times: ["10:00"], start: "2026-01-31" }, "2026-02-28").length, 1);
  assert.equal(C.nextDoseDay(d.meds[1], "2026-12-06"), "2026-12-15");
  assert.equal(C.doseTimes({ how: "every", everyDays: 3, start: "2026-12-01", times: ["08:00"] }, "2026-12-07").length, 1);
  assert.equal(C.doseTimes({ how: "every", everyDays: 3, start: "2026-12-01", times: ["08:00"] }, "2026-12-08").length, 0);
  assert.equal(C.doseTimes({ how: "asneeded" }, "2026-12-08").length, 0);
});

test("feeding: a meal is marked once, away pets are left out", () => {
  const d = sample();
  const meals = C.mealsOn(d, "2026-12-06", new Date(2026, 11, 6, 7, 0));
  assert.equal(meals.length, 2);
  const l1 = C.logMeal(d, d.feedings[0], "2026-12-06", "Ana");
  const l2 = C.logMeal(d, d.feedings[0], "2026-12-06", "Sam");
  assert.equal(l1, l2);
  assert.equal(C.lastFed(d, "p1").by, "Ana");
  d.pets[0].away = true;
  assert.equal(C.mealsOn(d, "2026-12-06").length, 0);
});

test("food bag, routines, vaccines and what's coming up", () => {
  const d = sample();
  const left = C.foodLeft(d.foods[0], "2026-12-06");
  assert.deepEqual(left, { left: 4, days: 4, runsOut: "2026-12-10" });
  assert.equal(C.foodLeft({ size: "x", perDay: 1, started: "2026-12-01" }, "2026-12-06"), null);
  assert.equal(C.routineDue(d.routines[0], "2026-12-06"), "2026-12-05");
  const rl = C.logRoutine(d, d.routines[0], "2026-12-06");
  assert.equal(d.routines[0].last, "2026-12-06");
  C.undoRoutine(d, rl);
  assert.equal(d.routines[0].last, "2026-11-28");
  const latest = C.latestVaccines(d, "p1");
  assert.equal(latest.length, 1);
  assert.equal(latest[0].id, "v1");
  assert.equal(C.vaccineState(latest[0], "2026-12-06"), "soon");
  d.meds[0].left = 2;
  const up = C.comingUp(d, "2026-12-06", 30);
  const kinds = up.map((u) => u.kind);
  ["vaccine", "routine", "food", "refill"].forEach((k) => assert.ok(kinds.includes(k), k));
  assert.equal(up[0].urgent, true); // the late litter change comes first
});

test("a birthday shows in what's coming up, but not an age typed as about how old", () => {
  const d = sample();
  d.pets[0].birthday = "2021-12-10";
  assert.ok(C.comingUp(d, "2026-12-06", 30).some((u) => u.kind === "birthday" && u.petId === "p1"));
  // "About 3 years" typed on Dec 6 is kept as 2023-12-06 with birthdayApprox: no "Birthday today, turns 3".
  d.pets[0].birthday = "2023-12-06";
  d.pets[0].birthdayApprox = true;
  assert.ok(!C.comingUp(d, "2026-12-06", 30).some((u) => u.kind === "birthday"));
  const sheet = SH.recordHtml(d, "p1");
  assert.doesNotMatch(sheet, /Born/);
  assert.match(sheet, /About 3 years/);
});

test("reminders: none until turned on, nothing already done, always ends with open the app", () => {
  const d = sample();
  const now = new Date(2026, 11, 6, 8, 30);
  assert.deepEqual(C.reminders(d, now), []);
  d.settings.reminders.on = true;
  let list = C.reminders(d, now, 10, 110);
  assert.ok(list.length > 5 && list.length <= 110);
  assert.equal(list[list.length - 1].id, "keepalive");
  assert.ok(list.every((r, i) => i === 0 || r.at >= list[i - 1].at));
  assert.ok(list.every((r) => r.at > now.getTime()));
  assert.ok(!list.some((r) => r.id === "feed|f1|2026-12-06")); // 8:00 has passed
  assert.ok(list.some((r) => r.id === "med|m1|2026-12-06 09:00"));
  C.logDose(d, d.meds[0], "2026-12-06 09:00", true);
  list = C.reminders(d, now, 10, 110);
  assert.ok(!list.some((r) => r.id === "med|m1|2026-12-06 09:00"));
  assert.ok(list.some((r) => r.id.startsWith("vac|v1|")));
  // A big household stays under the phone's limit.
  for (let i = 0; i < 40; i++) d.feedings.push({ id: "x" + i, petId: "p2", time: "07:" + String(i % 60).padStart(2, "0") });
  list = C.reminders(d, now, 10, 110);
  assert.equal(list.length, 110);
});

test("deleting a pet takes its records, and Undo brings them all back", () => {
  const d = sample();
  const before = JSON.stringify(d);
  const gone = C.removePet(d, "p1");
  assert.equal(d.pets.length, 1);
  assert.equal(d.feedings.length, 0);
  assert.equal(d.foods.length, 0);
  C.restorePet(d, gone);
  assert.equal(d.pets.length, 2);
  assert.equal(JSON.stringify(d).length, before.length);
});

test("safe-food check finds common dangers and narrows to the pet's kind", () => {
  assert.ok(SF.check("grapes", "dog").some((x) => x.name.toLowerCase().includes("grape") && x.forThisPet));
  assert.ok(SF.check("Lily", "cat").some((x) => x.forThisPet));
  const lilyDog = SF.check("lily", "dog");
  assert.ok(lilyDog.length === 0 || lilyDog.every((x) => !x.forThisPet || x.kinds.includes("dog")));
  assert.deepEqual(SF.check("ab", "dog"), []);
  assert.deepEqual(SF.check("<script>", "dog"), []);
  assert.ok(SF.emergencySigns("cat").length > SF.EMERGENCY.length);
  assert.equal(SF.emergencySigns("nope").length, SF.EMERGENCY.length);
});

test("printed pages escape what was typed", () => {
  const d = sample();
  d.pets[0].name = '<img src=x onerror="alert(1)">';
  d.pets[0].photo = "javascript:alert(1)";
  [SH.sitterHtml(d, ["p1"]), SH.recordHtml(d, "p1"), SH.posterHtml(d, "p1", { where: "<b>x</b>", phone: "555" })].forEach((h) => {
    assert.ok(!h.includes("<img src=x"));
    assert.ok(!h.includes("javascript:"));
  });
  assert.match(SH.sitterText(d, ["p1"]), /Feed 8:00 AM/);
});

// ---- Pet questions ------------------------------------------------------------------------------------------

test("pet questions: every entry is complete, short, sourced and has a unique id", () => {
  const ids = new Set(), kinds = C.KINDS.map((k) => k.id), topics = AN.TOPICS.map((t) => t.id);
  assert.ok(AN.ENTRIES.length >= 90, "about 100 entries");
  AN.ENTRIES.forEach((en) => {
    assert.match(en.id, /^[a-z0-9-]+$/, en.id);
    assert.ok(!ids.has(en.id), "duplicate id " + en.id);
    ids.add(en.id);
    assert.ok(en.question.length >= 10 && en.question.endsWith("?"), en.id + " question");
    assert.ok(en.answer.length >= 20 && en.answer.length <= 480, en.id + " answer length " + en.answer.length);
    const sentences = en.answer.split(/[.!?](\s|$)/).filter((x) => x && x.trim()).length;
    assert.ok(sentences >= 1 && sentences <= 4, en.id + " has " + sentences + " sentences");
    assert.ok(Array.isArray(en.kinds) && en.kinds.length && en.kinds.every((k) => kinds.includes(k)), en.id + " kinds");
    assert.ok(topics.includes(en.topic), en.id + " topic");
    assert.match(en.checked, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(en.sources.length >= 1 && en.sources.length <= 2, en.id + " sources");
    en.sources.forEach((s) => {
      assert.match(s.url, /^https:\/\/[a-z0-9.-]+\.[a-z]{2,}\/[^\s"'<>]*$/, en.id + " url");
      assert.ok(s.title && s.site, en.id + " source title and site");
    });
  });
});

test("pet questions: no doses, medicine amounts or diagnosis wording", () => {
  const dose = /\b\d+(\.\d+)?\s*(mg|mcg|µg|ml|cc|iu)\b|\bmg\b|\bml\s*\/\s*kg\b|\bmg\s*\/\s*kg\b|\b(per|a|one|two|half|\d+)\s+(tablet|tablets|pill|pills|capsule|capsules)\b|\btablets?\b|\bdosage\b|\bdose\b|\bdiagnos/i;
  AN.ENTRIES.forEach((en) => {
    assert.ok(!dose.test(en.question + " " + en.answer), en.id);
    assert.ok(!AN.isHealthQuestion(en.question), en.id + " reads as a health question");
  });
});

test("pet questions: search finds sensible answers, by words, synonyms, kind and topic", () => {
  const top = (q, kind, topic) => AN.search(q, kind || "", topic || "").slice(0, 3).map((e) => e.id);
  assert.ok(top("puppy biting").includes("dog-puppy-biting"));
  assert.ok(top("how do I stop my cat scratching the couch").includes("cat-scratch-sofa"));
  assert.ok(top("bunny food").includes("rabbit-diet"));
  assert.ok(top("toilet training puppy").includes("dog-potty-when"));
  assert.ok(top("kitten meals").includes("cat-kitten-meals"));
  assert.ok(top("goldfish bowl").includes("goldfish-bowl"));
  assert.ok(top("stop barking").includes("dog-barking"));
  assert.equal(top("hamster wheel")[0], "hamster-wheel");
  // A kind narrows the answers; no words lists a topic in order.
  assert.ok(AN.search("litter", "cat", "").every((e) => e.kinds.includes("cat")));
  assert.ok(AN.search("", "rabbit", "food").length >= 3 && AN.search("", "rabbit", "food").every((e) => e.topic === "food" && e.kinds.includes("rabbit")));
  assert.deepEqual(AN.search("zzqx blorf", "", ""), []);
  // Only the pet's kind typed with other words isn't a match on its own.
  assert.deepEqual(AN.search("dog quantum", "", ""), []);
  assert.equal(AN.byId("nope"), null);
});

test("pet questions: symptom words bring up the vet card, everyday words don't", () => {
  ["my dog is vomiting", "cat not eating", "rabbit has diarrhea", "my dog ate chocolate", "puppy limping", "lump on my cat",
    "how much ibuprofen medicine for a dog", "bird bleeding", "dog having a seizure", "what dose of benadryl", "my cat is sick",
    "fish gasping at the top", "dog swallowed a sock", "flea treatment", "Is my dog in pain?"].forEach((q) => assert.ok(AN.isHealthQuestion(q), q));
  ["puppy biting", "how often feed kitten", "cat scratching sofa", "goldfish bowl", "crate training", "what goes in an emergency kit",
    "best toys for a dog", "rabbit hay", "", "   "].forEach((q) => assert.ok(!AN.isHealthQuestion(q), q));
});

test("pet questions: the help lines are written as their own pages show them", () => {
  const byName = Object.fromEntries(AN.HELP_LINES.map((x) => [x.name, x]));
  assert.equal(byName["ASPCA Animal Poison Control Center"].phone, "(888) 426-4435");
  assert.equal(byName["Pet Poison Helpline"].phone, "(855) 764-7661");
  AN.HELP_LINES.concat(AN.LOW_COST).forEach((x) => { assert.match(x.url, /^https:\/\//); assert.match(x.note, /fee|low-cost/i); });
});

test("nothing in the app's code can reach the network", () => {
  const fs = require("node:fs");
  const files = ["js/app.js"].concat(fs.readdirSync(path.join(__dirname, "..", "js", "core")).map((f) => "js/core/" + f));
  files.forEach((f) => {
    const src = fs.readFileSync(path.join(__dirname, "..", f), "utf8");
    assert.ok(!/\bfetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket|EventSource|importScripts/.test(src), f);
  });
  assert.ok(!fs.existsSync(path.join(__dirname, "..", "js", "core", "brain.js")));
});
