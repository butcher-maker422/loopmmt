#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// support-check — nothing floats: every solid block on a lattice has a load path to the ground, or the first that
// does not is named.
//
// The Plat's rule (plan §3.5): every occupied cell must have a load path to terrain — a chain of solid cells that
// reaches the ground. A house on a pillar passes because the pillar reaches the ground; a deck bolted to a hillside
// passes because the hill is ground; a beam left in the air when its post was cleared fails, and the check names the
// one block with no path, the way the hint shows one failing cell.
//
// The input is a lattice in the lattice gift's canonical form: {"v", "side", "z": [zMin, zMax], "ground", "solids":
// [[r, c, lo, hi, owner], ...]}. Column (r, c)'s ground fills [zMin, ground[r][c]); a solid run fills [lo, hi). Two
// filled intervals touch when they share a face: in one column, one ends where the other begins; in two columns side
// by side (four neighbours), their heights overlap. The ground of every column is the root. A run is supported when a
// chain of touching intervals joins it to a ground; the check is a breadth-first search over intervals, never over
// blocks, so a tall column costs one step.
//
// A root can be handed in: a grid like the ground, saying how high in each column the ground counts as the end of a
// path. Ground above it carries nothing. With a rock's top as the root, the same question reads "does every block's
// path end on rock?", and the answer names the first that stops in the soil.
//
//   node support-check.js check LATTICE.json [--owner O] [--root GRID.json]   the verdict, or the first floating block
//   node support-check.js --help
//
// support-check finds blocks with no load path to the ground; it does NOT judge strength, span, cantilever reach,
// foundations or soil, does NOT move anything, and does NOT say where a building may stand.
//
// MIT License. No dependencies. No network, no clock, no randomness, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1.3';
const EDGE = 'support-check finds blocks with no load path to the ground; it does NOT judge strength, span, cantilever '
  + 'reach, foundations or soil, does NOT move anything, and does NOT say where a building may stand.';
const SIDE_MAX = 4096;
const Z_LIMIT = 1 << 20;
const RUNS_MAX = 256;
const OWNER = /^[a-z0-9][a-z0-9._-]{0,63}$/;
const KEYS = ['ground', 'side', 'solids', 'v', 'z'];

function no(reason, at) { return { ok: false, reason, at: at === undefined ? null : at }; }
const isInt = (x) => Number.isSafeInteger(x);
// a closed key set, compared key by key: joined strings let "ground,side" pass as two keys (read 1 f2)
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

// read(L) -> {ok, side, zMin, zMax, ground, cols} or a refusal; cols: Map key -> [[lo, hi, owner], ...] sorted
function read(L) {
  // every value is read once, by descriptor, at its own law (caller-reader): a getter is no value and fails that law;
  // the ground and the solids are copied into snapshots, so nothing later reads the caller's lists or iterators (v1.2)
  if (!isObj(L) || !keysAre(L, KEYS)) return no('lattice-bad');
  if (own(L, 'v') !== 1) return no('lattice-version');
  const side = own(L, 'side');
  if (!isInt(side) || side < 1 || side > SIDE_MAX) return no('side-bad');
  const z = list(own(L, 'z'), 2, 2);
  if (z === null || !isInt(z[0]) || !isInt(z[1]) || z[0] < -Z_LIMIT || z[1] > Z_LIMIT || z[0] >= z[1]) {
    return no('band-bad');
  }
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
  let prev = null;
  for (let i = 0; i < n; i++) {
    const s = list(own(SL, String(i)), 5, 5);
    if (s === null) return no('solid-bad', i);
    const [r, c, lo, hi, o] = s;
    if (!isInt(r) || !isInt(c) || r < 0 || c < 0 || r >= side || c >= side) return no('solid-bad', i);
    if (!isInt(lo) || !isInt(hi) || lo >= hi || lo < G[r][c] || hi > zMax) return no('solid-bad', i);
    if (typeof o !== 'string' || !OWNER.test(o) || o === 'ground') return no('solid-bad', i);
    // canonical order: by column (row-major), then by height; runs in one column never overlap
    const k = r * side + c;
    if (prev !== null && (k < prev[0] || (k === prev[0] && lo < prev[1]))) return no('solids-not-canonical', i);
    prev = [k, hi];
    if (!cols.has(k)) cols.set(k, []);
    if (cols.get(k).length >= RUNS_MAX) return no('solid-bad', i);
    cols.get(k).push([lo, hi, o]);
  }
  return { ok: true, side, zMin, zMax, ground: G, cols };
}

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

