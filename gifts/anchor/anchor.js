#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// anchor — set a building made off-site down on a lot: a position, a facing and a height, its story cubes mapped onto
// the lot's blocks, the ground under its base cut or filled to meet it, and the whole placement handed back as lattice
// edits that land as one act, or refused with the cell that stops it.
//
// The Plat's workshop (plan §3.5): "Anchored, it is placed into the lot by a map (position, facing, height); the ground
// under and around it is the lot's real terrain, and the player picks the height. Setting it low on a slope makes a
// walkout basement with the cut face drawn; the cut-and-fill goes to the water ledger." Massing runs at the story cube
// (§3.3: 4×4×4 blocks), the lattice at the block; this gift is the map between them.
//
// Inputs: a lattice in the lattice gift's canonical form; a building as massing-store folds it (only `id` and `runs`
// are read: [r, c, lo, hi] in story cubes); a placement {"r", "c", "facing", "z"}: the block row and column where the
// building's turned footprint begins, a facing of 0..3 clockwise quarter turns (seen from above, rows down, columns
// right), and the block height of story 0's floor.
//
// The map: story cell (sr, sc) at footprint offset (r', c') from the footprint's corner, its footprint h rows by w
// columns, is turned to (r', c') for facing 0, (c', h-1-r') for 1, (h-1-r', w-1-c') for 2, (w-1-c', r') for 3; it then
// fills blocks rows [R + 4r'', +4), columns [C + 4c'', +4), heights [Z + 4lo, Z + 4hi).
//
// The ground: in every column the building stands in, ground above the building's lowest block there is cut down to it
// (a building is never inside the ground); where that lowest block is the building's base (its lowest story's floor)
// and the ground is lower, the ground is filled up to it (a base sits on earth). Under an overhang — a column whose
// lowest block is above the base — lower ground is left as it is; what holds an overhang up is support-check's rule.
//
// The footing (v1.4): once a building stands on the lot, the wall under its edge, carried below the ground beside it as
// deep as the place's frost, and the hollow inside it for a crawlspace or a basement. With a rock's top handed in as the
// root (v1.5, support-check's own word for it), a wall that meets rock stands on it.
//
//   node anchor.js place LATTICE.json BUILDING.json PLACEMENT.json   the edits, the footprint, the cut and the fill
//   node anchor.js footing LATTICE.json FOOTING.json                 the edits that put a foundation under a building
//   node anchor.js --help
//
// anchor maps a building onto a lot and says what that does to the ground; it does NOT judge what holds the building
// up, route the water the cut and fill move, draw anything or choose where a building should go.
//
// MIT License. No dependencies. No network, no clock, no randomness, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1.5';
const EDGE = 'anchor maps a building onto a lot and says what that does to the ground; it does NOT judge what holds the '
  + 'building up, route the water the cut and fill move, draw anything or choose where a building should go.';
const STORY = 4;
const SIDE_MAX = 4096;
const Z_LIMIT = 1 << 20;
const RUNS_MAX = 256;              // a lattice column's runs
const BUILDING_RUNS_MAX = 65536;
const STORY_LIMIT = 1 << 20;       // a story coordinate: 4x it plus a placement stays an exact integer (read 1 F1)
const PLACE_LIMIT = 2 ** 30;       // a placement field, the same reason
const OWNER = /^[a-z0-9][a-z0-9._-]{0,63}$/;
const L_KEYS = ['ground', 'side', 'solids', 'v', 'z'];
const P_KEYS = ['c', 'facing', 'r', 'z'];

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
// a record's own string keys are exactly ks (sorted, as keys() returns them); a symbol or hidden key fails
const keysAre = (o, ks) => { const k = keys(o); return k !== null && k.length === ks.length && k.every((x, i) => x === ks[i]); };

