#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// roof-plan — which parts of a block building carry a roof, at what eave, and which way each part's roof must run:
// the building's top is split into regions of one height, each region's edges are eaves or abutments (a taller wall
// it leans on), and each region gets a roof request for the roof-form gift, or a plain sentence saying why not.
//
// The Plat's workshop (plan §3.5): "The roof is computed from the building's outline and the chosen form … never
// hand-modelled, so adding a wing re-roofs correctly." roof-form roofs one outline. This gift is the map from a whole
// building to those outlines. A hip built on distance to the nearest wall drains when every edge is an eave, but a
// wing against a taller wall would run that hip down into the wall and hold water (the roof-framing pack's
// DERIVED-R3), so against a wall a gable's ridge runs into the wall (the ell), a shed's high side is the wall (the
// lean-to), and a hip (v1.3) is built on distance along the roof to the nearest eave (DERIVED-R3 (3)): its abutting
// sides go to roof-form as walls, and the meet is the same walk's height where the roof touches the wall.
//
//   node roof-plan.js plan BUILDING.json SETTING.json   every roof region, its eave, its edges and its roof request
//   node roof-plan.js --help
//
// roof-plan splits a building's top into roof regions and writes each one's roof-form request; it does NOT compute a
// roof's heights (roof-form does), join a wing's roof into another roof, draw a tile or pick the front.
//
// MIT License. No dependencies. No network, no clock, no randomness, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1.3';
const EDGE = 'roof-plan splits a building\'s top into roof regions and writes each one\'s roof-form request; it does NOT '
  + 'compute a roof\'s heights (roof-form does), join a wing\'s roof into another roof, draw a tile or pick the front.';
const USES = ['barn', 'civic', 'factory', 'office', 'residence', 'store'];
const SIDES = ['n', 'e', 's', 'w'];
const DIR = { n: [-1, 0], e: [0, 1], s: [1, 0], w: [0, -1] };
const OPP = { n: 's', e: 'w', s: 'n', w: 'e' };
const FORMS = ['flat', 'shed', 'hip', 'gable', 'mansard', 'gambrel'];   // roof-form's own list
const RIDGES = ['ns', 'ew'];
const BLOCKS = 4;               // blocks across a story cube (the anchor's map)
const PITCH_MAX = 64;           // roof-form's
const ROOF_SIDE_MAX = 96;       // roof-form's outline box, in blocks
const ROOF_CELLS_MAX = 4096;    // roof-form's cell count, in blocks
const RUNS_MAX = 65536;
const SPAN_MAX = 4096;
const CELLS_MAX = 65536;        // story cubes in one building
const SAY = {
  'abuts-two-sides': 'This part meets taller walls on more than one side, and a roof for that isn\'t worked out yet.',
  'region-too-big': 'This part is too big for one roof. Break it up with a change of height.',
  'low-needed': 'A shed roof standing free can fall any way. Say which side is low.',
};

function no(reason, at) { return { ok: false, reason, at: at === undefined ? null : at }; }
const isInt = (x) => Number.isSafeInteger(x);

// ---- reading the caller's values: the house's caller-reader, stamped from its one source -------------------------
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

// ---- the building: lattice-lookup's building, as massing-store folds it ------------------------------------------
function readBuilding(B) {
  if (!isObj(B)) return no('building-bad');
  const use = own(B, 'use');
  if (typeof use !== 'string' || !USES.includes(use)) return no('use-bad');
  const R = list(own(B, 'runs'), 1, RUNS_MAX);
  if (R === null) return no('runs-bad');
  const runs = [];
  let prev = null, r0 = Infinity, c0 = Infinity, r1 = -1, c1 = -1, z0 = Infinity, z1 = -Infinity, n = 0;
  for (let i = 0; i < R.length; i++) {
    const x = list(R[i], 4, 4);
    if (x === null || !x.every(isInt)) return no('run-bad', i);
    const r = x[0], c = x[1], lo = x[2], hi = x[3];
    if (r < 0 || c < 0 || lo >= hi) return no('run-bad', i);
    if (prev !== null && (r < prev[0] || (r === prev[0] && c < prev[1]) || (r === prev[0] && c === prev[1] && lo < prev[2]))) {
      return no('runs-not-canonical', i);
    }
    prev = [r, c, hi];
    runs.push([r, c, lo, hi]);
    r0 = Math.min(r0, r); c0 = Math.min(c0, c); r1 = Math.max(r1, r); c1 = Math.max(c1, c); z0 = Math.min(z0, lo); z1 = Math.max(z1, hi);
    n += hi - lo;
  }
  if (r1 - r0 + 1 > SPAN_MAX || c1 - c0 + 1 > SPAN_MAX || z1 - z0 > SPAN_MAX || n > CELLS_MAX) return no('building-too-big');
  const cols = new Map();   // "r,c" -> runs in height order (the building's own order)
  for (const [r, c, lo, hi] of runs) { const k = r + ',' + c; if (!cols.has(k)) cols.set(k, []); cols.get(k).push([lo, hi]); }
  return { ok: true, use, cols };
}

