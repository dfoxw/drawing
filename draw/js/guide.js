/* Guide: shows what to draw in a step, plays the "watch me" demo, and notices a finished trace. */
(function () {
  'use strict';
  var DA = window.DrawApp;

  /**
   * A StepView draws one step of a lesson into an <svg viewBox="0 0 400 400">.
   *   mode 'trace'   : only this step, as dots to trace (drawn on the page itself)
   *   mode 'picture' : everything so far in grey, this step highlighted (the little picture)
   */
  function StepView(svg, mode) {
    this.svg = svg;
    this.mode = mode;
    this.paths = [];   // the current step's guide paths
    this.demos = [];   // solid copies that draw themselves in the demo
    this.dot = null;   // the moving "pencil tip"
    this._run = 0;
  }

  StepView.prototype.clear = function () {
    this._run++;
    while (this.svg.firstChild) this.svg.removeChild(this.svg.firstChild);
    this.paths = [];
    this.demos = [];
    this.dot = null;
  };

  /** Show step `index`. Pass index >= steps.length to show the finished picture. */
  StepView.prototype.show = function (lesson, index) {
    this.clear();
    var svg = this.svg, self = this;
    if (this.mode === 'picture') {
      lesson.steps.forEach(function (step, i) {
        if (i >= index) return;
        step.strokes.forEach(function (d) { DA.svg('path', { d: d, class: 'sv-done' }, svg); });
      });
    }
    var step = lesson.steps[index];
    if (!step) return;
    step.strokes.forEach(function (d) {
      self.paths.push(DA.svg('path', { d: d, class: 'sv-now' }, svg));
    });
    step.strokes.forEach(function (d) {
      self.demos.push(DA.svg('path', { d: d, class: 'sv-demo' }, svg));
    });
    this.dot = DA.svg('circle', { r: 9, class: 'sv-tip' }, svg);
  };

  /**
   * Points along the current step's lines, used to notice when they have been traced.
   * Returns { pts: [x, y, ...], lines: [[first point, how many], ...] }, one entry per line.
   */
  StepView.prototype.samplePoints = function (spacing) {
    var pts = [], lines = [];
    this.paths.forEach(function (path) {
      var len = path.getTotalLength();
      var n = Math.max(1, Math.round(len / spacing));
      lines.push([pts.length / 2, n + 1]);
      for (var i = 0; i <= n; i++) {
        var pt = path.getPointAtLength((len * i) / n);
        pts.push(pt.x, pt.y);
      }
    });
    return { pts: pts, lines: lines };
  };

  StepView.prototype.stopDemo = function () {
    this._run++;
    this.demos.forEach(function (p) { p.style.opacity = 0; });
    if (this.dot) this.dot.style.opacity = 0;
  };

  /** Draw the step's lines one after another, the way a grown-up would show it. */
  StepView.prototype.playDemo = function (delay) {
    var self = this, run = ++this._run;
    var demos = this.demos, dot = this.dot;
    if (!demos.length) return;
    var lengths = demos.map(function (p) { return p.getTotalLength(); });
    demos.forEach(function (p, i) {
      p.style.strokeDasharray = lengths[i] + ' ' + lengths[i];
      p.style.strokeDashoffset = lengths[i];
      p.style.opacity = 1;
    });
    var SPEED = 230; // units per second
    var i = 0, started = null;

    function frame(now) {
      if (run !== self._run) return;
      if (started === null) started = now + (delay || 0);
      if (now < started) { requestAnimationFrame(frame); return; }
      var len = lengths[i];
      var time = Math.max(350, (len / SPEED) * 1000);
      var t = Math.min(1, (now - started) / time);
      demos[i].style.strokeDashoffset = len * (1 - t);
      var tip = demos[i].getPointAtLength(len * t);
      dot.setAttribute('cx', tip.x);
      dot.setAttribute('cy', tip.y);
      dot.style.opacity = 1;
      if (t >= 1) {
        i++;
        started = now + 120;
        if (i >= demos.length) {
          setTimeout(function () { if (run === self._run) self.stopDemo(); }, 500);
          return;
        }
      }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  };

  DA.StepView = StepView;

  /**
   * Coverage: keeps count of how much of a step's guide has been drawn over.
   * It never judges stray marks. It only notices success.
   *
   * Two counts are kept. The generous one says how much of the step is covered at all:
   * any dot the finger passes near. The careful one says which line each bit of drawing
   * belongs to, so a finger tracing the door is not also credited with the doorknob
   * beside it: a point only counts for the line it is closest to.
   */
  function Coverage(samples, reach) {
    var n = samples.pts.length / 2, self = this;
    this.pts = samples.pts;
    this.lines = samples.lines;
    this.reach = reach;
    this.reach2 = reach * reach;
    this.hit = new Uint8Array(n);                  // generous: anything passed near
    this.own = new Uint8Array(n);                  // careful: credited to its own line
    this.began = new Uint8Array(this.lines.length); // a stroke was started on this line
    this.count = 0;
    this.lineOf = new Uint16Array(n);
    this.lines.forEach(function (line, L) { for (var k = 0; k < line[1]; k++) self.lineOf[line[0] + k] = L; });
    this._near = new Float32Array(this.lines.length);
  }

  /** A point was drawn. `starting` is true for the first point of a stroke. */
  Coverage.prototype.add = function (x, y, starting) {
    var p = this.pts, hit = this.hit, near = this._near, n = hit.length;
    var best = Infinity, i, L, dx, dy, d2;
    for (L = 0; L < near.length; L++) near[L] = Infinity;
    for (i = 0; i < n; i++) {
      dx = p[i * 2] - x; dy = p[i * 2 + 1] - y; d2 = dx * dx + dy * dy;
      if (d2 <= this.reach2 && !hit[i]) { hit[i] = 1; this.count++; }
      L = this.lineOf[i];
      if (d2 < near[L]) near[L] = d2;
      if (d2 < best) best = d2;
    }
    if (best > this.reach2) return;
    // Credit the closest line, and any other line just as close (where lines cross or touch).
    // Where a stroke starts is judged more loosely: a small hand aiming at one little
    // line often lands a touch nearer its neighbour.
    var nearest = Math.sqrt(best), limit = (nearest + 3) * (nearest + 3), loose = (nearest + 10) * (nearest + 10);
    for (L = 0; L < near.length; L++) {
      if (starting && near[L] <= loose && near[L] <= this.reach2) this.began[L] = 1;
      if (near[L] > limit) continue;
      var first = this.lines[L][0], len = this.lines[L][1];
      for (i = first; i < first + len; i++) {
        dx = p[i * 2] - x; dy = p[i * 2 + 1] - y;
        if (dx * dx + dy * dy <= this.reach2) this.own[i] = 1;
      }
    }
  };

  Coverage.prototype.amount = function () {
    return this.hit.length ? this.count / this.hit.length : 0;
  };

  /**
   * Has the whole step been drawn? Most of the dots overall must be covered (`all`),
   * and so must a good part of every single line (`each`), so a kid is never moved
   * on before drawing the last eye or wheel. A very short line, such as a dot for an
   * eye, also needs a stroke of its own. Steps made of lots of little lines
   * (more than `many`) only need the overall amount.
   */
  Coverage.prototype.complete = function (all, each, many) {
    if (!this.hit.length || this.amount() < all) return false;
    if (this.lines.length > many) return true;
    for (var L = 0; L < this.lines.length; L++) {
      var first = this.lines[L][0], n = this.lines[L][1], got = 0;
      for (var k = 0; k < n; k++) got += this.own[first + k];
      if (got / n < each) return false;
      if (n <= 5 && !this.began[L]) return false;
    }
    return true;
  };

  DA.Coverage = Coverage;
})();