// ---- the lattice, read as support-check reads it -------------------------------------------------------------------
function readLattice(L) {
  // every value is read once, by descriptor, at its own law (caller-reader, v1.2): a getter is no value and fails that
  // law; the ground and the solids are copied into snapshots, so place() never reads the caller's lists again
  if (!isObj(L) || !keysAre(L, L_KEYS)) return no('lattice-bad');
  if (own(L, 'v') !== 1) return no('lattice-version');
  const side = own(L, 'side');
  if (!isInt(side) || side < 1 || side > SIDE_MAX) return no('side-bad');
  const z = list(own(L, 'z'), 2, 2);
  if (z === null || !isInt(z[0]) || !isInt(z[1]) || z[0] < -Z_LIMIT || z[1] > Z_LIMIT || z[0] >= z[1]) return no('band-bad');
  const [zMin, zMax] = z;
  const GL = own(L, 'ground');
  if (isList(GL) !== true || own(GL, 'length') !== side) return no('ground-bad');
  const G = [];
  for (let r = 0; r < side; r++) {
    const row = own(GL, String(r));
    if (isList(row) !== true || own(row, 'length') !== side) return no('ground-bad', [r]);
    const out = new Array(side);
    for (let c = 0; c < side; c++) {
      const h = own(row, String(c));
      if (!isInt(h) || h < zMin || h > zMax) return no('ground-bad', [r, c]);
      out[c] = h;
    }
    G.push(out);
  }
  const SL = own(L, 'solids');
  const n = isList(SL) === true ? own(SL, 'length') : null;
  if (!Number.isSafeInteger(n) || n < 0) return no('solids-bad');
  const cols = new Map();
  const owners = new Set();
  let prev = null;
  for (let i = 0; i < n; i++) {
    const s = list(own(SL, String(i)), 5, 5);
    if (s === null) return no('solid-bad', i);
    const r = s[0], c = s[1], lo = s[2], hi = s[3], o = s[4];
    if (!isInt(r) || !isInt(c) || r < 0 || c < 0 || r >= side || c >= side) return no('solid-bad', i);
    if (!isInt(lo) || !isInt(hi) || lo >= hi || lo < G[r][c] || hi > zMax) return no('solid-bad', i);
    if (typeof o !== 'string' || !OWNER.test(o) || o === 'ground') return no('solid-bad', i);
    const k = r * side + c;
    if (prev !== null && (k < prev[0] || (k === prev[0] && lo < prev[1]))) return no('solids-not-canonical', i);
    prev = [k, hi];
    if (!cols.has(k)) cols.set(k, []);
    if (cols.get(k).length >= RUNS_MAX) return no('solid-bad', i);
    cols.get(k).push([lo, hi, o]);
    owners.add(o);
  }
  return { ok: true, side, zMin, zMax, ground: G, cols, owners };
}

// ---- the building, as massing-store folds it ------------------------------------------------------------------------
function readBuilding(B) {
  // only id and runs are read, each once by descriptor (an open record: massing-store's answer carries more); the runs
  // are read index by index into a snapshot, so a hole or a getter is refused at its index and place() never iterates
  // the caller's list (v1.2)
  if (!isObj(B)) return no('building-bad');
  const bk = keys(B);
  const id = bk !== null && bk.includes('id') ? own(B, 'id') : ABSENT;
  if (typeof id !== 'string' || !OWNER.test(id) || id === 'ground') return no('id-bad');
  const RL = bk !== null && bk.includes('runs') ? own(B, 'runs') : ABSENT;
  const n = RL !== ABSENT && isList(RL) === true ? own(RL, 'length') : null;
  if (!Number.isSafeInteger(n) || n < 1 || n > BUILDING_RUNS_MAX) return no('runs-bad');
  const R = [];
  let prev = null, r0 = Infinity, c0 = Infinity, r1 = -1, c1 = -1;
  for (let i = 0; i < n; i++) {
    const x = list(own(RL, String(i)), 4, 4);
    if (x === null) return no('run-bad', i);
    for (let k = 0; k < 4; k++) if (!isInt(x[k])) return no('run-bad', i);
    const [r, c, lo, hi] = x;
    if (r < 0 || c < 0 || lo >= hi || r > STORY_LIMIT || c > STORY_LIMIT || lo < -STORY_LIMIT || hi > STORY_LIMIT) return no('run-bad', i);
    if (prev !== null && (r < prev[0] || (r === prev[0] && c < prev[1]) || (r === prev[0] && c === prev[1] && lo < prev[2]))) {
      return no('runs-not-canonical', i);
    }
    prev = [r, c, hi];
    r0 = Math.min(r0, r); c0 = Math.min(c0, c); r1 = Math.max(r1, r); c1 = Math.max(c1, c);
    R.push(x);
  }
  return { ok: true, id, runs: R, box: [r0, c0, r1 + 1, c1 + 1] };
}

