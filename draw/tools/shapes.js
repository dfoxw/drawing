// Geometry for turning coloring pages into drawing lessons.
// A coloring page is a stack of filled shapes: later shapes cover earlier ones.
// A drawing lesson needs only the outlines that can still be seen, as SVG paths.
'use strict';

const TAU = Math.PI * 2;

/* ---- each shape as a list of segments (the same shapes color/color.js draws) ---- */
// Segments: ['M',x,y] ['L',x,y] ['Q',cx,cy,x,y] ['C',c1x,c1y,c2x,c2y,x,y]
//           ['A',cx,cy,rx,ry,rot,a1,a2,ccw] (an arc given by its centre) ['Z']

function segmentsOf(cmd) {
  const t = cmd[0];
  if (t === 'rr') {
    const [x, y, w, h] = cmd.slice(1), r = Math.min(cmd[5] || 12, w / 2, h / 2);
    return [['M', x + r, y], ['L', x + w - r, y], ['Q', x + w, y, x + w, y + r], ['L', x + w, y + h - r],
      ['Q', x + w, y + h, x + w - r, y + h], ['L', x + r, y + h], ['Q', x, y + h, x, y + h - r], ['L', x, y + r], ['Q', x, y, x + r, y], ['Z']];
  }
  if (t === 'c') {
    // Start at the top and go round the way a hand does.
    return [['M', cmd[1], cmd[2] - cmd[3]], ['A', cmd[1], cmd[2], cmd[3], cmd[3], 0, -Math.PI / 2, -Math.PI / 2 - TAU, true], ['Z']];
  }
  if (t === 'e') {
    const rot = cmd[5] || 0, a = -Math.PI / 2;
    const sx = cmd[1] + cmd[3] * Math.cos(a) * Math.cos(rot) - cmd[4] * Math.sin(a) * Math.sin(rot);
    const sy = cmd[2] + cmd[3] * Math.cos(a) * Math.sin(rot) + cmd[4] * Math.sin(a) * Math.cos(rot);
    return [['M', sx, sy], ['A', cmd[1], cmd[2], cmd[3], cmd[4], rot, a, a - TAU, true], ['Z']];
  }
  if (t === 'p') {
    const out = [['M', cmd[1], cmd[2]]];
    for (let i = 3; i < cmd.length; i += 2) out.push(['L', cmd[i], cmd[i + 1]]);
    return out.concat([['Z']]);
  }
  if (t === 's') {
    const [cx, cy, or, ir] = cmd.slice(1), rot = cmd[5] !== undefined ? cmd[5] : -Math.PI / 2, out = [];
    for (let k = 0; k < 10; k++) {
      const rad = k % 2 === 0 ? or : ir, a = rot + (k * Math.PI) / 5;
      out.push([k ? 'L' : 'M', cx + Math.cos(a) * rad, cy + Math.sin(a) * rad]);
    }
    return out.concat([['Z']]);
  }
  if (t === 'cl') {
    const x = cmd[1], y = cmd[2], s = cmd[3] || 1;
    return [['M', x - 45 * s, y + 20 * s], ['Q', x - 75 * s, y + 20 * s, x - 75 * s, y - 4 * s], ['Q', x - 75 * s, y - 28 * s, x - 42 * s, y - 28 * s],
      ['Q', x - 28 * s, y - 56 * s, x + 8 * s, y - 54 * s], ['Q', x + 44 * s, y - 52 * s, x + 52 * s, y - 24 * s],
      ['Q', x + 80 * s, y - 24 * s, x + 80 * s, y], ['Q', x + 80 * s, y + 20 * s, x + 50 * s, y + 20 * s], ['Z']];
  }
  if (t === 'a') {
    const [cx, cy, r, a1] = cmd.slice(1);
    let a2 = cmd[5];
    while (a2 < a1) a2 += TAU; // canvas arcs run clockwise from a1 to a2
    return [['M', cx + Math.cos(a1) * r, cy + Math.sin(a1) * r], ['A', cx, cy, r, r, 0, a1, a2, false], ['Z']];
  }
  if (t === 'sc') {
    const [cx, cy, r1, r2] = cmd.slice(1), n = (cmd[5] || 12) * 2, out = [];
    for (let m = 0; m < n; m++) {
      const ang = (m * TAU) / n, rr = m % 2 === 0 ? r1 : r2;
      out.push([m ? 'L' : 'M', cx + Math.cos(ang) * rr, cy + Math.sin(ang) * rr]);
    }
    return out.concat([['Z']]);
  }
  if (t === 'w') {
    const yb = cmd[1] || 458, amp = cmd[2] || 28, out = [['M', 46, yb]];
    for (let wx = 46; wx < 754; wx += 118) out.push(['Q', wx + 59, yb - amp, wx + 118, yb]);
    return out.concat([['L', 754, 536], ['L', 46, 536], ['Z']]);
  }
  if (t === 'ar') {
    const [cx, cy, ro, ri] = cmd.slice(1);
    return [['M', cx - ro, cy], ['A', cx, cy, ro, ro, 0, Math.PI, TAU, false], ['L', cx + ri, cy], ['A', cx, cy, ri, ri, 0, 0, -Math.PI, true], ['Z']];
  }
  if (t === 'h') {
    const [x, y, s] = cmd.slice(1);
    return [['M', x, y + s * 0.95], ['C', x - s * 1.6, y - s * 0.05, x - s * 0.8, y - s * 1.2, x, y - s * 0.4],
      ['C', x + s * 0.8, y - s * 1.2, x + s * 1.6, y - s * 0.05, x, y + s * 0.95], ['Z']];
  }
  throw new Error('Cannot draw shape type "' + t + '"');
}

