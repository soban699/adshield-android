// Minimal `chrome.*` shim so the extension's content scripts run unchanged inside the app's WebView.
(function () {
  if (window.chrome && window.chrome.__adshield) return;
  var S = window.__ADSHIELD_SETTINGS || {}, P = window.__ADSHIELD_PAUSED || [];
  var B = window.AdShieldBridge;
  function reply(m) {
    try {
      if (m.type === "cosmetics") return { selectors: JSON.parse(B.cosmetics(String(m.host || ""))) };
      if (m.type === "inc") { B.inc(m.kind || (m.yt ? "youtube" : "total")); return { ok: true }; }
      if (m.type === "popupBlocked") { B.popup(); return { ok: true }; }
    } catch (e) {}
    return { ok: false };
  }
  var noop = { addListener: function () {} };
  window.chrome = {
    __adshield: true,
    runtime: {
      lastError: undefined,
      sendMessage: function (m, cb) { var r = reply(m || {}); if (typeof cb === "function") cb(r); return Promise.resolve(r); },
      onMessage: noop,
      getURL: function (p) { return p; }
    },
    storage: {
      local: {
        get: function (k, cb) { cb({ settings: S, pausedHosts: P, custom: {} }); },
        set: function (v, cb) { if (cb) cb(); }
      },
      onChanged: noop
    }
  };
})();