// check(L, opts) -> {ok: true, supported, floating, runs, first} or a refusal.
// `opts.owner`: when given, only that owner's runs must be supported (every run still carries load).
// `opts.root`: when given, side x side whole numbers within the height limit: column (r, c)'s ground is a root only
// below root[r][c], and ground at or above it carries nothing (v1.3).
function check(L, opts) {
  opts = opts || {};
  const R = read(L);
  if (!R.ok) return R;
  // the contract's order: every lattice law first, the owner last (read 1 f1)
  // the owner option is read once, by descriptor (v1.2): given as a getter, it is no value and refused
  const ok = isObj(opts) ? keys(opts) : null;
  const owner = ok !== null && ok.includes('owner') ? own(opts, 'owner') : undefined;
  if (owner !== undefined && (typeof owner !== 'string' || !OWNER.test(owner) || owner === 'ground')) {
    return no('owner-bad');
  }
  const { side, zMin, ground, cols } = R;
  let root = null;
  if (ok !== null && ok.includes('root') && own(opts, 'root') !== undefined) {
    const g = readRoot(own(opts, 'root'), side);
    if (!g.ok) return g;
    root = g.root;
  }
  // nodes: one per run; ground intervals are roots, implicit per column
  const nodes = [];                       // [r, c, lo, hi, owner]
  const idx = new Map();                  // column key -> [node ids] in height order
  for (const k of [...cols.keys()].sort((a, b) => a - b)) {
    const ids = [];
    for (const [lo, hi, o] of cols.get(k)) { ids.push(nodes.length); nodes.push([Math.floor(k / side), k % side, lo, hi, o]); }
    idx.set(k, ids);
  }
  const reached = new Uint8Array(nodes.length);
  const queue = [];
  const reach = (id) => { if (!reached[id]) { reached[id] = 1; queue.push(id); } };
  // how high a column's ground bears: all of it, or only up to the root's height there
  const bears = (r, c) => (root === null ? ground[r][c] : Math.min(ground[r][c], root[r][c]));
  // seed: a run resting on its own column's ground, or beside a neighbour's ground (their heights overlap)
  const N4 = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  for (let id = 0; id < nodes.length; id++) {
    const [r, c, lo, hi] = nodes[id];
    if (bears(r, c) > zMin && lo === bears(r, c)) { reach(id); continue; }
    for (const [dr, dc] of N4) {
      const rr = r + dr, cc = c + dc;
      if (rr < 0 || cc < 0 || rr >= side || cc >= side) continue;
      // the neighbour's bearing ground fills [zMin, g): overlap with [lo, hi) when lo < g (and zMin < hi, always true here)
      if (lo < bears(rr, cc)) { reach(id); break; }
    }
  }
  // spread: same column face to face, neighbours where heights overlap
  for (let head = 0; head < queue.length; head++) {
    const id = queue[head];
    const [r, c, lo, hi] = nodes[id];
    const own = idx.get(r * side + c);
    const at = own.indexOf(id);
    if (at > 0 && nodes[own[at - 1]][3] === lo) reach(own[at - 1]);
    if (at + 1 < own.length && nodes[own[at + 1]][2] === hi) reach(own[at + 1]);
    for (const [dr, dc] of N4) {
      const rr = r + dr, cc = c + dc;
      if (rr < 0 || cc < 0 || rr >= side || cc >= side) continue;
      const nb = idx.get(rr * side + cc);
      if (!nb) continue;
      for (const j of nb) {
        const [, , lo2, hi2] = nodes[j];
        if (lo2 >= hi) break;              // sorted by height: nothing above can overlap
        if (hi2 > lo) reach(j);
      }
    }
  }
  let floating = 0, runs = 0, first = null;
  for (let id = 0; id < nodes.length; id++) {
    const [r, c, lo, hi, o] = nodes[id];
    if (owner !== undefined && o !== owner) continue;
    runs++;
    if (!reached[id]) { floating += hi - lo; if (first === null) first = { r, c, z: lo, owner: o }; }
  }
  return { ok: true, supported: first === null, floating, runs, first };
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

const api = { check, read, canonical, VERSION, EDGE };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['support-check'] = api; }

// ---- CLI ---------------------------------------------------------------------------------------------------------
function cli() {
  const HELP = [
    'support-check ' + VERSION,
    '  node support-check.js check LATTICE.json [--owner O] [--root GRID.json]',
    '      supported, or the first block with no path to the ground; with a root (a grid like the ground), to the ground below it',
    '  LATTICE is the lattice gift\'s canonical form: {"v", "side", "z", "ground", "solids"}',
    '  exit 0 supported · 1 a block floats (the answer names it) · 3 refused (one JSON line on stderr) · 2 usage',
    '  ' + EDGE,
  ].join('\n');
  const argv = process.argv.slice(2);
  if (!argv[0] || argv[0] === '--help' || argv[0] === '-h') { process.stdout.write(HELP + '\n'); process.exitCode = argv[0] ? 0 : 2; return; }
  const given = { '--owner': undefined, '--root': undefined };
  let usage = argv[0] !== 'check' || !argv[1];
  for (let i = 2; i < argv.length; i += 2) {              // pairs after the file, each flag once
    if (!Object.prototype.hasOwnProperty.call(given, argv[i]) || given[argv[i]] !== undefined || argv[i + 1] === undefined) { usage = true; break; }
    given[argv[i]] = argv[i + 1];
  }
  if (usage) {
    process.stderr.write(HELP + '\n'); process.exitCode = 2; return;
  }
  let L;
  try { L = JSON.parse(require('fs').readFileSync(argv[1], 'utf8')); } catch (e) {
    process.stderr.write(JSON.stringify(no('lattice-unreadable')) + '\n'); process.exitCode = 3; return;
  }
  const opts = { owner: given['--owner'] };
  if (given['--root'] !== undefined) {
    try { opts.root = JSON.parse(require('fs').readFileSync(given['--root'], 'utf8')); } catch (e) {
      process.stderr.write(JSON.stringify(no('root-unreadable')) + '\n'); process.exitCode = 3; return;
    }
  }
  const r = check(L, opts);
  if (!r.ok) { process.stderr.write(JSON.stringify(r) + '\n'); process.exitCode = 3; return; }
  process.stdout.write(canonical(r) + '\n');
  process.exitCode = r.supported ? 0 : 1;
}
if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) cli();
})();
