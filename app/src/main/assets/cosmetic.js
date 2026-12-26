// AdShield - isolated-world bridge + cosmetic filtering + element picker.
(() => {
  if (window.__adshieldIso) return;
  window.__adshieldIso = true;

  const root = document.documentElement;
  const host = location.hostname.replace(/^www\./, "");
  const DEFAULTS = { enabled: true, youtube: true, cosmetic: true, annoyances: true, popups: true, trackers: true, hijack: true, notifs: true, cleanlinks: true, notices: true };

  const AD_SELECTORS = [
    "ins.adsbygoogle", "[id^='google_ads_']", "[id^='div-gpt-ad']", "[id^='gpt-ad']",
    "iframe[src*='doubleclick.net']", "iframe[src*='googlesyndication.com']",
    "iframe[id^='google_ads_iframe']", "[data-ad-slot]", "[data-ad-client]",
    "[data-google-query-id]", "[data-ad-unit]", "[data-adunit]",
    "[id^='ad-']:not(body):not(html)", "[id^='ad_']:not(body):not(html)",
    "[id$='-ad']", "[id$='_ad']", "[id*='-ads-']", "[id*='_ads_']",
    "[class^='ad-']", "[class^='ads-']", "[class*=' ad-']", "[class*=' ads-']",
    ".ad", ".ads", ".adsbox", ".ad-banner", ".ad-container", ".ad-wrapper", ".ad-slot",
    ".ad-unit", ".ad-placeholder", ".adbox", ".advert", ".advertisement", ".advertising",
    ".banner-ad", ".banner-ads", ".bannerad", ".sponsored-ad", ".text-ad", ".top-ad",
    ".sidebar-ad", ".footer-ad", ".header-ad", ".inline-ad", ".sticky-ad", ".native-ad",
    ".adthrive", "[id*='adthrive']", ".mediavine-ad", "[id*='mediavine']",
    "[class*='AdSlot']", "[class*='adslot']", "[class*='AdContainer']", "[class*='ad-container']",
    "[aria-label='Advertisement']", "[aria-label='advertisement']", "[aria-label='Ads']",
    "[data-testid*='advert']", "[data-testid='ad']", "[data-component='ad-slot']",
    "[id*='taboola']", "[class*='taboola']", "[id*='outbrain']", "[class*='outbrain']",
    ".OUTBRAIN", ".ob-widget", ".trc_related_container", ".revcontent", "[id*='revcontent']",
    "[id*='mgid']", "[class*='mgid']", ".carbon-wrap", "#carbonads", ".bsa_it", "#bsap_",
    "iframe[src*='adnxs.com']", "iframe[src*='criteo']", "iframe[src*='amazon-adsystem']",
    "iframe[src*='taboola']", "iframe[src*='outbrain']", "iframe[src*='adsterra']",
    "[class*='popunder']", "[id*='popunder']", "[class*='interstitial-ad']",
    "[class*='video-ad-overlay']", "[class*='player-ad-']", "[class*='player-ads']", "[class~='player-ad']", "[class*='playerAd']",
    "[id*='player-ad-']", "[id*='player-ads']", "[id$='player-ad']", "[class~='pause-ad']", "[class*='pause-ads']", "[class*='pauseAd']",
    "[class*='nonlinear']", "[class*='non-linear']", "[class*='vpaid']", "[class*='vast-overlay']", ".jw-plugin-vast-overlay",
    ".fc-ab-root", "[id*='adblock-notice']", "[class*='adblock-notice']", "[class*='adblock-modal']",
    "[id*='adblock-modal']", "[class*='anti-adblock']", ".blockadblock",
  ];

  const ANNOY_SELECTORS = [
    "#onetrust-banner-sdk", "#onetrust-consent-sdk", ".onetrust-pc-dark-filter",
    "#CybotCookiebotDialog", "#CybotCookiebotDialogBodyUnderlay", ".cc-window", ".cc-banner",
    "#cookie-banner", "#cookie-notice", ".cookie-banner", ".cookie-notice", ".cookie-consent",
    "#cookieConsent", "#cookie-law-info-bar", ".cookie-law-info-bar", ".qc-cmp2-container",
    "#qc-cmp2-container", ".truste_overlay", ".truste_box_overlay", "#truste-consent-track",
    ".evidon-banner", "#usercentrics-root", "#didomi-host", ".fc-consent-root",
    "[id^='sp_message_container']", ".osano-cm-window", "#hs-eu-cookie-confirmation",
    "#iubenda-cs-banner", "#cmpbox", "#cmpwrapper", ".cmp-banner", "#gdpr-cookie-notice",
    "[class*='newsletter-popup']", "[id*='newsletter-popup']", "[class*='newsletter-modal']",
    "[class*='cookie-banner']", "[id*='cookie-banner']", "[class*='cookie-consent']",
    "[id*='cookie-consent']", "[class*='gdpr-banner']", "[id*='gdpr-banner']",
  ];

  const HIDE = " { display: none !important; visibility: hidden !important; height: 0 !important;" +
    " min-height: 0 !important; max-height: 0 !important; overflow: hidden !important; }";

  const mk = (id) => { document.getElementById(id)?.remove(); const s = document.createElement("style"); s.id = id; return s; };
  const adStyle = mk("adshield-cosmetic");
  const annStyle = mk("adshield-annoyances");
  const customStyle = mk("adshield-custom");
  const specStyle = mk("adshield-specific");
  adStyle.textContent = AD_SELECTORS.join(",\n") + HIDE;
  annStyle.textContent = ANNOY_SELECTORS.join(",\n") + HIDE +
    "\nhtml.adshield-unlock, html.adshield-unlock body { overflow: auto !important; }";

  const toggle = (el, on) => {
    if (on && !el.isConnected) (document.head || root).appendChild(el);
    else if (!on && el.isConnected) el.remove();
  };

  let state = { ...DEFAULTS, paused: false };
  let off = false;
  let specCss = "";
  const syncSpecific = () => {
    specStyle.textContent = specCss;
    toggle(specStyle, !off && state.cosmetic && specCss.length > 0);
  };

  function apply(r) {
    const settings = { ...DEFAULTS, ...(r.settings || {}) };
    const paused = (r.pausedHosts || []).some((h) => host === h || host.endsWith("." + h));
    off = !settings.enabled || paused;
    state = { ...settings, paused };
    root.dataset.adshield = JSON.stringify(state);
    if (off) root.setAttribute("data-adshield-off", ""); else root.removeAttribute("data-adshield-off");
    if (off || !settings.cosmetic) root.setAttribute("data-adshield-nocosm", ""); else root.removeAttribute("data-adshield-nocosm");
    toggle(adStyle, !off && settings.cosmetic);
    syncSpecific();
    toggle(annStyle, !off && settings.annoyances);
    const list = ((r.custom || {})[host]) || [];
    customStyle.textContent = list.length ? list.join(",\n") + HIDE : "";
    toggle(customStyle, !off && list.length > 0);
  }

  // Optimistic: block immediately (auto-on), then reconcile with saved settings.
  toggle(adStyle, true);
  toggle(annStyle, true);
  const load = () => {
    try { chrome.storage.local.get(["settings", "pausedHosts", "custom"], apply); } catch (_) {}
  };
  load();
  try { chrome.storage.onChanged.addListener(load); } catch (_) {}

  // Site-specific element hiding from EasyList / uBlock lists (looked up by the service worker).
  if (/^https?:$/.test(location.protocol) && host) {
    try {
      chrome.runtime.sendMessage({ type: "cosmetics", host: location.hostname }, (res) => {
        if (chrome.runtime.lastError || !res || !res.selectors) return;
        specCss = res.selectors.map((s) => s + "{display:none!important}").join("\n");
        syncSpecific();
      });
    } catch (_) {}
  }

  // Un-lock page scrolling after a cookie wall was hidden.
  const unlock = () => {
    if (!off && state.annoyances && document.querySelector(ANNOY_SELECTORS.join(","))) root.classList.add("adshield-unlock");
  };
  [800, 2000, 4500].forEach((t) => setTimeout(unlock, t));

  // YouTube engine reports each skipped ad here.
  root.addEventListener("adshield-yt-skipped", () => {
    try { chrome.runtime.sendMessage({ type: "inc", n: 1, yt: true }).catch(() => {}); } catch (_) {}
  });

  // ---------- element picker ----------
  function selectorFor(el) {
    const esc = (s) => CSS.escape(s);
    const stable = (id) => id && !/\d{4,}/.test(id) && document.querySelectorAll("#" + esc(id)).length === 1;
    if (stable(el.id)) return "#" + esc(el.id);
    const parts = [];
    let cur = el;
    while (cur && cur.nodeType === 1 && cur !== document.body && parts.length < 6) {
      if (stable(cur.id)) { parts.unshift("#" + esc(cur.id)); break; }
      let p = cur.tagName.toLowerCase();
      const cls = [...cur.classList].filter((c) => !/\d{3,}/.test(c)).slice(0, 2);
      if (cls.length) p += "." + cls.map(esc).join(".");
      const sibs = [...cur.parentElement.children].filter((s) => s.tagName === cur.tagName);
      if (sibs.length > 1) p += `:nth-of-type(${sibs.indexOf(cur) + 1})`;
      parts.unshift(p);
      const sel = parts.join(" > ");
      try { if (document.querySelectorAll(sel).length === 1) return sel; } catch (_) {}
      cur = cur.parentElement;
    }
    return parts.join(" > ");
  }

  function startPicker() {
    if (window.top !== window || document.getElementById("adshield-picker")) return;
    const box = document.createElement("div");
    box.id = "adshield-picker";
    box.style.cssText = "position:fixed;pointer-events:none;z-index:2147483647;border:2px solid #10b981;" +
      "background:rgba(16,185,129,.2);border-radius:4px;transition:all .05s;display:none";
    const tip = document.createElement("div");
    tip.style.cssText = "position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:2147483647;" +
      "pointer-events:none;padding:9px 16px;border-radius:999px;background:#0f172a;color:#e2e8f0;" +
      "font:600 13px system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.4);border:1px solid #10b981";
    tip.textContent = "🛡 Click the element to block · Esc to cancel";
    document.documentElement.append(box, tip);
    let target = null;
    const move = (e) => {
      const el = document.elementFromPoint(e.clientX, e.clientY);
      if (!el || el === document.documentElement || el === document.body) return;
      target = el;
      const r = el.getBoundingClientRect();
      Object.assign(box.style, { display: "block", left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" });
    };
    const stop = () => {
      document.removeEventListener("mousemove", move, true);
      document.removeEventListener("click", click, true);
      document.removeEventListener("keydown", key, true);
      box.remove(); tip.remove();
    };
    const click = (e) => {
      e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
      if (target) {
        const sel = selectorFor(target);
        chrome.storage.local.get("custom", ({ custom = {} }) => {
          custom[host] = [...new Set([...(custom[host] || []), sel])];
          chrome.storage.local.set({ custom });
        });
      }
      stop();
    };
    const key = (e) => { if (e.key === "Escape") stop(); };
    document.addEventListener("mousemove", move, true);
    document.addEventListener("click", click, true);
    document.addEventListener("keydown", key, true);
  }

  try {
    chrome.runtime.onMessage.addListener((msg) => { if (msg.type === "startPicker") startPicker(); });
  } catch (_) {}
})();
