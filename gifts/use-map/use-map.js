#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// use-map — where a building's doors and windows go: every straight run of wall (a façade) gets its openings spaced
// along its whole length by what the building is used for, one main door on the front, a bay on every bump-out, and
// the player's own overrides kept on the story-cube face they were written on.
//
// The Plat's workshop (plan §3.5): "Use is a second map … the same square bump-out is a bay window on a house, a
// display window on a store, a loading dock on a factory. Deterministic: (shape, use, style) → features." Corner
// classes (the lattice-lookup gift) dress the frame — corner boards, eaves, the base. They cannot say where a door
// goes. This gift is the façade half: it reads the building as massing-store folds it and answers, for every façade,
// which openings it has, where, how wide, and which palette role each frame takes (door or trim).
//
// Openings are laid per façade at half-block grain (8 half-blocks to a story cube), never per tile: on a three-cube
// front no per-tile layout gives five even bays, and an even five-bay row always puts two openings on the tile seams
// (the New England vernacular pack's DERIVED-V3). On a façade W half-blocks long, with margin m, opening width w and
// pitch p, the count is the largest n with (n - 1)·p + w <= W - 2m, and the centres are W/2 + (k - (n - 1)/2)·p.
//
//   node use-map.js table                                   the default use table (read from the vernacular pack)
//   node use-map.js check-table TABLE.json                  judge a use table
//   node use-map.js map BUILDING.json SETTING.json [TABLE.json]   a building's façades and their openings
//   node use-map.js --help
//
// use-map lays a building's doors and windows along its façades by use and names each frame's palette role; it does
// NOT draw a tile, choose a style, pick the front, roof a building or place a building on a lot.
//
// MIT License. No dependencies. No network, no clock, no randomness, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1.3';
const EDGE = 'use-map lays a building\'s doors and windows along its façades by use and names each frame\'s palette '
  + 'role; it does NOT draw a tile, choose a style, pick the front, roof a building or place a building on a lot.';
const SIDES = ['n', 'e', 's', 'w'];
const DIR = { n: [-1, 0], e: [0, 1], s: [1, 0], w: [0, -1] };   // the neighbour a side's face looks at
const OPP = { n: 's', e: 'w', s: 'n', w: 'e' };
const CUBE = 8;                 // half-blocks across one story-cube face
const RUNS_MAX = 65536;
const SPAN_MAX = 4096;          // a building's extent on any axis, in cells
const CELLS_MAX = 65536;        // story cubes in one building (the answer lists every façade)
const OVERRIDES_MAX = 4096;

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
/* >>> gift-block use-table · a shared block, stamped verbatim from the house's block source; edit the source, never this copy >>> */
/* use-table: a use table's laws, read without running the caller's code (use-map's table, v1.2: v1 and v2 tables, the
   front-face column). Needs the caller-reader block above it (isObj, own, keys, record) and the host's no(reason, at).
   utReadTable(T) -> {ok: true, kinds: Map(kind -> role), uses: Map(use -> {bay, door, margin, slots, frontFace})} or the
   first broken law, by name. Every identifier is prefixed (UT_, ut) because a tenant may define its own USES, NAME or
   ROLES (style-check does). Tenants: use-map (S01.0233, the first slice of a style pack carrying its use table);
   style-check next. */
