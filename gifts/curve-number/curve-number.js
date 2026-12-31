#!/usr/bin/env node
// SPDX-License-Identifier: MIT
/* curve-number.js — How much of a storm runs off the ground, and how much does the ground keep? The twin of
   curve-number.py, held to it byte for byte.

   WHY THIS EXISTS. A game or a site plan in a browser needs the runoff of a storm without a hydrology package; the
   curve number method is four lines that are easy to get silently wrong (S is in inches whatever unit the rain is
   in, and the combined form's square hides a light storm's sign). This file answers it exactly, on BigInt
   rationals, with TR-55's curve-number tables as data. Where it ever differs from curve-number.py, the Python is
   right and this file is wrong (plumb/conform_js.py says which).

   THE METHOD (TR-55, 210-VI-TR-55, 2nd ed., June 1986, chapter 2)
     S  = 1000/CN - 10                 inches, converted into P's unit (1 in = 0.0254 m exactly)
     Ia = 0.2 S
     Q  = (P - Ia)^2 / (P - Ia + S)    when P > Ia; otherwise Q = 0
     kept = P - Q

   USAGE (Node)
     node curve-number.js runoff P CN UNIT [--condition average]   canonical JSON; exit 0 ok, 1 refused, 2 usage
     node curve-number.js cn COVER GROUP                            the table's CN for a cover and a soil group
     node curve-number.js table                                     every table row, one JSON line each
     node curve-number.js --selftest                                the built-in checks (exit 0 all pass)
   P is a depth >= 0 written N, N/D or a decimal (no sign, no exponent); CN a rational from 1 to 100; UNIT m, mm, in.
   Library (browser: window.ForestGifts['curve-number']; Node: require):
     runoff(p, cn, unit, condition) -> the reading (plain JSON: rationals as "n" or "n/d" strings)
     cn(cover, group) -> {ok, cn, table, floor, label} · TABLE · SOURCE · rational(x) -> [n, d] BigInt or null
   As a library call a depth or CN may also be a BigInt or a safe-integer Number; a fractional Number is refused.

   THE PRINTED EDGE
     curve-number says how deep a storm's runoff is from its depth and a curve number, by TR-55's equations with
     Ia = 0.2 S, exactly; it does NOT say how fast the water comes or when it peaks (no clock: it is a volume
     method), route water over land, adjust CN for dry, wet or frozen ground (it refuses them), use the revised
     Ia = 0.05 S (whose CNs differ), carry TR-55's Table 2-2b (cultivated land), 2-2d (arid rangeland) or the
     Western desert rows of 2-2a, or pick a soil group for a place.

   MIT License. No dependencies. No network, no randomness, no clock. */
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1';
const EDGE = 'curve-number says how deep a storm\'s runoff is from its depth and a curve number, by TR-55\'s equations with '
  + 'Ia = 0.2 S, exactly; it does NOT say how fast the water comes or when it peaks (no clock: it is a volume method), '
  + 'route water over land, adjust CN for dry, wet or frozen ground (it refuses them), use the revised Ia = 0.05 S '
  + '(whose CNs differ), carry TR-55\'s Table 2-2b (cultivated land), 2-2d (arid rangeland) or the Western desert rows '
  + 'of 2-2a, or pick a soil group for a place.';
const SOURCE = 'USDA NRCS, Urban Hydrology for Small Watersheds, Technical Release 55 (210-VI-TR-55), 2nd ed., June 1986, '
  + 'chapter 2: equations 2-1 to 2-4, Table 2-2a (urban areas) and Table 2-2c (other agricultural lands)';

// ---- exact rationals on BigInt: [n, d], reduced, d > 0 ----
function gcd(a, b) { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) { [a, b] = [b, a % b]; } return a; }
function R(n, d = 1n) {
  if (d === 0n) throw new Error('zero denominator');
  if (d < 0n) { n = -n; d = -d; }
  const g = gcd(n, d) || 1n;
  return [n / g, d / g];
}
const add = (x, y) => R(x[0] * y[1] + y[0] * x[1], x[1] * y[1]);
const sub = (x, y) => R(x[0] * y[1] - y[0] * x[1], x[1] * y[1]);
const mul = (x, y) => R(x[0] * y[0], x[1] * y[1]);
const div = (x, y) => R(x[0] * y[1], x[1] * y[0]);
const cmp = (x, y) => { const a = x[0] * y[1], b = y[0] * x[1]; return a < b ? -1 : a > b ? 1 : 0; };
const canon = (x) => (x[1] === 1n ? String(x[0]) : `${x[0]}/${x[1]}`);

