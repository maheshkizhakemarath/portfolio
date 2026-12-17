/*!
 * Dot Portrait
 * A cloud of glowing dots that, as you scroll it into view, gathers into your portrait,
 * takes on its colours and then hands over to the real photo, which builds up from the
 * top behind a warm edge while the last dots drift toward you. Scroll back and the photo
 * peels away pixel by pixel into dots again. At rest the photo follows the cursor.
 *
 * Extracted from kostyabuilds.com and made standalone (MIT, https://github.com/kbyvaltcev/portfolio-effects).
 * Adapted for this site: the portrait can settle to one side of the screen (`layout`), so text can
 * sit next to it, and the component reports its blend progress (`onFrame`).
 * Requires three.js r128: https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js
 *
 * Usage:
 *   <div id="portrait" style="height:100vh"></div>
 *   <script>DotPortrait.mount(document.getElementById('portrait'), { photo: 'me.png' });</script>
 */
(function () {
  'use strict';

  // ---------- Everything you would want to change lives here ----------
  const DEFAULTS = {
    // A transparent cut-out of you (PNG or WebP with the background removed), roughly 4:5 or taller.
    // Use a data URI or serve the page over http(s): browsers block reading pixels of local
    // files opened with file://, and the dots take their positions and colours from the pixels.
    photo: null,
    alt: 'Portrait',

    from: 'dust',            // shape the dots start as: 'dust' (a loose cloud) or 'sphere'
    dotColor: '#d4af5f',     // colour of the dots before they take the photo's colours
    fromAlpha: 0.5,          // how strong the starting cloud is (0 to 1)
    edgeColor: '#fff5e0',    // the warm line where dots turn into photo
    dots: 'auto',            // number of dots; 'auto' = 30000, or 16000 on screens under 760px
    dotSize: 'auto',         // 'auto' = 14 (15 on phones)
    dotScale: 1,             // multiplies the dot diameter (0.7 = 30% smaller)
    fit: 0.86,               // how much of the box height the finished portrait fills
    smoothing: 5,            // how quickly it follows the scroll; higher = snappier

    // Scroll mapping: returns 0 when the box starts to enter the screen and 1 when it has
    // "arrived". Default: 1 once the middle of the box reaches the middle of the screen.
    // Where the finished portrait settles, as fractions of the box: x (negative = left), y (positive = up),
    // and a size multiplier. Called on resize with whether the screen is narrow.
    layout: () => ({ x: 0, y: 0, fit: 1 }),
    // What the cursor does: 'tilt' turns the whole cloud toward it (the original); 'repel' pushes the dots
    // near it out of the way, with a soft glow, and lets them settle back.
    bottomFade: 0.22,        // how far up the photo (0-1) its bottom edge dissolves into dots: bigger = a wider, softer spread; 0 = no dissolve, a clean straight edge
    smoothBottom: false,     // true: the photo's bottom edge fades out cleanly instead of breaking into grainy dots
    light: false,            // set true on a light page: the cursor glow darkens the dots instead of brightening them
    hover: 'tilt',
    sticker: 0,              // 0 = off; otherwise the width (as a share of the photo's height, ~0.03) of a die-cut border around the finished photo, like a sticker
    stickerFold: 0.1,        // how far the bottom-right corner is folded back (0.1 = a small corner); only with sticker
    stickerColor: '#faf6f0', // colour of that border
    hoverLift: 0,            // 0-1: how far the colours the cursor reveals are lightened toward cream (for dark pages)
    spread: 1,               // how far the starting cloud reaches: 1 fits the box, 2 runs well past its edges
    edgeFade: true,          // fade dots out near the box edges (turn off when the cloud should bleed off-screen)
    onFrame: null,
    dissolve: null,          // optional function returning 0-1: the finished portrait breaks into drifting dots, starting at the head and working down
    onLayout: null,          // called with { w, h } (CSS pixels) of the finished portrait, on resize and once the photo is read           // called every frame with the eased progress (0 to 1)

    progress: (rect, vh) => (vh - rect.top) / (vh * 0.5 + rect.height * 0.5)
  };

  const reduceMQ = matchMedia('(prefers-reduced-motion: reduce)');
  const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  const clamp01 = v => Math.min(1, Math.max(0, v));

  function loadPhoto(src) {
    return new Promise(res => { if (!src) return res(null); const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
  }

  function mountStill(el, o) {
    const img = document.createElement('img'); img.alt = o.alt; if (o.photo) img.src = o.photo;
    Object.assign(img.style, { display: 'block', maxWidth: '100%', maxHeight: '100%', margin: '0 auto', objectFit: 'contain' });
    el.appendChild(img); el.classList.add('dot-portrait--still');
    return { destroy() { img.remove(); } };
  }

  function mount(el, options) {
    const o = Object.assign({}, DEFAULTS, options || {});
    if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
    let renderer;
    try { if (!window.THREE) throw 0; renderer = new THREE.WebGLRenderer({ canvas: document.createElement('canvas'), alpha: true, antialias: false }); }
    catch (e) { return mountStill(el, o); }
    const T = window.THREE;
    const canvas = renderer.domElement;
    canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', o.alt);
    Object.assign(canvas.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', display: 'block', opacity: '0', transition: 'opacity 1.2s ease' });
    el.appendChild(canvas);
    const pr = Math.min(devicePixelRatio || 1, 2);
    renderer.setPixelRatio(pr);
    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(45, 1, 0.1, 50);
    camera.position.z = 6;

    const N = o.dots === 'auto' ? (innerWidth < 760 ? 16000 : 30000) : o.dots;
    let seed = 7;
    const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(6.2832 * rnd());
    const dir = () => { let x = gauss(), y = gauss(), z = gauss(); const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };

    // starting shapes
    const sphere = () => { const d = dir(); const r = 1.45 * (1 + 0.05 * gauss()); return [d[0] * r, d[1] * r, d[2] * r]; };
    // on tall, narrow screens the cloud is stretched upward so it fills the screen instead of a small blob
    const tall = innerWidth < 760 && innerHeight > innerWidth * 1.2;
    const dust = () => { const d = dir(), r = 1.6 + Math.pow(rnd(), 0.6) * 2.2; return tall ? [d[0] * r * 0.62, d[1] * r * 1.45, d[2] * r * 0.6 - 0.5] : [d[0] * r * 1.3, d[1] * r * 0.9, d[2] * r * 0.6 - 0.5]; };
    const build = f => { const a = new Float32Array(N * 3); for (let j = 0; j < N; j++) { const p = f(); a[j * 3] = p[0]; a[j * 3 + 1] = p[1]; a[j * 3 + 2] = p[2]; } return a; };
    const FROM = build(o.from === 'sphere' ? sphere : dust);
    let FROM_X = 0, FROM_Y = 0; // 95th-percentile reach of the cloud, used to keep it inside the box
    { const xs = [], ys = []; for (let j = 0; j < N; j += 7) { xs.push(Math.abs(FROM[j * 3])); ys.push(Math.abs(FROM[j * 3 + 1])); }
      xs.sort((a, b) => a - b); ys.sort((a, b) => a - b); FROM_X = xs[Math.floor(xs.length * 0.95)] || 1; FROM_Y = ys[Math.floor(ys.length * 0.95)] || 1; }
    let FACE = FROM;
    const COL = new Float32Array(N * 3).fill(0.5);
    const KEY = new Float32Array(N);
    const DOT = hex(o.dotColor);

    const pix = im => { const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, im.width, im.height); return x.getImageData(0, 0, im.width, im.height).data; };
    // A small copy of the photo drives the dots: alpha = silhouette, brightness = how densely dots land.
    const small = (im, h) => { const c = document.createElement('canvas'); c.height = h; c.width = Math.round(im.width * h / im.height); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return c; };

    let photo = null, shadow = null, flap = null, keyTex = null;
    const group = new T.Group(); scene.add(group);

    // The real photo sits sharp at rest. On scroll it peels away pixel by pixel; each pixel becomes a dot of the same colour at the same spot.
    function faceFrom(pIm) {
      const im = small(pIm, 390);
      const cw = im.width, ch = im.height, px = pix(im);
      const key = new Float32Array(cw * ch);
      for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
        const h = Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
        key[y * cw + x] = Math.min(1, 0.5 * h + 0.5 * (1 - y / ch)); // top first, with a grain
      }
      const cdf = new Float32Array(cw * ch); let tot = 0;
      for (let k = 0; k < cw * ch; k++) { const lum = (0.3 * px[4 * k] + 0.59 * px[4 * k + 1] + 0.11 * px[4 * k + 2]) / 255; tot += px[4 * k + 3] > 127 ? 0.55 + 0.45 * lum : 0; cdf[k] = tot; }
      if (tot <= 0) return null;
      const sc = 3.7 / ch, out = new Float32Array(N * 3);
      for (let j = 0; j < N; j++) {
        const r = rnd() * tot; let lo = 0, hi = cdf.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cdf[m] < r) lo = m + 1; else hi = m; }
        const x = lo % cw + rnd() - 0.5, y = Math.floor(lo / cw) + rnd() - 0.5;
        out[j * 3] = (x - cw / 2) * sc; out[j * 3 + 1] = -(y - ch * 0.5) * sc; out[j * 3 + 2] = 0;
        COL[j * 3] = px[4 * lo] / 255 * 0.92; COL[j * 3 + 1] = px[4 * lo + 1] / 255 * 0.92; COL[j * 3 + 2] = px[4 * lo + 2] / 255 * 0.92;
        KEY[j] = key[lo];
      }
      // key texture (row 0 = bottom)
      const kd = new Uint8Array(cw * ch * 4);
      for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { const v = Math.round(key[y * cw + x] * 255), o4 = ((ch - 1 - y) * cw + x) * 4; kd[o4] = kd[o4 + 1] = kd[o4 + 2] = v; kd[o4 + 3] = 255; }
      keyTex = new T.DataTexture(kd, cw, ch, T.RGBAFormat); keyTex.needsUpdate = true;
      const tex = t => { const x = new T.Texture(t); x.needsUpdate = true; x.minFilter = T.LinearFilter; x.generateMipmaps = false; return x; };
      // Sticker bits shared by the photo, its border and the folded corner (all work in the photo's own uv space)
      const asp = cw / ch, fd = o.stickerFold, fn = [0.7619, -0.6477];
      const foldU = { uAsp: { value: asp }, uFoldN: { value: new T.Vector2(fn[0], fn[1]) }, uFoldP: { value: new T.Vector2(asp - fn[0] * fd, -fn[1] * fd) } };
      const STK = `
        uniform float uAsp; uniform vec2 uFoldN, uFoldP;
        float foldD(vec2 p){ return dot(vec2(p.x * uAsp, p.y) - uFoldP, uFoldN); }
        float sk(vec2 p){ return clamp(1. + .34 * sin(p.x * 7. + 1.3 * sin(p.y * 5. + .6)) + .24 * sin(p.y * 11. + 2.1 + p.x * 3.), .45, 1.5); }
        float crease(vec2 q, vec2 O, vec2 t, float len, float amp){
          vec2 nn = vec2(-t.y, t.x), r = q - O; float u = dot(r, t);
          float l = dot(r, nn) + .011 * sin(u * 23.), v = l / .009;
          return amp * exp(-pow(u / len, 2.)) * (exp(-pow(v - 1.2, 2.)) - exp(-pow(v + 1.2, 2.)));
        }
        float wr(vec2 p){
          vec2 q = vec2(p.x * uAsp, p.y);
          return crease(q, vec2(uAsp * .72, .17), normalize(vec2(.95, .3)), .22, .9)
               + crease(q, vec2(uAsp * .28, .11), normalize(vec2(1., -.28)), .17, .7)
               + crease(q, vec2(uAsp * .64, .045), normalize(vec2(.5, .85)), .13, 1.);
        }
        float curl(float d){ return exp(-pow((d + .035) / .03, 2.)) * step(d, 0.); }   // a lifted sheen where the corner bends
      `;
      const ec = hex(o.edgeColor);
      const pm = new T.ShaderMaterial({
        transparent: true, depthWrite: false,
        uniforms: { map: { value: tex(pIm) }, keyT: { value: keyTex }, uCut: { value: -0.1 }, uDisV: { value: 2 }, uBot: { value: o.bottomFade }, uSmooth: { value: o.smoothBottom ? 1 : 0 }, uEdge: { value: new T.Vector3(ec[0], ec[1], ec[2]) }, uFold: { value: o.sticker > 0 ? 1 : 0 }, uAsp: foldU.uAsp, uFoldN: foldU.uFoldN, uFoldP: foldU.uFoldP },
        vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
        fragmentShader: `
          uniform sampler2D map, keyT; uniform float uCut, uBot, uSmooth, uDisV, uFold; uniform vec3 uEdge; varying vec2 vUv;
          ${STK}
          void main(){
            if (vUv.y > uDisV) discard;   // the head has already come apart into dots
            float fdd = foldD(vUv); if (uFold > .5 && fdd > 0.) discard;   // the folded-over corner
            vec4 ph = texture2D(map, vUv); float a = ph.a; if (a < 0.004) discard;
            float g = fract(sin(dot(floor(vUv*vec2(420.,455.)), vec2(12.9898,78.233)))*43758.5453);
            float bf = uBot > 0.0001 ? smoothstep(0.0, uBot, vUv.y) : 1.0;   // bottomFade 0 = a clean, straight cut
            if (uSmooth < .5) { if (g > bf) discard; } else a *= bf;   // grainy dots, or a clean soft fade
            if (a < 0.004) discard;
            float k = texture2D(keyT, vUv).r; if (k < uCut) discard;
            vec3 c = ph.rgb;
            float edge = (1. - smoothstep(uCut, uCut + 0.035, k)) * step(0.0, uCut);
            c = mix(c, uEdge, edge*0.85);
            if (uFold > .5) { float wv = wr(vUv); c = c * (1. + .14 * wv + .09 * curl(fdd)) + .06 * wv; }
            gl_FragColor = vec4(c, a);
          }`
      });
      photo = new T.Mesh(new T.PlaneGeometry(cw * sc, ch * sc), pm); photo.renderOrder = -1;
      group.add(photo);
      if (o.sticker > 0) {
        // The sticker: a die-cut border (the photo's silhouette grown by a fixed, slightly uneven width), plus a corner folded back over it showing the paper backing.
        const w = o.sticker, pad = w * 1.6, sc2 = hex(o.stickerColor);
        const U = { map: pm.uniforms.map, uSh: { value: 0 }, uRad: { value: w }, uCol: { value: new T.Vector3(sc2[0], sc2[1], sc2[2]) }, uPad: { value: new T.Vector2(pad / asp, pad) }, uAsp: foldU.uAsp, uFoldN: foldU.uFoldN, uFoldP: foldU.uFoldP };
        const vs = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`;
        const COVER = `
          uniform sampler2D map; uniform float uSh, uRad; uniform vec2 uPad; uniform vec3 uCol; varying vec2 vUv;
          ${STK}
          float at(vec2 q){ return texture2D(map, clamp(q, 0., 1.)).a * step(0., q.x) * step(q.x, 1.) * step(0., q.y) * step(q.y, 1.); }
          float cover(vec2 p){
            float m = at(p), R = uRad * sk(p);
            for (int j = 1; j <= 3; j++) {
              float r = R * float(j) / 3.;
              for (int i = 0; i < 48; i++) {
                float th = (float(i) + .5 * float(j)) * 0.1309;
                m = max(m, at(p + vec2(cos(th) / uAsp, sin(th)) * r));
              }
            }
            return smoothstep(.25, .75, m);
          }`;
        const mk = (frag, order) => {
          const sm = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: U, vertexShader: vs, fragmentShader: COVER + frag });
          const m = new T.Mesh(new T.PlaneGeometry(cw * sc * (1 + 2 * pad / asp), ch * sc * (1 + 2 * pad)), sm); m.renderOrder = order; m.visible = false; group.add(m); return m;
        };
        shadow = mk(`
          void main(){
            vec2 p = (vUv - .5) * (1. + 2. * uPad) + .5;
            float d = foldD(p); if (d > 0.) discard;
            float a = cover(p) * uSh; if (a < .003) discard;
            vec3 c = uCol * (1. + 1.4 * (.12 * wr(p) + .09 * curl(d)));
            gl_FragColor = vec4(c, a);
          }`, -2);
        flap = mk(`
          void main(){
            vec2 p = (vUv - .5) * (1. + 2. * uPad) + .5;
            float d = foldD(p); if (d > 0.) discard;
            vec2 q = vec2(p.x * uAsp, p.y) - 2. * d * uFoldN;                // where this bit of the flap came from
            vec2 pr = vec2(q.x / uAsp, q.y);
            float a = cover(pr) * uSh; if (a < .003) discard;
            float k = smoothstep(0., .14, -d);
            vec3 c = vec3(.965, .945, .89) * (.86 + .14 * k);                // the paper backing, a touch darker at the crease
            c += .05 * smoothstep(.02, .0, -d) ;
            gl_FragColor = vec4(c, a);
          }`, 1);
      }
      faceW = cw * sc;
      return out;
    }

    const R = new Float32Array(N), D = new Float32Array(N * 3);
    for (let j = 0; j < N; j++) { R[j] = rnd(); const d = dir(); D[j * 3] = d[0]; D[j * 3 + 1] = d[1]; D[j * 3 + 2] = d[2]; }

    // The scroll morph runs on the GPU: each dot keeps its start (position), its spot in the
    // portrait (aFace), its colour there (aCol) and a burst direction (aDir), and the shader
    // blends them. Scrolling only changes a few numbers, so it stays smooth on slow phones.
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(FROM, 3));
    const faceAttr = new T.BufferAttribute(new Float32Array(FROM), 3);
    geo.setAttribute('aFace', faceAttr);
    geo.setAttribute('aDir', new T.BufferAttribute(D, 3));
    geo.setAttribute('aR', new T.BufferAttribute(R, 1));
    geo.setAttribute('aKey', new T.BufferAttribute(KEY, 1));
    const vcol = new Float32Array(N * 3); for (let j = 0; j < N; j++) vcol.set(DOT, j * 3);
    const colAttr = new T.BufferAttribute(vcol, 3);
    geo.setAttribute('aCol', colAttr);
    const mat = new T.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTime: { value: 0 }, uSize: { value: 15 }, uPR: { value: pr }, uAlpha: { value: 0.9 }, uCut: { value: 2 }, uLift: { value: 0 }, uDisY: { value: 99 }, uDisBand: { value: 1.1 },
        uM: { value: 0 }, uBurst: { value: 0 }, uFrom: { value: 1 }, uEdge: { value: o.edgeFade ? 1 : 0 }, uMouse: { value: new T.Vector2(9, 9) }, uRep: { value: 0 }, uLiftCol: { value: o.hoverLift }, uLight: { value: o.light ? 1 : 0 }, uAspect: { value: 1 }, uDot: { value: new T.Vector3(DOT[0], DOT[1], DOT[2]) } },
      vertexShader: `
        attribute float aR, aKey; attribute vec3 aCol, aFace, aDir; uniform float uTime, uSize, uPR, uCut, uLift, uDisY, uDisBand, uM, uBurst, uFrom, uEdge, uRep, uAspect, uLiftCol; uniform vec2 uMouse; uniform vec3 uDot;
        varying vec3 vCol; varying float vOn, vFade, vGlow;
        void main(){
          vCol = mix(uDot, aCol, uM);
          // head-first dissolve: dots above the line break away, the further above it the further they have drifted
          float dRaw = aFace.y - uDisY;
          float dT = smoothstep(0., uDisBand, dRaw);
          vOn = max(step(aKey, uCut), step(0.001, dRaw));
          float lift = clamp(uCut - aKey, 0., 1.) * uLift;
          vec3 p = mix(position * uFrom, aFace, uM) + aDir * (uBurst * (0.35 + aR * 1.4));
          p += 0.022*vec3(sin(uTime*1.3+aR*40.), cos(uTime*1.1+aR*31.), sin(uTime*.9+aR*17.));
          p += aDir * (dT * (0.45 + aR * 1.1)); p.y += dT * (0.25 + aR * 0.5);
          p.z += lift*(0.9 + aR*0.9); p.xy *= 1. + lift*0.12; p.y += lift*lift*0.35*(aR - 0.3);
          vec4 mv = modelViewMatrix*vec4(p,1.);
          gl_PointSize = uSize*uPR*(.55+aR*.9)/-mv.z;
          gl_Position = projectionMatrix*mv;
          // fade dots out near the edges of the box, so the loose cloud never shows a hard rectangle
          vec2 n = abs(gl_Position.xy / gl_Position.w);
          vFade = mix(1., (1. - smoothstep(0.8, 1.0, n.x)) * (1. - smoothstep(0.8, 1.0, n.y)), uEdge) * (1. - smoothstep(0.3, 1., dT));
          // cursor: dots close to it are pushed away (in screen space) and glow, then drift back
          vec2 ndc = gl_Position.xy / gl_Position.w;
          vec2 dd = (ndc - uMouse) * vec2(uAspect, 1.);
          float rr = length(dd);
          // cursor: dots close to it swell a little and take on the portrait's real colours, then fade back to grey
          float inf = uRep * exp(-rr*rr/0.0125) * (0.6 + 0.8*aR);
          vCol = mix(vCol, mix(aCol, vec3(0.98, 0.96, 0.92), uLiftCol), min(1., inf * 1.5));
          gl_PointSize *= 1. + inf * 0.7;
          vGlow = 0.;
          vFade *= 1. + inf * 4.;   // the dots under the cursor also firm up, even when the cloud itself is very faint
        }`,
      fragmentShader: `
        uniform float uAlpha, uLight; varying vec3 vCol; varying float vOn, vFade, vGlow;
        void main(){
          float d = length(gl_PointCoord-.5); if(d>.5 || vOn < .5 || vFade < .01) discard;
          gl_FragColor = vec4(mix(vCol + vGlow*0.35, vCol * (1. - vGlow*0.45), uLight), min(1., smoothstep(.5,.2,d)*uAlpha*vFade*(1. + vGlow*0.8)));
        }`
    });
    group.add(new T.Points(geo, mat));

    let W = 0, H = 0, narrow = false, faceW = 3.4, lay = { x: 0, y: 0, fit: 1 };
    function resize() {
      const r = el.getBoundingClientRect(); W = Math.max(1, r.width); H = Math.max(1, r.height); narrow = innerWidth < 760;
      lay = Object.assign({ x: 0, y: 0, fit: 1 }, o.layout(narrow, W / H));
      renderer.setSize(W, H, false); camera.aspect = W / H; camera.updateProjectionMatrix();
      report();
    }
    // size of the finished portrait on screen, mirroring the scale used in frame()
    function report() {
      if (!o.onLayout) return;
      const vh = 2 * 6 * Math.tan(22.5 * Math.PI / 180), vw = vh * camera.aspect;
      const fit = Math.min(vh * o.fit / (3.7 * 1.1), vw * 0.92 / (faceW * 1.1));
      const k = fit * 1.1 * lay.fit * (H / vh);
      const cy = H / 2 - (lay.y * vh - 0.05 * fit) * (H / vh);   // screen y of the portrait's centre when finished
      o.onLayout({ w: faceW * k, h: 3.7 * k, top: cy - 1.85 * k, bottom: cy + 1.85 * k });
    }
    const ro = 'ResizeObserver' in window ? new ResizeObserver(resize) : null;
    if (ro) ro.observe(el); else addEventListener('resize', resize);

    const mouse = { x: 0, y: 0, tx: 0, ty: 0, nx: 9, ny: 9, rep: 0, near: false };
    const onMove = e => {
      if (e.pointerType === 'touch') return;
      mouse.tx = e.clientX / innerWidth * 2 - 1; mouse.ty = e.clientY / innerHeight * 2 - 1;
      const r = el.getBoundingClientRect();
      mouse.nx = (e.clientX - r.left) / r.width * 2 - 1; mouse.ny = -((e.clientY - r.top) / r.height * 2 - 1);
      mouse.near = true;
    };
    const onLeave = () => { mouse.near = false; };
    addEventListener('pointermove', onMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', onLeave);

    const target = () => { const r = el.getBoundingClientRect(); return clamp01(o.progress(r, innerHeight)); };
    let cur = target();
    resize();

    loadPhoto(o.photo).then(im => {
      if (!im) { console.warn('DotPortrait: photo did not load'); return; }
      try { const f = faceFrom(im); if (f) { FACE = f; faceAttr.copyArray(f); faceAttr.needsUpdate = true; colAttr.copyArray(COL); colAttr.needsUpdate = true; geo.attributes.aKey.needsUpdate = true; report(); } }
      catch (e) { console.warn('DotPortrait: could not read the photo pixels. Serve the page over http(s) or pass the photo as a data URI.', e); }
    });

    function frame(f, t) {
      const reduce = reduceMQ.matches;
      const m = ss(0.2, 0.8, f);
      mat.uniforms.uM.value = m;
      mat.uniforms.uBurst.value = reduce ? 0 : Math.sin(Math.PI * m);
      // size: fit the finished portrait to the box
      const vh = 2 * 6 * Math.tan(22.5 * Math.PI / 180), vw = vh * camera.aspect;
      const fit = Math.min(vh * o.fit / (3.7 * 1.1), vw * 0.92 / (faceW * 1.1));
      const hero = m;
      group.position.set(lay.x * vw * hero, (lay.y * vh - 0.05 * fit) * hero, 0);
      group.scale.setScalar(fit * (1 + hero * 0.1) * (1 + (lay.fit - 1) * hero));
      // shrink the starting cloud to about the size of the box (it is drawn at the portrait's scale)
      mat.uniforms.uFrom.value = Math.min(1, (vw * 0.5) / (FROM_X * fit), (vh * 0.5) / (FROM_Y * fit)) * o.spread;
      mouse.x += (mouse.tx - mouse.x) * 0.05; mouse.y += (mouse.ty - mouse.y) * 0.05;
      const tilt = o.hover === 'tilt' ? 1 : 0;
      // the repel point follows the cursor a little behind it; the push fades in and out as it enters and leaves
      mat.uniforms.uMouse.value.x += (mouse.nx - mat.uniforms.uMouse.value.x) * (mat.uniforms.uMouse.value.x > 5 ? 1 : 0.25);
      mat.uniforms.uMouse.value.y += (mouse.ny - mat.uniforms.uMouse.value.y) * (mat.uniforms.uMouse.value.y > 5 ? 1 : 0.25);
      mouse.rep += ((o.hover !== 'tilt' && mouse.near && !reduce ? 1 : 0) - mouse.rep) * 0.12;
      mat.uniforms.uRep.value = mouse.rep; mat.uniforms.uAspect.value = camera.aspect;
      const a = 1 - f;
      const sway = reduce ? 0 : Math.sin(t * 0.25) * (0.4 - hero * 0.32);
      const flat = photo ? 1 - ss(0.0, 0.25, a) : 0;
      group.rotation.y = (sway + tilt * mouse.x * (0.45 - hero * 0.2)) * (1 - flat);
      group.position.x += tilt * mouse.x * 0.06 * flat; group.position.y -= tilt * mouse.y * 0.04 * flat;
      { const on = a < 1 && photo;
        const cut = on ? -0.06 + 1.12 * ss(0.015, 0.3, a) : 2;
        mat.uniforms.uCut.value = cut; mat.uniforms.uLift.value = on ? 1 - ss(0.22, 0.6, a) : 0;
        if (photo) { photo.visible = cut < 1.06; photo.material.uniforms.uCut.value = cut; } }
      { const d = o.dissolve && a < 0.02 ? clamp01(o.dissolve()) : 0;
        const y = d > 0 ? 1.85 - d * (3.7 + mat.uniforms.uDisBand.value) : 99;
        mat.uniforms.uDisY.value = y;
        if (photo) photo.material.uniforms.uDisV.value = d > 0 ? 0.5 + y / 3.7 : 2;
        if (shadow) { const sh = (o.sticker > 0 ? 1 : 0) * (1 - ss(0.0, 0.12, a)) * (1 - ss(0.0, 0.1, d)); shadow.material.uniforms.uSh.value = sh; shadow.visible = sh > 0.003; flap.visible = shadow.visible; } }
      group.rotation.x = (tilt * mouse.y * 0.25 + (reduce ? 0 : Math.sin(t * 0.2) * 0.06)) * (1 - flat);
      mat.uniforms.uTime.value = reduce ? 0 : t;
      mat.uniforms.uSize.value = (o.dotSize === 'auto' ? (narrow ? 15 : 14) : o.dotSize) * o.dotScale;
      mat.uniforms.uAlpha.value = 0.92 * (o.fromAlpha + (1 - o.fromAlpha) * m);
      renderer.render(scene, camera);
      if (o.onFrame) o.onFrame(f);
    }

    // run only while the portrait is on screen
    let visible = true, raf = 0, prev = 0, alive = true; const t0 = performance.now();
    const io = 'IntersectionObserver' in window ? new IntersectionObserver(es => { visible = es.some(e => e.isIntersecting); if (visible && !raf) { prev = 0; raf = requestAnimationFrame(loop); } }, { rootMargin: '100px' }) : null;
    if (io) io.observe(el);
    function loop(now) {
      raf = 0; if (!alive) return;
      const dt = prev ? Math.min(0.05, (now - prev) / 1000) : 1 / 60; prev = now;
      const tgt = target();
      cur += (tgt - cur) * (reduceMQ.matches ? 1 : Math.min(1, dt * o.smoothing));
      frame(cur, (now - t0) / 1000);
      if (canvas.style.opacity === '0') canvas.style.opacity = '1';
      if (visible) raf = requestAnimationFrame(loop);
    }
    raf = requestAnimationFrame(loop);
    // Coming back to the page with the browser's back button can restore it from memory (bfcache), frozen mid-frame:
    // restart the loop, and read the scroll position again, so the portrait picks up exactly where the page now is.
    const wake = () => { if (!alive) return; prev = 0; cur = target(); if (!raf) raf = requestAnimationFrame(loop); };
    addEventListener('pageshow', wake);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });

    return {
      // change the cloud's dot colour and how far the cursor's reveal is lightened (used when the page palette changes)
      setColors(c) { if (c.dotColor) { const d = hex(c.dotColor); mat.uniforms.uDot.value.set(d[0], d[1], d[2]); } if (c.hoverLift != null) mat.uniforms.uLiftCol.value = c.hoverLift; },
      destroy() { alive = false; cancelAnimationFrame(raf); if (io) io.disconnect(); if (ro) ro.disconnect(); removeEventListener('pointermove', onMove); removeEventListener('pageshow', wake); document.documentElement.removeEventListener('pointerleave', onLeave); canvas.remove(); renderer.dispose(); if (renderer.forceContextLoss) renderer.forceContextLoss(); }
    };
  }

  window.DotPortrait = { mount, defaults: DEFAULTS };
})();
