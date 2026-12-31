#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// copse — kinds that stand in groups. Give it places on a grid and a mix of kinds with their shares, and it says which kind each place is. A
// draw for each place alone makes salt and pepper; in a wood, a reef or a row of shops, a thing stands near others of its kind. Here the plane
// is cut into squares of `size`, each square holds one middle, set anywhere in it, each middle has a kind drawn by share, and a place is the kind
// of the middle nearest it. `stray` in a thousand are drawn for themselves instead.
//
//   node copse.js sort CASE.json   CASE {"seed", "cells": [[r, c]], "size", "mix": [["oak", 5], ["pine", 3]], "stray"?}
//
// Every draw is the place's own, so any part of a grid asked for alone gets the same kinds it has in the whole.
// copse says which kind each place is, so that kinds stand in groups; it does NOT choose the places, set how many of each kind there are exactly, keep two kinds apart, or know what any kind is.
//
// MIT License. No dependencies. No network, no clock, no randomness, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1';
const EDGE = 'copse says which kind each place is, so that kinds stand in groups; it does NOT choose the places, set how many of each kind there are exactly, keep two kinds apart, or know what any kind is.';
const LIMITS = Object.freeze({ cells: 409600, at: 65535, size: 256, kinds: 64, share: 1048576, name: 64, seed: 4294967295 });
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

// draw(what, seed, i, j, n) -> a whole number 0..n-1: FNV-1a 32 of "copse/<what>:<seed>:<i>:<j>", finished with murmur3's fmix32 (FNV's low bits are a
// parity of the text, so two equal kinds would fall in a checkerboard), then scaled by its high bits, never by a remainder
function draw(what, seed, i, j, n) {
  const s = 'copse/' + what + ':' + seed + ':' + i + ':' + j;
  let h = 2166136261;
  for (let k = 0; k < s.length; k++) { h ^= s.charCodeAt(k); h = Math.imul(h, 16777619) >>> 0; }
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  return Math.floor(h * n / 4294967296);
}

// sort(case) -> {ok: true, kinds, strays, groups} or {ok: false, law}: kinds in the order of the cells
function sort(c0) {
  if (!isObj(c0)) return no('shape');
  const given = keys(c0), o = record(c0, given !== null && given.includes('stray') ? ['cells', 'mix', 'seed', 'size', 'stray'] : ['cells', 'mix', 'seed', 'size']);
  if (o === null) return no('shape');
  if (!whole(o.seed, 0, LIMITS.seed)) return no('seed');
  const rows = list(o.cells, 0, LIMITS.cells);
  if (rows === null) return no('cells');
  const cells = [];
  for (const x of rows) { const p = list(x, 2, 2); if (p === null || !whole(p[0], 0, LIMITS.at) || !whole(p[1], 0, LIMITS.at)) return no('cells'); cells.push(p); }
  if (!whole(o.size, 1, LIMITS.size)) return no('size');
  const given2 = list(o.mix, 1, LIMITS.kinds);
  if (given2 === null) return no('mix');
  const mix = [], seen = new Set(); let total = 0;
  for (const x of given2) {
    const p = list(x, 2, 2);
    if (p === null || typeof p[0] !== 'string' || !/^[a-z0-9][a-z0-9-]*$/.test(p[0]) || p[0].length > LIMITS.name || seen.has(p[0]) || !whole(p[1], 1, LIMITS.share)) return no('mix');
    seen.add(p[0]); mix.push(p); total += p[1];
  }
  if (total > LIMITS.share) return no('mix');
  const stray = 'stray' in o ? o.stray : 0;
  if (!whole(stray, 0, 1000)) return no('stray');

  const kindAt = (at) => { for (const [kind, share] of mix) { if (at < share) return kind; at -= share; } return null; };
  const wide = o.size * 8, middles = new Map();      // distances are in eighths of a cell, so a middle need not stand on a cell
  const middle = (i, j) => {
    const id = i * 65536 + j;
    if (!middles.has(id)) middles.set(id, [i * wide + draw('row', o.seed, i, j, wide), j * wide + draw('column', o.seed, i, j, wide), kindAt(draw('kind', o.seed, i, j, total))]);
    return middles.get(id);
  };
  const kinds = [], groups = new Set(); let strays = 0;
  for (const [r, c] of cells) {
    if (draw('stray', o.seed, r, c, 1000) < stray) { kinds.push(kindAt(draw('other', o.seed, r, c, total))); strays++; continue; }
    const y = r * 8 + 4, x = c * 8 + 4, i0 = Math.floor(r / o.size), j0 = Math.floor(c / o.size);
    let near = Infinity, at = -1, kind = null;
    // a place's own square holds a middle no farther than its diagonal, so the nearest is never three squares off: two each way is all of them
    for (let i = Math.max(0, i0 - 2); i <= i0 + 2; i++) for (let j = Math.max(0, j0 - 2); j <= j0 + 2; j++) {
      const m = middle(i, j), d = (y - m[0]) * (y - m[0]) + (x - m[1]) * (x - m[1]);
      if (d < near) { near = d; at = i * 65536 + j; kind = m[2]; }      // a tie goes to the first square, by row and then column
    }
    kinds.push(kind); groups.add(at);
  }
  return { ok: true, kinds, strays, groups: groups.size };
}

const api = { sort, draw, canonical, LIMITS, VERSION, EDGE };
Object.freeze(api);
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['copse'] = api; }

function cli() {
  const HELP = [
    'copse ' + VERSION + ' — kinds that stand in groups (MIT, zero dependencies)',
    '  node copse.js sort CASE.json   {"seed", "cells": [[r, c]], "size": 1..256, "mix": [["oak", 5], ["pine", 3]], "stray"?: 0..1000}',
    '  size is how far from one group\'s middle to the next, in cells; stray is how many places in a thousand go their own way',
    '  answers {"kinds": one for each cell, in order, "strays", "groups"}',
    '  exit 0 answered · 3 refused (one JSON line on stderr) · 2 usage',
    '  ' + EDGE,
  ].join('\n');
  const argv = process.argv.slice(2);
  if (!argv[0] || argv[0] === '--help' || argv[0] === '-h') {
    if (argv[0]) fullWrite(HELP + '\n', 1, 'copse'); else process.stderr.write(HELP + '\n');
    process.exitCode = argv[0] ? 0 : 2; return;
  }
  if (argv[0] !== 'sort' || argv.length !== 2) { process.stderr.write(HELP + '\n'); process.exitCode = 2; return; }
  let r;
  try { r = sort(JSON.parse(require('fs').readFileSync(argv[1], 'utf8'))); } catch (e) { r = no('unreadable'); }
  if (!r.ok) { process.stderr.write(JSON.stringify(r) + '\n'); process.exitCode = 3; return; }
  process.exitCode = 0;
  fullWrite(canonical(r) + '\n', 1, 'copse');
}
if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) cli();
})();
