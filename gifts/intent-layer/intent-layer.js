#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// intent-layer — what a player has drawn on a lot but not built: building outlines and district paint, kept in their
// own layer beside the lattice, edited as one act, and never read by any rule of the world.
//
// The Plat's plan (§3.6): "A lot is (M, I). M is occupancy, which physics reads. I is drawn intent — building outlines
// and district paint, one layer at two grains — which no physical predicate, oracle or commission ever reads ... Any
// edit to I leaves every oracle output byte-identical (a corpus property). Built cells win over outlines; deleting an
// outline never deletes blocks; outlines are bounded in size and count. District paint is stored as cells, never
// polygons; how much is built is computed, never stored." The house's gold G-INTENT-BESIDE-STATE says the same.
//
// The intent: {"v": 1, "side", "outlines": [{"id", "box": [r0, c0, z0, r1, c1, z1]}], "paint": [[r, c0, c1, label]]}.
// An outline is a half-open block box (the envelope of a building not built yet), ids in order, overlaps allowed. Paint
// is the player's own district names on block columns, stored as row runs: row by row, left to right, never
// overlapping, and two touching runs of one label are one run. The recipe's legal zoning is another layer, never this.
//
// Edits, applied in order as one act: {"op": "outline", "id", "box"} · {"op": "erase", "id"} ·
// {"op": "paint", "label", "rect": [r0, c0, r1, c1]} (the latest paint wins) · {"op": "unpaint", "rect"}.
//
//   node intent-layer.js create SIDE                    an empty intent for a lot SIDE blocks on a side
//   node intent-layer.js apply INTENT.json EDITS.json   the new intent, or the first refusal and its edit
//   node intent-layer.js progress INTENT.json LATTICE.json   each outline's blocks and how many are built, computed
//   node intent-layer.js census INTENT.json             each label's painted columns
//   node intent-layer.js --help
//
// intent-layer keeps what a player has drawn but not built; it does NOT build, delete or move a block, read or write
// the lattice's state, judge zoning, or tell any rule of the world what was drawn.
//
// MIT License. No dependencies. No network, no clock, no randomness, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1.2';
const EDGE = 'intent-layer keeps what a player has drawn but not built; it does NOT build, delete or move a block, read '
  + 'or write the lattice\'s state, judge zoning, or tell any rule of the world what was drawn.';
const SIDE_MAX = 4096;
const Z_LIMIT = 1 << 20;
const OUTLINES_MAX = 256;
const EXTENT_MAX = 256;
const LABELS_MAX = 32;
const RUNS_MAX = 65536;
const EDITS_MAX = 4096;
const RUNS_COL_MAX = 256;
const NAME = /^[a-z0-9][a-z0-9._-]{0,63}$/;
const I_KEYS = ['outlines', 'paint', 'side', 'v'];
const L_KEYS = ['ground', 'side', 'solids', 'v', 'z'];
const E_KEYS = { outline: ['box', 'id', 'op'], erase: ['id', 'op'], paint: ['label', 'op', 'rect'], unpaint: ['op', 'rect'] };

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
const isName = (s) => typeof s === 'string' && NAME.test(s);
// a list of exactly n safe integers, read by descriptor (caller-reader), as a snapshot; else null (v1.2)
const ints = (a, n) => { const x = list(a, n, n); if (x === null) return null; for (let i = 0; i < n; i++) if (!isInt(x[i])) return null; return x; };

// A box's laws, in order: its shape, inside the lot, then its size. 'bad', 'outside', 'over' or null.
function boxLaw(b, side) {
  if (b === null || !(b[0] < b[3] && b[1] < b[4] && b[2] < b[5])) return 'bad';
  if (b[0] < 0 || b[1] < 0 || b[3] > side || b[4] > side || b[2] < -Z_LIMIT || b[5] > Z_LIMIT) return 'outside';
  if (b[3] - b[0] > EXTENT_MAX || b[4] - b[1] > EXTENT_MAX || b[5] - b[2] > EXTENT_MAX) return 'over';
  return null;
}
function rectLaw(q, side) {
  if (q === null || !(q[0] < q[2] && q[1] < q[3])) return 'bad';
  if (q[0] < 0 || q[1] < 0 || q[2] > side || q[3] > side) return 'outside';
  return null;
}

