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
  // The intro for this version. It is kept here so the main site's bio in data/site.json stays as it is;
  // set INTRO to null to use that bio instead.
  var INTRO = [
    "Hi There,\n\nIn my two decades design career, I have seen the industry evolve through Web 2.0, skeuomorphic interfaces, the rise of smartphones and app ecosystems, responsive and mobile-first design, flat and Material Design, cloud-based products, design systems, conversational interfaces, and now generative and agentic AI. I have adapted through every wave, learning new tools and ways of working.",
    "What hasn’t changed is my curiosity and attitude. I am a learner at heart. I stay afloat, ride along, excel and enjoy what I do. Sometimes I am clueless at first, but I have always figured things out, and I have done it with the people I work with. If you’re building something worth caring about, I would love to hear about it."
  ];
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
  var GAP_UNDER_PORTRAIT = 56;   // px between the finished portrait and the first line of the intro
  function stageProgress() {
    var r = stage.getBoundingClientRect();
    var vh = window.innerHeight;
    return Math.min(1, Math.max(0, (-r.top - 0.15 * vh) / (1.5 * vh)));
  }

  // Timeline, by scroll:
  //   1. the cloud gathers into the portrait (stageProgress 0 -> 1);
  //   2. the portrait is held fully formed and clear while the introduction rises to meet it;
  //   3. when the first line of text almost touches the bottom of the photo, the portrait starts breaking into dots, beginning at the head
  //      and working down (the text follows with its own dissolve a little lower) (the portrait stays where it is; the work section then slides over what is left).
  function torsoLine() { return portraitBox ? portraitBox.top + portraitBox.h * 0.6 : window.innerHeight * 0.5; }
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

  // Each word gets an equal slice of the formation: it rises in, holds, then lifts away as the next arrives.
  function updateWords(f) {
    var n = wordEls.length;
    if (!n) return;
    var from = 0.16, to = 0.9, slot = (to - from) / n;
    for (var i = 0; i < n; i++) {
      var a = from + i * slot;
      var inn = ss(a, a + slot * 0.3, f);
      var out = ss(a + slot * 0.72, a + slot, f);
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
    updateWords(ft);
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
  function hexToRgb(h) { var n = parseInt(h.slice(1), 16); return (n >> 16 & 255) + "," + (n >> 8 & 255) + "," + (n & 255); }
  function startCloud() {
    if (!window.DotPortrait || !hasWebGL()) return fallback();
    try {
      portrait = window.DotPortrait.mount(cloud, {
        photo: PORTRAIT,
        alt: "Portrait of Mahesh Marath, formed from a cloud of dots",
        progress: portraitProgress,
        dissolve: dissolveAmount,
        onFrame: onFrame,
        // keep the text column slightly wider than the portrait
        onLayout: function (box) {
          var tw = Math.round(box.w * 1.4) + "px";
          var widthChanged = aboutEl.style.getPropertyValue("--text-w") !== tw;
          aboutEl.style.setProperty("--text-w", tw);
          // the gap under the portrait: once the portrait has formed (1.65 screens of scrolling), the intro starts this far below it
          aboutEl.style.setProperty("--about-top", Math.round(window.innerHeight * 1.65 + box.bottom + GAP_UNDER_PORTRAIT) + "px");
          portraitBox = box;
          // the words sit at 64% of the stage, but on a phone the intro rises into that spot before the last word is done,
          // so there they sit just under the portrait instead (higher up = they clear the intro in time)
          var stageH = wordsEl.getBoundingClientRect().height || window.innerHeight;
          wordTopPx = Math.min(stageH * 0.64, box.bottom + 34);
          wordsEl.style.setProperty("--word-top", wordTopPx.toFixed(0) + "px");
          sizeRevLayer(); queueFades();
          // the paragraphs re-wrap when the column width changes, so their dots must be sampled again
          if (widthChanged) { clearTimeout(layoutDustTimer); layoutDustTimer = setTimeout(function () { buildDust(); queueFades(); }, 60); }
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
    // "With the LEGO Group '24-'25" -> { org: "With the LEGO Group", years: "2024 – 2025" }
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
    (INTRO || about.bio || []).forEach(function (line, i, all) {
      var prev = i > 0 ? all[i - 1] : "";
      if (i > 0 && prev && !/[.!?…]["”’)]?$/.test(prev.trim())) paras[paras.length - 1] += " " + line;
      else paras.push(line);
    });
    if (paras.length) {
      document.querySelector("[data-about-body]").innerHTML = paras
        .map(function (t, i) { return '<p data-fade="about" class="about-lead">' + linkify(t).replace(/\n/g, "<br>") + "</p>"; })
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
            return (
              '<li data-fade><a class="tile" href="case-studies/view.html?slug=' + encodeURIComponent(c.slug) + '">' +
              '<span class="tile-thumb">' + (cover ? '<img src="' + esc(cover) + '" alt="" loading="lazy" />' : "") + "</span>" +
              '<span class="tile-title">' + esc(c.navTitle || c.title) + "</span>" +
              (c.subtitle ? '<span class="tile-sub">' + esc(c.subtitle) + "</span>" : "") +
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

  // ---- Intro text breaking up into dots ----
  // As each intro paragraph leaves, the text fades while a copy of it, sampled into dots, comes apart and
  // drifts up into the portrait. Scroll-driven, so it re-forms when you scroll back down.
  var dustCanvas = document.createElement("canvas");
  dustCanvas.className = "dust";
  dustCanvas.setAttribute("aria-hidden", "true");
  document.body.appendChild(dustCanvas);
  var dctx = dustCanvas.getContext("2d");
  // the dots that still look like text go on their own layer that inverts like the text (see v2.css)
  var textDustCanvas = document.createElement("canvas");
  textDustCanvas.className = "dust dust-text";
  textDustCanvas.setAttribute("aria-hidden", "true");
  document.body.appendChild(textDustCanvas);
  var tctx = textDustCanvas.getContext("2d");
  var dustDirty = false;
  var dustDpr = 1;
  var dustSets = [];   // { el, n, x, y, dx, dy, dl, sz, color }

  function sizeDust() {
    dustDpr = Math.min(window.devicePixelRatio || 1, 2);
    dustCanvas.width = Math.round(window.innerWidth * dustDpr);
    dustCanvas.height = Math.round(window.innerHeight * dustDpr);
    textDustCanvas.width = dustCanvas.width;
    textDustCanvas.height = dustCanvas.height;
  }

  var layoutDustTimer = 0, dustStale = false, dustFresh = false;
  function buildDust() {
    dustSets = [];
    dustFresh = false;
    if (reduceMotion) return;
    var els = document.querySelectorAll('[data-fade="about"]');
    Array.prototype.forEach.call(els, function (el) {
      // sample the text where it really sits: the entrance slide (translateY) would otherwise shift the dots off the letters
      var keepTransform = el.style.transform;
      el.style.transform = "none";
      var pr = el.getBoundingClientRect();
      var w = Math.ceil(pr.width), h = Math.ceil(pr.height);
      if (!w || !h) { el.style.transform = keepTransform; return; }
      var cs = getComputedStyle(el);
      var c = document.createElement("canvas");
      c.width = w; c.height = h;
      var x = c.getContext("2d");
      x.font = cs.fontWeight + " " + cs.fontSize + " " + cs.fontFamily;
      x.fillStyle = "#fff";
      x.textBaseline = "alphabetic";
      var asc = x.measureText("M").fontBoundingBoxAscent || parseFloat(cs.fontSize) * 0.95;
      // draw each character where the browser actually laid it out, so the dots sit exactly on the text
      var walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      var range = document.createRange();
      var node;
      while ((node = walker.nextNode())) {
        var t = node.nodeValue;
        for (var k = 0; k < t.length; k++) {
          if (/\s/.test(t[k])) continue;
          range.setStart(node, k); range.setEnd(node, k + 1);
          var rr = range.getClientRects()[0];
          if (!rr) continue;
          x.fillText(t[k], rr.left - pr.left, rr.top - pr.top + asc);
        }
      }
      var d = x.getImageData(0, 0, w, h).data;
      var step = 2, px = [];
      for (var yy = 0; yy < h; yy += step) {
        for (var xx = 0; xx < w; xx += step) {
          if (d[(yy * w + xx) * 4 + 3] > 120) px.push(xx, yy);
        }
      }
      var n = px.length / 2;
      var set = { el: el, w: w, h: h, n: n, x: new Float32Array(n), y: new Float32Array(n), dx: new Float32Array(n), dy: new Float32Array(n),
        dl: new Float32Array(n), sz: new Float32Array(n), spr: makeSprite((cs.color.match(/\d+(\.\d+)?/g) || [215, 215, 216]).slice(0, 3).join(",")) };
      for (var i = 0; i < n; i++) {
        set.x[i] = px[i * 2]; set.y[i] = px[i * 2 + 1];
        set.dx[i] = (Math.random() - 0.5) * 120;
        set.dy[i] = -(30 + Math.random() * 120);                     // drift upward, into the portrait
        set.dl[i] = 0.55 * Math.random() + 0.45 * (px[i * 2] / w);   // breaks up left to right, with noise
        set.sz[i] = 4 + Math.random() * 4.5;                          // size it grows to, like the cloud's dots
      }
      dustSets.push(set);
      el.style.transform = keepTransform;
    });
  }

  // soft round dot, like the points in the background cloud (full in the middle, feathered edge)
  function makeSprite(rgb) {
    var c = document.createElement("canvas");
    c.width = c.height = 32;
    var g = c.getContext("2d");
    var grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    grad.addColorStop(0, "rgba(" + rgb + ",1)");
    grad.addColorStop(0.4, "rgba(" + rgb + ",1)");
    grad.addColorStop(1, "rgba(" + rgb + ",0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 32, 32);
    return c;
  }
  var CLOUD_RGB = "63,96,117";   // the background cloud's dot colour (#3f6075, from v2-theme.css)
  var cloudSprite = makeSprite(CLOUD_RGB);

  // The dots start out as the text (its colour, small) and, as they come apart, turn into the same
  // soft gold, larger dots as the background cloud, then fade.
  // Each row of text breaks up on its own as it passes the torso line L (R = how far above the line it takes to finish),
  // so every line goes through the same stages whichever paragraph it is in.
  var DISSOLVE_TEXT = false;   // off: the intro text stays whole as it scrolls (set true to bring back the break-up into dots)
  function drawDust(set, L, R, rect) {
    for (var i = 0; i < set.n; i++) {
      var t = ss(L, L - R, rect.top + set.y[i]);
      if (t <= 0) { // still below the line: it is still plain text, nothing to draw
        continue;
      }
      var u = clamp01((t - set.dl[i] * 0.55) / 0.45);
      var e = 1 - Math.pow(1 - u, 3);
      var al = 1 - ss(0.35, 1, u);
      if (al <= 0.02) continue;
      var m = ss(0, 0.55, u);
      var size = 2.2 + (set.sz[i] - 2.2) * m;
      var cx = rect.left + set.x[i] + 1 + set.dx[i] * e, cy = rect.top + set.y[i] + 1 + set.dy[i] * e;
      if (m < 0.98) {
        tctx.globalAlpha = al * (1 - m);
        tctx.drawImage(set.spr, cx - size / 2, cy - size / 2, size, size);
      }
      if (m > 0.02) {
        dctx.globalAlpha = al * m;
        dctx.drawImage(cloudSprite, cx - size / 2, cy - size / 2, size, size);
      }
    }
  }

  function clamp01(v) { return Math.min(1, Math.max(0, v)); }

  function collectFades() {
    buildRev();
    fadeEls = Array.prototype.slice.call(document.querySelectorAll("[data-fade]"));
    updateFades();
    buildDust();
  }

  function updateFades() {
    fadeQueued = false;
    var vh = window.innerHeight;
    // The rotating words follow the (eased) dot animation, which can lag behind a fast scroll, so by themselves they
    // could still be on screen when the intro rises into their place. Tie them to the real scroll as well: they fade
    // out only as the first line of the intro closes in on them (and not before), and are gone before the two overlap.
    var introFirst = document.querySelector('[data-fade="about"]');
    if (wordsEl && introFirst && wordTopPx) {
      var wordY = wordsEl.getBoundingClientRect().top + wordTopPx;
      wordsEl.style.opacity = ss(wordY + 50, wordY + 190, introFirst.getBoundingClientRect().top).toFixed(3);
    }
    var dusting = false;
    if (dustDirty) { dctx.setTransform(1, 0, 0, 1, 0, 0); dctx.clearRect(0, 0, dustCanvas.width, dustCanvas.height);
      tctx.setTransform(1, 0, 0, 1, 0, 0); tctx.clearRect(0, 0, textDustCanvas.width, textDustCanvas.height); dustDirty = false; }
    dctx.setTransform(dustDpr, 0, 0, dustDpr, 0, 0);
    tctx.setTransform(dustDpr, 0, 0, dustDpr, 0, 0);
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
      // the intro text breaks into dots as it rises over the portrait, row by row, each row as it reaches the torso;
      // everything else fades at the very top
      var o;
      if (isAbout && DISSOLVE_TEXT) {
        // the torso line: the collar, a little over halfway down the portrait. A row dissolves over the next R pixels above it, so the lines go one after the other, paragraph after paragraph.
        var L = portraitBox ? portraitBox.top + portraitBox.h * 0.55 : vh * 0.45;
        var R = vh * 0.12;
        o = inn;
        var gone = r.bottom < L - R * 0.3;        // every row is already dots
        var started = r.top < L;                  // the first row has reached the line
        if (gone) o = 0;
        // the real letters give way (fast) just above the line, while the dots take over
        var maskCss = "";
        if (started && !gone) {
          var yl = L - r.top;
          maskCss = "linear-gradient(to bottom, transparent " + (yl - R * 0.3).toFixed(1) + "px, #000 " + yl.toFixed(1) + "px)";
        }
        e.style.webkitMaskImage = maskCss; e.style.maskImage = maskCss;
        if (started && r.bottom > L - R) {
          for (var k = 0; k < dustSets.length; k++) {
            if (dustSets[k].el === e) {
              // dots sampled long before the text arrived can sit slightly off the letters: sample once more right as it starts to break up
              if (!dustFresh) { dustFresh = true; var keepFresh = true; buildDust(); dustFresh = keepFresh; queueFades(); k = dustSets.length; continue; }
              // the dots were sampled from a different wrap or size of this paragraph: sample again instead of drawing a ghost copy
              if (Math.abs(r.width - dustSets[k].w) > 1.5 || Math.abs(r.height - dustSets[k].h) > 1.5) {
                if (!dustStale) { dustStale = true; setTimeout(function () { dustStale = false; buildDust(); queueFades(); }, 30); }
              } else { drawDust(dustSets[k], L, R, r); dusting = true; }
            }
          }
        }
      } else if (isAbout) {
        // the intro stays fully visible while it is rising through the upper part of the screen, and only fades once its top passes about a sixth of the way down, just above the header
        o = inn * (1 - ss(vh * 0.16, vh * 0.02, r.top));
        e.style.opacity = o.toFixed(3);       // (set before the copy reads it)
        syncRev(e, r);
      } else {
        o = inn * (1 - ss(vh * 0.3, vh * 0.1, mid));
      }
      e.style.opacity = o.toFixed(3);
      e.style.transform = "translateY(" + ((1 - inn) * 24).toFixed(1) + "px)";
    }
    dctx.globalAlpha = 1;
    tctx.globalAlpha = 1;
    dustDirty = dusting;
  }

  function queueFades() {
    if (!fadeQueued) { fadeQueued = true; requestAnimationFrame(updateFades); }
  }
  window.addEventListener("scroll", queueFades, { passive: true });
  // restored from the browser's back/forward cache: lay the page out again from where it now is
  window.addEventListener("pageshow", function (e) { if (e.persisted) { sizeDust(); buildDust(); queueFades(); } });
  var dustTimer = 0;
  window.addEventListener("resize", function () {
    sizeRevLayer();
    sizeDust();
    clearTimeout(dustTimer);
    dustTimer = setTimeout(function () { buildDust(); queueFades(); }, 200);
    queueFades();
  });
  sizeDust();
  // sample the text again whenever a font finishes loading (fonts.ready can resolve before Geist is even requested,
  // which left dots shaped by the fallback font sitting beside the real text)
  if (document.fonts) {
    var refont = function () { clearTimeout(dustTimer); dustTimer = setTimeout(function () { buildDust(); queueFades(); }, 60); };
    if (document.fonts.addEventListener) document.fonts.addEventListener("loadingdone", refont);
    if (document.fonts.load) document.fonts.load("450 16px Geist").then(refont, function () {});
    if (document.fonts.ready) document.fonts.ready.then(refont);
  }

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
      // hand the data to the admin tools (admin.js), which also give the footer its long-press login
      if (window.MKM && window.MKM.onDataLoaded) window.MKM.onDataLoaded(site);
    })
    .catch(function (e) { console.warn("Could not load site data", e); });
})();