const UT_NAME = /^[a-z0-9][a-z0-9._-]{0,63}$/;
const UT_USES = ['barn', 'civic', 'factory', 'office', 'residence', 'store'];
const UT_ROLES = ['door', 'trim'];
const UT_SLOTS = ['front_ground', 'front_upper', 'other_ground', 'other_upper'];
const UT_KINDS_MAX = 64;
const UT_WIDTH_MAX = 64;           // half-blocks
const UT_PITCH_MAX = 256;
const UT_MARGIN_MAX = 64;
const utIsEven = (x) => Number.isSafeInteger(x) && x % 2 === 0;
// Order: the table's keys (table-bad), its version (1 or 2), the kinds map key by key, then each use in order and,
// within a use, its keys in UTF-16 order (bay, door, front_face (v2 only), front_ground, front_upper, margin,
// other_ground, other_upper). A v2 use carries front_face, eave | gable | null; a v1 use carries none and reads as null.
const UT_USE_KEYS_V1 = ['bay', 'door', 'front_ground', 'front_upper', 'margin', 'other_ground', 'other_upper'];
const UT_USE_KEYS_V2 = ['bay', 'door', 'front_face', 'front_ground', 'front_upper', 'margin', 'other_ground', 'other_upper'];
function utReadTable(T) {
  const t = record(T, ['kinds', 'uses', 'v']);
  if (t === null) return no('table-bad');
  if (t.v !== 1 && t.v !== 2) return no('table-version');
  if (!isObj(t.kinds)) return no('table-bad', 'kinds');
  const kk = keys(t.kinds);
  if (kk === null || kk.length < 1 || kk.length > UT_KINDS_MAX) return no('table-bad', 'kinds');
  const kinds = new Map();
  for (const k of kk) {
    if (!UT_NAME.test(k)) return no('kind-bad', k);
    const v = record(own(t.kinds, k), ['role']);
    if (v === null || typeof v.role !== 'string' || !UT_ROLES.includes(v.role)) return no('kind-bad', k);
    kinds.set(k, v.role);
  }
  if (!isObj(t.uses)) return no('table-bad', 'uses');
  const uk = keys(t.uses);
  if (uk === null || uk.length !== UT_USES.length || !uk.every((x, i) => x === UT_USES[i])) return no('table-uses-bad');
  const uses = new Map();
  for (const u of UT_USES) {
    const e = record(own(t.uses, u), t.v === 2 ? UT_USE_KEYS_V2 : UT_USE_KEYS_V1);
    if (e === null) return no('use-entry-bad', u);
    const bay = record(e.bay, ['kind', 'width']);
    if (bay === null || !kinds.has(bay.kind) || !utWidthOk(bay.width)) return no('bay-bad', u);
    const door = record(e.door, ['at', 'kind', 'width']);
    if (door === null || (door.at !== 'centre' && door.at !== 'end') || kinds.get(door.kind) !== 'door' || !utWidthOk(door.width)) {
      return no('door-bad', u);
    }
    const frontFace = t.v === 2 ? e.front_face : null;
    if (frontFace !== null && frontFace !== 'eave' && frontFace !== 'gable') return no('front-face-bad', u);
    const slots = {};
    for (const s of UT_SLOTS.slice(0, 2)) { const x = utReadSlot(e[s], kinds); if (x === null) return no('slot-bad', [u, s]); slots[s] = x; }
    if (!isInt(e.margin) || e.margin < 0 || e.margin > UT_MARGIN_MAX) return no('margin-bad', u);
    for (const s of UT_SLOTS.slice(2)) { const x = utReadSlot(e[s], kinds); if (x === null) return no('slot-bad', [u, s]); slots[s] = x; }
    uses.set(u, { bay: { kind: bay.kind, width: bay.width }, door: { at: door.at, kind: door.kind, width: door.width }, margin: e.margin, slots, frontFace });
  }
  return { ok: true, kinds, uses };
}
const utWidthOk = (w) => utIsEven(w) && w >= 2 && w <= UT_WIDTH_MAX;
function utReadSlot(o, kinds) {
  if (!isObj(o)) return null;
  const k = keys(o);
  if (k === null) return null;
  const shape = k.join(',');
  if (shape === 'layout') { const x = record(o, ['layout']); return x !== null && x.layout === 'none' ? { layout: 'none' } : null; }
  if (shape === 'kind,layout,width') {
    const x = record(o, ['kind', 'layout', 'width']);
    if (x === null || x.layout !== 'one' || !kinds.has(x.kind) || !utWidthOk(x.width)) return null;
    return { layout: 'one', kind: x.kind, width: x.width };
  }
  if (shape === 'kind,layout,pitch,width') {
    const x = record(o, ['kind', 'layout', 'pitch', 'width']);
    if (x === null || x.layout !== 'even' || !kinds.has(x.kind) || !utWidthOk(x.width)) return null;
    if (!utIsEven(x.pitch) || x.pitch < x.width || x.pitch > UT_PITCH_MAX) return null;   // kills: UM-pitch (openings never overlap)
    return { layout: 'even', kind: x.kind, width: x.width, pitch: x.pitch };
  }
  return null;
}
/* <<< gift-block use-table <<< */

