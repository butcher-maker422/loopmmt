#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// nurse-log — the small country on top of a fallen log. Give it a key and how long the log has been down, and it says what every eighth of a metre of the top is: moss on the damp side, red crumbs on the dry,
// leaves lying in the dips, knots standing up out of the soft wood, and the young trees that come up where the leaves don't lie. A year later it's the same place, a year older, and there's nothing to save.
//
//   node nurse-log.js show CASE.json   four lines of letters, a square to a letter
//   node nurse-log.js read CASE.json   the same as one JSON line, with how high and how damp each square is
//   CASE {"log": {"key", "long" (metres), "years" (it's been down), "left" (thousandths of it), "softens" (years till a seed can root), "damp"? (the shaded edge, 0 to 3), "trees"? [metres with a grown tree on them]}, "rule"?}
//
// nurse-log makes up the top of one rotting log, the same every time for the same key and years; it does NOT know how fast a log rots (left is yours), draw a picture, or say what grew on a real one.
// The numbers in RULE are the house's own guesses, made to look like two old logs in Maine. Change any of them.
//
// MIT License. No dependencies. No network, no clock, no randomness, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1';
const EDGE = 'nurse-log makes up the top of one rotting log, the same every time for the same key and years; it does NOT know how fast a log rots (left is yours), draw a picture, or say what grew on a real one.';
const PER = 8, ACROSS = 4, SOUND = 8, MOST = 4294967295;      // squares to a metre, squares across the top, and how high sound wood stands in sixteenths of a metre
const LIMITS = Object.freeze({ long: 64, years: 100000, name: 64, kinds: 16, share: 1000 });
const RULE = Object.freeze({ knots: 400, sinks: 4, leaves: 700, moss: 620, takes: 130, over: 40, room: 6, crowds: 6, cm: 4, tallest: 160, kinds: Object.freeze([Object.freeze(['hemlock', 6]), Object.freeze(['balsam-fir', 2])]) });
const RANGE = Object.freeze({ knots: [0, 1000], sinks: [0, 8], leaves: [0, 1000], moss: [0, 2000], takes: [0, 1000], over: [1, 1000], room: [0, 512], crowds: [0, 100000], cm: [0, 1000], tallest: [3, 100000] });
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
// roll(key, a, b, what) -> 0 to 999, the same for ever. Whole numbers only, so every machine has the same moss
function roll(key, a, b, what) {
  let h = (key ^ Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 7, 0x85ebca6b) ^ Math.imul(what + 3, 0xc2b2ae35)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0; h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0;
  return ((h ^ (h >>> 15)) >>> 0) % 1000;
}

