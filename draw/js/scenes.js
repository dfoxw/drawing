/* Scenes: the reward at the end of a lesson, where the drawing comes to life. */
(function () {
  'use strict';
  var DA = window.DrawApp;

  /** The drawing as a see-through picture, cropped to `box` (in lesson units). */
  function sprite(strokes, box, px, only) {
    var canvas = document.createElement('canvas');
    var k = px / Math.max(box.w, box.h);
    canvas.width = Math.max(1, Math.round(box.w * k));
    canvas.height = Math.max(1, Math.round(box.h * k));
    var ctx = canvas.getContext('2d');
    ctx.scale(k, k);
    ctx.translate(-box.x, -box.y);
    // `only` picks one layer: 1 for the crayon colouring, 0 for the pencil lines.
    [1, 0].forEach(function (layer) {
      if (only != null && only !== layer) return;
      strokes.forEach(function (s) { if ((s.f ? 1 : 0) === layer) DA.drawStroke(ctx, s); });
    });
    return canvas;
  }

  /** Bounding box of some of a lesson's template steps. */
  function templateBounds(lesson, steps) {
    var svg = DA.svg('svg', { viewBox: '0 0 400 400', style: 'position:absolute;width:0;height:0;visibility:hidden' }, document.body);
    var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    lesson.steps.forEach(function (step, i) {
      if (steps && steps.indexOf(i) < 0) return;
      step.strokes.forEach(function (d) {
        var b = DA.svg('path', { d: d }, svg).getBBox();
        x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y);
        x1 = Math.max(x1, b.x + b.width); y1 = Math.max(y1, b.y + b.height);
      });
    });
    document.body.removeChild(svg);
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }

  /**
   * When drawing without a guide the picture can land anywhere on the page.
   * This returns a function that moves a template position to where the child really drew it.
   */
  function follow(lesson, strokes, steps) {
    var t = templateBounds(lesson, steps);
    var ink = DA.inkBounds(strokes, function (s) { return !s.f && (!steps || steps.indexOf(s.s) >= 0); });
    if (!ink || ink.w < 40 || ink.h < 40 || !(t.w > 0) || !(t.h > 0)) {
      return function (x, y) { return [x, y]; };
    }
    return function (x, y) {
      return [ink.x + ((x - t.x) * ink.w) / t.w, ink.y + ((y - t.y) * ink.h) / t.h];
    };
  }

  function pct(n) { return (n / DA.SIZE) * 100 + '%'; }

  function confetti(host) {
    var colours = ['#ff5a5f', '#ffb400', '#2ec4b6', '#4d96ff', '#b47aea', '#6bcB77'];
    var box = DA.el('div', { class: 'confetti' }, host);
    for (var i = 0; i < 46; i++) {
      var bit = DA.el('i', {}, box);
      bit.style.left = Math.random() * 100 + '%';
      bit.style.background = colours[i % colours.length];
      bit.style.animationDelay = Math.random() * 0.8 + 's';
      bit.style.animationDuration = 2.2 + Math.random() * 1.6 + 's';
      bit.style.transform = 'rotate(' + Math.random() * 360 + 'deg)';
    }
    setTimeout(function () { if (box.parentNode) box.parentNode.removeChild(box); }, 5000);
  }

  var scenes = {};

  /* ---- house: tap to switch between day and night ------------------- */

  scenes.house = function (host, lesson, strokes) {
    var data = lesson.sceneData || {};
    var scene = DA.el('div', { class: 'scene scene-house' }, host);
    DA.el('div', { class: 'sky-night' }, scene);
    var stars = DA.el('div', { class: 'night-sky' }, scene);
    for (var i = 0; i < 40; i++) {
      var star = DA.el('i', {}, stars);
      star.style.left = Math.random() * 100 + '%';
      star.style.top = Math.random() * 62 + '%';
      star.style.animationDelay = Math.random() * 3 + 's';
    }
    DA.el('div', { class: 'moon' }, scene);
    DA.el('div', { class: 'cloud cloud-a' }, scene);
    DA.el('div', { class: 'cloud cloud-b' }, scene);
    var ground = DA.el('div', { class: 'ground' }, scene);
    var paper = DA.el('div', { class: 'paper' }, scene);

    // Colouring at the back, then the window lights, then the pencil lines on top,
    // so the lights shine even through coloured-in windows.
    var whole = { x: 0, y: 0, w: DA.SIZE, h: DA.SIZE };
    var colours = sprite(strokes, whole, 1000, 1);
    colours.className = 'drawing';
    paper.appendChild(colours);

    var at = follow(lesson, strokes, data.bodySteps);
    (data.windows || []).forEach(function (w) {
      var a = at(w[0], w[1]), b = at(w[0] + w[2], w[1] + w[3]);
      var glow = DA.el('div', { class: 'window-glow' }, paper);
      glow.style.left = pct(a[0]); glow.style.top = pct(a[1]);
      glow.style.width = pct(b[0] - a[0]); glow.style.height = pct(b[1] - a[1]);
    });
    var lines = sprite(strokes, whole, 1000, 0);
    lines.className = 'drawing lines';
    paper.appendChild(lines);
    if (data.chimney) {
      var top = at(data.chimney[0], data.chimney[1]);
      var smoke = DA.el('div', { class: 'smoke' }, paper);
      smoke.style.left = pct(top[0]); smoke.style.top = pct(top[1]);
      for (var k = 0; k < 4; k++) DA.el('i', { style: 'animation-delay:' + k * 0.9 + 's' }, smoke);
    }

    var floor = at(0, data.floor || 350)[1];
    function layout() {
      // Grass starts where the bottom of the house was drawn.
      var r = paper.getBoundingClientRect(), s = scene.getBoundingClientRect();
      ground.style.top = r.top - s.top + (floor / DA.SIZE) * r.height + 'px';
    }
    layout();
    window.addEventListener('resize', layout);

    function tap() {
      scene.classList.toggle('night');
      DA.sound.pop();
    }
    scene.addEventListener('click', tap);
    return {
      destroy: function () { window.removeEventListener('resize', layout); },
    };
  };

  /* ---- dino: the drawing stomps around; tap for a roar -------------- */

  var DINO_LAND =
    '<svg class="land" viewBox="0 0 800 500" preserveAspectRatio="xMidYMax meet" aria-hidden="true">' +
    '<defs><linearGradient id="dino-sky" gradientUnits="userSpaceOnUse" x1="0" y1="-150" x2="0" y2="400">' +
    '<stop offset="0" stop-color="#8fd8ff"/><stop offset="1" stop-color="#ffe9b8"/></linearGradient></defs>' +
    '<rect x="-600" y="-900" width="2000" height="1400" fill="url(#dino-sky)"/>' +
    '<circle cx="660" cy="90" r="46" fill="#ffd54a"/>' +
    '<path d="M70 400 L210 170 L250 170 L400 400 Z" fill="#9a7b6b"/>' +
    '<path d="M210 170 L250 170 L268 198 L246 188 L232 204 L218 186 L196 196 Z" fill="#ff7043"/>' +
    '<g class="puffs" fill="#fff" opacity=".85"><circle cx="230" cy="150" r="16"/><circle cx="230" cy="150" r="16"/><circle cx="230" cy="150" r="16"/></g>' +
    '<path d="M-600 400 Q200 330 500 380 T1400 370 V500 H-600 Z" fill="#9bd66f"/>' +
    '<path d="M-600 420 Q300 380 800 410 T1400 400 V520 H-600 Z" fill="#6fbf4b"/>' +
    '<g fill="none" stroke="#2f8f3e" stroke-width="7" stroke-linecap="round">' +
    '<path d="M90 430 q-26 -46 -52 -34 M90 430 q-6 -56 -30 -64 M90 430 q10 -60 34 -62 M90 430 q30 -40 54 -28"/>' +
    '<path d="M700 440 q-26 -46 -52 -34 M700 440 q-6 -56 -30 -64 M700 440 q10 -60 34 -62 M700 440 q30 -40 54 -28"/>' +
    '</g></svg>';

  var SEA_LAND =
    '<svg class="land" viewBox="0 0 800 500" preserveAspectRatio="xMidYMax meet" aria-hidden="true">' +
    '<defs><linearGradient id="sea-water" gradientUnits="userSpaceOnUse" x1="0" y1="-150" x2="0" y2="440">' +
    '<stop offset="0" stop-color="#8fe3ff"/><stop offset="1" stop-color="#2f8fd6"/></linearGradient></defs>' +
    '<rect x="-600" y="-900" width="2000" height="1400" fill="url(#sea-water)"/>' +
    '<g fill="#fff" opacity=".13"><path d="M120 -900 L300 -900 L520 500 L260 500 Z"/><path d="M520 -900 L600 -900 L900 500 L760 500 Z"/></g>' +
    '<g class="puffs" fill="none" stroke="#fff" stroke-width="3" opacity=".8"><circle cx="150" cy="380" r="10"/><circle cx="640" cy="390" r="8"/><circle cx="420" cy="400" r="6"/></g>' +
    '<path d="M-600 420 Q100 392 400 418 T1400 410 V520 H-600 Z" fill="#f6dc9a"/>' +
    '<path d="M-600 446 Q300 424 800 444 T1400 438 V520 H-600 Z" fill="#ecc878"/>' +
    '<g fill="none" stroke="#2f9e5a" stroke-width="9" stroke-linecap="round">' +
    '<path d="M70 440 q-18 -40 0 -76 q18 -34 0 -70 M104 444 q16 -30 0 -58 q-14 -26 2 -52"/>' +
    '<path d="M716 442 q18 -40 0 -76 q-18 -34 0 -70 M686 446 q-16 -30 0 -58 q14 -26 -2 -52"/></g>' +
    '<g fill="#ff8a65"><circle cx="560" cy="452" r="13"/><circle cx="582" cy="446" r="9"/><circle cx="238" cy="456" r="10"/></g>' +
    '</svg>';

  // sceneData options:
  //   fly    glide through the sky (or swim) instead of stomping
  //   drive  roll along smoothly, for things with wheels
  //   faces  'left' if the picture is drawn facing left (it is assumed to face right)
  //   land   'sea' for an undersea world instead of the volcano land
  //   shout  the word in the bubble
  //   sound  a DrawApp.sound name
  scenes.dino = function (host, lesson, strokes) {
    var data = lesson.sceneData || {};
    var facing = data.faces === 'left' ? -1 : 1;
    var scene = DA.el('div', { class: 'scene scene-dino' + (data.land === 'sea' ? ' scene-sea' : ''), html: data.land === 'sea' ? SEA_LAND : DINO_LAND }, host);
    var walker = DA.el('div', { class: 'walker' + (data.fly ? ' flying' : data.drive ? ' driving' : '') }, scene);
    var hopper = DA.el('div', { class: 'hopper' }, walker);
    var bubble = DA.el('div', { class: 'rawr', text: data.shout || 'RAWR!' }, walker);

    var box = DA.inkBounds(strokes) || { x: 100, y: 100, w: 200, h: 200 };
    var pad = 8;
    box = { x: box.x - pad, y: box.y - pad, w: box.w + pad * 2, h: box.h + pad * 2 };
    var canvas = sprite(strokes, box, 900);
    canvas.className = 'drawing';
    hopper.appendChild(canvas);

    var x = 0, dir = 1, last = null, pausedUntil = 0, alive = true, width = 0, room = 0;

    function layout() {
      var W = scene.clientWidth, H = scene.clientHeight;
      var size = Math.min(W * 0.5, H * 0.56);
      var k = size / Math.max(box.w, box.h);
      width = box.w * k;
      canvas.style.width = width + 'px';
      canvas.style.height = box.h * k + 'px';
      // The land picture is pinned to the bottom of the screen; stand the dinosaur on its grass.
      var landScale = Math.min(W / 800, H / 500);
      var grass = Math.max(8, 62 * landScale);
      walker.style.bottom = (data.fly ? Math.max(grass + 40, H * 0.36) : grass) + 'px';
      room = Math.max(0, W - width);
      x = Math.min(x, room);
    }
    layout();
    x = room * 0.15;
    window.addEventListener('resize', layout);

    function frame(now) {
      if (!alive) return;
      if (last !== null && now > pausedUntil) {
        var step = Math.min(50, now - last) * 0.001 * Math.max(60, scene.clientWidth * 0.11);
        x += dir * step;
        if (x >= room) { x = room; dir = -1; }
        if (x <= 0) { x = 0; dir = 1; }
      }
      last = now;
      walker.style.transform = 'translateX(' + x + 'px)';
      hopper.style.transform = 'scaleX(' + dir * facing + ')';
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);

    function roar() {
      pausedUntil = performance.now() + 1100;
      (DA.sound[data.sound] || DA.sound.roar)();
      walker.classList.remove('roaring');
      void walker.offsetWidth; // restart the animation
      walker.classList.add('roaring');
    }
    scene.addEventListener('click', roar);
    var hello = setTimeout(roar, 1500);
    bubble.addEventListener('animationend', function () { walker.classList.remove('roaring'); });

    return {
      destroy: function () {
        alive = false;
        clearTimeout(hello);
        window.removeEventListener('resize', layout);
      },
    };
  };

  /* ---- space: the drawing floats among the stars; tap for a boost ---- */

  scenes.space = function (host, lesson, strokes) {
    var scene = DA.el('div', { class: 'scene scene-space' }, host);
    var sky = DA.el('div', { class: 'space-stars' }, scene);
    for (var i = 0; i < 50; i++) {
      var star = DA.el('i', {}, sky);
      var size = 2 + Math.random() * 4;
      star.style.left = Math.random() * 100 + '%';
      star.style.width = star.style.height = size + 'px';
      star.style.animationDuration = 2.5 + Math.random() * 5 + 's';
      star.style.animationDelay = -Math.random() * 8 + 's';
    }
    DA.el('div', { class: 'space-moon' }, scene);
    var ship = DA.el('div', { class: 'ship' }, scene);
    var floater = DA.el('div', { class: 'floater' }, ship);
    var bubble = DA.el('div', { class: 'rawr', text: (lesson.sceneData || {}).shout || 'WHOOSH!' }, ship);

    var box = DA.inkBounds(strokes) || { x: 100, y: 100, w: 200, h: 200 };
    box = { x: box.x - 8, y: box.y - 8, w: box.w + 16, h: box.h + 16 };
    var canvas = sprite(strokes, box, 900);
    canvas.className = 'drawing';
    floater.appendChild(canvas);

    function layout() {
      var size = Math.min(scene.clientWidth * 0.6, scene.clientHeight * 0.62);
      var k = size / Math.max(box.w, box.h);
      canvas.style.width = box.w * k + 'px';
      canvas.style.height = box.h * k + 'px';
    }
    layout();
    window.addEventListener('resize', layout);

    function boost() {
      DA.sound.whoosh();
      scene.classList.remove('boost');
      void scene.offsetWidth; // restart the animation
      scene.classList.add('boost');
    }
    scene.addEventListener('click', boost);
    var hello = setTimeout(boost, 1500);
    bubble.addEventListener('animationend', function () { scene.classList.remove('boost'); });

    return {
      destroy: function () {
        clearTimeout(hello);
        window.removeEventListener('resize', layout);
      },
    };
  };

  /* ---- fallback for lessons without a scene: the drawing does a happy dance */

  scenes.dance = function (host, lesson, strokes) {
    var scene = DA.el('div', { class: 'scene scene-dance' }, host);
    var paper = DA.el('div', { class: 'paper' }, scene);
    var canvas = sprite(strokes, { x: 0, y: 0, w: DA.SIZE, h: DA.SIZE }, 1000);
    canvas.className = 'drawing';
    paper.appendChild(canvas);
    scene.addEventListener('click', function () { DA.sound.pop(); });
    return { destroy: function () {} };
  };

  // The world (world.js) uses the same backgrounds and confetti.
  DA.lands = { dino: DINO_LAND, sea: SEA_LAND };
  DA.confetti = confetti;

  /** Start the right scene for a lesson inside `host`. Returns { destroy() }. */
  DA.playScene = function (host, lesson, strokes, opts) {
    host.innerHTML = '';
    var make = scenes[lesson && lesson.scene] || scenes.dance;
    var live = make(host, lesson, strokes);
    if (!opts || opts.confetti !== false) confetti(host);
    return live;
  };
})();
