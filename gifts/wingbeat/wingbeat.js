#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// wingbeat — how a bird flies, from a scale and a tape measure. Weigh it, measure across its open wings and the area of them, and wingbeat says how many times a second it beats them, how fast it goes when it's in no
// hurry, and how much room it needs to turn round. Then it flies the bird from one branch to another: off from a standstill, up to its own speed if there's room to get there, and stopped at the other end.
//
//   node wingbeat.js read CASE.json   CASE {"bird": {"grams", "span", "area"}, "push"?, "hops"?: [{"far", "at": [0..1000]}]}   span in centimetres, area in square centimetres, far in metres
//
// The beat is Pennycuick's formula of 1996, fitted to birds from a wren to an albatross; the speed is his for the least work a second, for a body as wide as its weight says.
// wingbeat works out how a bird flies along from its weight and its wings; it does NOT draw it, steer it, know the wind, a hummingbird or a duck in a hurry, or say how hard one gets going (push is yours).
//
// MIT License. No dependencies. No network, no clock, no randomness, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1';
const EDGE = 'wingbeat works out how a bird flies along from its weight and its wings; it does NOT draw it, steer it, know the wind, a hummingbird or a duck in a hurry, or say how hard one gets going (push is yours).';
const LIMITS = Object.freeze({ grams: [1, 20000], span: [4, 400], area: [5, 10000], push: [0.1, 100], far: 1000000, hops: 1000, at: 1000 });
const G = 9.81, AIR = 1.225, PUSH = 8;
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

const real = (v, [lo, hi]) => typeof v === 'number' && v >= lo && v <= hi;      // NaN and the infinities pass neither
const whole = (v, lo, hi) => Number.isSafeInteger(v) && v >= lo && v <= hi;

// of(bird) -> {beats a second, speed in metres a second, room: metres across the circle it turns in leaning halfway over, chord: metres from front to back of its wing}; or a refusal
function of(b0) {
  const o = record(b0, ['area', 'grams', 'span']);
  if (o === null || !real(o.grams, LIMITS.grams) || !real(o.span, LIMITS.span) || !real(o.area, LIMITS.area)) return no('bird');
  const m = o.grams / 1000, b = o.span / 100, S = o.area / 10000, body = 0.00813 * Math.pow(m, 0.666);      // body: square metres, seen from the front
  const beats = Math.pow(m, 3 / 8) * Math.sqrt(G) * Math.pow(b, -23 / 24) * Math.pow(S, -1 / 3) * Math.pow(AIR, -3 / 8);
  const speed = 0.807 * Math.pow(1.2, 0.25) * Math.sqrt(m * G) / (Math.sqrt(AIR * b) * Math.pow(body * 0.1, 0.25)), v = Math.round(speed * 1000) / 1000;
  return { ok: true, beats, speed: v, room: 2 * v * v / G, chord: S / b };
}
// hop(speed, far, push) -> seconds from a standstill to a standstill: up to speed and down again, or for a short one never up to it
const hop = (v, d, push) => { const a = push === undefined ? PUSH : push, run = v * v / a; return d >= run ? d / v + v / a : 2 * Math.sqrt(d / a); };
// along(speed, far, f, push) -> how far along it is, 0 to 1, that share of the way through the time
function along(v, d, f, push) {
  const a = push === undefined ? PUSH : push;
  if (!(d > 0) || f >= 1) return 1;
  if (f <= 0) return 0;
  const T = hop(v, d, a), t = f * T, top = Math.min(v, Math.sqrt(d * a)), up = top / a;
  return Math.min(1, (t < up ? a * t * t / 2 : t > T - up ? d - a * (T - t) * (T - t) / 2 : top * up / 2 + top * (t - up)) / d);
}

const mm = (x) => Math.floor(x * 1000 + 0.500001);      // a half goes up, and what's within a millionth of a half is one: sums in binary can't hold a tenth, and the answer shouldn't hang on that
// read(case) -> {ok, beats, speed, room, chord, hops: [{ms, at: [mm]}]}: beats in thousandths a second, speed in millimetres a second, the rest millimetres and thousandths of a second
function read(c0) {
  const given = isObj(c0) ? keys(c0) : null;
  if (given === null || !given.includes('bird') || !given.every((k) => k === 'bird' || k === 'hops' || k === 'push')) return no('shape');
  const o = record(c0, given);
  if (o === null) return no('shape');
  const w = of(o.bird);
  if (!w.ok) return w;
  const push = 'push' in o ? o.push : PUSH;
  if (!real(push, LIMITS.push)) return no('push');
  const rows = 'hops' in o ? list(o.hops, 0, LIMITS.hops) : [], hops = [];
  if (rows === null) return no('hops');
  for (const x of rows) {
    const h = record(x, ['at', 'far']), at = h === null ? null : list(h.at, 0, LIMITS.at + 1);
    if (h === null || at === null || !(typeof h.far === 'number' && h.far >= 0 && h.far <= LIMITS.far) || !at.every((q) => whole(q, 0, 1000))) return no('hops');
    hops.push({ ms: mm(hop(w.speed, h.far, push)), at: at.map((q) => mm(along(w.speed, h.far, q / 1000, push) * h.far)) });
  }
  return { ok: true, beats: mm(w.beats), speed: mm(w.speed), room: mm(w.room), chord: mm(w.chord), hops };
}

const api = { of, hop, along, read, canonical, PUSH, LIMITS, VERSION, EDGE };
Object.freeze(api);
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['wingbeat'] = api; }

function cli() {
  const HELP = [
    'wingbeat ' + VERSION + ' — how a bird flies, from a scale and a tape measure (MIT, zero dependencies)',
    '  node wingbeat.js read CASE.json   {"bird": {"grams": 1..20000, "span": 4..400 cm, "area": 5..10000 cm2}, "push"?: 0.1..100, "hops"?: [{"far": metres, "at": [0..1000]}]}',
    '  answers beats (thousandths a second), speed (mm a second), room and chord (mm), and for each hop its time in ms and where it is at each thousandth of that time',
    '  exit 0 answered · 3 refused (one JSON line on stderr) · 2 usage',
    '  ' + EDGE,
  ].join('\n');
  const argv = process.argv.slice(2);
  if (!argv[0] || argv[0] === '--help' || argv[0] === '-h') {
    if (argv[0]) fullWrite(HELP + '\n', 1, 'wingbeat'); else process.stderr.write(HELP + '\n');
    process.exitCode = argv[0] ? 0 : 2; return;
  }
  if (argv[0] !== 'read' || argv.length !== 2) { process.stderr.write(HELP + '\n'); process.exitCode = 2; return; }
  let r;
  try { r = read(JSON.parse(require('fs').readFileSync(argv[1], 'utf8'))); } catch (e) { r = no('unreadable'); }
  if (!r.ok) { process.stderr.write(JSON.stringify(r) + '\n'); process.exitCode = 3; return; }
  process.exitCode = 0;
  fullWrite(canonical(r) + '\n', 1, 'wingbeat');
}
if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) cli();
})();
