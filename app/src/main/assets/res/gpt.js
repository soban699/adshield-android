(function () {
  var n = function () {};
  var g = window.googletag = window.googletag || {};
  var pending = g.cmd || [];
  var slot = {};
  ['addService', 'defineSizeMapping', 'setTargeting', 'setCollapseEmptyDiv', 'clearTargeting', 'set', 'setClickUrl',
   'updateTargetingFromMap', 'setForceSafeFrame', 'setSafeFrameConfig'].forEach(function (k) { slot[k] = function () { return slot; }; });
  slot.getSlotElementId = slot.getAdUnitPath = function () { return ''; };
  slot.getTargeting = slot.getTargetingKeys = function () { return []; };
  var pub = {};
  ['enableSingleRequest', 'collapseEmptyDivs', 'enableLazyLoad', 'setTargeting', 'addEventListener', 'removeEventListener',
   'setCentering', 'set', 'setPrivacySettings', 'setRequestNonPersonalizedAds', 'setPublisherProvidedId', 'clearTargeting',
   'enableAsyncRendering', 'enableSyncRendering', 'setForceSafeFrame', 'setSafeFrameConfig'].forEach(function (k) { pub[k] = function () { return pub; }; });
  pub.disableInitialLoad = pub.refresh = pub.clear = pub.enableVideoAds = pub.updateCorrelator = n;
  pub.getSlots = function () { return []; };
  g.apiReady = g.pubadsReady = true;
  g.defineSlot = g.defineOutOfPageSlot = function () { return slot; };
  g.pubads = function () { return pub; };
  g.companionAds = function () { return { setRefreshUnfilledSlots: n }; };
  g.content = function () { return { setContent: n }; };
  g.sizeMapping = function () { var b = { addSize: function () { return b; }, build: function () { return []; } }; return b; };
  g.enableServices = g.display = g.openConsole = g.destroySlots = n;
  g.cmd = { push: function (f) { try { if (typeof f === 'function') f(); } catch (e) {} return 1; } };
  if (pending.length) for (var i = 0; i < pending.length; i++) { try { pending[i](); } catch (e) {} }
})();
