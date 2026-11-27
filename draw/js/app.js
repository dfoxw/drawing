/* App: the screens and the flow between them. */
(function () {
  'use strict';
  var DA = window.DrawApp;
  var $ = function (id) { return document.getElementById(id); };

  var PENCIL = { c: '#2b2b33', w: 6, f: 0 };
  var CRAYONS = ['#ff5a5f', '#ff9f1c', '#ffd60a', '#4caf50', '#4d96ff', '#b47aea', '#a0704a', '#ff8fc7'];
  var CRAYON_WIDTH = 24;
  // A step counts as drawn when most of its dots are covered overall, and a good part
  // of each of its lines. Steps with more than MANY little lines only need the overall amount.
  var TRACED_ALL = 0.8, TRACED_EACH = 0.5, MANY = 6;
  var REACH = 20;      // how close (in lesson units) a line must come to the guide
  DA.AUTO_NEXT_MS = 800; // pause after the finished line before the next step starts by itself

  // Nobody chosen yet? The home page asks who is playing.
  if (!DA.kid) { window.location.replace('../index.html'); return; }
  if (DA.kid.name) {
    $('kid-pill').textContent = (DA.kid.icon ? DA.kid.icon + ' ' : '') + DA.kid.name;
    if (DA.kid.grad) $('kid-pill').style.background = DA.kid.grad;
    $('kid-pill').hidden = false;
    $('btn-erase').textContent = 'Hold to erase ' + DA.kid.name + "'s stars and drawings";
  }

  var ink = new DA.Ink($('stage'), $('ink-fill'), $('ink-line'));
  var guide = new DA.StepView($('guide-svg'), 'trace');
  var ref = new DA.StepView($('ref-svg'), 'picture');

  var session = null;     // the lesson being drawn
  var autoNext = null;    // timer: move on by itself once a step has been drawn
  var liveScene = null;   // the running come-to-life scene
  var aliveFrom = 'home'; // where the scene's back button returns to

  /* ---- screens ---------------------------------------------------- */

  function show(name) {
    ['home', 'draw', 'alive', 'gallery'].forEach(function (id) { $(id).hidden = id !== name; });
    if (name !== 'alive' && liveScene) {
      liveScene.destroy();
      liveScene = null;
      $('scene-host').innerHTML = '';
    }
    if (name === 'draw') fitStage();
    if (name !== 'home') DA.world.stop();
  }

  function useIcon(useEl, id) { useEl.setAttribute('href', '#' + id); }

  function starRow(parent, earned, onPick, lessonId) {
    parent.innerHTML = '';
    for (var level = 1; level <= 3; level++) {
      var open = !lessonId || DA.store.isUnlocked(lessonId, level);
      var star = DA.el(onPick ? 'button' : 'span', {
        class: 'star' + (level <= earned ? ' earned' : '') + (open ? '' : ' locked'),
        html: '<svg><use href="#i-star"/></svg>',
      }, parent);
      if (onPick) {
        star.setAttribute('aria-label', 'Level ' + level + (open ? '' : ' (locked)'));
        star.addEventListener('click', onPick.bind(null, level, open, star));
      }
    }
  }

  /** A button that only fires after a press and hold, so a stray tap cannot trigger it. */
  function holdButton(button, ms, action, needsHold) {
    var timer = null;
    function cancel() {
      if (timer) { clearTimeout(timer); timer = null; }
      button.classList.remove('holding');
    }
    button.style.setProperty('--hold', ms + 'ms');
    button.addEventListener('pointerdown', function () {
      if (needsHold && !needsHold()) return;
      button.classList.add('holding');
      timer = setTimeout(function () { cancel(); action(); }, ms);
    });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (n) { button.addEventListener(n, cancel); });
    button.addEventListener('click', function () {
      if (needsHold && !needsHold()) action();
    });
    button.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  }

  /* ---- home -------------------------------------------------------- */

  /* The home screen has two views of the same pictures: the world (the default), and a plain list. */
  var view = 'world';
  try { if (localStorage.getItem('dc_draw_view') === 'list') view = 'list'; } catch (e) { /* default */ }
  function setView(v) {
    view = v;
    try { localStorage.setItem('dc_draw_view', v); } catch (e) { /* not remembered */ }
  }

  /** Draw the home screen. It must be on screen first, because the world measures itself. */
  function renderHome(opts) {
    var world = view === 'world';
    $('home').setAttribute('data-view', view);
    $('world').hidden = !world;
    $('lesson-list').hidden = world;
    $('thing-card').hidden = true;
    useIcon($('btn-view').querySelector('use'), world ? 'i-list' : 'i-world');
    $('btn-view').setAttribute('aria-label', world ? 'Show the list of pictures' : 'Show the world');
    if (world) DA.world.show(opts);
    else { DA.world.stop(); renderList(); }
  }

  /** A drawn picture was tapped in the world: offer its levels, another go, and colouring. */
  function openThingCard(lesson, drawing) {
    var done = DA.store.level(lesson.id);
    $('thing-title').textContent = lesson.title;
    starRow($('thing-stars'), done, function (level, open, star) {
      if (open) { startLesson(lesson, level); return; }
      star.classList.remove('nope');
      void star.offsetWidth;
      star.classList.add('nope');
    }, lesson.id);
    $('btn-thing-draw').onclick = function () { startLesson(lesson, Math.min(3, done + 1)); };
    $('btn-thing-color').onclick = function () { colorIt(lesson, drawing.strokes, drawing.id); };
    $('thing-card').hidden = false;
  }

  DA.world.init($('world'), $('place-tabs'), $('world-stage'), {
    onDraw: function (lesson) { startLesson(lesson, Math.min(3, DA.store.level(lesson.id) + 1)); },
    onOpen: openThingCard,
    onClose: function () { $('thing-card').hidden = true; },
  });

  function renderList() {
    var list = $('lesson-list');
    list.innerHTML = '';
    // Starter pictures come first with no heading, then each group under its own.
    var groups = [], byName = {};
    DA.lessons.forEach(function (l) {
      var name = l.group || (l.tricky ? 'Trickier' : '');
      if (!byName[name]) groups.push((byName[name] = { name: name, lessons: [] }));
      byName[name].lessons.push(l);
    });
    groups.sort(function (a, b) { return (a.name ? 1 : 0) - (b.name ? 1 : 0); });
    groups.forEach(function (g) {
      if (g.name) DA.el('h2', { class: 'group', text: g.name }, list);
      g.lessons.forEach(addCard);
    });

    function addCard(lesson) {
      var done = DA.store.level(lesson.id);
      var card = DA.el('div', { class: 'card' }, list);
      var main = DA.el('button', { class: 'card-main', 'aria-label': 'Draw: ' + lesson.title }, card);
      DA.lessonPicture(lesson, main);
      DA.el('span', { class: 'card-title', text: lesson.title }, main);
      main.addEventListener('click', function () {
        startLesson(lesson, Math.min(3, done + 1));
      });
      var stars = DA.el('div', { class: 'stars' }, card);
      starRow(stars, done, function (level, open, star) {
        if (open) { startLesson(lesson, level); return; }
        star.classList.remove('nope');
        void star.offsetWidth;
        star.classList.add('nope');
      }, lesson.id);
    }
  }

  function goHome(opts) {
    DA.voice.hush();
    clearTimeout(autoNext);
    session = null;
    show('home');
    renderHome(opts);
  }

  /* ---- drawing a lesson -------------------------------------------- */

  function startLesson(lesson, level) {
    DA.sound.unlock();
    DA.sound.tap();
    session = { lesson: lesson, level: level, step: 0, colouring: false, coverage: null, traced: false };
    $('draw').setAttribute('data-level', level);
    ink.clear();
    ink.enabled = true;

    var dots = $('dots');
    dots.innerHTML = '';
    for (var i = 0; i <= lesson.steps.length; i++) {
      DA.el('i', i === lesson.steps.length ? { class: 'dot-colour' } : {}, dots);
    }
    buildPalette();
    show('draw');

    var hint = level === 3 ? 'Look at the little picture.' : 'Trace the dots.';
    goStep(0, lesson.intro + ' ' + hint + ' ');
  }

  function goStep(index, before) {
    var lesson = session.lesson, steps = lesson.steps;
    clearTimeout(autoNext);
    session.step = index;
    session.colouring = index >= steps.length;
    session.traced = false;
    session.cheered = false;
    session.coverage = null;
    $('stage').classList.remove('traced');

    ref.show(lesson, index);
    if (session.colouring || session.level === 3) guide.clear();
    else {
      guide.show(lesson, index);
      session.coverage = new DA.Coverage(guide.samplePoints(8), REACH);
    }

    var text = session.colouring ? 'Now colour it in!' : steps[index].say;
    $('say-text').textContent = text;
    DA.voice.say((before || '') + text);

    $('palette').hidden = !session.colouring;
    $('draw').classList.toggle('colouring', session.colouring);
    if (session.colouring) pickColour(CRAYONS[4]);
    else ink.setTool(PENCIL);

    useIcon($('next-icon'), session.colouring ? 'i-check' : 'i-next');
    Array.prototype.forEach.call($('dots').children, function (dot, i) {
      dot.classList.toggle('done', i < index);
      dot.classList.toggle('now', i === index);
    });
    updateNext();
    playDemo(before ? 1800 : 500);
  }

  function playDemo(delay) {
    if (!session || session.colouring) return;
    (session.level === 3 ? ref : guide).playDemo(delay);
  }

  function stepHasInk() {
    return ink.strokes.some(function (s) { return s.s === session.step; });
  }

  function updateNext() {
    var ready = session.colouring || stepHasInk();
    $('btn-next').disabled = !ready;
    // With dots to trace the app moves on by itself, so Next is only a way to skip ahead.
    // With no dots, or when colouring, Next is the way forward, so it waves.
    $('btn-next').classList.toggle('go', ready && (session.level === 3 || session.colouring));
  }

  /** The step has been drawn and the finger is up: cheer, then start the next step by itself. */
  function stepDone() {
    if (!session.cheered) {
      session.cheered = true;
      $('stage').classList.add('traced'); // the dots fade away and his own line is left
      DA.sound.chime();
      sparkle();
    }
    var step = session.step;
    clearTimeout(autoNext);
    autoNext = setTimeout(function () {
      if (session && session.step === step && !session.colouring) goStep(step + 1);
    }, DA.AUTO_NEXT_MS);
  }

  function sparkle() {
    var box = $('sparkles');
    box.innerHTML = '';
    for (var i = 0; i < 10; i++) {
      var s = DA.el('i', { html: '<svg><use href="#i-star"/></svg>' }, box);
      var angle = (i / 10) * Math.PI * 2;
      s.style.setProperty('--dx', Math.cos(angle) * 42 + '%');
      s.style.setProperty('--dy', Math.sin(angle) * 42 + '%');
    }
    setTimeout(function () { box.innerHTML = ''; }, 1000);
  }

  ink.onStart = function (stroke) {
    DA.sound.unlock();
    stroke.s = session ? session.step : 0;
    if (session) session.strokeStart = true;
    guide.stopDemo();
    ref.stopDemo();
    clearTimeout(autoNext); // still drawing: wait until the finger is up again
  };

  ink.onPoint = function (x, y) {
    var cov = session && session.coverage;
    if (!cov || session.traced) return;
    cov.add(x, y, session.strokeStart);
    session.strokeStart = false;
    if (cov.complete(TRACED_ALL, TRACED_EACH, MANY)) session.traced = true;
  };

  ink.onEnd = function () {
    if (!session) return;
    updateNext();
    if (session.traced) stepDone();
  };

  function undo() {
    if (!session || !ink.undo()) return;
    DA.sound.tap();
    clearTimeout(autoNext);
    // Count the trace again from the lines that are left in this step.
    if (session.coverage) {
      var cov = (session.coverage = new DA.Coverage(guide.samplePoints(8), REACH));
      ink.strokes.forEach(function (s) {
        if (s.s !== session.step) return;
        for (var i = 0; i < s.p.length; i += 2) cov.add(s.p[i], s.p[i + 1], i === 0);
      });
      session.traced = cov.complete(TRACED_ALL, TRACED_EACH, MANY);
      if (!session.traced) { session.cheered = false; $('stage').classList.remove('traced'); }
    }
    updateNext();
  }

  function next() {
    if (!session || $('btn-next').disabled) return;
    DA.sound.pop();
    if (session.colouring) finish();
    else goStep(session.step + 1);
  }

  function sayAgain() {
    if (!session) return;
    DA.sound.unlock();
    DA.voice.say($('say-text').textContent);
    playDemo(300);
  }

  /* ---- colouring --------------------------------------------------- */

  function buildPalette() {
    var palette = $('palette');
    palette.innerHTML = '';
    CRAYONS.concat([PENCIL.c]).forEach(function (colour) {
      var b = DA.el('button', { class: 'swatch', 'data-colour': colour, 'aria-label': 'Colour' }, palette);
      b.style.background = colour;
      b.addEventListener('click', function () { DA.sound.tap(); pickColour(colour); });
    });
  }

  function pickColour(colour) {
    var pencil = colour === PENCIL.c;
    ink.setTool(pencil ? PENCIL : { c: colour, w: CRAYON_WIDTH, f: 1 });
    Array.prototype.forEach.call($('palette').children, function (b) {
      b.classList.toggle('picked', b.getAttribute('data-colour') === colour);
    });
  }

  /* ---- finishing: save it and bring it to life ---------------------- */

  function finish() {
    var lesson = session.lesson, level = session.level;
    var strokes = ink.strokes.slice();
    DA.store.finish(lesson.id, level);
    DA.store.addDrawing(lesson.id, level, strokes);
    session = null;
    if (window.DCSync) window.DCSync.soon();   // a finished drawing goes to the family's other devices
    // The drawing moves into its place in the world, to a welcome.
    setView('world');
    goHome({ arrive: lesson.id });
    DA.sound.fanfare();
    DA.voice.say(lesson.done || 'You did it!');
  }

  /**
   * Send a drawing to the coloring book. Its pencil lines become a page in
   * My Pictures there, and the coloring book opens on it.
   */
  function colorIt(lesson, strokes, drawingId) {
    DA.sound.pop();
    var name = (DA.kid.name ? DA.kid.name + "'s " : 'My ') + lesson.title;
    try {
      sessionStorage.setItem('dc_pending_page', JSON.stringify({
        key: 'custom_draw_' + drawingId,
        name: name,
        dataURL: DA.coloringPage(strokes),
      }));
    } catch (e) { return; } // no room to hand it over: stay here
    DA.voice.hush();
    window.location.href = '../index.html#color';
  }

  function openScene(lesson, strokes, level, from, drawingId) {
    aliveFrom = from;
    show('alive');
    $('btn-alive-color').onclick = function () { colorIt(lesson, strokes, drawingId); };
    starRow($('alive-stars'), level, null);
    $('btn-again').hidden = from !== 'home';
    $('btn-again').onclick = function () {
      startLesson(lesson, Math.min(3, level + 1));
    };
    liveScene = DA.playScene($('scene-host'), lesson, strokes, { confetti: from === 'home' });
  }

  /* ---- gallery ----------------------------------------------------- */

  var viewing = null, replayRun = 0;

  function renderGallery() {
    var list = $('gallery-list'), items = DA.store.gallery();
    list.innerHTML = '';
    $('gallery-empty').hidden = items.length > 0;
    items.forEach(function (item) {
      var card = DA.el('button', { class: 'card-main picture-card', 'aria-label': 'Open drawing' }, list);
      var canvas = DA.el('canvas', { width: 360, height: 360 }, card);
      DA.paintDrawing(canvas.getContext('2d'), item.strokes, 360, { background: '#fff' });
      card.addEventListener('click', function () { DA.sound.tap(); openViewer(item); });
    });
  }

  function openViewer(item) {
    viewing = item;
    $('viewer').hidden = false;
    $('btn-view-play').hidden = !DA.getLesson(item.lesson);
    paintViewer(Infinity);
  }

  function closeViewer() {
    replayRun++;
    viewing = null;
    $('viewer').hidden = true;
  }

  function paintViewer(limit) {
    var canvas = $('viewer-canvas');
    DA.paintDrawing(canvas.getContext('2d'), viewing.strokes, canvas.width, { background: '#fff', limit: limit });
  }

  /** Watch the drawing appear again, line by line. */
  function replay() {
    if (!viewing) return;
    var run = ++replayRun, total = DA.countPoints(viewing.strokes), start = null;
    var time = Math.min(9000, Math.max(2500, total * 6));
    function frame(now) {
      if (run !== replayRun || !viewing) return;
      if (start === null) start = now;
      var t = Math.min(1, (now - start) / time);
      paintViewer(Math.ceil(total * t));
      if (t < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  function savePicture() {
    if (!viewing) return;
    var canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1400;
    DA.paintDrawing(canvas.getContext('2d'), viewing.strokes, 1400, { background: '#fff' });
    var name = 'drawing-' + new Date(viewing.date).toISOString().slice(0, 10) + '.png';
    canvas.toBlob(function (blob) {
      if (!blob) return;
      var file = null;
      try { file = new File([blob], name, { type: 'image/png' }); } catch (e) { /* very old browser */ }
      var touchFirst = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
      // Tablets get the share sheet ("Save Image"); computers get a plain download.
      if (file && touchFirst && navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file] }).catch(function () { /* closed without saving */ });
        return;
      }
      var a = DA.el('a', { href: URL.createObjectURL(blob), download: name }, document.body);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
    }, 'image/png');
  }

  /* ---- sizing ------------------------------------------------------ */

  function fitStage() {
    if ($('draw').hidden) return;
    var wrap = $('stage-wrap');
    var size = Math.floor(Math.min(wrap.clientWidth, wrap.clientHeight));
    if (size <= 0) return;
    $('stage').style.width = $('stage').style.height = size + 'px';
    ink.resize();
  }
  window.addEventListener('resize', fitStage);
  window.addEventListener('orientationchange', function () { setTimeout(fitStage, 250); });

  /* ---- buttons ----------------------------------------------------- */

  $('btn-next').addEventListener('click', next);
  $('btn-undo').addEventListener('click', undo);
  $('btn-say').addEventListener('click', sayAgain);
  $('ref').addEventListener('click', sayAgain);
  // Leaving in the middle of a drawing throws it away, so it takes a press and hold.
  holdButton($('btn-leave'), 700, goHome, function () { return ink.strokes.length > 0; });

  $('btn-alive-home').addEventListener('click', function () {
    DA.sound.tap();
    if (aliveFrom === 'gallery') { renderGallery(); show('gallery'); } else goHome();
  });

  $('btn-gallery').addEventListener('click', function () {
    DA.sound.unlock(); DA.sound.tap();
    renderGallery();
    show('gallery');
  });
  $('btn-gallery-home').addEventListener('click', function () { DA.sound.tap(); goHome(); });

  $('btn-view-close').addEventListener('click', closeViewer);
  $('viewer').addEventListener('click', function (e) { if (e.target === $('viewer')) closeViewer(); });
  $('btn-view-replay').addEventListener('click', function () { DA.sound.tap(); replay(); });
  $('btn-view-save').addEventListener('click', savePicture);
  $('btn-view-play').addEventListener('click', function () {
    var item = viewing, lesson = item && DA.getLesson(item.lesson);
    if (!lesson) return;
    closeViewer();
    openScene(lesson, item.strokes, item.level, 'gallery', item.id);
  });
  $('btn-view-color').addEventListener('click', function () {
    var item = viewing;
    if (!item) return;
    colorIt(DA.getLesson(item.lesson) || { title: 'Drawing' }, item.strokes, item.id);
  });
  holdButton($('btn-view-delete'), 900, function () {
    if (!viewing) return;
    DA.store.removeDrawing(viewing.id);
    closeViewer();
    renderGallery();
  }, function () { return true; });

  $('btn-grownups').addEventListener('click', function () {
    $('opt-sound').checked = !DA.store.muted;
    $('opt-unlock').checked = DA.store.unlockAll;
    $('grownups').hidden = false;
  });
  function closeGrownups() { $('grownups').hidden = true; renderHome(); }
  $('btn-grownups-close').addEventListener('click', closeGrownups);
  $('grownups').addEventListener('click', function (e) { if (e.target === $('grownups')) closeGrownups(); });
  $('opt-sound').addEventListener('change', function (e) {
    DA.store.muted = !e.target.checked;
    if (DA.store.muted) DA.voice.hush();
  });
  $('opt-unlock').addEventListener('change', function (e) { DA.store.unlockAll = e.target.checked; });
  holdButton($('btn-erase'), 1500, function () {
    DA.store.eraseEverything();
    closeGrownups();
  }, function () { return true; });

  // Keep the whole page still: no pinch zoom, no double-tap zoom, no text selection menus.
  document.addEventListener('gesturestart', function (e) { e.preventDefault(); });
  document.addEventListener('dblclick', function (e) { e.preventDefault(); });

  /* ---- full screen --------------------------------------------------- */
  // The whole drawing app can fill the screen, with no browser bars to tap by mistake.
  // Moving between pages drops full screen, so the wish is remembered for this visit
  // and taken up again on the first tap after coming back.
  (function () {
    var KEY = 'dc_draw_fullscreen';
    var root = document.documentElement;
    var enter = root.requestFullscreen || root.webkitRequestFullscreen;
    var leave = document.exitFullscreen || document.webkitExitFullscreen;
    // Opened from a home screen icon it already fills the screen.
    var installed = window.matchMedia && window.matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches;
    var buttons = document.querySelectorAll('.btn-full');
    if (!enter || !leave || installed) return; // not possible here (iPhones, for one): keep the buttons hidden

    var leavingPage = false;
    function isFull() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }
    function wish(on) { try { if (on) sessionStorage.setItem(KEY, '1'); else sessionStorage.removeItem(KEY); } catch (e) { /* not remembered */ } }
    function wished() { try { return sessionStorage.getItem(KEY) === '1'; } catch (e) { return false; } }
    function go() {
      try { var asked = enter.call(root); if (asked && asked.catch) asked.catch(function () { /* the browser said no */ }); } catch (e) { /* same */ }
    }
    function refresh() {
      var full = isFull();
      Array.prototype.forEach.call(buttons, function (b) {
        b.hidden = false;
        b.setAttribute('aria-label', full ? 'Leave full screen' : 'Full screen');
        useIcon(b.querySelector('use'), full ? 'i-unfull' : 'i-full');
      });
      fitStage();
    }
    Array.prototype.forEach.call(buttons, function (b) {
      b.addEventListener('click', function () {
        DA.sound.tap();
        if (isFull()) { wish(false); try { leave.call(document); } catch (e) { /* already out */ } }
        else { wish(true); go(); }
      });
    });
    ['fullscreenchange', 'webkitfullscreenchange'].forEach(function (name) {
      document.addEventListener(name, function () {
        // Left with the Escape key or a swipe: that is a wish too. Leaving the page is not.
        if (!isFull() && !leavingPage) wish(false);
        refresh();
      });
    });
    window.addEventListener('pagehide', function () { leavingPage = true; });
    window.addEventListener('pageshow', function () { leavingPage = false; });
    // Browsers only allow full screen from a tap, so wait for the first one.
    function resume() {
      document.removeEventListener('pointerup', resume, true);
      if (wished() && !isFull()) go();
    }
    document.addEventListener('pointerup', resume, true);
    refresh();
  })();

  /* ---- family sync -------------------------------------------------- */
  // Stars and drawings from the family's other devices arrive through ../sync/sync.js.
  if (window.DCSync) {
    window.DCSync.onDrawWrite(function () { DA.store.reload(); });
    window.DCSync.onApplied(function () {
      if (session) return;                       // never redraw under a kid who is drawing
      if (!$('home').hidden) { if (view === 'list' || $('thing-card').hidden) renderHome(); }
      else if (!$('gallery').hidden && !viewing) renderGallery();
    });
    var syncLine = function (s) {
      var words = { ok: 'on', idle: 'on', syncing: 'syncing now', offline: 'on, waiting for internet', denied: 'on, but the password was not accepted', error: 'on, but the cloud could not be reached' }[s.mode];
      $('sync-line').hidden = !words;
      $('sync-line').textContent = 'Family sync is ' + words + '. It is set up on the Who\'s playing screen.';
    };
    window.DCSync.onStatus(syncLine);
    syncLine(window.DCSync.status());
    window.DCSync.start();
  }

  $('btn-view').addEventListener('click', function () {
    DA.sound.unlock(); DA.sound.tap();
    setView(view === 'world' ? 'list' : 'world');
    renderHome();
  });

  /* ---- start ------------------------------------------------------- */

  show('home');
  renderHome();

  // Offline use: once the page has loaded, hand the list of files it needed to the
  // service worker to keep. Nothing to maintain when lessons are added.
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('../sw.js').then(function () {
        return navigator.serviceWorker.ready;
      }).then(function (reg) {
        var files = performance.getEntriesByType('resource')
          .map(function (r) { return r.name; })
          .filter(function (url) { return url.indexOf(location.origin) === 0; });
        files.push(location.href.split('#')[0]);
        if (reg.active) reg.active.postMessage({ keep: files });
      }).catch(function () { /* offline use is a bonus */ });
    });
  }

  // For the automated tests.
  DA.debug = { ink: ink, session: function () { return session; }, traceRule: [TRACED_ALL, TRACED_EACH, MANY, REACH] };
})();
