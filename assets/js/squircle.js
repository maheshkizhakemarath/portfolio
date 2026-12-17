/* Squircle corners for browsers without CSS `corner-shape` (Safari / every iPhone browser, Firefox).
   Chrome-based browsers get the real thing from v2-shapes.css; here the same superellipse is drawn by hand:
     - clip-path cuts the element to the squircle outline,
     - an SVG background draws its fill and its 1px border along that same curve
       (the real border is made transparent, so it doesn't run straight into the corners).
   Does nothing in browsers that support corner-shape. */
(function () {
  "use strict";

  var SHAPE = "superellipse(1.6)";                 // must match v2-shapes.css
  if (!window.__forceSquircle && window.CSS && CSS.supports && CSS.supports("corner-shape", SHAPE)) return;

  var SELECTOR = [".tile-thumb", ".chat-msg", ".chat-msg--fit", ".chat-chip", ".chat-input", ".chat-send",
    ".chat-fit", ".chat-fit-text", ".chat-fit-upload", ".chat-fit-run", ".fit-meter", ".fit-meter-bar",
    ".fit-tag", ".chat-voice-btn",
    ".password-gate-form input", ".password-gate-form button",
    ".admin-modal", ".admin-modal .admin-btn", ".admin-modal .admin-input", ".admin-modal .admin-textarea"].join(",");
  // these darken their border on hover / focus; the swap is done in CSS with a second background image
  var HOVERS = /\b(chat-chip|chat-input|chat-fit-text|chat-fit-upload|admin-input|admin-textarea)\b/;

  var EXP = 2 / Math.pow(2, 1.6);                // superellipse(K) is |x|^n + |y|^n = 1 with n = 2^K
  var STEPS = 18;
  var seen = typeof WeakMap === "function" ? new WeakMap() : null;
  var ro = typeof ResizeObserver === "function" ? new ResizeObserver(function (entries) {
    entries.forEach(function (e) { build(e.target); });
  }) : null;

  function rad(value, w, h) {
    // computed radii come back as "36px", "50%" or "0px"
    var parts = String(value).split(" ");
    var v = parts[0];
    var n = parseFloat(v) || 0;
    if (v.indexOf("%") > -1) n = n / 100 * Math.min(w, h);
    return Math.max(0, Math.min(n, w / 2, h / 2));
  }

  function outline(w, h, R, ins, EXP) {
    var x0 = ins, y0 = ins, x1 = w - ins, y1 = h - ins;
    var r = R.map(function (v) { return Math.max(0, v - ins); });   // tl, tr, br, bl
    var pts = [], i, t, c, s;
    for (i = 0; i <= STEPS; i++) { t = i / STEPS * Math.PI / 2; c = Math.pow(Math.cos(t), EXP); s = Math.pow(Math.sin(t), EXP);
      pts.push([x0 + r[0] * (1 - c), y0 + r[0] * (1 - s)]); }
    for (i = 0; i <= STEPS; i++) { t = i / STEPS * Math.PI / 2; c = Math.pow(Math.cos(t), EXP); s = Math.pow(Math.sin(t), EXP);
      pts.push([x1 - r[1] * (1 - s), y0 + r[1] * (1 - c)]); }
    for (i = 0; i <= STEPS; i++) { t = i / STEPS * Math.PI / 2; c = Math.pow(Math.cos(t), EXP); s = Math.pow(Math.sin(t), EXP);
      pts.push([x1 - r[2] * (1 - c), y1 - r[2] * (1 - s)]); }
    for (i = 0; i <= STEPS; i++) { t = i / STEPS * Math.PI / 2; c = Math.pow(Math.cos(t), EXP); s = Math.pow(Math.sin(t), EXP);
      pts.push([x0 + r[3] * (1 - s), y1 - r[3] * (1 - c)]); }
    return "M" + pts.map(function (p) { return p[0].toFixed(2) + " " + p[1].toFixed(2); }).join("L") + "Z";
  }

  // How opaque a computed colour is. Browsers write colours made with color-mix() as "color(srgb r g b / a)" instead
  // of rgb(), so every common form is handled here: rgb()/rgba() (comma or space), color(), "transparent".
  // (Reading those as fully transparent once left the password field with no fill and no border on iPhones.)
  function alpha(color) {
    var s = String(color).trim().toLowerCase();
    if (!s || s === "transparent") return 0;
    var m = s.match(/\/\s*([\d.]+)(%?)\s*\)\s*$/);              // "... / 0.5)" or "... / 50%)"
    if (m) { var a = parseFloat(m[1]); return m[2] ? a / 100 : a; }
    m = s.match(/^rgba?\(([^)]+)\)$/);
    if (m) { var p = m[1].split(/[ ,]+/).filter(Boolean); return p.length > 3 ? parseFloat(p[3]) : 1; }
    return 1;                                                    // any other opaque colour syntax
  }

  function image(w, h, R, bw, fill, ring, E) {
    var out = outline(w, h, R, 0, E), inn = bw > 0 ? outline(w, h, R, bw, E) : "";
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h + '" viewBox="0 0 ' + w + " " + h + '">';
    if (alpha(fill) > 0) svg += '<path d="' + (bw > 0 ? inn : out) + '" fill="' + fill + '"/>';
    if (bw > 0 && alpha(ring) > 0) svg += '<path fill-rule="evenodd" d="' + out + inn + '" fill="' + ring + '"/>';
    svg += "</svg>";
    return 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")';
  }

  // --border-strong is written as a hex value; read it back through a real element so it comes out as rgb()
  var probe = null, strongCache = "";
  function strongColor() {
    if (strongCache) return strongCache;
    if (!probe) { probe = document.createElement("span"); probe.style.cssText = "position:absolute;width:0;height:0;visibility:hidden;color:var(--border-strong)"; }
    document.body.appendChild(probe);
    strongCache = getComputedStyle(probe).color;
    document.body.removeChild(probe);
    return strongCache;
  }

  function build(el) {
    if (!el.isConnected) return;
    var b = el.getBoundingClientRect();
    var w = Math.round(b.width * 100) / 100, h = Math.round(b.height * 100) / 100;
    if (!w || !h) return;
    var st = seen && seen.get(el);
    if (!st) {
      // first time: read what the stylesheet gave it, before our override hides it
      var cs = getComputedStyle(el);
      st = { r: [cs.borderTopLeftRadius, cs.borderTopRightRadius, cs.borderBottomRightRadius, cs.borderBottomLeftRadius],
        bw: parseFloat(cs.borderTopWidth) || 0, ring: cs.borderTopColor, fill: cs.backgroundColor, w: 0, h: 0 };
      if (seen) seen.set(el, st);
    }
    if (st.w === w && st.h === h) return;
    st.w = w; st.h = h;
    var R = st.r.map(function (v) { return rad(v, w, h); });
    if (!R.some(function (v) { return v > 0; })) return;       // square corners: nothing to do
    var strong = strongColor() || st.ring;
    var E = EXP;
    var d = outline(w, h, R, 0, E);
    el.style.setProperty("clip-path", "path('" + d + "')");
    el.style.setProperty("-webkit-clip-path", "path('" + d + "')");
    el.style.setProperty("--sq-n", image(w, h, R, st.bw, st.fill, st.ring, E));
    if (HOVERS.test(el.className)) el.style.setProperty("--sq-s", image(w, h, R, st.bw, st.fill, strong, E));
    el.classList.add("sq-poly");
    if (HOVERS.test(el.className)) el.classList.add("sq-hover");
  }

  function scan(root) {
    var list = (root.querySelectorAll ? root.querySelectorAll(SELECTOR) : []);
    var i;
    if (root.matches && root.matches(SELECTOR)) observe(root);
    for (i = 0; i < list.length; i++) observe(list[i]);
  }
  function observe(el) {
    if (el.__sqSeen) return;
    el.__sqSeen = true;
    build(el);
    if (ro) ro.observe(el);
  }

  var queued = false;
  function rescan() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(function () { queued = false; scan(document.body); });
  }

  function start() {
    scan(document.body);
    if (typeof MutationObserver === "function") new MutationObserver(rescan).observe(document.body, { childList: true, subtree: true });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(rescan);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
