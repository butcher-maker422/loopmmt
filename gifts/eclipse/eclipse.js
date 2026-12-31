#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// eclipse — what nobody can see. A picture painted back to front hides some of its own shapes: a trunk behind a trunk, a floor under a table. Give
// eclipse the shapes in the order they are painted and it names the ones that later shapes cover whole, so a renderer can leave them out and the
// picture stays the picture.
//
//   node eclipse.js see CASE.json   CASE {"shapes": [[[0,0],[8,0],[8,8],[0,8]], ...]}   first painted first
//
// The answer is geometry, not pixels: it holds at every size the picture is shown. Every crossing is kept as whole numbers small enough to be exact.
// eclipse says which shapes of a painted picture nobody can see, because shapes painted later cover them whole; it does NOT know what is see-through, what a hand can still reach, or what shows when the picture turns, and a renderer that softens or rounds edges can show a hair of what it names hidden.
//
// MIT License. No dependencies. No network, no clock, no randomness, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1';
const EDGE = 'eclipse says which shapes of a painted picture nobody can see, because shapes painted later cover them whole; it does NOT know what is see-through, what a hand can still reach, or what shows when the picture turns, and a renderer that softens or rounds edges can show a hair of what it names hidden.';
// span: with every coordinate within 3,700 of the picture's middle, the largest number a side test can make is 48 x 3,700^4, under 2^53
const LIMITS = Object.freeze({ shapes: 65536, points: 64, at: 2147483647, span: 7400, work: 20000000 });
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

const whole = (v, lo, hi) => Number.isSafeInteger(v) && v >= lo && v <= hi;

// ---- exact plane geometry. A line [a, b, c] is a*x + b*y + c, positive to the left of its two points. A corner is [x, y, w], standing at
// (x/w, y/w) with w over 0. A piece is {at: [corner], on: [line]}: convex, on[i] the line from corner i to the next. Every line is an edge some
// shape came with and every corner is two such lines' meeting, so no number is ever made from a rounded one ----
const through = (p, q) => [p[1] - q[1], q[0] - p[0], p[0] * q[1] - q[0] * p[1]];
const side = (l, p) => l[0] * p[0] + l[1] * p[1] + l[2] * p[2];
function meet(l, m) {
  const w = l[0] * m[1] - m[0] * l[1], x = l[1] * m[2] - m[1] * l[2], y = m[0] * l[2] - l[0] * m[2];
  return w < 0 ? [-x, -y, -w] : [x, y, w];
}
// part(piece, sides, l, sign) -> the part of a piece on one side of a line (sign 1 the left, -1 the right); the piece has a corner strictly there
function part(piece, sides, l, sign) {
  const at = [], on = [], n = piece.at.length, line = sign > 0 ? l : [-l[0], -l[1], -l[2]];
  for (let i = 0; i < n; i++) {
    const s = sides[i] * sign, j = i + 1 === n ? 0 : i + 1, t = sides[j] * sign;
    if (s >= 0) {
      at.push(piece.at[i]);
      on.push(s === 0 && t < 0 ? line : piece.on[i]);      // leaving by a corner: the cut runs on from it
      if (s > 0 && t < 0) { at.push(meet(piece.on[i], l)); on.push(line); }
    } else if (t > 0) { at.push(meet(piece.on[i], l)); on.push(piece.on[i]); }
  }
  return { at, on };
}

// round(points) -> the convex outline of a list of points, its corners only, left about; under three corners when they lie in a line
function round(points) {
  const p = points.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (list) => {
    const out = [];
    for (const q of list) {
      while (out.length > 1 && (out[out.length - 1][0] - out[out.length - 2][0]) * (q[1] - out[out.length - 2][1]) - (out[out.length - 1][1] - out[out.length - 2][1]) * (q[0] - out[out.length - 2][0]) <= 0) out.pop();
      out.push(q);
    }
    return out.slice(0, -1);
  };
  return half(p).concat(half(p.reverse()));
}
// simple(points) -> true when the points go once round a convex outline, either way: every turn the one way and one time about
// (halves counts the changes between heading up and heading down the page: two to a time about, and more wherever a side doubles back)
function simple(points) {
  const p = points.filter((q, i) => { const z = points[i === 0 ? points.length - 1 : i - 1]; return q[0] !== z[0] || q[1] !== z[1]; });
  let way = 0, halves = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i], b = p[(i + 1) % p.length], c = p[(i + 2) % p.length], ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - b[0], vy = c[1] - b[1], turn = ux * vy - uy * vx;
    if (turn !== 0) { if (way === 0) way = Math.sign(turn); else if (way !== Math.sign(turn)) return false; }
    if ((uy > 0 || (uy === 0 && ux > 0)) !== (vy > 0 || (vy === 0 && vx > 0))) halves++;
  }
  return halves === 2;
}

