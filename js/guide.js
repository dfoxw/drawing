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

  /** Points along the current step's lines, used to notice when they have been traced. */
  StepView.prototype.samplePoints = function (spacing) {
    var pts = [];
    this.paths.forEach(function (path) {
      var len = path.getTotalLength();
      var n = Math.max(1, Math.round(len / spacing));
      for (var i = 0; i <= n; i++) {
        var pt = path.getPointAtLength((len * i) / n);
        pts.push(pt.x, pt.y);
      }
    });
    return pts;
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
   */
  function Coverage(points, reach) {
    this.pts = points;
    this.hit = new Uint8Array(points.length / 2);
    this.count = 0;
    this.reach2 = reach * reach;
  }

  Coverage.prototype.add = function (x, y) {
    var p = this.pts, hit = this.hit;
    for (var i = 0; i < hit.length; i++) {
      if (hit[i]) continue;
      var dx = p[i * 2] - x, dy = p[i * 2 + 1] - y;
      if (dx * dx + dy * dy <= this.reach2) { hit[i] = 1; this.count++; }
    }
  };

  Coverage.prototype.amount = function () {
    return this.hit.length ? this.count / this.hit.length : 0;
  };

  DA.Coverage = Coverage;
})();
