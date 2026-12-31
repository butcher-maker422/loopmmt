#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// inspect-lens — one settled lot-day of water, read into the lens's layers, drawn only when it checks out.
//
// Give it a grid of ground heights and the router's settled answer with its trace (flow-route's `trace` output:
// depth, lakes, passing, out, ticks, trace, merges). It checks every law that answer can be checked against — water
// in is water held plus water out, every lake holds exactly its stock at its level, every depth agrees with its lake,
// the trace's ticks run 1..n and balance the lakes and the outflow — and only then reads it into layers: standing water,
// the passing water as tones on a closed scale, the lakes, the pits that filled and spilled, the ports where water
// left the lot, and (given the brook's fold) the sentences said at equal forks. An answer that breaks a law draws
// nothing: you get the law's name instead.
//
//   node inspect-lens.js lens CASE.json [--hash]    the layers as canonical JSON
//   node inspect-lens.js map CASE.json              the water layer as text, one row per line
//   node inspect-lens.js --help
//
// CASE.json is {"heights": [[...]], "settled": {...}, "brook": {...}?, "tones": [1, 2, 4, ...]?}.
//
// inspect-lens reads one settled lot-day of water into the lens's layers and draws only what checks out; it does NOT
// route water, decide what a fork should do, suggest a fix, count anything wrong, or draw pixels.
//
// The siting verb (v1.5): `siting CASE.json` and `smap CASE.json` draw utility-sources' answer for a lot. inspect-lens's
// siting verb reads utility-sources' answer for one lot and draws only what checks out; it does NOT site a source
// (utility-sources does), read a pack's rules, suggest a fix, count anything wrong, or draw pixels.
//
// MIT License. No dependencies. No network, no clock, no randomness, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1';
const EDGE = 'inspect-lens reads one settled lot-day of water into the lens\'s layers and draws only what checks out; '
  + 'it does NOT route water, decide what a fork should do, suggest a fix, count anything wrong, or draw pixels.';
const DEFAULT_TONES = [1, 2, 4, 8, 16, 32, 64, 128, 256];
const FLOWS = ['route', 'pond-fill', 'spill', 'runoff-out'];
const MAX_CELLS = 4096 * 4096;

function no(reason) { return { ok: false, reason }; }
const isInt = (v) => typeof v === 'number' && Number.isSafeInteger(v);
const isNat = (v) => isInt(v) && v >= 0;

// ---- exact rationals on BigInt: [numerator, denominator], denominator > 0, reduced -------------------------------
function gcd(a, b) { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) { [a, b] = [b, a % b]; } return a; }
function rat(n, d) { if (d < 0n) { n = -n; d = -d; } const g = gcd(n, d) || 1n; return [n / g, d / g]; }
// The router writes Fraction's str: "3", "-2", "7/2" — reduced, denominator positive, never "/1". Anything else is
// not its word and is refused (a lens that read a sloppy number would be drawing on hope).
function parseRat(s) {
  if (typeof s !== 'string' || !/^-?(0|[1-9][0-9]*)(\/[1-9][0-9]*)?$/.test(s) || s === '-0') return null;
  const [a, b] = s.split('/');
  const n = BigInt(a), d = b === undefined ? 1n : BigInt(b);
  const [rn, rd] = rat(n, d);
  if (rn !== n || rd !== d || (b !== undefined && d === 1n)) return null;
  return [n, d];
}
const sub = (x, y) => rat(x[0] * y[1] - y[0] * x[1], x[1] * y[1]);
const add = (x, y) => rat(x[0] * y[1] + y[0] * x[1], x[1] * y[1]);
const gt = (x, y) => x[0] * y[1] > y[0] * x[1];
const str = (x) => (x[1] === 1n ? String(x[0]) : `${x[0]}/${x[1]}`);

function cellName(s) {
  if (typeof s !== 'string') return null;
  const m = /^(0|[1-9][0-9]*),(0|[1-9][0-9]*)$/.exec(s);
  return m ? [Number(m[1]), Number(m[2])] : null;
}
function pitName(s) { return typeof s === 'string' && s.startsWith('lake@') ? cellName(s.slice(5)) : null; }

function checkTones(tones) {
  if (tones === undefined) return DEFAULT_TONES.slice();
  if (!Array.isArray(tones) || tones.length < 1 || tones.length > 9 || tones[0] !== 1) return null;
  for (let i = 0; i < tones.length; i++) {
    if (!isInt(tones[i]) || tones[i] < 1 || (i && tones[i] <= tones[i - 1])) return null;
  }
  return tones.slice();
}
function tone(q, tones) { let k = 0; for (const t of tones) { if (t <= q) k++; } return k; }

// ---- the utilities verb's readers: the house's caller-reader and service-lot blocks, stamped from their one source ----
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
/* >>> gift-block service-lot · a shared block, stamped verbatim from the house's block source; edit the source, never this copy >>> */
/* service-lot: read a lot of utility lines, sources and buildings, the one reading of the Plat's utility-net lot (plan
   §3.4). Needs the caller-reader block above it (isObj, keys, own, list). A lot is exactly {v, side, lines, sources,
   buildings}, judged in this order, each refusal {ok: false, reason, at} with at the list index or null: the record
   (lot-bad), its version (version), its side, a whole number 1..4096 (side-bad); lines, each [r, c, service] on the
   lot (lines-bad, line-bad, line-twice: two services may share a cell); sources, each [r, c, service, kind] with the
   service's own kind, a tie on the lot's edge (sources-bad, source-bad, source-kind, tie-off-edge, source-twice);
   buildings, each [id, cells], an id of 1..64 UTF-16 code units, at least one cell, no cell twice and none of an earlier
   footprint, in one piece by shared edges (buildings-bad, building-bad, building-twice, cell-twice, buildings-overlap,
   building-split: v1.2, as massing-store sets a building down). Read as
   readLot(L) -> {ok: true, side, lines: [[r, c, s]], sources: [[r, c, s, kind]], buildings: [{id, cells: [key]}],
   owner: Map(key -> building index)}, a cell's key r * side + c and s the service's index in SERVICES. A whole number
   may be written with a decimal point (8.0); nothing else is coerced. Tenants: served-net (where it was written, v1);
   inspect-lens (S01.1436: its utilities verb refuses exactly the lots served-net refuses, by this one reading).
   Joins: served-net (its lot reader, lifted whole, D11) | caller-reader (read through it). */