// ---- reading the intent ------------------------------------------------------------------------------------------
// Every value is read once, by descriptor, at its own law (caller-reader): a getter is no value and fails that law with
// that law's word and index; judge() hands back the intent as a snapshot, and apply, progress and census work from it,
// never from the caller's objects, lists, methods or iterators (v1.2). read() answers as it always did.
function judge(I) {
  if (!isObj(I) || !keysAre(I, I_KEYS)) return no('intent-bad');
  if (own(I, 'v') !== 1) return no('intent-version');
  const side = own(I, 'side');
  if (!isInt(side) || side < 1 || side > SIDE_MAX) return no('side-bad');
  const O = own(I, 'outlines');
  const on = isList(O) === true ? own(O, 'length') : ABSENT;
  if (!Number.isSafeInteger(on) || on < 0 || on > OUTLINES_MAX) return no('outlines-bad');
  const outlines = [];
  for (let i = 0; i < on; i++) {
    const o = own(O, String(i));
    if (!isObj(o) || !keysAre(o, ['box', 'id'])) return no('outline-bad', i);
    const id = own(o, 'id'), box = ints(own(o, 'box'), 6);
    if (!isName(id) || boxLaw(box, side)) return no('outline-bad', i);
    if (i > 0 && !(outlines[i - 1].id < id)) return no('outlines-not-canonical', i);
    outlines.push({ id, box });
  }
  const P = own(I, 'paint');
  const pn = isList(P) === true ? own(P, 'length') : ABSENT;
  if (!Number.isSafeInteger(pn) || pn < 0 || pn > RUNS_MAX) return no('paint-bad');
  const paint = [];
  const labels = new Set();
  for (let i = 0; i < pn; i++) {
    const p = list(own(P, String(i)), 4, 4);
    if (p === null || !isInt(p[0]) || !isInt(p[1]) || !isInt(p[2]) || !isName(p[3])) return no('run-bad', i);
    if (p[0] < 0 || p[0] >= side || p[1] < 0 || !(p[1] < p[2]) || p[2] > side) return no('run-bad', i);
    if (i > 0) {
      const q = paint[i - 1];
      if (q[0] > p[0] || (q[0] === p[0] && (q[2] > p[1] || (q[2] === p[1] && q[3] === p[3])))) return no('paint-not-canonical', i);
    }
    labels.add(p[3]);
    paint.push(p);
  }
  if (labels.size > LABELS_MAX) return no('labels-over');
  return { ok: true, side, outlines, paint };
}
function read(I) { const J = judge(I); return J.ok ? { ok: true } : J; }

// ---- the paint, row by row ---------------------------------------------------------------------------------------
function rowsOf(P) {
  const rows = new Map();
  // judged arrays are read by index, never through a caller iterator (swept from roof-form's read 1)
  for (let i = 0; i < P.length; i++) { const p = P[i]; if (!rows.has(p[0])) rows.set(p[0], []); rows.get(p[0]).push([p[1], p[2], p[3]]); }
  return rows;
}
// Cut [a, b) out of a row's runs and, when label is given, lay [a, b, label] in; touching runs of one label merge.
function layRow(runs, a, b, label) {
  const out = [];
  for (const [x, y, l] of runs) {
    if (y <= a || x >= b) { out.push([x, y, l]); continue; }
    if (x < a) out.push([x, a, l]);
    if (y > b) out.push([b, y, l]);
  }
  if (label !== null) out.push([a, b, label]);
  out.sort((p, q) => p[0] - q[0]);
  const merged = [];
  for (const run of out) {
    const last = merged[merged.length - 1];
    if (last && last[1] === run[0] && last[2] === run[2]) last[1] = run[1]; else merged.push(run.slice());
  }
  return merged;
}
function flatten(rows) {
  const P = [];
  for (const r of [...rows.keys()].sort((a, b) => a - b)) for (const [a, b, l] of rows.get(r)) P.push([r, a, b, l]);
  return P;
}

