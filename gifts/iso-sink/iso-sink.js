#!/usr/bin/env node
/* iso-sink.js — a dependency-free gift that draws a lattice in isometric: one
   SVG, or the same picture as a list of faces, from the lattice and nothing else.

   WHY THIS EXISTS. A game whose view is redrawn by hand to match its model
   drifts from it (StarCraft kept a square engine under isometric art and paid in
   every algorithm that crossed the seam). Here the picture is a pure function of
   the lattice: the same lattice draws the same bytes, and an edit to one cell
   changes only the faces of that cell and the two neighbours that look at it.

   THE PROJECTION (2:1 isometric, integer pixels). View coordinates (x, y, z):
     X = (x - y) * 8        Y = (x + y) * 4 - z * 8
   so a block's top is a diamond 16 wide and 8 tall and its sides are 8 tall. The
   viewer looks from +x, +y, +z: the visible faces of a block are its top, its
   +y face (drawn on the LEFT) and its +x face (drawn on the RIGHT).

   THE VIEW. `turn` k in 0..3 turns the lot 90 degrees k times about the vertical
   (the editor's eye turns in 90-degree steps). With n = the lot's side:
     k=0: x = c,         y = r        k=1: x = n-1-r, y = c
     k=2: x = n-1-c,     y = n-1-r    k=3: x = r,     y = n-1-c
   Faces carry the lattice cell [r, c], never the view's.

   WHAT IS DRAWN. Only exposed faces. A run's top is exposed when no run starts
   where it ends; a side is exposed where the neighbouring column in that
   direction is empty, outside the lot, or outside the window. Side faces are
   merged over maximal heights of one run; tops are one per run. Ground sides
   are soil (the plan's cut faces). With `cut` z, everything at or above z is cut
   away and a run that crossed z shows a SECTION face at z: the inside of the lot
   at that height (the editor's build plane).

   PAINT ORDER (back to front, exact for unit-footprint columns): by x + y, then
   x, then the face's base height, then left, right, top. Columns on one
   diagonal touch only at an edge, so they never overlap.

   EDGE: iso-sink draws a lattice's exposed faces in a fixed 2:1 isometric
   projection with flat face shading; it does NOT light a scene (no sun, shadow
   or weather), does NOT draw in perspective, does NOT choose a building's
   style or colours beyond a fixed owner palette, and does NOT change the
   lattice.

   Zero dependencies. MIT. Node or browser.
*/
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 1;
const HX = 8, HY = 4, VZ = 8;                       // half-width, half-height of a top, height of a block, in px
const MAX_COLUMNS = 65536;                          // resource bound: columns drawn per call (a 256 x 256 window)
const PALETTE = ['#b8574a', '#4f7ca8', '#c99a3b', '#5d6470', '#8a6fa8', '#c47a9c', '#4c9a96', '#cfa86b'];
const GRASS = '#6f9a4f', SOIL = '#8c6b49', SECTION = '#e8e2d4';
const SHADE = { top: 100, left: 82, right: 66 };    // percent of the base colour: form, not light
const ORDER = { left: 0, right: 1, top: 2 };

function no(reason, extra) { return Object.assign({ ok: false, reason }, extra || {}); }
function isInt(x) { return Number.isSafeInteger(x); }

/* readLattice(text) — the lattice gift's canonical string (lattice B3.1), read with the checks a renderer needs */
function readLattice(text) {
  let d;
  try { d = JSON.parse(text); } catch (e) { return no('lattice-not-json'); }
  if (!d || typeof d !== 'object' || d.v !== 1) return no('lattice-version');
  const n = d.side;
  if (!isInt(n) || n < 1) return no('lattice-side');
  if (!Array.isArray(d.z) || d.z.length !== 2 || !isInt(d.z[0]) || !isInt(d.z[1]) || !(d.z[0] < d.z[1])) return no('lattice-z');
  const [zMin, zMax] = d.z;
  if (!Array.isArray(d.ground) || d.ground.length !== n) return no('lattice-ground');
  const cols = new Array(n * n);
  for (let r = 0; r < n; r++) {
    const row = d.ground[r];
    if (!Array.isArray(row) || row.length !== n) return no('lattice-ground');
    for (let c = 0; c < n; c++) {
      const h = row[c];
      if (!isInt(h) || h < zMin || h > zMax) return no('lattice-ground', { r, c });
      cols[r * n + c] = h > zMin ? [[zMin, h, 'ground']] : [];
    }
  }
  if (!Array.isArray(d.solids)) return no('lattice-solids');
  for (const s of d.solids) {
    if (!Array.isArray(s) || s.length !== 5) return no('lattice-solids');
    const [r, c, lo, hi, o] = s;
    if (!isInt(r) || !isInt(c) || r < 0 || c < 0 || r >= n || c >= n) return no('lattice-solids');
    if (!isInt(lo) || !isInt(hi) || !(lo < hi) || hi > zMax || typeof o !== 'string' || o === 'ground' || !o) return no('lattice-run', { r, c });
    const col = cols[r * n + c];
    const below = col.length ? col[col.length - 1][1] : zMin;
    if (lo < below) return no('lattice-run', { r, c });
    col.push([lo, hi, o]);
  }
  return { ok: true, lattice: { side: n, zMin, zMax, cols } };
}