// the four services in the KP's order (utilities-off-grid-systems §1), and each one's far ends
const SERVICES = Object.freeze(['power', 'water', 'wastewater', 'communications']);
const KINDS = Object.freeze({
  power: Object.freeze(['tie', 'solar-array', 'wind-turbine', 'generator']),
  water: Object.freeze(['tie', 'well']),
  wastewater: Object.freeze(['tie', 'septic']),
  communications: Object.freeze(['tie', 'satellite-dish', 'cell-antenna']),
});
const LOT_KEYS = ['buildings', 'lines', 'side', 'sources', 'v'];   // UTF-16 code-unit order, as keys() returns them
const SIDE_MAX = 4096;          // the lattice's own bound on a side (the Plat's cap is 636)
const LIST_MAX = 4194304;       // lines, sources, buildings and footprint cells: a resource bound, 2^22
const ID_MAX = 64;              // characters in a building id
function lotNo(reason, at) { return { ok: false, reason, at: at === undefined ? null : at }; }
const lotInt = (x) => Number.isSafeInteger(x);
function readLot(L) {
  if (!isObj(L)) return lotNo('lot-bad');
  const k = keys(L);
  if (k === null || k.length !== LOT_KEYS.length || !k.every((x, i) => x === LOT_KEYS[i])) return lotNo('lot-bad');
  if (own(L, 'v') !== 1) return lotNo('version');
  const side = own(L, 'side');
  if (!lotInt(side) || side < 1 || side > SIDE_MAX) return lotNo('side-bad');
  const on = (r, c) => lotInt(r) && lotInt(c) && r >= 0 && c >= 0 && r < side && c < side;
  const LN = list(own(L, 'lines'), 0, LIST_MAX);
  if (LN === null) return lotNo('lines-bad');
  const lines = [], seenLine = new Set();
  for (let i = 0; i < LN.length; i++) {
    const x = list(LN[i], 3, 3);
    if (x === null || !on(x[0], x[1]) || typeof x[2] !== 'string' || !SERVICES.includes(x[2])) return lotNo('line-bad', i);
    const key = SERVICES.indexOf(x[2]) + ':' + (x[0] * side + x[1]);
    if (seenLine.has(key)) return lotNo('line-twice', i);
    seenLine.add(key);
    lines.push([x[0], x[1], SERVICES.indexOf(x[2])]);
  }
  const SR = list(own(L, 'sources'), 0, LIST_MAX);
  if (SR === null) return lotNo('sources-bad');
  const sources = [], seenSource = new Set();
  for (let i = 0; i < SR.length; i++) {
    const x = list(SR[i], 4, 4);
    if (x === null || !on(x[0], x[1]) || typeof x[2] !== 'string' || !SERVICES.includes(x[2]) || typeof x[3] !== 'string') {
      return lotNo('source-bad', i);
    }
    if (!KINDS[x[2]].includes(x[3])) return lotNo('source-kind', i);
    if (x[3] === 'tie' && !(x[0] === 0 || x[1] === 0 || x[0] === side - 1 || x[1] === side - 1)) return lotNo('tie-off-edge', i);
    const key = SERVICES.indexOf(x[2]) + ':' + (x[0] * side + x[1]);
    if (seenSource.has(key)) return lotNo('source-twice', i);
    seenSource.add(key);
    sources.push([x[0], x[1], SERVICES.indexOf(x[2]), x[3]]);
  }
  const BD = list(own(L, 'buildings'), 0, LIST_MAX);
  if (BD === null) return lotNo('buildings-bad');
  const buildings = [], ids = new Set(), owner = new Map();
  let total = 0;
  for (let i = 0; i < BD.length; i++) {
    const x = list(BD[i], 2, 2);
    if (x === null || typeof x[0] !== 'string' || x[0].length < 1 || x[0].length > ID_MAX) return lotNo('building-bad', i);
    const C = list(x[1], 1, LIST_MAX);
    if (C === null) return lotNo('building-bad', i);
    const cells = [];
    for (let j = 0; j < C.length; j++) {
      const p = list(C[j], 2, 2);
      if (p === null || !on(p[0], p[1])) return lotNo('building-bad', i);
      cells.push(p[0] * side + p[1]);
    }
    if (ids.has(x[0])) return lotNo('building-twice', i);
    ids.add(x[0]);
    total += cells.length;
    if (total > LIST_MAX) return lotNo('buildings-bad');
    const mine = new Set();
    for (const k2 of cells) {
      if (mine.has(k2)) return lotNo('cell-twice', i);
      mine.add(k2);
      if (owner.has(k2)) return lotNo('buildings-overlap', i);
    }
    // one piece (v1.2): every cell reached from the first through shared edges, as massing-store sets a building down
    const reach = new Set([cells[0]]), stack = [cells[0]];
    while (stack.length) {
      const q = stack.pop(), r = Math.floor(q / side), c = q - r * side;
      for (const n of [r > 0 ? q - side : -1, r < side - 1 ? q + side : -1, c > 0 ? q - 1 : -1, c < side - 1 ? q + 1 : -1]) {
        if (n >= 0 && mine.has(n) && !reach.has(n)) { reach.add(n); stack.push(n); }
      }
    }
    if (reach.size !== mine.size) return lotNo('building-split', i);
    for (const k2 of cells) owner.set(k2, i);
    buildings.push({ id: x[0], cells });
  }
  return { ok: true, side, lines, sources, buildings, owner };
}
/* <<< gift-block service-lot <<< */
/* >>> gift-block place-siting · a shared block, stamped verbatim from the house's block source; edit the source, never this copy >>> */
/* place-siting: read a place pack's siting section, the one reading of where a utility source may stand (the Plat's
   plan §3.4: "sources carry siting rules from the active pack"). Needs the caller-reader block above it (isObj, keys,
   own, list, ABSENT). A siting section is exactly {law_read, rules, sources}, judged in this order, each refusal
   {ok: false, reason, at} with at a dotted path in the section ('' for the whole): the record (siting-bad); law_read a
   real date YYYY-MM-DD, 1600..9999 (siting-law-read-bad); sources a record of 1..64 ids, each exactly {amended, cite}
   with a printable cite of 1..200 characters and a real date (siting-sources-bad, siting-source-bad), none amended after
   the section was read (siting-source-after-read, every shape first); rules a list of 0..256 (siting-rules-bad), each
   exactly {id, kind, rows, shape, source, target} (siting-rule-bad): an id (siting-rule-id-bad) not given before
   (siting-rule-twice), a kind of a source a player sets down, never the grid's tie (siting-kind-bad), one of the four
   shapes (siting-shape-bad), a target of the wire for a distance and null for the others (siting-target-bad), a source
   of this section (siting-source-unknown), 1..16 rows (siting-rows-bad), each exactly the shape's keys with whole
   numbers in bound (siting-row-bad), each `when` naming only facts its target carries, with their own values
   (siting-fact-bad), the rows together covering every combination of the facts they name (siting-incomplete, at the
   rule and the first combination uncovered, rows read first match first), and no second rule for one kind, shape and
   target (siting-duplicate). Read as readSiting(S) -> {ok: true, law_read, sources: {id: {amended, cite}}, rules:
   [{id, kind, shape, target, source, facts: [names], rows: [{when, ft | deg | ft and clear_ft | not}]}]}.
   The four shapes are the KP's (utilities-off-grid-systems, The Derived Insight): a distance between cell sets (ft,
   1..2000, so ft² × 9,290,304 stays far under 2^53: the exact test of DERIVED-U1), a sky cone above a point (deg, 1..89),
   an obstacle radius (ft, the reach, and clear_ft, how far everything within it must stay below), and a property of the
   cell's own ground (not: ledge or high-water). SITING_KINDS is service-lot's KINDS less the tie, held equal to it by
   every tenant that stamps both. Tenants: utility-sources (where it was written, S01.1613); place-pack (v1.3: its load
   judges a pack's optional siting section by this one reading); inspect-lens (v1.5: its siting
   verb's shapes and targets).
   Joins: place-pack (its rows-and-facts completeness law and first-match reading, lifted for the siting section) |
   caller-reader (read through it). */
const SITING_SHAPES = Object.freeze(['distance', 'cone', 'radius', 'ground']);
const SITING_KINDS = Object.freeze(['solar-array', 'wind-turbine', 'generator', 'well', 'septic', 'satellite-dish', 'cell-antenna']);
// what a distance rule keeps its source from: a source kind, the buildings, their openings, a service's lines, the lot's
// own sides, and three things a Plat lot never carries (a public well, a major or a minor water body)
const SITING_TARGETS = Object.freeze(SITING_KINDS.concat(['building', 'opening', 'line-power', 'line-water',
  'line-wastewater', 'line-communications', 'lot-line', 'public-well', 'water-body-major', 'water-body-minor']));
// the facts a row may turn on, and the targets that carry each one (a building's foundation: the setback table's
// "a building with a full basement" against "a building on a slab or posts")
const SITING_FACTS = Object.freeze({ foundation: Object.freeze(['basement', 'slab']) });
const SITING_FACT_TARGETS = Object.freeze({ foundation: Object.freeze(['building', 'opening']) });
const SITING_GROUND = Object.freeze(['ledge', 'high-water']);
const SITING_ROW_KEYS = Object.freeze({ distance: ['ft', 'when'], cone: ['deg', 'when'], radius: ['clear_ft', 'ft', 'when'],
  ground: ['not', 'when'] });
