# Portfolio — guide for Claude (read this first)

Mahesh Marath's portfolio. A **static site** (no build step, no framework) served by GitHub Pages from `main`
at www.maheshmarath.com. Landing page = point-cloud portrait that gathers as you scroll; project pages are
password-gated case studies rendered from `data/site.json`.

## Run, test, ship
```
scripts/serve.sh                      # preview at http://localhost:8090  (NEVER open the .html files directly: unstyled)
node tests/site.js [engine-device]    # 19 checks × chromium/webkit/firefox × desktop/phone   (needs Playwright, see tests/lib.js)
node tests/overlap.js                 # rotating words never overlap the intro text
node tests/idle.js                    # GPU surface lost after a long idle (restored or not): the portrait must come back
node tests/guard.js                   # right-click/copy blocked with the NDA message, fields still work
node tests/fallback.js                # forces the iPhone/Safari squircle fallback and checks fields are really drawn
node tests/visual.js snap before ; <change code> ; node tests/visual.js snap after ; node tests/visual.js diff before after
python3 scripts/stamp-assets.py       # cache-busting: run before every commit (rewrites ?v=… to file hashes)
python3 scripts/prune-css.py assets/css/styles.css     # report CSS rules whose classes nothing uses
```
Ship = commit on `main`, then the user pushes from their own Terminal (this machine has no GitHub login):
`git -c credential.helper= push https://maheshkizhakemarath@github.com/maheshkizhakemarath/portfolio.git main`
(password prompt = a fine-grained token with Contents: read & write on this repo). Do not push or change the live
site without being asked. Run `node tests/site.js` before handing over a push; after it, `BASE=https://www.maheshmarath.com node tests/site.js`.

## Map
| Path | What it is |
|---|---|
| `index.html` | Landing page (loads `v2.css`, `v2.js`, `dot-portrait.js`, three.js). Intro text lives in `data/site.json` (`about.bio`, editable in the admin's Edit profile) and, as fallback, in the HTML |
| `case-studies/view.html` | The one project-page template: `?slug=…`. `case-studies/<slug>.html` are 13-line redirect stubs (old URLs) |
| `data/site.json` | All content: `about`, `connect`, `groups` (work by company/year), `caseStudies` (blocks, passwords) |
| `assets/css/styles.css` | Base styles + project-page + chat + admin (the v1 home rules and the group popover are gone) |
| `assets/css/v2-theme.css` | Palette (Nordic fjord `#8da5b4`, text `#0b1a23`), shared by both pages |
| `assets/css/v2-shapes.css` | Corner curve `superellipse(1.6)` for chat, gate, admin, lightbox; `.sq-poly` fallback rules |
| `assets/css/v2.css` | Landing-page layout, nav, tiles, rotating words, reversed-text layer |
| `assets/js/v2.js` | Landing logic: scroll timeline, words, intro paragraphs, reversed text over the portrait, work list |
| `assets/js/dot-portrait.js` | three.js point cloud → portrait (shader, dissolve, hover) |
| `assets/js/squircle.js` | Draws squircle corners (clip-path + SVG) where `corner-shape` is unsupported (iPhone/Safari, Firefox) |
| `assets/js/render.js` | `window.MKM`: shared helpers and the project-page renderer (`renderCaseStudy`). The landing page draws itself in `v2.js` and keeps its data on `MKM.site` for `admin.js` |
| `assets/js/admin.js` | Long-press (3 s) the footer → login with a GitHub token → edit content, saves to GitHub; after a save it calls `MKM.refreshHome` (set by `v2.js`) |
| `assets/js/chat.js` | "Ask me" chat + job-fit panel; talks to the Cloudflare Worker (separate private repo `portfolio-assistant`) |
| `assets/js/gate.js`, `gate-boot.js` | Password gate for project pages (soft, client-side) |
| `assets/js/guard.js` | Blocks right-click, copy and dragging (shows "The design is under NDA with itself 🙂"); fields stay normal. Soft deterrent only |
| `assets/js/boot.js`, `analytics.js`, `case-init.js`, `site.js` | http→https + load reveal; Google tag; project-page init; lightbox |
| `tests/`, `scripts/` | Browser tests; tooling (above) |

## Things that bite
- **Safari/iPhone use the fallback** in `squircle.js`, not `corner-shape`. Test changes to chat, password gate, admin and tiles with
  `window.__forceSquircle = true` (`node tests/fallback.js` does). Computed colours from `color-mix()` come back as `color(srgb …)`, not `rgb()`.
- **CSP** is a `<meta>` tag in both pages: new external hosts must be added there. `upgrade-insecure-requests` is deliberately absent (breaks Safari on localhost).
- The rotating words are tied to scroll position as well as the eased animation (`updateFades` in v2.js); the intro starts at `--about-top`.
- The intro on the landing page is `about.bio` in `data/site.json`: one entry per paragraph; a first entry ending in a comma is the greeting. The copy in `index.html` is only the fallback and should match it.
- Passwords in `data/site.json` and the GitHub-token admin are as designed: a soft gate on a static site, not real access control.
- Case-study images are large (`assets/img/case-studies` ≈ 97 MB, most of `.git`). Don't read or list them; don't add more without compressing.

## Not released (untracked on purpose, listed in .gitignore)
`assets/js/voice.js`, `assets/js/vendor/nuance-sdk.js`, `tools/` — the "Talk to my assistant" voice avatar from another thread.
`chat.js` has its hooks (only active when `<body data-voice-endpoint>` is set; no page sets it yet).

## History
`archive/v1` branch and `v1-archive` tag = the landing page before the v2 redesign. Commit style: one-line summary, then why.