// grow(rule, log) -> {along, across, cells: [i * across + j] of {h, damp, low, is}, sprouts, lived, left}. Unchecked: read() is the door for anything somebody typed
function grow(rule, log) {
  const along = log.long * PER, edge0 = log.damp || 0, at = (i, j) => i * ACROSS + j, gone = 1000 - log.left, cells = [], inn = (i, j) => i >= 0 && j >= 0 && i < along && j < ACROSS;
  // the shape of it: a round top, going in blocks along the grain. Round each knot the wood stays, since a knot is the hardest thing in a tree, and under a grown tree's roots, which hold it
  const knots = new Set(); for (let m = 0; m < log.long; m++) if (roll(log.key, m, 0, 1) < rule.knots) knots.add(at(m * PER + roll(log.key, m, 1, 2) % PER, 1 + roll(log.key, m, 2, 3) % 2));
  const held = new Set(log.trees || []), knot = (i, j) => knots.has(at(i, j)), roots = (i, j) => held.has(Math.floor(i / PER)) && (i % PER === 3 || i % PER === 4) && j > 0 && j < ACROSS - 1;
  for (let i = 0; i < along; i++) for (let j = 0; j < ACROSS; j++) {
    const edge = j === 0 || j === ACROSS - 1, sunk = Math.floor(gone * (rule.sinks + roll(log.key, i >> 1, j, 4) % 4) / 1000);
    cells.push({ h: knot(i, j) || roots(i, j) ? SOUND : Math.max(1, SOUND - (edge ? 2 : 0) - sunk), damp: 0, is: 'bark' });
  }
  // wet and dry: the shaded edge, the low places, and soft wood, which holds water like a sponge
  const near = (i, j) => [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]].filter(([a, b]) => inn(a, b)).map(([a, b]) => cells[at(a, b)]);
  for (let i = 0; i < along; i++) for (let j = 0; j < ACROSS; j++) {
    const x = cells[at(i, j)]; x.low = near(i, j).filter((y) => y.h > x.h).length;
    x.damp = Math.min(9, (ACROSS - 1 - Math.abs(j - edge0)) + x.low + Math.floor(gone / 250));
  }
  // what lies on it: leaves in the dips on top, never on the sides; moss where it's damp and the leaves aren't; anywhere else its bark, its wood or its red crumbs
  for (let i = 0; i < along; i++) for (let j = 0; j < ACROSS; j++) {
    const x = cells[at(i, j)], top = j > 0 && j < ACROSS - 1;
    x.is = knot(i, j) ? 'knot' : top && x.low >= 2 && gone >= 250 && roll(log.key, i, j, 5) < rule.leaves ? 'leaves' : 300 * x.damp + roll(log.key, i, j, 6) >= 3 * rule.moss ? 'moss' : gone < 250 ? 'bark' : gone < 600 ? 'wood' : 'crumb';
  }
  // what comes up: a seed takes once the wood is soft enough to root in, one here and one there over the years; and of two too close together the older has the light
  const sprouts = [], soft = Math.max(0, log.years - log.softens), all = rule.kinds.reduce((a, [, n]) => a + n, 0);
  if (soft > 0) for (let i = 0; i < along; i++) for (let j = 1; j < ACROSS - 1; j++) {
    const came = 1 + Math.floor(roll(log.key, i, j, 7) * rule.over / 1000);
    if (roll(log.key, i, j, 8) >= rule.takes || came > soft || held.has(Math.floor(i / PER)) || cells[at(i, j)].is === 'leaves' || cells[at(i, j)].is === 'knot') continue;
    let n = roll(log.key, i, j, 9) % all, k = 0; while (n >= rule.kinds[k][1]) n -= rule.kinds[k++][1];
    const age = soft - came; sprouts.push({ i, j, kind: rule.kinds[k][0], age, cm: Math.min(rule.tallest, 3 + age * rule.cm) });
  }
  sprouts.sort((a, b) => b.age - a.age || a.i - b.i || a.j - b.j);
  const lived = [];
  for (const s of sprouts) { s.lived = s.age < rule.crowds || !lived.some((o) => Math.abs(o.i - s.i) < rule.room); if (s.lived && s.age >= rule.crowds) lived.push(s); }
  return { along, across: ACROSS, cells, sprouts: sprouts.filter((s) => s.lived), lived, left: log.left };
}