const SITING_KEYS = ['law_read', 'rules', 'sources'];
const SITING_RULE_KEYS = ['id', 'kind', 'rows', 'shape', 'source', 'target'];
const SITING_SOURCE_KEYS = ['amended', 'cite'];
const SITING_ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
const SITING_TEXT = /^[\x20-\x7e]{1,200}$/;
const SITING_FT_MAX = 2000;   // the largest rule read is the turbine's 500 ft; a bound on the search window too
function sitingNo(reason, at) { return { ok: false, reason, at: at === undefined ? '' : at }; }
function sitingKeysAre(o, ks) {
  const k = keys(o);
  return k !== null && k.length === ks.length && k.every((x, i) => x === ks[i]);
}
function sitingDay(s) {   // a real calendar date, YYYY-MM-DD, years 1600..9999
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const y = +s.slice(0, 4), m = +s.slice(5, 7), d = +s.slice(8, 10);
  if (y < 1600 || m < 1 || m > 12 || d < 1) return false;
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  return d <= [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
}
const sitingWhole = (v, lo, hi) => Number.isSafeInteger(v) && v >= lo && v <= hi;
function readSiting(S) {
  if (!isObj(S) || !sitingKeysAre(S, SITING_KEYS)) return sitingNo('siting-bad');
  const lawRead = own(S, 'law_read');
  if (!sitingDay(lawRead)) return sitingNo('siting-law-read-bad', 'law_read');
  const SR = own(S, 'sources');
  const sk = isObj(SR) ? keys(SR) : null;
  if (sk === null || sk.length < 1 || sk.length > 64) return sitingNo('siting-sources-bad', 'sources');
  const sources = {};
  for (const sid of sk) {
    const s = own(SR, sid), at = 'sources.' + sid;
    if (!SITING_ID.test(sid) || !isObj(s) || !sitingKeysAre(s, SITING_SOURCE_KEYS)) return sitingNo('siting-source-bad', at);
    const cite = own(s, 'cite'), amended = own(s, 'amended');
    if (typeof cite !== 'string' || !SITING_TEXT.test(cite) || !sitingDay(amended)) return sitingNo('siting-source-bad', at);
    sources[sid] = { amended, cite };
  }
  for (const sid of sk) if (sources[sid].amended > lawRead) return sitingNo('siting-source-after-read', 'sources.' + sid);
  const RL = list(own(S, 'rules'), 0, 256);
  if (RL === null) return sitingNo('siting-rules-bad', 'rules');
  const rules = [], ids = new Set(), seen = new Set();
  for (let i = 0; i < RL.length; i++) {
    const r = RL[i], at = 'rules.' + i;
    if (!isObj(r) || !sitingKeysAre(r, SITING_RULE_KEYS)) return sitingNo('siting-rule-bad', at);
    const id = own(r, 'id'), kind = own(r, 'kind'), shape = own(r, 'shape'), target = own(r, 'target'), source = own(r, 'source');
    if (typeof id !== 'string' || !SITING_ID.test(id)) return sitingNo('siting-rule-id-bad', at + '.id');
    if (ids.has(id)) return sitingNo('siting-rule-twice', at + '.id');
    ids.add(id);
    if (typeof kind !== 'string' || !SITING_KINDS.includes(kind)) return sitingNo('siting-kind-bad', at + '.kind');
    if (typeof shape !== 'string' || !SITING_SHAPES.includes(shape)) return sitingNo('siting-shape-bad', at + '.shape');
    if (shape === 'distance' ? !(typeof target === 'string' && SITING_TARGETS.includes(target)) : target !== null) {
      return sitingNo('siting-target-bad', at + '.target');
    }
    if (typeof source !== 'string' || !Object.prototype.hasOwnProperty.call(sources, source)) {
      return sitingNo('siting-source-unknown', at + '.source');
    }
    const RW = list(own(r, 'rows'), 1, 16);
    if (RW === null) return sitingNo('siting-rows-bad', at + '.rows');
    const rows = [], named = new Set();
    for (let j = 0; j < RW.length; j++) {
      const w = RW[j], wat = at + '.rows.' + j;
      if (!isObj(w) || !sitingKeysAre(w, SITING_ROW_KEYS[shape])) return sitingNo('siting-row-bad', wat);
      const row = {};
      if (shape === 'distance') {
        const ft = own(w, 'ft');
        if (!sitingWhole(ft, 1, SITING_FT_MAX)) return sitingNo('siting-row-bad', wat + '.ft');
        row.ft = ft;
      } else if (shape === 'cone') {
        const deg = own(w, 'deg');
        if (!sitingWhole(deg, 1, 89)) return sitingNo('siting-row-bad', wat + '.deg');
        row.deg = deg;
      } else if (shape === 'radius') {
        const ft = own(w, 'ft'), clear = own(w, 'clear_ft');
        if (!sitingWhole(ft, 1, SITING_FT_MAX)) return sitingNo('siting-row-bad', wat + '.ft');
        if (!sitingWhole(clear, 0, SITING_FT_MAX)) return sitingNo('siting-row-bad', wat + '.clear_ft');
        row.clear_ft = clear; row.ft = ft;
      } else {
        const not = own(w, 'not');
        if (typeof not !== 'string' || !SITING_GROUND.includes(not)) return sitingNo('siting-row-bad', wat + '.not');
        row.not = not;
      }
      const W = own(w, 'when');
      const wk = isObj(W) ? keys(W) : null;
      if (wk === null) return sitingNo('siting-row-bad', wat + '.when');
      const when = {};
      for (const f of wk) {
        const v = own(W, f);
        if (!Object.prototype.hasOwnProperty.call(SITING_FACTS, f) || !SITING_FACT_TARGETS[f].includes(target)
          || typeof v !== 'string' || !SITING_FACTS[f].includes(v)) return sitingNo('siting-fact-bad', wat + '.when');
        when[f] = v;
        named.add(f);
      }
      row.when = when;
      rows.push(row);
    }
    // every combination of the named facts is met by some row (place-pack's completeness law, first match first)
    const facts = [...named].sort();
    let combos = [{}];
    for (const f of facts) {
      const next = [];
      for (const c of combos) for (const v of SITING_FACTS[f]) next.push(Object.assign({}, c, { [f]: v }));
      combos = next;
    }
    for (const c of combos) {
      if (!rows.some((row) => Object.keys(row.when).every((f) => c[f] === row.when[f]))) {
        return sitingNo('siting-incomplete', at + ' ' + facts.map((f) => f + '=' + c[f]).join(','));
      }
    }
    const key = kind + '|' + shape + '|' + target;
    if (seen.has(key)) return sitingNo('siting-duplicate', at);
    seen.add(key);
    rules.push({ id, kind, shape, target, source, facts, rows });
  }
  return { ok: true, law_read: lawRead, sources, rules };
}
/* <<< gift-block place-siting <<< */

// lens(heights, settled, opts) -> {ok: true, lens: {...}} or {ok: false, reason}. Never mutates its arguments.
function lens(heights, settled, opts) {
  const o = opts || {};
  const tones = checkTones(o.tones);
  if (!tones) return no('tones-bad');
  // the ground
  if (!Array.isArray(heights) || heights.length < 1 || !Array.isArray(heights[0]) || heights[0].length < 1) {
    return no('heights-not-grid');
  }
  const R = heights.length, C = heights[0].length;
  if (R * C > MAX_CELLS) return no('heights-not-grid');
  for (const row of heights) {
    if (!Array.isArray(row) || row.length !== C) return no('heights-not-grid');
    // index by index: every() skips a hole in a sparse row (massing-store read 1 F3's class)
    for (let c = 0; c < C; c++) if (!isInt(row[c])) return no('heights-not-grid');
  }
  // the answer's shape
  if (!settled || typeof settled !== 'object' || Array.isArray(settled)) return no('settled-not-object');
  if (settled.router !== 'flow-route') return no('settled-not-flow-route');
  for (const k of ['trace', 'merges', 'passing', 'depth', 'lakes']) {
    if (!Array.isArray(settled[k])) return no('settled-without-trace');
  }
  if (!isNat(settled.water_in) || !isNat(settled.out) || !isNat(settled.ticks)) return no('settled-without-trace');
  const grid = (g) => Array.isArray(g) && g.length === R && g.every((row) => Array.isArray(row) && row.length === C);
  if (!grid(settled.depth) || !grid(settled.passing)) return no('shape-mismatch');
  // the trace: ticks run 1..n in order, every entry a known flow between names the router writes
  const trace = settled.trace;
  if (settled.ticks !== trace.length) return no('trace-ticks-broken');
  for (let i = 0; i < trace.length; i++) {
    const t = trace[i];
    if (!t || typeof t !== 'object' || t.tick !== i + 1) return no('trace-ticks-broken');
  }
  const inGrid = (c) => c && c[0] < R && c[1] < C;
  // every total is a BigInt: safe amounts can sum past 2^53 (Outside Read the-plat-inspect-lens/1, finding 4)
  let fill = 0n, spillAll = 0n, gone = 0n;
  const pits = new Map(), ports = new Map(), run = new Map();
  let spentEarly = false;                    // a pit spilled water it had not yet received (round 2, finding 4)
  const spillsAt = [];
  const pitRec = (p) => {
    const k = `${p[0]},${p[1]}`;
    if (!pits.has(k)) pits.set(k, { pit: p, filled: 0n, spilled: new Map() });
    return pits.get(k);
  };
  for (const t of trace) {
    if (!FLOWS.includes(t.flow) || !isInt(t.amount) || t.amount < 1) return no('trace-entry-bad');
    if (t.flow === 'route') {
      const a = cellName(t.from), b = cellName(t.to);
      if (!inGrid(a) || !inGrid(b)) return no('trace-entry-bad');
    } else if (t.flow === 'pond-fill') {
      const a = cellName(t.from), p = pitName(t.to);
      if (!inGrid(a) || !inGrid(p)) return no('trace-entry-bad');
      pitRec(p).filled += BigInt(t.amount); fill += BigInt(t.amount);
      const k = `${p[0]},${p[1]}`; run.set(k, (run.get(k) || 0n) + BigInt(t.amount));
    } else if (t.flow === 'spill') {
      // the router spills a full hollow onto a cell, never off the lot: that cell's runoff is what leaves (finding 3)
      const p = pitName(t.from), b = cellName(t.to);
      if (!inGrid(p) || !inGrid(b)) return no('trace-entry-bad');
      const rec = pitRec(p), to = `${b[0]},${b[1]}`;
      rec.spilled.set(to, (rec.spilled.get(to) || 0n) + BigInt(t.amount)); spillAll += BigInt(t.amount);
      const k = `${p[0]},${p[1]}`; run.set(k, (run.get(k) || 0n) - BigInt(t.amount));
      if (run.get(k) < 0n) spentEarly = true;
      spillsAt.push([k, run.get(k)]);      // what the hollow still holds just after it spilled (round 3, finding 1)
    } else {
      const a = cellName(t.from);
      if (!inGrid(a) || t.to !== 'edge') return no('trace-entry-bad');
      const k = `${a[0]},${a[1]}`;
      ports.set(k, (ports.get(k) || 0n) + BigInt(t.amount)); gone += BigInt(t.amount);
    }
  }
  // the merges, read as the router writes them (round 2, finding 3): each a list of two or more distinct cell names
  // inside the grid. An opaque entry can no longer stand in for a merge and switch the hollow-by-hollow check off.
  const merged = [];
  for (const m of settled.merges) {
    if (!Array.isArray(m) || m.length < 2) return no('merge-bad');
    const cells = m.map(cellName);
    if (cells.some((x) => !inGrid(x)) || new Set(m).size !== m.length) return no('merge-bad');
    merged.push(cells);
  }
  // every total the lens will print must be a safe integer; past 2^53 it would print a number that is not the sum.
  // A loop, never an argument spread: a spread of 140,000 totals overflowed node's stack (round 2, finding 7).
  const SAFE = BigInt(Number.MAX_SAFE_INTEGER);
  let past = fill > SAFE || spillAll > SAFE || gone > SAFE;
  for (const v of ports.values()) if (v > SAFE) past = true;
  for (const P of pits.values()) {
    if (P.filled > SAFE) past = true;
    for (const v of P.spilled.values()) if (v > SAFE) past = true;
  }
  if (past) return no('sum-past-exact');
  // the lakes: inside the grid, no cell under two, each level above every cell it covers, the stock exactly held
  const lakeOf = new Map();
  const lakes = [];
  for (let i = 0; i < settled.lakes.length; i++) {
    const L = settled.lakes[i];
    if (!L || typeof L !== 'object' || !Array.isArray(L.cells) || L.cells.length < 1) return no('lake-bad');
    if (!isNat(L.stock) || typeof L.at_rim !== 'boolean') return no('lake-bad');
    const level = parseRat(L.level);
    if (!level) return no('lake-bad');
    let held = [0n, 1n];
    for (const c of L.cells) {
      if (!Array.isArray(c) || c.length !== 2 || !isNat(c[0]) || !isNat(c[1]) || !inGrid(c)) return no('lake-bad');
      const k = `${c[0]},${c[1]}`;
      if (lakeOf.has(k)) return no('lake-bad');
      lakeOf.set(k, i);
      const z = [BigInt(heights[c[0]][c[1]]), 1n];
      if (!gt(level, z)) return no('lake-bad');
      held = add(held, sub(level, z));
    }
    if (held[1] !== 1n || held[0] !== BigInt(L.stock)) return no('lake-bad');
    lakes.push({ id: i, cells: L.cells.length, level: str(level), stock: L.stock, at_rim: L.at_rim, level_r: level });
  }
  // every lake is one body of water (round 3, finding 5): its cells connect through each other under eight neighbours,
  // the part true whether the router read four or eight; four-connectedness joins the neighbour-mode law below.
  const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]], N8 = N4.concat([[1, 1], [1, -1], [-1, 1], [-1, -1]]);
  const connected = (i, dirs) => {
    const mine = settled.lakes[i].cells.map((c) => `${c[0]},${c[1]}`);
    const seen = new Set([mine[0]]), stack = [mine[0]];
    while (stack.length) {
      const [r, c] = stack.pop().split(',').map(Number);
      for (const [dr, dc] of dirs) {
        const k = `${r + dr},${c + dc}`;
        if (!seen.has(k) && lakeOf.get(k) === i) { seen.add(k); stack.push(k); }
      }
    }
    return mine.every((k) => seen.has(k));
  };
  for (const L of lakes) if (!connected(L.id, N8)) return no('lake-split');
  // every lake is at rest (finding 1): off the grid's edge (the edge drains), no lower dry neighbour (the water would
  // run there), no other lake beside it (touching water is one lake). Orthogonal neighbours only: they are neighbours
  // whether the router ran with four or eight.
  for (const [k, i] of lakeOf) {
    const [r, c] = k.split(',').map(Number);
    if (r === 0 || c === 0 || r === R - 1 || c === C - 1) return no('lake-not-at-rest');
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nk = `${r + dr},${c + dc}`;
      if (lakeOf.has(nk)) { if (lakeOf.get(nk) !== i) return no('lake-not-at-rest'); continue; }
      if (gt(lakes[i].level_r, [BigInt(heights[r + dr][c + dc]), 1n])) return no('lake-not-at-rest');
    }
  }
  // every lake's at_rim is what the ground says (round 2, finding 5): true needs a dry cell beside the lake, among its
  // eight neighbours, whose ground is exactly the level; false forbids such a cell among its four. (The router reads
  // four or eight neighbours; the law is the part true under both.)
  for (const L of lakes) {
    let four = false, eight = false;
    for (const [k, i] of lakeOf) {
      if (i !== L.id) continue;
      const [r, c] = k.split(',').map(Number);
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const rr = r + dr, cc = c + dc;
        if (rr < 0 || cc < 0 || rr >= R || cc >= C || lakeOf.has(`${rr},${cc}`)) continue;
        const z = [BigInt(heights[rr][cc]), 1n];
        if (!gt(L.level_r, z) && !gt(z, L.level_r)) { eight = true; if (dr === 0 || dc === 0) four = true; }
      }
    }
    if ((L.at_rim && !eight) || (!L.at_rim && four)) return no('rim-disagrees');
    L.four = four; L.eight = eight;
  }
  // one neighbour mode for the whole answer (round 3, finding 6): four survives only if every lake's rim flag is what
  // four neighbours say and every lake is four-connected; eight only if every flag is what eight say. None left: refused.
  let mode4 = true, mode8 = true;
  for (const L of lakes) {
    if (L.at_rim !== L.four || !connected(L.id, N4)) mode4 = false;
    if (L.at_rim !== L.eight) mode8 = false;
  }
  if (!mode4 && !mode8) return no('neighbours-disagree');
  // every depth agrees with its lake; dry cells are "0"
  for (let r = 0; r < R; r++) {
    for (let c = 0; c < C; c++) {
      const k = `${r},${c}`, d = settled.depth[r][c];
      if (lakeOf.has(k)) {
        const want = str(sub(lakes[lakeOf.get(k)].level_r, [BigInt(heights[r][c]), 1n]));
        if (d !== want) return no('depth-disagrees');
      } else if (d !== '0') return no('depth-disagrees');
    }
  }
  // the passing water: whole, never negative, none on standing water
  for (let r = 0; r < R; r++) {
    for (let c = 0; c < C; c++) {
      const q = settled.passing[r][c];
      if (!isNat(q) || (q > 0 && lakeOf.has(`${r},${c}`))) return no('passing-bad');
    }
  }
  const heldN = lakes.reduce((s, L) => s + BigInt(L.stock), 0n);
  if (heldN > SAFE) return no('sum-past-exact');
  const held = Number(heldN);
  if (BigInt(settled.water_in) !== heldN + BigInt(settled.out)) return no('water-not-conserved');
  // the router's own balance: what filled less what spilled is what is held; what ran off the lot is what went out
  if (fill - spillAll !== heldN || gone !== BigInt(settled.out)) return no('trace-unbalanced');
  // no cell spends water before it has any (round 3, finding 4): each cell needs at least its deepest running deficit
  // at the start, and those needs together cannot pass the water that fell. Exact, on BigInt; no passing grid needed.
  {
    const bal = new Map(), need = new Map();
    const debit = (k, q) => { const b = (bal.get(k) || 0n) - q; bal.set(k, b); if (-b > (need.get(k) || 0n)) need.set(k, -b); };
    const credit = (k, q) => bal.set(k, (bal.get(k) || 0n) + q);
    for (const t of trace) {
      const q = BigInt(t.amount);
      if (t.flow === 'route' || t.flow === 'pond-fill' || t.flow === 'runoff-out') debit(cellName(t.from).join(','), q);
      if (t.flow === 'route' || t.flow === 'spill') credit(cellName(t.to).join(','), q);
    }
    let needAll = 0n;
    for (const v of need.values()) needAll += v;
    if (needAll > BigInt(settled.water_in)) return no('trace-unfunded');
  }
  // and hollow by hollow (finding 2): with no merges, each lake holds exactly what the pits inside it netted and a pit
  // under no lake netted nothing. A merged hollow is named for its region's lowest-ordered cell, which the answer does
  // not tie to a lake, so with merges each pit's net must only be non-negative.
  const net = new Map();
  for (const [k, P] of pits) net.set(k, P.filled - [...P.spilled.values()].reduce((a, b) => a + b, 0n));
  // no pit ever holds less than nothing: not at the end, not at any tick (round 2, findings 2 and 4)
  if (spentEarly) return no('pit-unbalanced');      // a final net below zero is a running total below zero at its last tick
  if (settled.merges.length === 0) {
    const acc = new Map();
    for (const [k, v] of net) {
      if (lakeOf.has(k)) acc.set(lakeOf.get(k), (acc.get(lakeOf.get(k)) || 0n) + v);
      else if (v !== 0n) return no('pit-unbalanced');
    }
    for (const L of lakes) if ((acc.get(L.id) || 0n) !== BigInt(L.stock)) return no('pit-unbalanced');
  } else {
    // with merges (round 3, finding 3): a pit's water can only have gone to a lake it reaches through ground at or below
    // the highest level of any lake (a superset of every merge region, so a real answer is never refused for it). In
    // each connected group of pits and lakes, the pits' nets must sum to the lakes' stocks: a necessary condition for an
    // allocation of nets to stocks, so an isolated lake that received nothing, or a basin given another's water, fails.
    let top = null;
    for (const L of lakes) if (top === null || gt(L.level_r, top)) top = L.level_r;
    const group = new Map();                 // cell -> region id, over cells at or below top (eight neighbours)
    let g = 0;
    for (let r = 0; r < R && top !== null; r++) {
      for (let c = 0; c < C; c++) {
        const k0 = `${r},${c}`;
        if (group.has(k0) || gt([BigInt(heights[r][c]), 1n], top)) continue;
        group.set(k0, g); const st = [[r, c]];
        while (st.length) {
          const [a, b] = st.pop();
          for (const [dr, dc] of N8) {
            const rr = a + dr, cc = b + dc, k = `${rr},${cc}`;
            if (rr < 0 || cc < 0 || rr >= R || cc >= C || group.has(k) || gt([BigInt(heights[rr][cc]), 1n], top)) continue;
            group.set(k, g); st.push([rr, cc]);
          }
        }
        g++;
      }
    }
    const sum = new Map();                   // region -> pits' nets less lakes' stocks
    const bump = (id, v) => sum.set(id, (sum.get(id) || 0n) + v);
    for (const [k, v] of net) {
      if (!group.has(k)) { if (v !== 0n) return no('pit-unbalanced'); continue; }
      bump(group.get(k), v);
    }
    for (const L of lakes) {
      const c0 = settled.lakes[L.id].cells[0];
      bump(group.get(`${c0[0]},${c0[1]}`), -BigInt(L.stock));
    }
    for (const v of sum.values()) if (v !== 0n) return no('pit-unbalanced');
  }
  // a merge joins hollows whose water meets (round 2, finding 3): some pit of each record lies under a lake, and all
  // its pits connect through cells (eight neighbours) whose ground is at or below the highest of their lakes' levels.
  for (const cells of merged) {
    let top = null;
    for (const x of cells) {
      const k = `${x[0]},${x[1]}`;
      if (lakeOf.has(k)) { const lv = lakes[lakeOf.get(k)].level_r; if (top === null || gt(lv, top)) top = lv; }
    }
    if (top === null) return no('merge-impossible');
    // every member at or below the bound, the first one too (round 3, finding 2): record order cannot excuse a member
    if (cells.some((x) => gt([BigInt(heights[x[0]][x[1]]), 1n], top))) return no('merge-impossible');
    const seen = new Set([`${cells[0][0]},${cells[0][1]}`]), stack = [cells[0]];
    while (stack.length) {
      const [r, c] = stack.pop();
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const rr = r + dr, cc = c + dc, k = `${rr},${cc}`;
        if (rr < 0 || cc < 0 || rr >= R || cc >= C || seen.has(k)) continue;
        if (gt([BigInt(heights[rr][cc]), 1n], top)) continue;
        seen.add(k); stack.push([rr, cc]);
      }
    }
    if (cells.some((x) => !seen.has(`${x[0]},${x[1]}`))) return no('merge-impossible');
  }
  // a hollow spills only when it is full (round 2, finding 1): the cell it spills onto stands no higher than its water
  // (its lake's level, or the pit's own ground for a hollow that holds nothing at rest), and a lake that spilled is at
  // its rim.
  for (const t of trace) {
    if (t.flow !== 'spill') continue;
    const p = pitName(t.from), b = cellName(t.to), k = `${p[0]},${p[1]}`;
    const ref = lakeOf.has(k) ? lakes[lakeOf.get(k)].level_r : [BigInt(heights[p[0]][p[1]]), 1n];
    if (gt([BigInt(heights[b[0]][b[1]]), 1n], ref)) return no('spill-from-unfull');
    if (lakeOf.has(k) && !lakes[lakeOf.get(k)].at_rim) return no('spill-from-unfull');
  }
  // and full means full (round 3, finding 1): with no merges, a lake fed by one pit still holds its whole stock just
  // after each spill (its stock is the hollow's capacity at the rim); a spill below that spent water it never held.
  if (settled.merges.length === 0) {
    const pitsIn = new Map();
    for (const k of pits.keys()) if (lakeOf.has(k)) pitsIn.set(lakeOf.get(k), (pitsIn.get(lakeOf.get(k)) || 0) + 1);
    for (const [k, after] of spillsAt) {
      if (!lakeOf.has(k)) continue;
      const i = lakeOf.get(k);
      if (pitsIn.get(i) === 1 && after < BigInt(lakes[i].stock)) return no('spill-from-unfull');
    }
  }
  // the brook's fold, when given: one record per cell with passing water, each agreeing; forks split exactly
  const says = [];
  if (o.brook !== undefined) {
    const B = o.brook;
    if (!B || typeof B !== 'object' || B.look !== 'brook' || !Array.isArray(B.cells)) return no('brook-disagrees');
    const seen = new Set();
    for (const rec of B.cells) {
      if (!rec || !Array.isArray(rec.cell) || rec.cell.length !== 2) return no('brook-disagrees');
      const [r, c] = rec.cell;
      if (!isNat(r) || !isNat(c) || !inGrid(rec.cell)) return no('brook-disagrees');
      const k = `${r},${c}`;
      if (seen.has(k) || rec.passing !== settled.passing[r][c] || !(rec.passing > 0)) return no('brook-disagrees');
      seen.add(k);
      if (rec.fork !== undefined) {
        if (!Array.isArray(rec.fork) || rec.fork.length < 2 || typeof rec.say !== 'string' || !rec.say) {
          return no('brook-disagrees');
        }
        let s = 0;
        for (const f of rec.fork) {
          if (!f || typeof f.to !== 'string' || !isNat(f.units)) return no('brook-disagrees');
          s += f.units;
        }
        if (s !== rec.passing) return no('brook-disagrees');
        says.push({ cell: [r, c], say: rec.say });
      } else if (rec.say !== undefined) return no('brook-disagrees');
    }
    for (let r = 0; r < R; r++) {
      for (let c = 0; c < C; c++) {
        if (settled.passing[r][c] > 0 && !seen.has(`${r},${c}`)) return no('brook-disagrees');
      }
    }
  }
  // the layers
  const water = [];
  for (let r = 0; r < R; r++) {
    let row = '';
    for (let c = 0; c < C; c++) {
      if (lakeOf.has(`${r},${c}`)) row += '~';
      else { const q = settled.passing[r][c]; row += q > 0 ? String(tone(q, tones)) : '.'; }
    }
    water.push(row);
  }
  const byCell = (a, b) => (a[0] - b[0]) || (a[1] - b[1]);
  const portList = [...ports.entries()].map(([k, n]) => {
    const cell = cellName(k);
    const edge = cell[0] === 0 || cell[1] === 0 || cell[0] === R - 1 || cell[1] === C - 1;
    return { cell, side: edge ? 'edge' : 'outlet', amount: Number(n) };
  }).sort((a, b) => byCell(a.cell, b.cell));
  const pitList = [...pits.values()].sort((a, b) => byCell(a.pit, b.pit)).map((P) => {
    const k = `${P.pit[0]},${P.pit[1]}`;
    const spilled = [...P.spilled.entries()].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
      .map(([to, amount]) => ({ to, amount: Number(amount) }));
    return { pit: P.pit, lake: lakeOf.has(k) ? lakeOf.get(k) : null, filled: Number(P.filled), spilled };
  });
  says.sort((a, b) => byCell(a.cell, b.cell));
  return {
    ok: true,
    lens: {
      lens: 'inspect-lens', version: VERSION, rows: R, cols: C, tones,
      day: { water_in: settled.water_in, held, out: settled.out, ticks: settled.ticks, lakes: lakes.length },
      water,
      lakes: lakes.map(({ id, cells, level, stock, at_rim }) => ({ id, cells, level, stock, at_rim })),
      pits: pitList, ports: portList, says,
    },
  };
}
// diff(waterA, waterB) -> the cells where two water layers disagree, [[r, c], ...] (the lens/renderer agreement:
// both are folds of one trace, so any disagreement is a defect). Differently shaped layers disagree everywhere.
function diff(a, b) {
  const out = [];
  const R = Math.max(a.length, b.length);
  for (let r = 0; r < R; r++) {
    const x = a[r] || '', y = b[r] || '';
    const C = Math.max(x.length, y.length);
    for (let c = 0; c < C; c++) if (x[c] !== y[c]) out.push([r, c]);
  }
  return out;
}

