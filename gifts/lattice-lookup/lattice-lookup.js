#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// lattice-lookup — what piece goes at each corner of a building: the eight cells around a lattice corner make one of
// 256 patterns, the cube's 48 symmetries fold those into 22 classes, and a style pack is complete for a use when every
// class the building meets has a tile.
//
// The Plat's workshop (plan §3.5): the game works out what each face is — wall, door, window, corner, eave, base — from
// the corner pattern on the lattice (Gs, the lookup: 256 cube patterns fall into 22 classes) and from the building's
// use; a pack is complete when every class it can meet has a tile, checked. This gift is that lookup's ground: the
// classes, the symmetry that carries a pattern onto its class's representative (so one authored tile serves every
// pattern in its class, turned or mirrored), the census of classes a building meets, and the completeness check.
//
// A corner's pattern: bit i (0..7) is set when the cell at offset (row (i>>1)&1, column i&1, height i>>2) from the
// corner's lowest cell is filled. A symmetry g is a permutation of the three axes and a flip of each: the corner with
// coordinates (x, y, z) = (column bit, row bit, height bit) goes to the corner whose k-th coordinate is
// old[perm[k]] XOR flip[k]; g·P has bit g(i) set exactly when P has bit i set. A class's representative is the
// smallest pattern in its orbit; classes are numbered by representative, 0 (empty) to 21 (full). For each pattern the
// answer names the smallest (perm, flip), in lexicographic order, that carries it onto its representative, so two
// builds that enumerate the group differently still give the same answer.
//
//   node lattice-lookup.js classes                 the 22 classes: representative, orbit size, cells filled
//   node lattice-lookup.js classify P              one pattern (0..255): its class and the symmetry to its rep
//   node lattice-lookup.js census BUILDING.json    the classes a folded building meets, with a first corner each
//   node lattice-lookup.js check PACK.json BUILDING.json   is the pack complete for the building's use?
//   node lattice-lookup.js --help
//
// lattice-lookup names the class at each corner and checks a pack covers them; it does NOT draw a tile, choose a
// style, read a roof form, place a building or decide a feature.
//
// MIT License. No dependencies. No network, no clock, no randomness, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1.3';
const EDGE = 'lattice-lookup names the class at each corner and checks a pack covers them; it does NOT draw a tile, '
  + 'choose a style, read a roof form, place a building or decide a feature.';
const NAME = /^[a-z0-9][a-z0-9._-]{0,63}$/;
const USES = ['barn', 'civic', 'factory', 'office', 'residence', 'store'];
const RUNS_MAX = 65536;
const SPAN_MAX = 4096;          // a building's extent on any axis, in cells
const VERTS_MAX = 1 << 24;      // corners a census may visit

function no(reason, at) { return { ok: false, reason, at: at === undefined ? null : at }; }
const isInt = (x) => Number.isSafeInteger(x);

// ---- reading the caller's values (v1.2: palette-binding v1.1's reader, the one style-check composes) -------------
// Every value is read ONCE, from its own property descriptor: no getter, method, iterator or species of the caller's
// ever runs, and nothing after judgment reads the caller's objects again. A value behind a getter is no value.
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

