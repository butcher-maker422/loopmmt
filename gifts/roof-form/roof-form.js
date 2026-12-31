#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// roof-form — the roof over a lattice outline, worked out from the outline and the form the player chose: flat, shed,
// hip or gable, exact at every half-block point, or an honest "can't roof" with the reason and the place.
//
// The Plat's workshop (plan §3.5): "Roofs are a form chosen on the box ... The roof is computed from the building's
// outline and the chosen form (the straight-skeleton family for hips and its gable variant), never hand-modelled, so
// adding a wing re-roofs correctly." §4's parts row: "an outline the form can't roof answers can't-roof with the reason".
//
// The math is the computational-geometry pack's lattice case (§5): on a rectilinear outline the hip roof is
// h(p) = pitch × d∞(p, boundary), the L-infinity distance to the nearest wall of any kind, courtyards included
// (DERIVED-1, -2); every height at a half-block point is an integer multiple of p/(2q) for a pitch p/q (DERIVED-3, -4),
// so nothing here is a float. A shed rises with distance from its low wall's line; a gable on a rectangle rises with
// distance from the nearer eave wall (the pack's §5.4, Laycock and Day's gable step, exact on rectangles only).
//
// Input: {"v": 1, "cells": [[r, c], ...], "form": "flat"|"shed"|"hip"|"gable"|"mansard"|"gambrel", "pitch": [p, q],
// "low": "n"|"e"|"s"|"w" (shed only, required), "ridge": "ns"|"ew" (gable only; default the long axis), "walls":
// [[r, c, side], ...] (hip only, v1.3: boundary edges that are walls, not eaves; the hip is then built on distance along
// the roof to the nearest eave, the roof-framing pack's DERIVED-R3 (3))}. Rows run down
// (north at the top), columns right. A cell is a unit square; the caller picks the unit (the Plat: blocks).
//
// Output: the bounding box's origin and size, and two readings. `n`: (2h+1) rows of (2w+1) numerators on the doubled
// grid, point (i, j) at half-block row i/2 and column j/2 from the origin, null outside the outline; the height there is
// n / den with den = 2q. `courses`: h rows of w, the whole blocks a column's roof stands above its eave, ceil(height at
// the cell's centre) (a pencilled rule: roof-form Blueprint D7), null outside.
//
//   node roof-form.js roof ROOF.json     the roof, or can't-roof
//   node roof-form.js --help
//
// roof-form works out the shape of a roof over one outline; it does NOT choose the form, place the roof on a building,
// pick its tiles, draw it, or say which walls hold it up.
//
// MIT License. No dependencies. No network, no clock, no randomness, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1.3';
const EDGE = 'roof-form works out the shape of a roof over one outline; it does NOT choose the form, place the roof on '
  + 'a building, pick its tiles, draw it, or say which walls hold it up.';
const FORMS = ['flat', 'gable', 'gambrel', 'hip', 'mansard', 'shed'];
const OPEN = ['gambrel', 'mansard'];
const SIDES = ['e', 'n', 's', 'w'];
const RIDGES = ['ew', 'ns'];
const KEYS_MAX = ['cells', 'form', 'low', 'pitch', 'ridge', 'v', 'walls'];
const KEYS_MIN = ['cells', 'form', 'pitch', 'v'];
const PITCH_MAX = 64;
const CELLS_MAX = 4096;
const SIDE_MAX = 96;
const COORD_MAX = 1 << 20;

// The player's sentence for each can't-roof reason (the pack's §5.7, its refusal list).
const SAY = {
  'pinch': 'Two parts of this building touch at a single point. Join them with a block or split them into two buildings.',
  'split': 'This outline is two buildings. Roof each one on its own.',
  'gable-needs-rectangle': "This form needs a rule for where its gables meet, and that rule isn't built yet.",
  'ridge-needed': 'A square can carry its ridge either way. Say which: north-south or east-west.',
  'form-open': "This form isn't worked out on the block grid yet.",
  'no-eave': 'Every edge of this part is a wall, so the rain has nowhere to run. Leave at least one edge open as an eave.',
};