// metres per unit, exact; an inch is 0.0254 m by definition
const UNITS = { m: R(1n), mm: R(1n, 1000n), in: R(127n, 5000n) };
const IA_RATIO = R(1n, 5n);
const CONDITIONS = {
  average: null,
  dry: "the table's CNs are for average runoff condition; dry ground needs an adjusted CN the gift does not make",
  wet: "the table's CNs are for average runoff condition; wet ground needs an adjusted CN the gift does not make",
  frozen: "frozen ground is outside the curve number method: the ground's keeping is not a CN the gift can give",
};

// TR-55 Table 2-2a and 2-2c: [table, cover, label, A, B, C, D, floor_on_A]
const ROWS = [
  ['2-2a', 'open-space-poor', 'Open space (lawns, parks, golf courses, cemeteries), poor condition (grass cover < 50%)', 68, 79, 86, 89, false],
  ['2-2a', 'open-space-fair', 'Open space, fair condition (grass cover 50% to 75%)', 49, 69, 79, 84, false],
  ['2-2a', 'open-space-good', 'Open space, good condition (grass cover > 75%)', 39, 61, 74, 80, false],
  ['2-2a', 'impervious', 'Impervious areas: paved parking lots, roofs, driveways (excluding right-of-way)', 98, 98, 98, 98, false],
  ['2-2a', 'street-paved-curbs-sewers', 'Streets and roads: paved, curbs and storm sewers (excluding right-of-way)', 98, 98, 98, 98, false],
  ['2-2a', 'street-paved-open-ditches', 'Streets and roads: paved, open ditches (including right-of-way)', 83, 89, 92, 93, false],
  ['2-2a', 'street-gravel', 'Streets and roads: gravel (including right-of-way)', 76, 85, 89, 91, false],
  ['2-2a', 'street-dirt', 'Streets and roads: dirt (including right-of-way)', 72, 82, 87, 89, false],
  ['2-2a', 'commercial', 'Urban districts: commercial and business (85% impervious)', 89, 92, 94, 95, false],
  ['2-2a', 'industrial', 'Urban districts: industrial (72% impervious)', 81, 88, 91, 93, false],
  ['2-2a', 'residential-1-8-acre', 'Residential districts, 1/8 acre or less (town houses) (65% impervious)', 77, 85, 90, 92, false],
  ['2-2a', 'residential-1-4-acre', 'Residential districts, 1/4 acre (38% impervious)', 61, 75, 83, 87, false],
  ['2-2a', 'residential-1-3-acre', 'Residential districts, 1/3 acre (30% impervious)', 57, 72, 81, 86, false],
  ['2-2a', 'residential-1-2-acre', 'Residential districts, 1/2 acre (25% impervious)', 54, 70, 80, 85, false],
  ['2-2a', 'residential-1-acre', 'Residential districts, 1 acre (20% impervious)', 51, 68, 79, 84, false],
  ['2-2a', 'residential-2-acre', 'Residential districts, 2 acres (12% impervious)', 46, 65, 77, 82, false],
  ['2-2a', 'newly-graded', 'Developing urban areas: newly graded areas (pervious areas only, no vegetation)', 77, 86, 91, 94, false],
  ['2-2c', 'pasture-poor', 'Pasture, grassland or range, poor condition', 68, 79, 86, 89, false],
  ['2-2c', 'pasture-fair', 'Pasture, grassland or range, fair condition', 49, 69, 79, 84, false],
  ['2-2c', 'pasture-good', 'Pasture, grassland or range, good condition', 39, 61, 74, 80, false],
  ['2-2c', 'meadow', 'Meadow: continuous grass, protected from grazing, generally mowed for hay', 30, 58, 71, 78, false],
  ['2-2c', 'brush-poor', 'Brush (brush-weed-grass mixture, brush the major element), poor condition', 48, 67, 77, 83, false],
  ['2-2c', 'brush-fair', 'Brush, fair condition', 35, 56, 70, 77, false],
  ['2-2c', 'brush-good', 'Brush, good condition', 30, 48, 65, 73, true],
  ['2-2c', 'woods-grass-poor', 'Woods-grass combination (orchard or tree farm), poor condition', 57, 73, 82, 86, false],
  ['2-2c', 'woods-grass-fair', 'Woods-grass combination, fair condition', 43, 65, 76, 82, false],
  ['2-2c', 'woods-grass-good', 'Woods-grass combination, good condition', 32, 58, 72, 79, false],
  ['2-2c', 'woods-poor', 'Woods, poor condition', 45, 66, 77, 83, false],
  ['2-2c', 'woods-fair', 'Woods, fair condition', 36, 60, 73, 79, false],
  ['2-2c', 'woods-good', 'Woods, good condition', 30, 55, 70, 77, true],
  ['2-2c', 'farmsteads', 'Farmsteads: buildings, lanes, driveways and surrounding lots', 59, 74, 82, 86, false],
];
const TABLE = ROWS.map(([t, c, lab, a, b, cc, d, f]) => ({ table: t, cover: c, label: lab, cn: { A: a, B: b, C: cc, D: d }, floor_a: f }));
const BY_COVER = new Map(TABLE.map((r) => [r.cover, r]));

