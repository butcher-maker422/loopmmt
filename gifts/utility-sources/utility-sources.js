#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// utility-sources — whether each utility source on a lot is sited by the rules, rule by rule: a well, a septic field,
// a generator, a dish, each held to a siting table a place pack supplies. Every rule is one of four shapes (the KP
// utilities-off-grid-systems, The Derived Insight): a distance between cell sets, a sky cone above a point, an
// obstacle radius, a property of the cell's own ground. A distance in feet is an exact integer test on the 1 m lattice
// (DERIVED-U1). Each finding holds, breaks (naming what breaks it) or can't tell (saying why: past the lot line, a fact
// the lot does not carry, an opening it does not place, heights, ground, water) — never a guess.
//
// The Plat's plan §3.4: "Sources carry siting rules from the active pack (a septic field's distance from a well and
// from water; a pack declares the numbers)." A source that breaks a rule is still a source: served-net still counts it.
//
//   node utility-sources.js site TABLE.json LOT.json   each source's siting, rule by rule
//   node utility-sources.js --help
//
// TABLE is a place pack's siting section ({law_read, sources, rules}); LOT is served-net's lot.
//
// utility-sources says whether each source on a lot is sited by a pack's rules and which targets break them; it does
// NOT decide what is served (served-net does), draw anything (the inspect lens does), place a source, read heights or
// water, or claim to be the law.
//
// MIT License. No dependencies. No network, no clock, no randomness, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1.1';
const EDGE = 'utility-sources says whether each source on a lot is sited by a pack\'s rules and which targets break '
  + 'them; it does NOT decide what is served (served-net does), draw anything (the inspect lens does), place a source, '
  + 'read heights or water, or claim to be the law.';
function no(reason, at) { return { ok: false, reason, at: at === undefined ? null : at }; }

// ---- reading the caller's values: the house's caller-reader, stamped from its one source -------------------------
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

// ---- the lot: the house's service-lot reading, stamped from its one source (served-net D11) ----------------------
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

// ---- the table: the house's place-siting reading, stamped from its one source (D5) ------------------------------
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

// ---- the exact setback (D1, DERIVED-U1) ------------------------------------------------------------------------
// need(ft): the least whole number of cells squared at or past ft feet: ceil((0.3048 ft)^2) = ceil(ft^2 * 9290304 / 10^8),
// in whole numbers (ft <= 2000, so ft^2 * 9290304 < 2^53 and the remainder is exact)
function need(ft) {
  const n = ft * ft * 9290304, rem = n % 100000000;
  return (n - rem) / 100000000 + (rem > 0 ? 1 : 0);   // kills: US-ceil
}
const gap = (a, b) => { const d = a > b ? a - b : b - a; return d > 0 ? d - 1 : 0; };   // cells strictly between, per axis
function isqrt(n) {   // the largest whole k with k * k <= n, for 0 <= n < 2^53
  let k = Math.floor(Math.sqrt(n));
  while (k * k > n) k--;
  while ((k + 1) * (k + 1) <= n) k++;
  return k;
}

// ---- a cell index: each row's cells sorted by column, each with the id it answers for --------------------------
function makeIndex(entries) {   // entries: [[r, c, id]]
  const byRow = new Map();
  for (const [r, c, id] of entries) { let a = byRow.get(r); if (!a) { a = []; byRow.set(r, a); } a.push([c, id]); }
  for (const a of byRow.values()) a.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  return { byRow, rows: [...byRow.keys()].sort((x, y) => x - y) };
}
function lowerBound(a, c) { let lo = 0, hi = a.length; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m][0] < c) lo = m + 1; else hi = m; } return lo; }
// every entry whose squared gap from (r, c) is under lim, as visit(id, g2); `self` is never visited
function within(ix, side, r, c, lim, self, visit) {
  if (lim <= 0) return;
  const R = isqrt(lim - 1) + 1;   // a row gap gy needs gy^2 < lim: gy <= isqrt(lim - 1), so |dr| <= that + 1
  for (let rr = Math.max(0, r - R); rr <= Math.min(side - 1, r + R); rr++) {
    const a = ix.byRow.get(rr);
    if (!a) continue;
    const gy = gap(rr, r), rest = lim - gy * gy;
    if (rest <= 0) continue;
    const K = isqrt(rest - 1) + 1;
    for (let i = lowerBound(a, c - K); i < a.length && a[i][0] <= c + K; i++) {
      if (a[i][1] === self) continue;
      const gx = gap(a[i][0], c), g2 = gx * gx + gy * gy;
      if (g2 < lim) visit(a[i][1], g2);   // kills: US-window
    }
  }
}
// the least squared gap from (r, c) to any entry but `self`, or null when there is none
function nearest(ix, r, c, self) {
  let best = null;
  for (const rr of ix.rows) {
    const gy = gap(rr, r), gy2 = gy * gy;
    if (best !== null && gy2 >= best) continue;
    const a = ix.byRow.get(rr), i = lowerBound(a, c);
    // the left neighbour can never be `self`: cells are unique in an index, so self sits at the lower bound itself
    if (i > 0) { const gx = gap(a[i - 1][0], c), g2 = gx * gx + gy2; if (best === null || g2 < best) best = g2; }
    for (let j = i; j < a.length; j++) { if (a[j][1] === self) continue; const gx = gap(a[j][0], c), g2 = gx * gx + gy2; if (best === null || g2 < best) best = g2; break; }
  }
  return best;
}

