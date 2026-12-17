// Visual regression for the screens that don't animate (work list, project page, password gate, chat, admin login).
//   node tests/visual.js snap before     saves screenshots into  <tmp>/portfolio-visual/before
//   node tests/visual.js snap after
//   node tests/visual.js diff before after     lists every screen whose pixels differ
// Use it around a refactor: snap, change code, snap, diff.
const { pw, BASE } = require("./lib");
const fs = require("fs"), os = require("os"), path = require("path");
const ROOT = path.join(os.tmpdir(), "portfolio-visual");
const [cmd, a, b] = process.argv.slice(2);

async function snap(name) {
  const dir = path.join(ROOT, name); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  for (const [engine, label, vp, mobile] of [["chromium", "desktop", { width: 1280, height: 900 }, false], ["chromium", "phone", { width: 390, height: 844 }, true], ["webkit", "phone", { width: 390, height: 844 }, true], ["firefox", "desktop", { width: 1280, height: 900 }, false]]) {
    const browser = await pw[engine].launch({ headless: true, args: engine === "chromium" ? ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] : [] });
    const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, hasTouch: mobile, isMobile: mobile && engine !== "firefox", reducedMotion: "reduce" });
    const page = await ctx.newPage();
    const shot = (n, opts) => page.screenshot({ path: path.join(dir, `${engine}-${label}-${n}.png`), ...opts });
    // work list (scrolled past the animated portrait)
    await page.goto(BASE + "/index.html?v=" + Date.now(), { waitUntil: "load" }); await page.waitForTimeout(2200);
    const top = await page.evaluate(() => document.querySelector("#work").getBoundingClientRect().top + scrollY);
    await page.evaluate((t) => window.scrollTo(0, t - 40), top); await page.waitForTimeout(1200);
    await shot("home-work");
    // chat
    await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(400);
    await page.click("[data-chat-open]"); await page.waitForTimeout(1500); await shot("chat");
    // project page: gate, then the page itself with the gate lifted
    await page.goto(BASE + "/case-studies/view.html?slug=lego-house-pre-post&v=" + Date.now(), { waitUntil: "load" }); await page.waitForTimeout(1800);
    await shot("gate");
    await page.evaluate(() => document.documentElement.classList.remove("gate-locked")); await page.waitForTimeout(800);
    await shot("project", { fullPage: true });
    // admin login (3 s long press on the footer)
    await page.evaluate(() => document.querySelector("[data-admin-trigger]").dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })));
    await page.waitForTimeout(3400); await shot("admin");
    await browser.close();
  }
  console.log("saved", dir, fs.readdirSync(dir).length, "screens");
}

async function diff(x, y) {
  const browser = await pw.chromium.launch({ headless: true });
  const page = await browser.newPage();
  const files = fs.readdirSync(path.join(ROOT, x)).filter((f) => f.endsWith(".png"));
  let bad = 0;
  for (const f of files) {
    const pa = path.join(ROOT, x, f), pb = path.join(ROOT, y, f);
    if (!fs.existsSync(pb)) { console.log("MISSING", f); bad++; continue; }
    const r = await page.evaluate(async ([A, B]) => {
      const load = (s) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = s; });
      const [ia, ib] = await Promise.all([load(A), load(B)]);
      if (ia.width !== ib.width || ia.height !== ib.height) return { size: [ia.width, ia.height, ib.width, ib.height] };
      const c = (i) => { const k = document.createElement("canvas"); k.width = i.width; k.height = i.height; const g = k.getContext("2d"); g.drawImage(i, 0, 0); return g.getImageData(0, 0, i.width, i.height).data; };
      const da = c(ia), db = c(ib); let n = 0;
      for (let p = 0; p < da.length; p += 4) if (Math.abs(da[p] - db[p]) + Math.abs(da[p + 1] - db[p + 1]) + Math.abs(da[p + 2] - db[p + 2]) > 24) n++;
      return { n, total: da.length / 4 };
    }, ["data:image/png;base64," + fs.readFileSync(pa).toString("base64"), "data:image/png;base64," + fs.readFileSync(pb).toString("base64")]);
    const same = r.n === 0;
    if (!same) bad++;
    console.log(same ? "same   " : "DIFFERS", f, same ? "" : JSON.stringify(r));
  }
  console.log(bad ? `\n${bad} screen(s) differ` : "\nall screens identical");
  await browser.close();
}

(async () => { if (cmd === "snap") await snap(a || "snap"); else if (cmd === "diff") await diff(a, b); else console.log("usage: node tests/visual.js snap <name> | diff <a> <b>"); })();