function no(reason, at) { return { ok: false, reason, at: at === undefined ? null : at }; }
const isInt = (x) => Number.isSafeInteger(x);
// ---- the caller's value, read without running its code: the house's caller-reader, stamped from its one source ----
/* >>> gift-block caller-reader · a shared block, stamped verbatim from the house's block source; edit the source, never this copy >>> */
/* caller-reader: read a caller's JSON-shaped value without running the caller's code. Every value is read once, from
   its own property descriptor (a value behind a getter is no value); a record's own keys must be exactly the ones
   asked for, enumerable or not, and a symbol key is no key; keys come back in UTF-16 code-unit order; a list's length
   must be a safe whole number and the list is read index by index (a hole is no list). A Proxy is outside the promise:
   its traps are the caller's own code and reflection must call them, so whatever they answer is judged like any value,
   and a trap that throws (or a revoked Proxy) is no value, refused at its place by the caller, never thrown.
   Callers walk a map key by key: keys(o), then own(o, k) for each key after its key law holds, so an earlier broken
   law always wins over a later value. Joins: palette-binding (where it was first written, after that Gift's first
   outside read), style-check (whose first outside read hardened it), lattice-lookup. */
const isList = (v) => { try { return Array.isArray(v); } catch (e) { return null; } };   // a revoked Proxy throws: neither
const isObj = (v) => v !== null && typeof v === 'object' && isList(v) === false;
const ABSENT = Symbol('absent');
// A Proxy's traps are the caller's own code, and reflection must call them, so a Proxy is outside the promise that no
// caller code runs: whatever its traps answer is judged like any value, and a trap that throws (or a revoked Proxy)
// is no value, refused at its place, never thrown. For plain objects and arrays no caller code ever runs.
function own(o, k) {   // kills: reader-getter (the descriptor, never o[k])
  let d;
  try { d = Reflect.getOwnPropertyDescriptor(o, k); } catch (e) { return ABSENT; }
  return d !== undefined && 'value' in d ? d.value : ABSENT;
}
// the own string keys of o, enumerable or not, in UTF-16 code-unit order; null when o has a symbol key or cannot be read
function keys(o) {
  let k;
  try { k = Reflect.ownKeys(o); } catch (e) { return null; }   // kills: reader-own-keys (every own key, not Object.keys)
  if (k.some((x) => typeof x !== 'string')) return null;
  return k.slice().sort();
}
// a record: own keys exactly ks, each a plain value; else null
function record(o, ks) {
  if (!isObj(o)) return null;
  const k = keys(o);
  if (k === null || k.length !== ks.length || !k.every((x, i) => x === ks[i])) return null;
  const out = {};
  for (const x of ks) { const v = own(o, x); if (v === ABSENT) return null; out[x] = v; }
  return out;
}
// a list of lo..hi entries, its length a safe whole number, read by index; a hole or a getter at an index is no list;
// other own keys are never read
function list(a, lo, hi) {
  if (!isList(a)) return null;
  const n = own(a, 'length');
  if (!Number.isSafeInteger(n) || n < lo || n > hi) return null;   // kills: reader-length (NaN passes both bounds)
  const out = [];
  for (let i = 0; i < n; i++) { const v = own(a, String(i)); if (v === ABSENT) return null; out.push(v); }
  return out;
}
/* <<< gift-block caller-reader <<< */