// ---- the default use table: the vernacular pack's use map (§4) and front-face table (§3), in half-blocks ----------
// Pencil numbers. Widths: a window a block wide is 2; a display window or a double door 4; a barn's great door 8.
const W2 = (kind) => ({ kind, layout: 'even', pitch: 4, width: 2 });
// v1.2 (owed use-map-table-front-face): table v2 carries §3's front face per use, the face anchor's front() joins with
// the ridge and the road. Each value is §3's row: residence eave (First Period, Cape, Georgian, Federal: the federal-white
// default style's period); barn gable (New England and bank barns, from the 1830s: the Maine pack's region); store gable
// (village, 1830s on); factory eave (the mill's long side). Civic and office are null: §3 has no row for them.
const DEFAULT_TABLE = {
  v: 2,
  kinds: {
    'bay-window': { role: 'trim' }, 'display-window': { role: 'trim' }, door: { role: 'door' },
    'double-door': { role: 'door' }, 'great-door': { role: 'door' }, 'hay-door': { role: 'door' },
    'loading-dock': { role: 'door' }, 'recessed-door': { role: 'door' }, 'small-window': { role: 'trim' },
    'tall-window': { role: 'trim' }, window: { role: 'trim' },
  },
  uses: {
    barn: {
      front_face: 'gable',
      bay: { kind: 'door', width: 2 }, door: { at: 'centre', kind: 'great-door', width: 8 },
      front_ground: { kind: 'small-window', layout: 'even', pitch: 8, width: 2 },
      front_upper: { kind: 'hay-door', layout: 'one', width: 4 }, margin: 4,
      other_ground: { kind: 'small-window', layout: 'even', pitch: 8, width: 2 },
      other_upper: { kind: 'small-window', layout: 'even', pitch: 8, width: 2 },
    },
    civic: {
      front_face: null,
      bay: { kind: 'window', width: 2 }, door: { at: 'centre', kind: 'double-door', width: 4 },
      front_ground: { kind: 'tall-window', layout: 'even', pitch: 6, width: 2 },
      front_upper: { kind: 'tall-window', layout: 'even', pitch: 6, width: 2 }, margin: 4,
      other_ground: { kind: 'tall-window', layout: 'even', pitch: 6, width: 2 },
      other_upper: { kind: 'tall-window', layout: 'even', pitch: 6, width: 2 },
    },
    factory: {
      front_face: 'eave',
      bay: { kind: 'loading-dock', width: 4 }, door: { at: 'centre', kind: 'door', width: 2 },
      front_ground: W2('tall-window'), front_upper: W2('tall-window'), margin: 2,
      other_ground: W2('tall-window'), other_upper: W2('tall-window'),
    },
    office: {
      front_face: null,
      bay: { kind: 'bay-window', width: 4 }, door: { at: 'centre', kind: 'door', width: 2 },
      front_ground: W2('window'), front_upper: W2('window'), margin: 2,
      other_ground: W2('window'), other_upper: W2('window'),
    },
    residence: {
      front_face: 'eave',
      bay: { kind: 'bay-window', width: 4 }, door: { at: 'centre', kind: 'door', width: 2 },
      front_ground: W2('window'), front_upper: W2('window'), margin: 2,
      other_ground: W2('window'), other_upper: W2('window'),
    },
    store: {
      front_face: 'gable',
      bay: { kind: 'display-window', width: 4 }, door: { at: 'centre', kind: 'recessed-door', width: 4 },
      front_ground: { kind: 'display-window', layout: 'even', pitch: 6, width: 4 },
      front_upper: W2('window'), margin: 2, other_ground: W2('window'), other_upper: W2('window'),
    },
  },
};

// ---- the table -----------------------------------------------------------------------------------------------------

// ---- the building: lattice-lookup's building, as massing-store folds it ------------------------------------------
function readBuilding(B) {
  if (!isObj(B)) return no('building-bad');
  const use = own(B, 'use');
  if (typeof use !== 'string' || !UT_USES.includes(use)) return no('use-bad');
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
    n += hi - lo;   // kills: UM-cells (every run counts; the bound is judged after every run)
  }
  if (r1 - r0 + 1 > SPAN_MAX || c1 - c0 + 1 > SPAN_MAX || z1 - z0 > SPAN_MAX || n > CELLS_MAX) return no('building-too-big');
  const cells = new Set();
  for (const [r, c, lo, hi] of runs) for (let z = lo; z < hi; z++) cells.add(r + ',' + c + ',' + z);
  return { ok: true, use, cells, z0 };
}

