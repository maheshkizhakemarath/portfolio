// Version 2 landing: a slow point cloud with name and role, a scroll that gathers the cloud
// into the portrait beside a short intro, then the work grouped by year.
// Text and links come from data/site.json (the same file as the main site).
(function () {
  "use strict";

  var DATA_URL = "data/site.json";
  var PORTRAIT = "assets/img/mahesh-cutout-round.webp?v=1";

  var stage = document.querySelector("[data-stage]");
  var cloud = document.querySelector("[data-cloud]");
  var heroEl = document.querySelector("[data-hero]");
  var aboutEl = document.querySelector("[data-about]");
  var hintEl = document.querySelector("[data-hint]");
  var root = document.documentElement;

  // Words that flash up, one after another, while the cloud gathers into the portrait.
  // (Can be overridden from data/site.json with "words" inside "about".)
  var WORDS = ["Dad", "Husband", "Hopeless optimist", "Designer & Strategist"];
  var wordEls = [];
  var wordsEl = document.querySelector("[data-words]");
  var wordTopPx = 0;   // where the words sit, in px from the top of the stage (set in onLayout)

  var ss = function (a, b, x) {
    var t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  // [label](https://...) -> link; everything else is escaped text.
  function linkify(s) {
    return esc(s).replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, function (_, label, url) {
      return '<a class="text-link" href="' + url + '" target="_blank" rel="noopener noreferrer">' + label + "</a>";
    });
  }

  // ---------- Cloud ----------
  function hasWebGL() {
    try {
      var c = document.createElement("canvas");
      return !!(window.WebGLRenderingContext && (c.getContext("webgl") || c.getContext("experimental-webgl")));
    } catch (e) {
      return false;
    }
  }

  // The cloud holds for a moment, then gathers into the portrait over the next stretch of scrolling
  // (long enough for the words to be read); the intro text starts rising into view as it finishes.
  var GAP_UNDER_PORTRAIT = 84;   // px between the finished portrait and the first line of the intro
  var FORM_LEN = 1.8;            // screens of scrolling it takes the cloud to gather into the portrait (after a 0.15 screen pause)
  var WORD_GAP = 68;             // px from the bottom of the portrait to the middle of the rotating word (about 55px of clear space above it)
  var WORD_HOLD = 0.35;          // screens of scrolling the finished portrait is held, with its last word, before the intro starts to rise
  function stageProgress() {
    var r = stage.getBoundingClientRect();
    var vh = window.innerHeight;
    return Math.min(1, Math.max(0, (-r.top - 0.15 * vh) / (FORM_LEN * vh)));
  }

  // Timeline, by scroll:
  //   1. the cloud gathers into the portrait (stageProgress 0 -> 1);
  //   2. the portrait is held fully formed and clear while the introduction rises to meet it;
  //   3. when the first line of text almost touches the bottom of the photo, the portrait starts breaking into dots, beginning at the head
  //      and working down (the text follows with its own dissolve a little lower) (the portrait stays where it is; the work section then slides over what is left).
  function dissolveAmount() {
    if (!portraitBox) return 0;
    var first = document.querySelector('[data-fade="about"]');
    if (!first) return 0;
    // starts the moment the first line of text almost touches the bottom edge of the photo
    var from = portraitBox.bottom;
    return ss(from, from - portraitBox.h * 0.9, first.getBoundingClientRect().top);
  }
  function portraitProgress() { return stageProgress(); }

  function buildWords(list) {
    wordsEl.innerHTML = "";
    wordEls = list.map(function (w) {
      var e = document.createElement("span");
      e.className = "word";
      e.textContent = w;
      wordsEl.appendChild(e);
      return e;
    });
  }

  // Each word gets an equal slice of the scroll while the portrait forms: it rises in, holds, then lifts away as the next arrives.
  // They follow the real scroll position (not the eased dots), so a word is always at the same place on the page whatever the
  // scroll speed or direction. The last word does not lift away by itself: it holds until the intro rises to meet it (see updateFades).
  function updateWords(f) {
    var n = wordEls.length;
    if (!n) return;
    var from = 0.1, to = 0.92, slot = (to - from) / n;
    for (var i = 0; i < n; i++) {
      var a = from + i * slot;
      var inn = ss(a, a + slot * 0.3, f);
      var out = i === n - 1 ? 0 : ss(a + slot * 0.72, a + slot, f);
      var o = inn * (1 - out);
      var e = wordEls[i];
      e.style.opacity = o.toFixed(3);
      e.style.transform = "translate(-50%, calc(-50% + " + ((1 - inn) * 20 - out * 20).toFixed(1) + "px))";
      e.style.filter = o > 0.001 && o < 0.999 ? "blur(" + ((1 - o) * 4).toFixed(1) + "px)" : "none";
    }
  }

  function onFrame(f) {
    // f is the eased progress; text follows it so it stays in step with the dots.
    var ft = f;
    var hero = 1 - ss(0.03, 0.2, ft);
    heroEl.style.setProperty("--hero", hero.toFixed(3));
    hintEl.style.setProperty("--hint", (1 - ss(0.0, 0.06, ft)).toFixed(3));
  }

  // the palette comes from CSS (v2-theme.css): the cloud's dot colour and how far the cursor's reveal is lightened
  var portrait = null;
  function palette() {
    var cs = getComputedStyle(document.documentElement);
    var dot = (cs.getPropertyValue("--cloud-dot") || "#8fae9c").trim();
    var lift = parseFloat(cs.getPropertyValue("--hover-lift")); if (isNaN(lift)) lift = 0.5;
    return { dot: dot, lift: lift };
  }
  // If the browser takes the GPU surface away (after a long idle time) and doesn't give it back, build the cloud again.
  var rebuilds = [];
  function rebuildCloud() {
    var now = Date.now();
    rebuilds = rebuilds.filter(function (t) { return now - t < 60000; });
    if (rebuilds.length >= 3) return;     // something is wrong with the GPU: don't loop forever
    rebuilds.push(now);
    try { if (portrait) portrait.destroy(); } catch (e) {}
    portrait = null;
    startCloud();
  }
  // The cloud's dot count, shape and spread are chosen once, when it is built, from the window's size (phone-sized, tall and narrow, or wide).
  // If the window later changes kind (a device turned round, a window dragged wider) the cloud is built again for the new kind,
  // or it would keep its phone-sized shape on a wide screen.
  function cloudShape() {
    var narrow = window.innerWidth < 760;
    return (narrow ? "narrow" : "wide") + (narrow && window.innerHeight > window.innerWidth * 1.2 ? "-tall" : "");
  }
  var builtShape = "";
  var reshapeTimer = 0;
  window.addEventListener("resize", function () {
    clearTimeout(reshapeTimer);
    reshapeTimer = setTimeout(function () {
      if (!portrait || cloudShape() === builtShape) return;
      try { portrait.destroy(); } catch (e) {}
      portrait = null;
      startCloud();
    }, 300);
  });
  function startCloud() {
    if (!window.DotPortrait || !hasWebGL()) return fallback();
    builtShape = cloudShape();
    try {
      portrait = window.DotPortrait.mount(cloud, {
        photo: PORTRAIT,
        alt: "Portrait of Mahesh Marath, formed from a cloud of dots",
        progress: portraitProgress,
        dissolve: dissolveAmount,
        onFrame: onFrame,
        onContextLost: rebuildCloud,
        // keep the text column slightly wider than the portrait
        onLayout: function (box) {
          var tw = Math.round(box.w * 1.4) + "px";
          aboutEl.style.setProperty("--text-w", tw);
          document.documentElement.style.setProperty("--text-w", tw);   // the work cards are sized from it too
          // the gap under the portrait: once the portrait has formed (0.15 + FORM_LEN screens of scrolling) and been held (WORD_HOLD), the intro starts this far below it
          aboutEl.style.setProperty("--about-top", Math.round(window.innerHeight * (0.15 + FORM_LEN + WORD_HOLD) + box.bottom + GAP_UNDER_PORTRAIT) + "px");
          portraitBox = box;
          // the words sit at 64% of the stage, but on a phone the intro rises into that spot before the last word is done,
          // so there they sit just under the portrait instead (higher up = they clear the intro in time)
          var stageH = wordsEl.getBoundingClientRect().height || window.innerHeight;
          wordTopPx = Math.min(stageH * 0.64, box.bottom + WORD_GAP);
          wordsEl.style.setProperty("--word-top", wordTopPx.toFixed(0) + "px");
          sizeRevLayer(); queueFades();
        },
        // The portrait settles centred in the upper part of the screen; the intro text rises below it.
        layout: function (narrow) {
          return narrow ? { x: 0, y: 0.2, fit: 0.6 } : { x: 0, y: 0.22, fit: 0.46 };
        },
        // the opening cloud is much wider than the screen and bleeds off every edge
        hover: "colour",
        dotScale: 0.8,            // smaller dots (the default is 1)
        hoverLift: palette().lift,
        dotColor: palette().dot,     // from v2-theme.css
        fromAlpha: 0.16,             // the opening cloud is very faint; it gains strength as it gathers into the portrait
        bottomFade: 0,          // the portrait ends in a clean straight edge: no grain, no gradient
        light: false,
        spread: window.innerWidth < 760 ? 1.9 : 1.8,
        edgeFade: false,
        dots: window.innerWidth < 760 ? 34000 : 70000,
        smoothing: 4,
      });
    } catch (e) {
      console.warn("Point cloud could not start", e);
      fallback();
    }
  }

  function fallback() {
    root.classList.add("no-cloud");
    var img = document.createElement("img");
    img.className = "fallback-photo";
    img.src = PORTRAIT;
    img.alt = "Portrait of Mahesh Marath";
    cloud.appendChild(img);
    onFrame(1);
    heroEl.style.setProperty("--hero", "1");
  }

  // ---------- Content ----------
  function parseGroupName(name) {
    // "LEGO Group '24-'25" -> { org: "LEGO Group", years: "2024 – 2025" }
    var m = /\s*'(\d\d)\s*-\s*'(\d\d)\s*$/.exec(name || "");
    if (!m) return { org: name || "", years: "" };
    var yr = function (yy) { return (Number(yy) > 50 ? "19" : "20") + yy; };
    return { org: name.slice(0, m.index), years: yr(m[1]) + " – " + yr(m[2]) };
  }

  function safeUrl(u) {
    return /^(https?:|mailto:)/i.test(u || "") ? u : "#";
  }

  function renderContent(site) {
    var about = site.about || {};
    if (Array.isArray(about.words) && about.words.length) buildWords(about.words.map(String));
    if (about.name) document.querySelector("[data-name]").textContent = about.name;
    if (about.role) document.querySelector("[data-role]").innerHTML = linkify(about.role);

    // Each bio entry is a paragraph; an entry that stops mid-sentence (no closing punctuation)
    // is joined with the next one, so the data can keep its short line breaks.
    var paras = [];
    (about.bio || []).forEach(function (line, i, all) {
      var prev = i > 0 ? all[i - 1] : "";
      if (i === 1 && /,$/.test(prev.trim())) paras[paras.length - 1] += "\n\n" + line;   // a first line ending in a comma is the greeting: the text follows after a blank line
      else if (i > 0 && prev && !/[.!?…]["”’)]?$/.test(prev.trim())) paras[paras.length - 1] += " " + line;
      else paras.push(line);
    });
    if (paras.length) {
      document.querySelector("[data-about-body]").innerHTML = paras
        .map(function (t, i) {
          // keep a lone "I" with the word after it, and never leave a single word alone on the last line
          t = t.replace(/\bI /g, "I\u00a0").replace(/(\S) (\d)/g, "$1\u00a0$2").replace(/ (\S+)$/, "\u00a0$1");   // no line ends on "I", a number stays with its word ("Web 2.0"), the last word keeps company
          return '<p data-fade="about" class="about-lead">' + linkify(t).replace(/\n/g, "<br>") + "</p>"; })
        .join("");
    }

    var li = (site.connect || []).filter(function (c) { return /linkedin/i.test(c.label || c.url); })[0];
    if (li) document.querySelectorAll("[data-linkedin]").forEach(function (a) { a.href = safeUrl(li.url); });

    var groups = (site.groups || []).slice().sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
    var studies = (site.caseStudies || []).filter(function (c) { return c.visible !== false; });
    var mount = document.querySelector("[data-work]");

    mount.innerHTML = groups
      .map(function (g) {
        var items = studies
          .filter(function (c) { return c.group === g.id; })
          .sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
        if (!items.length) return "";
        var n = parseGroupName(g.name);
        var tiles = items
          .map(function (c) {
            var cover = c.coverImage ? c.coverImage.replace(/^\.\.\//, "") : "";
            var coverSm = c.coverImageMobile ? c.coverImageMobile.replace(/^\.\.\//, "") : "";   // optional: a squarer cover for phones
            var coverPos = /^\d+%( \d+%)?$/.test(c.coverPosition || "") ? c.coverPosition : "";   // optional: the part of the cover kept in view when the card crops it, e.g. "50% 0%" keeps the top
            // optional: the cover's width / height. The card then takes exactly that shape (on tablets and up), so a wide cover is never cropped at the sides
            var ratio = typeof c.coverAspect === "number" && c.coverAspect > 0.5 && c.coverAspect < 5 ? c.coverAspect : 0;
            return (
              '<li data-fade><a class="tile" href="case-studies/view.html?slug=' + encodeURIComponent(c.slug) + '">' +
              '<span class="tile-thumb' + (ratio ? " tile-thumb--ratio" : "") + '"' + (ratio ? ' style="--cover-aspect:' + ratio + '"' : "") + ">" + (cover ? "<picture>" + (coverSm ? '<source media="(max-width: 600px)" srcset="' + esc(coverSm) + '" />' : "") + '<img src="' + esc(cover) + '" alt="" loading="lazy"' + (coverPos ? ' style="object-position:' + coverPos + '"' : "") + ' /></picture>' : "") +
              '<span class="tile-veil"><span><span class="tile-title">' + esc(c.navTitle || c.title) + "</span>" +
              (c.subtitle ? '<span class="tile-sub">' + esc(c.subtitle) + "</span>" : "") + "</span>" +
              '<span class="tile-foot"><span class="tile-go">View project <svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3.3 8h9.4M8 3.3 12.7 8 8 12.7" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg></span></span></span></span>' +
              "</a></li>"
            );
          })
          .join("");
        return (
          '<div class="year-block"><div class="year-label">' +
          '<span class="year-org">' + esc(n.org) + "</span>" +
          (n.years ? '<span class="year-years">' + esc(n.years) + "</span>" : "") + "</div>" +
          '<ul class="tiles">' + tiles + "</ul></div>"
        );
      })
      .join("");

    collectFades();
  }

  // Scroll-linked fade: each element fades in as it rises from the bottom of the screen and fades
  // out as it passes under the top, instead of appearing and cutting off abruptly.
  var fadeEls = [];
  var portraitBox = null;
  var fadeQueued = false;
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---- Intro text, reversed where it crosses the portrait ----
  // A copy of each intro paragraph lives on a fixed layer that is clipped to the portrait's shape and blended with "difference",
  // so wherever the text is over the photo it takes the opposite of what is behind it (light on the dark shirt, dark on the face).
  // The real paragraph is cut out of that same shape, so the two never overlap. Everything outside the portrait is untouched.
  var revLayer = document.createElement("div");
  revLayer.className = "about-rev";
  revLayer.setAttribute("aria-hidden", "true");
  document.querySelector("main").appendChild(revLayer);
  var revClones = [];
  var revCut = 0;   // how far down the portrait has already come apart into dots (px from its top): the reversal only applies to what is left of the photo
  function maskCss(x, y, w, h) {
    return { size: w.toFixed(1) + "px " + h.toFixed(1) + "px", pos: x.toFixed(1) + "px " + y.toFixed(1) + "px" };
  }
  function portraitRect() {
    if (!portraitBox) return null;
    var cr = cloud.getBoundingClientRect();
    return { x: cr.left + (cr.width - portraitBox.w) / 2, y: cr.top + portraitBox.top, w: portraitBox.w, h: portraitBox.h };
  }
  function sizeRevLayer() {
    var pr = portraitRect(); if (!pr) return;
    var m = maskCss(pr.x, pr.y, pr.w, pr.h);
    var url = 'url("' + PORTRAIT + '")';
    revLayer.style.webkitMaskImage = revLayer.style.maskImage = url;
    revLayer.style.webkitMaskSize = revLayer.style.maskSize = m.size;
    revLayer.style.webkitMaskPosition = revLayer.style.maskPosition = m.pos;
    revLayer.style.webkitMaskRepeat = revLayer.style.maskRepeat = "no-repeat";
  }
  function buildRev() {
    revLayer.innerHTML = "";
    revClones = [];
    Array.prototype.forEach.call(document.querySelectorAll('[data-fade="about"]'), function (el) {
      var c = el.cloneNode(true);
      c.removeAttribute("data-fade");
      revLayer.appendChild(c);
      revClones.push({ src: el, clone: c });
    });
  }
  // cut the real paragraph out of the portrait's shape, and put its copy in the same place
  // the portrait's outline turned inside out (opaque everywhere except where the photo is), used to cut the real paragraph away
  var invMask = "";
  (function () {
    var img = new Image();
    img.onload = function () {
      var s = 512, c = document.createElement("canvas"); c.width = c.height = s;
      var g = c.getContext("2d");
      g.fillStyle = "#000"; g.fillRect(0, 0, s, s);
      g.globalCompositeOperation = "destination-out"; g.drawImage(img, 0, 0, s, s);
      try { invMask = c.toDataURL("image/png"); } catch (err) { invMask = ""; return; }
      revLayer.style.visibility = "visible"; queueFades();
    };
    img.src = PORTRAIT;
  })();
  revLayer.style.visibility = "hidden";
  function syncRev(e, r) {
    var pr = portraitRect(), item = null;
    for (var i = 0; i < revClones.length; i++) if (revClones[i].src === e) { item = revClones[i]; break; }
    if (!pr || !item || !invMask) return;
    // the cut-out is the inverted silhouette over the photo's rectangle, plus plain fill on the four sides around it
    var px = Math.round(pr.x - r.left), py = Math.round(pr.y - r.top), pw = Math.round(pr.w), ph = Math.round(pr.h);
    var fill = "linear-gradient(#000,#000)";
    var W = Math.ceil(r.width) + 2, H = Math.ceil(r.height) + 2;
    var px0 = Math.max(0, px), px1 = Math.min(W, px + pw);
    var cut = Math.round(revCut);
    var imgs = ['url("' + invMask + '")', fill, fill, fill, fill, fill];
    var sizes = [pw + "px " + ph + "px",
      W + "px " + Math.max(0, py) + "px",                        // above the photo
      W + "px " + Math.max(0, H - (py + ph)) + "px",             // below it
      px0 + "px " + ph + "px",                                   // left of it
      Math.max(0, W - px1) + "px " + ph + "px",                  // right of it
      pw + "px " + cut + "px"];                                  // the part of the photo that has already dissolved: plain text again
    var poss = [px + "px " + py + "px", "0 0", "0 " + (py + ph) + "px", "0 " + py + "px", px1 + "px " + py + "px", px + "px " + py + "px"];
    e.style.webkitMaskImage = e.style.maskImage = imgs.join(",");
    e.style.webkitMaskSize = e.style.maskSize = sizes.join(",");
    e.style.webkitMaskPosition = e.style.maskPosition = poss.join(",");
    e.style.webkitMaskRepeat = e.style.maskRepeat = "no-repeat";
    var c = item.clone;
    c.style.width = r.width.toFixed(1) + "px";
    c.style.transform = "translate(" + r.left.toFixed(1) + "px," + r.top.toFixed(1) + "px)";
    c.style.opacity = e.style.opacity;
  }

  function collectFades() {
    buildRev();
    fadeEls = Array.prototype.slice.call(document.querySelectorAll("[data-fade]"));
    updateFades();
  }

  function updateFades() {
    fadeQueued = false;
    var vh = window.innerHeight;
    // The rotating words follow the (eased) dot animation, which can lag behind a fast scroll, so by themselves they
    // could still be on screen when the intro rises into their place. Tie them to the real scroll as well: they fade
    // out only as the first line of the intro closes in on them (and not before), and are gone before the two overlap.
    updateWords(stageProgress());
    var introFirst = document.querySelector('[data-fade="about"]');
    if (wordsEl && introFirst && wordTopPx) {
      var wordY = wordsEl.getBoundingClientRect().top + wordTopPx;
      wordsEl.style.opacity = ss(wordY + 50, wordY + 190, introFirst.getBoundingClientRect().top).toFixed(3);
    }
    if (portraitBox) {
      // same line the photo itself is cut along (see dot-portrait.js: the dissolve band is 1.1 of the 3.7-unit portrait height)
      revCut = Math.min(portraitBox.h, dissolveAmount() * (1 + 1.1 / 3.7) * portraitBox.h);
      var rp = portraitRect();
      revLayer.style.webkitClipPath = revLayer.style.clipPath = "inset(" + Math.max(0, rp.y + revCut).toFixed(1) + "px 0 0 0)";
    }
    for (var i = 0; i < fadeEls.length; i++) {
      var e = fadeEls[i];
      if (reduceMotion) { e.style.opacity = ""; e.style.transform = ""; continue; }
      var r = e.getBoundingClientRect();
      var mid = r.top + r.height / 2;
      var inn = ss(vh * 1.02, vh * 0.86, mid);
      var isAbout = e.getAttribute("data-fade") === "about";
      var o;
      if (isAbout) {
        // the intro stays fully visible while it is rising through the upper part of the screen, and only fades once its top passes about a sixth of the way down, just above the header
        o = inn * (1 - ss(vh * 0.16, vh * 0.02, r.top));
        e.style.opacity = o.toFixed(3);       // (set before the copy reads it)
        e.style.transform = "translateY(" + ((1 - inn) * 24).toFixed(1) + "px)";
        // the copy follows the paragraph's position *after* its rise offset is applied (read again), so the two never drift apart
        syncRev(e, e.getBoundingClientRect());
        continue;
      } else {
        o = inn * (1 - ss(vh * 0.3, vh * 0.1, mid));
      }
      e.style.opacity = o.toFixed(3);
      e.style.transform = "translateY(" + ((1 - inn) * 24).toFixed(1) + "px)";
    }
  }

  function queueFades() {
    if (!fadeQueued) { fadeQueued = true; requestAnimationFrame(updateFades); }
  }
  window.addEventListener("scroll", queueFades, { passive: true });
  // restored from the browser's back/forward cache: lay the page out again from where it now is
  window.addEventListener("pageshow", function (e) { if (e.persisted) { sizeRevLayer(); queueFades(); } });
  window.addEventListener("resize", function () { sizeRevLayer(); queueFades(); });
  // the text re-wraps once Geist has loaded
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(queueFades);

  var header = document.querySelector(".v2-header");
  function syncHeader() {
    header.classList.toggle("is-solid", document.querySelector("#work").getBoundingClientRect().top < 70);
  }
  window.addEventListener("scroll", syncHeader, { passive: true });
  syncHeader();

  buildWords(WORDS);
  collectFades();
  startCloud();
  // The static text in the page is the fallback; data/site.json overrides it when it loads.
  fetch(DATA_URL, { cache: "no-store" })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function (site) {
      renderContent(site);
      // keep the data where admin.js can find it, whichever script finishes first
      window.MKM = window.MKM || {};
      window.MKM.site = site;
      window.MKM.refreshHome = renderContent;   // admin.js calls this after saving, to show the change
      // and hand it over now if admin.js is already running (it also gives the footer its long-press login)
      if (window.MKM && window.MKM.onDataLoaded) window.MKM.onDataLoaded(site);
    })
    .catch(function (e) { console.warn("Could not load site data", e); });
})();