// ---- the group, generated by closure from three generators (the oracle enumerates signed permutations directly) ----
const ID = { perm: [0, 1, 2], flip: [0, 0, 0] };
// compose(a, b) = a after b: coordinate k of (a∘b)(v) = (b(v))[a.perm[k]] ^ a.flip[k]
function compose(a, b) {
  const perm = [0, 1, 2].map((k) => b.perm[a.perm[k]]);
  const flip = [0, 1, 2].map((k) => b.flip[a.perm[k]] ^ a.flip[k]);
  return { perm, flip };
}
const keyOf = (g) => g.perm.join('') + g.flip.join('');
function generate() {
  const gens = [
    { perm: [1, 0, 2], flip: [0, 1, 0] },   // a quarter turn about the height axis
    { perm: [0, 2, 1], flip: [0, 0, 1] },   // a quarter turn about the column axis
    { perm: [0, 1, 2], flip: [1, 0, 0] },   // a mirror across the column axis
  ];
  const seen = new Map([[keyOf(ID), ID]]);
  const queue = [ID];
  for (let h = 0; h < queue.length; h++) {
    for (const s of gens) {
      const g = compose(s, queue[h]);
      if (!seen.has(keyOf(g))) { seen.set(keyOf(g), g); queue.push(g); }
    }
  }
  return [...seen.values()];
}
const GROUP = generate();
const lexLess = (a, b) => { const x = a.perm.concat(a.flip), y = b.perm.concat(b.flip); for (let i = 0; i < 6; i++) if (x[i] !== y[i]) return x[i] < y[i]; return false; };
function cornerMap(g) {
  const out = [];
  for (let i = 0; i < 8; i++) {
    const v = [i & 1, (i >> 1) & 1, i >> 2];
    const w = [0, 1, 2].map((k) => v[g.perm[k]] ^ g.flip[k]);
    out.push(w[0] | (w[1] << 1) | (w[2] << 2));
  }
  return out;
}
const MAPS = GROUP.map(cornerMap);
function act(gi, P) { let Q = 0; for (let i = 0; i < 8; i++) if (P & (1 << i)) Q |= 1 << MAPS[gi][i]; return Q; }
const mirrorOf = (g) => {
  let inv = 0; for (let a = 0; a < 3; a++) for (let b = a + 1; b < 3; b++) if (g.perm[a] > g.perm[b]) inv++;
  return ((inv + g.flip[0] + g.flip[1] + g.flip[2]) & 1) === 1;
};

// the table: every pattern's representative and its lexicographically smallest carrying symmetry
const REP = new Array(256), CARRY = new Array(256);
for (let P = 0; P < 256; P++) {
  let rep = 256, best = null;
  for (let gi = 0; gi < GROUP.length; gi++) {
    const Q = act(gi, P);
    if (Q < rep) { rep = Q; best = GROUP[gi]; } else if (Q === rep && lexLess(GROUP[gi], best)) best = GROUP[gi];
  }
  REP[P] = rep; CARRY[P] = best;
}
const REPS = [...new Set(REP)].sort((a, b) => a - b);
const CLASS_OF = new Map(REPS.map((r, i) => [r, i]));
const popcount = (P) => { let n = 0; for (let i = 0; i < 8; i++) n += (P >> i) & 1; return n; };

function classes() {
  return REPS.map((rep, i) => ({ class: i, rep, orbit: REP.filter((r) => r === rep).length, filled: popcount(rep) }));
}

// the inverse of g: the symmetry that carries the representative back onto the pattern — the one a renderer applies
// to a tile authored for the representative (read 1 f1: B3.4 had it the wrong way round)
function inverse(g) {
  const perm = [0, 0, 0], flip = [0, 0, 0];
  for (let k = 0; k < 3; k++) { perm[g.perm[k]] = k; flip[g.perm[k]] = g.flip[k]; }
  return { perm, flip };
}

function classify(P) {
  if (!isInt(P) || P < 0 || P > 255) return no('pattern-bad');
  const g = CARRY[P], h = inverse(g);
  return {
    ok: true, pattern: P, class: CLASS_OF.get(REP[P]), rep: REP[P], perm: g.perm.slice(), flip: g.flip.slice(), mirror: mirrorOf(g),
    place: { perm: h.perm, flip: h.flip },
  };
}