// ---- the utilities verb (v1.4, S01.1436): served-net's answer for one lot, checked law by law, drawn per service ------
// The Plat's plan §3.4: "the inspect lens shows every network, every gap and every source, so a missing connection is
// always visible". The rule is served-net's; the lens reads its answer, refuses it at the first law it breaks, and
// otherwise draws it: every line cell with its network, lit or dark; every source, lit or loose; every building group,
// served or not and by which sources. Nine laws pin every field of the answer, so an answer that passes them all is
// served-net's own answer for the lot (D13).
const UTILITIES_VERSION = 'v1';
const UTILITIES_EDGE = 'inspect-lens\'s utilities verb reads served-net\'s answer for one lot into a layer per '
  + 'service and draws only what checks out; it does NOT decide what is served (served-net does), draw a line, site a '
  + 'source, suggest a fix, count anything wrong, or draw pixels.';
const ANSWER_KEYS = ['building_group', 'groups', 'line_network', 'networks', 'ok', 'side'];
const NET_KEYS = ['cells', 'first', 'groups', 'service', 'sources'];
const GROUP_KEYS = ['buildings', 'first', 'served'];
const SERVED_KEYS = SERVICES.slice().sort();
const whole = (v) => Number.isSafeInteger(v) && v >= 0;
function wholes(v, lo, hi) {   // a list of lo..hi whole numbers, or null
  const x = list(v, lo, hi);
  if (x === null) return null;
  for (const n of x) if (!whole(n)) return null;
  return x;
}
// law 1, utilities-shape: the answer is served-net's, read by descriptor (no getter of the caller's ever runs), its lists
// aligned to the lot's own. Every value is copied once; the laws below read only the copy.
function readAnswer(a, lot) {
  const r = record(a, ANSWER_KEYS);
  if (r === null || r.ok !== true || r.side !== lot.side) return null;
  const lineNet = wholes(r.line_network, lot.lines.length, lot.lines.length);
  const bGroup = wholes(r.building_group, lot.buildings.length, lot.buildings.length);
  const NW = list(r.networks, 0, lot.lines.length), GR = list(r.groups, 0, lot.buildings.length);
  if (lineNet === null || bGroup === null || NW === null || GR === null) return null;
  const nets = [], groups = [];
  for (const x of NW) {
    const n = record(x, NET_KEYS);
    if (n === null || typeof n.service !== 'string' || !SERVICES.includes(n.service) || !whole(n.cells)) return null;
    const first = wholes(n.first, 2, 2), sources = wholes(n.sources, 0, lot.sources.length);
    const gs = wholes(n.groups, 0, lot.buildings.length);
    if (first === null || sources === null || gs === null) return null;
    nets.push({ s: SERVICES.indexOf(n.service), first, cells: n.cells, sources, groups: gs });
  }
  for (const x of GR) {
    const g = record(x, GROUP_KEYS);
    if (g === null) return null;
    const ids = list(g.buildings, 1, lot.buildings.length), first = wholes(g.first, 2, 2);
    const sv = record(g.served, SERVED_KEYS);
    if (ids === null || first === null || sv === null || ids.some((id) => typeof id !== 'string')) return null;
    const served = [];
    for (const s of SERVICES) { const by = wholes(sv[s], 0, lot.sources.length); if (by === null) return null; served.push(by); }
    groups.push({ buildings: ids, first, served });
  }
  return { lineNet, bGroup, nets, groups };
}
const sameList = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const cellLess = (a, b) => a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]);

