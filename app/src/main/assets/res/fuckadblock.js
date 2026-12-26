(function (w) {
  function F() {
    this.check = function () { return this; };
    this.onDetected = function () { return this; };
    this.onNotDetected = function (f) { try { f(); } catch (e) {} return this; };
    this.on = function (detected, f) { if (!detected) { try { f(); } catch (e) {} } return this; };
    this.emitEvent = this.setOption = this.clearEvent = function () { return this; };
  }
  w.FuckAdBlock = w.BlockAdBlock = F;
  w.fuckAdBlock = w.blockAdBlock = new F();
})(window);
