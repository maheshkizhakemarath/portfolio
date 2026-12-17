// Finds Playwright however it is installed (project, home folder or global) and gives every test the same base URL.
const path = require("path");
let pw = null;
for (const p of ["playwright-core", "playwright", path.join(process.env.HOME || "", "node_modules/playwright-core"), "/opt/homebrew/lib/node_modules/playwright-core"]) {
  try { pw = require(p); break; } catch (e) {}
}
if (!pw) { console.error("Playwright not found. Install it once with:  npm i -g playwright-core && npx playwright-core install chromium webkit firefox"); process.exit(1); }
module.exports = { pw, BASE: process.env.BASE || "http://localhost:8090" };