/** The small details drawn on top of a page (eyes, smiles, lines), as open segment lists. */
function detailSegments(d) {
  const t = d[0];
  if (t === 'eye' || t === 'dot') {
    const r = t === 'eye' ? (d[3] || 9) * 0.7 : d[3] || 5;
    return [segmentsOf(['c', d[1], d[2], r]).slice(0, 2)];
  }
  if (t === 'smile') { const r = d[3] || 18; return [arcSegments(d[1], d[2], r, 0.2, Math.PI - 0.2)]; }
  if (t === 'arc') return [arcSegments(d[1], d[2], d[3], d[4], d[5])];
  if (t === 'line') return [[['M', d[1], d[2]], ['L', d[3], d[4]]]];
  if (t === 'rays') {
    const n = d[5] || 10, out = [];
    for (let i = 0; i < n; i++) {
      const a = (i * TAU) / n;
      out.push([['M', d[1] + Math.cos(a) * d[3], d[2] + Math.sin(a) * d[3]], ['L', d[1] + Math.cos(a) * d[4], d[2] + Math.sin(a) * d[4]]]);
    }
    return out;
  }
  return []; // the coloring book ignores detail types it does not know, and so does this
}
function arcSegments(cx, cy, r, a1, a2) {
  while (a2 < a1) a2 += TAU;
  return [['M', cx + Math.cos(a1) * r, cy + Math.sin(a1) * r], ['A', cx, cy, r, r, 0, a1, a2, false]];
}

/* ---- segments to points ---- */

function arcPoint(s, a) {
  const [, cx, cy, rx, ry, rot] = s;
  return [cx + rx * Math.cos(a) * Math.cos(rot) - ry * Math.sin(a) * Math.sin(rot), cy + rx * Math.cos(a) * Math.sin(rot) + ry * Math.sin(a) * Math.cos(rot)];
}

/** A segment list as a run of points. Closed lists do not repeat their first point. */
function flatten(segs) {
  const pts = [];
  let x = 0, y = 0;
  for (const s of segs) {
    if (s[0] === 'M' || s[0] === 'L') { x = s[1]; y = s[2]; pts.push([x, y]); }
    else if (s[0] === 'Q') {
      for (let i = 1; i <= 10; i++) { const t = i / 10, u = 1 - t; pts.push([u * u * x + 2 * u * t * s[1] + t * t * s[3], u * u * y + 2 * u * t * s[2] + t * t * s[4]]); }
      x = s[3]; y = s[4];
    } else if (s[0] === 'C') {
      for (let i = 1; i <= 16; i++) {
        const t = i / 16, u = 1 - t;
        pts.push([u * u * u * x + 3 * u * u * t * s[1] + 3 * u * t * t * s[3] + t * t * t * s[5], u * u * u * y + 3 * u * u * t * s[2] + 3 * u * t * t * s[4] + t * t * t * s[6]]);
      }
      x = s[5]; y = s[6];
    } else if (s[0] === 'A') {
      const span = s[7] - s[6], n = Math.max(4, Math.ceil(Math.abs(span) / (Math.PI / 30)));
      for (let i = 1; i <= n; i++) pts.push(arcPoint(s, s[6] + (span * i) / n));
      [x, y] = pts[pts.length - 1];
    }
  }
  const closed = segs[segs.length - 1][0] === 'Z';
  if (closed && pts.length > 1) {
    const a = pts[0], b = pts[pts.length - 1];
    if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.01) pts.pop();
  }
  return { pts, closed };
}

function inside(poly, x, y) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/** Points along a run, about `step` apart, keeping every corner. */
function resample(pts, closed, step) {
  const out = [], n = pts.length, last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const a = pts[i], b = pts[(i + 1) % n], len = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.round(len / step));
    for (let j = 0; j < k; j++) out.push([a[0] + ((b[0] - a[0]) * j) / k, a[1] + ((b[1] - a[1]) * j) / k]);
  }
  if (!closed) out.push(pts[n - 1]);
  return out;
}

