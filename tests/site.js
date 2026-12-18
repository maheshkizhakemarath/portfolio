// Playwright check of the site on Chromium, WebKit (Safari) and Firefox, desktop and phone.
//   node tests/site.js [engine-device]     e.g.  node tests/site.js webkit-phone   (no argument: everything)
//   BASE=https://www.maheshmarath.com node tests/site.js     to test the live site
const { pw, BASE } = require("./lib");
const fs = require("fs");
const OUT = process.env.OUT || require("path").join(require("os").tmpdir(), "portfolio-tests");
fs.mkdirSync(OUT, { recursive: true });
const results = [];
const rec = (engine, vp, name, ok, detail) => {
  results.push({ engine, vp, name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  [${engine}/${vp}] ${name}${detail ? "  — " + detail : ""}`);
};
const IGNORE = /Failed to load resource|Access-Control-Allow-Origin|cloudflareinsights|googletagmanager|google-analytics|doubleclick|ERR_BLOCKED|analytics|api\.github|workers\.dev|favicon/i;

async function scrollTo(page, y) {
  await page.evaluate((yy) => { window.scrollTo(0, yy); window.dispatchEvent(new Event("scroll")); }, y);
  await page.waitForTimeout(450);
}
async function settle(page, ms = 1800) {
  for (let i = 0; i < ms / 300; i++) { await page.evaluate(() => window.dispatchEvent(new Event("scroll"))); await page.waitForTimeout(300); }
}

async function run(engineName, vpName, viewport, isMobile) {
  const type = pw[engineName];
  const args = engineName === "chromium" ? ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] : [];
  const browser = await type.launch({ headless: true, args });
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, hasTouch: isMobile, isMobile: isMobile && engineName !== "firefox" });
  const page = await ctx.newPage();
  const errors = [], failed = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error" && !IGNORE.test(m.text())) errors.push("console: " + m.text().slice(0, 160)); });
  page.on("requestfailed", (r) => { if (!IGNORE.test(r.url())) failed.push(r.url() + " " + (r.failure() && r.failure().errorText)); });
  page.on("response", (r) => { if (r.status() >= 400 && !IGNORE.test(r.url())) failed.push(r.status() + " " + r.url()); });
  const tag = `${engineName}-${vpName}`;
  const E = engineName, V = vpName;

  // ---------- Home ----------
  await page.goto(BASE + "/index.html?pw=" + Date.now(), { waitUntil: "load" });
  await page.waitForTimeout(2500);
  const home = await page.evaluate(() => {
    const cs = (s) => { const e = document.querySelector(s); return e ? getComputedStyle(e) : null; };
    const hasGL = (() => { try { const c = document.createElement("canvas"); return !!(c.getContext("webgl") || c.getContext("experimental-webgl")); } catch (e) { return false; } })();
    return {
      bg: getComputedStyle(document.body).backgroundColor,
      floater: document.querySelectorAll(".v2-palette").length,
      paletteAttr: document.documentElement.dataset.palette || null,
      noCloud: document.documentElement.classList.contains("no-cloud"),
      hasGL,
      canvas: !!document.querySelector("[data-cloud] canvas"),
      askSize: cs(".v2-ask").fontSize, askWeight: cs(".v2-ask").fontWeight,
      linkSize: cs(".v2-nav a").fontSize, linkWeight: cs(".v2-nav a").fontWeight,
      paras: [...document.querySelectorAll("main .about-lead[data-fade]")].map((p) => p.innerText.slice(0, 20)),
      clones: document.querySelectorAll(".about-rev .about-lead").length,
      align: cs("main .about-lead[data-fade]").textAlign, alignLast: cs("main .about-lead[data-fade]").textAlignLast,
      adminTrigger: !!document.querySelector("[data-admin-trigger]"),
      footer: document.querySelector(".v2-footer").innerText.trim(),
      intro: document.querySelector("[data-about-body]").innerText.replace(/\u00a0/g, " "),   // non-breaking spaces keep a lone I with the next word; read them as spaces
    };
  });
  rec(E, V, "home loads with Nordic fjord background", home.bg === "rgb(141, 165, 180)", home.bg);
  rec(E, V, "colour floater is gone", home.floater === 0 && !home.paletteAttr, `floaters=${home.floater} palette=${home.paletteAttr}`);
  rec(E, V, "WebGL point cloud started", home.canvas && !home.noCloud, `webgl=${home.hasGL} canvas=${home.canvas} noCloud=${home.noCloud}`);
  rec(E, V, "nav 'Ask me' and 'LinkedIn' same size/weight", home.askSize === home.linkSize && home.askWeight === home.linkWeight && home.askSize === "15px" && home.askWeight === "500", `${home.askSize}/${home.askWeight} vs ${home.linkSize}/${home.linkWeight}`);
  rec(E, V, "intro text is the new copy", /^Hi There,/.test(home.intro) && /I would love to hear about it/.test(home.intro) && /Sometimes I am clueless/.test(home.intro) && !/I’m|I’d love/.test(home.intro), JSON.stringify(home.paras));
  rec(E, V, "intro is left-aligned, reversed-text copies exist", home.align === "left" && home.clones === 2, `align=${home.align} clones=${home.clones}`);
  rec(E, V, "footer centred copyright with admin long-press hook", home.adminTrigger && /© 2026 Mahesh Marath/.test(home.footer));
  await page.screenshot({ path: `${OUT}/${tag}-1-hero.png` });

  // ---------- Scroll: portrait forms, text arrives under it ----------
  const vh = viewport.height;
  const formed = Math.round(vh * 1.65);
  for (let y = 300; y < formed; y += 300) await scrollTo(page, y);
  await scrollTo(page, formed);
  await settle(page, 3000);
  const gap = await page.evaluate(() => {
    const p = document.querySelector("main .about-lead[data-fade]").getBoundingClientRect();
    const ab = document.querySelector("[data-about]");
    return { textTop: Math.round(p.top), aboutTop: ab.style.getPropertyValue("--about-top"), scrollY: Math.round(scrollY), vh: innerHeight };
  });
  await page.screenshot({ path: `${OUT}/${tag}-2-formed.png` });
  rec(E, V, "--about-top set from the portrait (gap logic)", /px$/.test(gap.aboutTop), JSON.stringify(gap));

  // overlap with shirt, then dissolve, then work
  const about0 = await page.evaluate(() => document.querySelector("main .about-lead[data-fade]").getBoundingClientRect().top + scrollY);
  await scrollTo(page, Math.round(about0 - vh * 0.38));
  await settle(page, 2400);
  const rev = await page.evaluate(() => {
    const l = document.querySelector(".about-rev");
    const cs = getComputedStyle(l);
    return { blend: cs.mixBlendMode, mask: (cs.webkitMaskImage || cs.maskImage || "").slice(0, 30), vis: cs.visibility, clip: l.style.clipPath || l.style.webkitClipPath };
  });
  rec(E, V, "reversed-text layer is active over the portrait", rev.blend === "difference" && rev.vis === "visible" && /url/.test(rev.mask), JSON.stringify(rev));
  await page.screenshot({ path: `${OUT}/${tag}-3-overlap.png` });
  await scrollTo(page, Math.round(about0 - vh * 0.12));
  await settle(page, 1800);
  await page.screenshot({ path: `${OUT}/${tag}-4-dissolved.png` });

  // work tiles
  const workTop = await page.evaluate(() => document.querySelector(".work").getBoundingClientRect().top + scrollY);
  await scrollTo(page, Math.round(workTop + 150));
  await settle(page, 1500);
  const tiles = await page.evaluate(() => {
    const t = document.querySelector(".tile-thumb"); const c = getComputedStyle(t);
    return { n: document.querySelectorAll(".tile").length, radius: c.borderRadius, shape: c.cornerShape, href: document.querySelector(".tile").getAttribute("href") };
  });
  rec(E, V, "work tiles render", tiles.n > 0, `tiles=${tiles.n} radius=${tiles.radius} shape=${tiles.shape}`);
  rec(E, V, "tile radius is smaller on phones", E === "firefox" ? true : (V === "phone" ? tiles.radius === "28px" : tiles.radius === "32px"), tiles.radius + (E === "firefox" ? " (drawn by the fallback script)" : ""));
  await page.screenshot({ path: `${OUT}/${tag}-5-work.png` });

  // ---------- Chat ----------
  await scrollTo(page, 0);
  await page.click("[data-chat-open]");
  await page.waitForTimeout(1500);
  const chat = await page.evaluate(() => {
    const g = (s) => { const e = document.querySelector(s); if (!e) return null; const c = getComputedStyle(e); return { fs: c.fontSize, r: c.borderRadius, shape: c.cornerShape, sq: e.classList.contains("sq-poly") }; };
    return { mode: document.documentElement.classList.contains("chat-mode"), chip: g(".chat-chip"), input: g(".chat-input"), send: g(".chat-send"), floater: document.querySelectorAll(".v2-palette").length };
  });
  const cornerOk = (o) => o && (o.shape === "superellipse(1.6)" || o.sq);
  rec(E, V, "chat opens: small quiet chips, large field type", chat.mode && chat.chip.fs === "14px" && chat.input.fs === "17px", JSON.stringify(chat.chip) + JSON.stringify(chat.input));
  rec(E, V, "chat chips/input/send use the rounder corner (native or fallback)", cornerOk(chat.chip) && cornerOk(chat.input) && cornerOk(chat.send), `chip=${chat.chip.shape}/${chat.chip.sq} input=${chat.input.shape}/${chat.input.sq} send=${chat.send.shape}/${chat.send.sq}`);
  await page.screenshot({ path: `${OUT}/${tag}-6-chat.png` });

  // ---------- Admin long press on the footer ----------
  await page.goto(BASE + "/index.html?pw=" + Date.now(), { waitUntil: "load" });
  await page.waitForTimeout(2000);
  await page.evaluate(() => document.querySelector("[data-admin-trigger]").scrollIntoView({ block: "center" }));
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(800);
  const box = await page.locator("[data-admin-trigger]").boundingBox();
  if (isMobile) {
    // touch long press: dispatch pointerdown with touch type, hold 3.3s
    await page.evaluate(() => { const el = document.querySelector("[data-admin-trigger]"); el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerType: "touch" })); });
  } else {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
  }
  await page.waitForTimeout(3400);
  const admin = await page.evaluate(() => { const m = document.querySelector(".admin-modal"); if (!m) return null; const c = getComputedStyle(m); const i = m.querySelector(".admin-input"); return { r: c.borderRadius, shape: c.cornerShape, inputH: Math.round(i.getBoundingClientRect().height) }; });
  if (!isMobile) await page.mouse.up();
  rec(E, V, "footer long-press opens the admin login", !!admin, JSON.stringify(admin));
  await page.screenshot({ path: `${OUT}/${tag}-7-admin.png` });

  // ---------- Project page (password-gated one) ----------
  await page.goto(BASE + "/case-studies/view.html?slug=lego-house-pre-post&pw=" + Date.now(), { waitUntil: "load" });
  await page.waitForTimeout(1500);
  const proj = await page.evaluate(() => {
    const s = (q) => document.querySelector(q);
    const input = s(".password-gate-form input"), btn = s(".password-gate-form button");
    const locked = document.documentElement.classList.contains("gate-locked");
    return {
      locked,
      bg: getComputedStyle(document.body).backgroundColor,
      styled: getComputedStyle(document.body).fontFamily.includes("Geist"),
      toggle: document.querySelectorAll(".theme-toggle").length,
      inputR: input && getComputedStyle(input).borderRadius, btnR: btn && getComputedStyle(btn).borderRadius,
      inputSq: input && (getComputedStyle(input).cornerShape === "superellipse(1.6)" || input.classList.contains("sq-poly")),
      footerJustify: getComputedStyle(s(".site-footer")).justifyContent,
      logoHref: s(".logo-link") && s(".logo-link").getAttribute("href"),
    };
  });
  rec(E, V, "project page is styled (CSP / Safari regression)", proj.styled && proj.bg === "rgb(141, 165, 180)", `bg=${proj.bg} geist=${proj.styled}`);
  rec(E, V, "project page: no light/dark switch, footer centred", proj.toggle === 0 && proj.footerJustify === "center", `toggle=${proj.toggle} justify=${proj.footerJustify}`);
  rec(E, V, "project gate field+button are pills with the rounder corner", (E === "firefox" || (proj.inputR === "999px" && proj.btnR === "999px")) && proj.inputSq, `${proj.inputR}/${proj.btnR} sq=${proj.inputSq} locked=${proj.locked}`);
  await page.screenshot({ path: `${OUT}/${tag}-8-project.png` });

  // ---------- page-level errors ----------
  rec(E, V, "no JavaScript or console errors", errors.length === 0, errors.slice(0, 4).join(" | "));
  rec(E, V, "no failed local requests", failed.length === 0, failed.slice(0, 4).join(" | "));
  await browser.close();
}

(async () => {
  const jobs = [
    ["chromium", "desktop", { width: 1440, height: 900 }, false],
    ["chromium", "phone", { width: 390, height: 844 }, true],
    ["webkit", "desktop", { width: 1440, height: 900 }, false],
    ["webkit", "phone", { width: 390, height: 844 }, true],
    ["firefox", "desktop", { width: 1440, height: 900 }, false],
  ];
  const only = process.argv[2];
  for (const j of jobs) {
    if (only && !`${j[0]}-${j[1]}`.startsWith(only)) continue;
    try { await run(...j); } catch (e) { rec(j[0], j[1], "run completed", false, String(e).slice(0, 300)); }
  }
  fs.writeFileSync(`${OUT}/results.json`, JSON.stringify(results, null, 2));
  const bad = results.filter((r) => !r.ok);
  console.log(`\n${results.length - bad.length}/${results.length} passed`);
})();
