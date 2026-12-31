#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// scatter-brush — rock on a lot, drawn from a seed: a talus brush that turns a stroke's cells to rock at a density
// (like planting trees), the few erratics the seed sets down when the land arrives, and every cliff face where a step
// stands taller than the declared threshold. Every random choice is the cell's own draw, FNV-1a 32 of
// "<salt>:<seed>:<row>:<column>", so two lots that share a cell agree about it.
//
// The Plat's plan §3.4: "A talus field is the same scattered by a seeded brush, like planting trees ... A cliff is a
// step taller than a declared threshold ... The seed places a few erratics — big stones where the ice would have left
// them." The ice flowed east to southeast, so a stone came from somewhere to its north-west; no distance is recorded
// (What the Ice Did §2), and the answer says no more than that.
//
//   node scatter-brush.js brush CASE.json      CASE {"seed", "side", "stroke", "density", "avoid"?}
//   node scatter-brush.js erratics CASE.json   CASE {"seed", "side", "count", "avoid"?}
//   node scatter-brush.js cliffs CASE.json     CASE {"heights", "threshold"}
//
// scatter-brush says which cells a seeded brush or the seed's erratics turn to rock and where the cliffs are; it does
// NOT edit the lattice, route water, draw a rock face, size a stone, or say where one came from beyond the KP.
//
// MIT License. No dependencies. No network, no clock, no randomness, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1';
const EDGE = 'scatter-brush says which cells a seeded brush or the seed\'s erratics turn to rock and where the cliffs are; '
  + 'it does NOT edit the lattice, route water, draw a rock face, size a stone, or say where one came from beyond the KP.';
const CAME_FROM = 'north-west';
const TOWARD = Object.freeze([['n', -1, 0], ['w', 0, -1], ['e', 0, 1], ['s', 1, 0]]);
const LIMITS = Object.freeze({ side: 640, cells: 409600, count: 64, magnitude: 1048576, seed: 4294967295 });
function no(law) { return { ok: false, law, at: null }; }

// ---- reading the caller's values: the house's caller-reader, stamped from its one source ----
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

// ---- canonical JSON of a plain value: the house's plain-canonical, stamped from its one source ----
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

// ---- writing the answer: the house's full-write, stamped from its one source ----
/* >>> gift-block full-write · a shared block, stamped verbatim from the house's block source; edit the source, never this copy >>> */
/* full-write: write a whole answer to stdout, all of it or none of it. Node reports a write to a regular file that
   only partly fit (a full disk, a file-size limit, a quota) as a success and drops the count, so into a regular file
   the bytes are counted here, and an answer that did not all fit is taken back out, but only when the file grew by
   exactly what this run wrote: then nothing that was there before and nothing another writer added is removed.
   Into a pipe or a terminal the answer is one write. A reader that has gone away (EPIPE) is not an error. Any other
   failure to write sets process.exitCode to failCode and says so in one line on stderr, prefixed with name.
   Never throws. The shape is cosine-fold's emit() (the cosine-fold Gift, Plumb v2).
   Joins: cosine-fold's emit() (the same logic, left in place: its bytes are the blessed ones). */
function fullWrite(text, failCode, name) {
  var fs = require("fs"), st = null, said = false;
  function failed(e, kept) {
    if (said || (e && e.code === "EPIPE")) return;
    said = true;
    var what = kept === 0 ? ": nothing was kept" : (kept > 0 ? ": a partial file may remain" : "");
    try { process.stderr.write(name + ": cannot write the whole output (" + ((e && e.code) || "error") + ")" + what + "\n"); } catch (x) {}
    process.exitCode = failCode;
  }
  try { st = fs.fstatSync(1); } catch (x) {}
  if (st && st.isFile()) {
    var buf = Buffer.from(String(text), "utf8"), off = 0;
    try {
      while (off < buf.length) {
        var n = fs.writeSync(1, buf, off, buf.length - off);
        if (!(n > 0)) { var short = new Error("short write"); short.code = "EIO"; throw short; }
        off += n;
      }
    } catch (e) {
      var kept = off;
      try { if (off > 0 && fs.fstatSync(1).size === st.size + off) { fs.ftruncateSync(1, st.size); kept = 0; } } catch (x) {}
      failed(e, kept);
    }
    return;
  }
  process.stdout.on("error", function (e) { failed(e); });
  process.stdout.write(String(text), function (e) { if (e) failed(e); });
}
/* <<< gift-block full-write <<< */

