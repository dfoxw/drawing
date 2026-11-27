/*
 * Family sync: keeps every device's stars, drawings and colored pages the same.
 *
 * Everything is always saved on the device first, so the app works with no
 * internet. When there is internet, changes are uploaded and other devices'
 * changes are downloaded. Both pages of the app (the home/coloring page and
 * the drawing app) load this file.
 *
 * What is shared, one "item" each:
 *   kid:<kid id>                   a kid added on the Who's playing screen
 *   art:<kid id>|<page id>         one colored page (its grade and its paint)
 *   page:<page id>                 one picture in My Pictures
 *   star:<kid id>:<lesson id>      the level reached on one drawing lesson
 *   drawing:<kid id>:<drawing id>  one finished drawing
 *
 * For each item the newest change wins. Stars are the exception: the higher
 * level wins, so two devices can never cost a kid a star. Deleting something
 * leaves a marker behind, so it is deleted everywhere and does not come back.
 *
 * The cloud side is a Firestore database, reached with plain web requests:
 *   families/<family password>/items/<item id>  =  { u, x, d, s }
 *     u  when the item last changed (device clock, milliseconds)
 *     x  true if the item was deleted
 *     d  the item itself, as text
 *     s  when the cloud received it (cloud clock) - used to ask "what is new?"
 */