// ---- reading -------------------------------------------------------------------------------------------------------
function read(R) {
  // every value is read once, by descriptor, at its own law (caller-reader): a getter is no value and fails that law
  if (!isObj(R)) return no('roof-bad');
  const ks = keys(R);
  if (ks === null || !ks.every((k) => KEYS_MAX.includes(k)) || !KEYS_MIN.every((k) => ks.includes(k))) return no('roof-bad');
  if (own(R, 'v') !== 1) return no('roof-version');
  const form = own(R, 'form');
  if (typeof form !== 'string' || !FORMS.includes(form)) return no('form-bad');
  const PL = own(R, 'pitch');
  if (isList(PL) !== true || own(PL, 'length') !== 2) return no('pitch-bad');
  const P = [own(PL, '0'), own(PL, '1')];   // a hole or a getter is no value: pitch-bad at its index, as before
  for (let i = 0; i < 2; i++) if (!isInt(P[i]) || P[i] < 1 || P[i] > PITCH_MAX) return no('pitch-bad', i);
  const low = ks.includes('low') ? own(R, 'low') : undefined, ridge = ks.includes('ridge') ? own(R, 'ridge') : undefined;
  if (form === 'shed') {
    if (typeof low !== 'string' || !SIDES.includes(low)) return no('low-bad');
  } else if (ks.includes('low')) return no('low-bad');
  if (ks.includes('ridge')) {
    if (form !== 'gable' || typeof ridge !== 'string' || !RIDGES.includes(ridge)) return no('ridge-bad');
  }
  // v1.3: a hip's walls, the boundary edges that are not eaves (a wing against a taller wall); judged in full after
  // the cells, since a wall must lie on the outline's boundary
  const WL = ks.includes('walls') ? own(R, 'walls') : undefined;
  if (ks.includes('walls') && (form !== 'hip' || isList(WL) !== true)) return no('walls-bad');
  const C = own(R, 'cells');
  if (isList(C) !== true) return no('cells-bad');
  const n = own(C, 'length');
  if (!Number.isSafeInteger(n) || n < 0) return no('cells-bad');
  if (n === 0) return no('empty');
  if (n > CELLS_MAX) return no('cells-over');
  // read 1 F2: the judged numbers are copied once into a snapshot, and only the snapshot is used from here on
  const cells = [];
  for (let i = 0; i < n; i++) {
    const e = list(own(C, String(i)), 2, 2);
    if (e === null) return no('cell-bad', i);
    for (let k = 0; k < 2; k++) if (!isInt(e[k]) || e[k] < 0 || e[k] > COORD_MAX) return no('cell-bad', i);
    cells.push([e[0], e[1]]);
  }
  const seen = new Set();
  let r0 = Infinity, c0 = Infinity, r1 = -Infinity, c1 = -Infinity;
  for (let i = 0; i < cells.length; i++) {
    const r = cells[i][0], c = cells[i][1];
    const key = r + ':' + c;
    if (seen.has(key)) return no('cell-twice', i);
    seen.add(key);
    if (r < r0) r0 = r; if (r > r1) r1 = r; if (c < c0) c0 = c; if (c > c1) c1 = c;
  }
  const h = r1 - r0 + 1, w = c1 - c0 + 1;
  if (h > SIDE_MAX || w > SIDE_MAX) return no('outline-over');
  // the inside grid, padded by one outside ring: in[r + 1][c + 1] for bbox cell (r, c)
  const inside = [];
  for (let r = 0; r < h + 2; r++) inside.push(new Array(w + 2).fill(false));
  for (let i = 0; i < cells.length; i++) inside[cells[i][0] - r0 + 1][cells[i][1] - c0 + 1] = true;
  const walls = [], wallSet = new Set();
  if (WL !== undefined) {
    const m = own(WL, 'length');
    if (!Number.isSafeInteger(m) || m < 0 || m > 4 * CELLS_MAX) return no('walls-bad');
    for (let i = 0; i < m; i++) {
      const e = list(own(WL, String(i)), 3, 3);
      if (e === null || !isInt(e[0]) || !isInt(e[1]) || typeof e[2] !== 'string' || !SIDES.includes(e[2])) return no('wall-bad', i);
      const r = e[0] - r0, c = e[1] - c0, sd = e[2];
      const dr = sd === 'n' ? -1 : sd === 's' ? 1 : 0, dc = sd === 'w' ? -1 : sd === 'e' ? 1 : 0;
      const isCell = r >= 0 && c >= 0 && r < h && c < w && inside[r + 1][c + 1];
      if (!isCell || inside[r + 1 + dr][c + 1 + dc]) return no('wall-not-boundary', i);
      const key = r + ',' + c + ',' + sd;
      if (wallSet.has(key)) return no('wall-twice', i);
      wallSet.add(key);
      walls.push([e[0], e[1], sd]);
    }
    walls.sort((a, b) => a[0] - b[0] || a[1] - b[1] || (a[2] < b[2] ? -1 : a[2] > b[2] ? 1 : 0));
  }
  return { ok: true, form, p: P[0], q: P[1], low, ridge, r0, c0, h, w, inside, cells: cells.length, walls: WL === undefined ? null : walls, wallSet };
}