/** Thin a run of points to its corners and curves (Ramer-Douglas-Peucker). */
function simplify(pts, eps) {
  if (pts.length < 3) return pts.slice();
  const keep = new Uint8Array(pts.length), stack = [[0, pts.length - 1]];
  keep[0] = keep[pts.length - 1] = 1;
  while (stack.length) {
    const [a, b] = stack.pop();
    let worst = -1, far = eps;
    const dx = pts[b][0] - pts[a][0], dy = pts[b][1] - pts[a][1], len2 = dx * dx + dy * dy;
    for (let i = a + 1; i < b; i++) {
      const px = pts[i][0] - pts[a][0], py = pts[i][1] - pts[a][1];
      const t = len2 ? Math.max(0, Math.min(1, (px * dx + py * dy) / len2)) : 0;
      const d = Math.hypot(px - t * dx, py - t * dy);
      if (d > far) { far = d; worst = i; }
    }
    if (worst > 0) { keep[worst] = 1; stack.push([a, worst], [worst, b]); }
  }
  return pts.filter((p, i) => keep[i]);
}

/**
 * The parts of shape `index`'s outline that later shapes do not cover.
 * Returns { whole: true } when all of it shows, or { runs: [points, ...] }.
 */
function visibleOutline(shapes, index) {
  const { pts } = flatten(segmentsOf(shapes[index]));
  const later = shapes.slice(index + 1).map((s) => flatten(segmentsOf(s)).pts);
  const samples = resample(pts, true, 1.5);
  let seen = samples.map(([x, y]) => !later.some((poly) => inside(poly, x, y)));
  // Edges that only touch another shape flicker between seen and hidden: smooth that out.
  const n = seen.length;
  seen = seen.map((v, i) => { let c = 0; for (let k = -3; k <= 3; k++) c += seen[(i + k + n) % n] ? 1 : 0; return c >= 4; });
  if (seen.every(Boolean)) return { whole: true, runs: [] };
  if (!seen.some(Boolean)) return { whole: false, runs: [] };
  const runs = [], start = seen.findIndex((v, i) => v && !seen[(i - 1 + n) % n]);
  let run = null;
  for (let k = 0; k < n; k++) {
    const i = (start + k) % n;
    if (seen[i]) { if (!run) runs.push((run = [])); run.push(samples[i]); } else run = null;
  }
  const long = runs.filter((r) => r.length * 1.5 >= 10).map((r) => simplify(r, 0.45));
  return { whole: false, runs: long };
}

/* ---- to SVG path text, moved and scaled onto the lesson's page ---- */

function num(n) { return String(Math.round(n * 10) / 10); }

function svgPath(segs, T) {
  const X = (x) => num(T.dx + x * T.k), Y = (y) => num(T.dy + y * T.k);
  let out = '';
  for (const s of segs) {
    if (s[0] === 'M' || s[0] === 'L') out += s[0] + X(s[1]) + ' ' + Y(s[2]) + ' ';
    else if (s[0] === 'Q') out += 'Q' + X(s[1]) + ' ' + Y(s[2]) + ' ' + X(s[3]) + ' ' + Y(s[4]) + ' ';
    else if (s[0] === 'C') out += 'C' + X(s[1]) + ' ' + Y(s[2]) + ' ' + X(s[3]) + ' ' + Y(s[4]) + ' ' + X(s[5]) + ' ' + Y(s[6]) + ' ';
    else if (s[0] === 'A') {
      // An SVG arc cannot go all the way round in one piece, so long arcs are cut in two.
      const span = s[7] - s[6], parts = Math.abs(span) > Math.PI * 1.01 ? 2 : 1;
      // A tilted oval looks the same turned half way round, so the tilt is kept between 0 and 180.
      const rot = num(((((s[5] || 0) * 180) / Math.PI) % 180 + 180) % 180), sweep = span > 0 ? 1 : 0;
      for (let i = 1; i <= parts; i++) {
        const [ex, ey] = arcPoint(s, s[6] + (span * i) / parts);
        const big = Math.abs(span / parts) > Math.PI ? 1 : 0;
        out += 'A' + num(s[3] * T.k) + ' ' + num(s[4] * T.k) + ' ' + rot + ' ' + big + ' ' + sweep + ' ' + X(ex) + ' ' + Y(ey) + ' ';
      }
    } else if (s[0] === 'Z') out += 'Z ';
  }
  return out.trim();
}

function svgRun(points, T) {
  return points.map((p, i) => (i ? 'L' : 'M') + num(T.dx + p[0] * T.k) + ' ' + num(T.dy + p[1] * T.k)).join(' ');
}

module.exports = { segmentsOf, detailSegments, flatten, visibleOutline, svgPath, svgRun, simplify };
