#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// massing-store — a building made off-site: a box, then space added and space taken away, folded to the solid it
// fills in its own frame; and a lot's store of such buildings, each bounded and the store bounded too.
//
// The Plat's workshop (plan §3.5): a new building starts as a box. The player edits by adding space (a bump-out, a
// wing, a dormer) and removing space (a porch cut-in, a courtyard). Unanchored, a building stands on flat ground at
// height zero in its own frame; anchoring it into a lot is another block. This gift holds the frame and the edits and
// answers what the building fills, as column runs [r, c, lo, hi] in the same order the lattice gift keeps its solids,
// so an anchor can translate them without reshaping them.
//
// A building: {"v": 1, "id", "use", "frame": {"side", "z": [zMin, zMax]}, "edits": [{"op": "box"|"add"|"cut",
// "box": [r0, c0, z0, r1, c1, z1]}, ...]}. A box is half-open: rows [r0, r1), columns [c0, c1), heights [z0, z1).
// The edits are an act: they land whole or the first that breaks a law is named. An edit that changes nothing is
// refused (an intent that does nothing is a mistake the player should hear about), and so is one that leaves the
// building empty, in two pieces, off its ground, or over its size.
//
//   node massing-store.js fold BUILDING.json      the building's solid in its frame
//   node massing-store.js store STORE.json        a lot's store: every building folded, the store's totals
//   node massing-store.js --help
//
// massing-store holds a building's shape in its own frame; it does NOT place it in a lot, judge what holds it up,
// decide its faces, roof or features, or draw it.
//
// MIT License. No dependencies. No network, no clock, no randomness, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1.2';
const EDGE = 'massing-store holds a building\'s shape in its own frame; it does NOT place it in a lot, judge what holds '
  + 'it up, decide its faces, roof or features, or draw it.';
const SIDE_MAX = 128;            // a building's frame, blocks a side (32 stories' worth of footprint at 4 a story)
const Z_LOW = -32;               // eight stories of basement at most
const Z_HIGH = 128;              // thirty-two stories at most
const EDITS_MAX = 64;
const CELLS_MAX = 65536;         // per building
const STORE_MAX = 64;            // buildings per lot
const STORE_CELLS_MAX = 1048576; // per lot
const USES = ['barn', 'civic', 'factory', 'office', 'residence', 'store'];
const ID = /^[a-z0-9][a-z0-9._-]{0,63}$/;
const B_KEYS = ['edits', 'frame', 'id', 'use', 'v'];
const F_KEYS = ['side', 'z'];
const E_KEYS = ['box', 'op'];
const S_KEYS = ['buildings', 'v'];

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

// ---- runs: per column a sorted list of disjoint, non-touching [lo, hi) --------------------------------------------
function union(runs, lo, hi) {
  const out = [];
  let i = 0;
  while (i < runs.length && runs[i][1] < lo) out.push(runs[i++]);
  while (i < runs.length && runs[i][0] <= hi) { lo = Math.min(lo, runs[i][0]); hi = Math.max(hi, runs[i][1]); i++; }
  out.push([lo, hi]);
  while (i < runs.length) out.push(runs[i++]);
  return out;
}
function subtract(runs, lo, hi) {
  const out = [];
  for (const [a, b] of runs) {
    if (b <= lo || a >= hi) { out.push([a, b]); continue; }
    if (a < lo) out.push([a, lo]);
    if (b > hi) out.push([hi, b]);
  }
  return out;
}
const filled = (runs, lo, hi) => runs.reduce((n, [a, b]) => n + Math.max(0, Math.min(b, hi) - Math.max(a, lo)), 0);

// ---- the building ---------------------------------------------------------------------------------------------------
function readFrame(f) {
  if (!isObj(f) || !keysAre(f, F_KEYS)) return no('frame-bad');
  const side = own(f, 'side');
  if (!isInt(side) || side < 1 || side > SIDE_MAX) return no('frame-bad', 'side');
  const z = list(own(f, 'z'), 2, 2);   // a hole or a getter at an index is no list: frame-bad at z, as before
  if (z === null || !isInt(z[0]) || !isInt(z[1]) || z[0] < Z_LOW || z[0] > 0 || z[1] <= 0 || z[1] > Z_HIGH) {
    return no('frame-bad', 'z');
  }
  return { ok: true, side, zMin: z[0], zMax: z[1] };
}

