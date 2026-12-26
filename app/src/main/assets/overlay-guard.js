// AdShield - hidden-overlay ("click-under") hunter + pop-up notice. Isolated world, every frame.
//  * Finds big see-through layers sitting on top of the page/video that exist only to catch clicks,
//    makes them non-clickable and hides them.  Checked at a few points on a timer and again at the
//    exact spot you click (so brand-new overlays are caught on the first click).
//  * Shows a small "Blocked a pop-up - Allow" notice in the top frame.
(() => {
  if (window.__adshieldOverlay) return;
  if (/(^|\.)(youtube(-nocookie)?\.com|youtu\.be)$/i.test(location.hostname)) return;   // YouTube: own engine, nothing to hunt
  window.__adshieldOverlay = true;

  const root = document.documentElement;
  const cfg = () => { try { return JSON.parse(root.dataset.adshield); } catch (_) { return null; } };
  const active = () => { const c = cfg(); return !c || (c.enabled !== false && c.paused !== true && c.hijack !== false); };
  const send = (m) => { try { chrome.runtime.sendMessage(m).catch(() => {}); } catch (_) {} };

  // Our own pieces and well-known UI (player controls, modals, dropdown click-catchers) are never touched.
  const KEEP = /(^|[\s_-])(vjs|jw|jwplayer|plyr|dplayer|art|xgplayer|mejs|fp|flowplayer|clappr|shaka|bmpui|vime|video-js|mui|ant|modal|backdrop|dropdown|popover|dialog|drawer|tooltip|lightbox|cookie|consent|gdpr|toast|snackbar|spinner|loader|loading|skeleton|swal2|sweetalert|fancybox|mfp|reactmodal|headlessui|radix|chakra|offcanvas|select2|datepicker|flatpickr|tippy|adshield)([\s_-]|$)/i;
  const PLAYER_BOX = ".video-js,.jwplayer,.plyr,.dplayer,.art-video-player,.xgplayer,.mejs__container,.flowplayer,[class*='player'],[id*='player']";
  const SKIP_TAG = new Set(["HTML", "BODY", "HEAD", "VIDEO", "AUDIO", "CANVAS", "OBJECT", "EMBED", "PICTURE", "SOURCE", "SVG", "IMG", "INPUT", "BUTTON", "SELECT", "TEXTAREA"]);
  const killed = new WeakSet();
  let killedCount = 0;

  const label = (el) => `${el.getAttribute("class") || ""} ${el.id || ""}`;

  function hasContent(el, cs) {
    if (cs.backgroundImage !== "none" && parseFloat(cs.opacity) > 0.05) return true;
    if (el.querySelector("video,audio,canvas,picture,svg,button,input,select,textarea,embed,object,iframe")) return true;
    if ((el.innerText || "").trim()) return true;
    let n = 0;
    for (const img of el.querySelectorAll("img")) {
      if (n++ > 20) break;
      const r = img.getBoundingClientRect();
      if (r.width > 4 && r.height > 4 && parseFloat(getComputedStyle(img).opacity) > 0.05) return true;
    }
    return false;
  }

  function overlapArea(a, b) {
    const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
    const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    return w > 0 && h > 0 ? w * h : 0;
  }

  function biggestMedia() {
    let best = null, area = 0;
    for (const m of document.querySelectorAll("video,iframe")) {
      const r = m.getBoundingClientRect();
      const a = r.width * r.height;
      if (a > area) { area = a; best = r; }
    }
    return best;
  }

  // Score an element: how strongly does it look like a click-catching ad layer?  (-1 = not a candidate)
  function hijackScore(el, media) {
    if (killed.has(el) || SKIP_TAG.has(el.tagName.toUpperCase()) || el.hasAttribute("data-adshield-ok")) return -1;
    if (el.tagName.indexOf("-") !== -1) return -1;                           // custom elements (ytd-*, app widgets) are real UI
    if (KEEP.test(label(el))) return -1;
    if (el.querySelector("video,audio,canvas")) return -1;                    // anything that holds media is never an ad layer
    const cs = getComputedStyle(el);
    if (cs.pointerEvents === "none" || cs.display === "none" || cs.visibility === "hidden") return -1;
    const isFrame = el.tagName === "IFRAME";
    const pos = cs.position;
    if (pos !== "fixed" && pos !== "absolute" && !isFrame) return -1;

    const vw = innerWidth, vh = innerHeight, r = el.getBoundingClientRect();
    const vis = overlapArea(r, { left: 0, top: 0, right: vw, bottom: vh });
    const big = vis >= 0.3 * vw * vh;
    let overVideo = false;
    if (media) {
      const ma = (media.right - media.left) * (media.bottom - media.top);
      overVideo = ma >= 0.06 * vw * vh && overlapArea(r, media) >= 0.6 * ma;
    }
    if (!big && !overVideo) return -1;

    // must be see-through
    let invisible = parseFloat(cs.opacity) <= 0.05;
    if (!invisible) {
      const bg = cs.backgroundColor;
      const clear = (bg === "transparent" || /rgba\([^)]*,\s*0(\.0+)?\)$/.test(bg)) && cs.backgroundImage === "none";
      invisible = clear && !isFrame && !hasContent(el, cs);
    }
    if (!invisible) return -1;

    const z = parseInt(cs.zIndex, 10);
    let s = 0;
    if (pos === "fixed") s += 2;
    if (z >= 9999) s += 2; else if (z >= 100) s += 1;
    const link = el.tagName === "A" ? el : el.querySelector("a[href]");
    if (link) {
      let ext = false;
      try { ext = new URL(link.href, location.href).origin !== location.origin; } catch (_) {}
      if (link.target === "_blank" || ext) s += 2;
    }
    if (isFrame) {
      let ext = false;
      try { ext = new URL(el.src, location.href).origin !== location.origin; } catch (_) { ext = true; }
      s += ext ? 3 : 1;
    }
    if (el.hasAttribute("onclick")) s += 1;
    const lab = label(el).trim();
    if (!lab || /[a-z0-9]{10,}/i.test(lab) || /\d{4,}/.test(lab)) s += 1;
    if (el.parentElement === document.body || el.parentElement === root) s += 1;
    if ((z < 100 || isNaN(z)) && pos === "absolute" && el.closest(PLAYER_BOX) && !link && !isFrame) s -= 3;
    return s;
  }

  function kill(el) {
    killed.add(el);
    killedCount++;
    el.style.setProperty("pointer-events", "none", "important");
    el.style.setProperty("display", "none", "important");
    el.setAttribute("data-adshield-killed", "1");
    send({ type: "inc", n: 1, kind: "overlays" });
  }

  const firstSeen = new WeakMap();
  function scanPoints(points, atClick) {
    if (!active() || document.hidden) return 0;
    const media = biggestMedia();
    const now = Date.now();
    let n = 0;
    for (const [x, y] of points) {
      let stack;
      try { stack = document.elementsFromPoint(x, y) || []; } catch (_) { continue; }
      for (const el of stack.slice(0, 14)) {
        if (el === root || el === document.body) break;
        try {
          const s = hijackScore(el, media);
          if (s < 3) { firstSeen.delete(el); continue; }
          const t0 = firstSeen.get(el);
          if (t0 === undefined) firstSeen.set(el, now);
          const confirmed = t0 !== undefined && now - t0 >= 400;       // still see-through after a moment: not a fade-in
          if (confirmed || (atClick && s >= 5)) { kill(el); n++; }
        } catch (_) {}
      }
    }
    return n;
  }
  const GRID = () => {
    const w = innerWidth, h = innerHeight;
    return [[.5, .5], [.25, .25], [.75, .25], [.25, .75], [.75, .75], [.5, .15], [.5, .85], [.1, .5], [.9, .5]].map(([a, b]) => [a * w, b * h]);
  };
  const scanAll = () => scanPoints(GRID());

  // ---- timers + DOM changes ----
  let pending = null;
  const later = () => { if (!pending) pending = setTimeout(() => { pending = null; scanAll(); }, 350); };
  new MutationObserver((muts) => {
    for (const m of muts) {
      if (m.type === "attributes" && killed.has(m.target)) {          // page tried to bring it back
        m.target.style.setProperty("pointer-events", "none", "important");
        m.target.style.setProperty("display", "none", "important");
      }
    }
    later();
  }).observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["style", "class", "hidden"] });
  const iv = setInterval(scanAll, 1000);
  addEventListener("load", () => { scanAll(); setTimeout(scanAll, 1500); });
  document.addEventListener("DOMContentLoaded", later);

  // ---- at the moment of the click ----
  addEventListener("pointerdown", (e) => {
    if (!e.isTrusted) return;
    scanPoints([[e.clientX, e.clientY]], true);
  }, true);
  for (const ev of ["mousedown", "mouseup", "click", "auxclick", "touchstart", "touchend"]) {
    addEventListener(ev, (e) => {
      const t = e.target;
      if (t && t.nodeType === 1 && (killed.has(t) || (t.closest && t.closest("[data-adshield-killed]")))) {
        e.stopImmediatePropagation();
        e.preventDefault();
      }
    }, true);
  }

  // ---- pop-up notice: frames report, the top frame shows it ----
  root.addEventListener("adshield-popup-blocked", (ev) => {
    try { const d = JSON.parse(ev.detail); send({ type: "popupBlocked", url: d.url, kind: d.kind, top: window.top === window }); } catch (_) {}
  });

  if (window.top === window) {
    let host = null, count = 0, timer = null;
    const build = () => {
      host = document.createElement("div");
      host.id = "adshield-toast";
      host.style.cssText = "all:initial;position:fixed;right:16px;bottom:16px;z-index:2147483647";
      const sh = host.attachShadow({ mode: "open" });
      sh.innerHTML = `<style>
        .t{font:13px/1.35 system-ui,-apple-system,Segoe UI,sans-serif;display:flex;align-items:center;gap:10px;max-width:360px;padding:10px 12px;
           border-radius:14px;background:#0f172a;color:#e8eefc;border:1px solid #10b981;box-shadow:0 10px 30px rgba(0,0,0,.45);
           animation:in .18s ease-out}
        @keyframes in{from{transform:translateY(8px);opacity:0}to{transform:none;opacity:1}}
        .ic{font-size:18px}.tx{min-width:0}.tx b{display:block;font-weight:650}
        .tx small{display:block;color:#8b9bbd;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:190px}
        button{all:unset;cursor:pointer;padding:5px 10px;border-radius:8px;font-weight:600;font-size:12px}
        .al{background:#10b981;color:#06281d}.al:hover{background:#34d399}.x{color:#8b9bbd}.x:hover{color:#fff}
      </style><div class="t" part="t"><span class="ic">🛡</span><div class="tx"><b></b><small></small></div>
      <button class="al">Allow</button><button class="x" title="Dismiss">✕</button></div>`;
      (document.documentElement).appendChild(host);
      sh.querySelector(".x").onclick = hide;
      return sh;
    };
    const hide = () => { clearTimeout(timer); if (host) { host.remove(); host = null; count = 0; } };
    const show = (info) => {
      if (!document.documentElement) return;
      const c = cfg(); if (c && c.notices === false) return;
      count++;
      const sh = host ? host.shadowRoot : build();
      let h = ""; try { h = new URL(info.url).hostname; } catch (_) {}
      sh.querySelector("b").textContent = count > 1 ? `Blocked ${count} pop-ups` : (info.kind === "redirect" ? "Blocked a redirect" : "Blocked a pop-up");
      sh.querySelector("small").textContent = h || info.url;
      const allow = sh.querySelector(".al");
      allow.style.display = info.top === false && info.kind === "redirect" ? "none" : "";
      allow.onclick = () => {
        if (info.kind === "popup") { window.open(info.url, "_blank"); }
        else root.dispatchEvent(new CustomEvent("adshield-popup-allow", { detail: JSON.stringify({ url: info.url, kind: info.kind }) }));
        hide();
      };
      clearTimeout(timer);
      timer = setTimeout(hide, 6500);
    };
    try { chrome.runtime.onMessage.addListener((m) => { if (m && m.type === "showToast") show(m); }); } catch (_) {}
  }
})();