// ---- the setting: the front and the player's overrides -----------------------------------------------------------
function readSetting(S, kinds) {
  const s = record(S, ['front', 'overrides', 'v']);
  if (s === null) return no('setting-bad');
  if (s.v !== 1) return no('setting-version');
  if (typeof s.front !== 'string' || !SIDES.includes(s.front)) return no('front-bad');
  const O = list(s.overrides, 0, OVERRIDES_MAX);
  if (O === null) return no('overrides-bad');
  const out = [], seen = new Set();
  for (let i = 0; i < O.length; i++) {
    const o = record(O[i], ['at', 'set']);
    if (o === null) return no('override-bad', i);
    const at = list(o.at, 4, 4);
    if (at === null || !at.slice(0, 3).every(isInt) || typeof at[3] !== 'string' || !SIDES.includes(at[3])) return no('override-bad', i);
    let set;
    if (o.set === 'blank') set = 'blank';
    else {
      const x = record(o.set, ['kind', 'width']);
      if (x === null || !kinds.has(x.kind) || !utIsEven(x.width) || x.width < 2 || x.width > CUBE) return no('override-bad', i);
      set = { kind: x.kind, width: x.width };
    }
    const k = at.join(',');
    if (seen.has(k)) return no('override-twice', i);
    seen.add(k);
    out.push({ at, set });
  }
  return { ok: true, front: s.front, overrides: out };
}

// ---- façades: maximal straight runs of exposed story-cube faces, one side, one story ------------------------------
// A face on side s of cell (r, c, z) is exposed when the cell is filled and its neighbour toward s is empty. On n and s
// a façade runs along increasing column (its line is the row); on e and w along increasing row (its line the column).
function cellAt(side, line, x) { return side === 'n' || side === 's' ? [line, x] : [x, line]; }
function facadesOf(cells) {
  const has = (r, c, z) => cells.has(r + ',' + c + ',' + z);
  const out = [];
  for (const side of SIDES) {
    const [dr, dc] = DIR[side];
    const groups = new Map();
    for (const key of cells) {
      const [r, c, z] = key.split(',').map(Number);
      if (has(r + dr, c + dc, z)) continue;
      const line = side === 'n' || side === 's' ? r : c, x = side === 'n' || side === 's' ? c : r;
      const g = z + ',' + line;
      if (!groups.has(g)) groups.set(g, { z, line, xs: [] });
      groups.get(g).xs.push(x);
    }
    const gs = [...groups.values()].sort((a, b) => a.z - b.z || a.line - b.line);
    for (const g of gs) {
      g.xs.sort((a, b) => a - b);
      let from = g.xs[0], last = from;
      for (let i = 1; i <= g.xs.length; i++) {
        if (i < g.xs.length && g.xs[i] === last + 1) { last = g.xs[i]; continue; }
        out.push(facade(has, side, g.z, g.line, from, last - from + 1));
        if (i < g.xs.length) { from = g.xs[i]; last = from; }
      }
    }
  }
  return out;
}
// a projection: both ends are outside corners whose return walls meet the body one cube back
function facade(has, side, z, line, from, cubes) {
  const [dr, dc] = DIR[side];
  const end = (x) => { const [r, c] = cellAt(side, line, x); return !has(r, c, z) && has(r - dr, c - dc, z); };
  return { side, z, line, from, cubes, projection: end(from - 1) && end(from + cubes) };   // kills: UM-proj (both ends)
}

// ---- the layout: one formula -------------------------------------------------------------------------------------
// the largest n with (n - 1)·p + w <= W - 2m; centres W/2 + (k - (n - 1)/2)·p, whole half-blocks since W and p are even
function evenCentres(W, m, w, p) {
  const room = W - 2 * m;
  if (room < w) return [];
  const n = Math.floor((room - w) / p) + 1;
  const out = [];
  for (let k = 0; k < n; k++) out.push((W + (2 * k - (n - 1)) * p) / 2);
  return out;
}
const overlaps = (a, b) => a.centre - a.width / 2 < b.centre + b.width / 2 && b.centre - b.width / 2 < a.centre + a.width / 2;

