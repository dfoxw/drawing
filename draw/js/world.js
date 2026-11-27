/* World: four places that fill up with the kid's own drawings.
 *
 * Every picture has a home: Dino Land, Town, the Sea or Space. A picture not drawn
 * yet waits there as a dotted shadow; tapping it starts the lesson. A drawn picture
 * lives there as the kid drew it, walking, driving, flying or swimming about.
 * Tapping it makes its noise and offers to draw it again or colour it in.
 */
(function () {
  'use strict';
  var DA = window.DrawApp;

  /* ---- the places ---------------------------------------------------- */

  var TOWN_LAND =
    '<svg class="land" viewBox="0 0 800 500" preserveAspectRatio="xMidYMax meet" aria-hidden="true">' +
    '<defs><linearGradient id="town-sky" gradientUnits="userSpaceOnUse" x1="0" y1="-150" x2="0" y2="330">' +
    '<stop offset="0" stop-color="#8fd3ff"/><stop offset="1" stop-color="#e6f6ff"/></linearGradient></defs>' +
    '<rect x="-600" y="-900" width="2000" height="1400" fill="url(#town-sky)"/>' +
    '<circle cx="700" cy="70" r="40" fill="#ffd54a"/>' +
    '<g fill="#fff" opacity=".9"><ellipse cx="150" cy="80" rx="60" ry="20"/><ellipse cx="180" cy="62" rx="36" ry="22"/><ellipse cx="470" cy="50" rx="50" ry="17"/><ellipse cx="494" cy="36" rx="28" ry="18"/></g>' +
    '<path d="M-600 300 Q-200 230 120 280 T700 262 T1400 290 V520 H-600 Z" fill="#b6e388"/>' +
    '<g><rect x="52" y="262" width="12" height="40" fill="#9a6b43"/><circle cx="58" cy="246" r="30" fill="#5cb85c"/>' +
    '<rect x="738" y="250" width="12" height="40" fill="#9a6b43"/><circle cx="744" cy="234" r="30" fill="#5cb85c"/>' +
    '<rect x="398" y="246" width="10" height="34" fill="#9a6b43"/><circle cx="403" cy="232" r="24" fill="#6cc76c"/></g>' +
    '<path d="M-600 330 Q200 306 500 322 T1400 318 V520 H-600 Z" fill="#8fd163"/>' +
    '<rect x="-600" y="398" width="2000" height="122" fill="#8d939c"/>' +
    '<rect x="-600" y="398" width="2000" height="6" fill="#737a84"/>' +
    '<path d="M-590 451 H1400" stroke="#fff" stroke-width="5" stroke-dasharray="34 30" opacity=".85"/>' +
    '</svg>';

  var SPACE_LAND =
    '<svg class="land" viewBox="0 0 800 500" preserveAspectRatio="xMidYMax meet" aria-hidden="true">' +
    '<defs><linearGradient id="space-sky" gradientUnits="userSpaceOnUse" x1="0" y1="-200" x2="0" y2="500">' +
    '<stop offset="0" stop-color="#15184f"/><stop offset="1" stop-color="#4b3fa6"/></linearGradient></defs>' +
    '<rect x="-600" y="-900" width="2000" height="1400" fill="url(#space-sky)"/>' +
    '<g fill="#fff">' + [[40, 60, 2], [120, 190, 1.6], [210, 40, 2.4], [300, 120, 1.5], [380, 30, 2], [470, 170, 1.8], [560, 60, 2.6], [640, 210, 1.5],
      [730, 110, 2.2], [770, 300, 1.6], [90, 330, 2], [250, 280, 1.4], [520, 320, 2], [20, 440, 1.6], [340, 400, 2.2], [610, 430, 1.5], [-120, 120, 2],
      [-240, 300, 1.6], [900, 80, 2], [980, 360, 1.8], [150, -80, 2], [520, -140, 1.6], [700, -60, 2.2], [330, -220, 1.8]]
      .map(function (s) { return '<circle cx="' + s[0] + '" cy="' + s[1] + '" r="' + s[2] + '"/>'; }).join('') + '</g>' +
    '<g transform="translate(96 418)"><circle r="64" fill="#ece7d6"/><circle cx="-20" cy="-18" r="12" fill="#cfc9b8"/><circle cx="22" cy="14" r="16" fill="#cfc9b8"/><circle cx="-10" cy="30" r="8" fill="#cfc9b8"/></g>' +
    '<g transform="translate(690 96) rotate(-18)"><circle r="34" fill="#ffb86b"/><ellipse rx="58" ry="12" fill="none" stroke="#ffe2b8" stroke-width="6"/></g>' +
    '</svg>';

  // `lanes` say where things stand, as heights on the 800 x 500 background picture.
  // A lane with two heights has two rows, for when there are many things in it.
  var PLACES = [
    { id: 'dino', name: 'Dino Land', icon: '🌋', land: function () { return DA.lands.dino; },
      lanes: { fly: [205], still: [400], hop: [476, 398], drive: [476, 398] } },
    { id: 'town', name: 'Town', icon: '🏠', land: function () { return TOWN_LAND; },
      lanes: { fly: [200], still: [334], hop: [392], drive: [490, 441] } },
    { id: 'sea', name: 'Sea', icon: '🌊', land: function () { return DA.lands.sea; },
      lanes: { fly: [240, 352], still: [470], hop: [470], drive: [470] } },
    { id: 'space', name: 'Space', icon: '🚀', land: function () { return SPACE_LAND; },
      lanes: { float: [268, 468] } },
  ];
  var SIZE = 118; // how tall a thing is, in background units

  function placeOf(lesson) {
    if (lesson.place && PLACES.some(function (p) { return p.id === lesson.place; })) return lesson.place;
    if (lesson.scene === 'space') return 'space';
    if ((lesson.sceneData || {}).land === 'sea') return 'sea';
    return 'town';
  }

  /** How a picture moves about once it is drawn. */
  function moveOf(lesson, placeId) {
    var d = lesson.sceneData || {};
    if (placeId === 'space') return 'float';
    if (d.fly) return 'fly';
    if (d.drive) return 'drive';
    if (lesson.scene === 'house' || !lesson.scene) return 'still'; // buildings stay put
    return 'hop';
  }

  /* ---- drawing things ------------------------------------------------- */

  /** The kid's drawing as a little picture with a white edge, so it shows on any background. */
  function sprite(strokes, boxW, boxH) {
    var b = DA.inkBounds(strokes) || { x: 100, y: 100, w: 200, h: 200 };
    var pad = 10, w = b.w + pad * 2, h = b.h + pad * 2;
    var k = Math.min(boxW / w, boxH / h);
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(w * k * dpr));
    canvas.height = Math.max(1, Math.round(h * k * dpr));
    canvas.style.width = w * k + 'px';
    canvas.style.height = h * k + 'px';
    var ctx = canvas.getContext('2d');
    ctx.scale(k * dpr, k * dpr);
    ctx.translate(pad - b.x, pad - b.y);
    strokes.forEach(function (s) { if (!s.f) DA.drawStroke(ctx, { c: '#ffffff', w: s.w + 7, k: s.k, p: s.p }); });
    strokes.forEach(function (s) { if (s.f) DA.drawStroke(ctx, s); });
    strokes.forEach(function (s) { if (!s.f) DA.drawStroke(ctx, s); });
    canvas.className = 'sprite';
    return canvas;
  }

  /** A picture not drawn yet: its outline in dots, the right size for its spot. */
  function ghost(lesson, boxW, boxH, parent) {
    var svg = DA.svg('svg', { class: 'sprite ghost', 'aria-hidden': 'true' }, parent);
    DA.lessonStrokes(lesson).forEach(function (d) { DA.svg('path', { d: d }, svg); });
    var b = { x: 0, y: 0, width: DA.SIZE, height: DA.SIZE };
    try { var real = svg.getBBox(); if (real.width > 0 && real.height > 0) b = real; } catch (e) { /* not on screen yet */ }
    var pad = 10, w = b.width + pad * 2, h = b.height + pad * 2, k = Math.min(boxW / w, boxH / h);
    svg.setAttribute('viewBox', (b.x - pad) + ' ' + (b.y - pad) + ' ' + w + ' ' + h);
    svg.style.width = w * k + 'px';
    svg.style.height = h * k + 'px';
    return svg;
  }

  /* ---- the screen ------------------------------------------------------ */

  var hooks = {};          // onDraw(lesson), onOpen(lesson, drawing, thing), onClose()
  var pane = null, stage = null, tabs = null;
  var current = null;      // the place on screen
  var things = [];         // what is on screen: { lesson, drawing, el, mover, flip, ... }
  var loop = null, lastFrame = 0;

  function remember(placeId) { try { sessionStorage.setItem('dc_draw_place', placeId); } catch (e) { /* not remembered */ } }
  function remembered() { try { return sessionStorage.getItem('dc_draw_place'); } catch (e) { return null; } }

  function lessonsIn(placeId) {
    return DA.lessons.filter(function (l) { return placeOf(l) === placeId; });
  }

  function renderTabs(latest) {
    tabs.innerHTML = '';
    PLACES.forEach(function (place) {
      var all = lessonsIn(place.id);
      if (!all.length) return;
      var done = all.filter(function (l) { return latest[l.id]; }).length;
      var tab = DA.el('button', {
        class: 'place-tab' + (place.id === current ? ' on' : '') + (done === all.length ? ' full' : ''),
        'data-place': place.id,
        'aria-label': place.name + ': ' + done + ' of ' + all.length + ' drawn',
      }, tabs);
      DA.el('span', { class: 'place-icon', text: place.icon }, tab);
      DA.el('span', { class: 'place-count', text: done + '/' + all.length }, tab);
      tab.addEventListener('click', function () {
        if (place.id === current) return;
        DA.sound.tap();
        show({ place: place.id });
      });
    });
  }

  /** Where everything in a place stands, for the size the screen is now. */
  function layout(place, lessons) {
    var W = stage.clientWidth, H = stage.clientHeight;
    var scale = Math.min(W / 800, H / 500);
    var size = SIZE * (lessons.length > 10 ? 0.86 : 1); // a crowded place gets slightly smaller things
    var rows = {}; // "lane:row" -> lessons
    var byLane = {};
    lessons.forEach(function (lesson) {
      var move = moveOf(lesson, place.id);
      var lane = place.lanes[move] ? move : Object.keys(place.lanes)[0];
      (byLane[lane] = byLane[lane] || []).push({ lesson: lesson, move: move });
    });
    var spots = [];
    Object.keys(byLane).forEach(function (lane) {
      var list = byLane[lane], heights = place.lanes[lane];
      // Three or more things spread over both rows of a lane, so each has room to roam.
      var rowCount = heights.length > 1 && list.length >= 3 ? 2 : 1;
      var perRow = Math.ceil(list.length / rowCount);
      list.forEach(function (item, i) {
        var row = Math.floor(i / perRow), col = i % perRow;
        var inRow = Math.min(perRow, list.length - row * perRow);
        var step = (W * 0.86) / inRow;
        // The back row stands in the gaps of the front row.
        var across = rowCount > 1 && inRow === perRow ? (row % 2 ? 0.72 : 0.28) : 0.5;
        spots.push({
          lesson: item.lesson, move: item.move,
          x: W * 0.07 + step * (col + across),
          y: H - (500 - heights[row]) * scale,
          boxH: size * scale,
          boxW: Math.min(size * scale * 1.6, step * 0.94),
          range: step * 0.26,
        });
      });
    });
    return spots;
  }

  function closeCard() {
    things.forEach(function (t) { t.el.classList.remove('picked'); });
    if (hooks.onClose) hooks.onClose();
  }

  function shout(thing) {
    var lesson = thing.lesson, data = lesson.sceneData || {};
    var still = thing.move === 'still';
    var sound = DA.sound[data.sound] || (lesson.scene === 'space' ? DA.sound.whoosh : still ? DA.sound.chime : DA.sound.roar);
    sound.call(DA.sound);
    thing.pausedUntil = performance.now() + 1100;
    thing.el.classList.remove('shouting');
    void thing.el.offsetWidth; // restart the animation
    thing.el.classList.add('shouting');
  }

  function build(spot, drawing) {
    var lesson = spot.lesson, data = lesson.sceneData || {};
    var el = DA.el('button', {
      class: 'thing ' + (drawing ? 'drawn ' : 'shadow ') + spot.move,
      'data-lesson': lesson.id,
      'aria-label': drawing ? lesson.title : 'Draw: ' + lesson.title,
    }, stage);
    el.style.left = spot.x + 'px';
    el.style.top = spot.y + 'px';
    el.style.zIndex = String(Math.round(spot.y));
    var pop = DA.el('span', { class: 'pop' }, el);
    var mover = DA.el('span', { class: 'mover' }, pop);
    var flip = DA.el('span', { class: 'flip' }, mover);
    var thing = {
      lesson: lesson, drawing: drawing, el: el, mover: mover, flip: flip, move: spot.move,
      range: spot.move === 'still' ? 0 : spot.move === 'float' ? spot.range * 0.35 : spot.range,
      facing: data.faces === 'left' ? -1 : 1,
      phase: Math.random() * Math.PI * 2,
      speed: (0.28 + Math.random() * 0.22) * (spot.move === 'drive' || spot.move === 'fly' ? 1.3 : 1),
      pausedUntil: 0,
    };
    if (drawing) {
      var picture = sprite(drawing.strokes, spot.boxW, spot.boxH);
      picture.style.animationDelay = -Math.random() * 2 + 's'; // so they do not all hop in step
      flip.appendChild(picture);
      var defaultShout = lesson.scene === 'space' ? 'WHOOSH!' : spot.move === 'still' ? 'TA-DA!' : 'RAWR!';
      DA.el('span', { class: 'shout', text: data.shout || defaultShout }, el);
      el.addEventListener('click', function (e) {
        e.stopPropagation();
        things.forEach(function (t) { t.el.classList.toggle('picked', t === thing); });
        shout(thing);
        if (hooks.onOpen) hooks.onOpen(lesson, drawing);
      });
    } else {
      ghost(lesson, spot.boxW, spot.boxH, flip);
      DA.el('i', { class: 'thing-badge', html: '<svg><use href="#i-crayon"/></svg>' }, el);
      el.addEventListener('click', function (e) {
        e.stopPropagation();
        if (hooks.onDraw) hooks.onDraw(lesson);
      });
    }
    return thing;
  }

  function frame(now) {
    loop = requestAnimationFrame(frame);
    var dt = Math.min(0.05, (now - lastFrame) / 1000);
    lastFrame = now;
    for (var i = 0; i < things.length; i++) {
      var t = things[i];
      if (!t.drawing || !t.range) continue;
      if (now > t.pausedUntil) t.phase += dt * t.speed;
      t.mover.style.transform = 'translateX(' + Math.sin(t.phase) * t.range + 'px)';
      t.flip.style.transform = 'scaleX(' + (Math.cos(t.phase) >= 0 ? 1 : -1) * t.facing + ')';
    }
  }

  function stop() {
    if (loop) cancelAnimationFrame(loop);
    loop = null;
  }

  /**
   * Show a place. opts.place picks one (default: the one last looked at).
   * opts.arrive is the id of a picture that has just been drawn: it gets a welcome.
   */
  function show(opts) {
    opts = opts || {};
    if (!stage) return;
    var arriving = opts.arrive && DA.getLesson(opts.arrive);
    var wanted = arriving ? placeOf(arriving) : opts.place || current || remembered();
    var place = PLACES.filter(function (p) { return p.id === wanted && lessonsIn(p.id).length; })[0] ||
      PLACES.filter(function (p) { return lessonsIn(p.id).length; })[0];
    if (!place) return;
    current = place.id;
    remember(current);
    closeCard();

    var latest = DA.store.latest();
    renderTabs(latest);
    stage.className = 'world-stage place-' + place.id;
    stage.innerHTML = place.land();
    things = layout(place, lessonsIn(place.id)).map(function (spot) { return build(spot, latest[spot.lesson.id] || null); });

    stop();
    lastFrame = performance.now();
    loop = requestAnimationFrame(frame);

    if (arriving) {
      var thing = things.filter(function (t) { return t.lesson === arriving && t.drawing; })[0];
      DA.confetti(stage);
      if (thing) {
        thing.el.classList.add('arriving', 'picked');
        setTimeout(function () { if (things.indexOf(thing) >= 0) shout(thing); }, 700);
        setTimeout(function () { if (things.indexOf(thing) >= 0 && hooks.onOpen) hooks.onOpen(thing.lesson, thing.drawing); }, 1500);
      }
    }
  }

  var resizeTimer = null;
  window.addEventListener('resize', function () {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () { if (loop && pane && pane.offsetParent !== null) show(); }, 200);
  });

  DA.world = {
    /** Connect the world to the page: the pane to draw in, and what taps should do. */
    init: function (paneEl, tabsEl, stageEl, callbacks) {
      pane = paneEl; tabs = tabsEl; stage = stageEl; hooks = callbacks || {};
      stage.addEventListener('click', closeCard); // a tap on the background puts the card away
    },
    show: show,
    stop: stop,
    placeOf: placeOf,
    places: PLACES,
  };
})();