// ---- edits -------------------------------------------------------------------------------------------------------
function apply(I, edits) {
  const J = judge(I);
  if (!J.ok) return J;
  if (isList(edits) !== true) return no('edits-bad');
  const en = own(edits, 'length');
  if (!Number.isSafeInteger(en) || en < 0) return no('edits-bad');
  if (en > EDITS_MAX) return no('edits-over');
  const side = J.side;
  const outlines = new Map(J.outlines.map((o) => [o.id, o.box.slice()]));
  const rows = rowsOf(J.paint);
  let runCount = J.paint.length;
  const perLabel = new Map();   // label -> its runs, so the label bound never rescans the paint
  const count = (runs, d) => { for (const run of runs) { const n = (perLabel.get(run[2]) || 0) + d; if (n) perLabel.set(run[2], n); else perLabel.delete(run[2]); } };
  count(J.paint.map((p) => [p[1], p[2], p[3]]), 1);
  for (let i = 0; i < en; i++) {
    const e = own(edits, String(i));
    const op = isObj(e) ? own(e, 'op') : ABSENT;
    if (!isObj(e) || typeof op !== 'string' || !Object.prototype.hasOwnProperty.call(E_KEYS, op) || !keysAre(e, E_KEYS[op])) return no('edit-bad', i);
    if (op === 'outline' || op === 'erase') {
      const id = own(e, 'id');
      if (!isName(id)) return no('id-bad', i);
      if (op === 'erase') {
        if (!outlines.has(id)) return no('id-unknown', i);
        outlines.delete(id);
        continue;
      }
      const box = ints(own(e, 'box'), 6);
      const law = boxLaw(box, side);
      if (law) return no('box-' + law, i);
      if (outlines.has(id)) return no('id-taken', i);
      if (outlines.size >= OUTLINES_MAX) return no('outlines-over', i);
      outlines.set(id, box);
      continue;
    }
    const lab = op === 'paint' ? own(e, 'label') : null;
    if (op === 'paint' && !isName(lab)) return no('label-bad', i);
    const rect = ints(own(e, 'rect'), 4);
    const law = rectLaw(rect, side);
    if (law) return no('rect-' + law, i);
    const r0 = rect[0], c0 = rect[1], r1 = rect[2], c1 = rect[3];
    const label = lab;
    for (let r = r0; r < r1; r++) {
      const before = rows.get(r) || [];
      const after = layRow(before, c0, c1, label);
      runCount += after.length - before.length;
      count(before, -1); count(after, 1);
      if (after.length) rows.set(r, after); else rows.delete(r);
    }
    if (label !== null && perLabel.size > LABELS_MAX) return no('labels-over', i);
    if (runCount > RUNS_MAX) return no('paint-over', i);
  }
  const ids = [...outlines.keys()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return { ok: true, intent: { v: 1, side, outlines: ids.map((id) => ({ id, box: outlines.get(id) })), paint: flatten(rows) } };
}

function create(side) {
  if (!isInt(side) || side < 1 || side > SIDE_MAX) return no('side-bad');
  return { ok: true, intent: { v: 1, side, outlines: [], paint: [] } };
}

// ---- the lattice, read as support-check reads it, for progress alone ----------------------------------------------
function readLattice(L) {
  if (!isObj(L) || !keysAre(L, L_KEYS)) return no('lattice-bad');
  if (own(L, 'v') !== 1) return no('lattice-version');
  const side = own(L, 'side');
  if (!isInt(side) || side < 1 || side > SIDE_MAX) return no('lattice-side-bad');
  const z = ints(own(L, 'z'), 2);
  if (z === null || z[0] < -Z_LIMIT || z[1] > Z_LIMIT || z[0] >= z[1]) return no('band-bad');
  const G = own(L, 'ground');
  if (isList(G) !== true || own(G, 'length') !== side) return no('ground-bad');
  const ground = [];
  for (let r = 0; r < side; r++) {
    const row = own(G, String(r));
    if (isList(row) !== true || own(row, 'length') !== side) return no('ground-bad', [r]);
    const out = [];
    for (let c = 0; c < side; c++) {
      const g = own(row, String(c));
      if (!isInt(g) || g < z[0] || g > z[1]) return no('ground-bad', [r, c]);
      out.push(g);
    }
    ground.push(out);
  }
  const S = own(L, 'solids');
  const sn = isList(S) === true ? own(S, 'length') : ABSENT;
  if (!Number.isSafeInteger(sn) || sn < 0) return no('solids-bad');
  const solids = [];
  let prev = null, perCol = 0;
  for (let i = 0; i < sn; i++) {
    const s = list(own(S, String(i)), 5, 5);
    if (s === null) return no('solid-bad', i);
    const r = s[0], c = s[1], lo = s[2], hi = s[3], o = s[4];
    if (!isInt(r) || !isInt(c) || r < 0 || c < 0 || r >= side || c >= side) return no('solid-bad', i);
    if (!isInt(lo) || !isInt(hi) || lo >= hi || lo < ground[r][c] || hi > z[1]) return no('solid-bad', i);
    if (typeof o !== 'string' || !NAME.test(o) || o === 'ground') return no('solid-bad', i);
    const k = r * side + c;
    if (prev !== null && (k < prev[0] || (k === prev[0] && lo < prev[1]))) return no('solids-not-canonical', i);
    perCol = prev !== null && k === prev[0] ? perCol + 1 : 1;
    if (perCol > RUNS_COL_MAX) return no('solid-bad', i);
    prev = [k, hi];
    solids.push(s);
  }
  return { ok: true, side, solids };
}

// How much of each outline is built: its blocks, and how many of them a solid of any owner fills. Computed, never stored.
function progress(I, L) {
  const a = judge(I);
  if (!a.ok) return a;
  const b = readLattice(L);
  if (!b.ok) return b;
  if (b.side !== a.side) return no('side-mismatch');
  const out = a.outlines.map((o) => {
    const id = o.id, box = o.box;
    const r0 = box[0], c0 = box[1], z0 = box[2], r1 = box[3], c1 = box[4], z1 = box[5];
    let built = 0;
    for (let i = 0; i < b.solids.length; i++) {
      const s = b.solids[i], r = s[0], c = s[1], lo = s[2], hi = s[3];
      if (r < r0 || r >= r1 || c < c0 || c >= c1) continue;
      const d = Math.min(hi, z1) - Math.max(lo, z0);
      if (d > 0) built += d;
    }
    return { id, blocks: (r1 - r0) * (c1 - c0) * (z1 - z0), built };
  });
  return { ok: true, outlines: out };
}

// Each label's painted columns, labels in order.
function census(I) {
  const a = judge(I);
  if (!a.ok) return a;
  const n = new Map();
  for (let i = 0; i < a.paint.length; i++) { const p = a.paint[i]; n.set(p[3], (n.get(p[3]) || 0) + (p[2] - p[1])); }
  return { ok: true, labels: [...n.keys()].sort((p, q) => (p < q ? -1 : p > q ? 1 : 0)).map((l) => [l, n.get(l)]) };
}

// ---- canonical JSON, read without running the caller's code: the house's plain-canonical, stamped ----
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

const api = { create, read, apply, progress, census, canonical, VERSION, EDGE };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['intent-layer'] = api; }

