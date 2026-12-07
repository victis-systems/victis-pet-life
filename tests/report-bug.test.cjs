// Report a bug in a real browser: headless Edge, muted, at phone width, driven by
// Playwright (borrowed from LegacyLife/node_modules; skipped where it isn't there).
// The Victis bug intake is faked: nothing in this test reaches bugs.victis.systems,
// and every other request off this computer is blocked and fails the test. Made-up pets only.
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const PW = "Z:/Workshop/VictisApps/LegacyLife/node_modules/playwright";
let chromium = null;
try { if (fs.existsSync(EDGE)) ({ chromium } = require(PW)); } catch (e) { /* skipped below */ }

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".json": "application/json", ".png": "image/png" };
function serve() {
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    if (p === "/") p = "/index.html";
    const file = path.normalize(path.join(ROOT, p));
    if (!file.startsWith(ROOT) || file.includes(path.sep + "node_modules" + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream", "cache-control": "no-store" });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((r) => server.listen(0, "127.0.0.1", () => r(server)));
}

test("Report a bug: sends only on Send, waits when offline, goes when back online", { skip: !chromium && "needs Edge and LegacyLife/node_modules/playwright", timeout: 90000 }, async () => {
  const server = await serve();
  const origin = "http://127.0.0.1:" + server.address().port;
  const browser = await chromium.launch({ executablePath: EDGE, headless: true, args: ["--mute-audio"] });
  try {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block", userAgent: "Mozilla/5.0 (Linux; Android 16; Pixel) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140 Mobile Safari/537.36" });
    const blocked = [], posts = [], errors = [];
    let intakeUp = true;
    await ctx.route("**/*", (route) => {
      const url = route.request().url();
      if (url.startsWith(origin) || url.startsWith("data:") || url.startsWith("blob:")) return route.continue();
      blocked.push(url);
      return route.abort("blockedbyclient");
    });
    await ctx.route("https://bugs.victis.systems/**", (route) => {
      if (!intakeUp) return route.abort("internetdisconnected");
      if (route.request().method() === "POST") posts.push({ url: route.request().url(), body: JSON.parse(route.request().postData()) });
      return route.fulfill({ status: 202, contentType: "application/json", body: '{"ok":true}', headers: { "Access-Control-Allow-Origin": "*" } });
    });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
    page.on("dialog", (d) => d.accept());
    await page.addInitScript(() => { if (!localStorage.getItem("victis-pet-life")) localStorage.setItem("victis-pet-life", JSON.stringify({ pets: [{ id: "p1", name: "Biscuit", kind: "dog" }] })); });
    await page.goto(origin + "/index.html");
    const pending = () => page.evaluate(() => window.VictisReportBug.pendingCount());

    // Online
    await page.click('#nav [data-tab="more"]');
    await page.click('[data-act="report-bug"]');
    const box = page.getByRole("dialog", { name: "Report a bug" });
    await box.waitFor();
    assert.ok(await box.locator(".vrb-send").isDisabled(), "Send is off until there are real words");
    await box.locator("#vrb-text").fill("Marked a meal as fed and Today did not change.");
    const what = await box.locator(".vrb-what").textContent();
    assert.match(what, /Pet Life/);
    assert.match(what, /1\.1\.0/);
    assert.match(what, /Android 16/);
    assert.equal(posts.length, 0, "nothing goes before Send");
    await box.locator(".vrb-send").click();
    await page.waitForFunction(() => /it is sent/.test(document.querySelector(".vrb [role=status]").textContent));
    assert.equal(posts.length, 1);
    assert.equal(posts[0].url, "https://bugs.victis.systems/report");
    assert.deepStrictEqual(posts[0].body, { app: "victis-pet-life", version: "1.1.0", android: "16", description: "Marked a meal as fed and Today did not change." });
    assert.doesNotMatch(JSON.stringify(posts[0].body), /Biscuit/, "no pet's name");
    assert.equal(await pending(), 0);
    await page.keyboard.press("Escape");
    assert.equal(await box.count(), 0, "Escape closes it");

    // Offline: it waits on the phone.
    intakeUp = false;
    await ctx.setOffline(true);
    await page.click('[data-act="report-bug"]');
    await box.locator("#vrb-text").fill("The pet sitter sheet leaves out the evening dose.");
    await box.locator(".vrb-send").click();
    await page.waitForFunction(() => /offline/.test(document.querySelector(".vrb [role=status]").textContent));
    assert.equal(await pending(), 1);
    assert.equal(posts.length, 1);
    // Android's Back closes the report screen first, and More stays open.
    assert.equal(await page.evaluate(() => window.petLifeBack()), true);
    assert.equal(await box.count(), 0);
    assert.ok(await page.locator('[data-act="report-bug"]').isVisible());

    // Back online: it sends by itself.
    intakeUp = true;
    await ctx.setOffline(false);
    await page.waitForFunction(() => window.VictisReportBug.pendingCount() === 0, null, { timeout: 15000 });
    assert.equal(posts.length, 2);
    assert.equal(posts[1].body.description, "The pet sitter sheet leaves out the evening dose.");
    assert.deepStrictEqual(blocked, [], "no other requests off this computer");
    assert.deepStrictEqual(errors, [], "no page errors");
  } finally {
    await browser.close();
    server.close();
  }
});
