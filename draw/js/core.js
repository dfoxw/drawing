/* Core: shared namespace, lesson registry, saved progress and drawings. */
(function () {
  'use strict';

  var DA = (window.DrawApp = {
    SIZE: 400, // every lesson and every saved stroke uses a 400 x 400 square
    lessons: [],
  });

  /* ---- lessons ---------------------------------------------------- */

  DA.addLesson = function (lesson) {
    if (!lesson || !lesson.id || !Array.isArray(lesson.steps) || !lesson.steps.length) {
      console.error('Skipping a broken lesson', lesson);
      return;
    }
    DA.lessons.push(lesson);
  };

  DA.getLesson = function (id) {
    return DA.lessons.find(function (l) { return l.id === id; }) || null;
  };

  /* ---- storage ---------------------------------------------------- */

  // Draw & Color is one app in two pages. The home page (../index.html) asks
  // "Who's playing?" and remembers the answer here, so each kid has their own
  // stars and drawings.
  var KID_KEY = 'dc_kid';
  var MUTE_KEY = 'tcb_muted';       // shared with the coloring book: one mute for the whole app
  var LEGACY_KEY = 'lets-draw-v1';  // from before there were kids

  function readKid() {
    var kid = null;
    try { kid = JSON.parse(localStorage.getItem(KID_KEY)); } catch (e) { /* no storage */ }
    if (kid && !kid.id) kid = null;
    // The home page also puts the kid in the address, in case storage is blocked.
    var inAddress = typeof location !== 'undefined' && /[?&]kid=([^&#]+)/.exec(location.search || '');
    if (inAddress) {
      var id = decodeURIComponent(inAddress[1]);
      if (!kid || kid.id !== id) kid = { id: id, name: '', icon: '' };
    }
    return kid;
  }

  /** The kid who is drawing: { id, name, icon, grad }, or null if nobody was chosen. */
  DA.kid = readKid();

  var KEY = LEGACY_KEY + ':' + (DA.kid ? DA.kid.id : 'guest');
  var MAX_DRAWINGS = 40;
  var memory = null;

  function blank() {
    return { progress: {}, gallery: [], muted: false, unlockAll: false };
  }

  function load() {
    if (memory) return memory;
    memory = blank();
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw && DA.kid) {
        // Drawings made before kids existed go to the first kid who opens the app.
        raw = localStorage.getItem(LEGACY_KEY);
        if (raw) { localStorage.setItem(KEY, raw); localStorage.removeItem(LEGACY_KEY); }
      }
      if (raw) memory = Object.assign(blank(), JSON.parse(raw));
    } catch (e) { /* private mode or broken data: start fresh, in memory */ }
    return memory;
  }

  function persist() {
    var data = load();
    // If the device is out of room, let go of the oldest drawings first.
    for (var tries = 0; tries < 20; tries++) {
      try {
        localStorage.setItem(KEY, JSON.stringify(data));
        return true;
      } catch (e) {
        if (data.gallery.length <= 1) return false;
        data.gallery.shift();
      }
    }
    return false;
  }

  /** Tell family sync (../sync/sync.js) that something changed, so other devices get it. */
  function shared(kind, key, gone) {
    if (typeof window !== 'undefined' && window.DCSync && DA.kid) {
      window.DCSync.touch(kind + ':' + DA.kid.id + ':' + key, gone);
    }
  }

  /**
   * Drop drawings until `max` are left. Older drawings of a picture that has been
   * drawn again go first, so the newest drawing of every picture stays: those are
   * the ones that live in the world.
   */
  DA.trimDrawings = function (gallery, max) {
    while (gallery.length > max) {
      var drop = 0;
      for (var i = 0; i < gallery.length; i++) {
        var again = false;
        for (var j = i + 1; j < gallery.length; j++) if (gallery[j].lesson === gallery[i].lesson) { again = true; break; }
        if (again) { drop = i; break; }
      }
      gallery.splice(drop, 1);
    }
    return gallery;
  };

  DA.store = {
    /** The newest saved drawing of each picture: { lesson id: drawing }. */
    latest: function () {
      var out = {};
      load().gallery.forEach(function (g) { out[g.lesson] = g; }); // oldest first, so the newest wins
      return out;
    },

    /** Family sync wrote fresh data from another device: read it again next time. */
    reload: function () { memory = null; },

    /** Highest level (0 to 3) finished for a lesson. */
    level: function (lessonId) { return load().progress[lessonId] || 0; },

    finish: function (lessonId, level) {
      var d = load();
      if ((d.progress[lessonId] || 0) < level) d.progress[lessonId] = level;
      persist();
      shared('star', lessonId);
    },

    isUnlocked: function (lessonId, level) {
      var d = load();
      return d.unlockAll || level <= (d.progress[lessonId] || 0) + 1;
    },

    get muted() {
      try { return localStorage.getItem(MUTE_KEY) === '1'; } catch (e) { return load().muted; }
    },
    set muted(v) {
      load().muted = !!v;
      try { localStorage.setItem(MUTE_KEY, v ? '1' : '0'); } catch (e) { /* kept in memory */ }
    },

    get unlockAll() { return load().unlockAll; },
    set unlockAll(v) { load().unlockAll = !!v; persist(); },

    gallery: function () { return load().gallery.slice().reverse(); }, // newest first

    addDrawing: function (lessonId, level, strokes) {
      var d = load();
      var item = {
        id: Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36),
        lesson: lessonId,
        level: level,
        date: Date.now(),
        strokes: strokes.map(DA.packStroke),
      };
      d.gallery.push(item);
      DA.trimDrawings(d.gallery, MAX_DRAWINGS);
      persist();
      shared('drawing', item.id);
      return item;
    },

    removeDrawing: function (id) {
      var d = load();
      d.gallery = d.gallery.filter(function (g) { return g.id !== id; });
      persist();
      shared('drawing', id, true);
    },

    eraseEverything: function () {
      var d = load();
      Object.keys(d.progress).forEach(function (lessonId) { shared('star', lessonId, true); });
      d.gallery.forEach(function (g) { shared('drawing', g.id, true); });
      memory = blank();
      try { localStorage.removeItem(KEY); } catch (e) { /* nothing to remove */ }
    },
  };

  /* ---- stroke helpers --------------------------------------------- */
  // A stroke is { c: colour, w: width, f: 1 if crayon colouring, s: step number, p: [x0, y0, x1, y1, ...] }.

  /** Thin a stroke out before saving (Ramer-Douglas-Peucker), so drawings stay small. */
  DA.packStroke = function (s) {
    if (s.k) return s; // already thinned
    var p = s.p, n = p.length / 2;
    var keep = new Uint8Array(n);
    keep[0] = keep[n - 1] = 1;
    var stack = [[0, n - 1]];
    var EPS2 = 0.35 * 0.35; // the most a saved line may stray from the drawn one
    while (stack.length) {
      var seg = stack.pop(), a = seg[0], b = seg[1];
      if (b - a < 2) continue;
      var ax = p[a * 2], ay = p[a * 2 + 1], bx = p[b * 2], by = p[b * 2 + 1];
      var dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
      var worst = -1, worstD = EPS2;
      for (var i = a + 1; i < b; i++) {
        var px = p[i * 2] - ax, py = p[i * 2 + 1] - ay, d2;
        if (len2 === 0) d2 = px * px + py * py;
        else {
          var t = Math.max(0, Math.min(1, (px * dx + py * dy) / len2));
          var ex = px - t * dx, ey = py - t * dy;
          d2 = ex * ex + ey * ey;
        }
        if (d2 > worstD) { worstD = d2; worst = i; }
      }
      if (worst > 0) { keep[worst] = 1; stack.push([a, worst], [worst, b]); }
    }
    var out = [];
    for (var k = 0; k < n; k++) {
      if (keep[k]) out.push(Math.round(p[k * 2] * 10) / 10, Math.round(p[k * 2 + 1] * 10) / 10);
    }
    // k marks a thinned stroke: its points are corners to join with straight lines.
    return { c: s.c, w: s.w, f: s.f ? 1 : 0, s: s.s || 0, k: 1, p: out };
  };

  /** Draw one stroke, or just its first `count` points, as a smooth line. */
  DA.drawStroke = function (ctx, s, count) {
    var p = s.p, n = Math.min(p.length / 2, count == null ? Infinity : count);
    if (n < 1) return;
    ctx.strokeStyle = ctx.fillStyle = s.c;
    ctx.lineWidth = s.w;
    ctx.lineCap = ctx.lineJoin = 'round';
    if (n === 1) {
      ctx.beginPath();
      ctx.arc(p[0], p[1], s.w / 2, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    ctx.beginPath();
    ctx.moveTo(p[0], p[1]);
    // Live strokes have many close points and are smoothed into curves.
    // Saved strokes were thinned to their corners, so those are joined directly.
    for (var i = 1; i < n - 1; i++) {
      if (s.k) { ctx.lineTo(p[i * 2], p[i * 2 + 1]); continue; }
      var mx = (p[i * 2] + p[i * 2 + 2]) / 2, my = (p[i * 2 + 1] + p[i * 2 + 3]) / 2;
      ctx.quadraticCurveTo(p[i * 2], p[i * 2 + 1], mx, my);
    }
    ctx.lineTo(p[(n - 1) * 2], p[(n - 1) * 2 + 1]);
    ctx.stroke();
  };

  /**
   * Paint a whole drawing: crayon colouring first, pencil lines on top.
   * `px` is the output size in pixels. `limit` paints only the first N points (for replays).
   */
  DA.paintDrawing = function (ctx, strokes, px, opts) {
    opts = opts || {};
    var limit = opts.limit == null ? Infinity : opts.limit;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (opts.background) {
      ctx.fillStyle = opts.background;
      ctx.fillRect(0, 0, px, px);
    } else {
      ctx.clearRect(0, 0, px, px);
    }
    ctx.scale(px / DA.SIZE, px / DA.SIZE);
    // Work out how many points of each stroke are visible, in the order they were drawn.
    var counts = strokes.map(function (s) {
      var n = s.p.length / 2, take = Math.max(0, Math.min(n, limit));
      limit -= take;
      return take;
    });
    [1, 0].forEach(function (layer) {
      strokes.forEach(function (s, i) {
        if ((s.f ? 1 : 0) === layer && counts[i] > 0) DA.drawStroke(ctx, s, counts[i]);
      });
    });
    ctx.restore();
  };

  /**
   * The pencil lines alone, as a coloring page: dark lines on white, 960 x 600,
   * with the drawing grown to fill the page. Returns a JPEG data URL.
   */
  DA.coloringPage = function (strokes) {
    var W = 960, H = 600, MARGIN = 44;
    var lines = strokes.filter(function (s) { return !s.f; });
    var box = DA.inkBounds(lines) || { x: 0, y: 0, w: DA.SIZE, h: DA.SIZE };
    var k = Math.min((W - MARGIN * 2) / Math.max(box.w, 40), (H - MARGIN * 2) / Math.max(box.h, 40), 2.6);
    var canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);
    ctx.translate(W / 2 - (box.x + box.w / 2) * k, H / 2 - (box.y + box.h / 2) * k);
    ctx.scale(k, k);
    // Bold, even outlines whatever the size, like a printed coloring book.
    var width = Math.max(6, Math.min(9, 5 * k)) / k;
    lines.forEach(function (s) { DA.drawStroke(ctx, { c: '#111827', w: width, k: s.k, p: s.p }); });
    return canvas.toDataURL('image/jpeg', 0.92);
  };

  DA.countPoints = function (strokes) {
    return strokes.reduce(function (n, s) { return n + s.p.length / 2; }, 0);
  };

  /** Bounding box of the strokes that pass `test` (default: all of them), or null if none do. */
  DA.inkBounds = function (strokes, test) {
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    strokes.forEach(function (s) {
      if (test && !test(s)) return;
      for (var i = 0; i < s.p.length; i += 2) {
        if (s.p[i] < x0) x0 = s.p[i];
        if (s.p[i] > x1) x1 = s.p[i];
        if (s.p[i + 1] < y0) y0 = s.p[i + 1];
        if (s.p[i + 1] > y1) y1 = s.p[i + 1];
      }
    });
    return x0 === Infinity ? null : { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  };

  /* ---- tiny DOM helpers ------------------------------------------- */

  var SVG_NS = 'http://www.w3.org/2000/svg';

  DA.svg = function (tag, attrs, parent) {
    var el = document.createElementNS(SVG_NS, tag);
    for (var k in attrs) el.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(el);
    return el;
  };

  DA.el = function (tag, attrs, parent) {
    var el = document.createElement(tag);
    for (var k in attrs) {
      if (k === 'text') el.textContent = attrs[k];
      else if (k === 'html') el.innerHTML = attrs[k];
      else el.setAttribute(k, attrs[k]);
    }
    if (parent) parent.appendChild(el);
    return el;
  };

  /** All strokes of a lesson up to and including step `upTo` (default: every step). */
  DA.lessonStrokes = function (lesson, upTo) {
    var out = [];
    lesson.steps.forEach(function (step, i) {
      if (upTo == null || i <= upTo) out = out.concat(step.strokes);
    });
    return out;
  };

  /** A small line picture of a finished lesson, used on cards. */
  DA.lessonPicture = function (lesson, parent) {
    var svg = DA.svg('svg', { viewBox: '0 0 400 400', class: 'lesson-pic', 'aria-hidden': 'true' }, parent);
    DA.lessonStrokes(lesson).forEach(function (d) { DA.svg('path', { d: d }, svg); });
    return svg;
  };
})();

/* Shape helpers for lesson files. Each returns an SVG path string. */
(function () {
  'use strict';
  var DA = window.DrawApp;

  function r1(n) { return Math.round(n * 10) / 10; }

  /** An oval drawn in one go, starting at the top. `tilt` is in degrees. */
  DA.oval = function (cx, cy, rx, ry, tilt) {
    var a = ((tilt || 0) * Math.PI) / 180;
    var topX = cx + ry * Math.sin(a), topY = cy - ry * Math.cos(a);
    var botX = cx - ry * Math.sin(a), botY = cy + ry * Math.cos(a);
    var arc = ' A' + rx + ' ' + ry + ' ' + (tilt || 0) + ' 1 0 ';
    return 'M' + r1(topX) + ' ' + r1(topY) + arc + r1(botX) + ' ' + r1(botY) + arc + r1(topX) + ' ' + r1(topY);
  };

  DA.circle = function (cx, cy, r) { return DA.oval(cx, cy, r, r, 0); };
})();
