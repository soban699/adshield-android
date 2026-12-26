/* AdShield stand-in for the Google IMA video-ad SDK.
   Every ad request fails with a "no ads" error, so players skip straight to the real video. */
(function () {
  var n = function () {};
  function Emitter() { this._l = {}; }
  Emitter.prototype.addEventListener = function (t, f) { (this._l[t] = this._l[t] || []).push(f); };
  Emitter.prototype.removeEventListener = function (t, f) {
    var a = this._l[t]; if (a) { var i = a.indexOf(f); if (i > -1) a.splice(i, 1); }
  };
  Emitter.prototype._emit = function (t, ev) {
    var a = (this._l[t] || []).slice(), self = this;
    a.forEach(function (f) { try { f.call(self, ev); } catch (e) {} });
  };
  function inherit(C) { C.prototype = Object.create(Emitter.prototype); C.prototype.constructor = C; return C; }

  var ima = {};
  ima.VERSION = '3.0.0';

  function Settings() {}
  ['setPlayerType', 'setPlayerVersion', 'setLocale', 'setVpaidMode', 'setAutoPlayAdBreaks', 'setNumRedirects',
   'setDisableCustomPlaybackForIOS10Plus', 'setCookiesEnabled', 'setSessionId', 'setPpid', 'setFeatureFlags',
   'setDisableFlashAds', 'setIsOutstreamAd', 'setSameDomainIframeAllowed'].forEach(function (k) { Settings.prototype[k] = n; });
  Settings.prototype.getVersion = function () { return ima.VERSION; };
  Settings.prototype.getLocale = function () { return 'en'; };
  Settings.VpaidMode = { DISABLED: 0, ENABLED: 1, INSECURE: 2 };
  ima.ImaSdkSettings = Settings;

  ima.AdDisplayContainer = function () { this.initialize = n; this.destroy = n; };

  function AdError(type, code, msg) {
    this.getType = function () { return type; };
    this.getErrorCode = this.getVastErrorCode = function () { return code; };
    this.getMessage = function () { return msg; };
    this.getInnerError = function () { return null; };
    this.toString = function () { return 'AdError ' + code + ': ' + msg; };
  }
  AdError.Type = { AD_LOAD: 'adLoadError', AD_PLAY: 'adPlayError' };
  AdError.ErrorCode = { VAST_EMPTY_RESPONSE: 1009, UNKNOWN_AD_RESPONSE: 1010, VAST_LOAD_TIMEOUT: 301, FAILED_TO_REQUEST_ADS: 1005 };
  ima.AdError = AdError;

  function AdErrorEvent(err, ctx) {
    this.type = AdErrorEvent.Type.AD_ERROR;
    this.getError = function () { return err; };
    this.getUserRequestContext = function () { return ctx; };
  }
  AdErrorEvent.Type = { AD_ERROR: 'adError' };
  ima.AdErrorEvent = AdErrorEvent;

  function AdEvent(type) { this.type = type; this.getAd = function () { return null; }; this.getAdData = function () { return {}; }; }
  AdEvent.Type = { AD_BREAK_READY: 'adBreakReady', AD_METADATA: 'adMetadata', AD_PROGRESS: 'adProgress', ALL_ADS_COMPLETED: 'allAdsCompleted',
    CLICK: 'click', COMPLETE: 'complete', CONTENT_PAUSE_REQUESTED: 'contentPauseRequested', CONTENT_RESUME_REQUESTED: 'contentResumeRequested',
    DURATION_CHANGE: 'durationChange', FIRST_QUARTILE: 'firstQuartile', IMPRESSION: 'impression', INTERACTION: 'interaction', LINEAR_CHANGED: 'linearChanged',
    LOADED: 'loaded', LOG: 'log', MIDPOINT: 'midpoint', PAUSED: 'pause', RESUMED: 'resume', SKIPPABLE_STATE_CHANGED: 'skippableStateChanged',
    SKIPPED: 'skip', STARTED: 'start', THIRD_QUARTILE: 'thirdQuartile', USER_CLOSE: 'userClose', VOLUME_CHANGED: 'volumeChange', VOLUME_MUTED: 'mute' };
  ima.AdEvent = AdEvent;

  var AdsLoader = inherit(function () {
    Emitter.call(this);
    this.getSettings = function () { return new Settings(); };
    this.contentComplete = this.destroy = n;
    this.requestAds = function (req, ctx) {
      var self = this;
      setTimeout(function () {
        self._emit(AdErrorEvent.Type.AD_ERROR,
          new AdErrorEvent(new AdError(AdError.Type.AD_LOAD, AdError.ErrorCode.VAST_EMPTY_RESPONSE, 'No ads (blocked by AdShield)'), ctx || (req && req.userRequestContext)));
      }, 0);
    };
  });
  ima.AdsLoader = AdsLoader;
  ima.AdsManagerLoadedEvent = function () {};
  ima.AdsManagerLoadedEvent.Type = { ADS_MANAGER_LOADED: 'adsManagerLoaded' };

  ima.AdsRequest = function () {};
  ima.AdsRenderingSettings = function () {};
  ima.CompanionAdSelectionSettings = function () {};
  ima.CompanionAdSelectionSettings.CreativeType = { ALL: 'All', FLASH: 'Flash', IMAGE: 'Image' };
  ima.CompanionAdSelectionSettings.ResourceType = { ALL: 'All', HTML: 'Html', IFRAME: 'IFrame', STATIC: 'Static' };
  ima.CompanionAdSelectionSettings.SizeCriteria = { IGNORE: 'IgnoreSize', SELECT_EXACT_MATCH: 'SelectExactMatch', SELECT_NEAR_MATCH: 'SelectNearMatch' };
  ima.ViewMode = { FULLSCREEN: 'fullscreen', NORMAL: 'normal' };
  ima.UiElements = { AD_ATTRIBUTION: 'adAttribution', COUNTDOWN: 'countdown' };
  ima.OmidAccessMode = { DOMAIN: 'domain', FULL: 'full', LIMITED: 'limited' };
  ima.OmidVerificationVendor = {};
  ima.settings = new Settings();

  window.google = window.google || {};
  window.google.ima = ima;
})();