// utilities(lot, answer) -> {ok: true, utilities: {...}} or {ok: false, reason, at}. Never mutates its arguments.
function utilities(lot, answer) {
  const L = readLot(lot);
  if (!L.ok) return L;                                   // the lot: served-net's own reading, its reason and place
  const A = readAnswer(answer, L);
  if (A === null) return lotNo('utilities-shape');
  const { side, lines, sources, buildings, owner } = L;
  const { lineNet, bGroup, nets, groups } = A;
  const cellOf = (k) => { const r = Math.floor(k / side); return [r, k - r * side]; };
  const around = (k) => {   // the cell and its four neighbours, on the lot
    const r = Math.floor(k / side), c = k - r * side, out = [k];
    if (r > 0) out.push(k - side);
    if (r < side - 1) out.push(k + side);
    if (c > 0) out.push(k - 1);
    if (c < side - 1) out.push(k + 1);
    return out;
  };
  // law 2, network-of-line: each line names a network of its own service; each network's size and first cell are its
  // lines' own; the list runs service by service, then by first cell
  const count = new Array(nets.length).fill(0), low = new Array(nets.length).fill(null), oneLine = new Array(nets.length);
  for (let i = 0; i < lines.length; i++) {
    const n = lineNet[i];
    if (n >= nets.length || nets[n].s !== lines[i][2]) return lotNo('network-of-line');
    const cell = [lines[i][0], lines[i][1]];
    if (count[n]++ === 0) oneLine[n] = i;
    if (low[n] === null || cellLess(cell, low[n])) low[n] = cell;
  }
  for (let n = 0; n < nets.length; n++) {
    const N = nets[n];
    if (count[n] === 0 || N.cells !== count[n] || !sameList(N.first, low[n])) return lotNo('network-of-line');
    if (n && !(nets[n - 1].s < N.s || (nets[n - 1].s === N.s && cellLess(nets[n - 1].first, N.first)))) {
      return lotNo('network-of-line');
    }
  }
  // law 3: a network is one whole four-connected component of its service's lines — touching lines share it
  // (network-split), and each network's lines reach each other through its own lines (network-joined)
  const at = [];
  for (let s = 0; s < SERVICES.length; s++) at.push(new Map());
  for (let i = 0; i < lines.length; i++) at[lines[i][2]].set(lines[i][0] * side + lines[i][1], i);
  for (let i = 0; i < lines.length; i++) {
    const [r, c, s] = lines[i], k = r * side + c;
    const e = c < side - 1 ? at[s].get(k + 1) : undefined, so = r < side - 1 ? at[s].get(k + side) : undefined;
    if ((e !== undefined && lineNet[e] !== lineNet[i]) || (so !== undefined && lineNet[so] !== lineNet[i])) {
      return lotNo('network-split');
    }
  }
  const lineSeen = new Uint8Array(lines.length);
  for (let n = 0; n < nets.length; n++) {
    let reached = 1; const stack = [oneLine[n]]; lineSeen[oneLine[n]] = 1;
    while (stack.length) {
      const i = stack.pop(), s = lines[i][2], k = lines[i][0] * side + lines[i][1];
      for (const q of around(k)) {
        const j = at[s].get(q);
        if (j !== undefined && !lineSeen[j] && lineNet[j] === n) { lineSeen[j] = 1; reached++; stack.push(j); }
      }
    }
    if (reached !== count[n]) return lotNo('network-joined');
  }
  // law 4, group-of-building: each building names a group; each group's members and first cell are its buildings' own;
  // the list runs by first cell
  const members = groups.map(() => []);
  for (let b = 0; b < buildings.length; b++) {
    if (bGroup[b] >= groups.length) return lotNo('group-of-building');
    members[bGroup[b]].push(b);
  }
  for (let g = 0; g < groups.length; g++) {
    if (!members[g].length) return lotNo('group-of-building');
    let first = Infinity;
    for (const b of members[g]) for (const k of buildings[b].cells) if (k < first) first = k;
    const ids = members[g].map((b) => buildings[b].id).sort();
    if (!sameList(groups[g].buildings, ids) || !sameList(groups[g].first, cellOf(first))) return lotNo('group-of-building');
    if (g && !cellLess(groups[g - 1].first, groups[g].first)) return lotNo('group-of-building');
  }
  // law 5: a group is one whole attached row — buildings sharing a cell edge share it (group-split), and each group's
  // buildings reach each other through shared edges (group-joined)
  for (let b = 0; b < buildings.length; b++) {
    for (const k of buildings[b].cells) {
      for (const q of around(k)) { const o = owner.get(q); if (o !== undefined && bGroup[o] !== bGroup[b]) return lotNo('group-split'); }
    }
  }
  const bSeen = new Uint8Array(buildings.length);
  for (let g = 0; g < groups.length; g++) {
    let reached = 1; const stack = [members[g][0]]; bSeen[members[g][0]] = 1;
    while (stack.length) {
      const b = stack.pop();
      for (const k of buildings[b].cells) {
        for (const q of around(k)) {
          const o = owner.get(q);
          if (o !== undefined && !bSeen[o]) { bSeen[o] = 1; reached++; stack.push(o); }
        }
      }
    }
    if (reached !== members[g].length) return lotNo('group-joined');
  }
  // law 6, touch-disagrees: a network's sources and groups are exactly those on or beside its cells (served-net D2)
  const srcAt = [];
  for (let s = 0; s < SERVICES.length; s++) srcAt.push(new Map());
  for (let j = 0; j < sources.length; j++) srcAt[sources[j][2]].set(sources[j][0] * side + sources[j][1], j);
  const touchS = nets.map(() => new Set()), touchG = nets.map(() => new Set());
  for (let i = 0; i < lines.length; i++) {
    const n = lineNet[i], s = lines[i][2];
    for (const q of around(lines[i][0] * side + lines[i][1])) {
      const j = srcAt[s].get(q); if (j !== undefined) touchS[n].add(j);
      const o = owner.get(q); if (o !== undefined) touchG[n].add(bGroup[o]);
    }
  }
  const sorted = (set) => [...set].sort((a, b) => a - b);
  for (let n = 0; n < nets.length; n++) {
    if (!sameList(nets[n].sources, sorted(touchS[n])) || !sameList(nets[n].groups, sorted(touchG[n]))) {
      return lotNo('touch-disagrees');
    }
  }
  // law 7, served-disagrees: a group's list for a service is every source of every network of that service it touches,
  // plus a source standing on its footprint (served-net D5, D7), sorted
  const want = groups.map(() => SERVICES.map(() => new Set()));
  for (const N of nets) for (const g of N.groups) for (const j of N.sources) want[g][N.s].add(j);
  for (let j = 0; j < sources.length; j++) {
    const o = owner.get(sources[j][0] * side + sources[j][1]);
    if (o !== undefined) want[bGroup[o]][sources[j][2]].add(j);
  }
  for (let g = 0; g < groups.length; g++) {
    for (let s = 0; s < SERVICES.length; s++) if (!sameList(groups[g].served[s], sorted(want[g][s]))) return lotNo('served-disagrees');
  }
  // the layers: one per service, in the house order
  const lit = new Set();
  for (const N of nets) for (const j of N.sources) lit.add(j);
  for (let j = 0; j < sources.length; j++) if (owner.has(sources[j][0] * side + sources[j][1])) lit.add(j);
  const services = {};
  for (let s = 0; s < SERVICES.length; s++) {
    const layer = { lines: [], networks: [], sources: [], groups: [] };
    for (let i = 0; i < lines.length; i++) {
      if (lines[i][2] === s) layer.lines.push({ line: i, cell: [lines[i][0], lines[i][1]], network: lineNet[i], lit: nets[lineNet[i]].sources.length > 0 });
    }
    for (let n = 0; n < nets.length; n++) {
      if (nets[n].s === s) layer.networks.push({ network: n, first: nets[n].first, cells: nets[n].cells, lit: nets[n].sources.length > 0 });
    }
    for (let j = 0; j < sources.length; j++) {
      if (sources[j][2] === s) layer.sources.push({ source: j, cell: [sources[j][0], sources[j][1]], kind: sources[j][3], state: lit.has(j) ? 'lit' : 'loose' });
    }
    for (let g = 0; g < groups.length; g++) {
      layer.groups.push({ group: g, buildings: groups[g].buildings, first: groups[g].first, served: groups[g].served[s].length > 0, by: groups[g].served[s] });
    }
    services[SERVICES[s]] = layer;
  }
  return { ok: true, utilities: { lens: 'inspect-lens', verb: 'utilities', version: UTILITIES_VERSION, side, services } };
}
// umap(lot, answer, service) -> {ok: true, map: [row, ...]} or a refusal: one service's layer as text on a closed
// alphabet — '.' nothing, '=' a lit line, '-' a dark line, 'B' a served building, 'b' an unserved one, '*' a lit source,
// 'o' a loose one; where two stand on one cell, a source shows over a building and a building over a line.
function umap(lot, answer, service) {
  if (!SERVICES.includes(service)) return lotNo('service-unknown');
  const u = utilities(lot, answer);
  if (!u.ok) return u;
  const L = readLot(lot), side = L.side, layer = u.utilities.services[service];
  const grid = [];
  for (let r = 0; r < side; r++) grid.push(new Array(side).fill('.'));
  for (const x of layer.lines) grid[x.cell[0]][x.cell[1]] = x.lit ? '=' : '-';
  const gid = (readAnswer(answer, L)).bGroup;
  for (let b = 0; b < L.buildings.length; b++) {
    const ch = layer.groups[gid[b]].served ? 'B' : 'b';
    for (const k of L.buildings[b].cells) { const r = Math.floor(k / side); grid[r][k - r * side] = ch; }
  }
  for (const x of layer.sources) grid[x.cell[0]][x.cell[1]] = x.state === 'lit' ? '*' : 'o';
  return { ok: true, map: grid.map((row) => row.join('')) };
}