function readPlacement(P) {
  // a closed record, each field read once by descriptor at its own law; place() reads the snapshot, never P (v1.2)
  if (!isObj(P) || !keysAre(P, P_KEYS)) return no('placement-bad');
  const out = {};
  for (const k of P_KEYS) {
    const v = own(P, k);
    if (!isInt(v) || v < -PLACE_LIMIT || v > PLACE_LIMIT) return no('placement-bad', k);
    out[k] = v;
  }
  if (out.facing < 0 || out.facing > 3) return no('placement-bad', 'facing');
  return { ok: true, r: out.r, c: out.c, facing: out.facing, z: out.z };
}

// turn a footprint offset (r, c) in an h×w footprint by k clockwise quarter turns
function turn(k, r, c, h, w) {
  if (k === 0) return [r, c];
  if (k === 1) return [c, h - 1 - r];
  if (k === 2) return [h - 1 - r, w - 1 - c];
  return [w - 1 - c, r];
}

// ---- the default front (v1.3, owed plat-default-front) ---------------------------------------------------------------
// front({face, facing, ridge, road}) -> {ok: true, front} or a refusal. The front-face table (the New England vernacular
// pack, §3) says whether a building shows the road its eave side or its gable end; the ridge (roof-plan's, in the
// building's own frame) narrows that to two opposite sides; which of the two meets the road is the lot's fact, so the
// join is made here, where the facing and the lot are known. A side of the building, turned by the facing's clockwise
// quarter turns (the map above: north goes to east), meets the lot side the road runs along. Laws, first broken wins:
// front-bad (at null: not a closed record of exactly these four own keys; at the field: face not eave|gable, facing not
// 0..3, ridge not ns|ew, road not n|e|s|w), then front-off-road (at the two lot sides the face looks to, in clockwise
// order: neither meets the road; a quarter turn of the building fixes it). The answer names the building's side.
const SIDES = ['n', 'e', 's', 'w'];
const F_KEYS = ['face', 'facing', 'ridge', 'road'];
const FACE_SIDES = { eave: { ns: ['e', 'w'], ew: ['n', 's'] }, gable: { ns: ['n', 's'], ew: ['e', 'w'] } };
function front(F) {
  if (!isObj(F) || !keysAre(F, F_KEYS)) return no('front-bad');
  const face = own(F, 'face');
  if (face !== 'eave' && face !== 'gable') return no('front-bad', 'face');
  const facing = own(F, 'facing');
  if (!Number.isInteger(facing) || facing < 0 || facing > 3) return no('front-bad', 'facing');
  const ridge = own(F, 'ridge');
  if (ridge !== 'ns' && ridge !== 'ew') return no('front-bad', 'ridge');
  const road = own(F, 'road');
  if (typeof road !== 'string' || !SIDES.includes(road)) return no('front-bad', 'road');
  const sides = FACE_SIDES[face][ridge];
  const lotSide = (s) => SIDES[(SIDES.indexOf(s) + facing) % 4];
  const hit = sides.find((s) => lotSide(s) === road);
  if (hit === undefined) return no('front-off-road', sides.map(lotSide).sort((a, b) => SIDES.indexOf(a) - SIDES.indexOf(b)));
  return { ok: true, front: hit };
}

