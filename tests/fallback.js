// Forces the squircle fallback (what iPhone/Safari and Firefox use) and checks it really draws the fields:
// a polyfilled element whose fill/border colour was misread ends up with an empty SVG, i.e. an invisible field.
//   node tests/fallback.js
const { pw, BASE } = require("./lib");
(async () => {
  let failed = 0;
  const check = (name, ok, detail) => { if (!ok) failed++; console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? "  — " + detail : ""}`); };
  for (const engine of ["webkit", "chromium"]) {
    const b = await pw[engine].launch({ headless: true });
    const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
    await page.addInitScript(() => { window.__forceSquircle = true; });
    const drawn = (sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) return "missing"; return e.classList.contains("sq-poly") && /%3Cpath/i.test(e.style.getPropertyValue("--sq-n")) ? "ok" : "not drawn"; }, sel);
    await page.goto(BASE + "/case-studies/view.html?slug=lego-house-pre-post&f=" + Date.now(), { waitUntil: "load" });
    await page.waitForTimeout(1800);
    check(`[${engine}] password field is drawn`, (await drawn(".password-gate-form input")) === "ok");
    check(`[${engine}] unlock button is drawn`, (await drawn(".password-gate-form button")) === "ok");
    await page.goto(BASE + "/index.html?f=" + Date.now(), { waitUntil: "load" });
    await page.waitForTimeout(2000);
    await page.click("[data-chat-open]"); await page.waitForTimeout(1500);
    for (const s of [".chat-input", ".chat-chip", ".chat-send"]) check(`[${engine}] chat ${s} is drawn`, (await drawn(s)) === "ok", await drawn(s));
    await b.close();
  }
  console.log(failed ? `\n${failed} failed` : "\nall passed");
  process.exit(failed ? 1 : 0);
})();