// a box's shape: six safe integers read index by index (a hole in a sparse array is undefined, and refused: read 1
// F3), each extent positive. Containment in the frame is a later law (read 1 F1), so a well-formed box outside the
// frame is still named box-outside after the order law.
// v1.2: the judged six are returned as a snapshot (or null), so nothing later reads the caller's list or its iterator
function boxShaped(b) {
  const x = list(b, 6, 6);
  if (x === null) return null;
  for (let i = 0; i < 6; i++) if (!isInt(x[i])) return null;
  return x[0] < x[3] && x[1] < x[4] && x[2] < x[5] ? x : null;
}
function boxInside(b, F) {
  const [r0, c0, z0, r1, c1, z1] = b;
  return r0 >= 0 && c0 >= 0 && r1 <= F.side && c1 <= F.side && z0 >= F.zMin && z1 <= F.zMax;
}

// one face-connected piece? breadth-first over runs: same column never touch (runs are merged), so only the four
// neighbour columns carry, where heights overlap
function pieces(cols, side) {
  const nodes = [], at = new Map();
  for (const k of [...cols.keys()].sort((a, b) => a - b)) {
    const ids = [];
    for (const [lo, hi] of cols.get(k)) { ids.push(nodes.length); nodes.push([Math.floor(k / side), k % side, lo, hi]); }
    at.set(k, ids);
  }
  if (!nodes.length) return 0;
  const seen = new Uint8Array(nodes.length);
  let count = 0;
  for (let s = 0; s < nodes.length; s++) {
    if (seen[s]) continue;
    count++;
    seen[s] = 1;
    const q = [s];
    for (let h = 0; h < q.length; h++) {
      const [r, c, lo, hi] = nodes[q[h]];
      for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        const rr = r + dr, cc = c + dc;
        if (rr < 0 || cc < 0 || rr >= side || cc >= side) continue;
        for (const j of at.get(rr * side + cc) || []) {
          if (nodes[j][2] >= hi) break;
          if (nodes[j][3] > lo && !seen[j]) { seen[j] = 1; q.push(j); }
        }
      }
    }
  }
  return count;
}

// fold(building) -> {ok: true, id, use, frame, runs, cells, footprint, z} or a refusal (at: the field, or the edit
// index; a refusal that judges the result rather than one edit names the edit that made it)
function fold(B) {
  // every value is read once, by descriptor, at its own law (caller-reader): a getter is no value and fails that law
  if (!isObj(B) || !keysAre(B, B_KEYS)) return no('building-bad');
  if (own(B, 'v') !== 1) return no('building-version');
  const id = own(B, 'id');
  if (typeof id !== 'string' || !ID.test(id) || id === 'ground') return no('id-bad');
  const use = own(B, 'use');
  if (typeof use !== 'string' || !USES.includes(use)) return no('use-bad');
  const F = readFrame(own(B, 'frame'));
  if (!F.ok) return F;
  const E = own(B, 'edits');
  const n = isList(E) === true ? own(E, 'length') : null;
  if (!Number.isSafeInteger(n) || n < 1 || n > EDITS_MAX) return no('edits-bad');
  const cols = new Map();
  let cells = 0;
  for (let i = 0; i < n; i++) {
    const e = own(E, String(i));
    // the contract's order: the edit's shape, then its place in the list, then the frame (read 1 F1)
    const op = isObj(e) && keysAre(e, E_KEYS) ? own(e, 'op') : null;
    const bx = typeof op === 'string' && ['box', 'add', 'cut'].includes(op) ? boxShaped(own(e, 'box')) : null;
    if (bx === null) return no('edit-bad', i);
    if ((i === 0) !== (op === 'box')) return no(i === 0 ? 'first-not-box' : 'box-not-first', i);
    if (!boxInside(bx, F)) return no('box-outside', i);
    const [r0, c0, z0, r1, c1, z1] = bx;
    const vol = (r1 - r0) * (c1 - c0) * (z1 - z0);
    let had = 0;
    for (let r = r0; r < r1; r++) for (let c = c0; c < c1; c++) had += filled(cols.get(r * F.side + c) || [], z0, z1);
    if (op === 'cut' && had === 0) return no('cut-nothing', i);
    if (op === 'add' && had === vol) return no('add-nothing', i);
    const next = op === 'cut' ? cells - had : cells + vol - had;
    if (next > CELLS_MAX) return no('cells-over', i);
    for (let r = r0; r < r1; r++) for (let c = c0; c < c1; c++) {
      const k = r * F.side + c;
      const runs = op === 'cut' ? subtract(cols.get(k) || [], z0, z1) : union(cols.get(k) || [], z0, z1);
      if (runs.length) cols.set(k, runs); else cols.delete(k);
    }
    cells = next;
    if (cells === 0) return no('empty', i);
    if (pieces(cols, F.side) !== 1) return no('split', i);
  }
  const runs = [];
  let rMin = Infinity, cMin = Infinity, rMax = -1, cMax = -1, zLo = Infinity, zHi = -Infinity;
  for (const k of [...cols.keys()].sort((a, b) => a - b)) {
    const r = Math.floor(k / F.side), c = k % F.side;
    for (const [lo, hi] of cols.get(k)) {
      runs.push([r, c, lo, hi]);
      rMin = Math.min(rMin, r); cMin = Math.min(cMin, c); rMax = Math.max(rMax, r); cMax = Math.max(cMax, c);
      zLo = Math.min(zLo, lo); zHi = Math.max(zHi, hi);
    }
  }
  // off-site, a building stands on its frame's flat ground at height zero: its lowest block is at 0 or below
  if (zLo > 0) return no('off-ground', n - 1);
  return {
    ok: true, id, use, frame: { side: F.side, z: [F.zMin, F.zMax] }, runs, cells,
    footprint: [rMin, cMin, rMax + 1, cMax + 1], z: [zLo, zHi],
  };
}

