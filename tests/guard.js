// The "design is under NDA with itself" guard: right-click and copy are blocked on the pages, but typing in fields still works.
//   node tests/guard.js
const { pw, BASE } = require("./lib");
(async () => {
  let fails = 0;
  const ok = (name, c, d) => { console.log(`${c ? "PASS" : "FAIL"}  ${name}${d ? "  — " + d : ""}`); if (!c) fails++; };
  for (const engine of ["chromium", "webkit", "firefox"]) {
    const b = await pw[engine].launch({ headless: true, args: engine === "chromium" ? ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] : [] });
    const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
    for (const url of ["/index.html", "/case-studies/view.html?slug=lego-house-pre-post"]) {
      const page = await ctx.newPage();
      await page.goto(BASE + url, { waitUntil: "load" });
      await page.waitForTimeout(1500);
      const r = await page.evaluate(() => {
        const out = {};
        const ev = (type, target) => { const e = new Event(type, { bubbles: true, cancelable: true }); target.dispatchEvent(e); return e.defaultPrevented; };
        out.contextBlocked = ev("contextmenu", document.body);
        out.copyBlocked = ev("copy", document.body);
        const t = document.querySelector(".nda-toast");
        out.toast = t && t.textContent;
        out.shown = t && t.classList.contains("is-on");
        const input = document.createElement("input"); document.body.appendChild(input);
        out.inputContextAllowed = !ev("contextmenu", input);
        out.inputCopyAllowed = !ev("copy", input);
        out.bodySelect = getComputedStyle(document.body).userSelect || getComputedStyle(document.body).webkitUserSelect;
        input.remove();
        return out;
      });
      const tag = `[${engine}] ${url.split("?")[0]}`;
      ok(`${tag} right-click and copy are blocked`, r.contextBlocked && r.copyBlocked);
      ok(`${tag} the message shows`, r.shown && r.toast === "The design is under NDA with itself \uD83D\uDE42", r.toast);
      ok(`${tag} fields still allow right-click / copy`, r.inputContextAllowed && r.inputCopyAllowed);
      ok(`${tag} text cannot be selected`, r.bodySelect === "none", r.bodySelect);
      await page.close();
    }
    await b.close();
  }
  console.log(fails ? `\n${fails} failed` : "\nall passed");
  process.exitCode = fails ? 1 : 0;
})();