// ---- the answer -------------------------------------------------------------------------------------------------
const SIDES = Object.freeze(['r-min', 'c-min', 'r-max', 'c-max']);
const PAIR_MAX = 65536;   // source-and-distance-rule pairs measured in one call (D9)
// site(lot, siting) -> {ok, side, law_read, sources: [{at, service, kind, verdict, findings}]}, or a refusal: the table's
// first broken law (place-siting), then the lot's (service-lot), then the work bound.
function site(lot, siting) {
  const S = readSiting(siting);
  if (!S.ok) return S;
  const L = readLot(lot);
  if (!L.ok) return L;
  const { side, lines, sources, buildings } = L;
  const byKind = new Map();
  for (const rule of S.rules) { let a = byKind.get(rule.kind); if (!a) { a = []; byKind.set(rule.kind, a); } a.push(rule); }
  let pairs = 0;
  for (const s of sources) for (const rule of byKind.get(s[3]) || []) if (rule.shape === 'distance') pairs++;
  if (pairs > PAIR_MAX) return no('work-bound');   // kills: US-bound
  // the on-lot targets, each an index of cells and the caller's own ids (D7)
  const ixCache = new Map();
  const index = (target) => {
    if (ixCache.has(target)) return ixCache.get(target);
    const e = [];
    if (target === 'building' || target === 'opening') {
      buildings.forEach((b, i) => { for (const k of b.cells) { const r = Math.floor(k / side); e.push([r, k - r * side, i]); } });
    } else if (target.startsWith('line-')) {
      const s = SERVICES.indexOf(target.slice(5));
      lines.forEach((x, i) => { if (x[2] === s) e.push([x[0], x[1], i]); });
    } else if (SITING_KINDS.includes(target)) {
      sources.forEach((x, i) => { if (x[3] === target) e.push([x[0], x[1], i]); });
    }   // public-well and the water bodies: never on a utility lot (D3)
    const ix = makeIndex(e);
    ixCache.set(target, ix);
    return ix;
  };
  const out = sources.map((src, j) => {
    const [r, c, s, kind] = src;
    const rules = byKind.get(kind) || [];
    const head = { at: [r, c], service: SERVICES[s], kind };
    if (rules.length === 0) return Object.assign(head, { verdict: 'unread', findings: [] });   // kills: US-unread
    const edge = Math.min(r, c, side - 1 - r, side - 1 - c);   // the nearest off-lot cell is this many cells away (D4)
    const findings = rules.map((rule) => {
      const f = { rule: rule.id, shape: rule.shape, target: rule.target, verdict: 'pass', need: null, nearest: null, by: [], why: [] };
      if (rule.shape !== 'distance') { f.verdict = 'cant-tell'; f.why = [rule.shape === 'ground' ? 'ground' : 'heights']; return f; }   // kills: US-heights
      // every reading of the facts its rows name, first match first (D6): the least and the greatest threshold
      let combos = [{}];
      for (const fact of rule.facts) { const next = []; for (const x of combos) for (const v of SITING_FACTS[fact]) next.push(Object.assign({}, x, { [fact]: v })); combos = next; }
      const Ts = combos.map((x) => need(rule.rows.find((row) => Object.keys(row.when).every((k) => x[k] === row.when[k])).ft));
      const lo = Math.min(...Ts), hi = Math.max(...Ts);
      f.need = [lo, hi];
      const why = new Set(), by = [];
      const t = rule.target;
      if (t === 'lot-line') {
        const g = [r, c, side - 1 - r, side - 1 - c];
        f.nearest = Math.min(...g.map((x) => x * x));
        g.forEach((x, i) => { const g2 = x * x; if (g2 < lo) by.push(SIDES[i]); else if (g2 < hi) why.add('fact'); });   // kills: US-sides
      } else {
        if (edge * edge < hi) why.add('past-line');   // kills: US-past-line
        if (t === 'water-body-major' || t === 'water-body-minor') why.add('no-water');   // kills: US-no-water
        if (t !== 'public-well' && t !== 'water-body-major' && t !== 'water-body-minor') {
          const ix = index(t), self = t === kind ? j : -1;
          f.nearest = nearest(ix, r, c, self);
          const least = new Map();
          within(ix, side, r, c, hi, self, (id, g2) => { const m = least.get(id); if (m === undefined || g2 < m) least.set(id, g2); });
          for (const [id, g2] of least) {
            if (t === 'opening') why.add('opening');   // an opening is at least as far as its wall: never a breach (D4)
            else if (g2 < lo) by.push(id);
            else why.add('fact');
          }
          by.sort((x, y) => x - y);
        }
      }
      f.by = by;
      f.why = [...why].sort();
      f.verdict = by.length ? 'fail' : (f.why.length ? 'cant-tell' : 'pass');   // kills: US-finding
      return f;
    });
    const v = foldVerdicts(findings.map((x) => x.verdict));   // the verdict-fold block (rules.length >= 1 here); kills: US-verdict
    return Object.assign(head, { verdict: v, findings });
  });
  return { ok: true, side, law_read: S.law_read, sources: out };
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

// ---- writing the answer: the house's full-write, stamped from its one source ------------------------------------
// ---- the verdict words and their fold: the house's verdict-fold, stamped from its one source ----
/* >>> gift-block verdict-fold · a shared block, stamped verbatim from the house's block source; edit the source, never this copy >>> */
/* verdict-fold: the house's three verdict words for a predicate over a lot, and the one fold over them (the Plat's plan
   §3.1 item 7: "pass, fail or can't tell, computed, with reasons"). A finding is 'pass', 'fail' or 'cant-tell'; a set of
   findings folds as the strong-Kleene AND with fail as false: any fail fails, else any can't tell (or nothing judged at
   all) can't tell, else it passes. Can't tell never reads clean (P-079 Tri-State CANNOT-TELL), and an empty set is never
   a pass (P-080 Denominator or CANNOT-TELL). holds(have, op, need) applies one of five operators to two numbers; a
   tenant's own laws say which operators it admits. Pure, no state, no caller code. Joins: commission-predicates (where
   it was first written, S01.1808), rule-body (the board's decision, the same fold over its criteria). */
const VERDICTS = Object.freeze(['pass', 'fail', 'cant-tell']);
const CMP_OPS = Object.freeze(['<', '<=', '=', '>=', '>']);
function holds(have, op, need) {   // kills: fold-op (each operator its own comparison)
  return op === '<' ? have < need : op === '<=' ? have <= need : op === '=' ? have === need : op === '>=' ? have >= need : have > need;
}
function foldVerdicts(vs) {        // kills: fold-order (fail over can't tell over pass) · fold-empty (nothing judged can't tell)
  return vs.includes('fail') ? 'fail' : (vs.length === 0 || vs.includes('cant-tell')) ? 'cant-tell' : 'pass';
}
/* <<< gift-block verdict-fold <<< */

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

const api = { site, need, canonical, SITING_SHAPES, SITING_KINDS, SITING_TARGETS, SITING_FACTS, SERVICES, KINDS, VERSION, EDGE };
Object.freeze(api);
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['utility-sources'] = api; }