// ---- the setting: the form, the pitch, and a ridge (gable) or low side (shed) for free regions ---------------------
function readSetting(S) {
  if (!isObj(S)) return no('setting-bad');
  const k = keys(S);
  // the key set compared key by key, never joined into a string (read 1 f3: a key spelled 'form,pitch,v' collided)
  const SHAPES = [['form', 'pitch', 'v'], ['form', 'pitch', 'ridge', 'v'], ['form', 'low', 'pitch', 'v']];
  if (k === null || !SHAPES.some((x) => x.length === k.length && x.every((y, i) => y === k[i]))) return no('setting-bad');
  const s = record(S, k);
  if (s === null) return no('setting-bad');
  if (s.v !== 1) return no('setting-version');
  if (typeof s.form !== 'string' || !FORMS.includes(s.form)) return no('form-bad');
  const P = list(s.pitch, 2, 2);
  if (P === null) return no('pitch-bad');
  for (let i = 0; i < 2; i++) if (!isInt(P[i]) || P[i] < 1 || P[i] > PITCH_MAX) return no('pitch-bad', i);
  let ridge = null, low = null;
  if ('ridge' in s) {
    if (s.form !== 'gable' || typeof s.ridge !== 'string' || !RIDGES.includes(s.ridge)) return no('ridge-bad');
    ridge = s.ridge;
  }
  if ('low' in s) {
    if (s.form !== 'shed' || typeof s.low !== 'string' || !SIDES.includes(s.low)) return no('low-bad');
    low = s.low;
  }
  return { ok: true, form: s.form, pitch: [P[0], P[1]], ridge, low };
}

// ---- regions -----------------------------------------------------------------------------------------------------
const filled = (cols, r, c, z) => { const runs = cols.get(r + ',' + c); if (!runs) return false; for (const [lo, hi] of runs) { if (z < lo) return false; if (z < hi) return true; } return false; };
// the run of filled cubes from z up in column (r, c): the run holding z is found once, then touching runs are followed
// by their endpoints (Outside Read the-plat-roof-plan/1 f2: a fragmented tower was rescanned from its first run per cube)
function wallFrom(cols, r, c, z) {
  const runs = cols.get(r + ',' + c);
  if (!runs) return 0;
  let i = 0;
  while (i < runs.length && runs[i][1] <= z) i++;
  if (i === runs.length || runs[i][0] > z) return 0;
  let top = runs[i][1];
  for (i++; i < runs.length && runs[i][0] === top; i++) top = runs[i][1];   // kills: RP-wall-walk
  return top - z;
}