// place(lattice, building, placement) -> {ok: true, owner, acts, footprint, base, top, blocks, cut, fill, earth} or a
// refusal. Laws, first broken wins: the lattice's, the building's, the placement's, then outside-lot (at the first
// block cell [r, c] off the lot), outside-band, owner-present, occupied (at {r, c, z, owner}), fill-blocked (at
// {r, c, z, owner}: a solid between the ground and the base), column-full (at [r, c]).
function place(L, B, P) {
  const W = readLattice(L);
  if (!W.ok) return W;
  const b = readBuilding(B);
  if (!b.ok) return b;
  const p = readPlacement(P);
  if (!p.ok) return p;
  const [fr0, fc0, fr1, fc1] = b.box;
  const h = fr1 - fr0, w = fc1 - fc0;
  // story cells to block columns: column key -> list of [lo, hi] in blocks (merged)
  const blocks = new Map();
  let base = Infinity, top = -Infinity, br0 = Infinity, bc0 = Infinity, br1 = -Infinity, bc1 = -Infinity, count = 0;
  for (const [sr, sc, lo, hi] of b.runs) {
    const [tr, tc] = turn(p.facing, sr - fr0, sc - fc0, h, w);
    const zlo = p.z + STORY * lo, zhi = p.z + STORY * hi;
    base = Math.min(base, zlo); top = Math.max(top, zhi);
    for (let dr = 0; dr < STORY; dr++) for (let dc = 0; dc < STORY; dc++) {
      const r = p.r + STORY * tr + dr, c = p.c + STORY * tc + dc;
      br0 = Math.min(br0, r); bc0 = Math.min(bc0, c); br1 = Math.max(br1, r); bc1 = Math.max(bc1, c);
      const key = r + ',' + c;
      if (!blocks.has(key)) blocks.set(key, { r, c, runs: [] });
      blocks.get(key).runs.push([zlo, zhi]);
      count += zhi - zlo;
    }
  }
  const cols = [...blocks.values()].sort((a, x) => a.r - x.r || a.c - x.c);
  for (const col of cols) {
    col.runs.sort((a, x) => a[0] - x[0]);
    const merged = [];
    for (const [lo, hi] of col.runs) {
      if (merged.length && merged[merged.length - 1][1] >= lo) merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], hi);
      else merged.push([lo, hi]);
    }
    col.runs = merged;
  }
  // fit laws, in order
  for (const col of cols) if (col.r < 0 || col.c < 0 || col.r >= W.side || col.c >= W.side) return no('outside-lot', [col.r, col.c]);
  if (base < W.zMin || top > W.zMax) return no('outside-band', [base, top]);
  if (W.owners.has(b.id)) return no('owner-present', b.id);
  for (const col of cols) {
    const have = W.cols.get(col.r * W.side + col.c) || [];
    for (const [lo, hi] of col.runs) {
      for (const [elo, ehi, o] of have) {
        if (elo < hi && lo < ehi) return no('occupied', { r: col.r, c: col.c, z: Math.max(lo, elo), owner: o });
      }
    }
  }
  const groundActs = [], fillActs = [], earth = [];
  let cut = 0, fill = 0;
  for (const col of cols) {
    const g = W.ground[col.r][col.c];
    const low = col.runs[0][0];
    const have = W.cols.get(col.r * W.side + col.c) || [];
    let nh = g;
    if (g > low) nh = low;
    else if (g < low && low === base) {
      const under = have.find(([elo]) => elo < low);
      if (under) return no('fill-blocked', { r: col.r, c: col.c, z: under[0], owner: under[2] });
      nh = low;
    }
    if (have.length + col.runs.length > RUNS_MAX) return no('column-full', [col.r, col.c]);
    if (nh !== g) {
      groundActs.push({ op: 'ground', r: col.r, c: col.c, h: nh });
      earth.push([col.r, col.c, nh - g]);
      if (nh < g) cut += g - nh; else fill += nh - g;
    }
    for (const [lo, hi] of col.runs) fillActs.push({ op: 'fill', r: col.r, c: col.c, lo, hi, owner: b.id });
  }
  return {
    ok: true, owner: b.id, acts: groundActs.concat(fillActs), footprint: [br0, bc0, br1 + 1, bc1 + 1], base, top,
    blocks: count, cut, fill, earth,
  };
}