// store(S) -> {ok: true, buildings: [folded, by id], count, cells} or a refusal (at: [index] or [index, inner at])
function store(S) {
  // every shape law before the version (read 1 F2)
  const L = isObj(S) && keysAre(S, S_KEYS) ? own(S, 'buildings') : null;
  const n = isList(L) === true ? own(L, 'length') : null;
  if (!Number.isSafeInteger(n) || n < 0) return no('store-bad');
  if (own(S, 'v') !== 1) return no('store-version');
  if (n > STORE_MAX) return no('store-over');
  const out = [], ids = new Set();
  let cells = 0;
  for (let i = 0; i < n; i++) {
    const f = fold(own(L, String(i)));
    if (!f.ok) return no(f.reason, f.at === null ? [i] : [i, f.at]);
    if (ids.has(f.id)) return no('id-duplicate', [i]);
    ids.add(f.id);
    cells += f.cells;
    if (cells > STORE_CELLS_MAX) return no('store-cells-over', [i]);
    out.push(f);
  }
  out.sort((a, b) => (a.id < b.id ? -1 : 1));
  return { ok: true, buildings: out, count: out.length, cells };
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

const LIMITS = { SIDE_MAX, Z_LOW, Z_HIGH, EDITS_MAX, CELLS_MAX, STORE_MAX, STORE_CELLS_MAX, USES };
const api = { fold, store, canonical, LIMITS, VERSION, EDGE };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['massing-store'] = api; }

// ---- CLI ---------------------------------------------------------------------------------------------------------
function cli() {
  const HELP = [
    'massing-store ' + VERSION,
    '  node massing-store.js fold BUILDING.json   the building\'s solid in its own frame (runs [r, c, lo, hi])',
    '  node massing-store.js store STORE.json     every building in a lot\'s store, folded, and the totals',
    '  exit 0 folded · 3 refused (one JSON line on stderr: a reason and where) · 2 usage',
    '  ' + EDGE,
  ].join('\n');
  const argv = process.argv.slice(2);
  if (!argv[0] || argv[0] === '--help' || argv[0] === '-h') { process.stdout.write(HELP + '\n'); process.exitCode = argv[0] ? 0 : 2; return; }
  if (!['fold', 'store'].includes(argv[0]) || argv.length !== 2) { process.stderr.write(HELP + '\n'); process.exitCode = 2; return; }
  let doc;
  try { doc = JSON.parse(require('fs').readFileSync(argv[1], 'utf8')); } catch (e) {
    process.stderr.write(JSON.stringify(no('unreadable')) + '\n'); process.exitCode = 3; return;
  }
  const r = argv[0] === 'fold' ? fold(doc) : store(doc);
  if (!r.ok) { process.stderr.write(JSON.stringify(r) + '\n'); process.exitCode = 3; return; }
  process.stdout.write(canonical(r) + '\n');
  process.exitCode = 0;
}
if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) cli();
})();