// edge-connected columns with one top; each region's cubes in row-major order, its abutting sides and walls
function regionsOf(cols) {
  const top = new Map();
  for (const [k, runs] of cols) top.set(k, runs[runs.length - 1][1]);
  const keysRM = [...cols.keys()].map((k) => k.split(',').map(Number)).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const seen = new Set(), out = [];
  for (const [r, c] of keysRM) {
    const k0 = r + ',' + c;
    if (seen.has(k0)) continue;
    const t = top.get(k0), cubes = [], stack = [[r, c]];
    seen.add(k0);
    while (stack.length) {
      const [a, b] = stack.pop();
      cubes.push([a, b]);
      for (const s of SIDES) {
        const k = (a + DIR[s][0]) + ',' + (b + DIR[s][1]);
        if (!seen.has(k) && top.get(k) === t) { seen.add(k); stack.push([a + DIR[s][0], b + DIR[s][1]]); }
      }
    }
    // cubes[0] is the region's row-major first column: the flood starts at the first unseen column in row-major order
    const abuts = new Set(), sides = [];   // sides: every abutting [cube r, cube c, side], the hip's walls (v1.3)
    let wall = Infinity;
    for (const [a, b] of cubes) {
      for (const s of SIDES) {
        const na = a + DIR[s][0], nb = b + DIR[s][1];
        if (filled(cols, na, nb, t)) { abuts.add(s); sides.push([a, b, s]); wall = Math.min(wall, wallFrom(cols, na, nb, t)); }   // kills: RP-abut
      }
    }
    out.push({ top: t, cubes, abuts: SIDES.filter((s) => abuts.has(s)), sides, wall: abuts.size ? wall : 0 });
  }
  return out;
}

// ---- v1.3: the hip against a wall, walked by the house's one source (roof-form's own walk) -------------------------
// hipAtWall(g, rLo, cLo, h, w, p) -> {walls, rise}: every abutting cube side is its four block edges of wall, region-local
// and sorted as roof-form sorts them; rise is p times the walk's largest doubled distance on those edges (roof-form's
// numerator where the roof touches the wall), or null when no eave is left: then roof-form says no-eave (D6, its honest
// failure stays its own) and there is no meet to report.
function hipAtWall(g, rLo, cLo, h, w, p) {
  const walls = [], wallSet = new Set();
  for (const [a, b, s] of g.sides) {
    for (let k = 0; k < BLOCKS; k++) {
      const r = (a - rLo) * BLOCKS + (s === 'n' ? 0 : s === 's' ? BLOCKS - 1 : k);
      const c = (b - cLo) * BLOCKS + (s === 'w' ? 0 : s === 'e' ? BLOCKS - 1 : k);
      walls.push([r, c, s]);
      wallSet.add(r + ',' + c + ',' + s);
    }
  }
  walls.sort((x, y) => x[0] - y[0] || x[1] - y[1] || (x[2] < y[2] ? -1 : x[2] > y[2] ? 1 : 0));
  const inside = [];
  for (let r = 0; r < h + 2; r++) inside.push(new Array(w + 2).fill(false));
  for (const [a, b] of g.cubes) for (let i = 0; i < BLOCKS; i++) for (let j = 0; j < BLOCKS; j++) inside[(a - rLo) * BLOCKS + i + 1][(b - cLo) * BLOCKS + j + 1] = true;
  const ed = edDistance(h, w, inside, wallSet);
  if (!ed.ok) return { walls, rise: null };
  let m = 0;
  for (const [r, c, s] of walls) for (const [i, j] of edEdgePoints(r, c, s)) if (ed.D[i][j] > m) m = ed.D[i][j];   // kills: RP-hip-peak
  return { walls, rise: p * m };
}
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
// ---- the plan ----------------------------------------------------------------------------------------------------
// plan(building, setting) -> {ok, form, pitch, regions: [...]}: the building is judged first, then the setting.
function plan(B, S) {
  const b = readBuilding(B);
  if (!b.ok) return b;
  const s = readSetting(S);
  if (!s.ok) return s;
  const [p, q] = s.pitch, den = 2 * q;
  const regions = regionsOf(b.cols).map((g) => {
    // the region's extent by a loop, never Math.max(...list): a spread of 65,536 arguments overflows a small stack
    let rLo = Infinity, rHi = -Infinity, cLo = Infinity, cHi = -Infinity;
    for (const [r, c] of g.cubes) { if (r < rLo) rLo = r; if (r > rHi) rHi = r; if (c < cLo) cLo = c; if (c > cHi) cHi = c; }   // kills: RP-spread
    const h = (rHi - rLo + 1) * BLOCKS, w = (cHi - cLo + 1) * BLOCKS;
    const head = { top: g.top, cubes: g.cubes.length, first: g.cubes[0], origin: [rLo, cLo], abuts: g.abuts };
    const cant = (why) => Object.assign(head, { plan: 'cant', why, say: SAY[why] });
    if (h > ROOF_SIDE_MAX || w > ROOF_SIDE_MAX || g.cubes.length * BLOCKS * BLOCKS > ROOF_CELLS_MAX) return cant('region-too-big');
    const req = { v: 1, cells: [], form: s.form, pitch: [p, q] };
    let rise = null;
    if (g.abuts.length === 0) {
      if (s.form === 'gable' && s.ridge !== null) req.ridge = s.ridge;
      if (s.form === 'shed') { if (s.low === null) return cant('low-needed'); req.low = s.low; }   // never guessed
    } else if (s.form === 'hip') {
      // v1.3 (DERIVED-R3 (3)): built on distance along the roof to the nearest eave, a wall no eave; any number of walls
      const hw = hipAtWall(g, rLo, cLo, h, w, p);
      req.walls = hw.walls;
      rise = hw.rise;
    } else {
      if ((s.form === 'gable' || s.form === 'shed') && g.abuts.length > 1) return cant('abuts-two-sides');
      const a = g.abuts[0];
      if (s.form === 'gable') { req.ridge = a === 'n' || a === 's' ? 'ns' : 'ew'; rise = p * (req.ridge === 'ns' ? w : h); }   // the ridge runs into the wall
      if (s.form === 'shed') { req.low = OPP[a]; rise = p * 2 * (a === 'n' || a === 's' ? h : w); }   // the high side is the wall
      if (s.form === 'flat') rise = 0;
    }
    // region-local blocks, counted from the region's corner (origin, in cubes): exact for any accepted coordinate, and
    // inside roof-form's own coordinate limit wherever the building stands (read 1 f1)
    for (const [r, c] of g.cubes) for (let i = 0; i < BLOCKS; i++) for (let j = 0; j < BLOCKS; j++) req.cells.push([(r - rLo) * BLOCKS + i, (c - cLo) * BLOCKS + j]);
    req.cells.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
    const out = Object.assign(head, { plan: 'roof', request: req });
    if (rise !== null) {
      const wall = g.wall * BLOCKS;   // blocks of wall above the eave
      const cmp = rise - wall * den;
      out.meet = { top: rise, den, wall, says: cmp < 0 ? 'under-eave' : cmp === 0 ? 'at-eave' : 'into-roof' };
    }
    return out;
  });
  return { ok: true, form: s.form, pitch: s.pitch, regions };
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

const api = { plan, canonical, SAY, VERSION, EDGE };
Object.freeze(SAY);
Object.freeze(api);
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['roof-plan'] = api; }