// ---- a building's corners ------------------------------------------------------------------------------------------
// readRuns(B): B is a folded building (massing-store's answer) or any object carrying `use` and `runs`; only those two
// fields are read. runs: [r, c, lo, hi] safe integers, r, c >= 0, lo < hi, in column order then height, runs in one
// column disjoint.
function readRuns(B) {
  if (!isObj(B)) return no('building-bad');
  const use = own(B, 'use');
  if (typeof use !== 'string' || !USES.includes(use)) return no('use-bad');
  const R = list(own(B, 'runs'), 1, RUNS_MAX);
  if (R === null) return no('runs-bad');
  const cols = new Map();
  let prev = null, r0 = Infinity, c0 = Infinity, r1 = -1, c1 = -1, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < R.length; i++) {
    const x = list(R[i], 4, 4);   // kills: LL21 (the judged values, never the caller's iterator)
    if (x === null || !x.every(isInt)) return no('run-bad', i);
    const r = x[0], c = x[1], lo = x[2], hi = x[3];
    if (r < 0 || c < 0 || lo >= hi) return no('run-bad', i);
    if (prev !== null && (r < prev[0] || (r === prev[0] && c < prev[1]) || (r === prev[0] && c === prev[1] && lo < prev[2]))) {
      return no('runs-not-canonical', i);
    }
    prev = [r, c, hi];
    const k = r + ',' + c;
    if (!cols.has(k)) cols.set(k, []);
    cols.get(k).push([lo, hi]);
    r0 = Math.min(r0, r); c0 = Math.min(c0, c); r1 = Math.max(r1, r); c1 = Math.max(c1, c); z0 = Math.min(z0, lo); z1 = Math.max(z1, hi);
  }
  if (r1 - r0 + 1 > SPAN_MAX || c1 - c0 + 1 > SPAN_MAX || z1 - z0 > SPAN_MAX) return no('building-too-big');
  if ((r1 - r0 + 2) * (c1 - c0 + 2) * (z1 - z0 + 1) > VERTS_MAX) return no('building-too-big');
  return { ok: true, use, cols, box: [r0, c0, z0, r1 + 1, c1 + 1, z1] };
}

const filledAt = (cols, r, c, z) => { const runs = cols.get(r + ',' + c); if (!runs) return false; for (const [lo, hi] of runs) { if (z < lo) return false; if (z < hi) return true; } return false; };

// census(B) -> {ok, use, classes: [{class, count, first: [r, c, z]}, ...] by class}: every lattice corner whose eight
// cells are neither all empty nor all filled; a corner is named by its lowest cell (row, column, height) — so a corner
// at the building's outer edge has a negative or past-the-end coordinate. Interior and air need no tile.
function census(B) {
  const R = readRuns(B);
  if (!R.ok) return R;
  const [r0, c0, z0, r1, c1, z1] = R.box;
  const tally = new Map();
  for (let r = r0 - 1; r < r1; r++) for (let c = c0 - 1; c < c1; c++) for (let z = z0 - 1; z < z1; z++) {
    let P = 0;
    for (let i = 0; i < 8; i++) if (filledAt(R.cols, r + ((i >> 1) & 1), c + (i & 1), z + (i >> 2))) P |= 1 << i;
    if (P === 0 || P === 255) continue;
    const k = CLASS_OF.get(REP[P]);
    if (!tally.has(k)) tally.set(k, { class: k, count: 0, first: [r, c, z] });
    tally.get(k).count++;
  }
  return { ok: true, use: R.use, classes: [...tally.values()].sort((a, b) => a.class - b.class) };
}

// a style pack: {"v": 1, "style": NAME, "tiles": {USE: {"<class>": TILE, ...}, ...}}; classes 1..20 only (empty and
// full need no tile); a tile is a NAME.
function readPack(P) {
  // the contract's order: the pack's shape (keys, style, tiles) before its version, then each use (read 1 f4)
  const R = record(P, ['style', 'tiles', 'v']);
  if (R === null) return no('pack-bad');
  if (typeof R.style !== 'string' || !NAME.test(R.style)) return no('pack-bad', 'style');
  if (!isObj(R.tiles)) return no('pack-bad', 'tiles');
  if (R.v !== 1) return no('pack-version');
  // every own key judged, never an inherited use (read 1 f2), key by key in UTF-16 order: each key's law, then its value,
  // before the next key is touched (style-check read 1 f3); coverage reads exactly what was validated
  const covered = new Map();
  const us = keys(R.tiles);
  if (us === null) return no('pack-bad', 'tiles');
  for (const u of us) {
    if (!USES.includes(u)) return no('pack-use-bad', u);
    const t = own(R.tiles, u);   // kills: LL22 (read after its key is judged, not snapshotted first)
    if (!isObj(t)) return no('pack-bad', u);
    const ks = keys(t);
    if (ks === null) return no('pack-bad', u);
    const set = new Set();
    for (const k of ks) {
      if (!/^(?:[1-9]|1[0-9]|20)$/.test(k)) return no('pack-class-bad', [u, k]);
      const v = own(t, k);
      if (typeof v !== 'string' || !NAME.test(v)) return no('pack-tile-bad', [u, k]);
      set.add(Number(k));
    }
    covered.set(u, set);
  }
  return { ok: true, covered };
}

