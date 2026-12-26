(function () {
  var n = function () {};
  window.apstag = {
    init: n, fetchBids: function (c, cb) { if (typeof cb === 'function') setTimeout(function () { cb([]); }, 0); },
    setDisplayBids: n, targetingKeys: function () { return []; }, dpa: n, debug: n, renewIdentity: n,
    rpa: n, upa: n, deleteId: n, updateId: n
  };
})();
