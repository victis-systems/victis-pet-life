/*
 * Pet Life core: the pages the app prints or shares. A pet sitter sheet (feeding, medicines, vet, emergency), a
 * health record for a new vet or boarding, and a lost pet poster. Each comes as a stand-alone HTML page (for
 * printing or "Save as PDF") and, where it helps, as plain text to copy into a message. All made on the phone.
 */
(function (root) {
  "use strict";
  var PL = (root.PetLife = root.PetLife || {});
  var U = PL.util, C = PL.care;
  var e = U.esc;

  var PAGE_CSS = "body{font:15px/1.45 -apple-system,'Segoe UI',Roboto,'Noto Sans',sans-serif;color:#111;margin:24px;}" +
    "h1{font-size:24px;margin:0 0 4px}h2{font-size:18px;margin:18px 0 6px;border-bottom:2px solid #c2622b;padding-bottom:3px}" +
    "h3{font-size:15px;margin:12px 0 4px}table{border-collapse:collapse;width:100%;margin:4px 0 8px}" +
    "td,th{border:1px solid #ccc;padding:5px 7px;text-align:left;vertical-align:top}th{background:#f4ece6}" +
    ".soft{color:#555}.pet{page-break-inside:avoid;margin-bottom:14px}.photo{float:right;width:110px;height:110px;object-fit:cover;border-radius:10px;margin:0 0 8px 12px}" +
    ".warn{background:#fdecea;border:1px solid #e6a39b;padding:8px 10px;border-radius:8px}.foot{margin-top:18px;font-size:12px;color:#666}";

  function page(title, body) {
    return "<!DOCTYPE html><html><head><meta charset=\"utf-8\"><title>" + e(title) + "</title><style>" + PAGE_CSS + "</style></head><body>" + body +
      "<p class=\"foot\">Made with Pet Life on " + e(U.fmtDate(U.ymd())) + ".</p></body></html>";
  }
  function photo(p) { return p.photo && /^data:image\/(png|jpeg|webp);base64,/.test(p.photo) ? '<img class="photo" src="' + p.photo + '" alt="">' : ""; }
  function line(label, value) { return value ? "<b>" + e(label) + ":</b> " + e(value) + "<br>" : ""; }
  function petLine(p, d) {
    var k = C.kind(p.kind);
    var bits = [p.breed || k.label, p.sex === "f" ? "female" : p.sex === "m" ? "male" : "", U.ageText(p.birthday)];
    var w = C.weightsOf(d, p.id);
    if (w.length) bits.push(weightText(w[w.length - 1].kg, d.settings.units));
    return bits.filter(Boolean).join(", ");
  }
  function weightText(kg, units) {
    var v = U.fromKg(Number(kg), units);
    return U.round(v, v < 2 ? 2 : 1) + " " + (units === "lb" ? "lb" : "kg");
  }

  /** The pet sitter sheet for the chosen pets. */
  function sitterHtml(d, petIds) {
    var s = d.settings, c24 = s.clock24, today = U.ymd();
    var pets = d.pets.filter(function (p) { return petIds.indexOf(p.id) >= 0; });
    var body = "<h1>Pet sitter sheet</h1>";
    if (s.owner.name || s.owner.phone) body += "<p>" + line("Owner", s.owner.name) + line("Phone", s.owner.phone) + "</p>";
    if (s.sitter.home) body += "<h3>Around the home</h3><p>" + e(s.sitter.home).replace(/\n/g, "<br>") + "</p>";
    pets.forEach(function (p) {
      body += '<div class="pet">' + photo(p) + "<h2>" + e(p.name || C.kind(p.kind).label) + "</h2><p class=\"soft\">" + e(petLine(p, d)) + "</p>";
      if (p.allergies) body += '<p class="warn"><b>Allergies and never give:</b> ' + e(p.allergies) + "</p>";
      var meals = d.feedings.filter(function (f) { return f.petId === p.id && f.active !== false; }).sort(function (a, b) { return a.time < b.time ? -1 : 1; });
      if (meals.length) {
        body += "<h3>Feeding</h3><table><tr><th>When</th><th>What</th><th>How much</th></tr>";
        meals.forEach(function (f) { body += "<tr><td>" + e(U.fmtTime(f.time, c24)) + (f.label ? " (" + e(f.label) + ")" : "") + "</td><td>" + e(f.food || "") + "</td><td>" + e(f.amount || "") + "</td></tr>"; });
        body += "</table>";
      }
      var meds = d.meds.filter(function (m) { return m.petId === p.id && m.active !== false && (!U.isYmd(m.end) || U.daysBetween(today, m.end) >= 0); });
      if (meds.length) {
        body += "<h3>Medicines</h3><table><tr><th>Medicine</th><th>When</th><th>Notes</th></tr>";
        meds.forEach(function (m) { body += "<tr><td>" + e(C.medText(m)) + "</td><td>" + e(C.howText(m, c24)) + "</td><td>" + e([m.withFood ? "With food" : "", m.notes || ""].filter(Boolean).join(". ")) + "</td></tr>"; });
        body += "</table>";
      }
      var rts = d.routines.filter(function (r) { return r.petId === p.id && r.active !== false; });
      if (rts.length) body += "<h3>Routines</h3><p>" + rts.map(function (r) { return e(r.name) + " (every " + e(U.plural(Math.max(1, Math.round(Number(r.everyDays) || 7)), "day")) + ", next " + e(U.fmtDate(C.routineDue(r, today))) + ")"; }).join("<br>") + "</p>";
      if (p.notes) body += "<h3>Good to know</h3><p>" + e(p.notes).replace(/\n/g, "<br>") + "</p>";
      body += "<h3>Vet</h3><p>" + line("Vet", p.vetName) + line("Phone", p.vetPhone) + line("Address", p.vetAddress) + line("Emergency vet", p.emergencyName) + line("Emergency phone", p.emergencyPhone) + line("Microchip", p.chip) + line("Insurance", p.insurance) + "</p>";
      body += "</div>";
    });
    if (s.sitter.notes) body += "<h2>Notes</h2><p>" + e(s.sitter.notes).replace(/\n/g, "<br>") + "</p>";
    body += '<h2>In an emergency</h2><p>Call the vet or the emergency vet above. If a pet ate something it shouldn\'t, call right away, even if it seems fine, and have the packaging with you.</p>';
    return page("Pet sitter sheet", body);
  }

  function sitterText(d, petIds) {
    var s = d.settings, c24 = s.clock24, today = U.ymd(), out = ["PET SITTER SHEET"];
    if (s.owner.name || s.owner.phone) out.push("Owner: " + [s.owner.name, s.owner.phone].filter(Boolean).join(", "));
    if (s.sitter.home) out.push("", "Around the home:", s.sitter.home);
    d.pets.filter(function (p) { return petIds.indexOf(p.id) >= 0; }).forEach(function (p) {
      out.push("", "== " + (p.name || C.kind(p.kind).label) + " (" + petLine(p, d) + ")");
      if (p.allergies) out.push("ALLERGIES / NEVER GIVE: " + p.allergies);
      d.feedings.filter(function (f) { return f.petId === p.id && f.active !== false; }).sort(function (a, b) { return a.time < b.time ? -1 : 1; }).forEach(function (f) {
        out.push("Feed " + U.fmtTime(f.time, c24) + (f.label ? " (" + f.label + ")" : "") + ": " + [f.amount, f.food].filter(Boolean).join(" "));
      });
      d.meds.filter(function (m) { return m.petId === p.id && m.active !== false && (!U.isYmd(m.end) || U.daysBetween(today, m.end) >= 0); }).forEach(function (m) {
        out.push("Medicine: " + C.medText(m) + ", " + C.howText(m, c24) + (m.withFood ? ", with food" : "") + (m.notes ? ". " + m.notes : ""));
      });
      if (p.notes) out.push("Good to know: " + p.notes);
      var vet = [p.vetName, p.vetPhone].filter(Boolean).join(", ");
      if (vet) out.push("Vet: " + vet);
      var er = [p.emergencyName, p.emergencyPhone].filter(Boolean).join(", ");
      if (er) out.push("Emergency vet: " + er);
      if (p.chip) out.push("Microchip: " + p.chip);
    });
    if (s.sitter.notes) out.push("", "Notes: " + s.sitter.notes);
    return out.join("\n");
  }

  /** A pet's health record: details, vaccines, medicines, weights and vet visits. */
  function recordHtml(d, petId) {
    var p = C.petById(d, petId);
    if (!p) return page("Health record", "<p>No pet.</p>");
    var c24 = d.settings.clock24, units = d.settings.units;
    var body = photo(p) + "<h1>" + e(p.name || C.kind(p.kind).label) + "</h1><p class=\"soft\">" + e(petLine(p, d)) + "</p><p>" +
      line("Kind", C.kind(p.kind).label) + line("Breed", p.breed) + (p.birthdayApprox ? line("Age", U.isYmd(p.birthday) ? "About " + U.ageText(p.birthday) : "") : line("Born", U.isYmd(p.birthday) ? U.fmtDate(p.birthday) : "")) +
      line("Sex", p.sex === "f" ? "Female" : p.sex === "m" ? "Male" : "") + line("Spayed or neutered", p.fixed === true ? "Yes" : p.fixed === false ? "No" : "") +
      line("Color and markings", p.color) + line("Microchip", p.chip) + line("Insurance", p.insurance) + line("Vet", [p.vetName, p.vetPhone].filter(Boolean).join(", ")) + "</p>";
    if (p.allergies) body += '<p class="warn"><b>Allergies:</b> ' + e(p.allergies) + "</p>";
    var vac = d.vaccines.filter(function (v) { return v.petId === p.id; }).sort(function (a, b) { return String(b.given || "") < String(a.given || "") ? -1 : 1; });
    body += "<h2>Vaccines</h2>" + (vac.length ? "<table><tr><th>Vaccine</th><th>Given</th><th>Due next</th><th>By, lot</th></tr>" + vac.map(function (v) {
      return "<tr><td>" + e(v.name) + "</td><td>" + e(U.isYmd(v.given) ? U.fmtDate(v.given) : "") + "</td><td>" + e(U.isYmd(v.due) ? U.fmtDate(v.due) : "") + "</td><td>" + e([v.vet, v.lot].filter(Boolean).join(", ")) + "</td></tr>";
    }).join("") + "</table>" : "<p class=\"soft\">None recorded.</p>");
    var meds = d.meds.filter(function (m) { return m.petId === p.id; });
    body += "<h2>Medicines</h2>" + (meds.length ? "<table><tr><th>Medicine</th><th>How often</th><th>From</th><th>Until</th></tr>" + meds.map(function (m) {
      return "<tr><td>" + e(C.medText(m)) + (m.active === false ? " (stopped)" : "") + "</td><td>" + e(C.howText(m, c24)) + "</td><td>" + e(U.isYmd(m.start) ? U.fmtDate(m.start) : "") + "</td><td>" + e(U.isYmd(m.end) ? U.fmtDate(m.end) : "") + "</td></tr>";
    }).join("") + "</table>" : "<p class=\"soft\">None recorded.</p>");
    var w = C.weightsOf(d, p.id).slice(-12).reverse();
    if (w.length) body += "<h2>Weight</h2><table><tr><th>Date</th><th>Weight</th></tr>" + w.map(function (x) { return "<tr><td>" + e(U.fmtDate(x.day)) + "</td><td>" + e(weightText(x.kg, units)) + "</td></tr>"; }).join("") + "</table>";
    var visits = d.visits.filter(function (v) { return v.petId === p.id; }).sort(function (a, b) { return String(b.day) < String(a.day) ? -1 : 1; });
    if (visits.length) body += "<h2>Vet visits</h2><table><tr><th>Date</th><th>Where, why</th><th>Notes</th></tr>" + visits.map(function (v) {
      return "<tr><td>" + e(U.fmtDate(v.day)) + "</td><td>" + e([v.clinic, v.reason].filter(Boolean).join(": ")) + "</td><td>" + e(v.notes || "") + "</td></tr>";
    }).join("") + "</table>";
    return page((p.name || "Pet") + " health record", body);
  }

  /** A lost pet poster. contact is the phone number to show (typed on the poster screen). */
  function posterHtml(d, petId, opts) {
    var p = C.petById(d, petId) || {};
    opts = opts || {};
    var k = C.kind(p.kind);
    var css = "body{margin:0;font-family:-apple-system,'Segoe UI',Roboto,'Noto Sans',sans-serif;color:#111;text-align:center}" +
      ".top{background:#b3261e;color:#fff;font-size:64px;font-weight:800;letter-spacing:2px;padding:14px 0}" +
      "img{display:block;margin:18px auto;max-width:80%;max-height:46vh;border-radius:12px}h1{font-size:44px;margin:10px 0 0}" +
      "p{font-size:22px;margin:8px 24px}.call{font-size:40px;font-weight:800;margin:18px 0}.small{font-size:16px;color:#444}";
    var desc = [p.breed || k.label, p.color, p.sex === "f" ? "female" : p.sex === "m" ? "male" : "", U.ageText(p.birthday)].filter(Boolean).join(", ");
    var body = '<div class="top">' + (opts.found ? "FOUND " : "LOST ") + e(k.label.toUpperCase()) + "</div>" +
      (p.photo && /^data:image\/(png|jpeg|webp);base64,/.test(p.photo) ? '<img src="' + p.photo + '" alt="">' : "") +
      "<h1>" + e(p.name || "") + "</h1><p>" + e(desc) + "</p>" +
      (opts.where ? "<p>Last seen: " + e(opts.where) + "</p>" : "") +
      (opts.details ? "<p>" + e(opts.details) + "</p>" : "") +
      (p.chip ? '<p class="small">Microchipped. Any vet or shelter can scan for the chip.</p>' : "") +
      (opts.phone ? '<div class="call">Call ' + e(opts.phone) + "</div>" : "") +
      (opts.reward ? "<p>Reward offered</p>" : "");
    return "<!DOCTYPE html><html><head><meta charset=\"utf-8\"><title>Lost pet</title><style>" + css + "</style></head><body>" + body + "</body></html>";
  }

  PL.sheets = { sitterHtml: sitterHtml, sitterText: sitterText, recordHtml: recordHtml, posterHtml: posterHtml, weightText: weightText, petLine: petLine };
})(typeof window !== "undefined" ? window : globalThis);
