/* Ink: turns finger, pen and mouse movement into strokes on the page. */
(function () {
  'use strict';
  var DA = window.DrawApp;

  /**
   * `stage` is the square page element. It holds two canvases: crayon colouring below,
   * pencil lines above, so sloppy colouring never hides the lines.
   */
  function Ink(stage, fillCanvas, lineCanvas) {
    this.stage = stage;
    this.layers = [lineCanvas, fillCanvas]; // index = stroke.f
    this.strokes = [];
    this.tool = { c: '#2b2b33', w: 6, f: 0 };
    this.enabled = true;
    this.onStart = this.onPoint = this.onEnd = null;
    this._current = null;
    this._pointer = null;
    this._px = 0;

    var self = this;
    var target = lineCanvas; // top layer receives the touches
    target.addEventListener('pointerdown', function (e) { self._down(e); });
    target.addEventListener('pointermove', function (e) { self._move(e); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (name) {
      target.addEventListener(name, function (e) { self._up(e); });
    });
    // Stop the page from scrolling, zooming or opening menus while drawing.
    ['touchstart', 'touchmove', 'contextmenu', 'dragstart'].forEach(function (name) {
      target.addEventListener(name, function (e) { e.preventDefault(); }, { passive: false });
    });
  }

  Ink.prototype.setTool = function (tool) { this.tool = { c: tool.c, w: tool.w, f: tool.f ? 1 : 0 }; };

  /** Match the canvases to the page size on screen. Call after any layout change. */
  Ink.prototype.resize = function () {
    var css = this.stage.clientWidth;
    if (!css) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var px = Math.round(css * dpr);
    if (px === this._px) return;
    this._px = px;
    this.layers.forEach(function (c) { c.width = c.height = px; });
    this.redraw();
  };

  Ink.prototype._ctx = function (layer) {
    var ctx = this.layers[layer].getContext('2d');
    var k = this._px / DA.SIZE;
    ctx.setTransform(k, 0, 0, k, 0, 0);
    return ctx;
  };

  Ink.prototype.redraw = function () {
    var self = this;
    [0, 1].forEach(function (layer) {
      var ctx = self._ctx(layer);
      ctx.clearRect(0, 0, DA.SIZE, DA.SIZE);
      self.strokes.forEach(function (s) { if ((s.f ? 1 : 0) === layer) DA.drawStroke(ctx, s); });
    });
  };

  Ink.prototype.clear = function () {
    this.strokes = [];
    this._current = null;
    this._pointer = null;
    this.redraw();
  };

  Ink.prototype.undo = function () {
    if (this._current) return null;
    var s = this.strokes.pop() || null;
    if (s) this.redraw();
    return s;
  };

  Ink.prototype._point = function (e) {
    var r = this.layers[0].getBoundingClientRect();
    return [
      ((e.clientX - r.left) / r.width) * DA.SIZE,
      ((e.clientY - r.top) / r.height) * DA.SIZE,
    ];
  };

  Ink.prototype._down = function (e) {
    // One finger draws. A resting palm or a second finger is ignored.
    if (!this.enabled || this._pointer !== null) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    this._pointer = e.pointerId;
    try { e.target.setPointerCapture(e.pointerId); } catch (err) { /* older browsers */ }
    var pt = this._point(e);
    var s = (this._current = { c: this.tool.c, w: this.tool.w, f: this.tool.f, p: [pt[0], pt[1]] });
    // A dot straight away, so a single tap leaves a mark (handy for eyes).
    DA.drawStroke(this._ctx(s.f), s);
    if (this.onStart) this.onStart(s);
    if (this.onPoint) this.onPoint(pt[0], pt[1]);
  };

  Ink.prototype._move = function (e) {
    var s = this._current;
    if (!s || e.pointerId !== this._pointer) return;
    e.preventDefault();
    var events = e.getCoalescedEvents ? e.getCoalescedEvents() : null;
    if (!events || !events.length) events = [e];
    for (var i = 0; i < events.length; i++) this._add(s, this._point(events[i]));
  };

  Ink.prototype._add = function (s, pt) {
    var p = s.p, n = p.length;
    var dx = pt[0] - p[n - 2], dy = pt[1] - p[n - 1];
    if (dx * dx + dy * dy < 1.2 * 1.2) return; // ignore tiny jitters
    p.push(pt[0], pt[1]);
    n += 2;
    // Draw only the newest bit, as a curve through the middle of the last two segments.
    var ctx = this._ctx(s.f);
    ctx.strokeStyle = s.c;
    ctx.lineWidth = s.w;
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.beginPath();
    if (n === 4) {
      ctx.moveTo(p[0], p[1]);
      ctx.lineTo((p[0] + p[2]) / 2, (p[1] + p[3]) / 2);
    } else {
      ctx.moveTo((p[n - 6] + p[n - 4]) / 2, (p[n - 5] + p[n - 3]) / 2);
      ctx.quadraticCurveTo(p[n - 4], p[n - 3], (p[n - 4] + p[n - 2]) / 2, (p[n - 3] + p[n - 1]) / 2);
    }
    ctx.stroke();
    if (this.onPoint) this.onPoint(pt[0], pt[1]);
  };

  Ink.prototype._up = function (e) {
    var s = this._current;
    if (!s || e.pointerId !== this._pointer) return;
    this._current = null;
    this._pointer = null;
    // Finish the last half segment that the live drawing leaves open.
    var p = s.p, n = p.length;
    if (n >= 4) {
      var ctx = this._ctx(s.f);
      ctx.strokeStyle = s.c;
      ctx.lineWidth = s.w;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo((p[n - 4] + p[n - 2]) / 2, (p[n - 3] + p[n - 1]) / 2);
      ctx.lineTo(p[n - 2], p[n - 1]);
      ctx.stroke();
    }
    this.strokes.push(s);
    if (this.onEnd) this.onEnd(s);
  };

  DA.Ink = Ink;
})();
