// AdShield - in-player ads on non-YouTube video sites (video.js, JW Player, Google IMA, ...).
// When a player enters "ad playing" mode, mute the ad, fast-forward it and press its Skip button.
(() => {
  if (window.__adshieldPlayerAds) return;
  if (/(^|\.)(youtube(-nocookie)?\.com|youtu\.be)$/i.test(location.hostname)) return;   // YouTube has its own engine
  window.__adshieldPlayerAds = true;

  const root = document.documentElement;
  const cfg = () => { try { return JSON.parse(root.dataset.adshield); } catch (_) { return null; } };
  const active = () => { const c = cfg(); return !c || (c.enabled !== false && c.paused !== true && c.cosmetic !== false); };

  const AD_BOX = [".vjs-ad-playing", ".jw-flag-ads", ".jw-flag-ads-vpaid", ".jw-flag-ads-googleima", ".jw-flag-ads-hide-controls",
    ".ima-ad-container", ".videoAdUi", "[class*='ad-playing']", "[class*='ads-playing']", "[class*='adplaying']", "[class*='ad-showing']",
    "[class*='advertisement-playing']", ".fp-ad", ".fp-advertising", ".plyr--ad", ".plyr__ads", ".afs_ads"].join(",");
  const SKIP = [".vjs-skip-button", ".videoAdUiSkipButton", ".videoAdUiSkipContainer button", ".jw-skip", ".jw-skiptext", ".ima-skip-button",
    "[class*='skip-ad']", "[class*='skipad']", "[class*='ad-skip']", "[class*='adskip']", "[id*='skip-ad']", "[id*='skipad']"].join(",");
  const saved = new WeakMap();

  const press = (el) => {
    for (const t of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"])
      el.dispatchEvent(new MouseEvent(t, { bubbles: true, cancelable: true, view: window }));
  };

  function tick() {
    if (!active() || document.hidden) return;
    for (const v of document.querySelectorAll("video")) {
      const box = v.closest(AD_BOX);
      if (box) {
        if (!saved.has(v)) saved.set(v, { rate: v.playbackRate || 1, muted: v.muted });
        v.muted = true;
        try { v.playbackRate = 16; } catch (_) {}
        const d = v.duration;
        if (Number.isFinite(d) && d > 0 && v.currentTime < d - 0.1) { try { v.currentTime = d - 0.05; } catch (_) {} }
        if (v.paused) v.play().catch(() => {});
        const scope = box.closest(".video-js,.jwplayer,.plyr,.flowplayer") || box.parentElement || document;
        scope.querySelectorAll(SKIP).forEach(press);
      } else if (saved.has(v)) {
        const s = saved.get(v);
        v.playbackRate = s.rate === 16 ? 1 : s.rate;
        v.muted = s.muted;
        saved.delete(v);
      }
    }
  }
  setInterval(tick, 250);
})();
