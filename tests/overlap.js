// Scrolls the home page at three speeds and checks the rotating words never overlap the intro text,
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
  for (const mode of ["jump", "fast", "slow"]) {
    lastMax[mode] = 0;
    await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(1200);
    for (let y = 0; y <= vh * 2.6; y += 30) {
      await page.evaluate((yy) => { window.scrollTo(0, yy); window.dispatchEvent(new Event("scroll")); }, y);
      await page.waitForTimeout(mode === "jump" ? 40 : mode === "fast" ? 80 : 160);
      const s = await probe();
      seen.push(s.eff); lastMax[mode] = Math.max(lastMax[mode], s.last);
      if (s.eff > 0.05 && s.top < s.wordY + 40) bad.push({ mode, ...s });
    }
  }
  console.log(`${engine}/${vp.width}: words visible at some point: ${Math.max(...seen).toFixed(2)}, overlap samples: ${bad.length}; last word 'Designer & Strategist' peak opacity per scroll speed: ${JSON.stringify(Object.fromEntries(Object.entries(lastMax).map(([k,v])=>[k,+v.toFixed(2)])))}`, bad.slice(0, 3));
  await b.close();
}
(async () => {
  await run("chromium", { width: 1440, height: 900 }, false);
  await run("chromium", { width: 390, height: 844 }, true);
  await run("webkit", { width: 390, height: 844 }, true);
  await run("webkit", { width: 1440, height: 900 }, false);
})();