// ---- CLI ---------------------------------------------------------------------------------------------------------
function cli() {
  const HELP = [
    'roof-plan ' + VERSION,
    '  node roof-plan.js plan BUILDING.json SETTING.json   every roof region of a folded building and its roof-form request',
    '  exit 0 answered · 3 refused (one JSON line on stderr) · 2 usage',
    '  ' + EDGE,
  ].join('\n');
  const argv = process.argv.slice(2);
  if (!argv[0] || argv[0] === '--help' || argv[0] === '-h') { process.stdout.write(HELP + '\n'); process.exitCode = argv[0] ? 0 : 2; return; }
  if (argv[0] !== 'plan' || argv.length !== 3) { process.stderr.write(HELP + '\n'); process.exitCode = 2; return; }
  const read = (f) => { try { return { ok: true, v: JSON.parse(require('fs').readFileSync(f, 'utf8')) }; } catch (e) { return no('unreadable', f); } };
  // the building is read and judged before the setting's file is opened
  const b = read(argv[1]);
  const bj = b.ok ? readBuilding(b.v) : b;
  let r;
  if (!bj.ok) r = bj;
  else { const s = read(argv[2]); r = s.ok ? plan(b.v, s.v) : s; }
  if (!r.ok) { process.stderr.write(JSON.stringify(r) + '\n'); process.exitCode = 3; return; }
  process.stdout.write(canonical(r) + '\n');
  process.exitCode = 0;
}
if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) cli();
})();