// some(o, must, may) -> the record o with every key of `must` and any of `may`; or null
function some(o, must, may) { const k = isObj(o) ? keys(o) : null; return k !== null && must.every((x) => k.includes(x)) && k.every((x) => must.includes(x) || may.includes(x)) ? record(o, k) : null; }
function ruleOf(r0) {
  const o = record(r0, Object.keys(RULE).sort());
  if (o === null || !Object.keys(RANGE).every((k) => whole(o[k], RANGE[k][0], RANGE[k][1]))) return no('rule');
  const rows = list(o.kinds, 1, LIMITS.kinds), kinds = [];
  if (rows === null) return no('kinds');
  for (const x of rows) { const p = list(x, 2, 2); if (p === null || typeof p[0] !== 'string' || p[0].length < 1 || p[0].length > LIMITS.name || !whole(p[1], 1, LIMITS.share)) return no('kinds'); kinds.push(p); }
  return { ok: true, rule: Object.assign({}, o, { kinds }) };
}
const LETTER = Object.freeze({ knot: 'K', leaves: 'l', moss: 'm', bark: 'b', wood: 'w', crumb: 'c' });
// read(case) -> {ok, along, across, top, high, damp, sprouts, left}: a string of letters or digits for each row of squares, from one edge to the other
function read(c0) {
  const c = some(c0, ['log'], ['rule']); if (c === null) return no('shape');
  const g = some(c.log, ['key', 'left', 'long', 'softens', 'years'], ['damp', 'trees']);
  if (g === null || !whole(g.key, 0, MOST) || !whole(g.long, 1, LIMITS.long) || !whole(g.years, 0, LIMITS.years) || !whole(g.left, 0, 1000) || !whole(g.softens, 0, LIMITS.years) || ('damp' in g && !whole(g.damp, 0, ACROSS - 1))) return no('log');
  const trees = 'trees' in g ? list(g.trees, 0, LIMITS.long) : [];
  if (trees === null || !trees.every((m) => whole(m, 0, g.long - 1))) return no('trees');
  const r = 'rule' in c ? ruleOf(c.rule) : { ok: true, rule: RULE }; if (!r.ok) return r;
  const w = grow(r.rule, Object.assign({}, g, { trees })), row = (f) => Array.from({ length: ACROSS }, (_, j) => { let s = ''; for (let i = 0; i < w.along; i++) s += f(w.cells[i * ACROSS + j]); return s; }), holds = new Set(w.lived);
  return { ok: true, along: w.along, across: ACROSS, top: row((x) => LETTER[x.is]), high: row((x) => String(x.h)), damp: row((x) => String(x.damp)), sprouts: w.sprouts.map((s) => ({ i: s.i, j: s.j, kind: s.kind, age: s.age, cm: s.cm, holds: holds.has(s) })), left: w.left };
}
// show(answer) -> the log from above, a square to a letter, its young trees standing on it, and what the letters are
function show(a) {
  const rows = a.top.map((s) => s.replace(/m/g, '"').replace(/l/g, '~').replace(/b/g, '=').replace(/w/g, '-').replace(/c/g, '.').replace(/K/g, 'O').split(''));
  for (const s of a.sprouts) rows[s.j][s.i] = s.holds ? 'Y' : 'i';
  return rows.map((r) => r.join('')).join('\n') + '\n\n" moss   ~ leaves   = bark   - wood   . crumbs   O knot   i seedling   Y a young tree that holds its place\n';
}

const api = { grow, read, show, canonical, RULE, PER, ACROSS, LIMITS, VERSION, EDGE };
Object.freeze(api);
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['nurse-log'] = api; }

function cli() {
  const HELP = [
    'nurse-log ' + VERSION + ' — the small country on top of a fallen log (MIT, zero dependencies)',
    '  node nurse-log.js show CASE.json   the log from above, a square (an eighth of a metre) to a letter',
    '  node nurse-log.js read CASE.json   the same as one JSON line: what each square is, how high in sixteenths of a metre, how damp from 0 to 9, and every young tree on it',
    '  CASE {"log": {"key": 0..4294967295, "long": 1..64 metres, "years": down, "left": 0..1000 thousandths, "softens": years till a seed can root, "damp"?: 0..3 the shaded edge, "trees"?: [metres]}, "rule"?: all of ' + Object.keys(RULE).join(', ') + '}',
    '  exit 0 answered · 3 refused (one JSON line on stderr) · 2 usage',
    '  ' + EDGE,
  ].join('\n');
  const argv = process.argv.slice(2);
  if (!argv[0] || argv[0] === '--help' || argv[0] === '-h') {
    if (argv[0]) fullWrite(HELP + '\n', 1, 'nurse-log'); else process.stderr.write(HELP + '\n');
    process.exitCode = argv[0] ? 0 : 2; return;
  }
  if ((argv[0] !== 'read' && argv[0] !== 'show') || argv.length !== 2) { process.stderr.write(HELP + '\n'); process.exitCode = 2; return; }
  let r;
  try { r = read(JSON.parse(require('fs').readFileSync(argv[1], 'utf8'))); } catch (e) { r = no('unreadable'); }
  if (!r.ok) { process.stderr.write(JSON.stringify(r) + '\n'); process.exitCode = 3; return; }
  process.exitCode = 0;
  fullWrite(argv[0] === 'show' ? show(r) : canonical(r) + '\n', 1, 'nurse-log');
}
if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) cli();
})();