// ---- the outline's honest failures ---------------------------------------------------------------------------------
// A pinch: a lattice vertex whose four cells alternate in, out, in, out — two parts touching at a point, or a wall that
// doubles back to touch itself. Vertex (r, c) in bbox coordinates is the corner shared by cells (r-1, c-1) .. (r, c).
function pinchAt(G) {
  const { h, w, inside } = G;
  for (let r = 0; r <= h; r++) {
    for (let c = 0; c <= w; c++) {
      const a = inside[r][c], b = inside[r][c + 1], d = inside[r + 1][c], e = inside[r + 1][c + 1];
      if (a === e && b === d && a !== b) return [r + G.r0, c + G.c0];
    }
  }
  return null;
}

// Not one piece: the first cell (row-major) that edge-connected flood from the first cell does not reach.
function splitAt(G) {
  const { h, w, inside } = G;
  const reached = [];
  for (let r = 0; r < h + 2; r++) reached.push(new Array(w + 2).fill(false));
  let start = null;
  for (let r = 1; r <= h && !start; r++) for (let c = 1; c <= w; c++) if (inside[r][c]) { start = [r, c]; break; }
  const stack = [start];
  reached[start[0]][start[1]] = true;
  let count = 0;
  while (stack.length) {
    const [r, c] = stack.pop();
    count++;
    for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const nr = r + dr, nc = c + dc;
      if (inside[nr][nc] && !reached[nr][nc]) { reached[nr][nc] = true; stack.push([nr, nc]); }
    }
  }
  if (count === G.cells) return null;
  for (let r = 1; r <= h; r++) for (let c = 1; c <= w; c++) if (inside[r][c] && !reached[r][c]) return [r - 1 + G.r0, c - 1 + G.c0];
  return null;
}

// ---- distances on the doubled grid -------------------------------------------------------------------------------
// Doubled distance from coordinate x (doubled) to the cell span [2k, 2k + 2] (k in padded-free bbox cells, may be -1).
const span = (x, k) => Math.max(2 * k - x, 0, x - (2 * k + 2));

// Is doubled point (i, j) in the closed outline? It touches every cell whose closed square holds it.
function onOutline(G, i, j) {
  const rs = i % 2 ? [(i - 1) / 2] : [i / 2 - 1, i / 2];
  const cs = j % 2 ? [(j - 1) / 2] : [j / 2 - 1, j / 2];
  for (const r of rs) for (const c of cs) if (G.inside[r + 1][c + 1]) return true;
  return false;
}

// The hip's d∞, doubled, at every doubled point: the L-infinity distance to the outside cells (the padded ring
// included), which for a point of the outline is its distance to the boundary. Separable, because the distance to a
// cell is max(row distance, column distance): D(i, j) = min over cell rows a of max(span(i, a), M[a][j]) with M[a][j] the
// least column distance from j to an outside cell in row a.
function hipD(G) {
  const { h, w, inside } = G;
  const W2 = 2 * w + 1, H2 = 2 * h + 1;
  const M = [];
  for (let a = -1; a <= h; a++) {
    const row = new Array(W2).fill(Infinity);
    for (let b = -1; b <= w; b++) {
      if (inside[a + 1][b + 1]) continue;
      for (let j = 0; j < W2; j++) { const d = span(j, b); if (d < row[j]) row[j] = d; }
    }
    M.push(row);
  }
  const D = [];
  for (let i = 0; i < H2; i++) {
    const out = new Array(W2);
    for (let j = 0; j < W2; j++) {
      let best = Infinity;
      for (let a = -1; a <= h; a++) { const d = Math.max(span(i, a), M[a + 1][j]); if (d < best) best = d; }
      out[j] = best;
    }
    D.push(out);
  }
  return D;
}