const NUM = /^(?:(\d+)\/(\d+)|(\d+)|(\d*)\.(\d+)|(\d+)\.)$/;

/* Read x as an exact rational [n, d] (BigInt), or null. A string in the grammar N | N/D | N.F | .F | N. (digits
   only), a BigInt, or a safe-integer Number. A boolean, a fractional or unsafe Number, or anything else is null. */
function rational(x) {
  if (typeof x === 'bigint') return R(x);
  if (typeof x === 'number') return Number.isSafeInteger(x) ? R(BigInt(x)) : null;
  if (typeof x !== 'string') return null;
  const m = NUM.exec(x);
  if (!m) return null;
  const [, num, den, whole, ip, fp, ip2] = m;
  if (num !== undefined) return BigInt(den) === 0n ? null : R(BigInt(num), BigInt(den));
  if (whole !== undefined) return R(BigInt(whole));
  if (fp !== undefined) { const p = 10n ** BigInt(fp.length); return R(BigInt(ip || '0') * p + BigInt(fp), p); }
  return R(BigInt(ip2));
}

const refuse = (law, why) => ({ ok: false, version: VERSION, refused: law, why });
const has = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);

function runoff(p, cn, unit, condition = 'average') {
  if (!has(UNITS, unit)) return refuse('unit', 'the unit must be one of m, mm, in; the method is not unit-free');
  if (!has(CONDITIONS, condition)) return refuse('condition', "the condition must be average (the table's)");
  if (CONDITIONS[condition]) return refuse('condition', `${condition}: ${CONDITIONS[condition]}`);
  const P = rational(p);
  if (P === null || cmp(P, R(0n)) < 0) return refuse('depth', 'the depth must be an exact rational >= 0; a float is not read');
  const CN = rational(cn);
  if (CN === null || cmp(CN, R(1n)) < 0 || cmp(CN, R(100n)) > 0) return refuse('cn-range', 'the curve number must be a rational from 1 to 100');
  const sIn = sub(div(R(1000n), CN), R(10n));
  const S = div(mul(sIn, UNITS.in), UNITS[unit]);
  const Ia = mul(IA_RATIO, S);
  const runs = cmp(P, Ia) > 0;
  let Q = R(0n);
  if (runs) { const e = sub(P, Ia); Q = div(mul(e, e), add(e, S)); }
  return { ok: true, version: VERSION, unit, condition, p: canon(P), cn: canon(CN), s: canon(S), ia: canon(Ia),
    q: canon(Q), kept: canon(sub(P, Q)), runs };
}