// ---- the draw ----
function fnv1a32(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h;
}
function draw(salt, seed, r, c) { return fnv1a32(salt + ':' + seed + ':' + r + ':' + c); }

const whole = (v, lo, hi) => Number.isSafeInteger(v) && v >= lo && v <= hi;
// a record whose own keys are within `allowed` and include `required`; values read once (a getter's is ABSENT)
function some(o, allowed, required) {
  if (!isObj(o)) return null;
  const k = keys(o);
  if (k === null || !k.every((x) => allowed.includes(x)) || !required.every((x) => k.includes(x))) return null;
  const out = {};
  for (const x of k) out[x] = own(o, x);
  return out;
}
// 0..max cells inside a side: a sorted list of distinct [r, c], else null
function cellSet(v, side, max) {
  const a = list(v, 0, max);
  if (a === null) return null;
  const seen = new Map();
  for (const p of a) {
    const q = list(p, 2, 2);
    if (q === null || !whole(q[0], 0, side - 1) || !whole(q[1], 0, side - 1)) return null;
    seen.set(q[0] * LIMITS.side + q[1], [q[0], q[1]]);
  }
  return [...seen.keys()].sort((x, y) => x - y).map((k) => seen.get(k));
}

// brush(case) -> {ok: true, rocks, skipped, cells, density} or {ok: false, law}
function brush(c0) {
  const o = some(c0, ['avoid', 'density', 'seed', 'side', 'stroke'], ['density', 'seed', 'side', 'stroke']);
  if (o === null) return no('shape');
  if (!whole(o.seed, 0, LIMITS.seed)) return no('seed');
  if (!whole(o.side, 1, LIMITS.side)) return no('side');
  const stroke = cellSet(o.stroke, o.side, LIMITS.cells);
  if (stroke === null) return no('stroke');
  if (!whole(o.density, 0, 1000)) return no('density');
  const avoid = 'avoid' in o ? cellSet(o.avoid, o.side, LIMITS.cells) : [];
  if (avoid === null) return no('avoid');
  const avoided = new Set(avoid.map(([r, c]) => r * LIMITS.side + c));
  const rocks = [], skipped = [];
  for (const [r, c] of stroke) {
    if (avoided.has(r * LIMITS.side + c)) skipped.push([r, c]);
    else if (draw('talus', o.seed, r, c) % 1000 < o.density) rocks.push([r, c]);
  }
  return { ok: true, rocks, skipped, cells: stroke.length, density: o.density };
}

// erratics(case) -> {ok: true, erratics, came_from} or {ok: false, law}
function erratics(c0) {
  const o = some(c0, ['avoid', 'count', 'seed', 'side'], ['count', 'seed', 'side']);
  if (o === null) return no('shape');
  if (!whole(o.seed, 0, LIMITS.seed)) return no('seed');
  if (!whole(o.side, 1, LIMITS.side)) return no('side');
  if (!whole(o.count, 0, LIMITS.count)) return no('count');
  const avoid = 'avoid' in o ? cellSet(o.avoid, o.side, LIMITS.cells) : [];
  if (avoid === null) return no('avoid');
  const avoided = new Set(avoid.map(([r, c]) => r * LIMITS.side + c));
  let best = [];   // the count least (draw, r, c), kept sorted; count is at most 64
  for (let r = 0; r < o.side; r++) {
    for (let c = 0; c < o.side; c++) {
      if (avoided.has(r * LIMITS.side + c)) continue;
      const d = draw('erratic', o.seed, r, c);
      if (best.length === o.count && (o.count === 0 || d >= best[best.length - 1][0])) continue;
      best.push([d, r, c]);
      best.sort((x, y) => x[0] - y[0] || x[1] - y[1] || x[2] - y[2]);
      if (best.length > o.count) best.pop();
    }
  }
  const out = best.map(([, r, c]) => [r, c]).sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  return { ok: true, erratics: out, came_from: CAME_FROM };
}

