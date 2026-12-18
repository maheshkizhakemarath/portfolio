// After a long idle time the browser can take the GPU surface away from the page (the dots vanish and the scroll animations stop).
// This forces that, both with and without the browser handing it back, and checks the portrait is drawn again.   node tests/idle.js
const { pw, BASE } = require("./lib");
(async () => {
  let fails = 0;
  const ok = (name, c, d) => { console.log(`${c ? "PASS" : "FAIL"}  ${name}${d ? "  — " + d : ""}`); if (!c) fails++; };
  const engines = [["chromium", { width: 390, height: 844 }, true], ["chromium", { width: 1440, height: 900 }, false], ["webkit", { width: 390, height: 844 }, true]];
  for (const [engine, vp, mobile] of engines) {
    for (const restore of [false, true]) {
      const b = await pw[engine].launch({ headless: true, args: engine === "chromium" ? ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] : [] });
      const page = await (await b.newContext({ viewport: vp, hasTouch: mobile, isMobile: mobile })).newPage();
      const errors = []; page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(BASE + "/index.html?i=" + Date.now(), { waitUntil: "load" });
      await page.waitForTimeout(2500);
      // is the portrait on screen? count the dark pixels of a real screenshot (the shirt is nearly black on the blue page);
      // the page's own text is small next to it
      const helper = await b.newPage();
      const hasDots = async () => {
        const png = (await page.screenshot({ clip: { x: 0, y: 70, width: vp.width, height: Math.round(vp.height * 0.5) } })).toString("base64");
        const drawn = await helper.evaluate(async (b64) => {
          const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode();
          const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
          const g = c.getContext("2d"); g.drawImage(img, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data;
          let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] < 180) n++; return n;
        }, png);
        return { drawn };
      };
      await page.evaluate(() => window.scrollTo({ top: 1500, behavior: "instant" })); await page.waitForTimeout(2000);
      const before = await hasDots();
      await page.evaluate(async (restoreIt) => {
        const c = document.querySelector("[data-cloud] canvas"); const gl = c.getContext("webgl") || c.getContext("webgl2");
        const ext = gl.getExtension("WEBGL_lose_context"); ext.loseContext();
        if (restoreIt) { await new Promise((r) => setTimeout(r, 400)); ext.restoreContext(); }
      }, restore);
      await page.waitForTimeout(4000);                                   // idle
      await page.evaluate(() => window.dispatchEvent(new Event("scroll")));
      await page.evaluate(() => window.scrollTo({ top: 1400, behavior: "instant" })); await page.waitForTimeout(2200);
      const after = await hasDots();
      const tag = `[${engine}/${vp.width}${restore ? " restored" : " not restored"}]`;
      ok(`${tag} portrait is drawn before the loss`, before.drawn > 6000, JSON.stringify(before));
      ok(`${tag} portrait is drawn again after the GPU surface was lost`, after.drawn > 6000, JSON.stringify(after));
      ok(`${tag} no script errors`, errors.length === 0, errors.join("; "));
      await b.close();
    }
  }
  console.log(fails ? `\n${fails} failed` : "\nall passed");
  process.exitCode = fails ? 1 : 0;
})();