// see({shapes}) -> {ok: true, hidden, part, flat, loose, whole} or {ok: false, law}: places in the list, first painted first
//   hidden  later shapes cover it whole · part  they cover some of it · flat  it has no area to see · whole  how many nothing covers at all
//   loose   it is not a plain convex shape: it is never counted as covering anything, and is hidden only when its whole outline is
function see(c0) {
  const o = record(c0, ['shapes']);
  if (o === null) return no('shape');
  const given = list(o.shapes, 0, LIMITS.shapes);
  if (given === null) return no('shapes');
  let lo = [Infinity, Infinity], hi = [-Infinity, -Infinity];
  const shapes = [];
  for (const g of given) {
    const pts = list(g, 3, LIMITS.points), out = [];
    if (pts === null) return no('shapes');
    for (const q of pts) {
      const p = list(q, 2, 2);
      if (p === null || !whole(p[0], -LIMITS.at, LIMITS.at) || !whole(p[1], -LIMITS.at, LIMITS.at)) return no('shapes');
      out.push(p); lo = [Math.min(lo[0], p[0]), Math.min(lo[1], p[1])]; hi = [Math.max(hi[0], p[0]), Math.max(hi[1], p[1])];
    }
    shapes.push(out);
  }
  if (shapes.length && (hi[0] - lo[0] > LIMITS.span || hi[1] - lo[1] > LIMITS.span)) return no('span');
  const mid = [Math.floor((lo[0] + hi[0]) / 2), Math.floor((lo[1] + hi[1]) / 2)], n = shapes.length;

  // the squares of a grid each shape's box lies on, so a shape is asked only about the ones near it
  const G = 16, wide = shapes.length ? Math.floor((hi[0] - lo[0]) / G) + 1 : 1, grid = new Map(), asked = new Int32Array(n).fill(-1), boxes = new Array(n);
  const hidden = [], some = [], flat = [], loose = []; let clear = 0, work = 0;
  for (let i = n - 1; i >= 0; i--) {                      // last painted first: whatever covers a shape is already known
    const pts = shapes[i].map((p) => [p[0] - mid[0], p[1] - mid[1]]), hull = round(pts);
    if (hull.length < 3) { flat.push(i); continue; }
    const plain = simple(pts), corner = hull.map((p) => [p[0], p[1], 1]), on = hull.map((p, k) => through(p, hull[(k + 1) % hull.length]));
    if (!plain) loose.push(i);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of hull) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }
    const ca = Math.floor((x0 + mid[0] - lo[0]) / G), cb = Math.floor((x1 + mid[0] - lo[0]) / G), ra = Math.floor((y0 + mid[1] - lo[1]) / G), rb = Math.floor((y1 + mid[1] - lo[1]) / G);
    // the shapes painted over this one whose boxes meet its own
    const over = [];
    for (let r = ra; r <= rb; r++) for (let c = ca; c <= cb; c++) for (const j of grid.get(r * wide + c) || []) {
      if (asked[j] === i) continue;
      asked[j] = i;
      const b = boxes[j];
      if (b.x1 > x0 && b.x0 < x1 && b.y1 > y0 && b.y0 < y1) over.push(b.on);
    }
    // take a piece past every one of them: what lies outside a cover goes on to the next, what lies inside is seen no more. The first piece to
    // come out past the last of them can be seen, and one is enough
    const left = [{ at: corner, on, next: 0 }]; let touched = false, seen = false;
    while (left.length && !seen) {
      let piece = left.pop(), k = piece.next;
      for (; piece !== null && k < over.length; k++) {
        let rest = piece; const off = [];
        for (const l of over[k]) {
          if (++work > LIMITS.work) return no('work');
          const at = rest.at, s = new Array(at.length);
          let out = false, into = false;
          for (let q = 0; q < at.length; q++) { const v = s[q] = side(l, at[q]); if (v < 0) out = true; else if (v > 0) into = true; }
          if (!into) { rest = null; break; }
          if (out) { off.push(part(rest, s, l, -1)); rest = part(rest, s, l, 1); }
        }
        if (rest === null) continue;                       // this one does not reach the piece
        touched = true;
        for (const p of off) left.push({ at: p.at, on: p.on, next: k + 1 });
        piece = null;
      }
      if (piece !== null) seen = true;
    }
    if (!seen) { hidden.push(i); continue; }              // whatever it would cover, the shapes over it cover too
    if (!plain) continue;
    if (touched) some.push(i); else clear++;
    boxes[i] = { x0, y0, x1, y1, on };
    for (let r = ra; r <= rb; r++) for (let c = ca; c <= cb; c++) { const k = r * wide + c; if (grid.has(k)) grid.get(k).push(i); else grid.set(k, [i]); }
  }
  return { ok: true, hidden: hidden.reverse(), part: some.reverse(), flat: flat.reverse(), loose: loose.reverse(), whole: clear };
}

const api = { see, canonical, LIMITS, VERSION, EDGE };
Object.freeze(api);
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['eclipse'] = api; }

function cli() {
  const HELP = [
    'eclipse ' + VERSION + ' — what nobody can see (MIT, zero dependencies)',
    '  node eclipse.js see CASE.json   {"shapes": [[[x, y], [x, y], [x, y], ...], ...]}   first painted first, whole numbers',
    '  answers {"hidden": covered whole by later shapes, "part": covered in part, "flat": no area, "loose": not plain and convex, "whole": how many nothing covers}',
    '  exit 0 answered · 3 refused (one JSON line on stderr) · 2 usage',
    '  ' + EDGE,
  ].join('\n');
  const argv = process.argv.slice(2);
  if (!argv[0] || argv[0] === '--help' || argv[0] === '-h') {
    if (argv[0]) fullWrite(HELP + '\n', 1, 'eclipse'); else process.stderr.write(HELP + '\n');
    process.exitCode = argv[0] ? 0 : 2; return;
  }
  if (argv[0] !== 'see' || argv.length !== 2) { process.stderr.write(HELP + '\n'); process.exitCode = 2; return; }
  let r;
  try { r = see(JSON.parse(require('fs').readFileSync(argv[1], 'utf8'))); } catch (e) { r = no('unreadable'); }
  if (!r.ok) { process.stderr.write(JSON.stringify(r) + '\n'); process.exitCode = 3; return; }
  process.exitCode = 0;
  fullWrite(canonical(r) + '\n', 1, 'eclipse');
}
if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) cli();
})();
