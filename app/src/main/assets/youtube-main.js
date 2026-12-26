// AdShield - YouTube engine (page world).
//  1) Strips ad data from player/next/browse responses so ads are never scheduled.
//  2) Runtime guard: if an ad still plays, auto-clicks Skip, jumps to the end of the ad,
//     and as a last resort reloads the video at the same position.
(() => {
  if (window.__adshieldYT) return;
  window.__adshieldYT = true;

  const root = document.documentElement;
  const cfg = () => { try { return JSON.parse(root.dataset.adshield); } catch (_) { return null; } };
  const active = () => { const c = cfg(); return !c || (c.enabled && c.youtube && !c.paused); };

  // ---------- 1. data stripping ----------
  const AD_KEYS = ["adPlacements", "adSlots", "playerAds", "adBreakHeartbeatParams", "adBreakParams", "paidContentOverlay"];

  function isAdItem(i) {
    return !!(i.adSlotRenderer || i.promotedSparklesWebRenderer || i.promotedSparklesTextSearchRenderer ||
      i.compactPromotedVideoRenderer || i.promotedVideoRenderer || i.searchPyvRenderer ||
      i.displayAdRenderer || i.bannerPromoRenderer || i.statementBannerRenderer ||
      i.brandVideoSingletonRenderer || i.brandVideoShelfRenderer ||
      (i.richItemRenderer && i.richItemRenderer.content && i.richItemRenderer.content.adSlotRenderer));
  }

  function clean(obj) {
    if (!obj || typeof obj !== "object" || !active()) return obj;
    try {
      const stack = [obj];
      let guard = 0;
      while (stack.length && guard++ < 30000) {
        const cur = stack.pop();
        if (Array.isArray(cur)) {
          for (let i = cur.length - 1; i >= 0; i--) {
            const it = cur[i];
            if (it && typeof it === "object") { if (isAdItem(it)) cur.splice(i, 1); else stack.push(it); }
          }
        } else {
          for (const k of AD_KEYS) if (k in cur) delete cur[k];
          for (const k in cur) { const v = cur[k]; if (v && typeof v === "object") stack.push(v); }
        }
      }
    } catch (_) {}
    return obj;
  }

  const origParse = JSON.parse;
  JSON.parse = function (text, reviver) {
    const out = origParse.call(this, text, reviver);
    if (out && typeof out === "object" && (out.playerResponse || out.adPlacements || out.playerAds ||
        out.adSlots || out.streamingData || out.contents || out.onResponseReceivedActions || out.response)) clean(out);
    return out;
  };

  const origJson = Response.prototype.json;
  Response.prototype.json = function () {
    return origJson.call(this).then((d) => {
      if (/\/youtubei\/v1\/(player|next|browse|search|reel)/.test(this.url || "")) clean(d);
      return d;
    });
  };

  for (const name of ["ytInitialPlayerResponse", "ytInitialData"]) {
    let value;
    try {
      Object.defineProperty(window, name, { configurable: true, get() { return value; }, set(v) { value = clean(v); } });
    } catch (_) {}
  }

  // ---------- 2. runtime ad skipper ----------
  const SKIP_SEL = [".ytp-skip-ad-button", ".ytp-ad-skip-button", ".ytp-ad-skip-button-modern",
    ".ytp-ad-skip-button-container button", "button.ytp-ad-skip-button-modern"].join(",");
  const CLOSE_SEL = [".ytp-ad-overlay-close-button", ".ytp-ad-overlay-close-container"].join(",");

  let adSince = 0, lastRecover = 0, lastGood = 0, counted = false, savedRate = 1, savedMuted = false;

  const press = (el) => {
    for (const t of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"])
      el.dispatchEvent(new MouseEvent(t, { bubbles: true, cancelable: true, view: window }));
  };
  const videoId = () => new URLSearchParams(location.search).get("v") ||
    (location.pathname.match(/^\/(?:shorts|embed|live)\/([\w-]{6,})/) || [])[1];

  function pill(player, on) {
    let p = player.querySelector("#adshield-pill");
    if (!on) { if (p) p.remove(); return; }
    if (p) return;
    p = document.createElement("div");
    p.id = "adshield-pill";
    p.textContent = "🛡 AdShield · skipping ad…";
    p.style.cssText = "position:absolute;top:12px;left:12px;z-index:70;padding:6px 12px;border-radius:999px;" +
      "background:rgba(16,185,129,.94);color:#fff;font:600 12px system-ui,sans-serif;pointer-events:none;" +
      "box-shadow:0 2px 10px rgba(0,0,0,.4)";
    player.appendChild(p);
  }

  function tick() {
    if (!active()) return;

    // Anti-adblock wall: remove and resume.
    const wall = document.querySelector("ytd-enforcement-message-view-model");
    if (wall) {
      (wall.closest("tp-yt-paper-dialog") || wall).remove();
      document.querySelectorAll("tp-yt-iron-overlay-backdrop").forEach((e) => e.remove());
      const v = document.querySelector("video");
      if (v && v.paused) v.play().catch(() => {});
    }

    const player = document.getElementById("movie_player") || document.querySelector(".html5-video-player");
    if (!player) return;
    const video = player.querySelector("video.html5-main-video") || player.querySelector("video");
    if (!video) return;

    document.querySelectorAll(CLOSE_SEL).forEach(press); // banner overlay ads

    const isAd = player.classList.contains("ad-showing") || player.classList.contains("ad-interrupting");

    if (isAd) {
      if (!adSince) {
        adSince = Date.now(); counted = false;
        savedRate = video.playbackRate || 1; savedMuted = video.muted;
        pill(player, true);
      }
      document.querySelectorAll(SKIP_SEL).forEach(press);
      video.muted = true;
      try { video.playbackRate = 16; } catch (_) {}
      const d = video.duration;
      if (Number.isFinite(d) && d > 0 && video.currentTime < d - 0.1) {
        try { video.currentTime = d - 0.05; } catch (_) {}
      }
      if (video.paused) video.play().catch(() => {});
      if (!counted) { counted = true; root.dispatchEvent(new CustomEvent("adshield-yt-skipped")); }

      // Last resort: ad survived 2.5s -> reload the same video at the same position.
      const now = Date.now();
      if (now - adSince > 2500 && now - lastRecover > 8000) {
        const id = videoId();
        if (id && typeof player.loadVideoById === "function") {
          lastRecover = now;
          try { player.loadVideoById(id, lastGood || 0); } catch (_) {}
        }
      }
    } else {
      if (adSince) {
        adSince = 0;
        video.playbackRate = savedRate === 16 ? 1 : savedRate;
        video.muted = savedMuted;
        pill(player, false);
      }
      if (video.currentTime > 0 && !video.seeking) lastGood = video.currentTime;
    }
  }

  setInterval(tick, 100);
})();