function cn(cover, group) {
  const row = typeof cover === 'string' ? BY_COVER.get(cover) : undefined;
  if (!row) return refuse('cover', 'no such row in TR-55 Table 2-2a or 2-2c as carried here');
  if (!['A', 'B', 'C', 'D'].includes(group)) return refuse('group', "the soil group must be A, B, C or D; a dual group is the caller's to resolve");
  return { ok: true, version: VERSION, cover, group, cn: row.cn[group], table: row.table, floor: Boolean(row.floor_a && group === 'A'), label: row.label };
}

// ---- canonical JSON and writing the answer: the house's blocks, stamped from their one source ------------------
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

const dumps = (obj) => canonical(obj);

function selftest() {
  let ok = true;
  const r = runoff('1/6', 74, 'm');
  const q = rational(r.q);
  ok = ok && r.ok && (q[0] * 144n) / q[1] === 13n;
  ok = ok && runoff(1, 80, 'in').q === '1/12';
  ok = ok && runoff('2/3', 75, 'in').q === '0';
  ok = ok && cn('open-space-good', 'C').cn === 74 && cn('woods-good', 'A').floor === true;
  ok = ok && !runoff(0.5, 74, 'm').ok;
  for (const row of TABLE) ok = ok && Object.values(row.cn).every((v) => v >= 1 && v <= 100);
  return ok;
}

const USAGE = 'usage: curve-number.js runoff P CN UNIT [--condition average] | cn COVER GROUP | table | --selftest\n'
  + '  UNIT is m, mm or in. Exit 0 ok, 1 refused, 2 usage.';

const HELP = [
  'curve-number - how much of a storm runs off the ground, and how much the ground keeps (TR-55, exactly).',
  '',
  '  S = 1000/CN - 10 inches, converted into P\'s unit; Ia = 0.2 S; Q = (P - Ia)^2 / (P - Ia + S) when P > Ia, else 0;',
  '  kept = P - Q.',
  '',
  USAGE,
  '  P  a depth >= 0 written N, N/D or a decimal (no sign, no exponent). CN a rational from 1 to 100.',
  '  The reading: {ok, version, unit, condition, p, cn, s, ia, q, kept, runs}; rationals as "n" or "n/d".',
  '  A refusal: {ok: false, version, refused, why}; refused is one of unit, depth, cn-range, condition, cover, group.',
  '',
  'THE PRINTED EDGE: ' + EDGE,
  'Source: ' + SOURCE,
].join('\n');

function main(a) {
  const out = (s) => fullWrite(s + '\n', 1, 'curve-number');
  if (a.length === 1 && (a[0] === '--help' || a[0] === '-h')) { out(HELP); return 0; }
  if (a.length === 1 && a[0] === '--selftest') { const g = selftest(); out('curve-number selftest: ' + (g ? 'PASS' : 'FAIL')); return g ? 0 : 1; }
  if (a.length === 1 && a[0] === 'table') { out(TABLE.map(dumps).join('\n')); return 0; }
  if (a.length === 3 && a[0] === 'cn') { const r = cn(a[1], a[2]); out(dumps(r)); return r.ok ? 0 : 1; }
  if (a[0] === 'runoff' && (a.length === 4 || a.length === 6)) {
    let condition = 'average';
    if (a.length === 6) {
      if (a[4] !== '--condition') { process.stderr.write(USAGE + '\n'); return 2; }
      condition = a[5];
    }
    const r = runoff(a[1], a[2], a[3], condition);
    out(dumps(r));
    return r.ok ? 0 : 1;
  }
  process.stderr.write(USAGE + '\n');
  return 2;
}

const api = { runoff, cn, rational, canon, dumps, TABLE, SOURCE, VERSION, UNITS, EDGE, main, selftest };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['curve-number'] = api; }
/* eslint-disable-next-line no-undef */
if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) {
  const rc = main(process.argv.slice(2));
  if (!process.exitCode) process.exitCode = rc; // a failed write (full-write) keeps its own code
}
})();
