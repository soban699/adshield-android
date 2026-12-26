// AdShield - page-world guard (runs in every frame at document_start).
// Stops click-hijacking: pop-ups / pop-unders opened by hidden overlays or "click anywhere" scripts,
// scripted new-tab links, ad redirects, and notification-permission spam.
// A pop-up is allowed only when it is (a) to a well-known login/share/payment site, or
// (b) triggered by a click on a real, visible link/button.  Anything else is blocked and the
// user gets a small "Allow" notice (see overlay-guard.js), so nothing legitimate stays broken.
(() => {
  if (window.__adshieldGuard) return;
  window.__adshieldGuard = true;

  const root = document.documentElement;
  const cfg = () => { try { return JSON.parse(root.dataset.adshield); } catch (_) { return null; } };
  const on = (key) => { const c = cfg(); return !c || (c.enabled !== false && c.paused !== true && c[key] !== false); };

  const SAFE = /(^|\.)(google\.com|gstatic\.com|facebook\.com|messenger\.com|instagram\.com|twitter\.com|x\.com|t\.co|linkedin\.com|pinterest\.com|reddit\.com|tumblr\.com|whatsapp\.com|wa\.me|t\.me|telegram\.me|telegram\.org|vk\.com|ok\.ru|line\.me|apple\.com|icloud\.com|microsoft\.com|live\.com|microsoftonline\.com|office\.com|github\.com|gitlab\.com|bitbucket\.org|discord\.com|discord\.gg|twitch\.tv|spotify\.com|paypal\.com|paypalobjects\.com|stripe\.com|stripe\.network|checkout\.com|adyen\.com|klarna\.com|braintreegateway\.com|amazon\.com|okta\.com|auth0\.com|onelogin\.com|recaptcha\.net|hcaptcha\.com|mastodon\.social|patreon\.com|ko-fi\.com|buymeacoffee\.com)$/i;

  const realOpen = window.open;
  const allowedOnce = new Set();

  // ---- remember the last genuine user gesture (our listener is first in line: capture on window) ----
  let g = { t: 0, el: null };
  for (const ev of ["pointerdown", "mousedown", "mouseup", "click", "keydown", "touchend"]) {
    addEventListener(ev, (e) => { if (e.isTrusted) g = { t: Date.now(), el: e.target }; }, true);
  }

  const abs = (u) => { try { return new URL(u, location.href).href; } catch (_) { return String(u || ""); } };
  const hostOf = (u) => { try { return new URL(u, location.href).hostname; } catch (_) { return ""; } };
  const sameOrigin = (u) => { try { return new URL(u, location.href).origin === location.origin; } catch (_) { return false; } };
  const isBlank = (u) => !u || u === "about:blank" || /^about:/.test(String(u));
  const isSafe = (u) => SAFE.test(hostOf(u));

  // A big, see-through element is an ad overlay, not a real link/button.
  function suspicious(el) {
    try {
      const r = el.getBoundingClientRect();
      if (r.width * r.height < 0.3 * innerWidth * innerHeight) return false;
      const cs = getComputedStyle(el);
      if (parseFloat(cs.opacity) <= 0.05) return true;
      const bg = cs.backgroundColor;
      const clear = (bg === "transparent" || /rgba\([^)]*,\s*0(\.0+)?\)$/.test(bg)) && cs.backgroundImage === "none";
      return clear && !(el.innerText || "").trim() && !el.querySelector("img,video,svg,canvas,button,input,iframe");
    } catch (_) { return false; }
  }
  // Did the user click something that is genuinely clickable?
  function intentional(el) {
    if (!el || !el.closest) return false;
    const c = el.closest('a[href],button,input[type=button],input[type=submit],input[type=image],[role=button],[role=link],[role=menuitem],summary,label,select');
    return !!c && !suspicious(c);
  }
  const recent = (ms) => Date.now() - g.t < ms;

  function notify(url, kind) {
    try {
      root.dispatchEvent(new CustomEvent("adshield-popup-blocked", { detail: JSON.stringify({ url: abs(url), kind }) }));
    } catch (_) {}
  }
  // A blocked pop-up is answered with a stand-in window that behaves like a real one that the user
  // closed after a couple of seconds.  Pages that wait for "the ad window" to close before they start the
  // video (a common Play-button trick) therefore carry on instead of hanging.
  function fakeWindow(url) {
    const n = () => {};
    const born = Date.now(), LIFE = 2200;
    let shut = false;
    const to = abs(url);
    const loc = { href: to, assign: n, replace: n, reload: n, toString: () => to, origin: "null", pathname: "", search: "", hash: "" };
    const doc = { write: n, writeln: n, open: n, close: n, body: {}, head: {}, documentElement: {}, readyState: "complete",
                  createElement: () => ({ style: {}, setAttribute: n, appendChild: n }), getElementById: () => null, addEventListener: n };
    const target = { focus: n, blur: n, close() { shut = true; }, postMessage: n, location: loc, document: doc, opener: window, name: "",
                     innerWidth: 1000, innerHeight: 700, outerWidth: 1000, outerHeight: 780, screenX: 80, screenY: 60,
                     addEventListener: n, removeEventListener: n, then: undefined };
    setTimeout(() => { shut = true; try { window.dispatchEvent(new Event("focus")); } catch (_) {} }, LIFE);
    return new Proxy(target, {
      set: () => true,
      get: (t, k) => (k === "closed" ? shut || Date.now() - born > LIFE : (k in t ? t[k] : n)),
    });
  }

  // ---- window.open ----
  function allowOpen(url) {
    if (!on("popups")) return true;
    const a = abs(url);
    if (allowedOnce.delete(a)) return true;
    if (!recent(1500)) return false;                        // not triggered by a real click/key
    if (!isBlank(url) && isSafe(a)) return true;            // login / share / payment windows
    if (!intentional(g.el)) return false;                   // clicked video/body/overlay, not a real link/button
    if (isBlank(url) || sameOrigin(a)) return true;         // site's own feature, user clicked a real button
    return false;                                           // cross-origin from a script: ad pop-up
  }
  window.open = function (url) {
    try {
      if (allowOpen(url)) return realOpen.apply(this, arguments);
      notify(url, "popup");
      return fakeWindow(url);
    } catch (_) { return realOpen.apply(this, arguments); }
  };

  // ---- scripted <a target=_blank>.click() (often on a detached element) ----
  function blockAnchor(a) {
    try {
      if (!on("popups")) return false;
      const href = a.href;
      if (!href || a.hasAttribute("download") || /^(blob:|data:|javascript:|mailto:|tel:)/.test(href)) return false;
      if (href.split("#")[0] === location.href.split("#")[0]) return false;
      if (isSafe(href)) return false;
      if (g.el && recent(1500) && (g.el === a || a.contains(g.el))) return false;   // user really clicked this link
      const t = (a.target || "").toLowerCase();
      const newTab = t === "_blank" || (t && !["_self", "_top", "_parent"].includes(t));
      if (newTab) return true;
      return !sameOrigin(href) && (!a.isConnected || suspicious(a));
    } catch (_) { return false; }
  }
  const aClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (blockAnchor(this)) { notify(this.href, "popup"); return; }
    return aClick.apply(this, arguments);
  };
  const dispatch = EventTarget.prototype.dispatchEvent;
  EventTarget.prototype.dispatchEvent = function (ev) {
    try {
      if (ev && ev.type === "click" && !ev.isTrusted && this instanceof HTMLAnchorElement && blockAnchor(this)) {
        notify(this.href, "popup");
        return false;
      }
    } catch (_) {}
    return dispatch.apply(this, arguments);
  };

  // ---- scripted form posts into a new window ----
  const fSubmit = HTMLFormElement.prototype.submit;
  HTMLFormElement.prototype.submit = function () {
    try {
      const t = (this.target || "").toLowerCase();
      if (on("popups") && t && !["_self", "_top", "_parent"].includes(t) && !document.querySelector(`iframe[name="${CSS.escape(this.target)}"]`) &&
          !isSafe(this.action || location.href) && !(recent(1500) && intentional(g.el))) {
        notify(this.action, "popup");
        return;
      }
    } catch (_) {}
    return fSubmit.apply(this, arguments);
  };

  // ---- ad redirects of the current tab right after a click ----
  try {
    if (window.navigation && navigation.addEventListener) {
      navigation.addEventListener("navigate", (e) => {
        try {
          if (!on("popups") || !e.cancelable || e.userInitiated || e.hashChange || e.downloadRequest != null) return;
          if (e.navigationType === "traverse" || e.navigationType === "reload") return;
          const d = e.destination;
          if (!d || d.sameDocument) return;
          const url = d.url;
          if (/^(blob:|data:|javascript:|about:)/.test(url) || sameOrigin(url) || isSafe(url)) return;
          if (allowedOnce.delete(url)) return;
          if (!recent(1500)) return;
          const link = g.el && g.el.closest && g.el.closest("a[href]");
          if (link && hostOf(link.href) === hostOf(url) && !suspicious(link)) return;   // tracked link the user clicked
          e.preventDefault();
          notify(url, "redirect");
        } catch (_) {}
      });
    }
  } catch (_) {}

  // ---- notification / push permission spam ----
  try {
    if (typeof Notification !== "undefined" && Notification.requestPermission) {
      const realReq = Notification.requestPermission;
      Notification.requestPermission = function (cb) {
        if (on("notifs") && !(recent(2000) && intentional(g.el))) {
          if (typeof cb === "function") { try { cb("denied"); } catch (_) {} }
          return Promise.resolve("denied");
        }
        return realReq.apply(this, arguments);
      };
    }
    if (window.PushManager && PushManager.prototype.subscribe) {
      const realSub = PushManager.prototype.subscribe;
      PushManager.prototype.subscribe = function () {
        if (on("notifs") && !(recent(2000) && intentional(g.el))) {
          return Promise.reject(new DOMException("Permission denied", "NotAllowedError"));
        }
        return realSub.apply(this, arguments);
      };
    }
  } catch (_) {}

  // ---- user pressed "Allow" on the notice ----
  root.addEventListener("adshield-popup-allow", (ev) => {
    try {
      const d = JSON.parse(ev.detail);
      allowedOnce.add(d.url);
      if (d.kind === "redirect") location.href = d.url;
      else realOpen.call(window, d.url, "_blank");
    } catch (_) {}
  });
})();
