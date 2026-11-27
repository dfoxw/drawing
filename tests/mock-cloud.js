// A stand-in for the cloud database, for tests. It answers the same three
// requests that sync/sync.js sends to Firestore (commit, runQuery, batchGet),
// in the same shapes, and keeps everything in memory.
'use strict';
const http = require('node:http');

function createMockCloud({ projectId = 'demo', allow = () => true } = {}) {
  const docs = new Map();        // document name -> { fields, t }
  const counts = { commit: 0, runQuery: 0, batchGet: 0, writes: 0, reads: 0 };
  const root = `projects/${projectId}/databases/(default)/documents`;
  let clock = 0;

  // The cloud's own clock, in microseconds, never repeating between commits.
  function now() {
    clock = Math.max(clock + 1, Date.now() * 1000);
    return clock;
  }
  function iso(micros) {
    const ms = Math.floor(micros / 1000);
    return new Date(ms).toISOString().replace('Z', String(micros % 1000).padStart(3, '0') + 'Z');
  }
  function familyOf(name) {
    const m = new RegExp('^' + root.replace(/[()]/g, '\\$&') + '/families/([^/]+)/items/.+$').exec(name);
    return m ? m[1] : null;
  }
  function denied(res) { send(res, 403, { error: { code: 403, status: 'PERMISSION_DENIED', message: 'Missing or insufficient permissions.' } }); }
  function send(res, code, body) {
    res.writeHead(code, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
    res.end(JSON.stringify(body));
  }

  const server = http.createServer((req, res) => {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'POST', 'Access-Control-Allow-Headers': 'Content-Type' });
      res.end();
      return;
    }
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      const path = decodeURIComponent(req.url.split('?')[0]);
      let body;
      try { body = JSON.parse(raw); } catch (e) { send(res, 400, { error: { code: 400, message: 'bad JSON' } }); return; }
      if (req.method !== 'POST' || !path.startsWith('/v1/' + root)) { send(res, 404, { error: { code: 404 } }); return; }
      const action = path.slice(('/v1/' + root).length);

      if (action === ':commit') {
        counts.commit++;
        const writes = body.writes || [];
        for (const w of writes) {
          const fam = w.update && familyOf(w.update.name);
          if (!fam) { send(res, 400, { error: { code: 400, message: 'bad document name ' + (w.update && w.update.name) } }); return; }
          if (!allow(fam)) { denied(res); return; }
          const f = w.update.fields || {};
          if (typeof (f.u && f.u.integerValue) !== 'string' || typeof (f.x && f.x.booleanValue) !== 'boolean' || typeof (f.d && f.d.stringValue) !== 'string') {
            send(res, 400, { error: { code: 400, message: 'bad field types' } }); return;
          }
          if (JSON.stringify(f).length > 1048576) { send(res, 400, { error: { code: 400, message: 'document too large' } }); return; }
        }
        const t = now(); // every write in one commit gets the same cloud time, as in the real thing
        for (const w of writes) {
          const fields = Object.assign({}, w.update.fields);
          for (const tr of w.updateTransforms || []) {
            if (tr.setToServerValue === 'REQUEST_TIME') fields[tr.fieldPath] = { timestampValue: iso(t) };
          }
          docs.set(w.update.name, { fields, t });
          counts.writes++;
        }
        send(res, 200, { writeResults: writes.map(() => ({ updateTime: iso(t) })), commitTime: iso(t) });
        return;
      }

      if (action === ':batchGet') {
        counts.batchGet++;
        const names = body.documents || [];
        if (names.some((n) => !familyOf(n))) { send(res, 400, { error: { code: 400, message: 'bad document name' } }); return; }
        if (names.some((n) => !allow(familyOf(n)))) { denied(res); return; }
        send(res, 200, names.map((name) => {
          const doc = docs.get(name);
          counts.reads++;
          return doc ? { found: { name, fields: doc.fields }, readTime: iso(now()) } : { missing: name, readTime: iso(now()) };
        }));
        return;
      }

      const q = /^\/families\/([^/:]+):runQuery$/.exec(action);
      if (q) {
        counts.runQuery++;
        if (!allow(q[1])) { denied(res); return; }
        const sq = body.structuredQuery || {};
        if (!sq.from || sq.from[0].collectionId !== 'items') { send(res, 400, { error: { code: 400, message: 'bad query' } }); return; }
        const prefix = `${root}/families/${q[1]}/items/`;
        let rows = [...docs.entries()].filter(([name]) => name.startsWith(prefix)).map(([name, doc]) => ({ name, doc }));
        rows.sort((a, b) => a.doc.t - b.doc.t || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
        if (sq.startAt) {
          const [s, ref] = sq.startAt.values;
          const after = (r) => { const rs = r.doc.fields.s.timestampValue; return rs > s.timestampValue || (rs === s.timestampValue && r.name > ref.referenceValue); };
          rows = rows.filter((r) => (sq.startAt.before ? true : after(r)));
        }
        if (sq.limit) rows = rows.slice(0, sq.limit);
        counts.reads += Math.max(1, rows.length);
        const pick = sq.select ? sq.select.fields.map((f) => f.fieldPath) : null;
        const readTime = iso(now());
        send(res, 200, rows.length ? rows.map((r) => {
          const fields = {};
          Object.keys(r.doc.fields).forEach((k) => { if (!pick || pick.includes(k)) fields[k] = r.doc.fields[k]; });
          return { document: { name: r.name, fields }, readTime };
        }) : [{ readTime }]);
        return;
      }

      send(res, 404, { error: { code: 404, message: 'unknown action ' + action } });
    });
  });

  return {
    server,
    counts,
    /** Item ids stored for a family, with a D suffix on the deleted ones. */
    ids(family) {
      const prefix = `${root}/families/${family}/items/`;
      return [...docs.entries()].filter(([n]) => n.startsWith(prefix)).map(([n, d]) => n.slice(prefix.length) + (d.fields.x.booleanValue ? ' D' : '')).sort();
    },
  };
}

module.exports = { createMockCloud };