// ---- v1.3: the eave-distance hip, from the house's one source ------------------------------------------------------
/* >>> gift-block eave-distance · a shared block, stamped verbatim from the house's block source; edit the source, never this copy >>> */
/* eave-distance: the distance along a roof to the nearest eave, on the doubled (half-block) grid of a rectilinear
   outline (the roof-framing pack's DERIVED-R3 (3): "build the roof on distance along the roof to the nearest eave
   instead of distance to the nearest wall", the repair the house's roof drain check measured). A breadth-
   first search over the outline's half-block points, eight neighbours, every step one unit (so the metric is the
   L-infinity one the hip uses), every step's segment kept off the interior of any cell outside the outline; the
   sources are the eave points (boundary points on at least one eave edge, so a wall run's two ends still drain).
   With every boundary edge an eave it is the hip's own distance. Every identifier is prefixed (ED_, ed).
   edDistance(h, w, inside, wallSet) -> {ok: true, D} or {ok: false, reason: 'no-eave'}: h x w cells, inside[r+1][c+1]
   the padded grid, wallSet a Set of 'r,c,side' keys (bbox cell, side n|e|s|w) naming wall edges; D[i][j] the doubled
   distance at doubled point (i, j) of the closed outline, null off it. edEdgePoints(r, c, s) -> the edge's three doubled
   points, the one reading of an edge. Tenants: roof-form (the first, S01.1135); roof-plan (S01.1301, slice 2 of owed
   roof-form-eave-distance-hip: its meet reads the walk at its walls' points). */
const ED_DIR = { n: [-1, 0], e: [0, 1], s: [1, 0], w: [0, -1] };
// an edge's three doubled points, its two ends and its middle: the one reading of an edge, for an eave here and for a
// wall in a tenant's own reading (roof-plan's meet reads the walk at its walls' points, S01.1301)
function edEdgePoints(r, c, s) {
  return s === 'n' ? [[2 * r, 2 * c], [2 * r, 2 * c + 1], [2 * r, 2 * c + 2]]
    : s === 's' ? [[2 * r + 2, 2 * c], [2 * r + 2, 2 * c + 1], [2 * r + 2, 2 * c + 2]]
      : s === 'w' ? [[2 * r, 2 * c], [2 * r + 1, 2 * c], [2 * r + 2, 2 * c]]
        : [[2 * r, 2 * c + 2], [2 * r + 1, 2 * c + 2], [2 * r + 2, 2 * c + 2]];
}
function edDistance(h, w, inside, wallSet) {
  const H2 = 2 * h + 1, W2 = 2 * w + 1;
  const isIn = (r, c) => inside[r + 1][c + 1];
  // a doubled point is in the closed outline when it touches an inside cell's closed square
  const inOutline = (i, j) => {
    const rs = i % 2 ? [(i - 1) / 2] : [i / 2 - 1, i / 2];
    const cs = j % 2 ? [(j - 1) / 2] : [j / 2 - 1, j / 2];
    for (const r of rs) for (const c of cs) if (isIn(r, c)) return true;
    return false;
  };
  // the eave points: the three doubled points of every boundary edge that is not a wall
  const eave = [];
  for (let i = 0; i < H2; i++) eave.push(new Array(W2).fill(false));
  let any = false;
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) {
    if (!isIn(r, c)) continue;
    for (const s of ['n', 'e', 's', 'w']) {
      if (isIn(r + ED_DIR[s][0], c + ED_DIR[s][1]) || wallSet.has(r + ',' + c + ',' + s)) continue;
      any = true;
      for (const [a, b] of edEdgePoints(r, c, s)) eave[a][b] = true;
    }
  }
  if (!any) return { ok: false, reason: 'no-eave' };
  // a step from (i, j) by (di, dj) keeps off an outside cell's interior: its midpoint, at quadrupled scale, lies
  // strictly inside a cell only when that coordinate is not a multiple of 4; such a cell must be inside
  const stepOk = (i, j, di, dj) => {
    const x = 2 * i + di, y = 2 * j + dj;
    if (x % 4 === 0 || y % 4 === 0) return true;          // along a cell edge or through a vertex
    return isIn(Math.floor(x / 4), Math.floor(y / 4));
  };
  const D = [];
  for (let i = 0; i < H2; i++) D.push(new Array(W2).fill(null));
  let frontier = [];
  for (let i = 0; i < H2; i++) for (let j = 0; j < W2; j++) if (eave[i][j]) { D[i][j] = 0; frontier.push([i, j]); }
  let d = 0;
  while (frontier.length) {
    d++;
    const next = [];
    for (const [i, j] of frontier) {
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        if (di === 0 && dj === 0) continue;
        const a = i + di, b = j + dj;
        if (a < 0 || b < 0 || a >= H2 || b >= W2 || D[a][b] !== null || !inOutline(a, b) || !stepOk(i, j, di, dj)) continue;
        D[a][b] = d;
        next.push([a, b]);
      }
    }
    frontier = next;
  }
  return { ok: true, D };
}
/* <<< gift-block eave-distance <<< */