// ---- the map -----------------------------------------------------------------------------------------------------
// map(building, setting[, table]) -> {ok, use, front, door, facades: [...], orphans: [...]}; the table is judged first,
// then the building, then the setting.
function map(B, S, T) {
  const t = utReadTable(T === undefined ? DEFAULT_TABLE : T);
  if (!t.ok) return t;
  const b = readBuilding(B);
  if (!b.ok) return b;
  const s = readSetting(S, t.kinds);
  if (!s.ok) return s;
  const U = t.uses.get(b.use);
  const op = (kind, centre, width, source) => ({ kind, role: t.kinds.get(kind), centre, width, source });
  const F = facadesOf(b.cells);
  for (const f of F) {
    f.role = f.side === s.front ? 'front' : f.side === OPP[s.front] ? 'rear' : 'side';
    const W = CUBE * f.cubes;
    let opens = [];
    if (f.projection) {
      if (W - 2 * U.margin >= U.bay.width) opens.push(op(U.bay.kind, W / 2, U.bay.width, 'bay'));
    } else {
      const slot = U.slots[(f.role === 'front' ? 'front_' : 'other_') + (f.z === b.z0 ? 'ground' : 'upper')];
      if (slot.layout === 'one' && W - 2 * U.margin >= slot.width) opens.push(op(slot.kind, W / 2, slot.width, 'use'));
      if (slot.layout === 'even') opens = evenCentres(W, U.margin, slot.width, slot.pitch).map((c) => op(slot.kind, c, slot.width, 'use'));
    }
    f.openings = opens;
  }
  // the main door: the longest front ground façade, the first in order on a tie; laid first, overlapped openings dropped
  // (a front ground façade always exists: walk any lowest-story cell toward the front until the next cell is empty)
  let host = null, door;
  for (const f of F) if (f.role === 'front' && f.z === b.z0 && (host === null || f.cubes > host.cubes)) host = f;
  const W = CUBE * host.cubes, d = U.door;
  if (W - 2 * U.margin < d.width) door = { placed: false, why: 'too-narrow', side: host.side, z: host.z, line: host.line, from: host.from };
  else {
    const D = op(d.kind, d.at === 'centre' ? W / 2 : U.margin + d.width / 2, d.width, 'door');
    host.openings = host.openings.filter((o) => !overlaps(o, D)).concat([D]);   // kills: UM-door-overlap
    door = { placed: true, side: host.side, z: host.z, line: host.line, from: host.from, centre: D.centre, kind: d.kind };
  }
  // the overrides: each owns the openings centred on its own story-cube face; an unexposed face is an orphan
  // façades indexed by (side, story, line), so each override reads only its own line (kills: UM-override-scan); and
  // each façade's openings bucketed by the story-cube face their centre falls in, so an override touches only its own
  // bucket and the buckets an opening could reach (Outside Read the-plat-use-map/1, finding 5: a long wall's every
  // opening was rescanned per override)
  const byLine = new Map();
  for (const g of F) {
    const k = g.side + ',' + g.z + ',' + g.line;
    if (!byLine.has(k)) byLine.set(k, []);
    byLine.get(k).push(g);
    g.buckets = [];
    for (let q = 0; q < g.cubes; q++) g.buckets.push([]);
    for (const o of g.openings) g.buckets[Math.floor(o.centre / CUBE)].push(o);
  }
  // an opening is at most UT_WIDTH_MAX half-blocks wide, so one centred in face j reaches faces j - REACH .. j + REACH
  const REACH = UT_WIDTH_MAX / 2 / CUBE;
  const orphans = [];
  for (let i = 0; i < s.overrides.length; i++) {
    const { at, set } = s.overrides[i];
    const [r, c, z, side] = at;
    const line = side === 'n' || side === 's' ? r : c, x = side === 'n' || side === 's' ? c : r;
    const f = (byLine.get(side + ',' + z + ',' + line) || []).find((g) => x >= g.from && x < g.from + g.cubes);
    if (f === undefined) { orphans.push({ index: i, at }); continue; }   // kills: UM-orphan (never silently dropped)
    const k = x - f.from;
    let lostDoor = f.buckets[k].some((o) => o.source === 'door');   // the face's own openings go, the door among them
    f.buckets[k] = [];
    if (set !== 'blank') {
      const o = op(set.kind, CUBE * k + CUBE / 2, set.width, 'override');
      for (let j = Math.max(0, k - REACH); j <= Math.min(f.cubes - 1, k + REACH); j++) {   // kills: UM-reach
        const keep = [];
        for (const p of f.buckets[j]) { if (!overlaps(p, o)) keep.push(p); else if (p.source === 'door') lostDoor = true; }
        f.buckets[j] = keep;
      }
      f.buckets[k].push(o);
    }
    if (lostDoor && f === host && door.placed) door = { placed: false, why: 'overridden', side: host.side, z: host.z, line: host.line, from: host.from };
  }
  for (const f of F) { const all = []; for (const b of f.buckets) for (const o of b) all.push(o); f.openings = all; }   // no spread
  const facades = F.map((f) => ({
    side: f.side, z: f.z, line: f.line, from: f.from, cubes: f.cubes, role: f.role, projection: f.projection,
    openings: f.openings.slice().sort((a, b) => a.centre - b.centre).map((o) => ({
      kind: o.kind, role: o.role, centre: o.centre, width: o.width, source: o.source,
      cube: cellAt(f.side, f.line, f.from + Math.floor(o.centre / CUBE)),
    })),
  }));
  return { ok: true, use: b.use, front: s.front, door, facades, orphans };
}