// ---- CLI ---------------------------------------------------------------------------------------------------------
function cli() {
  const HELP = [
    'utility-sources ' + VERSION + ' — whether each utility source on a lot is sited by the rules (MIT, zero dependencies)',
    '  node utility-sources.js site TABLE.json LOT.json   each source\'s siting, rule by rule',
    '  TABLE.json: a place pack\'s siting section {"law_read", "sources", "rules": [{"id", "kind", "shape", "target",',
    '              "source", "rows": [{"when", "ft" | "deg" | "ft" and "clear_ft" | "not"}]}]}',
    '  LOT.json:   {"v": 1, "side": N, "lines": [[r, c, service]], "sources": [[r, c, service, kind]],',
    '              "buildings": [[id, [[r, c], ...]]]} (served-net\'s lot)',
    '  shapes: ' + SITING_SHAPES.join(', ') + '; verdicts: pass, fail, cant-tell, unread',
    '  exit 0 answered · 3 refused (one JSON line on stderr) · 2 usage',
    '  ' + EDGE,
  ].join('\n');
  const argv = process.argv.slice(2);
  if (!argv[0] || argv[0] === '--help' || argv[0] === '-h') {
    if (argv[0]) fullWrite(HELP + '\n', 1, 'utility-sources'); else process.stderr.write(HELP + '\n');
    process.exitCode = argv[0] ? 0 : 2; return;
  }
  if (argv[0] !== 'site' || argv.length !== 3) { process.stderr.write(HELP + '\n'); process.exitCode = 2; return; }
  const read = (p) => { try { return { v: JSON.parse(require('fs').readFileSync(p, 'utf8')) }; } catch (e) { return null; } };
  const table = read(argv[1]), lot = read(argv[2]);
  const r = table === null ? no('unreadable', 'table') : (lot === null ? no('unreadable', 'lot') : site(lot.v, table.v));
  if (!r.ok) { process.stderr.write(JSON.stringify(r) + '\n'); process.exitCode = 3; return; }
  process.exitCode = 0;
  fullWrite(canonical(r) + '\n', 1, 'utility-sources');
}
if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) cli();
})();