// ---- the roof ------------------------------------------------------------------------------------------------------
function roof(R) {
  const G = read(R);
  if (!G.ok) return G;
  const pin = pinchAt(G);
  if (pin) return no('pinch', pin);
  const sp = splitAt(G);
  if (sp) return no('split', sp);
  if (OPEN.includes(G.form)) return no('form-open');
  let ridge = G.ridge;
  if (G.form === 'gable') {
    for (let r = 1; r <= G.h; r++) for (let c = 1; c <= G.w; c++) {
      if (!G.inside[r][c]) return no('gable-needs-rectangle', [r - 1 + G.r0, c - 1 + G.c0]);
    }
    if (ridge === undefined) {
      if (G.h === G.w) return no('ridge-needed');
      ridge = G.w > G.h ? 'ew' : 'ns';
    }
  }
  const { h, w, p, q } = G;
  const H2 = 2 * h + 1, W2 = 2 * w + 1;
  let hd = null;
  if (G.form === 'hip' && G.walls !== null && G.walls.length > 0) {
    // v1.3: the eave-distance hip (DERIVED-R3 (3)): distance along the roof to the nearest eave, a wall no eave
    const ed = edDistance(h, w, G.inside, G.wallSet);
    if (!ed.ok) return no(ed.reason);
    hd = ed.D;
  } else if (G.form === 'hip') hd = hipD(G);
  const dist = (i, j) => {
    switch (G.form) {
      case 'flat': return 0;
      case 'hip': return hd[i][j];
      case 'shed': return G.low === 'n' ? i : G.low === 's' ? 2 * h - i : G.low === 'w' ? j : 2 * w - j;
      default: return ridge === 'ew' ? Math.min(i, 2 * h - i) : Math.min(j, 2 * w - j);   // gable
    }
  };
  const den = 2 * q;
  const n = [];
  let top = 0;
  for (let i = 0; i < H2; i++) {
    const row = new Array(W2);
    for (let j = 0; j < W2; j++) {
      if (!onOutline(G, i, j)) { row[j] = null; continue; }
      row[j] = p * dist(i, j);
      if (row[j] > top) top = row[j];
    }
    n.push(row);
  }
  const courses = [];
  for (let r = 0; r < h; r++) {
    const row = new Array(w);
    for (let c = 0; c < w; c++) {
      if (!G.inside[r + 1][c + 1]) { row[c] = null; continue; }
      const v = n[2 * r + 1][2 * c + 1];
      row[c] = Math.floor((v + den - 1) / den);
    }
    courses.push(row);
  }
  const out = { ok: true, form: G.form, pitch: [p, q], origin: [G.r0, G.c0], h, w, den, top, n, courses };
  if (G.form === 'gable') out.ridge = ridge;
  if (G.form === 'shed') out.low = G.low;
  if (G.walls !== null) out.walls = G.walls;
  return out;
}

