// Data-driven rendering of the case-study template (case-studies/view.html), from data/site.json,
// so the admin panel can edit that one JSON file and have the page reflect the change.
// The landing page draws itself (v2.js); it only loads this file for the shared helpers (window.MKM).

(function () {
  const DATA_URL = document.body.dataset.dataUrl || "data/site.json";

  // Escapes text for use in HTML *and* inside quoted attributes (quotes included), so a
  // value can never break out of an attribute.
  const ESC_MAP = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ESC_MAP[c]);
  }

  // Embedded frames must be HTTPS.
  function safeEmbedUrl(u) {
    try {
      return new URL(String(u), location.href).protocol === "https:" ? String(u) : "about:blank";
    } catch (e) {
      return "about:blank";
    }
  }

  // Lightweight markdown-style links: "[label](https://example.com)" inside
  // any admin-editable text becomes a real link. Text is HTML-escaped first
  // so this is the only way to get a tag into the output — a "[...](...)"
  // that isn't a safe http(s)/mailto URL is left as plain (escaped) text.
  const LINK_PATTERN = /\[([^\]]+)\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+)\)/g;
  function linkify(s) {
    return esc(s).replace(
      LINK_PATTERN,
      (_, label, url) => `<a class="text-link" href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`
    );
  }

  async function loadSite() {
    // cache: "no-store" only stops THIS BROWSER from reusing a stale copy —
    // it does nothing about GitHub Pages' own CDN, which caches the file at
    // the edge for several minutes regardless of that header, since the
    // request URL never changes. Appending a unique query string on every
    // load makes each request a genuinely new URL, so the CDN can't serve a
    // cached response for it and always fetches the current file.
    const bustUrl = DATA_URL + (DATA_URL.includes("?") ? "&" : "?") + "t=" + Date.now();
    const res = await fetch(bustUrl, { cache: "no-store" });
    if (!res.ok) throw new Error("Could not load site data (" + res.status + ")");
    return res.json();
  }

  // ---------- shared block renderer (used by case-study pages) ----------
  // Mirrors the structure produced by the import pipeline: a flat, ordered
  // list of blocks. A top-level "heading" starts a new <section>.
  function renderBlocksHTML(blocks, imgBase) {
    let out = [];
    let inSection = false;

    function openSection() {
      if (!inSection) {
        out.push('<section class="case-section">');
        inSection = true;
      }
    }

    for (const b of blocks || []) {
      if (b.type === "heading") {
        if (inSection) out.push("</section>");
        out.push(`<section class="case-section"><h2>${linkify(b.text)}</h2>`);
        inSection = true;
      } else if (b.type === "subheading") {
        openSection();
        out.push(`<h3>${linkify(b.text)}</h3>`);
      } else if (b.type === "paragraph") {
        openSection();
        out.push(`<p>${linkify(b.text)}</p>`);
      } else if (b.type === "list") {
        openSection();
        out.push("<ul>" + (b.items || []).map((i) => `<li>${linkify(i)}</li>`).join("") + "</ul>");
      } else if (b.type === "image-row") {
        openSection();
        const imgs = (b.images || []).filter((i) => i.src);
        if (!imgs.length) continue;
        const cls = imgs.length > 1 ? "case-image-row" : "case-hero-inline";
        out.push(`<div class="${cls}">`);
        for (const img of imgs) {
          const src = img.src.startsWith("http") || img.src.startsWith("../")
            ? img.src
            : (imgBase || "") + img.src;
          const alt = img.alt || "";
          const caption = (img.caption || "").trim();
          out.push(`<div class="case-shot-wrap">`);
          out.push(
            `<button type="button" class="case-shot case-photo" data-preview data-preview-alt="${esc(alt)}">` +
              `<img src="${esc(src)}" alt="${esc(alt)}" loading="lazy"></button>`
          );
          if (caption) out.push(`<p class="case-shot-caption">${linkify(caption)}</p>`);
          out.push(`</div>`);
        }
        out.push("</div>");
      } else if (b.type === "embed") {
        openSection();
        if (!b.url) continue;
        out.push(
          `<div class="case-embed"><iframe src="${esc(safeEmbedUrl(b.url))}" referrerpolicy="strict-origin-when-cross-origin" title="Embedded video" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe></div>`
        );
      }
    }
    if (inSection) out.push("</section>");
    return out.join("\n");
  }

  // ---------- case-study page ----------
  function getSlugFromUrl() {
    const params = new URLSearchParams(location.search);
    return params.get("slug");
  }

  // Pass `preloadedSite` to render from data already in hand instead of fetching it again.
  async function renderCaseStudy(preloadedSite) {
    const root = document.querySelector("[data-case-root]");
    if (!root) return null;
    const site = preloadedSite || (await loadSite());
    const slug = getSlugFromUrl();
    const cs = (site.caseStudies || []).find((c) => c.slug === slug);

    if (!cs) {
      root.innerHTML = '<p class="case-not-found">Work not found.</p>';
      document.title = "Not found — Mahesh Marath";
      return { site, caseStudy: null };
    }

    document.title = `${cs.title} — Mahesh Marath`;
    root.querySelector("[data-cs-title]").textContent = cs.title;
    const subEl = root.querySelector("[data-cs-subtitle]");
    if (cs.subtitle) {
      subEl.innerHTML = linkify(cs.subtitle);
      subEl.hidden = false;
    } else {
      subEl.hidden = true;
    }
    root.querySelector("[data-cs-body]").innerHTML = renderBlocksHTML(cs.blocks, "");

    return { site, caseStudy: cs };
  }

  window.MKM = window.MKM || {};
  window.MKM.renderCaseStudy = renderCaseStudy;
  window.MKM.renderBlocksHTML = renderBlocksHTML;
  window.MKM.getSlugFromUrl = getSlugFromUrl;
  window.MKM.esc = esc;
})();