// ---- the footing (v1.4, the Plat's foundations pass FC1-FC7) -----------------------------------------------------------
// footing(lattice, {as, deep, hollow, owner}) -> {ok: true, owner, as, acts, cells, blocks, hollowed, low, clipped, shown}
// or a refusal. The building is already on the lattice; the answer is the edits that put its foundation under it, owned
// by `as`. A column RESTS when the owner's lowest run there begins at the ground; its floor is that height. The ring is
// every resting column with one of its eight neighbours not resting (off the lot counts), so the wall is closed
// edge to edge round every corner. OPEN ground is a neighbour column that does not rest and that nothing stands on. A
// ring column's wall goes from its floor down to `deep` below the lower of its floor and the lowest open ground touching
// it, and at least to the hollow's floor; every other resting column loses `hollow` blocks of earth under its floor.
// The band is the bottom of the world: a wall past it stops there and is counted (`clipped`), a hollow past it is refused.
// `cells` the ring's columns, `blocks` the wall's blocks, `hollowed` the blocks emptied, `low` the deepest wall bottom,
// `shown` the most wall that stands above the open ground beside it. Laws, first broken wins: the lattice's, footing-bad
// (at null: not a closed record of exactly these four own keys; at the field, in key order: `as` not an owner, deep or
// hollow not a whole number 0..1024, owner not an owner), owner-absent, owner-present (at `as`), not-on-ground (at the
// owner), then column by column hollow-below-band and column-full (at [r, c]).
// With `root` besides (v1.5): a grid like the ground, the height of the rock's top in each column. A wall goes no deeper than
// the rock it meets, though always to the hollow's floor, which goes through rock; a floor already on rock has no wall
// there. `rested`: the ring's columns whose foot is at or below the root. `clipped` counts only walls the band cut short of
// both. Its law, root-bad (at null, its row or its cell, as support-check refuses it), comes after the four fields'.
const T_KEYS = ['as', 'deep', 'hollow', 'owner'];
const FOOTING_MAX = 1024;
const N8 = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
// readRoot(v, side) -> {ok, root} a snapshot of the caller's grid, or the refusal at its row or its cell
function readRoot(v, side) {
  if (isList(v) !== true || own(v, 'length') !== side) return no('root-bad');
  const root = [];
  for (let r = 0; r < side; r++) {
    const row = list(own(v, String(r)), side, side);
    if (row === null) {
      const raw = own(v, String(r)), n = isList(raw) === true ? own(raw, 'length') : null;
      if (n !== side) return no('root-bad', [r]);
      for (let c = 0; c < side; c++) if (own(raw, String(c)) === ABSENT) return no('root-bad', [r, c]);
    }
    const c = row.findIndex((x) => !isInt(x) || x < -Z_LIMIT || x > Z_LIMIT);
    if (c !== -1) return no('root-bad', [r, c]);
    root.push(row);
  }
  return { ok: true, root };
}
function readFooting(T) {
  if (!isObj(T) || (!keysAre(T, T_KEYS) && !keysAre(T, T_KEYS.concat('root')))) return no('footing-bad');
  const isOwner = (x) => typeof x === 'string' && OWNER.test(x) && x !== 'ground';
  const isDepth = (x) => isInt(x) && x >= 0 && x <= FOOTING_MAX;
  const out = { ok: true };
  for (const k of T_KEYS) {
    const v = own(T, k);
    if (!(k === 'as' || k === 'owner' ? isOwner(v) : isDepth(v))) return no('footing-bad', k);
    out[k] = v;
  }
  out.root = own(T, 'root');
  return out;
}
function footing(L, T) {
  const W = readLattice(L);
  if (!W.ok) return W;
  const f = readFooting(T);
  if (!f.ok) return f;
  let root = null;
  if (f.root !== ABSENT) {
    const g = readRoot(f.root, W.side);
    if (!g.ok) return g;
    root = g.root;
  }
  if (!W.owners.has(f.owner)) return no('owner-absent', f.owner);
  if (W.owners.has(f.as)) return no('owner-present', f.as);
  const floor = new Map();                                // resting column -> its floor
  for (const [k, runs] of W.cols) {
    if (runs[0][2] === f.owner && runs[0][0] === W.ground[Math.floor(k / W.side)][k % W.side]) floor.set(k, runs[0][0]);
  }
  if (floor.size === 0) return no('not-on-ground', f.owner);
  const groundActs = [], fillActs = [];
  let cells = 0, blocks = 0, hollowed = 0, low = Infinity, clipped = 0, shown = 0, rested = 0;
  for (const k of [...floor.keys()].sort((a, b) => a - b)) {
    const r = Math.floor(k / W.side), c = k % W.side, top = floor.get(k);
    let edge = false, open = top;
    for (const [dr, dc] of N8) {
      const rr = r + dr, cc = c + dc, on = rr >= 0 && cc >= 0 && rr < W.side && cc < W.side, kk = rr * W.side + cc;
      if (on && floor.has(kk)) continue;
      edge = true;
      if (!on) continue;
      const g = W.ground[rr][cc], there = W.cols.get(kk);
      if (!(there && there[0][0] === g)) open = Math.min(open, g);
    }
    if (!edge) {
      if (f.hollow === 0) continue;
      if (top - f.hollow < W.zMin) return no('hollow-below-band', [r, c]);
      groundActs.push({ op: 'ground', r, c, h: top - f.hollow });
      hollowed += f.hollow;
      continue;
    }
    cells++;
    shown = Math.max(shown, top - open);
    let lo = Math.min(open - f.deep, top - f.hollow);
    if (root !== null) lo = Math.max(lo, Math.min(root[r][c], top - f.hollow));
    if (lo < W.zMin) { lo = W.zMin; clipped++; }
    if (root !== null && lo <= root[r][c]) rested++;
    low = Math.min(low, lo);
    if (lo === top) continue;
    if (W.cols.get(k).length + 1 > RUNS_MAX) return no('column-full', [r, c]);
    groundActs.push({ op: 'ground', r, c, h: lo });
    fillActs.push({ op: 'fill', r, c, lo, hi: top, owner: f.as });
    blocks += top - lo;
  }
  const out = { ok: true, owner: f.owner, as: f.as, acts: groundActs.concat(fillActs), cells, blocks, hollowed, low, clipped, shown };
  if (root !== null) out.rested = rested;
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

const api = { place, turn, front, footing, canonical, STORY, VERSION, EDGE };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts.anchor = api; }