function toLattice(k, n, x, y) {
  if (k === 0) return [y, x];
  if (k === 1) return [n - 1 - x, y];
  if (k === 2) return [n - 1 - y, n - 1 - x];
  return [x, n - 1 - y];
}

function fnv(s) { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0; }
function colourOf(owner, face, section) {
  const base = section ? SECTION : owner === 'ground' ? (face === 'top' ? GRASS : SOIL) : PALETTE[fnv(owner) % PALETTE.length];
  const pct = section ? 100 : SHADE[face];
  const ch = (i) => Math.floor(parseInt(base.slice(1 + 2 * i, 3 + 2 * i), 16) * pct / 100);
  return '#' + [0, 1, 2].map((i) => ch(i).toString(16).padStart(2, '0')).join('');
}

function P(x, y, z) { return [(x - y) * HX, (x + y) * HY - z * VZ]; }

/* subtract the union of runs `cover` from [lo, hi): the exposed intervals, in order */
function exposed(lo, hi, cover) {
  const out = [];
  let at = lo;
  for (const [a, b] of cover) {
    if (b <= at) continue;
    if (a >= hi) break;
    if (a > at) out.push([at, Math.min(a, hi)]);
    at = Math.max(at, b);
    if (at >= hi) break;
  }
  if (at < hi) out.push([at, hi]);
  return out;
}

/* faces(text, opts) — the picture as data: {ok, faces: [{cell, face, owner, section, z, pts}], bounds} */
function faces(text, opts) {
  opts = opts || {};
  const got = typeof text === 'string' ? readLattice(text) : no('lattice-not-json');
  if (!got.ok) return got;
  const L = got.lattice, n = L.side;
  const k = opts.turn === undefined ? 0 : opts.turn;
  if (!isInt(k) || k < 0 || k > 3) return no('turn-not-0-to-3');
  const cut = opts.cut === undefined ? null : opts.cut;
  if (cut !== null && (!isInt(cut) || cut <= L.zMin || cut > L.zMax)) return no('cut-out-of-band');
  let win = opts.window === undefined ? [0, 0, n] : opts.window;   // [r0, c0, size] in lattice cells
  if (!Array.isArray(win) || win.length !== 3 || !win.every(isInt) || win[2] < 1 || win[0] < 0 || win[1] < 0 ||
      win[0] + win[2] > n || win[1] + win[2] > n) return no('window-outside-lot');
  if (win[2] * win[2] > MAX_COLUMNS) return no('window-beyond-limit');
  const [r0, c0, m] = win;
  const inWin = (r, c) => r >= r0 && c >= c0 && r < r0 + m && c < c0 + m;
  const top = cut === null ? L.zMax : cut;
  const runsAt = (r, c) => {                               // the column's runs clipped below the cut
    const out = [];
    for (const [lo, hi, o] of L.cols[r * n + c]) { if (lo >= top) break; out.push([lo, Math.min(hi, top), o, hi > top]); }
    return out;
  };
  const list = [];
  for (let r = r0; r < r0 + m; r++) for (let c = c0; c < c0 + m; c++) {
    // this column's view position
    let x, y;
    if (k === 0) { x = c; y = r; } else if (k === 1) { x = n - 1 - r; y = c; } else if (k === 2) { x = n - 1 - c; y = n - 1 - r; } else { x = r; y = n - 1 - c; }
    const runs = runsAt(r, c);
    const side = (dx, dy) => {
      const [nr, nc] = toLattice(k, n, x + dx, y + dy);
      if (x + dx >= n || y + dy >= n || !inWin(nr, nc)) return [];
      return runsAt(nr, nc);
    };
    const coverX = side(1, 0), coverY = side(0, 1);
    for (let i = 0; i < runs.length; i++) {
      const [lo, hi, o, crossed] = runs[i];
      for (const [z0, z1] of exposed(lo, hi, coverY))
        list.push({ x, y, cell: [r, c], face: 'left', owner: o, section: false, z: [z0, z1],
          pts: [P(x, y + 1, z1), P(x + 1, y + 1, z1), P(x + 1, y + 1, z0), P(x, y + 1, z0)] });
      for (const [z0, z1] of exposed(lo, hi, coverX))
        list.push({ x, y, cell: [r, c], face: 'right', owner: o, section: false, z: [z0, z1],
          pts: [P(x + 1, y, z1), P(x + 1, y + 1, z1), P(x + 1, y + 1, z0), P(x + 1, y, z0)] });
      const next = runs[i + 1];
      if (!next || next[0] > hi)
        list.push({ x, y, cell: [r, c], face: 'top', owner: o, section: crossed, z: [hi, hi],
          pts: [P(x, y, hi), P(x + 1, y, hi), P(x + 1, y + 1, hi), P(x, y + 1, hi)] });
    }
  }
  list.sort((a, b) => (a.x + a.y) - (b.x + b.y) || a.x - b.x || a.z[0] - b.z[0] || ORDER[a.face] - ORDER[b.face]);
  let minX = 0, minY = 0, maxX = 0, maxY = 0, first = true;
  for (const f of list) for (const [X, Y] of f.pts) {
    if (first) { minX = maxX = X; minY = maxY = Y; first = false; }
    if (X < minX) minX = X; if (X > maxX) maxX = X; if (Y < minY) minY = Y; if (Y > maxY) maxY = Y;
  }
  return { ok: true, faces: list.map((f) => ({ cell: f.cell, face: f.face, owner: f.owner, section: f.section, z: f.z, pts: f.pts })),
    bounds: [minX, minY, maxX - minX, maxY - minY] };
}

