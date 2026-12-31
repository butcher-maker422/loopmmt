#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// sunward — how much sun each side gets. A south wall and a north wall stand in the same air on the same day, and one is warm to the hand. Give sunward
// the sun's places through a day and the way each face looks, and it counts each face's minutes of full sun. Give it the ground and what stands on it,
// and it finds the skyline round every spot, so the shade of a hill, a house or a pine counts too.
//
//   node sunward.js sun CASE.json       CASE {"grain": 10, "days": [[[alt, az], ...]], "faces": [[east, north, up, line]], "lines": [[36 rises], ...]}
//   node sunward.js skyline CASE.json   CASE {"heights": [[...]], "eyes": [[...]], "units": 8}
//
// A minute of full sun is a minute of the sun square on to the face with no air in the way. The clear air takes its share by the sun's height, three
// quarters let through when it stands straight overhead (0.75 to the power 1 / sin of its height; Hock 1999, Journal of Glaciology 45, 101-111).
// sunward counts the direct sun a face gets in a day, in minutes of full sun, from the way the face looks, the sun's own places and the skyline round it; it does NOT know cloud, the light of the open sky, light thrown back off the ground, or which way the trees have leaves, and its air is one clear day's.
//
// MIT License. No dependencies. No network, no clock, no randomness, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1';
const EDGE = 'sunward counts the direct sun a face gets in a day, in minutes of full sun, from the way the face looks, the sun\'s own places and the skyline round it; it does NOT know cloud, the light of the open sky, light thrown back off the ground, or which way the trees have leaves, and its air is one clear day\'s.';
// minutes: a day's rows times the grain, at most a day; with a face 10,010 long the largest sum is 1440 x 1.002e8 x 1000, well under 2^53
const LIMITS = Object.freeze({ days: 366, faces: 1048576, lines: 409600, side: 640, height: 1000000, units: 100000, rise: 1000000, work: 100000000 });
const BEARINGS = 36;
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

// sin of whole degrees x 10,000, and what the clear air lets through at a height of whole degrees x 1,000: literals, so every engine reads the same
const SIN = [0, 175, 349, 523, 698, 872, 1045, 1219, 1392, 1564, 1736, 1908, 2079, 2250, 2419, 2588, 2756, 2924, 3090, 3256, 3420, 3584, 3746, 3907,
  4067, 4226, 4384, 4540, 4695, 4848, 5000, 5150, 5299, 5446, 5592, 5736, 5878, 6018, 6157, 6293, 6428, 6561, 6691, 6820, 6947, 7071, 7193, 7314,
  7431, 7547, 7660, 7771, 7880, 7986, 8090, 8192, 8290, 8387, 8480, 8572, 8660, 8746, 8829, 8910, 8988, 9063, 9135, 9205, 9272, 9336, 9397, 9455,
  9511, 9563, 9613, 9659, 9703, 9744, 9781, 9816, 9848, 9877, 9903, 9925, 9945, 9962, 9976, 9986, 9994, 9998, 10000];
const AIR = [0, 0, 0, 4, 16, 37, 64, 94, 127, 159, 191, 221, 251, 278, 304, 329, 352, 374, 394, 413, 431, 448, 464, 479, 493, 506, 519, 531, 542,
  552, 562, 572, 581, 590, 598, 606, 613, 620, 627, 633, 639, 645, 651, 656, 661, 666, 670, 675, 679, 683, 687, 691, 694, 698, 701, 704, 707, 710,
  712, 715, 717, 720, 722, 724, 726, 728, 730, 732, 733, 735, 736, 738, 739, 740, 741, 742, 743, 744, 745, 746, 747, 747, 748, 748, 749, 749, 749,
  750, 750, 750, 750];
// between two whole degrees, in a straight line, down to the whole number; `cd` hundredths of a degree from 0 to 9,000
const between = (T, cd) => { const d = Math.floor(cd / 100); return d >= 90 ? T[90] : T[d] + Math.floor((T[d + 1] - T[d]) * (cd - d * 100) / 100); };
function sinC(cd) {
  let a = ((cd % 36000) + 36000) % 36000, down = false;
  if (a >= 18000) { a -= 18000; down = true; }
  const v = between(SIN, a > 9000 ? 18000 - a : a);
  return down && v !== 0 ? -v : v;
}
const cosC = (cd) => sinC(cd + 9000);
const near = (v) => Math.sign(v) * Math.floor((Math.abs(v) + 5000) / 10000);   // ten-thousandths to the nearest whole, a half away from nought: no compass side is favoured