// ---- the siting verb (v1.5, S01.1613): utility-sources' answer for one lot, checked law by law, drawn ------------------
// The Plat's plan §3.4: "the inspect lens shows every network, every gap and every source". Siting is utility-sources';
// the lens reads its answer, refuses it at the first law it breaks, and otherwise draws every source with its verdict
// and every finding with the cells of the targets that break it. The lens holds no table: it checks every finding
// against the thresholds the answer states, so a breach it draws is real at that threshold, none is missing, the
// nearest gap is the least, and every can't-tell reason is there exactly when the lot gives it (D16). Which rule a
// threshold came from is the table's, and the lens says so (its honest ceiling).
const SITING_VERSION = 'v1';
const SITING_EDGE = 'inspect-lens\'s siting verb reads utility-sources\' answer for one lot and draws only what checks '
  + 'out; it does NOT site a source (utility-sources does), read a pack\'s rules, suggest a fix, count anything wrong, or '
  + 'draw pixels.';
const SIT_ANSWER_KEYS = ['law_read', 'ok', 'side', 'sources'];
const SIT_SOURCE_KEYS = ['at', 'findings', 'kind', 'service', 'verdict'];
const SIT_FINDING_KEYS = ['by', 'nearest', 'need', 'rule', 'shape', 'target', 'verdict', 'why'];
const SIT_SIDES = ['r-min', 'c-min', 'r-max', 'c-max'];
const SIT_WHYS = ['fact', 'ground', 'heights', 'no-water', 'opening', 'past-line'];
const SIT_WORK_MAX = 16777216;   // 2^24 target cells measured over one answer's distance findings (D17)
const sitNo = (reason) => lotNo(reason);
// law 1, siting-shape: the answer is utility-sources', read by descriptor, one entry per lot source in its order
function readSitingAnswer(a, L) {
  const r = record(a, SIT_ANSWER_KEYS);
  if (r === null || r.ok !== true || r.side !== L.side || typeof r.law_read !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(r.law_read)) return null;
  const S = list(r.sources, L.sources.length, L.sources.length);
  if (S === null) return null;
  const out = [];
  for (let j = 0; j < S.length; j++) {
    const x = record(S[j], SIT_SOURCE_KEYS), src = L.sources[j];
    if (x === null) return null;
    const at = wholes(x.at, 2, 2);
    if (at === null || at[0] !== src[0] || at[1] !== src[1] || x.service !== SERVICES[src[2]] || x.kind !== src[3]) return null;
    if (!['pass', 'fail', 'cant-tell', 'unread'].includes(x.verdict)) return null;
    const F = list(x.findings, 0, src[3] === 'tie' ? 0 : 256);
    if (F === null) return null;
    const findings = [], rules = new Set();
    for (const y of F) {
      const f = record(y, SIT_FINDING_KEYS);
      if (f === null || typeof f.rule !== 'string' || !SITING_ID.test(f.rule) || rules.has(f.rule)) return null;
      rules.add(f.rule);
      if (!SITING_SHAPES.includes(f.shape) || !['pass', 'fail', 'cant-tell'].includes(f.verdict)) return null;
      const dist = f.shape === 'distance';
      if (dist ? !SITING_TARGETS.includes(f.target) : f.target !== null) return null;
      let need = null;
      if (dist) { need = wholes(f.need, 2, 2); if (need === null || need[0] > need[1]) return null; } else if (f.need !== null) return null;
      if (f.nearest !== null && !whole(f.nearest)) return null;
      const sideNames = f.target === 'lot-line';
      const by = list(f.by, 0, sideNames ? 4 : 4194304);
      if (by === null) return null;
      for (let i = 0; i < by.length; i++) {
        const ok = sideNames ? SIT_SIDES.includes(by[i]) && (i === 0 || SIT_SIDES.indexOf(by[i - 1]) < SIT_SIDES.indexOf(by[i]))
          : whole(by[i]) && (i === 0 || by[i - 1] < by[i]);
        if (!ok) return null;
      }
      const why = list(f.why, 0, SIT_WHYS.length);
      if (why === null || !why.every((w, i) => SIT_WHYS.includes(w) && (i === 0 || why[i - 1] < w))) return null;
      findings.push({ rule: f.rule, shape: f.shape, target: f.target, verdict: f.verdict, need, nearest: f.nearest, by, why });
    }
    out.push({ at, kind: x.kind, verdict: x.verdict, findings });
  }
  return { law_read: r.law_read, sources: out };
}
// siting(lot, answer) -> {ok: true, siting: {...}} or {ok: false, reason, at}. Never mutates its arguments.
function siting(lot, answer) {
  const L = readLot(lot);
  if (!L.ok) return L;                                   // the lot: served-net's own reading, its reason and place
  const A = readSitingAnswer(answer, L);
  if (A === null) return sitNo('siting-shape');
  const { side, lines, sources, buildings } = L;
  // law 2, verdict-disagrees: a finding breaks exactly when it names a target, can't tell exactly when it names none and
  // gives a reason; a source is unread exactly when it has no finding, else breaks, can't tell or holds by its findings
  for (const s of A.sources) {
    for (const f of s.findings) {
      if (f.verdict !== (f.by.length ? 'fail' : (f.why.length ? 'cant-tell' : 'pass'))) return sitNo('verdict-disagrees');
    }
    const v = !s.findings.length ? 'unread' : s.findings.some((f) => f.verdict === 'fail') ? 'fail'
      : (s.findings.some((f) => f.verdict === 'cant-tell') ? 'cant-tell' : 'pass');
    if (s.verdict !== v) return sitNo('verdict-disagrees');
  }
  // law 3, shape-disagrees: a cone or a radius can't tell for heights, a ground rule for ground, and names nothing
  for (const s of A.sources) for (const f of s.findings) {
    if (f.shape === 'distance') continue;
    const w = f.shape === 'ground' ? 'ground' : 'heights';
    if (f.by.length || f.nearest !== null || f.why.length !== 1 || f.why[0] !== w) return sitNo('shape-disagrees');
  }
  // the on-lot instances of a target, each [id, cells as [r, c]]; the work they cost is bounded before any is measured
  const cellsOf = (k) => { const r = Math.floor(k / side); return [r, k - r * side]; };
  const instances = (t, self) => {
    if (t === 'building' || t === 'opening') return buildings.map((b, i) => [i, b.cells.map(cellsOf)]);
    if (t.startsWith('line-')) { const sv = SERVICES.indexOf(t.slice(5)); const o = []; lines.forEach((x, i) => { if (x[2] === sv) o.push([i, [[x[0], x[1]]]]); }); return o; }
    if (SITING_KINDS.includes(t)) { const o = []; sources.forEach((x, i) => { if (x[3] === t && i !== self) o.push([i, [[x[0], x[1]]]]); }); return o; }
    return [];   // lot-line is the sides; a public well and the water bodies are never on a utility lot
  };
  const count = new Map();
  let work = 0;
  for (let j = 0; j < A.sources.length; j++) for (const f of A.sources[j].findings) {
    if (f.shape !== 'distance' || f.target === 'lot-line') continue;
    const key = f.target + (SITING_KINDS.includes(f.target) ? '' : '');
    if (!count.has(key)) count.set(key, instances(f.target, -1).reduce((n, x) => n + x[1].length, 0));
    work += count.get(key);
    if (work > SIT_WORK_MAX) return sitNo('siting-work-bound');   // kills: IL-sit-bound
  }
  const g = (a, b) => { const d = a > b ? a - b : b - a; return d > 0 ? d - 1 : 0; };
  // laws 4 to 7, finding by finding: each named target real (breach-false), none missing (breach-missing), every reason
  // the lot gives and no other (why-disagrees), the least gap the one stated (nearest-disagrees)
  const measured = [];
  for (let j = 0; j < A.sources.length; j++) {
    const [r, c] = A.sources[j].at, edge = Math.min(r, c, side - 1 - r, side - 1 - c);
    const fs = [];
    for (const f of A.sources[j].findings) {
      if (f.shape !== 'distance') { fs.push({ f, marks: [] }); continue; }
      const [lo, hi] = f.need, t = f.target;
      let inst;
      if (t === 'lot-line') inst = [r, c, side - 1 - r, side - 1 - c].map((x, i) => [SIT_SIDES[i], null, x * x]);
      else inst = instances(t, SITING_KINDS.includes(t) && t === A.sources[j].kind ? j : -1).map(([id, cells]) => {
        let m = Infinity;
        for (const [rr, cc] of cells) { const gy = g(rr, r), gx = g(cc, c), q = gy * gy + gx * gx; if (q < m) m = q; }
        return [id, cells, m];
      });
      const byId = new Map(inst.map((x) => [x[0], x]));
      for (const id of f.by) {
        const x = byId.get(id);
        if (t === 'opening' || x === undefined || !(x[2] < lo)) return sitNo('breach-false');   // kills: IL-sit-false
      }
      const named = new Set(f.by);
      for (const x of inst) if (t !== 'opening' && x[2] < lo && !named.has(x[0])) return sitNo('breach-missing');   // kills: IL-sit-missing
      const want = new Set();
      if (t !== 'lot-line' && edge * edge < hi) want.add('past-line');
      if (t === 'water-body-major' || t === 'water-body-minor') want.add('no-water');
      for (const x of inst) {
        if (t === 'opening') { if (x[2] < hi) want.add('opening'); } else if (x[2] >= lo && x[2] < hi) want.add('fact');
      }
      const w = [...want].sort();
      if (w.length !== f.why.length || !w.every((x, i) => x === f.why[i])) return sitNo('why-disagrees');   // kills: IL-sit-why
      const least = inst.length ? Math.min(...inst.map((x) => x[2])) : null;
      if (f.nearest !== least) return sitNo('nearest-disagrees');   // kills: IL-sit-nearest
      const marks = [];
      if (t !== 'lot-line') for (const id of f.by) for (const cell of byId.get(id)[1]) marks.push(cell);
      marks.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      fs.push({ f, marks });
    }
    measured.push(fs);
  }
  const out = A.sources.map((s, j) => ({ source: j, cell: s.at, kind: s.kind, verdict: s.verdict,
    findings: measured[j].map(({ f, marks }) => ({ rule: f.rule, shape: f.shape, target: f.target, verdict: f.verdict, why: f.why, marks })) }));
  return { ok: true, siting: { lens: 'inspect-lens', verb: 'siting', version: SITING_VERSION, side, law_read: A.law_read, sources: out } };
}
// smap(lot, answer) -> {ok: true, map: [row, ...]} or a refusal: the siting as text on a closed alphabet — '.' nothing,
// '-' a line, 'b' a building, '!' a cell of a target some rule's breach names, and a source by its verdict: 'X' breaks,
// '?' can't tell, 'o' holds, 'u' unread; a source that breaks or can't tell shows over a target, a target over a source
// that holds or is unread (the well too near the field is what the player must see), and over a building or a line.
function smap(lot, answer) {
  const u = siting(lot, answer);
  if (!u.ok) return u;
  const L = readLot(lot), side = L.side, grid = [];
  for (let r = 0; r < side; r++) grid.push(new Array(side).fill('.'));
  for (const x of L.lines) grid[x[0]][x[1]] = '-';
  for (const b of L.buildings) for (const k of b.cells) { const r = Math.floor(k / side); grid[r][k - r * side] = 'b'; }
  for (const s of u.siting.sources) for (const f of s.findings) for (const [r, c] of f.marks) grid[r][c] = '!';
  const CH = { fail: 'X', 'cant-tell': '?', pass: 'o', unread: 'u' };
  for (const s of u.siting.sources) {
    const [r, c] = s.cell;
    if (grid[r][c] !== '!' || s.verdict === 'fail' || s.verdict === 'cant-tell') grid[r][c] = CH[s.verdict];   // kills: IL-sit-smap
  }
  return { ok: true, map: grid.map((row) => row.join('')) };
}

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