/* svg(text, opts) — the picture: one polygon per face in paint order, grouped by lattice cell (data-cell="r,c") */
function svg(text, opts) {
  const res = faces(text, opts);
  if (!res.ok) return res;
  const [bx, by, bw, bh] = res.bounds;
  const pad = 2;
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${bx - pad} ${by - pad} ${bw + 2 * pad} ${bh + 2 * pad}" width="${bw + 2 * pad}" height="${bh + 2 * pad}" shape-rendering="crispEdges">`];
  let open = null;
  for (const f of res.faces) {
    const key = f.cell[0] + ',' + f.cell[1];
    if (key !== open) { if (open !== null) out.push('</g>'); out.push(`<g data-cell="${key}">`); open = key; }
    out.push(`<polygon points="${f.pts.map((p) => p[0] + ',' + p[1]).join(' ')}" fill="${colourOf(f.owner, f.face, f.section)}"/>`);
  }
  if (open !== null) out.push('</g>');
  out.push('</svg>');
  return { ok: true, svg: out.join('\n') + '\n', count: res.faces.length };
}

/* faceLines(res) — the faces as JSONL, one canonical line each, for diffing two renders (jsonl-diff's input) */
function faceLines(res) {
  return res.faces.map((f) => JSON.stringify({ cell: f.cell, face: f.face, owner: f.owner, section: f.section, z: f.z, pts: f.pts }));
}

const api = { VERSION, HX, HY, VZ, MAX_COLUMNS, PALETTE, readLattice, faces, svg, faceLines, colourOf };

if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['iso-sink'] = api; }

const HELP = `iso-sink — a lattice drawn in isometric, as SVG or as faces (MIT, zero dependencies)

  node iso-sink.js [--turn K] [--cut Z] [--window R0,C0,N] [--faces] < lattice.json
      --turn K       turn the lot 90 degrees K times (0..3)
      --cut Z        cut away everything at or above height Z; show the section at Z
      --window ...   draw only the N x N cells from (R0, C0) (at most ${MAX_COLUMNS} columns)
      --faces        print the faces as JSONL in paint order instead of SVG
  lattice.json is the lattice gift's canonical string: node lattice.js fold < acts.jsonl | node iso-sink.js

Exit: 0 ok · 3 refused (the reason as one JSON line on stderr) · 2 usage.
Edge: iso-sink draws a lattice's exposed faces in a fixed 2:1 isometric projection with flat face shading; it does NOT light a scene (no sun, shadow or weather), does NOT draw in perspective, does NOT choose a building's style or colours beyond a fixed owner palette, and does NOT change the lattice.`;

function main(argv) {
  if (argv.includes('--help') || argv.includes('-h')) { process.stdout.write(HELP + '\n'); return 0; }
  const opts = {};
  const val = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };
  const num = (s) => (s !== undefined && /^-?[0-9]+$/.test(s) ? Number(s) : NaN);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--faces') continue;
    if (a === '--turn' || a === '--cut' || a === '--window') { i++; continue; }
    process.stderr.write(HELP + '\n'); return 2;
  }
  if (val('--turn') !== undefined) opts.turn = num(val('--turn'));
  if (val('--cut') !== undefined) opts.cut = num(val('--cut'));
  if (val('--window') !== undefined) opts.window = String(val('--window')).split(',').map(num);
  const text = require('fs').readFileSync(0, 'utf8').replace(/\n$/, '');
  if (argv.includes('--faces')) {
    const res = faces(text, opts);
    if (!res.ok) { process.stderr.write(JSON.stringify(res) + '\n'); return 3; }
    const lines = faceLines(res);
    if (lines.length) process.stdout.write(lines.join('\n') + '\n');
    return 0;
  }
  const res = svg(text, opts);
  if (!res.ok) { process.stderr.write(JSON.stringify(res) + '\n'); return 3; }
  process.stdout.write(res.svg);
  return 0;
}

// exitCode, never process.exit(): exit() ends node before a piped stdout drains (lattice D9)
if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) process.exitCode = main(process.argv.slice(2));
})();