// ---- the answer's canonical form: the house's plain-canonical, stamped from its one source ------------------------
/* >>> gift-block plain-canonical · a shared block, stamped verbatim from the house's block source; edit the source, never this copy >>> */
/* plain-canonical: canonical JSON of a plain value, read without running the caller's code. Needs the caller-reader
   block above it (isList, isObj, own, keys, ABSENT). Every value is read once from its own property descriptor; a
   record's keys are all its own string keys, enumerable or not, in UTF-16 code-unit order; a list is read index by
   index under a safe whole-number length. Anything that is not plain JSON — a value behind a getter, a symbol key, a
   hole, a number that is not finite, a function, a nesting past 256, a Proxy whose trap throws — makes the answer
   null, never a throw and never a guess. A gift's own answers are plain, so they always serialize. Joins: use-map and
   roof-plan (written after use-map's first outside read, finding 1: the exported serializer ran a caller's getter,
   map method and species). */
function canonical(v) { return plainCanon(v, 0); }
function plainCanon(v, depth) {
  if (depth > 256) return null;
  if (v === null || typeof v === 'boolean' || typeof v === 'string') return JSON.stringify(v);
  if (typeof v === 'number') return Number.isFinite(v) ? JSON.stringify(v) : null;
  if (isList(v) === true) {
    const n = own(v, 'length');
    if (!Number.isSafeInteger(n) || n < 0) return null;
    const parts = [];
    for (let i = 0; i < n; i++) {
      const x = own(v, String(i));
      const s = x === ABSENT ? null : plainCanon(x, depth + 1);
      if (s === null) return null;
      parts.push(s);
    }
    return '[' + parts.join(',') + ']';
  }
  if (isObj(v)) {
    const k = keys(v);
    if (k === null) return null;
    const parts = [];
    for (const key of k) {
      const x = own(v, key);
      const s = x === ABSENT ? null : plainCanon(x, depth + 1);
      if (s === null) return null;
      parts.push(JSON.stringify(key) + ':' + s);
    }
    return '{' + parts.join(',') + '}';
  }
  return null;
}
/* <<< gift-block plain-canonical <<< */

const api = { roof, read, canonical, SAY, VERSION, EDGE, FORMS };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['roof-form'] = api; }

// ---- CLI ---------------------------------------------------------------------------------------------------------
function cli() {
  const HELP = [
    'roof-form ' + VERSION,
    '  node roof-form.js roof ROOF.json   the roof over the outline: heights n/den on the half-block grid, courses per cell',
    '  ROOF is {"v": 1, "cells": [[r, c], ...], "form", "pitch": [p, q], "low" (shed), "ridge" (gable, optional)}',
    "  exit 0 roofed (stdout) · 3 can't roof or refused (one JSON line on stderr: reason, place, and the player's sentence) · 2 usage",
    '  ' + EDGE,
  ].join('\n');
  const argv = process.argv.slice(2);
  if (!argv[0] || argv[0] === '--help' || argv[0] === '-h') { process.stdout.write(HELP + '\n'); process.exitCode = argv[0] ? 0 : 2; return; }
  if (argv[0] !== 'roof' || argv.length !== 2) { process.stderr.write(HELP + '\n'); process.exitCode = 2; return; }
  let d;
  let r;
  try { d = JSON.parse(require('fs').readFileSync(argv[1], 'utf8')); } catch (e) { r = no('unreadable', argv[1]); }
  if (!r) r = roof(d);
  if (!r.ok) {
    const line = SAY[r.reason] ? Object.assign({}, r, { say: SAY[r.reason] }) : r;
    process.stderr.write(JSON.stringify(line) + '\n');
    process.exitCode = 3;
    return;
  }
  process.stdout.write(canonical(r) + '\n');
  process.exitCode = 0;
}
if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) cli();
})();
