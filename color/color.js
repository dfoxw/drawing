(function () {
  'use strict';

  // =======================================================================
  // 1. CONSTANTS & CONFIGURATION
  // =======================================================================
  var CANVAS_W = 960;
  var CANVAS_H = 600;
  var MISTAKE_DURATION_MS = 3000;
  var MISTAKE_FADE_MS = 650;
  var PENALTY_COOLDOWN_MS = 1200;
  var MAX_UNDO_STEPS = 20;
  var ZOOM_LEVELS = [1, 1.35, 1.75, 2.25, 2.75];

  var DEFAULT_PROFILES = [
    { id: 'logan',   name: 'Logan',   icon: '🦖', color: '#2563eb', grad: 'linear-gradient(145deg,#38bdf8,#2563eb)' },
    { id: 'keller',  name: 'Keller',  icon: '🚚', color: '#16a34a', grad: 'linear-gradient(145deg,#4ade80,#16a34a)' },
    { id: 'jameson', name: 'Jameson', icon: '🚒', color: '#ea580c', grad: 'linear-gradient(145deg,#fb923c,#dc2626)' }
  ];

  var PROFILE_ICONS = ['🦖', '🚀', '🚚', '🦈', '🚒', '🤖', '🦁', '⛵', '🐉', '⚽', '👑', '⭐'];
  var PROFILE_THEMES = [
    { color: '#2563eb', grad: 'linear-gradient(145deg,#38bdf8,#2563eb)' },
    { color: '#16a34a', grad: 'linear-gradient(145deg,#4ade80,#16a34a)' },
    { color: '#ea580c', grad: 'linear-gradient(145deg,#fb923c,#dc2626)' },
    { color: '#9333ea', grad: 'linear-gradient(145deg,#c084fc,#7c3aed)' },
    { color: '#db2777', grad: 'linear-gradient(145deg,#f472b6,#db2777)' },
    { color: '#d97706', grad: 'linear-gradient(145deg,#facc15,#d97706)' }
  ];

  var CRAYONS = [
    { name: 'Cherry Red',      hex: '#EF4444' },
    { name: 'Crimson',         hex: '#B91C1C' },
    { name: 'Coral',           hex: '#FB7185' },
    { name: 'Hot Pink',        hex: '#EC4899' },
    { name: 'Bubblegum',       hex: '#F9A8D4' },
    { name: 'Tangerine',       hex: '#F97316' },
    { name: 'Amber',           hex: '#F59E0B' },
    { name: 'Sunny Yellow',    hex: '#FACC15' },
    { name: 'Lemon',           hex: '#FEF08A' },
    { name: 'Lime',            hex: '#84CC16' },
    { name: 'Grass Green',     hex: '#22C55E' },
    { name: 'Forest Green',    hex: '#15803D' },
    { name: 'Mint',            hex: '#34D399' },
    { name: 'Teal',            hex: '#14B8A6' },
    { name: 'Sky Blue',        hex: '#38BDF8' },
    { name: 'Ocean Blue',      hex: '#2563EB' },
    { name: 'Navy',            hex: '#1E3A8A' },
    { name: 'Lavender',        hex: '#C084FC' },
    { name: 'Royal Purple',    hex: '#9333EA' },
    { name: 'Peach',           hex: '#FDBA74' },
    { name: 'Warm Tan',        hex: '#D6A77A' },
    { name: 'Chocolate Brown', hex: '#78350F' },
    { name: 'Slate Gray',      hex: '#64748B' },
    { name: 'Charcoal Black',  hex: '#1E293B' }
  ];

  var OOPS_PHRASES = ['Oops!', 'Watch the lines!', 'Stay inside!', 'Whoopsie!', 'Careful!'];
  var GRADE_RANK = { 'A+': 7, 'A': 6, 'A-': 5, 'B+': 4, 'B': 3, 'B-': 2, 'C': 1 };

  // =======================================================================
  // 2. INDEXEDDB PROMISE WRAPPER (PER-PROFILE ARTWORK & CUSTOM UPLOADS)
  // =======================================================================
  var DB = {
    db: null,
    mem: {},   // fallback when the browser blocks IndexedDB (saves last only until the tab closes)
    STORES: ['profiles', 'artworks', 'paints', 'customPages'],
    open: function () {
      var self = this;
      return new Promise(function (resolve) {
        if (!window.indexedDB) { resolve(null); return; }
        try {
          var req = indexedDB.open('TheColoringBookDB_v1', 2);
          req.onupgradeneeded = function (e) {
            var db = e.target.result;
            self.STORES.forEach(function (name) {
              if (!db.objectStoreNames.contains(name)) {
                db.createObjectStore(name, { keyPath: name === 'profiles' ? 'id' : 'key' });
              }
            });
          };
          req.onsuccess = function (e) { self.db = e.target.result; resolve(self.db); };
          req.onerror = function () { resolve(null); };
          req.onblocked = function () { resolve(null); };
        } catch (err) { resolve(null); }
      });
    },
    memStore: function (name) { return this.mem[name] || (this.mem[name] = {}); },
    getAll: function (storeName) {
      var self = this;
      return new Promise(function (resolve) {
        if (!self.db) { var m = self.memStore(storeName); resolve(Object.keys(m).map(function (k) { return m[k]; })); return; }
        try {
          var req = self.db.transaction(storeName, 'readonly').objectStore(storeName).getAll();
          req.onsuccess = function () { resolve(req.result || []); };
          req.onerror = function () { resolve([]); };
        } catch (e) { resolve([]); }
      });
    },
    get: function (storeName, key) {
      var self = this;
      return new Promise(function (resolve) {
        if (!self.db) { resolve(self.memStore(storeName)[key] || null); return; }
        try {
          var req = self.db.transaction(storeName, 'readonly').objectStore(storeName).get(key);
          req.onsuccess = function () { resolve(req.result || null); };
          req.onerror = function () { resolve(null); };
        } catch (e) { resolve(null); }
      });
    },
    put: function (storeName, obj) {
      var self = this;
      return new Promise(function (resolve) {
        if (!self.db) { self.memStore(storeName)[obj.id || obj.key] = obj; resolve(true); return; }
        try {
          var tx = self.db.transaction(storeName, 'readwrite');
          tx.objectStore(storeName).put(obj);
          tx.oncomplete = function () { resolve(true); };
          tx.onerror = function () { resolve(false); };
          tx.onabort = function () { resolve(false); };
        } catch (e) { resolve(false); }
      });
    },
    del: function (storeName, key) {
      var self = this;
      return new Promise(function (resolve) {
        if (!self.db) { delete self.memStore(storeName)[key]; resolve(true); return; }
        try {
          var tx = self.db.transaction(storeName, 'readwrite');
          tx.objectStore(storeName).delete(key);
          tx.oncomplete = function () { resolve(true); };
          tx.onerror = function () { resolve(false); };
        } catch (e) { resolve(false); }
      });
    }
  };

  // ---------- Family sync: every change made here is passed on to sync/sync.js ----------
  // (Changes that arrive from other devices are written by sync.js itself, so they are not echoed back.)
  var Sync = window.DCSync || null;
  (function () {
    var put = DB.put, del = DB.del;
    DB.put = function (storeName, obj) {
      if (Sync) Sync.noteStore(storeName, obj.id || obj.key, false);
      return put.call(DB, storeName, obj);
    };
    DB.del = function (storeName, key) {
      if (Sync) Sync.noteStore(storeName, key, true);
      return del.call(DB, storeName, key);
    };
  })();

  // =======================================================================
  // 3. WEB AUDIO SYNTHESIZER & WEB SPEECH VOICE GREETINGS
  // =======================================================================
  var AudioFX = {
    ctx: null,
    muted: false,
    getCtx: function () {
      if (this.muted) return null;
      if (!this.ctx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (AC) this.ctx = new AC();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(function () {});
      }
      return this.ctx;
    },
    playPop: function (freq) {
      try {
        var ctx = this.getCtx();
        if (!ctx) return;
        var now = ctx.currentTime;
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq || 520, now);
        osc.frequency.exponentialRampToValueAtTime((freq || 520) * 1.38, now + 0.07);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.11, now + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        osc.connect(gain); gain.connect(ctx.destination);
        osc.start(now); osc.stop(now + 0.1);
      } catch (e) {}
    },
    playChime: function () {
      try {
        var ctx = this.getCtx();
        if (!ctx) return;
        var now = ctx.currentTime;
        [523.25, 659.25, 783.99].forEach(function (f, i) {
          var osc = ctx.createOscillator();
          var gain = ctx.createGain();
          var t = now + i * 0.08;
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(f, t);
          gain.gain.setValueAtTime(0.001, t);
          gain.gain.linearRampToValueAtTime(0.14, t + 0.015);
          gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
          osc.connect(gain); gain.connect(ctx.destination);
          osc.start(t); osc.stop(t + 0.27);
        });
      } catch (e) {}
    },
    playBoing: function () {
      try {
        var ctx = this.getCtx();
        if (!ctx) return;
        var now = ctx.currentTime;
        var osc = ctx.createOscillator();
        var filter = ctx.createBiquadFilter();
        var gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(300, now);
        osc.frequency.exponentialRampToValueAtTime(145, now + 0.13);
        osc.frequency.exponentialRampToValueAtTime(210, now + 0.22);
        osc.frequency.exponentialRampToValueAtTime(125, now + 0.34);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(820, now);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.15, now + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
        osc.connect(filter); filter.connect(gain); gain.connect(ctx.destination);
        osc.start(now); osc.stop(now + 0.38);
      } catch (e) {}
    },
    playFanfare: function () {
      try {
        var ctx = this.getCtx();
        if (!ctx) return;
        var now = ctx.currentTime;
        var notes = [523.25, 659.25, 783.99, 1046.5];
        var offs = [0, 0.11, 0.22, 0.34];
        var lens = [0.16, 0.16, 0.18, 0.54];
        for (var i = 0; i < notes.length; i++) {
          var osc = ctx.createOscillator();
          var gain = ctx.createGain();
          var t = now + offs[i];
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(notes[i], t);
          gain.gain.setValueAtTime(0.001, t);
          gain.gain.linearRampToValueAtTime(0.18, t + 0.02);
          gain.gain.exponentialRampToValueAtTime(0.001, t + lens[i]);
          osc.connect(gain); gain.connect(ctx.destination);
          osc.start(t); osc.stop(t + lens[i] + 0.02);
        }
      } catch (e) {}
    },
    speak: function (text) {
      if (this.muted || !('speechSynthesis' in window)) return;
      try {
        var synth = window.speechSynthesis;
        if (synth.speaking || synth.pending) synth.cancel();
        if (synth.paused) synth.resume();
        var utter = new SpeechSynthesisUtterance(text);
        utter.lang = 'en-US';
        utter.rate = 0.95;
        utter.pitch = 1.15;
        utter.volume = 1.0;
        this.lastUtterance = utter;
        synth.speak(utter);
      } catch (e) {}
    }
  };

  // =======================================================================
  // 4. COMPACT VECTOR PRIMITIVE ENGINE (800x560 ARTBOARD -> 960x600 CANVAS)
  // =======================================================================
  function traceShape(ctx, cmd) {
    var t = cmd[0];
    if (t === 'rr') {
      var x = cmd[1], y = cmd[2], w = cmd[3], h = cmd[4], r = Math.min(cmd[5] || 12, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r); ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r); ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    } else if (t === 'c') {
      ctx.beginPath(); ctx.arc(cmd[1], cmd[2], cmd[3], 0, Math.PI * 2); ctx.closePath();
    } else if (t === 'e') {
      ctx.beginPath(); ctx.ellipse(cmd[1], cmd[2], cmd[3], cmd[4], cmd[5] || 0, 0, Math.PI * 2); ctx.closePath();
    } else if (t === 'p') {
      ctx.beginPath();
      ctx.moveTo(cmd[1], cmd[2]);
      for (var i = 3; i < cmd.length; i += 2) ctx.lineTo(cmd[i], cmd[i + 1]);
      ctx.closePath();
    } else if (t === 's') {
      var cx = cmd[1], cy = cmd[2], or = cmd[3], ir = cmd[4], rot = cmd[5] !== undefined ? cmd[5] : -Math.PI / 2;
      ctx.beginPath();
      for (var k = 0; k < 10; k++) {
        var rad = k % 2 === 0 ? or : ir;
        var a = rot + (k * Math.PI) / 5;
        if (k === 0) ctx.moveTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
        else ctx.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
      }
      ctx.closePath();
    } else if (t === 'cl') {
      var x0 = cmd[1], y0 = cmd[2], s = cmd[3] || 1;
      ctx.beginPath();
      ctx.moveTo(x0 - 45 * s, y0 + 20 * s);
      ctx.quadraticCurveTo(x0 - 75 * s, y0 + 20 * s, x0 - 75 * s, y0 - 4 * s);
      ctx.quadraticCurveTo(x0 - 75 * s, y0 - 28 * s, x0 - 42 * s, y0 - 28 * s);
      ctx.quadraticCurveTo(x0 - 28 * s, y0 - 56 * s, x0 + 8 * s, y0 - 54 * s);
      ctx.quadraticCurveTo(x0 + 44 * s, y0 - 52 * s, x0 + 52 * s, y0 - 24 * s);
      ctx.quadraticCurveTo(x0 + 80 * s, y0 - 24 * s, x0 + 80 * s, y0);
      ctx.quadraticCurveTo(x0 + 80 * s, y0 + 20 * s, x0 + 50 * s, y0 + 20 * s);
      ctx.closePath();
    } else if (t === 'a') {
      // Closed arc (dome or bowl): ['a', cx, cy, r, a1, a2]
      ctx.beginPath(); ctx.arc(cmd[1], cmd[2], cmd[3], cmd[4], cmd[5]); ctx.closePath();
    } else if (t === 'sc') {
      // Scalloped circle (mane, flower, explosion): ['sc', cx, cy, rOut, rIn, lobes]
      var sx = cmd[1], sy = cmd[2], r1 = cmd[3], r2 = cmd[4], n = (cmd[5] || 12) * 2;
      ctx.beginPath();
      for (var m = 0; m < n; m++) {
        var ang = (m * Math.PI * 2) / n;
        var rr = m % 2 === 0 ? r1 : r2;
        if (m === 0) ctx.moveTo(sx + Math.cos(ang) * rr, sy + Math.sin(ang) * rr);
        else ctx.lineTo(sx + Math.cos(ang) * rr, sy + Math.sin(ang) * rr);
      }
      ctx.closePath();
    } else if (t === 'w') {
      // Wavy ocean/ground strip across bottom: ['w', yBase, amp]
      var yb = cmd[1] || 458, amp = cmd[2] || 28;
      ctx.beginPath();
      ctx.moveTo(46, yb);
      for (var wx = 46; wx < 754; wx += 118) {
        ctx.quadraticCurveTo(wx + 59, yb - amp, wx + 118, yb);
      }
      ctx.lineTo(754, 536); ctx.lineTo(46, 536); ctx.closePath();
    } else if (t === 'ar') {
      // Archway (rainbow band or castle gate): ['ar', cx, cy, rOuter, rInner]
      ctx.beginPath();
      ctx.arc(cmd[1], cmd[2], cmd[3], Math.PI, 0, false);
      ctx.arc(cmd[1], cmd[2], cmd[4], 0, Math.PI, true);
      ctx.closePath();
    }
  }

  function drawDetail(ctx, d) {
    var t = d[0];
    if (t === 'eye') {
      var r = d[3] || 9;
      ctx.fillStyle = '#111827';
      ctx.beginPath(); ctx.arc(d[1], d[2], r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath(); ctx.arc(d[1] - r * 0.32, d[2] - r * 0.32, r * 0.34, 0, Math.PI * 2); ctx.fill();
    } else if (t === 'smile') {
      ctx.beginPath(); ctx.arc(d[1], d[2], d[3] || 18, 0.2, Math.PI - 0.2); ctx.stroke();
    } else if (t === 'line') {
      ctx.beginPath(); ctx.moveTo(d[1], d[2]); ctx.lineTo(d[3], d[4]); ctx.stroke();
    } else if (t === 'rays') {
      var n = d[5] || 10;
      for (var i = 0; i < n; i++) {
        var a = (i * Math.PI * 2) / n;
        ctx.beginPath();
        ctx.moveTo(d[1] + Math.cos(a) * d[3], d[2] + Math.sin(a) * d[3]);
        ctx.lineTo(d[1] + Math.cos(a) * d[4], d[2] + Math.sin(a) * d[4]);
        ctx.stroke();
      }
    } else if (t === 'arc') {
      ctx.beginPath(); ctx.arc(d[1], d[2], d[3], d[4], d[5]); ctx.stroke();
    } else if (t === 'dot') {
      ctx.fillStyle = '#111827';
      ctx.beginPath(); ctx.arc(d[1], d[2], d[3] || 5, 0, Math.PI * 2); ctx.fill();
    }
  }

  // =======================================================================
  // 5. PRELOADED VECTOR COLORING PAGES (80 HAND-DRAWN + 320 GENERATED = 400)
  // =======================================================================
  var CATEGORIES = [
    { id: 'trucks',    name: 'Trucks & Cars',      icon: '🚚' },
    { id: 'airsea',    name: 'Air & Sea',          icon: '⛵' },
    { id: 'dinos',     name: 'Dinosaurs',          icon: '🦖' },
    { id: 'animals',   name: 'Animals',            icon: '🦁' },
    { id: 'oceanbugs', name: 'Ocean & Bugs',       icon: '🦈' },
    { id: 'space',     name: 'Space & Robots',     icon: '🚀' },
    { id: 'monsters',  name: 'Silly Monsters',     icon: '👾' },
    { id: 'adventure', name: 'Adventure',          icon: '🏰' },
    { id: 'sportsfun', name: 'Sports & Treats',    icon: '⚽' },
    { id: 'abc',       name: 'ABC & 123',          icon: '🔤' },
    { id: 'patterns',  name: 'Flowers & Patterns', icon: '🌼' }
  ];

  function P(id, cat, name, icon, shapes, details) {
    return { id: id, cat: cat, name: name, icon: icon, shapes: shapes, details: details || [] };
  }

  var PAGES = [
    // ==================== 1. TRUCKS & CARS (10) ====================
    P('monster_truck', 'trucks', 'Monster Truck', '🚚', [
      ['rr', 46, 482, 708, 52, 18], ['rr', 216, 338, 366, 56, 12],
      ['rr', 288, 94, 28, 138, 10],
      ['p', 112,226, 318,226, 344,114, 524,114, 574,220, 680,232, 680,346, 112,346],
      ['p', 358,136, 510,136, 544,216, 344,216],
      ['rr', 84, 294, 44, 52, 12], ['rr', 662, 294, 50, 52, 12], ['rr', 646, 244, 36, 34, 9],
      ['s', 410, 286, 42, 19],
      ['c', 228, 404, 100], ['c', 228, 404, 52], ['c', 228, 404, 20],
      ['c', 574, 404, 100], ['c', 574, 404, 52], ['c', 574, 404, 20]
    ], [['rays', 228, 404, 84, 100, 12], ['rays', 574, 404, 84, 100, 12]]),

    P('fire_truck', 'trucks', 'Fire Truck', '🚒', [
      ['rr', 46, 484, 708, 48, 16],
      ['a', 602, 174, 26, Math.PI, 0],
      ['p', 118,204, 492,94, 506,136, 132,246],
      ['p', 86,230, 500,230, 500,174, 668,174, 712,268, 712,418, 86,418],
      ['p', 530,198, 646,198, 676,278, 530,278],
      ['rr', 124, 262, 172, 106, 14], ['c', 396, 314, 54], ['c', 396, 314, 22],
      ['rr', 686, 362, 44, 56, 12], ['rr', 66, 362, 38, 56, 12], ['rr', 672, 304, 40, 36, 10],
      ['c', 214, 428, 70], ['c', 214, 428, 34], ['c', 586, 428, 70], ['c', 586, 428, 34]
    ], [['line', 142, 290, 278, 290], ['line', 142, 316, 278, 316], ['line', 142, 342, 278, 342], ['line', 200, 180, 212, 220], ['line', 300, 152, 312, 192], ['line', 400, 122, 412, 162]]),

    P('excavator', 'trucks', 'Excavator', '🚜', [
      ['a', 615, 514, 132, Math.PI, 0],
      ['p', 356,286, 498,88, 544,122, 404,324],
      ['p', 504,102, 556,100, 626,276, 576,290],
      ['p', 566,278, 682,268, 696,348, 648,392, 540,392, 556,350],
      ['rr', 96, 242, 128, 120, 18],
      ['p', 212,152, 366,152, 404,362, 212,362],
      ['p', 238,178, 348,178, 368,280, 238,280],
      ['rr', 182, 362, 166, 34, 10], ['rr', 84, 394, 356, 118, 59], ['rr', 118, 422, 288, 62, 31],
      ['c', 154, 453, 24], ['c', 262, 453, 24], ['c', 370, 453, 24]
    ], [['dot', 518, 116, 10], ['dot', 596, 276, 10]]),

    P('race_car', 'trucks', 'Race Car', '🏎️', [
      ['rr', 40, 458, 720, 58, 18],
      ['p', 104,212, 176,212, 190,294, 126,294], ['rr', 74, 192, 118, 36, 12],
      ['c', 380, 232, 54],
      ['p', 102,310, 290,270, 468,270, 710,330, 724,412, 98,412],
      ['p', 174,342, 588,342, 612,378, 164,378],
      ['rr', 342, 206, 68, 34, 14], ['c', 514, 344, 38], ['rr', 682, 366, 56, 46, 14],
      ['c', 218, 412, 74], ['c', 218, 412, 38], ['c', 594, 412, 74], ['c', 594, 412, 38]
    ], [['line', 514, 322, 514, 366], ['line', 140, 488, 220, 488], ['line', 340, 488, 420, 488], ['line', 540, 488, 620, 488]]),

    P('police_car', 'trucks', 'Police Car', '🚓', [
      ['rr', 42, 468, 716, 52, 18],
      ['rr', 328, 134, 72, 44, 14], ['rr', 400, 134, 72, 44, 14],
      ['p', 96,280, 222,268, 286,178, 506,178, 582,268, 712,290, 712,412, 96,412],
      ['p', 296,198, 392,198, 392,270, 248,270], ['p', 414,198, 496,198, 554,270, 414,270],
      ['rr', 274, 286, 252, 118, 14], ['s', 400, 344, 42, 19],
      ['rr', 668, 306, 44, 38, 10], ['rr', 96, 306, 36, 38, 10],
      ['c', 214, 418, 68], ['c', 214, 418, 34], ['c', 588, 418, 68], ['c', 588, 418, 34]
    ], [['line', 350, 116, 330, 96], ['line', 400, 112, 400, 88], ['line', 450, 116, 470, 96]]),

    P('steam_train', 'trucks', 'Steam Train', '🚂', [
      ['c', 576, 126, 34], ['c', 504, 96, 42], ['c', 418, 86, 36],
      ['rr', 44, 478, 712, 46, 14],
      ['p', 566,166, 646,166, 628,256, 584,256], ['rr', 454, 198, 72, 58, 22],
      ['rr', 134, 136, 224, 38, 14], ['rr', 152, 174, 188, 232, 12], ['rr', 184, 206, 124, 98, 16],
      ['rr', 340, 246, 302, 160, 20], ['rr', 642, 266, 34, 120, 14],
      ['p', 642,370, 740,446, 642,446], ['rr', 134, 404, 520, 38, 10],
      ['c', 238, 428, 72], ['c', 238, 428, 34], ['c', 420, 442, 58], ['c', 420, 442, 26],
      ['c', 558, 442, 58], ['c', 558, 442, 26]
    ], [['line', 238, 428, 558, 442]]),

    P('dump_truck', 'trucks', 'Dump Truck', '🚛', [
      ['rr', 46, 478, 708, 50, 16],
      ['a', 260, 180, 110, Math.PI, 0],
      ['p', 84,174, 440,174, 440,350, 124,350],
      ['rr', 452, 180, 228, 210, 22], ['p', 482,204, 620,204, 654,284, 482,284],
      ['rr', 100, 350, 594, 58, 14], ['rr', 666, 326, 46, 48, 10],
      ['c', 216, 424, 74], ['c', 216, 424, 36], ['c', 566, 424, 74], ['c', 566, 424, 36]
    ], [['line', 180, 194, 198, 330], ['line', 280, 194, 290, 330], ['line', 370, 194, 376, 330]]),

    P('cement_mixer', 'trucks', 'Cement Mixer', '🚚', [
      ['rr', 46, 478, 708, 50, 16],
      ['p', 72,290, 152,248, 164,312, 82,340],
      ['e', 304, 248, 164, 106, -0.22],
      ['rr', 474, 182, 214, 214, 22], ['p', 504,206, 636,206, 666,288, 504,288],
      ['rr', 110, 354, 586, 54, 14], ['rr', 668, 328, 44, 44, 10],
      ['c', 220, 424, 72], ['c', 220, 424, 36], ['c', 572, 424, 72], ['c', 572, 424, 36]
    ], [['line', 206, 184, 270, 344], ['line', 298, 154, 364, 314], ['line', 384, 156, 434, 274]]),

    P('tractor', 'trucks', 'Farm Tractor', '🚜', [
      ['rr', 46, 480, 708, 48, 16],
      ['rr', 540, 118, 28, 128, 10],
      ['rr', 194, 116, 218, 32, 12], ['rr', 212, 148, 182, 164, 14], ['rr', 238, 172, 130, 112, 12],
      ['rr', 394, 226, 250, 136, 22], ['rr', 176, 312, 472, 80, 18],
      ['c', 260, 384, 114], ['c', 260, 384, 58], ['c', 260, 384, 22],
      ['c', 586, 426, 68], ['c', 586, 426, 34]
    ], [['rays', 260, 384, 96, 114, 12], ['line', 440, 258, 606, 258], ['line', 440, 284, 606, 284]]),

    P('school_bus', 'trucks', 'School Bus', '🚌', [
      ['rr', 44, 476, 712, 50, 16],
      ['p', 84,158, 566,158, 600,248, 694,264, 712,324, 712,414, 84,414],
      ['rr', 114, 188, 92, 84, 12], ['rr', 224, 188, 92, 84, 12],
      ['rr', 334, 188, 92, 84, 12], ['rr', 444, 188, 92, 84, 12],
      ['rr', 84, 294, 628, 34, 6], ['rr', 666, 336, 46, 34, 8],
      ['c', 214, 424, 68], ['c', 214, 424, 34], ['c', 576, 424, 68], ['c', 576, 424, 34]
    ], [['line', 556, 274, 556, 412]]),

    // ==================== 2. AIR & SEA (10) ====================
    P('sailboat', 'airsea', 'Sailboat & Sun', '⛵', [
      ['c', 142, 118, 54], ['cl', 622, 116, 1.0],
      ['rr', 412, 74, 20, 276, 8], ['p', 432,76, 516,98, 432,120],
      ['p', 412,128, 224,326, 412,326], ['p', 432,116, 618,326, 432,326],
      ['rr', 318, 326, 186, 52, 14], ['c', 410, 352, 17],
      ['p', 180,368, 632,368, 560,460, 250,460], ['w', 456, 28]
    ], [['rays', 142, 118, 66, 86, 10], ['eye', 124, 108, 5], ['eye', 160, 108, 5], ['smile', 142, 122, 18]]),

    P('pirate_ship', 'airsea', 'Pirate Ship', '🏴‍☠️', [
      ['cl', 152, 104, 0.85], ['c', 668, 102, 46],
      ['rr', 386, 56, 24, 294, 8], ['p', 410,58, 534,82, 516,118, 410,118],
      ['rr', 354, 122, 88, 34, 10], ['rr', 252, 162, 294, 160, 28],
      ['rr', 154, 296, 124, 62, 12], ['p', 138,346, 662,346, 566,466, 232,466],
      ['c', 296, 404, 24], ['c', 398, 404, 24], ['c', 500, 404, 24], ['w', 458, 28]
    ], [['eye', 388, 228, 6], ['eye', 410, 228, 6], ['line', 364, 266, 432, 290], ['line', 432, 266, 364, 290]]),

    P('helicopter', 'airsea', 'Helicopter', '🚁', [
      ['cl', 138, 128, 0.85], ['cl', 668, 118, 0.8],
      ['rr', 152, 108, 488, 28, 14], ['rr', 378, 136, 36, 56, 10],
      ['p', 470,260, 678,232, 678,276, 470,326], ['p', 648,174, 712,174, 692,278, 652,278],
      ['c', 686, 224, 34], ['rr', 224, 424, 36, 46, 8], ['rr', 412, 424, 36, 46, 8],
      ['rr', 150, 462, 366, 28, 14], ['e', 340, 304, 178, 122],
      ['a', 334, 310, 140, Math.PI, Math.PI * 1.5], ['rr', 358, 222, 108, 88, 18],
      ['rr', 198, 336, 280, 36, 14]
    ], [['line', 686, 190, 686, 258], ['line', 652, 224, 720, 224]]),

    P('airplane', 'airsea', 'Jumbo Airplane', '✈️', [
      ['cl', 162, 114, 0.9], ['cl', 642, 458, 0.95],
      ['p', 110,210, 174,106, 254,106, 226,236],
      ['p', 310,200, 466,108, 534,126, 434,244],
      ['e', 412, 274, 290, 76],
      ['p', 540,224, 636,240, 646,274, 540,274],
      ['p', 320,304, 478,430, 404,444, 254,322],
      ['c', 260, 266, 22], ['c', 332, 266, 22], ['c', 404, 266, 22], ['c', 476, 266, 22]
    ], []),

    P('submarine', 'airsea', 'Yellow Submarine', '🤿', [
      ['c', 130, 130, 28], ['c', 180, 88, 20], ['c', 680, 120, 26],
      ['rr', 392, 82, 24, 90, 8], ['rr', 392, 82, 70, 26, 10],
      ['rr', 314, 152, 172, 92, 24],
      ['p', 120,280, 74,230, 74,390, 120,340],
      ['e', 412, 310, 268, 108],
      ['c', 260, 310, 42], ['c', 396, 310, 42], ['c', 532, 310, 42],
      ['w', 464, 24]
    ], [['line', 148, 310, 210, 310]]),

    P('speedboat', 'airsea', 'Speedboat', '🚤', [
      ['c', 656, 112, 50], ['cl', 176, 114, 0.9],
      ['p', 284,264, 420,176, 514,264],
      ['rr', 92, 284, 72, 116, 16],
      ['p', 148,274, 694,274, 610,418, 148,418],
      ['p', 160,334, 650,334, 630,368, 160,368],
      ['w', 442, 30]
    ], [['rays', 656, 112, 62, 82, 10]]),

    P('hot_air_balloon', 'airsea', 'Hot Air Balloon', '🎈', [
      ['cl', 144, 150, 0.9], ['cl', 660, 210, 0.85],
      ['c', 400, 216, 156], ['e', 400, 216, 98, 154], ['e', 400, 216, 42, 154],
      ['rr', 352, 360, 96, 28, 10], ['rr', 344, 434, 112, 84, 16]
    ], [['line', 364, 388, 356, 434], ['line', 436, 388, 444, 434], ['line', 348, 464, 452, 464], ['line', 348, 490, 452, 490]]),

    P('tugboat', 'airsea', 'Tugboat', '⛴️', [
      ['c', 360, 82, 30], ['c', 426, 66, 36],
      ['rr', 324, 128, 68, 112, 14], ['rr', 324, 156, 68, 26, 4],
      ['rr', 238, 224, 240, 116, 18], ['rr', 268, 248, 76, 60, 12], ['rr', 370, 248, 76, 60, 12],
      ['p', 112,334, 688,334, 622,456, 178,456],
      ['c', 274, 396, 26], ['c', 400, 396, 26], ['c', 526, 396, 26], ['w', 456, 26]
    ], []),

    P('fighter_jet', 'airsea', 'Fighter Jet', '🛩️', [
      ['cl', 150, 444, 0.85], ['cl', 654, 114, 0.85],
      ['p', 110,224, 170,104, 260,224],
      ['p', 274,234, 424,90, 502,90, 454,244],
      ['p', 274,322, 424,468, 502,468, 454,312],
      ['p', 100,248, 550,226, 728,278, 550,330, 100,308],
      ['e', 488, 262, 76, 28], ['p', 60,254, 104,254, 104,302, 60,302],
      ['s', 340, 278, 28, 12]
    ], []),

    P('seaplane', 'airsea', 'Seaplane', '🛩️', [
      ['c', 120, 104, 46], ['cl', 640, 108, 0.9],
      ['p', 126,184, 180,100, 234,184],
      ['rr', 276, 132, 244, 46, 18],
      ['e', 406, 246, 250, 74], ['p', 480,196, 588,216, 588,256, 480,256],
      ['rr', 650, 184, 24, 124, 10],
      ['rr', 240, 392, 340, 56, 26], ['w', 452, 26]
    ], [['line', 320, 316, 300, 392], ['line', 490, 316, 510, 392]]),

    // ==================== 3. DINOSAURS (10) ====================
    P('trex', 'dinos', 'T-Rex Dino', '🦖', [
      ['cl', 622, 98, 0.95], ['p', 504,466, 594,168, 666,168, 752,466],
      ['w', 468, 18],
      ['p', 316,184, 368,162, 364,212], ['p', 362,226, 414,204, 408,258], ['p', 408,278, 458,254, 452,310],
      ['rr', 254, 388, 66, 106, 24],
      ['p', 220,186, 326,178, 466,320, 622,334, 520,414, 394,414, 394,498, 322,498, 322,398, 220,360],
      ['rr', 98, 62, 240, 138, 48], ['rr', 150, 256, 74, 36, 18],
      ['e', 256, 310, 40, 76, -0.2], ['c', 348, 286, 26], ['c', 412, 348, 22]
    ], [['eye', 214, 108, 10], ['line', 102, 160, 206, 160], ['dot', 132, 106, 4]]),

    P('stegosaurus', 'dinos', 'Stegosaurus', '🦕', [
      ['w', 468, 18],
      ['p', 210,204, 248,126, 294,186], ['p', 292,182, 346,102, 400,174],
      ['p', 398,174, 458,108, 504,188], ['p', 502,190, 560,140, 586,220],
      ['rr', 226, 378, 68, 114, 24], ['rr', 456, 378, 68, 114, 24],
      ['p', 540,300, 720,366, 540,384], ['e', 384, 304, 186, 116],
      ['e', 142, 336, 74, 52], ['c', 330, 290, 26], ['c', 430, 320, 24]
    ], [['eye', 124, 322, 8], ['smile', 120, 344, 16]]),

    P('triceratops', 'dinos', 'Triceratops', '🦕', [
      ['w', 468, 18],
      ['p', 120,256, 72,192, 152,226], ['p', 166,204, 118,120, 206,176],
      ['sc', 274, 214, 108, 90, 9],
      ['rr', 276, 384, 68, 108, 22], ['rr', 494, 384, 68, 108, 22],
      ['p', 580,310, 726,374, 580,384], ['e', 428, 320, 174, 106],
      ['e', 186, 276, 86, 62], ['c', 420, 306, 28], ['c', 504, 334, 22]
    ], [['eye', 176, 262, 9], ['smile', 160, 290, 18]]),

    P('brontosaurus', 'dinos', 'Brontosaurus', '🦕', [
      ['cl', 610, 104, 0.9], ['w', 468, 18],
      ['rr', 260, 388, 68, 108, 22], ['rr', 474, 388, 68, 108, 22],
      ['p', 540,320, 738,412, 540,404], ['e', 408, 346, 168, 96],
      ['p', 252,324, 176,120, 240,120, 326,288],
      ['e', 186, 116, 66, 44], ['c', 370, 336, 28], ['c', 454, 360, 24]
    ], [['eye', 166, 106, 8], ['smile', 164, 124, 16]]),

    P('pterodactyl', 'dinos', 'Pterodactyl', '🦅', [
      ['c', 132, 106, 46], ['cl', 650, 446, 0.9],
      ['p', 370,224, 110,126, 226,298, 376,288],
      ['p', 430,224, 690,126, 574,298, 424,288],
      ['e', 400, 286, 64, 82],
      ['p', 356,214, 480,152, 412,240], ['p', 352,226, 228,200, 356,262]
    ], [['eye', 376, 224, 8], ['rays', 132, 106, 56, 74, 8]]),

    P('ankylosaurus', 'dinos', 'Ankylosaurus', '🦕', [
      ['w', 468, 18],
      ['p', 536,340, 676,340, 676,374, 536,374], ['c', 694, 356, 42],
      ['rr', 238, 392, 66, 98, 20], ['rr', 452, 392, 66, 98, 20],
      ['a', 376, 396, 186, Math.PI, 0],
      ['p', 228,256, 256,198, 294,242], ['p', 330,214, 376,158, 422,214], ['p', 458,242, 498,198, 524,256],
      ['e', 146, 356, 68, 48], ['c', 376, 316, 34]
    ], [['eye', 128, 344, 8], ['smile', 126, 364, 14]]),

    P('spinosaurus', 'dinos', 'Spinosaurus', '🦖', [
      ['w', 468, 18],
      ['a', 386, 276, 152, Math.PI, 0],
      ['rr', 260, 384, 66, 108, 22], ['rr', 446, 384, 66, 108, 22],
      ['p', 520,310, 728,370, 520,390], ['e', 386, 336, 162, 86],
      ['p', 240,290, 184,186, 254,196, 296,296], ['rr', 94, 146, 174, 72, 28]
    ], [['eye', 194, 172, 8], ['line', 310, 148, 310, 272], ['line', 386, 126, 386, 272], ['line', 462, 148, 462, 272]]),

    P('baby_dino_egg', 'dinos', 'Baby Dino in Egg', '🥚', [
      ['c', 400, 170, 78], ['e', 312, 236, 36, 24, -0.4], ['e', 488, 236, 36, 24, 0.4],
      ['p', 248,300, 298,256, 348,300, 400,254, 452,300, 502,256, 552,300, 530,456, 400,516, 270,456],
      ['c', 340, 380, 28], ['c', 460, 396, 32], ['c', 400, 458, 22]
    ], [['eye', 370, 156, 10], ['eye', 430, 156, 10], ['smile', 400, 182, 22]]),

    P('volcano', 'dinos', 'Volcano Eruption', '🌋', [
      ['cl', 396, 86, 1.15], ['cl', 214, 134, 0.7], ['cl', 586, 134, 0.7],
      ['p', 120,494, 320,174, 480,174, 680,494],
      ['p', 316,174, 484,174, 520,274, 454,242, 412,324, 366,246, 284,280],
      ['w', 474, 20], ['c', 290, 126, 18], ['c', 512, 118, 20]
    ], []),

    P('dino_island', 'dinos', 'Dino Island', '🏝️', [
      ['c', 142, 108, 50],
      ['a', 400, 464, 240, Math.PI, 0],
      ['rr', 448, 174, 36, 170, 10],
      ['e', 382, 172, 74, 26, -0.35], ['e', 550, 172, 74, 26, 0.35], ['e', 466, 144, 64, 24, 0],
      ['e', 290, 356, 54, 40], ['c', 246, 304, 32],
      ['w', 458, 26]
    ], [['rays', 142, 108, 62, 80, 10], ['eye', 236, 298, 6]]),

    // ==================== 4. ANIMALS ====================
    P('lion', 'animals', 'Friendly Lion', '🦁', [
      ['e', 400, 470, 150, 66], ['e', 300, 502, 44, 24], ['e', 500, 502, 44, 24],
      ['sc', 400, 262, 186, 150, 12], ['c', 304, 150, 36], ['c', 496, 150, 36],
      ['c', 400, 262, 118], ['e', 400, 312, 58, 44], ['p', 378,280, 422,280, 400,304]
    ], [['eye', 356, 236, 11], ['eye', 444, 236, 11], ['smile', 400, 318, 22], ['line', 400, 304, 400, 320]]),

    P('elephant', 'animals', 'Elephant', '🐘', [
      ['c', 660, 104, 44], ['w', 490, 12],
      ['rr', 330, 390, 72, 112, 22], ['rr', 520, 390, 72, 112, 22],
      ['e', 460, 318, 190, 128], ['e', 334, 236, 92, 120], ['c', 218, 262, 104],
      ['p', 150,320, 112,474, 172,480, 214,356], ['p', 200,344, 240,344, 230,396]
    ], [['eye', 196, 240, 9], ['line', 646, 300, 700, 366], ['rays', 660, 104, 56, 74, 10]]),

    P('giraffe', 'animals', 'Giraffe', '🦒', [
      ['c', 650, 110, 46], ['w', 494, 12],
      ['rr', 356, 400, 34, 114, 12], ['rr', 424, 400, 34, 114, 12], ['rr', 520, 400, 34, 114, 12],
      ['e', 450, 372, 128, 74], ['p', 352,372, 316,140, 388,140, 440,330],
      ['rr', 318, 62, 14, 40, 7], ['rr', 356, 62, 14, 40, 7], ['e', 412, 98, 26, 13, -0.5],
      ['e', 336, 124, 76, 46],
      ['c', 362, 220, 17], ['c', 386, 292, 19], ['c', 440, 366, 23], ['c', 512, 384, 21]
    ], [['eye', 316, 112, 8], ['smile', 292, 130, 14], ['rays', 650, 110, 58, 76, 10]]),

    P('teddy_bear', 'animals', 'Teddy Bear', '🧸', [
      ['c', 316, 118, 40], ['c', 484, 118, 40],
      ['e', 300, 452, 62, 48], ['e', 500, 452, 62, 48],
      ['e', 262, 330, 44, 74, 0.5], ['e', 538, 330, 44, 74, -0.5],
      ['e', 400, 360, 122, 132], ['e', 400, 376, 74, 84],
      ['c', 400, 190, 108], ['e', 400, 226, 46, 36], ['c', 300, 456, 24], ['c', 500, 456, 24]
    ], [['eye', 360, 176, 9], ['eye', 440, 176, 9], ['dot', 400, 212, 8], ['smile', 400, 228, 14]]),

    P('puppy', 'animals', 'Puppy Dog', '🐶', [
      ['w', 504, 8], ['c', 640, 462, 40],
      ['p', 520,400, 612,326, 562,432], ['e', 410, 390, 120, 110],
      ['rr', 330, 410, 50, 100, 22], ['rr', 430, 410, 50, 100, 22],
      ['c', 380, 220, 112], ['e', 272, 236, 38, 84, 0.25], ['e', 488, 236, 38, 84, -0.25],
      ['c', 432, 186, 32], ['e', 380, 262, 50, 38], ['rr', 320, 322, 120, 24, 10], ['c', 380, 356, 14]
    ], [['eye', 344, 206, 9], ['eye', 420, 206, 9], ['dot', 380, 246, 9], ['smile', 380, 264, 14]]),

    P('kitty_cat', 'animals', 'Kitty Cat', '🐱', [
      ['c', 160, 462, 46], ['e', 566, 440, 92, 24, -0.4], ['e', 400, 400, 110, 120],
      ['p', 300,170, 318,84, 372,128], ['p', 500,170, 482,84, 428,128],
      ['c', 400, 220, 110], ['e', 400, 424, 58, 74], ['e', 350, 508, 40, 22], ['e', 450, 508, 40, 22]
    ], [['eye', 360, 206, 10], ['eye', 440, 206, 10], ['dot', 400, 240, 6], ['smile', 400, 250, 14],
        ['line', 330, 240, 270, 230], ['line', 330, 254, 270, 264], ['line', 470, 240, 530, 230], ['line', 470, 254, 530, 264],
        ['arc', 160, 462, 28, 0, 3.6], ['arc', 160, 462, 14, 2, 6]]),

    P('owl', 'animals', 'Night Owl', '🦉', [
      ['c', 660, 110, 44], ['s', 140, 120, 28, 12], ['s', 180, 300, 18, 8],
      ['rr', 130, 470, 540, 36, 18],
      ['p', 290,124, 306,58, 360,110], ['p', 510,124, 494,58, 440,110],
      ['e', 256, 310, 52, 124, 0.18], ['e', 544, 310, 52, 124, -0.18],
      ['e', 400, 290, 150, 190], ['e', 400, 356, 92, 112],
      ['c', 340, 210, 56], ['c', 460, 210, 56], ['c', 340, 210, 26], ['c', 460, 210, 26],
      ['p', 380,252, 420,252, 400,292], ['e', 350, 478, 30, 16], ['e', 450, 478, 30, 16]
    ], [['dot', 340, 210, 12], ['dot', 460, 210, 12]]),

    P('piggy', 'animals', 'Muddy Piggy', '🐷', [
      ['cl', 620, 110, 0.9], ['w', 494, 10], ['e', 650, 496, 70, 20],
      ['rr', 300, 400, 44, 98, 14], ['rr', 470, 400, 44, 98, 14],
      ['e', 410, 330, 190, 120], ['c', 230, 300, 96],
      ['p', 176,240, 168,168, 226,214], ['p', 250,208, 292,160, 296,226],
      ['e', 170, 318, 44, 34]
    ], [['eye', 226, 274, 8], ['dot', 158, 318, 5], ['dot', 182, 318, 5], ['smile', 196, 352, 16], ['arc', 612, 300, 18, 0, 5]]),

    P('bunny', 'animals', 'Bunny & Carrot', '🐰', [
      ['e', 350, 130, 30, 90, -0.12], ['e', 450, 130, 30, 90, 0.12],
      ['e', 350, 134, 13, 62, -0.12], ['e', 450, 134, 13, 62, 0.12],
      ['c', 512, 440, 28], ['e', 400, 400, 104, 112], ['e', 340, 506, 50, 24], ['e', 460, 506, 50, 24],
      ['c', 400, 250, 96], ['c', 362, 284, 26], ['c', 438, 284, 26],
      ['e', 640, 340, 36, 22], ['p', 606,356, 674,356, 640,506]
    ], [['eye', 366, 234, 9], ['eye', 434, 234, 9], ['dot', 400, 264, 6],
        ['line', 622, 400, 652, 400], ['line', 628, 440, 648, 440]]),

    P('penguin', 'animals', 'Penguin', '🐧', [
      ['s', 140, 120, 24, 10], ['s', 660, 150, 24, 10], ['s', 620, 330, 16, 7],
      ['e', 400, 520, 300, 40],
      ['e', 262, 320, 36, 110, 0.3], ['e', 538, 320, 36, 110, -0.3],
      ['e', 400, 300, 130, 190], ['e', 400, 336, 88, 136],
      ['e', 350, 492, 44, 20], ['e', 450, 492, 44, 20],
      ['p', 376,198, 424,198, 400,236], ['rr', 296, 246, 208, 30, 12], ['rr', 440, 268, 30, 70, 10]
    ], [['eye', 362, 168, 10], ['eye', 438, 168, 10]]),

    // ==================== 5. OCEAN & BUGS ====================
    P('shark', 'oceanbugs', 'Smiling Shark', '🦈', [
      ['c', 150, 140, 20], ['c', 196, 92, 14], ['c', 116, 84, 10], ['w', 496, 12],
      ['p', 640,290, 744,186, 712,290, 744,394], ['p', 356,210, 430,88, 474,214], ['p', 340,350, 384,456, 444,360],
      ['e', 390, 290, 270, 92]
    ], [['eye', 210, 262, 10], ['arc', 196, 296, 62, 0.25, 1.7],
        ['line', 300, 256, 300, 322], ['line', 326, 256, 326, 322], ['line', 352, 256, 352, 322]]),

    P('whale', 'oceanbugs', 'Happy Whale', '🐳', [
      ['cl', 620, 110, 0.9],
      ['e', 330, 118, 16, 36], ['e', 286, 140, 14, 30, -0.5], ['e', 374, 140, 14, 30, 0.5],
      ['e', 690, 226, 52, 24, -0.6], ['e', 704, 304, 52, 24, 0.3], ['p', 590,300, 680,246, 696,300, 620,384],
      ['e', 370, 330, 250, 140], ['a', 370, 364, 200, 0.25, Math.PI - 0.25],
      ['w', 452, 24]
    ], [['eye', 210, 316, 10], ['smile', 186, 352, 26]]),

    P('octopus', 'oceanbugs', 'Octopus', '🐙', [
      ['c', 130, 130, 22], ['c', 660, 100, 18], ['c', 690, 180, 12], ['w', 506, 8],
      ['e', 196, 340, 30, 92, 1.0], ['e', 604, 340, 30, 92, -1.0],
      ['e', 250, 400, 34, 110, 0.5], ['e', 550, 400, 34, 110, -0.5],
      ['e', 320, 430, 32, 110, 0.2], ['e', 480, 430, 32, 110, -0.2], ['e', 400, 440, 32, 112, 0],
      ['e', 400, 220, 140, 130], ['c', 340, 150, 18], ['c', 452, 142, 14], ['c', 400, 116, 12]
    ], [['eye', 356, 230, 12], ['eye', 444, 230, 12], ['smile', 400, 264, 22]]),

    P('crab', 'oceanbugs', 'Snappy Crab', '🦀', [
      ['c', 660, 100, 44], ['w', 486, 12],
      ['e', 220, 252, 26, 72, -0.5], ['e', 580, 252, 26, 72, 0.5],
      ['c', 180, 170, 52], ['c', 620, 170, 52], ['p', 180,170, 150,108, 210,108], ['p', 620,170, 590,108, 650,108],
      ['rr', 350, 180, 16, 64, 8], ['rr', 434, 180, 16, 64, 8],
      ['e', 400, 340, 190, 120], ['c', 358, 170, 26], ['c', 442, 170, 26]
    ], [['dot', 358, 170, 10], ['dot', 442, 170, 10], ['smile', 400, 356, 44],
        ['line', 240, 410, 170, 462], ['line', 268, 436, 206, 492], ['line', 560, 410, 630, 462], ['line', 532, 436, 594, 492],
        ['rays', 660, 100, 56, 74, 10]]),

    P('sea_turtle', 'oceanbugs', 'Sea Turtle', '🐢', [
      ['cl', 150, 110, 0.85], ['c', 660, 100, 42], ['w', 494, 10],
      ['e', 280, 432, 40, 52], ['e', 500, 432, 40, 52], ['p', 588,378, 652,402, 588,412],
      ['rr', 220, 312, 84, 42, 16], ['c', 190, 330, 60],
      ['a', 400, 400, 180, Math.PI, 0],
      ['p', 368,264, 432,264, 452,318, 400,352, 348,318], ['c', 296, 346, 30], ['c', 504, 346, 30],
      ['rr', 212, 388, 376, 30, 14]
    ], [['eye', 172, 316, 8], ['smile', 168, 342, 16]]),

    P('starfish', 'oceanbugs', 'Starfish & Shell', '⭐', [
      ['c', 140, 120, 22], ['c', 186, 76, 14], ['c', 650, 110, 18], ['w', 470, 16],
      ['s', 300, 290, 170, 78], ['c', 300, 290, 26],
      ['a', 590, 420, 96, Math.PI, 0], ['rr', 494, 414, 192, 26, 10],
      ['c', 520, 250, 20], ['c', 600, 210, 14]
    ], [['eye', 276, 262, 8], ['eye', 324, 262, 8], ['smile', 300, 282, 18],
        ['line', 590, 414, 590, 330], ['line', 590, 414, 540, 342], ['line', 590, 414, 640, 342]]),

    P('jellyfish', 'oceanbugs', 'Jellyfish', '🪼', [
      ['c', 130, 150, 20], ['c', 170, 100, 12], ['c', 668, 130, 22], ['c', 640, 420, 14],
      ['rr', 270, 270, 24, 190, 12], ['rr', 330, 270, 24, 232, 12], ['rr', 388, 270, 24, 200, 12],
      ['rr', 446, 270, 24, 232, 12], ['rr', 506, 270, 24, 190, 12],
      ['a', 400, 262, 156, Math.PI, 0], ['rr', 236, 250, 328, 34, 16],
      ['c', 340, 170, 20], ['c', 452, 160, 16]
    ], [['eye', 360, 216, 9], ['eye', 440, 216, 9], ['smile', 400, 226, 16]]),

    P('snail', 'oceanbugs', 'Slow Snail', '🐌', [
      ['c', 650, 104, 44], ['w', 490, 10], ['e', 660, 470, 70, 24, -0.2],
      ['rr', 170, 410, 440, 62, 30], ['c', 200, 362, 56],
      ['c', 162, 266, 15], ['c', 226, 258, 15],
      ['c', 440, 318, 132], ['c', 440, 318, 86], ['c', 440, 318, 42]
    ], [['eye', 186, 352, 7], ['smile', 190, 376, 16], ['line', 176, 312, 164, 280], ['line', 214, 308, 224, 272],
        ['rays', 650, 104, 56, 74, 10]]),

    P('ladybug', 'oceanbugs', 'Ladybug', '🐞', [
      ['e', 400, 300, 340, 220], ['c', 400, 160, 72], ['c', 400, 330, 172],
      ['c', 322, 256, 28], ['c', 478, 256, 28], ['c', 300, 360, 30], ['c', 500, 360, 30],
      ['c', 350, 444, 24], ['c', 450, 444, 24], ['c', 352, 76, 12], ['c', 448, 76, 12]
    ], [['line', 400, 158, 400, 502], ['eye', 374, 138, 8], ['eye', 426, 138, 8],
        ['line', 376, 96, 356, 82], ['line', 424, 96, 444, 82]]),

    P('bumble_bee', 'oceanbugs', 'Bumble Bee', '🐝', [
      ['cl', 150, 110, 0.85], ['rr', 642, 440, 16, 90, 6], ['sc', 650, 420, 62, 44, 8], ['c', 650, 420, 24],
      ['e', 350, 186, 60, 92, -0.4], ['e', 470, 186, 60, 92, 0.4],
      ['p', 514,296, 572,320, 514,344], ['e', 410, 320, 116, 100],
      ['e', 392, 320, 22, 98], ['e', 456, 320, 20, 86], ['c', 258, 320, 80],
      ['c', 214, 208, 13], ['c', 282, 200, 13]
    ], [['eye', 232, 304, 9], ['smile', 236, 338, 18], ['line', 228, 246, 216, 220], ['line', 272, 242, 280, 212]]),

    // ==================== 6. SPACE & ROBOTS ====================
    P('rocket_ship', 'space', 'Rocket Ship', '🚀', [
      ['s', 130, 120, 26, 11], ['s', 660, 220, 22, 10], ['s', 150, 400, 18, 8], ['c', 650, 104, 40],
      ['p', 350,440, 400,540, 450,440], ['p', 376,440, 400,496, 424,440],
      ['p', 320,340, 236,462, 320,432], ['p', 480,340, 564,462, 480,432],
      ['rr', 320, 150, 160, 300, 40], ['p', 320,186, 400,50, 480,186],
      ['c', 400, 256, 44], ['c', 400, 256, 26], ['rr', 320, 344, 160, 30, 2]
    ], []),

    P('astronaut', 'space', 'Astronaut', '🧑‍🚀', [
      ['s', 130, 110, 24, 10], ['s', 680, 140, 20, 9], ['c', 640, 330, 30], ['w', 520, 8],
      ['rr', 290, 220, 220, 190, 24],
      ['rr', 330, 400, 56, 100, 20], ['rr', 414, 400, 56, 100, 20],
      ['rr', 318, 484, 76, 34, 14], ['rr', 406, 484, 76, 34, 14],
      ['e', 270, 300, 36, 80, 0.4], ['e', 530, 300, 36, 80, -0.4],
      ['rr', 320, 240, 160, 180, 30], ['rr', 360, 304, 80, 50, 10],
      ['c', 236, 364, 26], ['c', 564, 364, 26],
      ['c', 400, 160, 96], ['rr', 338, 114, 124, 86, 36]
    ], [['eye', 378, 152, 8], ['eye', 422, 152, 8], ['smile', 400, 166, 14], ['dot', 380, 330, 6], ['dot', 400, 330, 6], ['dot', 420, 330, 6]]),

    P('moon_rover', 'space', 'Moon Rover', '🛰️', [
      ['s', 120, 110, 24, 10], ['s', 220, 180, 16, 7], ['e', 660, 110, 76, 18, -0.3], ['c', 660, 110, 40],
      ['w', 480, 12], ['rr', 530, 176, 18, 146, 6], ['rr', 490, 136, 104, 52, 14], ['c', 568, 162, 16],
      ['a', 300, 196, 62, 0, Math.PI], ['p', 200,322, 240,226, 460,226, 500,322],
      ['rr', 170, 320, 460, 80, 18],
      ['c', 220, 440, 56], ['c', 220, 440, 24], ['c', 400, 440, 56], ['c', 400, 440, 24], ['c', 580, 440, 56], ['c', 580, 440, 24]
    ], [['line', 300, 196, 300, 150], ['dot', 300, 146, 7], ['line', 290, 240, 270, 310], ['line', 380, 240, 380, 310]]),

    P('alien_friend', 'space', 'Alien Friend', '👽', [
      ['s', 130, 130, 24, 10], ['s', 670, 110, 22, 9], ['c', 660, 300, 34], ['w', 510, 8],
      ['c', 330, 60, 14], ['c', 470, 60, 14],
      ['rr', 340, 430, 44, 80, 16], ['rr', 416, 430, 44, 80, 16],
      ['e', 280, 370, 28, 70, 0.6], ['e', 520, 370, 28, 70, -0.6],
      ['e', 400, 380, 96, 90], ['e', 400, 396, 52, 52],
      ['e', 400, 200, 150, 120], ['e', 338, 196, 40, 54, 0.3], ['e', 462, 196, 40, 54, -0.3]
    ], [['line', 352, 96, 334, 72], ['line', 448, 96, 466, 72], ['dot', 344, 204, 14], ['dot', 456, 204, 14], ['smile', 400, 252, 22]]),

    P('ringed_planet', 'space', 'Ringed Planet', '🪐', [
      ['s', 120, 110, 26, 11], ['s', 690, 430, 24, 10], ['s', 150, 440, 18, 8], ['s', 640, 90, 18, 8], ['c', 690, 230, 26],
      ['e', 400, 290, 300, 64, -0.25], ['c', 400, 290, 158],
      ['c', 340, 230, 30], ['c', 460, 340, 38], ['c', 440, 220, 18]
    ], [['arc', 400, 290, 110, 2.4, 3.6]]),

    P('satellite', 'space', 'Satellite', '📡', [
      ['s', 120, 100, 24, 10], ['s', 680, 100, 20, 9], ['s', 640, 300, 16, 7], ['a', 400, 760, 320, Math.PI, 0],
      ['rr', 96, 216, 200, 110, 6], ['rr', 504, 216, 200, 110, 6], ['rr', 296, 256, 208, 28, 4],
      ['rr', 326, 186, 148, 170, 16], ['c', 400, 250, 36], ['rr', 360, 306, 80, 30, 8],
      ['rr', 392, 126, 16, 62, 4], ['a', 400, 96, 44, 0, Math.PI]
    ], [['line', 162, 216, 162, 326], ['line', 228, 216, 228, 326], ['line', 96, 270, 296, 270],
        ['line', 570, 216, 570, 326], ['line', 636, 216, 636, 326], ['line', 504, 270, 704, 270]]),

    P('flying_saucer', 'space', 'Flying Saucer', '🛸', [
      ['s', 120, 110, 24, 10], ['s', 680, 120, 22, 9], ['c', 150, 300, 28], ['w', 506, 8],
      ['p', 340,290, 460,290, 560,510, 240,510],
      ['a', 400, 232, 104, Math.PI, 0], ['e', 400, 196, 40, 46],
      ['e', 400, 300, 90, 26], ['e', 400, 256, 260, 58],
      ['c', 220, 258, 18], ['c', 310, 276, 18], ['c', 400, 282, 18], ['c', 490, 276, 18], ['c', 580, 258, 18]
    ], [['eye', 386, 190, 7], ['eye', 414, 190, 7], ['smile', 400, 206, 10]]),

    P('solar_system', 'space', 'Sun & Planets', '☀️', [
      ['a', 46, 290, 130, -Math.PI / 2, Math.PI / 2],
      ['c', 250, 290, 26], ['c', 340, 200, 36], ['c', 440, 370, 44], ['c', 540, 180, 30],
      ['e', 640, 330, 96, 20, -0.3], ['c', 640, 330, 56],
      ['s', 300, 90, 16, 7], ['s', 700, 110, 20, 9], ['s', 300, 480, 18, 8], ['s', 560, 480, 14, 6]
    ], [['rays', 46, 290, 146, 176, 16]]),

    P('big_robot', 'space', 'Big Robot', '🤖', [
      ['rr', 46, 498, 708, 34, 10], ['rr', 394, 56, 12, 44, 4], ['c', 400, 50, 14],
      ['rr', 196, 250, 50, 150, 18], ['rr', 554, 250, 50, 150, 18], ['c', 221, 420, 28], ['c', 579, 420, 28],
      ['rr', 316, 410, 60, 80, 8], ['rr', 424, 410, 60, 80, 8], ['rr', 296, 474, 96, 32, 12], ['rr', 408, 474, 96, 32, 12],
      ['rr', 376, 196, 48, 40, 6], ['rr', 256, 226, 288, 196, 20], ['rr', 300, 256, 200, 80, 10],
      ['c', 340, 376, 16], ['c', 400, 376, 16], ['c', 460, 376, 16],
      ['rr', 296, 96, 208, 110, 20], ['c', 352, 140, 22], ['c', 448, 140, 22], ['rr', 356, 174, 88, 20, 6],
      ['rr', 276, 126, 20, 44, 6], ['rr', 504, 126, 20, 44, 6]
    ], [['dot', 352, 140, 8], ['dot', 448, 140, 8], ['line', 340, 296, 460, 296], ['line', 380, 174, 380, 194], ['line', 400, 174, 400, 194], ['line', 420, 174, 420, 194]]),

    P('shooting_star', 'space', 'Shooting Star', '🌠', [
      ['c', 140, 130, 50], ['c', 120, 116, 14], ['c', 160, 150, 10],
      ['s', 650, 110, 20, 9], ['s', 700, 300, 16, 7], ['s', 300, 100, 16, 7], ['s', 180, 420, 22, 10],
      ['p', 470,300, 150,470, 190,360], ['p', 440,250, 120,330, 200,270], ['p', 500,340, 250,510, 330,420],
      ['s', 520, 270, 130, 56], ['w', 520, 8]
    ], [['eye', 496, 258, 9], ['eye', 544, 258, 9], ['smile', 520, 280, 20]]),

    // ==================== 7. ADVENTURE ====================
    P('castle', 'adventure', 'Big Castle', '🏰', [
      ['cl', 400, 96, 0.8], ['w', 490, 10],
      ['p', 136,222, 205,100, 274,222], ['p', 526,222, 595,100, 664,222],
      ['p', 205,100, 205,58, 252,80], ['p', 595,100, 595,58, 642,80],
      ['rr', 150, 220, 110, 274, 6], ['rr', 540, 220, 110, 274, 6],
      ['rr', 260, 270, 50, 40, 4], ['rr', 336, 270, 50, 40, 4], ['rr', 414, 270, 50, 40, 4], ['rr', 490, 270, 50, 40, 4],
      ['rr', 260, 300, 280, 194, 4],
      ['a', 400, 420, 60, Math.PI, 0], ['rr', 340, 420, 120, 74, 2],
      ['rr', 185, 270, 40, 60, 18], ['rr', 575, 270, 40, 60, 18]
    ], [['line', 400, 362, 400, 494]]),

    P('dragon', 'adventure', 'Friendly Dragon', '🐉', [
      ['cl', 640, 100, 0.8], ['w', 496, 10],
      ['p', 560,380, 734,300, 700,360, 744,424],
      ['p', 400,290, 460,110, 556,170, 624,128, 600,300],
      ['rr', 320, 420, 54, 82, 18], ['rr', 480, 420, 54, 82, 18],
      ['e', 420, 360, 170, 100], ['e', 420, 404, 110, 50],
      ['p', 380,268, 402,220, 424,266], ['p', 440,264, 464,218, 488,268],
      ['p', 300,330, 230,170, 300,150, 360,300],
      ['p', 250,104, 270,40, 292,106], ['e', 220, 150, 86, 54],
      ['p', 136,150, 58,118, 96,156, 50,192]
    ], [['eye', 234, 134, 8], ['dot', 158, 144, 4], ['smile', 186, 164, 18]]),

    P('treasure_chest', 'adventure', 'Treasure Chest', '💰', [
      ['s', 130, 160, 26, 10], ['s', 670, 170, 30, 12], ['w', 474, 14],
      ['a', 400, 300, 180, Math.PI, 0], ['rr', 370, 124, 60, 180, 4],
      ['rr', 220, 300, 360, 170, 12], ['rr', 220, 300, 360, 28, 4], ['rr', 372, 284, 56, 66, 10],
      ['c', 150, 462, 30], ['c', 204, 494, 26], ['c', 644, 470, 30], ['c', 600, 504, 24],
      ['p', 660,396, 692,362, 724,396, 692,440]
    ], [['dot', 400, 310, 7], ['line', 400, 316, 400, 334], ['dot', 250, 440, 5], ['dot', 550, 440, 5]]),

    P('shield_sword', 'adventure', 'Shield & Sword', '🛡️', [
      ['p', 130,110, 430,110, 430,300, 280,490, 130,300],
      ['rr', 262, 110, 36, 330, 2], ['rr', 130, 212, 300, 36, 2], ['c', 280, 230, 54],
      ['p', 560,70, 592,110, 592,380, 528,380, 528,110],
      ['rr', 478, 380, 164, 28, 10], ['rr', 540, 408, 40, 82, 8], ['c', 560, 508, 22]
    ], [['line', 560, 120, 560, 370], ['s', 280, 230, 0, 0]]),

    P('camping', 'adventure', 'Camping Trip', '⛺', [
      ['c', 660, 100, 44], ['s', 130, 100, 20, 9], ['s', 300, 80, 16, 7], ['s', 520, 130, 16, 7],
      ['w', 486, 10],
      ['rr', 110, 340, 24, 140, 6], ['p', 60,350, 122,190, 184,350], ['p', 76,264, 122,134, 168,264],
      ['p', 240,480, 430,160, 620,480], ['p', 370,480, 430,290, 490,480], ['p', 430,160, 430,116, 476,136],
      ['rr', 624, 468, 110, 20, 10], ['p', 640,468, 678,372, 716,468], ['p', 660,468, 678,420, 696,468]
    ], []),

    P('lighthouse', 'adventure', 'Lighthouse', '🗼', [
      ['cl', 150, 240, 0.8], ['c', 680, 290, 30],
      ['p', 440,130, 724,66, 724,194], ['p', 360,130, 76,66, 76,194],
      ['a', 400, 506, 176, Math.PI, 0],
      ['p', 330,440, 350,180, 450,180, 470,440], ['p', 343,270, 457,270, 462,332, 338,332],
      ['rr', 328, 160, 144, 22, 6], ['rr', 360, 100, 80, 60, 6], ['p', 346,100, 400,48, 454,100],
      ['rr', 382, 380, 36, 60, 16], ['c', 400, 226, 16],
      ['w', 474, 22]
    ], []),

    P('red_barn', 'adventure', 'Farm Barn', '🚜', [
      ['c', 120, 110, 46], ['cl', 420, 84, 0.7], ['w', 484, 10],
      ['rr', 620, 200, 90, 284, 8], ['a', 665, 200, 45, Math.PI, 0],
      ['p', 200,264, 250,170, 330,110, 470,110, 550,170, 600,264],
      ['rr', 220, 262, 360, 222, 4], ['rr', 340, 344, 120, 140, 4], ['rr', 370, 176, 60, 54, 6],
      ['rr', 60, 420, 136, 14, 4], ['rr', 80, 400, 14, 74, 4], ['rr', 150, 400, 14, 74, 4]
    ], [['line', 340, 344, 460, 484], ['line', 460, 344, 340, 484], ['rays', 120, 110, 58, 76, 10], ['line', 400, 176, 400, 230]]),

    P('windmill', 'adventure', 'Windmill', '🌾', [
      ['c', 660, 100, 44], ['cl', 150, 110, 0.85], ['w', 490, 10],
      ['rr', 152, 440, 14, 60, 4], ['sc', 160, 430, 38, 26, 7], ['c', 160, 430, 13],
      ['rr', 632, 450, 14, 50, 4], ['sc', 640, 440, 34, 24, 7], ['c', 640, 440, 12],
      ['p', 330,494, 360,222, 440,222, 470,494], ['a', 400, 224, 44, Math.PI, 0],
      ['rr', 380, 420, 40, 74, 16], ['c', 400, 340, 18],
      ['p', 400,210, 420,56, 474,70], ['p', 400,210, 554,230, 540,284],
      ['p', 400,210, 380,364, 326,350], ['p', 400,210, 246,190, 260,136],
      ['c', 400, 210, 22]
    ], [['rays', 660, 100, 56, 74, 10]]),

    P('royal_crown', 'adventure', 'Royal Crown', '👑', [
      ['s', 120, 120, 26, 11], ['s', 690, 130, 22, 10], ['s', 110, 360, 16, 7], ['s', 700, 350, 18, 8],
      ['e', 400, 484, 300, 44],
      ['p', 200,400, 170,180, 290,300, 400,140, 510,300, 630,180, 600,400],
      ['rr', 190, 388, 420, 72, 10],
      ['c', 170, 170, 22], ['c', 400, 128, 24], ['c', 630, 170, 22],
      ['c', 280, 424, 20], ['p', 400,398, 428,424, 400,450, 372,424], ['c', 520, 424, 20]
    ], []),

    P('wizard_hat', 'adventure', 'Wizard Hat', '🧙', [
      ['s', 130, 130, 26, 11], ['s', 160, 330, 18, 8], ['c', 640, 420, 16], ['c', 120, 230, 12],
      ['e', 400, 440, 270, 54], ['p', 250,430, 420,66, 560,430],
      ['p', 274,376, 538,376, 550,412, 260,412], ['rr', 376, 366, 52, 52, 6],
      ['s', 404, 250, 32, 14], ['s', 356, 322, 16, 7], ['s', 444, 170, 14, 6],
      ['p', 600,424, 690,184, 708,190, 618,430], ['s', 706, 156, 40, 17]
    ], []),

    // ==================== 8. SPORTS & FUN ====================
    P('soccer_ball', 'sportsfun', 'Soccer Ball', '⚽', soccerParts().S, soccerParts().D),

    P('basketball', 'sportsfun', 'Basketball Hoop', '🏀', [
      ['rr', 46, 500, 708, 34, 8],
      ['rr', 240, 70, 320, 210, 10], ['rr', 340, 150, 120, 90, 4],
      ['p', 316,274, 484,274, 450,400, 350,400], ['e', 400, 270, 92, 18],
      ['c', 620, 418, 80], ['s', 140, 150, 26, 11], ['s', 130, 380, 20, 9]
    ], [['line', 540, 418, 700, 418], ['line', 620, 338, 620, 498], ['arc', 524, 418, 72, -0.84, 0.84], ['arc', 716, 418, 72, 2.3, 3.98],
        ['line', 350, 290, 372, 400], ['line', 400, 290, 400, 400], ['line', 450, 290, 428, 400]]),

    P('baseball', 'sportsfun', 'Baseball Time', '⚾', [
      ['s', 130, 120, 26, 11], ['s', 680, 130, 22, 10], ['w', 506, 8],
      ['p', 110,470, 524,126, 596,86, 644,140, 594,206, 150,506], ['c', 122, 494, 28],
      ['c', 560, 392, 92], ['p', 240,160, 296,120, 352,160, 296,200]
    ], [['arc', 478, 392, 82, -0.82, 0.82], ['arc', 642, 392, 82, 2.32, 3.96], ['line', 200, 400, 240, 440], ['line', 300, 316, 340, 356]]),

    P('football', 'sportsfun', 'Football', '🏈', [
      ['cl', 160, 110, 0.85], ['w', 504, 8],
      ['rr', 644, 330, 16, 180, 4], ['rr', 584, 316, 136, 16, 4], ['rr', 584, 180, 16, 140, 4], ['rr', 704, 180, 16, 140, 4],
      ['e', 340, 290, 230, 140], ['rr', 280, 272, 120, 36, 10]
    ], [['arc', 70, 290, 110, -0.65, 0.65], ['arc', 610, 290, 110, 2.49, 3.79],
        ['line', 304, 272, 304, 308], ['line', 328, 272, 328, 308], ['line', 352, 272, 352, 308], ['line', 376, 272, 376, 308]]),

    P('trophy', 'sportsfun', 'Champion Trophy', '🏆', [
      ['s', 130, 130, 28, 12], ['s', 680, 120, 24, 10], ['s', 150, 400, 18, 8], ['s', 660, 400, 20, 9],
      ['c', 250, 230, 62], ['c', 250, 230, 34], ['c', 550, 230, 62], ['c', 550, 230, 34],
      ['rr', 380, 316, 40, 108, 4], ['rr', 330, 420, 140, 44, 6], ['rr', 296, 460, 208, 44, 8],
      ['a', 400, 170, 152, 0, Math.PI], ['rr', 238, 150, 324, 30, 10], ['s', 400, 244, 52, 23]
    ], []),

    P('kite', 'sportsfun', 'Flying Kite', '🪁', [
      ['c', 660, 104, 46], ['cl', 150, 130, 0.9], ['cl', 620, 430, 0.8],
      ['p', 400,60, 560,240, 400,240], ['p', 400,60, 240,240, 400,240],
      ['p', 240,240, 400,440, 400,240], ['p', 560,240, 400,440, 400,240],
      ['p', 380,470, 350,452, 350,488], ['p', 380,470, 410,452, 410,488],
      ['p', 340,510, 310,492, 310,528], ['p', 340,510, 370,492, 370,528]
    ], [['line', 400, 440, 380, 470], ['line', 380, 470, 340, 510], ['line', 340, 510, 290, 536], ['rays', 660, 104, 58, 76, 10]]),

    P('snowman', 'sportsfun', 'Snowman', '⛄', [
      ['s', 130, 120, 22, 9], ['s', 670, 110, 22, 9], ['s', 160, 300, 16, 7], ['s', 650, 290, 16, 7], ['w', 494, 8],
      ['c', 400, 404, 104], ['c', 400, 268, 76], ['c', 400, 168, 54],
      ['rr', 338, 114, 124, 16, 6], ['rr', 362, 60, 76, 58, 6],
      ['rr', 344, 208, 112, 24, 10], ['rr', 424, 224, 26, 64, 8], ['p', 400,170, 452,180, 400,188]
    ], [['dot', 380, 152, 6], ['dot', 420, 152, 6], ['dot', 400, 250, 7], ['dot', 400, 284, 7], ['dot', 400, 380, 7],
        ['line', 326, 262, 250, 210], ['line', 474, 262, 550, 210]]),

    P('rainbow', 'sportsfun', 'Big Rainbow', '🌈', [
      ['rr', 46, 480, 708, 50, 14],
      ['ar', 400, 440, 330, 280], ['ar', 400, 440, 280, 230], ['ar', 400, 440, 230, 180],
      ['ar', 400, 440, 180, 130], ['ar', 400, 440, 130, 80], ['a', 400, 440, 62, Math.PI, 0],
      ['cl', 110, 440, 1.15], ['cl', 684, 440, 1.15]
    ], [['rays', 400, 440, 0, 0, 0]]),

    P('balloons', 'sportsfun', 'Party Balloons', '🎈', [
      ['s', 130, 420, 22, 9], ['s', 680, 420, 22, 9],
      ['e', 250, 200, 90, 112], ['e', 550, 220, 90, 112], ['e', 400, 150, 92, 112],
      ['p', 240,312, 260,312, 250,330], ['p', 540,332, 560,332, 550,350], ['p', 390,262, 410,262, 400,280],
      ['rr', 330, 430, 140, 96, 8], ['rr', 388, 430, 24, 96, 2], ['c', 376, 414, 22], ['c', 424, 414, 22]
    ], [['line', 250, 330, 392, 430], ['line', 550, 350, 408, 430], ['line', 400, 280, 400, 400]]),

    P('drum', 'sportsfun', 'Marching Drum', '🥁', [
      ['s', 130, 300, 22, 9], ['s', 680, 300, 22, 9],
      ['e', 400, 452, 160, 44], ['rr', 240, 250, 320, 202, 2], ['e', 400, 250, 160, 44],
      ['p', 180,112, 198,100, 362,236, 344,248], ['p', 620,112, 602,100, 438,236, 456,248],
      ['c', 186, 104, 16], ['c', 614, 104, 16]
    ], [['line', 240, 300, 300, 440], ['line', 300, 440, 360, 300], ['line', 360, 300, 400, 452], ['line', 400, 452, 440, 300],
        ['line', 440, 300, 500, 440], ['line', 500, 440, 560, 300]])
  ];

  // =======================================================================
  // 5b. PAGE GENERATORS (builds the rest of the 400-page library)
  // =======================================================================
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function ri(r, a, b) { return a + Math.floor(r() * (b - a + 1)); }
  function pick(r, arr) { return arr[Math.floor(r() * arr.length)]; }

  function soccerParts() {
    var S = [['w', 504, 8], ['c', 400, 280, 190]], D = [], cx = 400, cy = 280, i, a, pent = ['p'];
    for (i = 0; i < 5; i++) {
      a = (-90 + 72 * i) * Math.PI / 180;
      pent.push(cx + Math.cos(a) * 72, cy + Math.sin(a) * 72);
      D.push(['line', cx + Math.cos(a) * 72, cy + Math.sin(a) * 72, cx + Math.cos(a) * 188, cy + Math.sin(a) * 188]);
    }
    S.push(pent);
    for (i = 0; i < 5; i++) {
      a = (-54 + 72 * i) * Math.PI / 180;
      S.push(['p',
        cx + Math.cos(a - 0.3) * 124, cy + Math.sin(a - 0.3) * 124,
        cx + Math.cos(a + 0.3) * 124, cy + Math.sin(a + 0.3) * 124,
        cx + Math.cos(a + 0.22) * 180, cy + Math.sin(a + 0.22) * 180,
        cx + Math.cos(a - 0.22) * 180, cy + Math.sin(a - 0.22) * 180]);
    }
    return { S: S, D: D };
  }

  // Scatter a few stars in the side margins
  function skyStars(r, S, n) {
    for (var i = 0; i < n; i++) {
      var left = i % 2 === 0;
      S.push(['s', left ? ri(r, 80, 190) : ri(r, 610, 720), ri(r, 80, 400), ri(r, 14, 26), 0]);
      S[S.length - 1][4] = S[S.length - 1][3] * 0.44;
    }
  }

  // ---------- Animal faces ----------
  var FACE_SPECS = [
    ['Bear', '🐻', 'round', { muzzle: 1, nose: 'oval' }],
    ['Panda', '🐼', 'round', { patches: 1, muzzle: 1, nose: 'oval' }],
    ['Koala', '🐨', 'big', { nose: 'bigoval' }],
    ['Mouse', '🐭', 'big', { nose: 'oval', whiskers: 1 }],
    ['Cat', '🐱', 'point', { nose: 'tri', whiskers: 1 }],
    ['Fox', '🦊', 'point', { muzzle: 1, nose: 'oval', cheeks: 1 }],
    ['Wolf', '🐺', 'point', { muzzle: 1, nose: 'tri', tuft: 1 }],
    ['Tiger', '🐯', 'round', { stripes: 1, muzzle: 1, nose: 'tri', whiskers: 1 }],
    ['Leopard', '🐆', 'round', { spots: 1, muzzle: 1, nose: 'tri' }],
    ['Lion', '🦁', 'round', { mane: 12, muzzle: 1, nose: 'tri' }],
    ['Puppy', '🐶', 'flop', { muzzle: 1, nose: 'oval', spots: 1 }],
    ['Bunny', '🐰', 'long', { cheeks: 1, nose: 'tri', whiskers: 1 }],
    ['Pig', '🐷', 'point', { snout: 0.5 }],
    ['Cow', '🐮', 'side', { horns: 'cow', snout: 0.62, spots: 1 }],
    ['Frog', '🐸', 'bump', { wide: 1, bigsmile: 1 }],
    ['Elephant', '🐘', 'big', { trunk: 1 }],
    ['Hippo', '🦛', 'round', { snout: 0.78 }],
    ['Deer', '🦌', 'side', { horns: 'antler', muzzle: 1, nose: 'oval' }],
    ['Sheep', '🐑', 'side', { wool: 1, muzzle: 1, nose: 'tri' }],
    ['Chick', '🐥', 'none', { beak: 1, cheeks: 1, tuft: 1 }],
    ['Penguin', '🐧', 'none', { beak: 1, mask: 1 }],
    ['Owl', '🦉', 'point', { beak: 1, rings: 1 }],
    ['Raccoon', '🦝', 'point', { patches: 1, muzzle: 1, nose: 'oval' }],
    ['Hamster', '🐹', 'round', { cheeks: 1, muzzle: 1, nose: 'tri' }],
    ['Giraffe', '🦒', 'side', { horns: 'giraffe', spots: 1, snout: 0.5 }],
    ['Zebra', '🦓', 'side', { stripes: 1, snout: 0.5 }],
    ['Unicorn', '🦄', 'side', { horns: 'uni', snout: 0.5, tuft: 1 }],
    ['Monkey', '🐵', 'big', { mask: 1, nose: 'dots', bigsmile: 1 }],
    ['Bat', '🦇', 'tall', { nose: 'oval', fangs: 1 }],
    ['Rhino', '🦏', 'side', { snout: 0.6, nosehorn: 1 }]
  ];

  function facePage(idx) {
    var sp = FACE_SPECS[idx], o = sp[3], ears = sp[2], S = [], D = [], cx = 400, cy = 300, R = 160, m, k;
    function both(fn) { fn(-1); fn(1); }
    if (o.mane) S.push(['sc', cx, cy, R + 64, R + 28, o.mane]);
    if (o.wool) S.push(['sc', cx, cy - 20, R + 50, R + 24, 10]);
    if (o.horns === 'cow') both(function (s) { S.push(['p', cx + s * R * 0.55, cy - R * 0.8, cx + s * R * 0.8, cy - R * 1.42, cx + s * R * 0.28, cy - R * 0.94]); });
    if (o.horns === 'uni') S.push(['p', cx - 24, cy - R * 0.9, cx, cy - R * 1.62, cx + 24, cy - R * 0.9]);
    if (o.horns === 'giraffe') both(function (s) { S.push(['rr', cx + s * R * 0.32 - 9, cy - R * 1.42, 18, R * 0.5, 8], ['c', cx + s * R * 0.32, cy - R * 1.44, 17]); });
    if (o.horns === 'antler') both(function (s) {
      D.push(['line', cx + s * R * 0.4, cy - R * 0.9, cx + s * R * 0.62, cy - R * 1.5], ['line', cx + s * R * 0.52, cy - R * 1.2, cx + s * R * 0.9, cy - R * 1.36], ['line', cx + s * R * 0.46, cy - R * 1.06, cx + s * R * 0.2, cy - R * 1.36]);
    });
    if (ears === 'round') both(function (s) { S.push(['c', cx + s * R * 0.74, cy - R * 0.76, R * 0.36], ['c', cx + s * R * 0.74, cy - R * 0.76, R * 0.18]); });
    if (ears === 'big') both(function (s) { S.push(['c', cx + s * R * 0.98, cy - R * 0.5, R * 0.56], ['c', cx + s * R * 0.98, cy - R * 0.5, R * 0.3]); });
    if (ears === 'point') both(function (s) { S.push(['p', cx + s * R * 0.94, cy - R * 0.3, cx + s * R * 0.8, cy - R * 1.3, cx + s * R * 0.2, cy - R * 0.86]); });
    if (ears === 'tall') both(function (s) { S.push(['p', cx + s * R * 0.96, cy - R * 0.2, cx + s * R * 0.9, cy - R * 1.6, cx + s * R * 0.14, cy - R * 0.9]); });
    if (ears === 'long') both(function (s) { S.push(['e', cx + s * R * 0.42, cy - R * 1.2, R * 0.2, R * 0.62, s * 0.15], ['e', cx + s * R * 0.42, cy - R * 1.16, R * 0.09, R * 0.42, s * 0.15]); });
    if (ears === 'side') both(function (s) { S.push(['e', cx + s * R * 1.06, cy - R * 0.5, R * 0.34, R * 0.17, s * -0.5]); });
    if (ears === 'bump') both(function (s) { S.push(['c', cx + s * R * 0.52, cy - R * 0.78, R * 0.38]); });
    if (o.tuft) S.push(['p', cx - 22, cy - R * 0.9, cx - 8, cy - R * 1.3, cx + 4, cy - R * 0.94], ['p', cx, cy - R * 0.94, cx + 18, cy - R * 1.24, cx + 26, cy - R * 0.9]);
    if (o.trunk) S.push(['rr', cx - R * 0.2, cy + R * 0.1, R * 0.4, R * 1.2, R * 0.2]);
    S.push(o.wide ? ['e', cx, cy, R * 1.16, R * 0.9] : ['c', cx, cy, R]);
    if (ears === 'flop') both(function (s) { S.push(['e', cx + s * R * 1.0, cy - R * 0.05, R * 0.27, R * 0.62, s * -0.2]); });
    if (o.mask) S.push(['e', cx, cy + R * 0.12, R * 0.76, R * 0.74]);
    if (o.patches) both(function (s) { S.push(['e', cx + s * R * 0.4, cy - R * 0.14, R * 0.24, R * 0.3, s * -0.3]); });
    if (o.rings) both(function (s) { S.push(['c', cx + s * R * 0.4, cy - R * 0.14, R * 0.34]); });
    if (o.stripes) {
      S.push(['p', cx - 16, cy - R * 0.97, cx + 16, cy - R * 0.97, cx, cy - R * 0.52]);
      both(function (s) {
        S.push(['p', cx + s * R * 0.4, cy - R * 0.9, cx + s * R * 0.6, cy - R * 0.78, cx + s * R * 0.36, cy - R * 0.5]);
        S.push(['p', cx + s * R * 0.96, cy - 20, cx + s * R * 0.6, cy + 4, cx + s * R * 0.95, cy + 26]);
        S.push(['p', cx + s * R * 0.9, cy + R * 0.36, cx + s * R * 0.58, cy + R * 0.42, cx + s * R * 0.78, cy + R * 0.58]);
      });
    }
    if (o.spots) { S.push(['c', cx - R * 0.5, cy - R * 0.56, R * 0.13], ['c', cx + R * 0.56, cy - R * 0.5, R * 0.15], ['c', cx + R * 0.1, cy - R * 0.72, R * 0.11], ['c', cx + R * 0.7, cy + R * 0.16, R * 0.1]); }
    if (o.cheeks) both(function (s) { S.push(['c', cx + s * R * 0.62, cy + R * 0.3, R * 0.15]); });
    if (o.muzzle) S.push(['e', cx, cy + R * 0.4, R * 0.42, R * 0.32]);
    if (o.snout) {
      S.push(['e', cx, cy + R * 0.42, R * o.snout, R * 0.34]);
      D.push(['dot', cx - R * o.snout * 0.4, cy + R * 0.4, 8], ['dot', cx + R * o.snout * 0.4, cy + R * 0.4, 8]);
    }
    if (o.nosehorn) S.push(['p', cx - 26, cy + R * 0.2, cx, cy - R * 0.4, cx + 26, cy + R * 0.2]);
    if (o.beak) S.push(['p', cx - R * 0.2, cy + R * 0.14, cx + R * 0.2, cy + R * 0.14, cx, cy + R * 0.48]);
    if (o.nose === 'tri') S.push(['p', cx - R * 0.13, cy + R * 0.2, cx + R * 0.13, cy + R * 0.2, cx, cy + R * 0.34]);
    if (o.nose === 'oval') S.push(['e', cx, cy + R * 0.24, R * 0.13, R * 0.09]);
    if (o.nose === 'bigoval') S.push(['e', cx, cy + R * 0.2, R * 0.2, R * 0.3]);
    if (o.nose === 'dots') D.push(['dot', cx - 10, cy + R * 0.14, 4], ['dot', cx + 10, cy + R * 0.14, 4]);
    if (o.fangs) both(function (s) { S.push(['p', cx + s * 24 - 8, cy + R * 0.5, cx + s * 24 + 8, cy + R * 0.5, cx + s * 24, cy + R * 0.68]); });
    if (o.whiskers) both(function (s) {
      D.push(['line', cx + s * R * 0.4, cy + R * 0.3, cx + s * R * 0.84, cy + R * 0.22], ['line', cx + s * R * 0.4, cy + R * 0.4, cx + s * R * 0.84, cy + R * 0.46]);
    });
    D.push(['eye', cx - R * 0.4, cy - R * 0.14, R * 0.085], ['eye', cx + R * 0.4, cy - R * 0.14, R * 0.085]);
    if (!o.beak && !o.trunk && !o.snout) D.push(['smile', cx, cy + R * (o.bigsmile ? 0.3 : 0.44), R * (o.bigsmile ? 0.36 : 0.16)]);
    if (o.snout && !o.nosehorn) D.push(['smile', cx, cy + R * 0.56, R * 0.14]);
    return P('face_' + sp[0].toLowerCase(), 'animals', sp[0] + ' Face', sp[1], S, D);
  }

  // ---------- Silly monsters ----------
  var MONSTER_NAMES = ['Blorp', 'Zib', 'Mumbo', 'Fizz', 'Gronk', 'Wub', 'Snorf', 'Boop', 'Zonk', 'Glim', 'Pib', 'Dozo', 'Yerp', 'Twizz', 'Norb', 'Flumph',
    'Kiki', 'Bonko', 'Zazz', 'Mip', 'Grub', 'Loomy', 'Plunk', 'Wizzle', 'Tobo', 'Squee', 'Hoot', 'Jub', 'Vex', 'Oggy', 'Razz', 'Dib'];

  function monsterPage(i) {
    var r = rng(1000 + i * 77), S = [['w', 506, 8]], D = [], cx = 400, cy = 290;
    var bw = ri(r, 120, 165), bh = ri(r, 125, 160), bodyT = i % 5, top = cy - bh, k, x;
    var nLegs = ri(r, 2, 3), armUp = r() < 0.5, topper = i % 4, nEyes = pick(r, [1, 2, 2, 3]), mouthT = ri(r, 0, 2);
    skyStars(r, S, 2);
    for (k = 0; k < nLegs; k++) {
      x = cx + (k - (nLegs - 1) / 2) * (bw * 1.1 / nLegs + 30);
      S.push(['rr', x - 20, cy + bh - 50, 40, 100, 16], ['e', x, cy + bh + 52, 36, 16]);
    }
    S.push(['e', cx - bw - 14, cy + (armUp ? -50 : 30), 26, 72, armUp ? -0.7 : 0.6], ['e', cx + bw + 14, cy + (armUp ? -50 : 30), 26, 72, armUp ? 0.7 : -0.6]);
    if (topper === 0) S.push(['p', cx - bw * 0.62, top + 40, cx - bw * 0.8, top - 56, cx - bw * 0.26, top + 14], ['p', cx + bw * 0.62, top + 40, cx + bw * 0.8, top - 56, cx + bw * 0.26, top + 14]);
    if (topper === 1) { S.push(['c', cx - 50, top - 52, 17], ['c', cx + 50, top - 52, 17]); D.push(['line', cx - 34, top + 8, cx - 48, top - 36], ['line', cx + 34, top + 8, cx + 48, top - 36]); }
    if (topper === 2) for (k = -1; k <= 1; k++) S.push(['p', cx + k * 56 - 24, top + 22, cx + k * 56, top - 44, cx + k * 56 + 24, top + 22]);
    if (topper === 3) S.push(['c', cx - bw * 0.7, top + 16, 40], ['c', cx + bw * 0.7, top + 16, 40]);
    if (bodyT === 0) S.push(['e', cx, cy, bw, bh]);
    if (bodyT === 1) S.push(['rr', cx - bw, cy - bh, bw * 2, bh * 2, 54]);
    if (bodyT === 2) S.push(['sc', cx, cy, Math.max(bw, bh) + 6, Math.max(bw, bh) - 16, 14]);
    if (bodyT === 3) S.push(['rr', cx - bw * 0.86, cy - bh, bw * 1.72, bh * 2, bw * 0.86]);
    if (bodyT === 4) S.push(['a', cx, cy + bh * 0.5, bw * 1.04, Math.PI, 0], ['rr', cx - bw * 1.04, cy + bh * 0.5 - 4, bw * 2.08, bh * 0.5, 20]);
    var ey = cy - bh * 0.34, er = nEyes === 1 ? 46 : nEyes === 2 ? 32 : 24;
    for (k = 0; k < nEyes; k++) {
      x = cx + (k - (nEyes - 1) / 2) * (er * 2 + 10);
      S.push(['c', x, ey, er]); D.push(['dot', x + 4, ey + 3, er * 0.4]);
    }
    var my = cy + bh * 0.18;
    if (mouthT === 0) D.push(['smile', cx, my - 10, 44]);
    if (mouthT === 1) S.push(['a', cx, my, bw * 0.46, 0, Math.PI], ['p', cx - 34, my, cx - 10, my, cx - 22, my + 26], ['p', cx + 10, my, cx + 34, my, cx + 22, my + 26]);
    if (mouthT === 2) { S.push(['rr', cx - bw * 0.42, my, bw * 0.84, 38, 14]); D.push(['line', cx - 20, my, cx - 20, my + 38], ['line', cx + 20, my, cx + 20, my + 38]); }
    if (bodyT !== 4) S.push(['c', cx - bw * 0.6, cy + bh * 0.4, ri(r, 12, 18)], ['c', cx + bw * 0.58, cy + bh * 0.34, ri(r, 12, 18)], ['c', cx + bw * 0.1, cy + bh * 0.72, ri(r, 10, 16)]);
    return P('monster_' + i, 'monsters', MONSTER_NAMES[i] + ' the Monster', pick(r, ['👾', '👹', '👻', '🧌']), S, D);
  }

  // ---------- Robots ----------
  function robotPage(i) {
    var r = rng(5000 + i * 31), S = [['rr', 46, 498, 708, 34, 10]], D = [], cx = 400, k;
    var hw = ri(r, 72, 100), hh = ri(r, 50, 66), hy = 150, tw = ri(r, 100, 128), th = ri(r, 130, 156), ty = hy + hh + 24;
    var antT = i % 3, legT = i % 4, eyeT = ri(r, 0, 1), chestT = ri(r, 0, 1), handT = ri(r, 0, 1);
    skyStars(r, S, 2);
    if (antT === 0) S.push(['rr', cx - 5, hy - hh - 46, 10, 50, 4], ['c', cx, hy - hh - 52, 14]);
    if (antT === 1) S.push(['rr', cx - 45, hy - hh - 36, 10, 40, 4], ['c', cx - 40, hy - hh - 42, 12], ['rr', cx + 35, hy - hh - 36, 10, 40, 4], ['c', cx + 40, hy - hh - 42, 12]);
    if (antT === 2) S.push(['rr', cx - 5, hy - hh - 30, 10, 34, 4], ['a', cx, hy - hh - 56, 30, 0, Math.PI]);
    S.push(['rr', cx - 24, hy + hh - 6, 48, 36, 6]);
    var ah = th * 0.72;
    S.push(['rr', cx - tw - 52, ty + 10, 44, ah, 16], ['rr', cx + tw + 8, ty + 10, 44, ah, 16]);
    if (handT === 0) S.push(['c', cx - tw - 30, ty + 10 + ah + 20, 25], ['c', cx + tw + 30, ty + 10 + ah + 20, 25]);
    else S.push(['a', cx - tw - 30, ty + 10 + ah + 4, 28, 0, Math.PI], ['a', cx + tw + 30, ty + 10 + ah + 4, 28, 0, Math.PI]);
    var lb = ty + th;
    if (legT === 0 || legT === 1) {
      S.push(['rr', cx - tw * 0.55 - 22, lb - 6, 44, 478 - lb, 10], ['rr', cx + tw * 0.55 - 22, lb - 6, 44, 478 - lb, 10]);
      S.push(['rr', cx - tw * 0.55 - 44, 468, 88, 32, 12], ['rr', cx + tw * 0.55 - 44, 468, 88, 32, 12]);
    } else if (legT === 2) {
      S.push(['rr', cx - 20, lb - 6, 40, 50, 6], ['c', cx - tw * 0.6, 456, 44], ['c', cx - tw * 0.6, 456, 18], ['c', cx + tw * 0.6, 456, 44], ['c', cx + tw * 0.6, 456, 18], ['rr', cx - tw * 0.6, 446, tw * 1.2, 20, 6]);
    } else {
      S.push(['rr', cx - 20, lb - 6, 40, 40, 6], ['rr', cx - tw - 10, 432, tw * 2 + 20, 68, 34], ['c', cx - tw * 0.6, 466, 20], ['c', cx, 466, 20], ['c', cx + tw * 0.6, 466, 20]);
    }
    S.push(['rr', cx - tw, ty, tw * 2, th, 18]);
    if (chestT === 0) {
      S.push(['rr', cx - tw * 0.62, ty + 22, tw * 1.24, th * 0.38, 10]);
      for (k = -1; k <= 1; k++) S.push(['c', cx + k * 42, ty + th * 0.76, 14]);
      D.push(['line', cx - tw * 0.4, ty + 22 + th * 0.19, cx + tw * 0.4, ty + 22 + th * 0.19]);
    } else {
      S.push(['c', cx, ty + th * 0.42, th * 0.3], ['c', cx, ty + th * 0.42, th * 0.14]);
      D.push(['dot', cx - tw + 18, ty + 18, 5], ['dot', cx + tw - 18, ty + 18, 5], ['dot', cx - tw + 18, ty + th - 18, 5], ['dot', cx + tw - 18, ty + th - 18, 5]);
    }
    S.push(['rr', cx - hw - 18, hy - 16, 20, 34, 6], ['rr', cx + hw - 2, hy - 16, 20, 34, 6]);
    S.push(['rr', cx - hw, hy - hh, hw * 2, hh * 2, pick(r, [10, 26, hh])]);
    if (eyeT === 0) {
      var er = ri(r, 16, 22);
      S.push(['c', cx - hw * 0.44, hy - hh * 0.22, er], ['c', cx + hw * 0.44, hy - hh * 0.22, er]);
      D.push(['dot', cx - hw * 0.44, hy - hh * 0.22, er * 0.4], ['dot', cx + hw * 0.44, hy - hh * 0.22, er * 0.4]);
    } else {
      S.push(['rr', cx - hw * 0.72, hy - hh * 0.58, hw * 1.44, hh * 0.66, 14]);
      D.push(['dot', cx - hw * 0.32, hy - hh * 0.25, 8], ['dot', cx + hw * 0.32, hy - hh * 0.25, 8]);
    }
    S.push(['rr', cx - hw * 0.5, hy + hh * 0.36, hw, hh * 0.36, 6]);
    for (k = -1; k <= 1; k++) D.push(['line', cx + k * hw * 0.25, hy + hh * 0.36, cx + k * hw * 0.25, hy + hh * 0.72]);
    var code = 'ABCDEFGHJKLMNPRSTVXZ'.charAt(i % 20) + '-' + (i * 7 % 90 + 10);
    return P('robot_' + i, 'space', 'Robot ' + code, '🤖', S, D);
  }

  // ---------- Rockets & UFOs ----------
  function rocketPage(i) {
    var r = rng(9000 + i * 13), S = [], D = [], cx = 400, k;
    var bw = ri(r, 62, 88), top = ri(r, 130, 160), bot = 430, noseT = i % 2, finT = i % 3, nWin = ri(r, 1, 3);
    skyStars(r, S, 5);
    if (r() < 0.6) { if (r() < 0.5) S.push(['e', 650, 110, 78, 18, -0.3]); S.push(['c', 650, 110, ri(r, 34, 46)]); } else S.push(['c', 150, 110, ri(r, 34, 46)], ['c', 136, 98, 10]);
    S.push(['p', cx - bw * 0.62, bot, cx, bot + ri(r, 76, 104), cx + bw * 0.62, bot], ['p', cx - bw * 0.3, bot, cx, bot + 50, cx + bw * 0.3, bot]);
    if (finT < 2) {
      var fo = ri(r, 54, 84);
      S.push(['p', cx - bw, bot - 120, cx - bw - fo, bot + 24, cx - bw, bot - 8], ['p', cx + bw, bot - 120, cx + bw + fo, bot + 24, cx + bw, bot - 8]);
    } else {
      S.push(['p', cx - bw - 46, bot - 150, cx - bw - 23, bot - 196, cx - bw, bot - 150], ['p', cx + bw, bot - 150, cx + bw + 23, bot - 196, cx + bw + 46, bot - 150]);
      S.push(['rr', cx - bw - 46, bot - 152, 48, 160, 14], ['rr', cx + bw - 2, bot - 152, 48, 160, 14]);
    }
    if (noseT === 0) S.push(['p', cx - bw, top + 34, cx, top - ri(r, 60, 84), cx + bw, top + 34]);
    else S.push(['e', cx, top + 30, bw, ri(r, 84, 100)]);
    S.push(['rr', cx - bw, top + (noseT ? 30 : 0), bw * 2, bot - top - (noseT ? 30 : 0), noseT ? 8 : 30]);
    var wr = Math.min(bw * 0.46, 30), wy0 = top + 84, gap = Math.min(74, (bot - 110 - wy0) / Math.max(1, nWin - 1));
    for (k = 0; k < nWin; k++) S.push(['c', cx, wy0 + k * gap, wr], ['c', cx, wy0 + k * gap, wr * 0.58]);
    S.push(['rr', cx - bw, bot - 78, bw * 2, 24, 2]);
    var nm = pick(r, ['Star', 'Comet', 'Moon', 'Turbo', 'Zoom', 'Blast', 'Sky', 'Thunder', 'Rocket', 'Galaxy']) + ' ' + pick(r, ['Racer', 'Cruiser', 'Jumper', 'Zipper', 'Flyer', 'Hopper']) + ' ' + (i + 1);
    return P('rocket_' + i, 'space', nm, '🚀', S, D);
  }

  function ufoPage(i) {
    var r = rng(9500 + i * 19), S = [], D = [], cx = 400, k;
    var sw = ri(r, 220, 262), sh = ri(r, 46, 60), dr = ri(r, 84, 108), beam = i % 2 === 0, nL = pick(r, [3, 5, 5, 7]);
    skyStars(r, S, 4);
    S.push(['c', 660, 104, ri(r, 30, 42)], ['w', 506, 8]);
    if (beam) S.push(['p', cx - 56, 290, cx + 56, 290, cx + 160, 510, cx - 160, 510], ['s', cx, 440, 34, 15]);
    else { S.push(['rr', cx - 150, 300, 16, 90, 6], ['rr', cx + 134, 300, 16, 90, 6], ['e', cx - 142, 396, 30, 12], ['e', cx + 142, 396, 30, 12]); }
    S.push(['a', cx, 236, dr, Math.PI, 0], ['e', cx, 200, 34, 40], ['c', cx - 26, 156, 8], ['c', cx + 26, 156, 8]);
    S.push(['e', cx, 304, 86, 24], ['e', cx, 260, sw, sh]);
    for (k = 0; k < nL; k++) {
      var t = (k - (nL - 1) / 2) / ((nL - 1) / 2), lx = cx + t * sw * 0.76;
      S.push(['c', lx, 262 + (1 - t * t) * sh * 0.34, 15]);
    }
    D.push(['eye', cx - 13, 194, 6], ['eye', cx + 13, 194, 6], ['smile', cx, 208, 9], ['line', cx - 18, 172, cx - 25, 162], ['line', cx + 18, 172, cx + 25, 162]);
    return P('ufo_' + i, 'space', pick(r, ['Zippy', 'Glowing', 'Wobbly', 'Sneaky', 'Speedy', 'Tiny', 'Giant', 'Spinning']) + ' UFO ' + (i + 1), '🛸', S, D);
  }

  // ---------- Fish ----------
  function fishPage(i) {
    var r = rng(3000 + i * 41), S = [], D = [], cx = 380, cy = 270, k;
    var bw = ri(r, 170, 215), bh = ri(r, 92, 128), pat = i % 3, tailT = i % 2;
    S.push(['c', ri(r, 90, 150), ri(r, 90, 150), 20], ['c', ri(r, 150, 200), ri(r, 60, 90), 13], ['c', ri(r, 640, 700), ri(r, 80, 140), 17]);
    S.push(['w', 492, 12]);
    S.push(['e', ri(r, 90, 130), 440, 15, ri(r, 60, 90), 0.14], ['e', ri(r, 150, 180), 452, 13, ri(r, 44, 66), -0.16], ['e', ri(r, 660, 710), 440, 15, ri(r, 60, 96), -0.12]);
    S.push(['s', ri(r, 520, 600), 508, 24, 10]);
    var tx = cx + bw - 24, tl = ri(r, 86, 112), th = ri(r, 74, 100);
    if (tailT === 0) S.push(['p', tx, cy, tx + tl, cy - th, tx + tl * 0.6, cy, tx + tl, cy + th]);
    else S.push(['p', tx, cy, tx + tl, cy - th, tx + tl, cy + th]);
    S.push(['p', cx - 70, cy - bh + 16, cx + ri(r, -10, 30), cy - bh - ri(r, 50, 78), cx + 90, cy - bh + 24]);
    S.push(['p', cx - 30, cy + bh - 14, cx + 20, cy + bh + ri(r, 40, 60), cx + 70, cy + bh - 20]);
    S.push(['e', cx, cy, bw, bh]);
    if (pat === 0) {
      for (k = 0; k < 3; k++) { var sx = cx + k * 62 - 20, f = Math.sqrt(1 - Math.pow((sx - cx) / bw, 2)); S.push(['e', sx, cy, 17, bh * f * 0.9]); }
    } else if (pat === 1) {
      S.push(['c', cx - 10, cy - bh * 0.36, 24], ['c', cx + 60, cy + bh * 0.2, 28], ['c', cx - 20, cy + bh * 0.4, 20], ['c', cx + 104, cy - bh * 0.18, 18]);
    } else {
      for (k = 0; k < 2; k++) S.push(['c', cx + 10 + k * 76, cy - bh * 0.3, 30], ['c', cx + 48 + k * 76, cy + bh * 0.28, 30]);
      S.push(['e', cx - 40, cy + 26, 34, 18, 0.5]);
    }
    S.push(['c', cx - bw * 0.62, cy - bh * 0.2, 21]);
    D.push(['dot', cx - bw * 0.64, cy - bh * 0.2, 9], ['arc', cx - bw * 0.72, cy + bh * 0.16, 30, 0.2, 1.5], ['arc', cx - bw * 0.72, cy, bh * 0.8, -0.8, 0.8]);
    var nm = pick(r, ['Bubbles', 'Finny', 'Splash', 'Goldie', 'Stripey', 'Dotty', 'Zippy', 'Coral', 'Sunny', 'Wavey']) + ' the Fish';
    return P('fish_' + i, 'oceanbugs', nm, pick(r, ['🐟', '🐠', '🐡']), S, D);
  }

  // ---------- Trucks ----------
  var CARGO = [
    ['box', 'Delivery Truck'], ['tanker', 'Tanker Truck'], ['logs', 'Log Truck'], ['dump', 'Gravel Truck'], ['crane', 'Crane Truck'],
    ['icecream', 'Ice Cream Truck'], ['garbage', 'Garbage Truck'], ['camper', 'Camper Truck'], ['farm', 'Farm Truck'], ['crates', 'Crate Truck']
  ];
  function truckPage(ci, cab) {
    var S = [], D = [], c = CARGO[ci][0], k;
    if ((ci + cab) % 2 === 0) S.push(['cl', 170, 100, 0.8], ['c', 660, 96, 40]); else S.push(['c', 130, 96, 40], ['cl', 620, 100, 0.8]);
    S.push(['rr', 46, 482, 708, 48, 16]);
    // cargo
    if (c === 'box') S.push(['rr', 96, 170, 410, 204, 10], ['rr', 96, 316, 410, 30, 2], ['s', 300, 244, 52, 23]);
    if (c === 'tanker') S.push(['rr', 270, 178, 60, 30, 8], ['rr', 96, 200, 410, 172, 86], ['rr', 196, 200, 24, 172, 4], ['rr', 384, 200, 24, 172, 4]);
    if (c === 'logs') {
      S.push(['rr', 96, 226, 14, 148, 4], ['rr', 480, 226, 14, 148, 4]);
      for (k = 0; k < 4; k++) S.push(['c', 160 + k * 86, 330, 41], ['c', 160 + k * 86, 330, 18]);
      for (k = 0; k < 3; k++) S.push(['c', 203 + k * 86, 258, 41], ['c', 203 + k * 86, 258, 18]);
    }
    if (c === 'dump') { S.push(['a', 295, 184, 150, Math.PI, 0], ['p', 90,180, 500,180, 470,374, 130,374]); D.push(['line', 190, 200, 204, 354], ['line', 295, 200, 295, 354], ['line', 400, 200, 386, 354]); }
    if (c === 'crane') {
      S.push(['p', 270,300, 110,128, 150,104, 330,286], ['rr', 360, 250, 120, 124, 10], ['rr', 200, 300, 180, 74, 10], ['c', 290, 300, 30], ['a', 130, 250, 26, 0, Math.PI]);
      D.push(['line', 130, 118, 130, 250]);
    }
    if (c === 'icecream') {
      S.push(['c', 420, 98, 30], ['p', 394,112, 446,112, 420,166], ['rr', 96, 160, 410, 214, 14], ['p', 124,170, 346,170, 366,206, 104,206], ['rr', 140, 206, 190, 86, 8], ['c', 426, 280, 42], ['c', 426, 280, 20]);
    }
    if (c === 'garbage') S.push(['rr', 60, 250, 60, 124, 10], ['p', 100,206, 420,172, 504,206, 504,374, 100,374], ['c', 300, 284, 54], ['c', 300, 284, 26]);
    if (c === 'camper') S.push(['rr', 200, 138, 160, 40, 10], ['rr', 96, 170, 410, 204, 30], ['rr', 136, 208, 110, 72, 12], ['rr', 270, 208, 110, 72, 12], ['rr', 410, 208, 60, 156, 10], ['rr', 96, 312, 300, 24, 2]);
    if (c === 'farm') { S.push(['rr', 96, 180, 410, 194, 8], ['rr', 120, 206, 362, 28, 6], ['rr', 120, 256, 362, 28, 6], ['rr', 120, 306, 362, 28, 6], ['c', 190, 160, 34], ['c', 300, 150, 40], ['c', 410, 160, 34]); }
    if (c === 'crates') {
      for (k = 0; k < 3; k++) S.push(['rr', 110 + k * 126, 264, 112, 110, 6]);
      for (k = 0; k < 2; k++) S.push(['rr', 173 + k * 126, 154, 112, 110, 6]);
      D.push(['line', 110, 264, 222, 374], ['line', 236, 374, 348, 264], ['line', 362, 264, 474, 374], ['line', 173, 264, 285, 154], ['line', 299, 154, 411, 264]);
    }
    // chassis + cab
    S.push(['rr', 84, 372, 628, 38, 10]);
    if (cab === 0) S.push(['rr', 520, 200, 180, 176, 20], ['p', 548,222, 656,222, 682,292, 548,292], ['rr', 690, 336, 34, 38, 8], ['rr', 676, 304, 24, 24, 6]);
    if (cab === 1) {
      S.push(['rr', 498, 108, 16, 96, 6], ['rr', 510, 168, 124, 208, 16], ['rr', 630, 268, 92, 108, 14], ['rr', 530, 194, 86, 72, 10], ['rr', 700, 340, 30, 36, 8]);
      D.push(['line', 660, 290, 660, 350], ['line', 684, 290, 684, 350]);
    }
    if (cab === 2) S.push(['p', 520,376, 520,206, 622,206, 704,300, 718,376], ['p', 540,230, 612,230, 668,296, 540,296], ['rr', 692, 328, 24, 24, 6]);
    var wx = (ci % 2 === 0) ? [190, 600] : [170, 300, 600];
    for (k = 0; k < wx.length; k++) S.push(['c', wx[k], 426, 58], ['c', wx[k], 426, 26]);
    return P('truck_' + c + '_' + cab, 'trucks', ['', 'Big Rig ', 'Speedy '][cab] + CARGO[ci][1], '🚚', S, D);
  }

  // ---------- Butterflies & beetles ----------
  function butterflyPage(i) {
    var r = rng(7000 + i * 23), S = [], D = [], cx = 400, cy = 270, s;
    S.push(['rr', 112, 440, 14, 96, 6], ['sc', 120, 430, 44, 30, ri(r, 6, 9)], ['c', 120, 430, 15], ['rr', 672, 450, 14, 86, 6], ['sc', 680, 440, 40, 28, ri(r, 6, 9)], ['c', 680, 440, 14]);
    var uw = ri(r, 112, 138), uh = ri(r, 80, 104), lw = ri(r, 80, 98), lh = ri(r, 68, 86), sr = ri(r, 26, 38), lr = ri(r, 18, 28), extra = r() < 0.6;
    for (s = -1; s <= 1; s += 2) {
      S.push(['e', cx + s * 112, cy + 96, lw, lh, s * 0.5], ['e', cx + s * 142, cy - 66, uw, uh, s * -0.5]);
      S.push(['c', cx + s * 150, cy - 72, sr], ['c', cx + s * 150, cy - 72, sr * 0.5], ['c', cx + s * 116, cy + 100, lr]);
      if (extra) S.push(['c', cx + s * 214, cy - 112, 15], ['c', cx + s * 84, cy - 20, 13]);
      S.push(['c', cx + s * 46, cy - 228, 10]);
      D.push(['line', cx + s * 12, cy - 178, cx + s * 44, cy - 220]);
    }
    S.push(['e', cx, cy + 10, 26, 132], ['c', cx, cy - 146, 34]);
    D.push(['eye', cx - 12, cy - 152, 6], ['eye', cx + 12, cy - 152, 6], ['smile', cx, cy - 140, 10]);
    return P('butterfly_' + i, 'oceanbugs', pick(r, ['Spotted', 'Sunny', 'Fancy', 'Dancing', 'Sleepy', 'Rainbow', 'Garden', 'Fluttery']) + ' Butterfly ' + (i + 1), '🦋', S, D);
  }

  function beetlePage(i) {
    var r = rng(7500 + i * 29), S = [['e', 400, 296, 344, 224]], D = [], cx = 400, cy = 320, s, k;
    var bw = ri(r, 140, 170), bh = ri(r, 150, 180), np = ri(r, 2, 3), horn = i % 2 === 1;
    if (horn) S.push(['p', cx - 16, cy - bh - 60, cx, cy - bh - 150, cx + 16, cy - bh - 60]);
    S.push(['c', cx, cy - bh - 20, 62], ['e', cx, cy, bw, bh]);
    for (s = -1; s <= 1; s += 2) {
      for (k = 0; k < np; k++) S.push(['c', cx + s * bw * (0.46 + (k % 2) * 0.1), cy - bh * 0.5 + k * (bh * 0.96 / np) + 16, ri(r, 18, 28)]);
      for (k = 0; k < 3; k++) D.push(['line', cx + s * bw * 0.94, cy - 60 + k * 60, cx + s * (bw + 54), cy - 84 + k * 76]);
      if (!horn) { S.push(['c', cx + s * 46, cy - bh - 104, 11]); D.push(['line', cx + s * 22, cy - bh - 74, cx + s * 42, cy - bh - 96]); }
    }
    D.push(['line', cx, cy - bh, cx, cy + bh], ['eye', cx - 24, cy - bh - 34, 7], ['eye', cx + 24, cy - bh - 34, 7]);
    return P('beetle_' + i, 'oceanbugs', pick(r, ['Dotty', 'Shiny', 'Tiny', 'Busy', 'Jolly', 'Speedy']) + (horn ? ' Horn Beetle ' : ' Beetle ') + (i + 1), '🐞', S, D);
  }

  // ---------- Flowers ----------
  function flowerPage(i) {
    var r = rng(2000 + i * 53), S = [], D = [], n = i % 3 + 1, f, k;
    S.push(['c', 130, 104, 44], ['cl', 620, 100, 0.85]);
    D.push(['rays', 130, 104, 56, 74, 10]);
    if (n > 1) S.push(['w', 486, 10]);
    for (f = 0; f < n; f++) {
      var x = n === 1 ? 400 : n === 2 ? 270 + f * 260 : 200 + f * 200;
      var R = n === 1 ? 84 : n === 2 ? 66 : 52, fy = n === 1 ? 210 : 250 - (f % 2) * 40, base = n === 1 ? 410 : 490, t = (i + f) % 3, pc = ri(r, 5, 8);
      S.push(['rr', x - 8, fy, 16, base - fy, 6], ['e', x - 40, (fy + base) / 2 + 20, 36, 15, 0.5], ['e', x + 40, (fy + base) / 2 - 10, 36, 15, -0.5]);
      if (t === 0) for (k = 0; k < pc; k++) { var a = k * Math.PI * 2 / pc - Math.PI / 2; S.push(['c', x + Math.cos(a) * R * 0.84, fy + Math.sin(a) * R * 0.84, R * 0.5]); }
      if (t === 1) S.push(['sc', x, fy, R * 1.3, R * 0.8, pc + 2]);
      if (t === 2) for (k = 0; k < pc; k++) { var b = k * Math.PI * 2 / pc; S.push(['e', x + Math.cos(b) * R * 0.8, fy + Math.sin(b) * R * 0.8, R * 0.58, R * 0.27, b]); }
      S.push(['c', x, fy, R * 0.42]);
      if (n === 1) S.push(['rr', x - 86, 400, 172, 30, 8], ['p', x - 72, 430, x + 72, 430, x + 52, 520, x - 52, 520]);
    }
    var nm = ['Happy Flower', 'Two Flowers', 'Flower Garden'][n - 1] + ' ' + (Math.floor(i / 3) + 1);
    return P('flower_' + i, 'patterns', nm, pick(r, ['🌻', '🌼', '🌷', '🌸']), S, D);
  }

  // ---------- Houses & castles ----------
  function housePage(i) {
    var r = rng(4000 + i * 37), S = [], D = [], roofT = i % 2, treeT = i % 3;
    var w = ri(r, 240, 300), h = ri(r, 150, 190), x0 = 430 - w / 2, y0 = 474 - h, cx = x0 + w / 2, rh = ri(r, 100, 136);
    S.push(['c', 130, 100, 42], ['cl', 400, 84, 0.75], ['w', 480, 10]);
    D.push(['rays', 130, 100, 54, 72, 10]);
    S.push(['p', cx - 30, 474, cx + 30, 474, cx + 64, 534, cx - 64, 534]);
    S.push(['rr', x0 + w * 0.68, y0 - rh * 0.9, 38, 90, 4]);
    if (roofT === 0) S.push(['p', x0 - 30, y0 + 2, cx, y0 - rh, x0 + w + 30, y0 + 2]);
    else S.push(['p', x0 - 30, y0 + 2, x0 + 40, y0 - rh * 0.8, x0 + w - 40, y0 - rh * 0.8, x0 + w + 30, y0 + 2]);
    S.push(['rr', x0, y0, w, h, 4], ['rr', cx - 28, 474 - 96, 56, 96, pick(r, [4, 28])]);
    D.push(['dot', cx + 14, 474 - 46, 4]);
    if (r() < 0.5) { S.push(['rr', x0 + 22, y0 + 30, 60, 56, 6], ['rr', x0 + w - 82, y0 + 30, 60, 56, 6]); D.push(['line', x0 + 52, y0 + 30, x0 + 52, y0 + 86], ['line', x0 + w - 52, y0 + 30, x0 + w - 52, y0 + 86]); }
    else S.push(['c', x0 + 54, y0 + 60, 30], ['c', x0 + w - 54, y0 + 60, 30]);
    if (roofT === 0) S.push(['c', cx, y0 - rh * 0.36, 20]);
    var tx = 150;
    S.push(['rr', tx - 14, 360, 28, 126, 6]);
    if (treeT === 0) S.push(['c', tx, 310, 74]);
    if (treeT === 1) S.push(['cl', tx - 2, 318, 1.1]);
    if (treeT === 2) S.push(['p', tx - 76, 400, tx, 270, tx + 76, 400], ['p', tx - 60, 316, tx, 200, tx + 60, 316]);
    S.push(['rr', 600, 430, 130, 12, 4], ['rr', 612, 410, 12, 72, 4], ['rr', 660, 410, 12, 72, 4], ['rr', 708, 410, 12, 72, 4]);
    return P('house_' + i, 'adventure', pick(r, ['Cozy', 'Little', 'Sunny', 'Happy', 'Country', 'Tall']) + ' House ' + (i + 1), '🏠', S, D);
  }

  function castlePage(i) {
    var r = rng(4500 + i * 43), S = [], D = [], nT = i % 2 === 0 ? 2 : 3, k, b;
    S.push(['cl', 150, 96, 0.8], ['c', 660, 96, 40], ['w', 492, 10]);
    var wallTop = ri(r, 290, 320), xs = nT === 2 ? [205, 595] : [190, 400, 610];
    for (k = 0; k < xs.length; k++) {
      var mid = nT === 3 && k === 1, tw = mid ? 120 : 104, ttop = mid ? ri(r, 150, 180) : ri(r, 200, 240), x = xs[k], cone = (i + k) % 2 === 0;
      if (cone) S.push(['p', x, ttop - 116, x, ttop - 160, x + 46, ttop - 138], ['p', x - tw / 2 - 14, ttop + 2, x, ttop - 118, x + tw / 2 + 14, ttop + 2]);
      else for (b = 0; b < 3; b++) S.push(['rr', x - tw / 2 + b * (tw - 28) / 2, ttop - 30, 28, 34, 4]);
      S.push(['rr', x - tw / 2, ttop, tw, 494 - ttop, 6], ['rr', x - 18, ttop + 40, 36, 56, 16]);
    }
    var wx0 = xs[0] + 52, wx1 = xs[xs.length - 1] - 52, nb = 5;
    if (nT === 2) {
      for (b = 0; b < nb; b++) S.push(['rr', wx0 + b * ((wx1 - wx0 - 40) / (nb - 1)), wallTop - 30, 40, 34, 4]);
      S.push(['rr', wx0, wallTop, wx1 - wx0, 494 - wallTop, 4], ['a', 400, 430, 56, Math.PI, 0], ['rr', 344, 430, 112, 64, 2]);
      D.push(['line', 400, 376, 400, 494]);
    } else {
      S.push(['rr', wx0, wallTop, 106, 494 - wallTop, 4], ['rr', wx1 - 106, wallTop, 106, 494 - wallTop, 4]);
      S.push(['a', 400, 440, 40, Math.PI, 0], ['rr', 360, 440, 80, 54, 2]);
    }
    return P('castle_' + i, 'adventure', pick(r, ['Knight', 'Dragon', 'Royal', 'Sky', 'Mountain', 'Secret']) + ' Castle ' + (i + 1), '🏰', S, D);
  }

  // ---------- Treats ----------
  function treatPage(i) {
    var t = i % 5, v = Math.floor(i / 5), r = rng(6000 + i * 59), S = [], D = [], cx = 400, k, a, name, icon;
    S.push(['s', 120, 120, 22, 10], ['s', 680, 130, 22, 10]);
    if (t === 0) {
      name = 'Cupcake'; icon = '🧁';
      S.push(['e', cx, 500, 210, 22], ['e', cx, 322, 150, 50], ['e', cx, 268, 116, 46]);
      if (v % 2 === 0) S.push(['e', cx, 220, 78, 38]);
      var ty = v % 2 === 0 ? 176 : 222;
      if (v % 3 === 0) { S.push(['c', cx, ty - 14, 26]); D.push(['line', cx, ty - 40, cx + 16, ty - 66]); }
      if (v % 3 === 1) S.push(['s', cx, ty - 20, 38, 16]);
      if (v % 3 === 2) S.push(['rr', cx - 8, ty - 74, 16, 70, 4], ['e', cx, ty - 90, 10, 17]);
      S.push(['p', cx - 116, 334, cx + 116, 334, cx + 84, 494, cx - 84, 494]);
      for (k = -2; k <= 2; k++) D.push(['line', cx + k * 42, 340, cx + k * 31, 490]);
      S.push(['c', cx - 70, 316, 9], ['c', cx + 60, 322, 9], ['c', cx - 20, 262, 9], ['c', cx + 44, 268, 9]);
    }
    if (t === 1) {
      name = 'Ice Cream Cone'; icon = '🍦';
      var ns = v % 3 + 1;
      S.push(['c', cx, 262 - (ns - 1) * 78 - (86 - (ns - 1) * 8) - 12, 18]);
      for (k = ns - 1; k >= 0; k--) S.push(['c', cx, 262 - k * 78, 86 - k * 8]);
      S.push(['p', cx - 96, 300, cx + 96, 300, cx, 526], ['rr', cx - 108, 280, 216, 30, 12]);
      D.push(['line', cx - 50, 312, cx + 24, 470], ['line', cx + 50, 312, cx - 24, 470], ['line', cx, 312, cx + 44, 420], ['line', cx, 312, cx - 44, 420]);
    }
    if (t === 2) {
      name = 'Donut'; icon = '🍩';
      var lob = ri(r, 8, 12);
      S.push(['e', cx, 300, 280, 220], ['c', cx, 290, 180], ['sc', cx, 290, 152, 134, lob]);
      for (k = 0; k < 9; k++) { a = k * Math.PI * 2 / 9 + v; S.push(['e', cx + Math.cos(a) * 100, 290 + Math.sin(a) * 100, 15, 6, a * 2.3]); }
      S.push(['c', cx, 290, 54]);
    }
    if (t === 3) {
      name = 'Birthday Cake'; icon = '🎂';
      var tiers = v % 3 + 1, top = 470 - tiers * 96, nc = v % 2 === 0 ? 3 : 5, wt = 360 - (tiers - 1) * 90;
      S.push(['e', cx, 478, 250, 28]);
      for (k = 0; k < nc; k++) { var x = cx + (k - (nc - 1) / 2) * (wt * 0.7 / nc + 10); S.push(['rr', x - 7, top - 56, 14, 60, 4], ['e', x, top - 72, 9, 16]); }
      for (k = 0; k < tiers; k++) {
        var w = 360 - k * 90, y = 470 - (k + 1) * 96;
        S.push(['rr', cx - w / 2, y, w, 96, 8], ['rr', cx - w / 2, y, w, 28, 12]);
        for (a = -1; a <= 1; a++) S.push(['c', cx + a * w * 0.3, y + 62, 13]);
      }
    }
    if (t === 4) {
      name = 'Lollipop'; icon = '🍭';
      S.push(['rr', cx - 9, 300, 18, 226, 8], ['p', cx, 410, cx - 56, 384, cx - 56, 436], ['p', cx, 410, cx + 56, 384, cx + 56, 436], ['c', cx, 410, 15]);
      if (v % 2 === 0) S.push(['c', cx, 216, 152], ['c', cx, 216, 112], ['c', cx, 216, 72], ['c', cx, 216, 32]);
      else S.push(['sc', cx, 216, 160, 136, 10 + v], ['c', cx, 216, 110], ['s', cx, 216, 70, 30]);
    }
    return P('treat_' + i, 'sportsfun', pick(r, ['Yummy', 'Sweet', 'Sprinkle', 'Party', 'Giant', 'Tasty']) + ' ' + name + ' ' + (v + 1), icon, S, D);
  }

  // ---------- Patterns ----------
  function inner(kind, x, y, s) {
    if (kind === 0) return ['s', x, y, s, s * 0.44];
    if (kind === 1) return ['c', x, y, s * 0.82];
    if (kind === 2) return ['p', x, y - s, x + s, y, x, y + s, x - s, y];
    if (kind === 3) return ['h', x, y, s * 0.8];
    if (kind === 4) return ['sc', x, y, s, s * 0.68, 7];
    return ['rr', x - s * 0.74, y - s * 0.74, s * 1.48, s * 1.48, s * 0.3];
  }
  function mandalaPage(i) {
    var r = rng(8000 + i * 61), S = [], cx = 400, cy = 290, k, a, n1 = pick(r, [8, 10, 12]), n2 = pick(r, [6, 8]);
    [[90, 96], [710, 96], [90, 484], [710, 484]].forEach(function (c) { S.push(inner(i % 4 === 3 ? 3 : 0, c[0], c[1], 34)); });
    S.push(['c', cx, cy, 250]);
    if (i % 2 === 0) S.push(['sc', cx, cy, 238, 196, n1]); else for (k = 0; k < n1; k++) { a = k * Math.PI * 2 / n1; S.push(['c', cx + Math.cos(a) * 214, cy + Math.sin(a) * 214, 26]); }
    S.push(['c', cx, cy, 178]);
    for (k = 0; k < n2; k++) {
      a = k * Math.PI * 2 / n2;
      if (i % 3 === 0) S.push(['e', cx + Math.cos(a) * 126, cy + Math.sin(a) * 126, 46, 20, a]);
      else if (i % 3 === 1) S.push(['c', cx + Math.cos(a) * 128, cy + Math.sin(a) * 128, 30]);
      else S.push(['p', cx + Math.cos(a) * 168, cy + Math.sin(a) * 168, cx + Math.cos(a + 0.24) * 92, cy + Math.sin(a + 0.24) * 92, cx + Math.cos(a - 0.24) * 92, cy + Math.sin(a - 0.24) * 92]);
    }
    S.push(['c', cx, cy, 76], ['sc', cx, cy, 64, 42, pick(r, [5, 6, 8])], ['c', cx, cy, 24]);
    return P('mandala_' + i, 'patterns', 'Magic Circle ' + (i + 1), '🌀', S, []);
  }
  function quiltPage(i) {
    var S = [], cols = i % 2 === 0 ? 4 : 5, rows = 3, cw = cols === 4 ? 150 : 124, ch = 150, x0 = 400 - cols * cw / 2, y0 = 56, c, rw;
    for (rw = 0; rw < rows; rw++) for (c = 0; c < cols; c++) {
      var x = x0 + c * cw, y = y0 + rw * ch;
      S.push(['rr', x + 5, y + 5, cw - 10, ch - 10, 14], inner((c + rw * 2 + i) % (3 + i % 4), x + cw / 2, y + ch / 2, cw * 0.28));
    }
    return P('quilt_' + i, 'patterns', 'Shape Quilt ' + (i + 1), '🔷', S, []);
  }
  function scatterPage(i, bubbles) {
    var r = rng(8800 + i * 67 + (bubbles ? 0 : 500)), S = [], placed = [], tries = 0, k;
    while (placed.length < (bubbles ? 16 : 13) && tries++ < 900) {
      var rad = ri(r, 30, bubbles ? 82 : 66), x = ri(r, 60 + rad, 740 - rad), y = ri(r, 50 + rad, 520 - rad), ok = true;
      for (k = 0; k < placed.length; k++) { var dx = placed[k][0] - x, dy = placed[k][1] - y; if (Math.sqrt(dx * dx + dy * dy) < placed[k][2] + rad + 8) { ok = false; break; } }
      if (!ok) continue;
      placed.push([x, y, rad]);
      if (bubbles) { S.push(['c', x, y, rad]); if (rad > 52) S.push(['c', x, y, rad * 0.55]); if (rad > 70) S.push(['c', x, y, rad * 0.22]); }
      else S.push(inner(pick(r, [0, 1, 3, 4, 2]), x, y, rad));
    }
    return P((bubbles ? 'bubbles_' : 'shapes_') + i, 'patterns', (bubbles ? 'Bubble Pop ' : 'Shape Party ') + (i + 1), bubbles ? '🫧' : '🎉', S, []);
  }

  // ---------- ABCs, numbers and names ----------
  var FONT_STACK = '"Arial Rounded MT Bold", "Arial Black", "Helvetica Neue", Arial, sans-serif';
  var measureCtx = null;
  function textWidth(str, size) {
    if (!measureCtx) measureCtx = document.createElement('canvas').getContext('2d');
    measureCtx.font = '900 ' + size + 'px ' + FONT_STACK;
    return measureCtx.measureText(str).width;
  }
  function letterPage(i) {
    var up = String.fromCharCode(65 + i), lo = up.toLowerCase(), S = [];
    S.push(['s', 96, 100, 26, 11], ['s', 706, 100, 26, 11], ['c', 96, 480, 22], ['c', 706, 480, 22], ['h', 400, 96, 22]);
    var us = 360, ls = 290, wu, wl;
    while ((wu = textWidth(up, us)) + (wl = textWidth(lo, ls)) > 520) { us -= 12; ls -= 10; }
    var gap = (640 - wu - wl) / 3;
    S.push(['t', up, 80 + gap + wu / 2, 300, us], ['t', lo, 80 + gap * 2 + wu + wl / 2, 320, ls]);
    return P('letter_' + up, 'abc', 'Letter ' + up + lo, '🔤', S, []);
  }
  function numberPage(n) {
    var S = [], str = String(n), size = n < 10 ? 340 : 230, kind = n % 3 === 0 ? 3 : n % 3 === 1 ? 0 : 1;
    S.push(['t', str, 210, 290, size]);
    var cols = n <= 2 ? 1 : n <= 6 ? 2 : n <= 12 ? 3 : 4, rows = Math.ceil(n / cols), aw = 330, ah = 440, cell = Math.min(aw / cols, ah / rows), k;
    for (k = 0; k < n; k++) {
      var c = k % cols, rw = Math.floor(k / cols), inRow = Math.min(cols, n - rw * cols);
      var x = 570 + (c - (inRow - 1) / 2) * cell, y = 290 + (rw - (rows - 1) / 2) * cell;
      S.push(inner(kind, x, y, Math.min(cell * 0.4, 62)));
    }
    return P('number_' + n, 'abc', 'Number ' + n, '🔢', S, []);
  }
  function namePage(name, icon) {
    var S = [], up = name.toUpperCase(), size = 190, total, x, k;
    while ((total = textWidth(up, size) + (up.length - 1) * 10) > 660 && size > 60) size -= 6;
    S.push(['c', 110, 100, 40], ['cl', 660, 100, 0.85], ['rr', 60, 150, 680, 230, 30]);
    x = 400 - total / 2;
    for (k = 0; k < up.length; k++) { var w = textWidth(up.charAt(k), size); S.push(['t', up.charAt(k), x + w / 2, 268, size]); x += w + 10; }
    for (k = 0; k < 5; k++) S.push(k % 2 === 0 ? ['s', 160 + k * 120, 456, 42, 18] : ['h', 160 + k * 120, 456, 32]);
    return P('name_' + name.toLowerCase(), 'abc', name + "'s Name", icon, S, [['rays', 110, 100, 52, 70, 10]]);
  }

  (function buildLibrary() {
    var i, c;
    for (i = 0; i < 30; i++) PAGES.push(facePage(i));
    for (i = 0; i < 32; i++) PAGES.push(monsterPage(i));
    for (i = 0; i < 32; i++) PAGES.push(robotPage(i));
    for (i = 0; i < 12; i++) PAGES.push(rocketPage(i));
    for (i = 0; i < 8; i++) PAGES.push(ufoPage(i));
    for (i = 0; i < 20; i++) PAGES.push(fishPage(i));
    for (c = 0; c < 3; c++) for (i = 0; i < 10; i++) PAGES.push(truckPage(i, c));
    for (i = 0; i < 12; i++) PAGES.push(butterflyPage(i));
    for (i = 0; i < 8; i++) PAGES.push(beetlePage(i));
    for (i = 0; i < 15; i++) PAGES.push(flowerPage(i));
    for (i = 0; i < 12; i++) PAGES.push(housePage(i));
    for (i = 0; i < 8; i++) PAGES.push(castlePage(i));
    for (i = 0; i < 25; i++) PAGES.push(treatPage(i));
    for (i = 0; i < 9; i++) PAGES.push(mandalaPage(i));
    for (i = 0; i < 8; i++) PAGES.push(quiltPage(i));
    for (i = 0; i < 5; i++) PAGES.push(scatterPage(i, true));
    for (i = 0; i < 5; i++) PAGES.push(scatterPage(i, false));
    DEFAULT_PROFILES.forEach(function (p) { PAGES.push(namePage(p.name, p.icon)); });
    for (i = 0; i < 26; i++) PAGES.push(letterPage(i));
    for (i = 1; i <= 20; i++) PAGES.push(numberPage(i));
  })();

  // =======================================================================
  // 6. RENDER ENGINE (line art, region map, thumbnails)
  // =======================================================================
  var INK = [17, 24, 39];
  var PAGE_BY_ID = {};
  var CUSTOM_PAGES = [];
  PAGES.forEach(function (p) { PAGE_BY_ID[p.id] = p; });

  function tracePath(ctx, cmd) {
    if (cmd[0] === 'h') {
      var x = cmd[1], y = cmd[2], s = cmd[3];
      ctx.beginPath();
      ctx.moveTo(x, y + s * 0.95);
      ctx.bezierCurveTo(x - s * 1.6, y - s * 0.05, x - s * 0.8, y - s * 1.2, x, y - s * 0.4);
      ctx.bezierCurveTo(x + s * 0.8, y - s * 1.2, x + s * 1.6, y - s * 0.05, x, y + s * 0.95);
      ctx.closePath();
    } else {
      traceShape(ctx, cmd);
    }
  }
  function setTextFont(ctx, size) {
    ctx.font = '900 ' + size + 'px ' + FONT_STACK;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
  }
  function fillShape(ctx, cmd) {
    if (cmd[0] === 't') { setTextFont(ctx, cmd[4]); ctx.fillText(cmd[1], cmd[2], cmd[3]); }
    else { tracePath(ctx, cmd); ctx.fill(); }
  }
  function strokeShape(ctx, cmd) {
    if (cmd[0] === 't') { setTextFont(ctx, cmd[4]); ctx.strokeText(cmd[1], cmd[2], cmd[3]); }
    else { tracePath(ctx, cmd); ctx.stroke(); }
  }
  function artboardTransform(ctx, w, h) {
    var k = h / 560;
    ctx.setTransform(k, 0, 0, k, (w - 800 * k) / 2, 0);
  }

  // Black outlines on white, at any size (used for thumbnails and the line layer)
  function renderLineArt(page, ctx, w, h) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    if (page.custom) {
      if (page.img) ctx.drawImage(page.img, 0, 0, w, h);
      return;
    }
    artboardTransform(ctx, w, h);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#111827';
    var i;
    for (i = 0; i < page.shapes.length; i++) {
      ctx.fillStyle = '#ffffff';
      ctx.lineWidth = 5;
      fillShape(ctx, page.shapes[i]);
      strokeShape(ctx, page.shapes[i]);
    }
    ctx.lineWidth = 4;
    for (i = 0; i < page.details.length; i++) drawDetail(ctx, page.details[i]);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  var workCanvas = document.createElement('canvas');
  workCanvas.width = CANVAS_W; workCanvas.height = CANVAS_H;
  var workCtx = workCanvas.getContext('2d', { willReadFrequently: true });

  // Builds the transparent line layer + a per-pixel region map for a page.
  // regionMap[i] = region number (0 = background), or -1 on an outline.
  function buildLayers(page, lineCtx) {
    var N = CANVAS_W * CANVAS_H, map = new Int16Array(N), img, d, i, p;
    renderLineArt(page, workCtx, CANVAS_W, CANVAS_H);
    img = workCtx.getImageData(0, 0, CANVAS_W, CANVAS_H);
    d = img.data;
    if (page.custom) {
      var open = new Uint8Array(N);
      for (i = 0, p = 0; i < N; i++, p += 4) {
        var lum = (d[p] * 3 + d[p + 1] * 6 + d[p + 2]) / 10;
        open[i] = lum >= 150 ? 1 : 0;
        d[p + 3] = lum < 205 ? 255 - lum : 0;
        d[p] = INK[0]; d[p + 1] = INK[1]; d[p + 2] = INK[2];
      }
      labelRegions(open, map);
    } else {
      for (p = 0; p < d.length; p += 4) {
        var l = (d[p] * 3 + d[p + 1] * 6 + d[p + 2]) / 10;
        d[p + 3] = 255 - l;
        d[p] = INK[0]; d[p + 1] = INK[1]; d[p + 2] = INK[2];
      }
    }
    lineCtx.putImageData(img, 0, 0);

    if (!page.custom) {
      workCtx.setTransform(1, 0, 0, 1, 0, 0);
      workCtx.fillStyle = 'rgb(0,17,91)';
      workCtx.fillRect(0, 0, CANVAS_W, CANVAS_H);
      artboardTransform(workCtx, CANVAS_W, CANVAS_H);
      for (i = 0; i < page.shapes.length && i < 250; i++) {
        var id = i + 1;
        workCtx.fillStyle = 'rgb(' + id + ',' + ((id * 53 + 17) % 256) + ',' + ((id * 101 + 91) % 256) + ')';
        fillShape(workCtx, page.shapes[i]);
      }
      workCtx.setTransform(1, 0, 0, 1, 0, 0);
      d = workCtx.getImageData(0, 0, CANVAS_W, CANVAS_H).data;
      for (i = 0, p = 0; i < N; i++, p += 4) {
        var r = d[p];
        map[i] = (d[p + 1] === (r * 53 + 17) % 256 && d[p + 2] === (r * 101 + 91) % 256) ? r : -1;
      }
    }
    return map;
  }

  // Flood-fill labelling for uploaded pictures: every enclosed white area becomes a region.
  function labelRegions(open, map) {
    var W = CANVAS_W, H = CANVAS_H, N = W * H, stack = new Int32Array(N), next = 0, i, sp, q, x, count, start, members;
    for (i = 0; i < N; i++) map[i] = -1;
    for (start = 0; start < N; start++) {
      if (!open[start] || map[start] !== -1) continue;
      if (next > 600) { for (i = 0; i < N; i++) map[i] = 0; return; } // a photo, not line art: free coloring
      sp = 0; stack[sp++] = start; map[start] = next; count = 0; members = [];
      while (sp > 0) {
        q = stack[--sp]; count++;
        if (count <= 40) members.push(q);
        x = q % W;
        if (x > 0 && open[q - 1] && map[q - 1] === -1) { map[q - 1] = next; stack[sp++] = q - 1; }
        if (x < W - 1 && open[q + 1] && map[q + 1] === -1) { map[q + 1] = next; stack[sp++] = q + 1; }
        if (q >= W && open[q - W] && map[q - W] === -1) { map[q - W] = next; stack[sp++] = q - W; }
        if (q < N - W && open[q + W] && map[q + W] === -1) { map[q + W] = next; stack[sp++] = q + W; }
      }
      if (count < 40) { for (i = 0; i < members.length; i++) { map[members[i]] = -2; } }
      else next++;
    }
    for (i = 0; i < N; i++) if (map[i] === -2) map[i] = -1;
  }

  // =======================================================================
  // 7. APP STATE & DOM
  // =======================================================================
  function $(id) { return document.getElementById(id); }
  var paintCanvas = $('paintCanvas'), mistakeCanvas = $('mistakeCanvas'), lineCanvas = $('lineCanvas');
  var pctx = paintCanvas.getContext('2d', { willReadFrequently: true });
  var mctx = mistakeCanvas.getContext('2d');
  var lctx = lineCanvas.getContext('2d');
  var viewport = $('canvasViewport'), transformLayer = $('canvasTransformLayer');

  function makeCanvas() { var c = document.createElement('canvas'); c.width = CANVAS_W; c.height = CANVAS_H; return c; }
  var scratch = makeCanvas(), sctx = scratch.getContext('2d');
  var regionRaw = makeCanvas(), rrctx = regionRaw.getContext('2d');
  var regionMask = makeCanvas(), rmctx = regionMask.getContext('2d');

  var profiles = [];
  var ART = {};            // key -> saved artwork info (grade, thumbnail...)
  var S = {
    profile: null, page: null, key: '', filter: 'all',
    color: CRAYONS[0].hex, eraser: false, size: 20, mode: 'easy',
    mistakes: 0, lastPenalty: 0, hasPaint: false, done: false, grade: null,
    zoomIdx: 0, panX: 0, panY: 0, panMode: false,
    undo: [], map: null, regionId: 0, drawing: false, pointerId: null, lastX: 0, lastY: 0,
    dirty: false, saveTimer: null, galleryScroll: 0
  };

  function artKey(profileId, pageId) { return profileId + '|' + pageId; }
  function allPages() { return CUSTOM_PAGES.concat(PAGES); }

  var toastTimer = null;
  function toast(msg) {
    var t = $('toastBanner');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2600);
  }

  function showView(name) {
    ['profileScreen', 'hubScreen', 'galleryScreen', 'workspaceScreen'].forEach(function (id) {
      $(id).classList.toggle('active', id === name);
    });
  }

  // ---------- Sound / mute ----------
  try { AudioFX.muted = localStorage.getItem('tcb_muted') === '1'; } catch (e) {}
  function refreshMuteButtons() {
    $('btnGalleryMute').textContent = AudioFX.muted ? '🔇' : '🔊';
    $('btnWsMute').textContent = AudioFX.muted ? '🔇' : '🔊';
  }
  function toggleMute() {
    AudioFX.muted = !AudioFX.muted;
    if (AudioFX.muted && 'speechSynthesis' in window) { try { window.speechSynthesis.cancel(); } catch (e) {} }
    try { localStorage.setItem('tcb_muted', AudioFX.muted ? '1' : '0'); } catch (e) {}
    refreshMuteButtons();
    if (!AudioFX.muted) AudioFX.playPop(660);
  }
  $('btnGalleryMute').addEventListener('click', toggleMute);
  $('btnWsMute').addEventListener('click', toggleMute);

  // =======================================================================
  // 8. PROFILES ("WHO'S COLORING TODAY?")
  // =======================================================================
  function isDefaultProfile(id) { return DEFAULT_PROFILES.some(function (p) { return p.id === id; }); }

  function coloredCount(profileId) {
    var n = 0;
    for (var k in ART) if (ART[k].profileId === profileId && ART[k].hasPaint) n++;
    return n;
  }

  function renderProfiles() {
    var grid = $('profileGrid');
    grid.innerHTML = '';
    profiles.forEach(function (p) {
      var card = document.createElement('div');
      card.className = 'profile-card';
      card.style.background = p.grad;
      card.setAttribute('role', 'button');
      card.setAttribute('tabindex', '0');
      var n = coloredCount(p.id);
      var av = document.createElement('div'); av.className = 'profile-avatar'; av.textContent = p.icon;
      var nm = document.createElement('h2'); nm.className = 'profile-name'; nm.textContent = p.name;
      var meta = document.createElement('div'); meta.className = 'profile-meta';
      meta.textContent = n === 0 ? 'Ready to play!' : n + (n === 1 ? ' picture colored' : ' pictures colored');
      card.appendChild(av); card.appendChild(nm); card.appendChild(meta);
      if (!isDefaultProfile(p.id)) {
        var rm = document.createElement('button');
        rm.type = 'button'; rm.textContent = '✕'; rm.title = 'Remove ' + p.name;
        rm.style.cssText = 'position:absolute;top:10px;right:10px;width:30px;height:30px;border-radius:50%;border:none;background:rgba(255,255,255,.75);font-weight:900;cursor:pointer;color:#334155;';
        rm.addEventListener('click', function (e) {
          e.stopPropagation();
          if (window.confirm('Remove ' + p.name + ' and all of their coloring pages?')) removeProfile(p);
        });
        card.appendChild(rm);
      }
      function choose() { selectProfile(p); }
      card.addEventListener('click', choose);
      card.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') choose(); });
      grid.appendChild(card);
    });
    var add = document.createElement('div');
    add.className = 'profile-card add-card';
    add.innerHTML = '<div class="profile-avatar" style="background:#fff;">➕</div><h2 class="profile-name" style="color:#334155;text-shadow:none;">Add a Kid</h2>';
    add.addEventListener('click', openAddProfile);
    grid.appendChild(add);
  }

  // ---------- Draw & Color: one kid, two things to do ----------
  // The chosen kid is remembered in localStorage so the drawing app
  // (draw/index.html, a separate page) knows whose stars and drawings to show.
  var KID_KEY = 'dc_kid';
  var DRAW_KEY = 'lets-draw-v1:';   // + profile id: that kid's drawing stars and drawings

  function rememberKid(p) {
    try { localStorage.setItem(KID_KEY, JSON.stringify({ id: p.id, name: p.name, icon: p.icon, color: p.color, grad: p.grad })); } catch (e) {}
  }
  function rememberedKid() {
    var saved = null;
    try { saved = JSON.parse(localStorage.getItem(KID_KEY)); } catch (e) {}
    if (!saved || !saved.id) return null;
    return profiles.filter(function (p) { return p.id === saved.id; })[0] || null;
  }
  function drawStars(profileId) {
    var n = 0;
    try {
      var progress = (JSON.parse(localStorage.getItem(DRAW_KEY + profileId)) || {}).progress || {};
      for (var k in progress) n += progress[k] || 0;
    } catch (e) {}
    return n;
  }

  function setProfile(p) {
    S.profile = p;
    rememberKid(p);
    [$('galleryKidPill'), $('wsKidPill')].forEach(function (el) {
      el.textContent = p.icon + ' ' + p.name;
      el.style.background = p.grad;
    });
  }

  // Helicopter Hills keeps each kid's stickers under its own key; only the count is read here.
  var FLY_KEY = 'helihills-v1:';
  function flyStickers(profileId) {
    try {
      return Object.keys((JSON.parse(localStorage.getItem(FLY_KEY + profileId)) || {}).stickers || {}).length;
    } catch (e) { return 0; }
  }

  function showHub() {
    var p = S.profile, colored = coloredCount(p.id), stars = drawStars(p.id);
    $('hubTitle').textContent = p.icon + ' Hi ' + p.name + '!';
    $('hubDrawMeta').textContent = stars === 0 ? 'Learn step by step' : '⭐ ' + stars + (stars === 1 ? ' star' : ' stars');
    var stickers = flyStickers(p.id);
    $('hubFlyMeta').textContent = stickers === 0 ? 'Helicopter Hills' : '🏅 ' + stickers + (stickers === 1 ? ' sticker' : ' stickers');
    $('hubColorMeta').textContent = colored === 0 ? PAGES.length + ' pages' : colored + (colored === 1 ? ' picture colored' : ' pictures colored');
    showView('hubScreen');
    window.scrollTo(0, 0);
  }

  function openColoring() {
    S.galleryScroll = 0;
    renderGallery();
    showView('galleryScreen');
    window.scrollTo(0, 0);
  }

  function selectProfile(p) {
    setProfile(p);
    AudioFX.playChime();
    AudioFX.speak('Hi ' + p.name + '! Do you want to draw or color?');   // says the kid's name out loud
    showHub();
  }

  function tappable(el, action) {
    el.addEventListener('click', action);
    el.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); action(); } });
  }
  tappable($('btnHubColor'), function () {
    AudioFX.playPop(620);
    AudioFX.speak("Let's color!");
    openColoring();
  });
  tappable($('btnHubDraw'), function () {
    AudioFX.playPop(620);
    window.location.href = 'draw/index.html?kid=' + encodeURIComponent(S.profile.id);
  });
  // Helicopter Hills is a game in one file of its own. Its house button comes back here.
  tappable($('btnHubFly'), function () {
    AudioFX.playPop(620);
    window.location.href = 'helicopter-hills.html?home=' + encodeURIComponent('index.html#hub') + '&kid=' + encodeURIComponent(S.profile.id);
  });
  $('btnGalleryHome').addEventListener('click', function () { AudioFX.playPop(440); showHub(); });

  function removeProfile(p) {
    profiles = profiles.filter(function (x) { return x.id !== p.id; });
    DB.del('profiles', p.id);
    if (Sync) Sync.forgetDraw(p.id);
    try {
      localStorage.removeItem(DRAW_KEY + p.id);
      localStorage.removeItem(FLY_KEY + p.id);
      if ((JSON.parse(localStorage.getItem(KID_KEY)) || {}).id === p.id) localStorage.removeItem(KID_KEY);
    } catch (e) {}
    Object.keys(ART).forEach(function (k) {
      if (ART[k].profileId === p.id) { delete ART[k]; DB.del('artworks', k); DB.del('paints', k); DB.del('paints', k + '|backup'); }
    });
    renderProfiles();
  }

  var newIcon = PROFILE_ICONS[0], newTheme = 0;
  function openAddProfile() {
    $('newProfileName').value = '';
    newIcon = PROFILE_ICONS[profiles.length % PROFILE_ICONS.length];
    newTheme = profiles.length % PROFILE_THEMES.length;
    renderPickers();
    $('addProfileModal').classList.add('open');
    setTimeout(function () { $('newProfileName').focus(); }, 50);
  }
  function renderPickers() {
    var icons = $('newProfileIcons'), colors = $('newProfileColors');
    icons.innerHTML = ''; colors.innerHTML = '';
    PROFILE_ICONS.forEach(function (ic) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'picker-chip' + (ic === newIcon ? ' active' : ''); b.textContent = ic;
      b.addEventListener('click', function () { newIcon = ic; renderPickers(); });
      icons.appendChild(b);
    });
    PROFILE_THEMES.forEach(function (th, i) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'picker-chip' + (i === newTheme ? ' active' : ''); b.style.background = th.grad;
      b.addEventListener('click', function () { newTheme = i; renderPickers(); });
      colors.appendChild(b);
    });
  }
  function saveNewProfile() {
    var name = $('newProfileName').value.trim();
    if (!name) { toast('Type a name first!'); $('newProfileName').focus(); return; }
    var th = PROFILE_THEMES[newTheme];
    var p = { id: 'kid_' + Date.now(), name: name, icon: newIcon, color: th.color, grad: th.grad };
    profiles.push(p);
    DB.put('profiles', p);
    $('addProfileModal').classList.remove('open');
    renderProfiles();
    AudioFX.playChime();
    AudioFX.speak('Welcome, ' + name + '!');
  }
  $('btnSaveProfile').addEventListener('click', saveNewProfile);
  $('btnCancelProfile').addEventListener('click', function () { $('addProfileModal').classList.remove('open'); });
  $('newProfileName').addEventListener('keydown', function (e) { if (e.key === 'Enter') saveNewProfile(); });
  function switchKid() {
    AudioFX.playPop(440);
    renderProfiles();
    showView('profileScreen');
    window.scrollTo(0, 0);
  }
  $('btnSwitchKid').addEventListener('click', switchKid);
  $('btnHubSwitch').addEventListener('click', switchKid);

  // =======================================================================
  // 9. GALLERY
  // =======================================================================
  var thumbObserver = null;
  var THUMB_W = 240, THUMB_H = 150;

  function renderCategoryBar() {
    var bar = $('categoryBar');
    bar.innerHTML = '';
    var tabs = [{ id: 'all', name: 'All ' + PAGES.length, icon: '🌟' }].concat(CATEGORIES).concat([{ id: 'custom', name: 'My Pictures', icon: '🖼️' }]);
    tabs.forEach(function (c) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'cat-tab' + (S.filter === c.id ? ' active' : '');
      b.textContent = c.icon + ' ' + c.name;
      b.addEventListener('click', function () {
        S.filter = c.id;
        AudioFX.playPop(560);
        renderGallery();
      });
      bar.appendChild(b);
    });
  }

  function paintThumb(canvas, page) {
    var ctx = canvas.getContext('2d');
    var art = ART[artKey(S.profile.id, page.id)];
    if (art && art.thumb) {
      var im = new Image();
      im.onload = function () { ctx.drawImage(im, 0, 0, THUMB_W, THUMB_H); };
      im.src = art.thumb;
    } else {
      renderLineArt(page, ctx, THUMB_W, THUMB_H);
    }
  }

  function renderGallery() {
    renderCategoryBar();
    var grid = $('galleryGrid');
    grid.innerHTML = '';
    if (thumbObserver) thumbObserver.disconnect();
    thumbObserver = ('IntersectionObserver' in window) ? new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { thumbObserver.unobserve(en.target); paintThumb(en.target, en.target._page); }
      });
    }, { rootMargin: '300px' }) : null;

    if (S.filter === 'all' || S.filter === 'custom') grid.appendChild(buildUploadCard());

    var list = allPages().filter(function (p) { return S.filter === 'all' || p.cat === S.filter; });
    list.forEach(function (page) {
      var card = document.createElement('div');
      card.className = 'gallery-card';
      var wrap = document.createElement('div'); wrap.className = 'card-thumb-wrap';
      var cv = document.createElement('canvas'); cv.className = 'card-thumb-canvas'; cv.width = THUMB_W; cv.height = THUMB_H; cv._page = page;
      wrap.appendChild(cv);
      var art = ART[artKey(S.profile.id, page.id)];
      if (art && art.done && art.grade) {
        var g = document.createElement('div'); g.className = 'grade-pill'; g.textContent = art.grade; wrap.appendChild(g);
      } else if (art && art.hasPaint) {
        var pr = document.createElement('div'); pr.className = 'progress-pill'; pr.textContent = 'Started'; wrap.appendChild(pr);
      }
      var label = document.createElement('div'); label.className = 'card-label';
      label.textContent = page.icon + ' ' + page.name;
      card.appendChild(wrap); card.appendChild(label);
      if (page.custom) {
        var rm = document.createElement('button');
        rm.type = 'button'; rm.textContent = '✕'; rm.title = 'Remove this picture';
        rm.style.cssText = 'position:absolute;bottom:8px;right:8px;width:26px;height:26px;border-radius:50%;border:none;background:#fee2e2;color:#b91c1c;font-weight:900;cursor:pointer;';
        rm.addEventListener('click', function (e) {
          e.stopPropagation();
          if (window.confirm('Remove "' + page.name + '" from the coloring book?')) removeCustomPage(page);
        });
        card.appendChild(rm);
      }
      card.addEventListener('click', function () { openPage(page); });
      grid.appendChild(card);
      if (thumbObserver) thumbObserver.observe(cv); else paintThumb(cv, page);
    });
  }

  // ---------- Upload your own picture ----------
  function buildUploadCard() {
    var card = document.createElement('div');
    card.className = 'gallery-card upload-card';
    card.innerHTML = '<div class="upload-card-inner"><div style="font-size:38px;">📤</div><div style="font-weight:900;font-size:15px;color:#4338ca;">Add Your Own Picture</div><div style="font-size:12px;font-weight:700;color:#6366f1;">Tap or drop a drawing here</div></div><div class="card-label">🖼️ Upload a Page</div>';
    card.addEventListener('click', function () { $('fileUploadInput').click(); });
    card.addEventListener('dragover', function (e) { e.preventDefault(); card.classList.add('drag-over'); });
    card.addEventListener('dragleave', function () { card.classList.remove('drag-over'); });
    card.addEventListener('drop', function (e) {
      e.preventDefault(); card.classList.remove('drag-over');
      if (e.dataTransfer.files && e.dataTransfer.files[0]) handleUpload(e.dataTransfer.files[0]);
    });
    return card;
  }
  $('fileUploadInput').addEventListener('change', function () {
    if (this.files && this.files[0]) handleUpload(this.files[0]);
    this.value = '';
  });

  function handleUpload(file) {
    if (!/^image\//.test(file.type)) { toast('That file is not a picture.'); return; }
    var reader = new FileReader();
    reader.onload = function () {
      var im = new Image();
      im.onload = function () {
        var c = makeCanvas(), cx = c.getContext('2d');
        cx.fillStyle = '#ffffff'; cx.fillRect(0, 0, CANVAS_W, CANVAS_H);
        var k = Math.min(CANVAS_W / im.width, CANVAS_H / im.height), w = im.width * k, h = im.height * k;
        cx.drawImage(im, (CANVAS_W - w) / 2, (CANVAS_H - h) / 2, w, h);
        var rec = {
          key: 'custom_' + Date.now(),
          name: (file.name || 'My Picture').replace(/\.[^.]+$/, '').slice(0, 18) || 'My Picture',
          dataURL: c.toDataURL('image/jpeg', 0.92)
        };
        DB.put('customPages', rec);
        addCustomPage(rec).then(function () {
          S.filter = 'custom';
          renderGallery();
          AudioFX.playChime();
          toast('Added "' + rec.name + '" to My Pictures!');
        });
      };
      im.onerror = function () { toast('Could not open that picture.'); };
      im.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  function addCustomPage(rec) {
    return new Promise(function (resolve) {
      var page = { id: rec.key, cat: 'custom', name: rec.name, icon: '🖼️', custom: true, img: null, shapes: [], details: [] };
      var im = new Image();
      im.onload = function () { page.img = im; CUSTOM_PAGES.unshift(page); PAGE_BY_ID[page.id] = page; resolve(page); };
      im.onerror = function () { resolve(null); };
      im.src = rec.dataURL;
    });
  }

  function removeCustomPage(page) {
    CUSTOM_PAGES = CUSTOM_PAGES.filter(function (p) { return p.id !== page.id; });
    delete PAGE_BY_ID[page.id];
    DB.del('customPages', page.id);
    Object.keys(ART).forEach(function (k) {
      if (ART[k].pageId === page.id) { delete ART[k]; DB.del('artworks', k); DB.del('paints', k); DB.del('paints', k + '|backup'); }
    });
    renderGallery();
  }

  // =======================================================================
  // 10. WORKSPACE: OPENING A PAGE, SAVING, START OVER
  // =======================================================================
  function openPage(page) {
    S.galleryScroll = window.scrollY || 0;
    S.page = page;
    S.key = artKey(S.profile.id, page.id);
    var art = ART[S.key] || {};
    S.mistakes = art.mistakes || 0;
    S.mode = art.mode || 'easy';
    S.hasPaint = !!art.hasPaint;
    S.done = !!art.done;
    S.grade = art.grade || null;
    S.undo = []; S.dirty = false; S.lastPenalty = 0;
    S.zoomIdx = 0; S.panX = 0; S.panY = 0; S.panMode = false;

    $('wsPageTitle').textContent = page.icon + ' ' + page.name;
    pctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
    mctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
    S.map = buildLayers(page, lctx);
    applyZoom(); refreshStatus(); refreshMode(); refreshUndo();
    showView('workspaceScreen');
    window.scrollTo(0, 0);
    AudioFX.playPop(620);

    var key = S.key;
    refreshRestore(false);
    DB.get('paints', key + '|backup').then(function (bk) { if (S.key === key) refreshRestore(!!(bk && bk.data)); });
    DB.get('paints', key).then(function (rec) {
      if (!rec || !rec.data || S.key !== key) return;
      var im = new Image();
      im.onload = function () { if (S.key === key && !S.dirty) pctx.drawImage(im, 0, 0); };
      im.src = rec.data;
    });
  }

  function makeThumb() {
    var c = document.createElement('canvas'); c.width = THUMB_W; c.height = THUMB_H;
    var cx = c.getContext('2d');
    cx.fillStyle = '#ffffff'; cx.fillRect(0, 0, THUMB_W, THUMB_H);
    cx.drawImage(paintCanvas, 0, 0, THUMB_W, THUMB_H);
    cx.drawImage(lineCanvas, 0, 0, THUMB_W, THUMB_H);
    return c.toDataURL('image/jpeg', 0.82);
  }

  // Saves this kid's coloring for this page (called automatically after every stroke)
  function saveNow() {
    clearTimeout(S.saveTimer); S.saveTimer = null;
    if (!S.page || !S.profile || !S.dirty) return;
    S.dirty = false;
    var meta = {
      key: S.key, profileId: S.profile.id, pageId: S.page.id,
      mistakes: S.mistakes, mode: S.mode, hasPaint: S.hasPaint, done: S.done, grade: S.grade,
      updated: Date.now(), thumb: S.hasPaint ? makeThumb() : null
    };
    if (!S.hasPaint) {
      delete ART[S.key];
      DB.del('artworks', S.key); DB.del('paints', S.key);
      return;
    }
    ART[S.key] = meta;
    DB.put('artworks', meta);
    DB.put('paints', { key: S.key, data: paintCanvas.toDataURL('image/png') });
  }
  function queueSave() {
    S.dirty = true;
    clearTimeout(S.saveTimer);
    S.saveTimer = setTimeout(saveNow, 700);
  }
  window.addEventListener('pagehide', saveNow);
  document.addEventListener('visibilitychange', function () { if (document.hidden) saveNow(); });

  function backToGallery() {
    saveNow();
    if (Sync) Sync.soon();   // a finished page goes to the family's other devices straight away
    if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(function () {});
    S.page = null;
    renderGallery();
    showView('galleryScreen');
    window.scrollTo(0, S.galleryScroll);
  }
  $('btnBack').addEventListener('click', function () { AudioFX.playPop(440); backToGallery(); });

  // ---------- Start Over (grown-up hold button) + "Get My Picture Back" ----------
  // Start Over never throws a picture away: the old one is kept as a backup
  // and can be swapped back in with one tap, even days later.
  function backupKey() { return S.key + '|backup'; }
  function refreshRestore(has) { $('btnRestore').style.display = has ? 'inline-flex' : 'none'; }
  function snapshot() {
    return { data: paintCanvas.toDataURL('image/png'), mistakes: S.mistakes, mode: S.mode, done: S.done, grade: S.grade };
  }
  function startOver() {
    if (S.hasPaint) {
      var snap = snapshot(); snap.key = backupKey();
      DB.put('paints', snap);
      refreshRestore(true);
    }
    pctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
    mctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
    S.mistakes = 0; S.hasPaint = false; S.done = false; S.grade = null; S.undo = [];
    S.dirty = true;
    saveNow();
    refreshStatus(); refreshUndo();
    AudioFX.playChime();
    toast('Fresh page! Your old picture is safe: tap "Get My Picture Back".');
  }
  $('btnRestore').addEventListener('click', function () {
    var key = S.key;
    DB.get('paints', backupKey()).then(function (old) {
      if (!old || !old.data || S.key !== key) { refreshRestore(false); return; }
      var current = S.hasPaint ? snapshot() : null;
      var im = new Image();
      im.onload = function () {
        if (S.key !== key) return;
        pctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
        pctx.drawImage(im, 0, 0);
        S.mistakes = old.mistakes || 0; S.mode = old.mode || 'easy'; S.done = !!old.done; S.grade = old.grade || null;
        S.hasPaint = true; S.undo = []; S.dirty = true;
        saveNow();
        // swap: whatever was on screen becomes the backup, so nothing is ever lost
        if (current) { current.key = backupKey(); DB.put('paints', current); }
        else { DB.del('paints', backupKey()); refreshRestore(false); }
        refreshStatus(); refreshMode(); refreshUndo();
        AudioFX.playChime();
        toast(current ? 'Swapped! Tap again to switch back.' : 'Your picture is back!');
      };
      im.src = old.data;
    });
  });

  // Hold for 2 seconds so a stray tap can't trigger it
  (function () {
    var btn = $('btnHoldStartOver'), fill = $('holdFill'), timer = null;
    function cancel() {
      clearTimeout(timer); timer = null;
      fill.style.transition = 'width 0.15s'; fill.style.width = '0%';
    }
    btn.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      fill.style.transition = 'width 2s linear'; fill.style.width = '100%';
      timer = setTimeout(function () {
        cancel();
        $('doneModal').classList.remove('open');
        startOver();
      }, 2000);
    });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(function (ev) { btn.addEventListener(ev, cancel); });
    btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  })();

  // =======================================================================
  // 11. GRADES, STARS & STATUS
  // =======================================================================
  var GRADES = ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C'];
  var GRADE_STARS = [5, 5, 4, 4, 3, 2, 1];
  var GRADE_COLORS = ['#16a34a', '#22c55e', '#65a30d', '#0ea5e9', '#6366f1', '#f59e0b', '#f97316'];
  function gradeIndex() {
    var eff = S.mode === 'strict' ? S.mistakes : Math.floor(S.mistakes / 3);
    return Math.min(eff, 6);
  }
  function starsHtml(n) {
    var h = '';
    for (var i = 0; i < 5; i++) h += '<span class="' + (i < n ? 'star-lit' : 'star-dim') + '">★</span>';
    return h;
  }
  function refreshStatus() {
    $('starDisplay').innerHTML = starsHtml(GRADE_STARS[gradeIndex()]);
    $('mistakesValue').textContent = S.mistakes;
  }
  function refreshMode() {
    $('btnDiffEasy').className = 'mode-btn' + (S.mode === 'easy' ? ' active-easy' : '');
    $('btnDiffStrict').className = 'mode-btn' + (S.mode === 'strict' ? ' active-strict' : '');
  }
  $('btnDiffEasy').addEventListener('click', function () { S.mode = 'easy'; refreshMode(); refreshStatus(); AudioFX.playPop(520); queueSave(); });
  $('btnDiffStrict').addEventListener('click', function () { S.mode = 'strict'; refreshMode(); refreshStatus(); AudioFX.playPop(360); queueSave(); });

  // =======================================================================
  // 12. PALETTE, BRUSHES, ERASER, UNDO
  // =======================================================================
  function renderPalette() {
    var pal = $('colorPalette');
    pal.innerHTML = '';
    CRAYONS.forEach(function (c, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'swatch-btn' + (!S.eraser && S.color === c.hex ? ' active' : '');
      b.style.background = c.hex;
      b.title = c.name; b.setAttribute('aria-label', c.name);
      b.addEventListener('click', function () {
        S.color = c.hex; S.eraser = false;
        AudioFX.playPop(420 + i * 14);
        renderPalette();
      });
      pal.appendChild(b);
    });
    $('btnEraser').classList.toggle('active', S.eraser);
  }
  $('btnEraser').addEventListener('click', function () { S.eraser = !S.eraser; AudioFX.playPop(300); renderPalette(); });
  Array.prototype.forEach.call(document.querySelectorAll('#brushSizes .size-btn'), function (b) {
    b.addEventListener('click', function () {
      S.size = parseInt(b.getAttribute('data-size'), 10);
      Array.prototype.forEach.call(document.querySelectorAll('#brushSizes .size-btn'), function (o) { o.classList.toggle('active', o === b); });
      AudioFX.playPop(480);
    });
  });

  function pushUndo() {
    try {
      S.undo.push(pctx.getImageData(0, 0, CANVAS_W, CANVAS_H));
      if (S.undo.length > MAX_UNDO_STEPS) S.undo.shift();
    } catch (e) {}
    refreshUndo();
  }
  function refreshUndo() { $('btnUndo').disabled = S.undo.length === 0; }
  $('btnUndo').addEventListener('click', function () {
    if (!S.undo.length) return;
    pctx.putImageData(S.undo.pop(), 0, 0);
    AudioFX.playPop(340);
    refreshUndo(); queueSave();
  });

  // =======================================================================
  // 13. DRAWING ENGINE (stay-inside-the-lines + mistake detection)
  // =======================================================================
  function regionAt(x, y) {
    var W = CANVAS_W, H = CANVAS_H, xi = Math.max(0, Math.min(W - 1, Math.round(x))), yi = Math.max(0, Math.min(H - 1, Math.round(y)));
    var id = S.map[yi * W + xi];
    if (id >= 0) return id;
    for (var rad = 2; rad <= 12; rad += 2) {
      for (var a = 0; a < 8; a++) {
        var px = Math.round(xi + Math.cos(a * Math.PI / 4) * rad), py = Math.round(yi + Math.sin(a * Math.PI / 4) * rad);
        if (px < 0 || py < 0 || px >= W || py >= H) continue;
        id = S.map[py * W + px];
        if (id >= 0) return id;
      }
    }
    return 0;
  }

  // Alpha mask of the region being colored, grown a few pixels so color reaches under the outline
  function buildRegionMask(id) {
    var img = rrctx.createImageData(CANVAS_W, CANVAS_H), d = img.data, map = S.map, N = map.length, i;
    for (i = 0; i < N; i++) if (map[i] === id) d[i * 4 + 3] = 255;
    rrctx.putImageData(img, 0, 0);
    rmctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
    rmctx.drawImage(regionRaw, 0, 0);
    for (i = 0; i < 8; i++) {
      rmctx.drawImage(regionRaw, Math.cos(i * Math.PI / 4) * 3, Math.sin(i * Math.PI / 4) * 3);
      rmctx.drawImage(regionRaw, Math.cos(i * Math.PI / 4 + 0.39) * 1.6, Math.sin(i * Math.PI / 4 + 0.39) * 1.6);
    }
  }

  function insideRegion(x, y, tol) {
    var W = CANVAS_W, H = CANVAS_H;
    for (var k = 0; k < 9; k++) {
      var px = Math.round(x + (k ? Math.cos(k * Math.PI / 4) * tol : 0)), py = Math.round(y + (k ? Math.sin(k * Math.PI / 4) * tol : 0));
      if (px < 0 || py < 0 || px >= W || py >= H) continue;
      var id = S.map[py * W + px];
      if (id === S.regionId || id === -1) return true;
    }
    return false;
  }

  function strokeSegment(x0, y0, x1, y1) {
    var pad = S.size / 2 + 3;
    var bx = Math.max(0, Math.floor(Math.min(x0, x1) - pad)), by = Math.max(0, Math.floor(Math.min(y0, y1) - pad));
    var bw = Math.min(CANVAS_W, Math.ceil(Math.max(x0, x1) + pad)) - bx, bh = Math.min(CANVAS_H, Math.ceil(Math.max(y0, y1) + pad)) - by;
    if (bw <= 0 || bh <= 0) return;

    function line(ctx) {
      ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.lineWidth = S.size;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1 + 0.01, y1 + 0.01); ctx.stroke();
    }

    if (S.eraser) {
      pctx.save(); pctx.globalCompositeOperation = 'destination-out'; pctx.strokeStyle = '#000'; line(pctx); pctx.restore();
      return;
    }

    // Color only lands inside the shape the stroke started in
    sctx.save();
    sctx.beginPath(); sctx.rect(bx, by, bw, bh); sctx.clip();
    sctx.clearRect(bx, by, bw, bh);
    sctx.strokeStyle = S.color; line(sctx);
    sctx.globalCompositeOperation = 'destination-in';
    sctx.drawImage(regionMask, bx, by, bw, bh, bx, by, bw, bh);
    sctx.restore();
    pctx.drawImage(scratch, bx, by, bw, bh, bx, by, bw, bh);
    S.hasPaint = true;

    // Went outside the lines? Flash it red and count a mistake.
    var tol = S.mode === 'strict' ? 3 : 14;
    if (!insideRegion(x1, y1, tol)) {
      sctx.save();
      sctx.beginPath(); sctx.rect(bx, by, bw, bh); sctx.clip();
      sctx.clearRect(bx, by, bw, bh);
      sctx.strokeStyle = 'rgba(239,68,68,0.6)'; line(sctx);
      sctx.globalCompositeOperation = 'destination-out';
      sctx.drawImage(regionMask, bx, by, bw, bh, bx, by, bw, bh);
      sctx.restore();
      mctx.drawImage(scratch, bx, by, bw, bh, bx, by, bw, bh);
      sctx.clearRect(bx, by, bw, bh);
      showMistakeLayer();
      registerMistake();
    }
  }

  var mistakeTimer = null, mistakeClearTimer = null;
  function showMistakeLayer() {
    clearTimeout(mistakeTimer); clearTimeout(mistakeClearTimer);
    mistakeCanvas.style.transition = 'none';
    mistakeCanvas.style.opacity = '1';
    mistakeTimer = setTimeout(function () {
      mistakeCanvas.style.transition = 'opacity ' + MISTAKE_FADE_MS + 'ms ease';
      mistakeCanvas.style.opacity = '0';
      mistakeClearTimer = setTimeout(function () {
        mctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
        mistakeCanvas.style.transition = 'none';
        mistakeCanvas.style.opacity = '1';
      }, MISTAKE_FADE_MS + 30);
    }, MISTAKE_DURATION_MS);
  }

  var lastClient = { x: 0, y: 0 };
  function registerMistake() {
    var now = Date.now();
    if (now - S.lastPenalty < PENALTY_COOLDOWN_MS) return;
    S.lastPenalty = now;
    S.mistakes++;
    refreshStatus();
    AudioFX.playBoing();
    viewport.classList.remove('penalty-flash');
    void viewport.offsetWidth;
    viewport.classList.add('penalty-flash');
    setTimeout(function () { viewport.classList.remove('penalty-flash'); }, 400);
    var vr = viewport.getBoundingClientRect();
    var b = document.createElement('div');
    b.className = 'oops-bubble';
    b.textContent = OOPS_PHRASES[Math.floor(Math.random() * OOPS_PHRASES.length)];
    b.style.left = Math.max(60, Math.min(vr.width - 60, lastClient.x - vr.left)) + 'px';
    b.style.top = Math.max(50, lastClient.y - vr.top) + 'px';
    $('bubbleLayer').appendChild(b);
    setTimeout(function () { if (b.parentNode) b.parentNode.removeChild(b); }, 1000);
  }

  function canvasPoint(e) {
    var r = paintCanvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * CANVAS_W / r.width, y: (e.clientY - r.top) * CANVAS_H / r.height };
  }

  var panStart = null;
  paintCanvas.addEventListener('pointerdown', function (e) {
    if (S.pointerId !== null || !S.page) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    S.pointerId = e.pointerId;
    try { paintCanvas.setPointerCapture(e.pointerId); } catch (err) {}
    lastClient.x = e.clientX; lastClient.y = e.clientY;
    if (S.panMode && S.zoomIdx > 0) {
      panStart = { x: e.clientX, y: e.clientY, px: S.panX, py: S.panY };
      viewport.classList.add('is-panning');
      return;
    }
    AudioFX.getCtx();
    var p = canvasPoint(e);
    pushUndo();
    S.drawing = true;
    if (!S.eraser) { S.regionId = regionAt(p.x, p.y); buildRegionMask(S.regionId); }
    S.lastX = p.x; S.lastY = p.y;
    strokeSegment(p.x, p.y, p.x, p.y);
  });
  paintCanvas.addEventListener('pointermove', function (e) {
    if (e.pointerId !== S.pointerId) return;
    e.preventDefault();
    lastClient.x = e.clientX; lastClient.y = e.clientY;
    if (panStart) {
      S.panX = panStart.px + (e.clientX - panStart.x);
      S.panY = panStart.py + (e.clientY - panStart.y);
      applyZoom();
      return;
    }
    if (!S.drawing) return;
    var evs = (e.getCoalescedEvents && e.getCoalescedEvents()) || [];
    if (!evs.length) evs = [e];
    for (var i = 0; i < evs.length; i++) {
      var p = canvasPoint(evs[i]);
      strokeSegment(S.lastX, S.lastY, p.x, p.y);
      S.lastX = p.x; S.lastY = p.y;
    }
  });
  function endPointer(e) {
    if (e.pointerId !== S.pointerId) return;
    S.pointerId = null;
    if (panStart) { panStart = null; viewport.classList.remove('is-panning'); return; }
    if (S.drawing) { S.drawing = false; queueSave(); }
  }
  paintCanvas.addEventListener('pointerup', endPointer);
  paintCanvas.addEventListener('pointercancel', endPointer);
  paintCanvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  // =======================================================================
  // 14. ZOOM, PAN & FULLSCREEN
  // =======================================================================
  function applyZoom() {
    var s = ZOOM_LEVELS[S.zoomIdx], vw = viewport.clientWidth, vh = viewport.clientHeight;
    var mx = (s - 1) * vw / 2, my = (s - 1) * vh / 2;
    S.panX = Math.max(-mx, Math.min(mx, S.panX));
    S.panY = Math.max(-my, Math.min(my, S.panY));
    if (S.zoomIdx === 0) S.panMode = false;
    transformLayer.style.transform = 'translate(' + S.panX + 'px,' + S.panY + 'px) scale(' + s + ')';
    $('zoomReadout').textContent = Math.round(s * 100) + '%';
    $('btnZoomOut').disabled = S.zoomIdx === 0;
    $('btnZoomIn').disabled = S.zoomIdx === ZOOM_LEVELS.length - 1;
    $('btnZoomReset').classList.toggle('visible', S.zoomIdx > 0);
    $('btnPanMode').classList.toggle('visible', S.zoomIdx > 0);
    $('btnPanMode').classList.toggle('active', S.panMode);
    $('btnPanMode').textContent = S.panMode ? '🖍️ Color' : '✋ Move';
    viewport.classList.toggle('pan-mode', S.panMode);
  }
  $('btnZoomIn').addEventListener('click', function () { if (S.zoomIdx < ZOOM_LEVELS.length - 1) { S.zoomIdx++; AudioFX.playPop(640); applyZoom(); } });
  $('btnZoomOut').addEventListener('click', function () { if (S.zoomIdx > 0) { S.zoomIdx--; AudioFX.playPop(420); applyZoom(); } });
  $('btnZoomReset').addEventListener('click', function () { S.zoomIdx = 0; S.panX = 0; S.panY = 0; AudioFX.playPop(380); applyZoom(); });
  $('btnPanMode').addEventListener('click', function () { S.panMode = !S.panMode; AudioFX.playPop(500); applyZoom(); });
  window.addEventListener('resize', function () { if (S.page) applyZoom(); });

  $('btnFullscreen').addEventListener('click', function () {
    var el = document.documentElement;
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    } else if (el.requestFullscreen || el.webkitRequestFullscreen) {
      var p = (el.requestFullscreen || el.webkitRequestFullscreen).call(el);
      if (p && p.catch) p.catch(function () { toast('Fullscreen is not available here.'); });
    } else {
      toast('Fullscreen is not available here.');
    }
  });
  function onFullscreenChange() {
    var on = !!(document.fullscreenElement || document.webkitFullscreenElement);
    document.body.classList.toggle('is-fullscreen', on);
    $('fullscreenLabel').textContent = on ? 'Exit' : 'Fullscreen';
    $('btnFullscreen').classList.toggle('active', on);
    setTimeout(applyZoom, 60);
  }
  document.addEventListener('fullscreenchange', onFullscreenChange);
  document.addEventListener('webkitfullscreenchange', onFullscreenChange);

  // =======================================================================
  // 15. "I'M DONE!" REPORT CARD + CONFETTI
  // =======================================================================
  var GRADE_MESSAGES = [
    'Superstar Artist! Perfect inside the lines!', 'Amazing work! So neat!', 'Awesome coloring!',
    'Great job! Looking good!', 'Nice work! Keep practicing!', 'Good try! Watch those lines!', 'Fun colors! Try going slower next time!'
  ];
  function finalImage() {
    var c = makeCanvas(), cx = c.getContext('2d');
    cx.fillStyle = '#ffffff'; cx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    cx.drawImage(paintCanvas, 0, 0); cx.drawImage(lineCanvas, 0, 0);
    return c.toDataURL('image/png');
  }
  $('btnDone').addEventListener('click', function () {
    var gi = gradeIndex(), grade = GRADES[gi];
    if (!S.hasPaint) { toast('Color something first!'); AudioFX.playPop(300); return; }
    S.done = true;
    if (!S.grade || GRADE_RANK[grade] > GRADE_RANK[S.grade]) S.grade = grade;
    S.dirty = true; saveNow();
    $('doneKicker').textContent = S.profile.name + "'s Report Card • " + S.page.name;
    $('doneGradeBadge').textContent = grade;
    $('doneGradeBadge').style.background = GRADE_COLORS[gi];
    $('doneStars').innerHTML = starsHtml(GRADE_STARS[gi]);
    $('doneModalTitle').textContent = GRADE_MESSAGES[gi];
    $('doneMistakes').textContent = S.mistakes;
    $('doneMode').textContent = S.mode === 'strict' ? '🔴 Strict' : '🟢 Easy';
    $('donePreviewImg').src = finalImage();
    $('doneModal').classList.add('open');
    AudioFX.playFanfare();
    AudioFX.speak('Great job, ' + S.profile.name + '! You got ' + grade.replace('+', ' plus').replace('-', ' minus') + '!');
    launchConfetti();
  });
  $('btnKeepColoring').addEventListener('click', function () { $('doneModal').classList.remove('open'); });
  $('btnPickAnother').addEventListener('click', function () { $('doneModal').classList.remove('open'); backToGallery(); });
  $('btnModalSave').addEventListener('click', function () {
    var a = document.createElement('a');
    a.href = finalImage();
    a.download = (S.profile.name + ' - ' + S.page.name).replace(/[^\w \-]/g, '') + '.png';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    toast('Picture saved!');
  });

  var confettiRAF = null;
  function launchConfetti() {
    var c = $('confettiCanvas'), cx = c.getContext('2d'), parts = [], i, t0 = Date.now();
    c.width = window.innerWidth; c.height = window.innerHeight;
    for (i = 0; i < 150; i++) {
      parts.push({
        x: Math.random() * c.width, y: -20 - Math.random() * c.height * 0.5,
        vx: (Math.random() - 0.5) * 4, vy: 2 + Math.random() * 4, s: 6 + Math.random() * 8,
        rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3, col: CRAYONS[Math.floor(Math.random() * CRAYONS.length)].hex
      });
    }
    cancelAnimationFrame(confettiRAF);
    (function frame() {
      cx.clearRect(0, 0, c.width, c.height);
      if (Date.now() - t0 > 3600) return;
      parts.forEach(function (p) {
        p.x += p.vx; p.y += p.vy; p.vy += 0.05; p.rot += p.vr;
        cx.save(); cx.translate(p.x, p.y); cx.rotate(p.rot);
        cx.fillStyle = p.col; cx.fillRect(-p.s / 2, -p.s / 3, p.s, p.s * 0.66);
        cx.restore();
      });
      confettiRAF = requestAnimationFrame(frame);
    })();
  }

  // =======================================================================
  // 16. BACKUP: EXPORT / IMPORT (move pictures between devices)
  // =======================================================================
  // Stars and drawings from the drawing app, one entry per kid.
  function exportDrawings() {
    var out = {};
    profiles.forEach(function (p) {
      try {
        var saved = JSON.parse(localStorage.getItem(DRAW_KEY + p.id));
        if (saved) out[p.id] = saved;
      } catch (e) {}
    });
    return out;
  }

  // Merges backed-up drawings into this device: the higher star count wins for each
  // picture, and drawings this device does not have yet are added. Nothing is removed.
  function importDrawings(all) {
    var added = 0;
    Object.keys(all || {}).forEach(function (kidId) {
      var theirs = all[kidId];
      if (!theirs || typeof theirs !== 'object') return;
      if (!profiles.some(function (p) { return p.id === kidId; })) return;
      try {
        var mine = JSON.parse(localStorage.getItem(DRAW_KEY + kidId)) || {};
        mine.progress = mine.progress || {};
        mine.gallery = Array.isArray(mine.gallery) ? mine.gallery : [];
        Object.keys(theirs.progress || {}).forEach(function (lesson) {
          var before = mine.progress[lesson] || 0;
          mine.progress[lesson] = Math.max(before, theirs.progress[lesson] || 0);
          if (Sync && mine.progress[lesson] > before) Sync.touch('star:' + kidId + ':' + lesson);
        });
        var have = {};
        mine.gallery.forEach(function (g) { have[g.id] = true; });
        (Array.isArray(theirs.gallery) ? theirs.gallery : []).forEach(function (g) {
          if (!g || !g.id || !Array.isArray(g.strokes) || have[g.id]) return;
          mine.gallery.push(g); added++;
          if (Sync) Sync.touch('drawing:' + kidId + ':' + g.id);
        });
        mine.gallery.sort(function (a, b) { return (a.date || 0) - (b.date || 0); });
        localStorage.setItem(DRAW_KEY + kidId, JSON.stringify(mine));
      } catch (e) {}
    });
    return added;
  }

  function exportBackup() {
    saveNow();
    Promise.all([DB.getAll('profiles'), DB.getAll('artworks'), DB.getAll('paints'), DB.getAll('customPages')]).then(function (res) {
      var data = { app: 'TheColoringBook', version: 1, exported: Date.now(), profiles: res[0], artworks: res[1], paints: res[2], customPages: res[3], drawings: exportDrawings() };
      var blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
      var url = URL.createObjectURL(blob), a = document.createElement('a'), d = new Date();
      function two(n) { return (n < 10 ? '0' : '') + n; }
      a.href = url;
      a.download = 'coloring-book-backup-' + d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()) + '.json';
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
      toast('Backup saved: ' + res[1].length + (res[1].length === 1 ? ' picture' : ' pictures'));
    });
  }

  // Merges a backup into this device. For each picture the most recently colored version wins,
  // so importing never replaces newer work with older work.
  function importBackup(file) {
    var reader = new FileReader();
    reader.onerror = function () { toast('Could not read that file.'); };
    reader.onload = function () {
      var data;
      try { data = JSON.parse(reader.result); } catch (e) { data = null; }
      if (!data || data.app !== 'TheColoringBook' || !Array.isArray(data.artworks)) { toast('That is not a Coloring Book backup file.'); return; }
      var jobs = [], added = 0, paints = {}, pagesToAdd = [];
      (data.paints || []).forEach(function (p) { if (p && p.key) paints[p.key] = p; });
      (data.profiles || []).forEach(function (p) {
        if (!p || !p.id || !p.name || isDefaultProfile(p.id)) return;
        if (profiles.some(function (x) { return x.id === p.id; })) return;
        profiles.push(p); jobs.push(DB.put('profiles', p));
      });
      (data.customPages || []).forEach(function (c) {
        if (!c || !c.key || !c.dataURL || PAGE_BY_ID[c.key]) return;
        jobs.push(DB.put('customPages', c)); pagesToAdd.push(c);
      });
      data.artworks.forEach(function (a) {
        if (!a || !a.key || !paints[a.key]) return;
        var local = ART[a.key];
        if (local && (local.updated || 0) >= (a.updated || 0)) return;
        ART[a.key] = a; added++;
        jobs.push(DB.put('artworks', a), DB.put('paints', paints[a.key]));
      });
      Object.keys(paints).forEach(function (k) {
        if (!/\|backup$/.test(k)) return;
        jobs.push(DB.get('paints', k).then(function (have) { if (!have) return DB.put('paints', paints[k]); }));
      });
      Promise.all(jobs).then(function () { return Promise.all(pagesToAdd.map(addCustomPage)); }).then(function () {
        added += importDrawings(data.drawings);
        renderProfiles();
        AudioFX.playChime();
        toast(added === 0 ? 'Nothing new in that backup. This device is already up to date.' : 'Imported ' + added + (added === 1 ? ' picture!' : ' pictures!'));
      });
    };
    reader.readAsText(file);
  }
  $('btnExport').addEventListener('click', exportBackup);
  $('btnImport').addEventListener('click', function () { $('importInput').click(); });
  $('importInput').addEventListener('change', function () {
    if (this.files && this.files[0]) importBackup(this.files[0]);
    this.value = '';
  });

  // =======================================================================
  // 17. BOOT
  // =======================================================================
  function boot() {
    renderPalette();
    refreshMuteButtons();
    profiles = DEFAULT_PROFILES.slice();
    renderProfiles();
    DB.open().then(function () {
      if (!DB.db) toast('Heads up: this browser is blocking saved pictures.');
      return Promise.all([DB.getAll('profiles'), DB.getAll('artworks'), DB.getAll('customPages')]);
    }).then(function (res) {
      res[0].forEach(function (p) { if (!isDefaultProfile(p.id) && p.name) profiles.push(p); });
      res[1].forEach(function (a) { if (a && a.key) ART[a.key] = a; });
      return Promise.all(res[2].sort(function (a, b) { return a.key < b.key ? -1 : 1; }).map(addCustomPage));
    }).then(function () {
      return takeDrawingToColor();
    }).then(function (drawnPage) {
      renderProfiles();
      route(drawnPage);
      if (Sync) { Sync.onApplied(reloadFromDisk); Sync.start(); }
    });
  }

  // ---------- Family sync: fresh data arrived from another device ----------
  // sync.js has already written it to the database. Read it back into memory
  // and redraw whichever list is on screen. A page being colored is left alone.
  function reloadFromDisk() {
    return Promise.all([DB.getAll('profiles'), DB.getAll('artworks'), DB.getAll('customPages')]).then(function (res) {
      profiles = DEFAULT_PROFILES.slice();
      res[0].forEach(function (p) { if (!isDefaultProfile(p.id) && p.name) profiles.push(p); });
      var fresh = {};
      res[1].forEach(function (a) { if (a && a.key) fresh[a.key] = a; });
      ART = fresh;
      var stored = {};
      res[2].forEach(function (c) { stored[c.key] = c; });
      CUSTOM_PAGES = CUSTOM_PAGES.filter(function (pg) {
        if (stored[pg.id]) return true;
        delete PAGE_BY_ID[pg.id];
        return false;
      });
      var added = res[2].filter(function (c) { return !PAGE_BY_ID[c.key]; }).sort(function (a, b) { return a.key < b.key ? -1 : 1; });
      return Promise.all(added.map(addCustomPage));
    }).then(function () {
      var active = ['profileScreen', 'hubScreen', 'galleryScreen', 'workspaceScreen'].filter(function (id) { return $(id).classList.contains('active'); })[0];
      if (S.profile && !profiles.some(function (p) { return p.id === S.profile.id; }) && active !== 'workspaceScreen') {
        S.profile = null;   // this kid was removed on another device
        renderProfiles(); showView('profileScreen');
        return;
      }
      if (active === 'profileScreen') renderProfiles();
      else if (active === 'hubScreen') showHub();
      else if (active === 'galleryScreen') { var y = window.scrollY || 0; renderGallery(); window.scrollTo(0, y); }
    });
  }

  // ---------- Family sync: the grown-ups' panel ----------
  (function () {
    function ago(ms) {
      var min = Math.round((Date.now() - ms) / 60000);
      if (min < 1) return 'just now';
      if (min < 60) return min + (min === 1 ? ' minute ago' : ' minutes ago');
      var h = Math.round(min / 60);
      return h < 24 ? h + (h === 1 ? ' hour ago' : ' hours ago') : Math.round(h / 24) + ' days ago';
    }
    function describe(s) {
      var waiting = s.waiting ? ' ' + s.waiting + (s.waiting === 1 ? ' change is' : ' changes are') + ' waiting to upload.' : '';
      if (s.mode === 'unset') return 'Family sync is not set up for this app yet. Everything is saved on this device only. The README explains how to set it up.';
      if (s.mode === 'off') return 'Off on this device. Everything is saved on this device only.';
      if (s.mode === 'syncing') return 'Syncing now...';
      if (s.mode === 'offline') return 'On, but there is no internet right now. Everything is saved on this device and will upload later.' + waiting;
      if (s.mode === 'denied') return 'The cloud did not accept this family password. Check that it matches the one in your database rules.';
      if (s.mode === 'error') return 'The cloud could not be reached properly (' + s.error + '). Everything is still saved on this device.' + waiting;
      return 'On. ' + (s.last ? 'Last synced ' + ago(s.last) + '.' : 'Not synced yet.') + waiting;
    }
    function refresh() {
      var s = Sync ? Sync.status() : { mode: 'unset', waiting: 0 };
      var on = s.mode !== 'unset' && s.mode !== 'off';
      $('syncStatus').textContent = describe(s);
      $('syncSetup').style.display = s.mode === 'off' ? 'block' : 'none';
      $('btnSyncOn').style.display = s.mode === 'off' ? 'inline-flex' : 'none';
      $('btnSyncNow').style.display = on ? 'inline-flex' : 'none';
      $('btnSyncOff').style.display = on ? 'inline-flex' : 'none';
      $('btnSync').textContent = '☁️ Family Sync' + (s.mode === 'unset' ? '' : on ? (s.mode === 'denied' || s.mode === 'error' ? ': Problem' : s.mode === 'offline' ? ': Offline' : ': On') : ': Off');
    }
    $('btnSync').addEventListener('click', function () { refresh(); $('syncModal').classList.add('open'); });
    $('btnSyncClose').addEventListener('click', function () { $('syncModal').classList.remove('open'); });
    $('btnSyncOn').addEventListener('click', function () {
      if (!Sync.turnOn($('syncPassword').value)) { toast('Use at least 8 letters or numbers.'); $('syncPassword').focus(); return; }
      $('syncPassword').value = '';
      refresh();
    });
    $('syncPassword').addEventListener('keydown', function (e) { if (e.key === 'Enter') $('btnSyncOn').click(); });
    $('btnSyncNow').addEventListener('click', function () { Sync.syncNow(); });
    $('btnSyncOff').addEventListener('click', function () { Sync.turnOff(); refresh(); });
    if (Sync) Sync.onStatus(refresh);
    refresh();
  })();

  // ---------- Draw & Color: arriving from the drawing app ----------
  // "Color it" in the drawing app leaves the drawing here as line art.
  // It joins My Pictures like an uploaded page, and opens straight away.
  var PENDING_KEY = 'dc_pending_page';
  function takeDrawingToColor() {
    var rec = null;
    try {
      rec = JSON.parse(sessionStorage.getItem(PENDING_KEY));
      sessionStorage.removeItem(PENDING_KEY);
    } catch (e) {}
    if (!rec || !rec.key || !rec.dataURL || !/^data:image\//.test(rec.dataURL)) return Promise.resolve(null);
    if (PAGE_BY_ID[rec.key]) return Promise.resolve(PAGE_BY_ID[rec.key]);   // colored before: keep that coloring
    rec = { key: String(rec.key), name: String(rec.name || 'My Drawing').slice(0, 24), dataURL: rec.dataURL };
    DB.put('customPages', rec);
    return addCustomPage(rec);
  }

  // index.html#hub and index.html#color skip "Who's playing?" for the kid already chosen.
  function route(drawnPage) {
    var where = (window.location.hash || '').replace(/^#/, '');
    if (!where && !drawnPage) return;
    try { history.replaceState(null, '', window.location.pathname + window.location.search); } catch (e) {}
    var kid = rememberedKid();
    if (!kid) return;
    setProfile(kid);
    if (drawnPage) { S.filter = 'custom'; openPage(drawnPage); }
    else if (where === 'color') openColoring();
    else showHub();
  }

  // Works without internet after the first visit. The drawing app is a separate
  // page, so its files are fetched and kept here too, ready before it is first opened.
  if ('serviceWorker' in navigator && /^https?:$/.test(window.location.protocol)) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').then(function () {
        return navigator.serviceWorker.ready;
      }).then(function (reg) {
        var files = performance.getEntriesByType('resource')
          .map(function (r) { return r.name; })
          .filter(function (url) { return url.indexOf(window.location.origin) === 0; });
        files.push(window.location.href.split('#')[0]);
        return fetch('draw/index.html').then(function (res) { return res.text(); }).then(function (html) {
          files.push('draw/index.html');
          files.push('helicopter-hills.html');
          html.replace(/(?:src|href)="([^"#:]+\.(?:js|css))"/g, function (all, path) { files.push('draw/' + path); });
          if (reg.active) reg.active.postMessage({ keep: files });
        });
      }).catch(function () {});
    });
  }

        boot();
})();