// skyline({heights, eyes, units}) -> {ok: true, lines} or {ok: false, law}: for every spot, row by row, how high the world rises round it at 36
// bearings, north first and ten degrees apart, clockwise: rise over run, in thousandths. `heights` what stands on each square and `eyes` where the
// looking is done from, both in the caller's own units, `units` of them to the side of a square. Rows run north to south, columns west to east.
// Each bearing is walked in steps one square long, and each step reads the square it lands on, until it leaves the ground given or is so far off
// that the highest thing there is could not stand above what has been seen. That stops most walks in a few steps and changes no answer
// steps(long) -> [{dx, dy}] by bearing: how far east and south of a square each of the first `long` steps of that walk lands, step 0 the square itself. For a caller who has a skyline, has changed a square, and wants
// to know who can see it
function steps(long) {
  if (!whole(long, 1, 4 * LIMITS.side)) return no('long');
  return { ok: true, ways: Array.from({ length: BEARINGS }, (_, b) => { const e = sinC(b * 1000), s = -cosC(b * 1000); return { dx: Int32Array.from({ length: long }, (_, k) => near(k * e)), dy: Int32Array.from({ length: long }, (_, k) => near(k * s)) }; }) };
}

function skyline(c0) {
  const o = record(c0, ['eyes', 'heights', 'units']);
  if (o === null) return no('shape');
  const grid = (v, wide, high) => {
    const rows = list(v, high || 1, high || LIMITS.side); if (rows === null) return null;
    const out = [];
    for (const r of rows) { const row = list(r, wide || 1, wide || LIMITS.side); if (row === null || !row.every((h) => whole(h, -LIMITS.height, LIMITS.height))) return null; wide = row.length; out.push(row); }
    return out;
  };
  const H = grid(o.heights, 0, 0); if (H === null) return no('heights');
  const rows = H.length, cols = H[0].length, E = grid(o.eyes, cols, rows); if (E === null) return no('eyes');
  if (!whole(o.units, 1, LIMITS.units)) return no('units');
  const lines = [], flat = new Float64Array(rows * cols); let top = -Infinity;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const h = H[r][c]; flat[r * cols + c] = h; if (h > top) top = h; }
  const long = Math.ceil(Math.max(rows, cols) * 1.5) + 2, walks = steps(long).ways;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const line = new Array(BEARINGS), eye = E[r][c], tallest = (top - eye) * 1000;
    for (let b = 0; b < BEARINGS; b++) {
      const X = walks[b].dx, Y = walks[b].dy; let most = 0;
      for (let k = 1; k < long && Math.floor(tallest / (o.units * k)) > most; k++) {
        const x = c + X[k], y = r + Y[k];
        if (x < 0 || y < 0 || x >= cols || y >= rows) break;
        const rise = Math.floor((flat[y * cols + x] - eye) * 1000 / (o.units * k));
        if (rise > most) most = rise;
      }
      line[b] = Math.min(most, LIMITS.rise);
    }
    lines.push(line);
  }
  return { ok: true, lines };
}

