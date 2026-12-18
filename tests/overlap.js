// Scrolls the home page down at three speeds, and back up, and checks the rotating words never overlap the intro text,
// and that the last word ("Designer & Strategist") still shows.   node tests/overlap.js
const { pw, BASE } = require("./lib");
async function run(engine, vp, isMobile) {
  const b = await pw[engine].launch({ headless: true, args: engine === "chromium" ? ["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--ignore-gpu-blocklist"] : [] });
  const ctx = await b.newContext({ viewport: vp, hasTouch: isMobile, isMobile: isMobile && engine !== "firefox" });
  const page = await ctx.newPage();
  await page.goto(BASE + "/index.html?o=" + Date.now(), { waitUntil: "load" });
  await page.waitForTimeout(2500);
  const probe = () => page.evaluate(() => {
    const words = document.querySelector("[data-words]");
    const wr = words.getBoundingClientRect();
    const wordY = wr.top + (parseFloat(words.style.getPropertyValue('--word-top')) || wr.height * 0.64);
    const cont = parseFloat(getComputedStyle(words).opacity);
    const op = [...words.children].map((w) => parseFloat(getComputedStyle(w).opacity)); const eff = Math.max(0, ...op) * cont; const last = op[op.length-1] * cont;
    const p = document.querySelector('[data-fade="about"]').getBoundingClientRect();
    return { y: Math.round(scrollY), eff, last, top: Math.round(p.top), wordY: Math.round(wordY) };
  });
  const bad = [], seen = []; const lastMax = {};
  const vh = vp.height;
  // fast jumps (worst case: eased animation lags behind) and a slow sweep
  for (const mode of ["jump", "fast", "slow", "up"]) {
    lastMax[mode] = 0;
    await page.evaluate((m) => window.scrollTo({ top: m === "up" ? 99999 : 0, behavior: "instant" }), mode); await page.waitForTimeout(1200);
    const top = vh * 3.6;
    for (let i = 0; i <= top / 30; i++) {
      const y = mode === "up" ? top - i * 30 : i * 30;
      await page.evaluate((yy) => { window.scrollTo({ top: yy, behavior: "instant" }); window.dispatchEvent(new Event("scroll")); }, y);
      // (the page updates on the next animation frame, so "jump" waits for two real frames instead of a fixed time)
      if (mode === "jump") await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
      else await page.waitForTimeout(mode === "fast" || mode === "up" ? 80 : 160);
      const s = await probe();
      seen.push(s.eff); lastMax[mode] = Math.max(lastMax[mode], s.last);
      if (s.eff > 0.05 && s.top < s.wordY + 40) bad.push({ mode, ...s });
    }
  }
  console.log(`${engine}/${vp.width}: words visible at some point: ${Math.max(...seen).toFixed(2)}, overlap samples: ${bad.length}; last word 'Designer & Strategist' peak opacity per scroll speed: ${JSON.stringify(Object.fromEntries(Object.entries(lastMax).map(([k,v])=>[k,+v.toFixed(2)])))}`, bad.slice(0, 3));
  await b.close();
  // the last word must reach full strength however the page is scrolled (it used to stay faint on phones), and never overlap the intro
  const weak = Object.entries(lastMax).filter(([, v]) => v < 0.99).map(([k]) => k);
  if (bad.length || weak.length) { console.log("  FAIL", engine, vp.width, bad.length ? "overlap" : "", weak.length ? "last word too faint when scrolling: " + weak : ""); process.exitCode = 1; }
}
(async () => {
  const only = process.argv[2] || "";   // e.g.  node tests/overlap.js chromium/390
  const setups = [["chromium", { width: 1440, height: 900 }, false], ["chromium", { width: 390, height: 844 }, true], ["webkit", { width: 390, height: 844 }, true], ["webkit", { width: 1440, height: 900 }, false]];
  for (const [e, vp, m] of setups) if ((e + "/" + vp.width).includes(only)) await run(e, vp, m);
})();