function checkTable(T) {
  const t = utReadTable(T);
  return t.ok ? { ok: true, kinds: t.kinds.size, uses: t.uses.size } : t;
}
function table() { return JSON.parse(canonical(DEFAULT_TABLE)); }
// face(use[, table]) -> {ok: true, use, face}: the front face (eave | gable | null) the table names for a use, the face
// anchor's front() joins with the ridge and the road (v1.2). The table is judged first (the default when left out);
// a v1 table names no face. Refusals: the table's, then use-bad.
function face(use, T) {
  const t = utReadTable(arguments.length < 2 ? DEFAULT_TABLE : T);
  if (!t.ok) return t;
  if (typeof use !== 'string' || !UT_USES.includes(use)) return no('use-bad');
  return { ok: true, use, face: t.uses.get(use).frontFace };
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

const api = { map, table, checkTable, face, canonical, VERSION, EDGE };
Object.freeze(api);
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['use-map'] = api; }

// ---- CLI ---------------------------------------------------------------------------------------------------------
function cli() {
  const HELP = [
    'use-map ' + VERSION,
    '  node use-map.js table                                        the default use table',
    '  node use-map.js check-table TABLE.json                       judge a use table',
    '  node use-map.js map BUILDING.json SETTING.json [TABLE.json]  a folded building\'s façades and their openings',
    '  node use-map.js face USE [TABLE.json]                        the front face (eave, gable or null) the table names for a use',
    '  exit 0 answered · 3 refused (one JSON line on stderr) · 2 usage',
    '  ' + EDGE,
  ].join('\n');
  const argv = process.argv.slice(2);
  if (!argv[0] || argv[0] === '--help' || argv[0] === '-h') { process.stdout.write(HELP + '\n'); process.exitCode = argv[0] ? 0 : 2; return; }
  const ok = (argv[0] === 'table' && argv.length === 1) || (argv[0] === 'check-table' && argv.length === 2)
    || (argv[0] === 'map' && (argv.length === 3 || argv.length === 4)) || (argv[0] === 'face' && (argv.length === 2 || argv.length === 3));
  if (!ok) { process.stderr.write(HELP + '\n'); process.exitCode = 2; return; }
  const read = (f) => { try { return { ok: true, v: JSON.parse(require('fs').readFileSync(f, 'utf8')) }; } catch (e) { return no('unreadable', f); } };
  let r;
  if (argv[0] === 'table') r = { ok: true, table: table() };
  else if (argv[0] === 'check-table') { const t = read(argv[1]); r = t.ok ? checkTable(t.v) : t; }
  else if (argv[0] === 'face') { if (argv.length === 3) { const t = read(argv[2]); r = t.ok ? face(argv[1], t.v) : t; } else r = face(argv[1]); }
  else {
    // the table is read and judged before the building's file is opened, and the building before the setting's
    let tv;
    if (argv.length === 4) { const t = read(argv[3]); if (!t.ok) r = t; else { const j = utReadTable(t.v); if (!j.ok) r = j; else tv = t.v; } }
    if (r === undefined) {
      const b = read(argv[1]);
      const bj = b.ok ? readBuilding(b.v) : b;
      if (!bj.ok) r = bj;
      else { const s = read(argv[2]); r = s.ok ? map(b.v, s.v, tv) : s; }
    }
  }
  if (!r.ok) { process.stderr.write(JSON.stringify(r) + '\n'); process.exitCode = 3; return; }
  process.stdout.write(canonical(r) + '\n');
  process.exitCode = 0;
}
if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) cli();
})();