// sun({grain, days, faces, lines}) -> {ok: true, minutes} or {ok: false, law}: minutes[face][day], whole minutes of full sun. A day is a list of the
// sun's places [height, bearing], hundredths of a degree, bearing clockwise from north, `grain` minutes apart. A face is [east, north, up, line]: which
// way it looks, 10,000 long, and the place in `lines` of the skyline it stands under, or -1 under an open sky
function sun(c0) {
  const o = record(c0, ['days', 'faces', 'grain', 'lines']);
  if (o === null) return no('shape');
  if (!whole(o.grain, 1, 60)) return no('grain');
  const days = list(o.days, 0, LIMITS.days), up = []; let lit = 0;
  if (days === null) return no('days');
  for (const d of days) {
    const rows = list(d, 0, Math.floor(1440 / o.grain)), day = [];
    if (rows === null) return no('days');
    for (const q of rows) {
      const p = list(q, 2, 2);
      if (p === null || !whole(p[0], -9000, 9000) || !whole(p[1], 0, 35999)) return no('days');
      const [alt, az] = p, air = alt > 0 ? between(AIR, alt) : 0;
      if (air === 0) continue;                             // down, or so low the air takes it all
      const ca = cosC(alt), sa = sinC(alt);
      day.push({ e: Math.trunc(ca * sinC(az) / 10000), n: Math.trunc(ca * cosC(az) / 10000), u: sa, air, high: sa * 1000, ca, b: Math.floor((az + 500) / 1000) % BEARINGS });
    }
    up.push(day); lit += day.length;
  }
  const given = list(o.lines, 0, LIMITS.lines), lines = [];
  if (given === null) return no('lines');
  for (const l of given) { const line = list(l, BEARINGS, BEARINGS); if (line === null || !line.every((v) => whole(v, 0, LIMITS.rise))) return no('lines'); lines.push(line); }
  const faces = list(o.faces, 0, LIMITS.faces), minutes = [], read = [];
  if (faces === null) return no('faces');
  for (const f of faces) {
    const v = list(f, 4, 4);
    if (v === null || !v.slice(0, 3).every((x) => whole(x, -10010, 10010)) || !whole(v[3], -1, lines.length - 1)) return no('faces');
    const long = v[0] * v[0] + v[1] * v[1] + v[2] * v[2];
    if (long < 9990 * 9990 || long > 10010 * 10010) return no('faces');
    read.push(v);
  }
  if (read.length * lit > LIMITS.work) return no('work');
  for (const [e, n, u, at] of read) {
    const line = at < 0 ? null : lines[at];
    minutes.push(up.map((day) => {
      let sum = 0;
      for (const s of day) {
        const on = e * s.e + n * s.n + u * s.u;
        if (on > 0 && (line === null || s.high > line[s.b] * s.ca)) sum += on * s.air;   // past the skyline, and on the face's own side
      }
      return Math.floor(sum * o.grain / 100000000000);
    }));
  }
  return { ok: true, minutes };
}

const api = { sun, skyline, steps, canonical, BEARINGS, LIMITS, VERSION, EDGE };
Object.freeze(api);
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['sunward'] = api; }

function cli() {
  const HELP = [
    'sunward ' + VERSION + ' — how much sun each side gets (MIT, zero dependencies)',
    '  node sunward.js sun CASE.json       {"grain": minutes, "days": [[[alt, az], ...], ...], "faces": [[east, north, up, line], ...], "lines": [[36 rises], ...]}',
    '                                      answers {"minutes": [[a face\'s minutes of full sun, a day each], ...]}; line -1 is an open sky',
    '  node sunward.js skyline CASE.json   {"heights": [[...], ...], "eyes": [[...], ...], "units": height units to a square\'s side}',
    '                                      answers {"lines": [[36 rises in thousandths, north first, clockwise], ...]}, row by row',
    '  exit 0 answered · 3 refused (one JSON line on stderr) · 2 usage',
    '  ' + EDGE,
  ].join('\n');
  const argv = process.argv.slice(2), verbs = { sun, skyline };
  if (!argv[0] || argv[0] === '--help' || argv[0] === '-h') {
    if (argv[0]) fullWrite(HELP + '\n', 1, 'sunward'); else process.stderr.write(HELP + '\n');
    process.exitCode = argv[0] ? 0 : 2; return;
  }
  if (!Object.prototype.hasOwnProperty.call(verbs, argv[0]) || argv.length !== 2) { process.stderr.write(HELP + '\n'); process.exitCode = 2; return; }
  let r;
  try { r = verbs[argv[0]](JSON.parse(require('fs').readFileSync(argv[1], 'utf8'))); } catch (e) { r = no('unreadable'); }
  if (!r.ok) { process.stderr.write(JSON.stringify(r) + '\n'); process.exitCode = 3; return; }
  process.exitCode = 0;
  fullWrite(canonical(r) + '\n', 1, 'sunward');
}
if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) cli();
})();