// ---- CLI ---------------------------------------------------------------------------------------------------------
function cli() {
  const HELP = [
    'intent-layer ' + VERSION,
    '  node intent-layer.js create SIDE                         an empty intent for a lot SIDE blocks on a side',
    '  node intent-layer.js apply INTENT.json EDITS.json        the new intent, or the first refusal and its edit',
    '  node intent-layer.js progress INTENT.json LATTICE.json   each outline\'s blocks and how many are built',
    '  node intent-layer.js census INTENT.json                  each label\'s painted columns',
    '  edits: {"op":"outline","id","box":[r0,c0,z0,r1,c1,z1]} {"op":"erase","id"} {"op":"paint","label","rect":[r0,c0,r1,c1]} {"op":"unpaint","rect"}',
    '  exit 0 done (stdout) · 3 refused (one JSON line on stderr) · 2 usage',
    '  ' + EDGE,
  ].join('\n');
  const argv = process.argv.slice(2);
  if (!argv[0] || argv[0] === '--help' || argv[0] === '-h') { process.stdout.write(HELP + '\n'); process.exitCode = argv[0] ? 0 : 2; return; }
  const arity = { create: 2, apply: 3, progress: 3, census: 2 };
  if (!arity[argv[0]] || argv.length !== arity[argv[0]]) { process.stderr.write(HELP + '\n'); process.exitCode = 2; return; }
  const fs = require('fs');
  const load = (f) => { try { return { ok: true, doc: JSON.parse(fs.readFileSync(f, 'utf8')) }; } catch (e) { return no('unreadable', f); } };
  let r;
  if (argv[0] === 'create') {
    r = /^[0-9]{1,6}$/.test(argv[1]) ? create(Number(argv[1])) : no('side-bad');
  } else {
    // the intent is read and judged before the second file is opened, so its first broken law wins as in the API
    const a = load(argv[1]);
    r = a.ok ? read(a.doc) : a;
    if (r.ok && argv[0] === 'census') r = census(a.doc);
    else if (r.ok) {
      const b = load(argv[2]);
      if (!b.ok) r = b;
      else r = argv[0] === 'apply' ? apply(a.doc, b.doc) : progress(a.doc, b.doc);
    }
  }
  if (!r.ok) { process.stderr.write(JSON.stringify(r) + '\n'); process.exitCode = 3; return; }
  const body = argv[0] === 'apply' || argv[0] === 'create' ? r.intent : r;
  process.stdout.write(canonical(body) + '\n');
  process.exitCode = 0;
}
if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) cli();
})();