(function () {
  'use strict';

  var CONFIG = window.DC_SYNC_CONFIG || {};
  var ENDPOINT = (CONFIG.endpoint || 'https://firestore.googleapis.com/v1').replace(/\/$/, '');
  var PROJECT = CONFIG.projectId || '';
  var API_KEY = CONFIG.apiKey || '';

  var FAMILY_KEY = 'dc_sync_family';   // the family password, on this device
  var STATE_KEY = 'dc_sync_state';     // what this device knows about every item
  var DRAW_KEY = 'lets-draw-v1:';      // + kid id: the drawing app's data for that kid
  var DB_NAME = 'TheColoringBookDB_v1';
  var DB_STORES = ['profiles', 'artworks', 'paints', 'customPages'];

  var DRAW_CAP = 40;          // drawings kept on a device per kid (same as the drawing app)
  var MAX_ITEM = 900000;      // the cloud holds about a million characters per item
  var LIST_PAGE = 300;        // "what is new?" answers per request
  var GET_CHUNK = 8;          // items downloaded per request
  var PUSH_ITEMS = 20;        // items uploaded per request...
  var PUSH_CHARS = 3000000;   // ...or this much text, whichever comes first

  // Flags kept with each item's time in the state.
  var DELETED = 1, DIRTY = 2, TOO_BIG = 4;

  /* ---- small storage helpers ---------------------------------------- */

  function lsGet(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
  function lsSet(key, value) { try { localStorage.setItem(key, value); return true; } catch (e) { return false; } }
  function lsDel(key) { try { localStorage.removeItem(key); } catch (e) { /* nothing to remove */ } }

  var state = null;
  function blankState() { return { cursor: null, last: 0, items: {} }; }
  function loadState() {
    if (state) return state;
    state = blankState();
    try {
      var saved = JSON.parse(lsGet(STATE_KEY));
      if (saved && saved.items) state = saved;
    } catch (e) { /* start fresh */ }
    return state;
  }
  function saveState() { lsSet(STATE_KEY, JSON.stringify(loadState())); }

  /* ---- the coloring book's database ---------------------------------- */
  // Opened here as well as by the coloring book, the same way, so either page can sync.

  var dbPromise = null;
  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve) {
      if (!window.indexedDB) { resolve(null); return; }
      try {
        var req = indexedDB.open(DB_NAME, 2);
        req.onupgradeneeded = function (e) {
          var db = e.target.result;
          DB_STORES.forEach(function (name) {
            if (!db.objectStoreNames.contains(name)) {
              db.createObjectStore(name, { keyPath: name === 'profiles' ? 'id' : 'key' });
            }
          });
        };
        req.onsuccess = function (e) { resolve(e.target.result); };
        req.onerror = function () { resolve(null); };
        req.onblocked = function () { resolve(null); };
      } catch (err) { resolve(null); }
    });
    return dbPromise;
  }

  function dbRun(store, mode, work) {
    return openDB().then(function (db) {
      if (!db) return null;
      return new Promise(function (resolve) {
        try {
          var tx = db.transaction(store, mode), req = work(tx.objectStore(store));
          if (mode === 'readonly') {
            req.onsuccess = function () { resolve(req.result === undefined ? null : req.result); };
            req.onerror = function () { resolve(null); };
          } else {
            tx.oncomplete = function () { resolve(true); };
            tx.onerror = tx.onabort = function () { resolve(false); };
          }
        } catch (err) { resolve(null); }
      });
    });
  }
  function dbGet(store, key) { return dbRun(store, 'readonly', function (s) { return s.get(key); }); }
  function dbKeys(store) { return dbRun(store, 'readonly', function (s) { return s.getAllKeys(); }).then(function (k) { return k || []; }); }
  function dbPut(store, obj) { return dbRun(store, 'readwrite', function (s) { return s.put(obj); }); }
  function dbDel(store, key) { return dbRun(store, 'readwrite', function (s) { return s.delete(key); }); }

  /* ---- the drawing app's data ----------------------------------------- */

  var drawWriteHooks = [];
  function readDraw(kid) {
    var blob = null;
    try { blob = JSON.parse(lsGet(DRAW_KEY + kid)); } catch (e) { /* treat as empty */ }
    blob = blob && typeof blob === 'object' ? blob : {};
    if (!blob.progress || typeof blob.progress !== 'object') blob.progress = {};
    if (!Array.isArray(blob.gallery)) blob.gallery = [];
    return blob;
  }
  function writeDraw(kid, blob) {
    lsSet(DRAW_KEY + kid, JSON.stringify(blob));
    // The drawing app keeps a copy in memory; tell it the copy is stale.
    drawWriteHooks.forEach(function (fn) { fn(kid); });
  }
  function drawKids() {
    var kids = [];
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var key = localStorage.key(i);
        if (key && key.indexOf(DRAW_KEY) === 0) kids.push(key.slice(DRAW_KEY.length));
      }
    } catch (e) { /* no storage */ }
    return kids;
  }

  /* ---- items: reading and writing each kind ---------------------------- */

  function parseId(id) {
    var cut = id.indexOf(':'), kind = id.slice(0, cut), rest = id.slice(cut + 1);
    if (kind === 'star' || kind === 'drawing') {
      var c = rest.indexOf(':');
      return { kind: kind, kid: rest.slice(0, c), key: rest.slice(c + 1) };
    }
    return { kind: kind, key: rest };
  }

  /** This device's copy of an item as text, or null if it is not here. */
  function readLocal(id) {
    var it = parseId(id);
    if (it.kind === 'art') {
      return Promise.all([dbGet('artworks', it.key), dbGet('paints', it.key)]).then(function (r) {
        return r[0] && r[1] && r[1].data ? JSON.stringify({ meta: r[0], paint: r[1].data }) : null;
      });
    }
    if (it.kind === 'page') {
      return dbGet('customPages', it.key).then(function (r) {
        return r && r.dataURL ? JSON.stringify({ name: r.name, dataURL: r.dataURL }) : null;
      });
    }
    if (it.kind === 'kid') {
      return dbGet('profiles', it.key).then(function (r) { return r ? JSON.stringify(r) : null; });
    }
    if (it.kind === 'star') {
      var level = readDraw(it.kid).progress[it.key];
      return Promise.resolve(level ? JSON.stringify({ level: level }) : null);
    }
    if (it.kind === 'drawing') {
      var found = readDraw(it.kid).gallery.filter(function (g) { return g.id === it.key; })[0];
      return Promise.resolve(found ? JSON.stringify(found) : null);
    }
    return Promise.resolve(null);
  }

  /** Put another device's version of an item on this device. `text` null means it was deleted. */
  function writeLocal(id, text) {
    var it = parseId(id), data = null;
    if (text) { try { data = JSON.parse(text); } catch (e) { return Promise.resolve(false); } }

    if (it.kind === 'art') {
      if (!data) return Promise.all([dbDel('artworks', it.key), dbDel('paints', it.key)]);
      // Only pictures stored as data are accepted, never a web address.
      if (!data.meta || !/^data:image\//.test(data.paint || '')) return Promise.resolve(false);
      if (data.meta.thumb && !/^data:image\//.test(data.meta.thumb)) data.meta.thumb = null;
      data.meta.key = it.key;
      return Promise.all([dbPut('artworks', data.meta), dbPut('paints', { key: it.key, data: data.paint })]);
    }
    if (it.kind === 'page') {
      if (!data) return dbDel('customPages', it.key);
      if (!/^data:image\//.test(data.dataURL || '')) return Promise.resolve(false);
      return dbPut('customPages', { key: it.key, name: String(data.name || 'My Picture'), dataURL: data.dataURL });
    }
    if (it.kind === 'kid') {
      if (!data) return dbDel('profiles', it.key);
      if (!data.name) return Promise.resolve(false);
      data.id = it.key;
      return dbPut('profiles', data);
    }
    if (it.kind === 'star') {
      var blob = readDraw(it.kid);
      if (data && data.level > 0) blob.progress[it.key] = Math.min(3, Math.floor(data.level));
      else delete blob.progress[it.key];
      writeDraw(it.kid, blob);
      return Promise.resolve(true);
    }
    if (it.kind === 'drawing') {
      var b = readDraw(it.kid);
      b.gallery = b.gallery.filter(function (g) { return g.id !== it.key; });
      if (data && Array.isArray(data.strokes)) {
        data.id = it.key;
        b.gallery.push(data);
        b.gallery.sort(function (x, y) { return (x.date || 0) - (y.date || 0); });
        // A device shows the newest few. Older ones stay in the cloud. The newest drawing
        // of every picture is kept, as in the drawing app (DrawApp.trimDrawings).
        while (b.gallery.length > DRAW_CAP) {
          var drop = 0;
          for (var i = 0; i < b.gallery.length; i++) {
            if (b.gallery.slice(i + 1).some(function (g) { return g.lesson === b.gallery[i].lesson; })) { drop = i; break; }
          }
          b.gallery.splice(drop, 1);
        }
      }
      writeDraw(it.kid, b);
      return Promise.resolve(true);
    }
    return Promise.resolve(false);
  }

  /* ---- noticing local changes ------------------------------------------ */

  /** Something changed on this device (or was deleted): upload it soon. */
  function touch(id, gone) {
    var st = loadState(), now = Date.now(), cur = st.items[id];
    st.items[id] = [cur && cur[0] >= now ? cur[0] + 1 : now, DIRTY | (gone ? DELETED : 0)];
    saveState();
    schedule(30000);
    announce();
  }

  /** The coloring book calls this whenever it writes to or deletes from its database. */
  function noteStore(store, key, gone) {
    if (!key || /\|backup$/.test(key)) return; // "Get My Picture Back" copies stay on the device
    if (store === 'artworks' || store === 'paints') touch('art:' + key, gone);
    else if (store === 'customPages') touch('page:' + key, gone);
    else if (store === 'profiles') touch('kid:' + key, gone);
  }

  /** A kid is being removed: their stars and drawings go everywhere. */
  function forgetDraw(kid) {
    var blob = readDraw(kid);
    Object.keys(blob.progress).forEach(function (lesson) { touch('star:' + kid + ':' + lesson, true); });
    blob.gallery.forEach(function (g) { touch('drawing:' + kid + ':' + g.id, true); });
  }

  /**
   * Things already on this device that the state has never heard of (made before
   * sync was turned on, or brought in by Import Backup) are queued for upload.
   * They keep their own dates, so an older copy never beats a newer one.
   */
  function adoptLocal() {
    var st = loadState();
    function adopt(id, when) { if (!st.items[id]) st.items[id] = [when || 1, DIRTY]; }

    drawKids().forEach(function (kid) {
      var blob = readDraw(kid);
      Object.keys(blob.progress).forEach(function (lesson) { adopt('star:' + kid + ':' + lesson, 1); });
      blob.gallery.forEach(function (g) { if (g && g.id) adopt('drawing:' + kid + ':' + g.id, g.date); });
    });

    return Promise.all([dbKeys('artworks'), dbKeys('customPages'), dbKeys('profiles')]).then(function (keys) {
      // The browser can throw the coloring database away on its own. If the state
      // remembers colored pages but the database is empty, download them all again.
      var remembered = Object.keys(st.items).filter(function (id) {
        return /^(art|page|kid):/.test(id) && !(st.items[id][1] & (DELETED | DIRTY));
      });
      if (remembered.length && !keys[0].length && !keys[1].length && !keys[2].length) {
        remembered.forEach(function (id) { delete st.items[id]; });
        st.cursor = null;
      }
      keys[1].forEach(function (k) { adopt('page:' + k, 1); });
      keys[2].forEach(function (k) { adopt('kid:' + k, 1); });
      var unknown = keys[0].filter(function (k) { return !st.items['art:' + k]; });
      return Promise.all(unknown.map(function (k) {
        return dbGet('artworks', k).then(function (a) { adopt('art:' + k, a && a.updated); });
      }));
    }).then(saveState);
  }

  /* ---- talking to the cloud --------------------------------------------- */

  function family() { return lsGet(FAMILY_KEY) || ''; }

  /** Tidy a typed password into the form used in the cloud: lowercase letters, numbers, dashes. */
  function tidyPassword(text) {
    return String(text || '').trim().toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9_-]/g, '');
  }

  function docRoot() { return 'projects/' + PROJECT + '/databases/(default)/documents'; }
  function docName(id) { return docRoot() + '/families/' + family() + '/items/' + id; }

  function ask(path, body) {
    var url = ENDPOINT + '/' + docRoot() + path + (API_KEY ? '?key=' + encodeURIComponent(API_KEY) : '');
    return fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (res) {
        if (res.ok) return res.json();
        var err = new Error('The cloud answered ' + res.status);
        err.status = res.status;
        err.denied = res.status === 401 || res.status === 403;
        throw err;
      });
  }

  /** Upload a batch of items. The cloud stamps each with its own clock. */
  function cloudPut(batch) {
    return ask(':commit', {
      writes: batch.map(function (it) {
        return {
          update: {
            name: docName(it.id),
            fields: {
              u: { integerValue: String(it.u) },
              x: { booleanValue: !!it.x },
              d: { stringValue: it.d || '' },
            },
          },
          updateTransforms: [{ fieldPath: 's', setToServerValue: 'REQUEST_TIME' }],
        };
      }),
    });
  }

  /** "What changed since I last asked?" Answers carry times only, not the items themselves. */
  function cloudList(cursor) {
    var query = {
      from: [{ collectionId: 'items' }],
      select: { fields: [{ fieldPath: 'u' }, { fieldPath: 'x' }, { fieldPath: 's' }] },
      orderBy: [
        { field: { fieldPath: 's' }, direction: 'ASCENDING' },
        { field: { fieldPath: '__name__' }, direction: 'ASCENDING' },
      ],
      limit: LIST_PAGE,
    };
    if (cursor) {
      query.startAt = { values: [{ timestampValue: cursor.s }, { referenceValue: cursor.name }], before: false };
    }
    return ask('/families/' + family() + ':runQuery', { structuredQuery: query }).then(function (rows) {
      return (rows || []).filter(function (r) { return r.document && r.document.fields && r.document.fields.s; }).map(function (r) {
        var f = r.document.fields;
        return {
          name: r.document.name,
          id: r.document.name.split('/items/')[1],
          u: Number((f.u && f.u.integerValue) || 0),
          x: !!(f.x && f.x.booleanValue),
          s: f.s.timestampValue,
        };
      });
    });
  }

  /** Download whole items by id. Returns { id: text }. */
  function cloudGet(ids) {
    return ask(':batchGet', { documents: ids.map(docName) }).then(function (rows) {
      var out = {};
      (rows || []).forEach(function (r) {
        if (!r.found || !r.found.fields) return;
        var d = r.found.fields.d;
        out[r.found.name.split('/items/')[1]] = (d && d.stringValue) || '';
      });
      return out;
    });
  }

  /* ---- one round of syncing ---------------------------------------------- */

  var appliedHooks = [], statusHooks = [];
  var mode = 'idle', lastError = '';   // idle: on, and not synced yet this visit

  function isSetUp() { return !!PROJECT; }
  function isOn() { return isSetUp() && !!family(); }

  function status() {
    var st = loadState(), waiting = 0;
    for (var id in st.items) if ((st.items[id][1] & DIRTY) && !(st.items[id][1] & TOO_BIG)) waiting++;
    return { mode: !isSetUp() ? 'unset' : !family() ? 'off' : mode, waiting: waiting, last: st.last || 0, error: lastError };
  }
  function announce() { var s = status(); statusHooks.forEach(function (fn) { fn(s); }); }
  function setMode(m, err) { mode = m; lastError = err && err.message ? err.message : ''; announce(); }

  /** Download: for each item the cloud has news of, take it if it is newer than ours. */
  function pull() {
    var st = loadState(), changed = [];

    function take(row, text) {
      var mine = st.items[row.id], it = parseId(row.id);
      // Stars only go up: keep the higher level from either side.
      if (it.kind === 'star' && text && mine && !(mine[1] & DELETED)) {
        var here = readDraw(it.kid).progress[it.key] || 0, there = 0;
        try { there = JSON.parse(text).level || 0; } catch (e) { /* treat as none */ }
        if (here > there) { st.items[row.id] = [Math.max(Date.now(), row.u + 1), DIRTY]; return Promise.resolve(); }
      }
      return writeLocal(row.id, text).then(function () {
        st.items[row.id] = [row.u, row.x ? DELETED : 0];
        changed.push(row.id);
      });
    }

    function onePage() {
      return cloudList(st.cursor).then(function (rows) {
        if (!rows.length) return null;
        var wanted = rows.filter(function (row) {
          var mine = st.items[row.id];
          if (!mine) return !row.x;                       // new to us (a deletion of something we never had is no news)
          if (parseId(row.id).kind === 'star' && !row.x && !(mine[1] & DELETED)) return row.u !== mine[0];
          return row.u > mine[0];                         // newer than ours wins; otherwise ours stands
        });
        var gone = wanted.filter(function (r) { return r.x; });
        var live = wanted.filter(function (r) { return !r.x; });
        var chain = Promise.all(gone.map(function (r) { return take(r, null); }));
        for (var i = 0; i < live.length; i += GET_CHUNK) {
          (function (chunk) {
            chain = chain.then(function () {
              return cloudGet(chunk.map(function (r) { return r.id; })).then(function (texts) {
                return Promise.all(chunk.map(function (r) { return texts[r.id] ? take(r, texts[r.id]) : null; }));
              });
            }).then(saveState);
          })(live.slice(i, i + GET_CHUNK));
        }
        return chain.then(function () {
          var last = rows[rows.length - 1];
          st.cursor = { s: last.s, name: last.name };
          saveState();
          return rows.length >= LIST_PAGE ? onePage() : null;
        });
      });
    }

    return onePage().then(function () {
      if (changed.length) appliedHooks.forEach(function (fn) { fn(changed); });
    });
  }

  /** Upload: everything changed here that the cloud has not got yet. */
  function push() {
    var st = loadState(), batch = [], size = 0, chain = Promise.resolve();
    var ids = Object.keys(st.items).filter(function (id) { return (st.items[id][1] & DIRTY) && !(st.items[id][1] & TOO_BIG); });

    function send() {
      if (!batch.length) return Promise.resolve();
      var sending = batch;
      batch = []; size = 0;
      return cloudPut(sending).then(function () {
        sending.forEach(function (it) {
          var m = st.items[it.id];
          if (m && m[0] === it.u) m[1] &= ~DIRTY; // unless it changed again while uploading
        });
        saveState();
        announce();
      });
    }

    ids.forEach(function (id) {
      chain = chain.then(function () {
        var m = st.items[id];
        if (!m || !(m[1] & DIRTY)) return null;
        var u = m[0];
        if (m[1] & DELETED) {
          batch.push({ id: id, u: u, x: true, d: '' });
          return batch.length >= PUSH_ITEMS ? send() : null;
        }
        return readLocal(id).then(function (text) {
          if (text == null) { m[1] &= ~DIRTY; return null; }       // no longer on this device: nothing to send
          if (text.length > MAX_ITEM) { m[1] |= TOO_BIG; return null; }
          var first = size + text.length > PUSH_CHARS ? send() : Promise.resolve();
          return first.then(function () {
            batch.push({ id: id, u: u, x: false, d: text });
            size += text.length;
            return batch.length >= PUSH_ITEMS ? send() : null;
          });
        });
      });
    });
    return chain.then(send).then(saveState);
  }

  var running = null, again = false;

  /** Sync now. Safe to call at any time; overlapping calls share one round. */
  function syncNow() {
    if (!isOn()) { announce(); return Promise.resolve(false); }
    if (running) { again = true; return running; }
    if (navigator.onLine === false) { setMode('offline'); return Promise.resolve(false); }
    setMode('syncing');
    running = adoptLocal().then(pull).then(push).then(function () {
      loadState().last = Date.now();
      saveState();
      setMode('ok');
      return true;
    }, function (err) {
      // No answer at all means no internet. An answer that says no means a setup problem.
      setMode(err && err.denied ? 'denied' : err && err.status ? 'error' : 'offline', err);
      return false;
    }).then(function (ok) {
      running = null;
      if (again) { again = false; return syncNow(); }
      return ok;
    });
    return running;
  }

  var timer = null, due = 0;
  function schedule(delay) {
    if (!isOn()) return;
    var at = Date.now() + delay;
    if (timer && due <= at) return; // something sooner is already planned
    clearTimeout(timer);
    due = at;
    timer = setTimeout(function () { timer = null; syncNow(); }, delay);
  }

  var started = false;
  function start() {
    if (started) return;
    started = true;
    window.addEventListener('online', function () { schedule(500); });
    window.addEventListener('offline', function () { if (isOn()) setMode('offline'); });
    document.addEventListener('visibilitychange', function () { if (!document.hidden) schedule(1000); });
    // A page brought back by the Back button has stale memory: read the state again.
    window.addEventListener('pageshow', function (e) { if (e.persisted) { state = null; schedule(500); } });
    setInterval(function () { if (!document.hidden) syncNow(); }, 90000);
    announce();
    schedule(800);
  }

  /* ---- what the two pages use --------------------------------------------- */

  window.DCSync = {
    isSetUp: isSetUp,
    isOn: isOn,
    status: status,
    family: family,
    tidyPassword: tidyPassword,

    /** Turn sync on for this device. Returns the tidied password, or '' if it is too short. */
    turnOn: function (password) {
      var tidy = tidyPassword(password);
      if (tidy.length < 8) return '';
      if (tidy !== family()) {
        // A different family's cloud: forget what we knew, and compare everything afresh.
        state = blankState();
        saveState();
        lsSet(FAMILY_KEY, tidy);
      }
      mode = 'idle';
      syncNow();
      return tidy;
    },

    /** Turn sync off on this device. Nothing is deleted, here or in the cloud. */
    turnOff: function () {
      lsDel(FAMILY_KEY);
      clearTimeout(timer); timer = null;
      mode = 'idle';
      announce();
    },

    touch: touch,
    noteStore: noteStore,
    forgetDraw: forgetDraw,
    syncNow: syncNow,
    soon: function () { schedule(1500); },
    start: start,
    onApplied: function (fn) { appliedHooks.push(fn); },
    onDrawWrite: function (fn) { drawWriteHooks.push(fn); },
    onStatus: function (fn) { statusHooks.push(fn); },
  };
})();