// ---- CLI ---------------------------------------------------------------------------------------------------------
function cli() {
  const HELP = [
    'anchor ' + VERSION,
    '  node anchor.js place LATTICE.json BUILDING.json PLACEMENT.json   the lattice edits that set the building down',
    '  PLACEMENT is {"r", "c", "facing", "z"}: block row and column, 0..3 clockwise quarter turns, the block height of story 0',
    '  node anchor.js front FRONT.json   the default front: which of the building\'s sides meets the road',
    '  FRONT is {"face": "eave"|"gable", "facing": 0..3, "ridge": "ns"|"ew" (the building\'s own), "road": "n"|"e"|"s"|"w" (the lot side)}',
    '  node anchor.js footing LATTICE.json FOOTING.json   the foundation under a building already on the lot',
    '  FOOTING is {"as": the foundation\'s owner, "deep": blocks below the open ground, "hollow": blocks emptied inside, "owner": the building}',
    '  and, if it stands over rock, "root": a grid like the ground, the height of the rock\'s top, where a wall stops',
    '  exit 0 placed (the edits on stdout) · 3 refused (one JSON line on stderr, with the cell) · 2 usage',
    '  ' + EDGE,
  ].join('\n');
  const argv = process.argv.slice(2);
  if (!argv[0] || argv[0] === '--help' || argv[0] === '-h') { process.stdout.write(HELP + '\n'); process.exitCode = argv[0] ? 0 : 2; return; }
  if (argv[0] === 'front' && argv.length === 2) {
    let d, r;
    try { d = JSON.parse(require('fs').readFileSync(argv[1], 'utf8')); r = front(d); } catch (e) { r = no('unreadable', argv[1]); }
    if (!r.ok) { process.stderr.write(JSON.stringify(r) + '\n'); process.exitCode = 3; return; }
    process.stdout.write(canonical(r) + '\n');
    process.exitCode = 0;
    return;
  }
  const footed = argv[0] === 'footing' && argv.length === 3;
  if (!footed && (argv[0] !== 'place' || argv.length !== 4)) { process.stderr.write(HELP + '\n'); process.exitCode = 2; return; }
  // each input is read and judged before the next file is opened, so the first broken law wins as it does in place()
  const docs = [];
  const judges = footed ? [readLattice, readFooting] : [readLattice, readBuilding, readPlacement];
  let r = null;
  for (let i = 0; i < judges.length && !r; i++) {
    let d;
    try { d = JSON.parse(require('fs').readFileSync(argv[i + 1], 'utf8')); } catch (e) { r = no('unreadable', argv[i + 1]); break; }
    const j = judges[i](d);
    if (!j.ok) r = j;
    docs.push(d);
  }
  if (!r) r = footed ? footing(docs[0], docs[1]) : place(docs[0], docs[1], docs[2]);
  if (!r.ok) { process.stderr.write(JSON.stringify(r) + '\n'); process.exitCode = 3; return; }
  process.stdout.write(canonical(r) + '\n');
  process.exitCode = 0;
}
if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) cli();
})();