const api = { lens, diff, canonical, parseRat, tone, VERSION, EDGE, DEFAULT_TONES, utilities, umap, UTILITIES_VERSION, UTILITIES_EDGE, SERVICES,
  siting, smap, SITING_VERSION, SITING_EDGE };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['inspect-lens'] = api; }

// ---- CLI ---------------------------------------------------------------------------------------------------------
if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) {
  const HELP = [
    'inspect-lens ' + VERSION,
    '  node inspect-lens.js lens CASE.json [--hash]   the layers as canonical JSON (--hash: its sha256)',
    '  node inspect-lens.js map CASE.json             the water layer as text: . dry, 1-9 passing tone, ~ standing',
    '  CASE.json: {"heights": [[...]], "settled": <flow-route trace answer>, "brook": {...}?, "tones": [1, ...]?}',
    '  node inspect-lens.js utilities CASE.json [--hash]  served-net\'s answer drawn per service as canonical JSON',
    '  node inspect-lens.js umap CASE.json SERVICE        one service as text: = lit line, - dark line, B served,',
    '                                                     b unserved, * lit source, o loose source, . nothing',
    '  utilities CASE.json: {"lot": <served-net lot>, "answer": <served-net answer>}; SERVICE: ' + SERVICES.join(', '),
    '  node inspect-lens.js siting CASE.json [--hash]     utility-sources\' answer drawn as canonical JSON',
    '  node inspect-lens.js smap CASE.json                the siting as text: X breaks, ? can\'t tell, o holds,',
    '                                                     u unread, ! a breaching target, b building, - line, . nothing',
    '  siting CASE.json: {"lot": <the lot>, "answer": <utility-sources answer>}',
    '  exit 0 ok · 3 refused (one JSON line on stderr: {"ok": false, "reason": ...}) · 2 usage',
    '  ' + EDGE,
    '  ' + UTILITIES_EDGE,
    '  ' + SITING_EDGE,
  ].join('\n');
  const argv = process.argv.slice(2);
  const cmd = argv[0];
  if (!cmd || cmd === '--help' || cmd === '-h') {
    process.stdout.write(HELP + '\n');
    process.exitCode = cmd ? 0 : 2;
  } else if (((cmd === 'lens' || cmd === 'map' || cmd === 'utilities' || cmd === 'siting' || cmd === 'smap') && argv[1])
    || (cmd === 'umap' && argv[1] && SERVICES.includes(argv[2]))) {
    let kase, parsed = true;
    try { kase = JSON.parse(require('fs').readFileSync(argv[1], 'utf8')); } catch (e) { parsed = false; }
    // a parsed root that is not an object (null, false, 0, "", a list) is refused, never a silent exit 0 (finding 7)
    const bad = !parsed ? 'case-unreadable' : (!kase || typeof kase !== 'object' || Array.isArray(kase)) ? 'case-not-object' : null;
    if (bad) { process.stderr.write(JSON.stringify(no(bad)) + '\n'); process.exitCode = 3; }
    else {
      // one path for every verb: the water verbs read a lot-day, the utilities verbs a lot and served-net's answer
      const res = cmd === 'utilities' ? utilities(kase.lot, kase.answer)
        : cmd === 'umap' ? umap(kase.lot, kase.answer, argv[2])
          : cmd === 'siting' ? siting(kase.lot, kase.answer)
            : cmd === 'smap' ? smap(kase.lot, kase.answer)
          : lens(kase.heights, kase.settled, { tones: kase.tones, brook: kase.brook });
      if (!res.ok) { process.stderr.write(JSON.stringify(res) + '\n'); process.exitCode = 3; }
      else if (cmd === 'map') { process.stdout.write(res.lens.water.join('\n') + '\n'); }
      else if (cmd === 'umap' || cmd === 'smap') { process.stdout.write(res.map.join('\n') + '\n'); }
      else {
        const text = canonical(cmd === 'lens' ? res.lens : cmd === 'siting' ? res.siting : res.utilities);
        if (argv.includes('--hash')) {
          process.stdout.write(require('crypto').createHash('sha256').update(text).digest('hex') + '\n');
        } else process.stdout.write(text + '\n');
      }
    }
  } else {
    process.stderr.write(HELP + '\n');
    process.exitCode = 2;
  }
}
})();