// cliffs(case) -> {ok: true, faces, threshold} or {ok: false, law}
function cliffs(c0) {
  const o = some(c0, ['heights', 'threshold'], ['heights', 'threshold']);
  if (o === null) return no('shape');
  const rows = list(o.heights, 1, LIMITS.side);
  if (rows === null) return no('heights');
  const h = [];
  for (const row of rows) {
    const a = list(row, 1, LIMITS.side);
    if (a === null || a.length !== (h.length ? h[0].length : a.length) || !a.every((v) => whole(v, -LIMITS.magnitude, LIMITS.magnitude))) return no('heights');
    h.push(a);
  }
  if (!whole(o.threshold, 1, LIMITS.magnitude)) return no('threshold');
  const faces = [];
  for (let r = 0; r < h.length; r++) {
    for (let c = 0; c < h[0].length; c++) {
      for (const [toward, dr, dc] of TOWARD) {
        const rr = r + dr, cc = c + dc;
        if (rr < 0 || cc < 0 || rr >= h.length || cc >= h[0].length) continue;
        const drop = h[r][c] - h[rr][cc];
        if (drop > o.threshold) faces.push({ at: [r, c], toward, drop });
      }
    }
  }
  return { ok: true, faces, threshold: o.threshold };
}

const api = { brush, erratics, cliffs, draw, fnv1a32, canonical, CAME_FROM, LIMITS, VERSION, EDGE };
Object.freeze(api);
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['scatter-brush'] = api; }

function cli() {
  const HELP = [
    'scatter-brush ' + VERSION + ' — rock on a lot, drawn from a seed (MIT, zero dependencies)',
    '  node scatter-brush.js brush CASE.json      {"seed", "side", "stroke": [[r, c]], "density": 0..1000, "avoid"?}',
    '  node scatter-brush.js erratics CASE.json   {"seed", "side", "count": 0..64, "avoid"?}',
    '  node scatter-brush.js cliffs CASE.json     {"heights": [[z]], "threshold": 1..}  (a face where a step is taller)',
    '  every draw is FNV-1a 32 of "<salt>:<seed>:<row>:<column>": a cell\'s answer is its own',
    '  exit 0 answered · 3 refused (one JSON line on stderr) · 2 usage',
    '  ' + EDGE,
  ].join('\n');
  const argv = process.argv.slice(2);
  if (!argv[0] || argv[0] === '--help' || argv[0] === '-h') {
    if (argv[0]) fullWrite(HELP + '\n', 1, 'scatter-brush'); else process.stderr.write(HELP + '\n');
    process.exitCode = argv[0] ? 0 : 2; return;
  }
  const verbs = { brush, erratics, cliffs };
  if (!Object.prototype.hasOwnProperty.call(verbs, argv[0]) || argv.length !== 2) { process.stderr.write(HELP + '\n'); process.exitCode = 2; return; }
  let r;
  try { r = verbs[argv[0]](JSON.parse(require('fs').readFileSync(argv[1], 'utf8'))); } catch (e) { r = no('unreadable'); }
  if (!r.ok) { process.stderr.write(JSON.stringify(r) + '\n'); process.exitCode = 3; return; }
  process.exitCode = 0;
  fullWrite(canonical(r) + '\n', 1, 'scatter-brush');
}
if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) cli();
})();