// check(pack, B) -> {ok: true, complete, use, missing: [{class, first}], covered} or a refusal: complete when every
// class the building meets has a tile for its use; missing lists the rest by class with the first corner of each.
function check(pack, B) {
  const p = readPack(pack);
  if (!p.ok) return p;
  const c = census(B);
  if (!c.ok) return c;
  const t = p.covered.get(c.use) || new Set();
  const missing = c.classes.filter((x) => !t.has(x.class)).map((x) => ({ class: x.class, first: x.first }));
  return { ok: true, complete: missing.length === 0, use: c.use, covered: c.classes.length - missing.length, missing };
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

const api = { classes, classify, census, check, canonical, GROUP_SIZE: GROUP.length, VERSION, EDGE };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['lattice-lookup'] = api; }

// ---- CLI ---------------------------------------------------------------------------------------------------------
function cli() {
  const HELP = [
    'lattice-lookup ' + VERSION,
    '  node lattice-lookup.js classes                        the 22 classes of the 256 corner patterns',
    '  node lattice-lookup.js classify P                     a pattern 0..255: its class and the symmetry to its rep',
    '  node lattice-lookup.js census BUILDING.json           the classes a folded building (massing-store) meets',
    '  node lattice-lookup.js check PACK.json BUILDING.json  is the style pack complete for the building\'s use',
    '  exit 0 answered (check: complete) · 1 check: a class has no tile (named) · 3 refused (one JSON line on stderr) · 2 usage',
    '  ' + EDGE,
  ].join('\n');
  const argv = process.argv.slice(2);
  if (!argv[0] || argv[0] === '--help' || argv[0] === '-h') { process.stdout.write(HELP + '\n'); process.exitCode = argv[0] ? 0 : 2; return; }
  const want = { classes: 1, classify: 2, census: 2, check: 3 }[argv[0]];
  if (!want || argv.length !== want) { process.stderr.write(HELP + '\n'); process.exitCode = 2; return; }
  const read = (f) => { try { return { ok: true, v: JSON.parse(require('fs').readFileSync(f, 'utf8')) }; } catch (e) { return no('unreadable', f); } };
  let r;
  if (argv[0] === 'classes') r = { ok: true, classes: classes() };
  else if (argv[0] === 'classify') r = /^(0|[1-9][0-9]{0,2})$/.test(argv[1]) ? classify(Number(argv[1])) : no('pattern-bad');
  else if (argv[0] === 'census') { const b = read(argv[1]); r = b.ok ? census(b.v) : b; }
  else {
    // the pack is read and judged before the building's file is opened (read 1 f3)
    const p = read(argv[1]);
    const pv = p.ok ? readPack(p.v) : p;
    const b = pv.ok ? read(argv[2]) : pv;
    r = !p.ok ? p : !pv.ok ? pv : !b.ok ? b : check(p.v, b.v);
  }
  if (!r.ok) { process.stderr.write(JSON.stringify(r) + '\n'); process.exitCode = 3; return; }
  process.stdout.write(canonical(r) + '\n');
  process.exitCode = argv[0] === 'check' && !r.complete ? 1 : 0;
}
if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) cli();
})();
