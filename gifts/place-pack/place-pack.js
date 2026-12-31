#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// place-pack — a place's land-use rules as bounded data, checked before they load, then run against a lot with findings.
//
// A place pack is data on a general engine: districts and the numbers each one sets (lot area, frontage, setback,
// height, non-vegetated cover), the sources those numbers were read from with the date each was last amended, the
// date the pack was read against the law, the board's variance switches, the latitude band, and the words the place
// uses; and (v1.3) optionally where a utility source may stand, a siting section that utility-sources reads; and (v1.4)
// optionally a runoff section: per kind of ground, the rational method's runoff coefficient and Kirpich's cover factor,
// each with its source, the cover table commission-predicates judges a commission's peak with; and (v1.6) optionally how
// deep the ground freezes there, the depth a foundation has to reach; and (v1.7) optionally which way the rock under it
// runs; and (v1.8) optionally when its trees leaf out, turn and drop, by species. The engine declares the wire every pack must speak: the facts a rule may depend on and the words a pack must
// supply. A pack loads only if it is bounded and complete for what it declares: every rule's rows cover every
// combination of the facts they name. Then `check` holds a lot to its district and states one finding per rule, with
// the numbers; a rule the pack did not read, or a fact the lot does not give, is "cant-tell", never a guess.
//
//   node place-pack.js load PACK.json              the pack as canonical JSON, or the first law it breaks
//   node place-pack.js check PACK.json CASE.json   CASE = {"district", "lot"}: the findings and the verdict
//   node place-pack.js capacity PACK.json CASE.json  CASE = {"district", "lot"}: lots by area, by frontage, which binds
//   node place-pack.js stamp PACK.json             the printed line: the pack's banner, the date read, each source
//   node place-pack.js --help
//
// place-pack loads a place's rules as data and checks a lot against its district's numbers; it does NOT decide a
// variance, draw a map, read an ordinance, know which district a lot is in, or claim to be the law.
//
// MIT License. No dependencies. No network, no clock, no randomness, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1.8';
const EDGE = 'place-pack loads a place\'s rules as data and checks a lot against its district\'s numbers; it does NOT '
  + 'decide a variance, draw a map, read an ordinance, know which district a lot is in, or claim to be the law.';

// ---- the wire: what every pack speaks (M-BASE-MEMBER-GAUGE: the base member's word, declared once) ---------------
const FACTS = {
  adjoins: ['coastal-or-free-river', 'other'],   // a shore lot's neighbour water, for the cover rule
  river: ['significant', 'other'],               // on a Significant River Segment (38 M.R.S.A. sec. 437), else not (v1.1)
  rp_allowed: ['yes', 'no'],                     // an object Resource Protection specifically allows (v1.1)
  shore: ['gpa', 'other'],                       // a GPA great pond (or a river flowing to one), else other water
  structure: ['principal', 'accessory', 'water-dependent', 'no-floor-area', 'boat-launch', 'school-municipal'],  // v1.1
  use: ['residential', 'nonresidential', 'recreation'],
  water: ['tidal', 'nontidal'],
};
const FACT_KEYS = Object.keys(FACTS).sort();
// rule -> [the lot measure it reads, how it compares]: 'min' passes at or above, 'max' at or below
// setback_ft is the principal setback: from the normal high-water line in a shoreland district, from the front lot
// line inland; side_ft and rear_ft are the side and rear lot lines (v1.1, read 1 finding 5).
const RULES = [
  ['lot_area_sqft', 'min'],
  ['frontage_ft', 'min'],
  ['setback_ft', 'min'],
  ['side_ft', 'min'],
  ['rear_ft', 'min'],
  ['height_ft', 'max'],
  ['cover_pct', 'max'],
];
const RULE_KEYS = RULES.map((r) => r[0]);
const RULE_MAX = { lot_area_sqft: 10000000000, frontage_ft: 100000, setback_ft: 100000, side_ft: 100000, rear_ft: 100000,
  height_ft: 10000, cover_pct: 100 };
const WORD_KEYS = ['banner', 'board', 'cant-tell', 'conforms', 'cover', 'district', 'fails', 'frontage', 'height',
  'lot-area', 'setback', 'variance'];
const PACK_KEYS = ['board', 'districts', 'latitude_band', 'law_read', 'pack', 'sources', 'version', 'words'];
const DISTRICT_KEYS = ['frontage_on', 'kind', 'name', 'rules', 'source'];
const SOURCE_KEYS = ['amended', 'cite'];
const BOARD_KEYS = ['general_share', 'practical_difficulty', 'undue_hardship'];
const LOT_KEYS = ['area_sqft', 'cover_pct', 'facts', 'frontage_ft', 'height_ft', 'rear_ft', 'setback_ft', 'side_ft'];
const LOT_MEASURE = { lot_area_sqft: 'area_sqft', frontage_ft: 'frontage_ft', setback_ft: 'setback_ft', side_ft: 'side_ft',
  rear_ft: 'rear_ft', height_ft: 'height_ft', cover_pct: 'cover_pct' };
const ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
const TEXT = /^[\x20-\x7e]{1,200}$/;
const UNREAD = 'unread';

function no(law, at) { return { ok: false, law, at: at || '' }; }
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
const isNat = (v) => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
// exact key sets, element by element (v1.1, read 1 finding 9: a joined string let 'a,b' pass for two keys)
// every own string key, a hidden or symbol one too (v1.2, caller-reader)
const keysAre = (o, ks) => { const k = keys(o); return k !== null && k.length === ks.length && k.every((x, i) => x === ks[i]); };
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

// a real calendar date, YYYY-MM-DD, years 1600-9999
function isDate(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const y = +s.slice(0, 4), m = +s.slice(5, 7), d = +s.slice(8, 10);
  if (y < 1600 || m < 1 || m > 12 || d < 1) return false;
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
  return d <= days;
}

// "n/d" with 0 < n <= d, both positive integers, lowest terms not required
function readShare(s) {
  if (typeof s !== 'string') return null;
  const m = /^([1-9]\d{0,8})\/([1-9]\d{0,8})$/.exec(s);
  if (!m) return null;
  const n = +m[1], d = +m[2];
  return n <= d ? [n, d] : null;
}

// ---- canonical JSON (keys sorted at every depth, no spaces), read without running the caller's code: the house's plain-canonical, stamped ----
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

// every combination of the named facts' values, keys in sorted order
function combos(names) {
  let out = [{}];
  for (const k of names) {
    const next = [];
    for (const c of out) for (const v of FACTS[k]) next.push(Object.assign({}, c, { [k]: v }));
    out = next;
  }
  return out;
}
const matches = (when, facts) => Object.keys(when).every((k) => facts[k] === when[k]);
function firstRow(rows, facts) {
  for (const r of rows) if (matches(r.when, facts)) return r;
  return null;
}

// one rule's rows: each {when: {fact: value}, value: natural | null | "unread"}, and total over the facts they name.
// Read once, by descriptor, in the shape phase (v1.2, caller-reader): each row is kept as its when's [fact, value] pairs
// and its value; a getter in a when or at the value is no value and fails the phase that judges it (row-when-bad,
// row-value-bad), so the laws keep their order and their paths; later phases never read the caller's rows again.
const matchPairs = (pairs, facts) => pairs.every(([k, v]) => facts[k] === v);
function checkRule(R, rule, at) {
  // laws by phase (v1.1, read 1 finding 8): every row's shape, then every condition, then every value, then totality
  const n = isList(R) === true ? own(R, 'length') : ABSENT;
  if (!Number.isSafeInteger(n) || n < 1 || n > 64) return no('rule-rows-bad', at);
  const rows = [];
  for (let i = 0; i < n; i++) {
    const r = own(R, String(i));
    const w = isObj(r) ? own(r, 'when') : ABSENT;
    const wk = isObj(w) ? keys(w) : null;
    if (!isObj(r) || !keysAre(r, ['value', 'when']) || !isObj(w) || wk === null) return no('rule-rows-bad', at + '[' + i + ']');
    rows.push({ pairs: wk.map((k) => [k, own(w, k)]), value: own(r, 'value') });
  }
  const named = new Set();
  for (let i = 0; i < rows.length; i++) {
    for (const [k, v] of rows[i].pairs) {
      if (!has(FACTS, k) || !FACTS[k].includes(v)) return no('row-when-bad', at + '[' + i + '].when.' + k);
      named.add(k);
    }
  }
  for (let i = 0; i < rows.length; i++) {
    const v = rows[i].value;
    if (!(v === null || v === UNREAD || (isNat(v) && v <= RULE_MAX[rule]))) return no('row-value-bad', at + '[' + i + '].value');
  }
  for (const c of combos([...named].sort())) {
    if (!rows.some((r) => matchPairs(r.pairs, c))) return no('rule-incomplete', at + ' ' + canonical(c));
  }
  return null;
}

// v1.4: the optional runoff section, {covers, read, sources}: covers is 1..64 kinds of ground, each named [a-z0-9-] of 1
// to 32 characters and exactly {c, c_source, k, k_source} (v1.5: or exactly those and {cn_cover, cn_group, cn_source},
// the curve number's TR-55 row slug [a-z0-9-] 1..32 and soil group A-D, judged after c and k, cn_source with the others): c the runoff coefficient in hundredths (0..100), k Kirpich's
// cover factor in tenths (1..100), each naming a source of this section; read a real date; sources 1..16 ids, each
// exactly {cite, read} with a printable cite and a real date no later than the section's. Judged in that order, after
// every other law. -> null, or [law, at] with at a dotted path inside the section.
const RUNOFF_KEYS = ['covers', 'read', 'sources'];
const RUNOFF_COVER_KEYS = ['c', 'c_source', 'k', 'k_source'];
const RUNOFF_COVER_CN_KEYS = ['c', 'c_source', 'cn_cover', 'cn_group', 'cn_source', 'k', 'k_source'];   // v1.5
const CN_GROUPS = ['A', 'B', 'C', 'D'];
const RUNOFF_SOURCE_KEYS = ['cite', 'read'];
const COVER_NAME = /^[a-z0-9-]{1,32}$/;
function readRunoff(R) {
  if (!isObj(R) || !keysAre(R, RUNOFF_KEYS)) return ['runoff-bad', ''];
  const read = own(R, 'read');
  if (!isDate(read)) return ['runoff-read-bad', 'read'];
  const S = own(R, 'sources');
  const sk = isObj(S) ? keys(S) : null;
  if (sk === null || sk.length < 1 || sk.length > 16) return ['runoff-sources-bad', 'sources'];
  for (const sid of sk) {
    const src = own(S, sid), at = 'sources.' + sid;
    const cite = isObj(src) ? own(src, 'cite') : ABSENT, sr = isObj(src) ? own(src, 'read') : ABSENT;
    if (!ID.test(sid) || !isObj(src) || !keysAre(src, RUNOFF_SOURCE_KEYS) || typeof cite !== 'string' || !TEXT.test(cite)
      || !isDate(sr)) return ['runoff-source-bad', at];
  }
  for (const sid of sk) if (own(own(S, sid), 'read') > read) return ['runoff-source-after-read', 'sources.' + sid];
  const C = own(R, 'covers');
  const ck = isObj(C) ? keys(C) : null;
  if (ck === null || ck.length < 1 || ck.length > 64) return ['runoff-covers-bad', 'covers'];
  for (const name of ck) {
    const v = own(C, name), at = 'covers.' + name;
    const curve = isObj(v) && keysAre(v, RUNOFF_COVER_CN_KEYS);
    if (!COVER_NAME.test(name) || !isObj(v) || !(curve || keysAre(v, RUNOFF_COVER_KEYS))) return ['runoff-cover-bad', at];
    const c = own(v, 'c'), k = own(v, 'k');
    if (!isNat(c) || c > 100) return ['runoff-c-bad', at + '.c'];
    if (!isNat(k) || k < 1 || k > 100) return ['runoff-k-bad', at + '.k'];
    if (curve) {
      const cc = own(v, 'cn_cover'), cg = own(v, 'cn_group');
      if (typeof cc !== 'string' || !COVER_NAME.test(cc)) return ['runoff-cn-cover-bad', at + '.cn_cover'];
      if (typeof cg !== 'string' || !CN_GROUPS.includes(cg)) return ['runoff-cn-group-bad', at + '.cn_group'];
    }
    for (const f of curve ? ['c_source', 'k_source', 'cn_source'] : ['c_source', 'k_source']) {
      const sid = own(v, f);
      if (typeof sid !== 'string' || !sk.includes(sid)) return ['runoff-source-unknown', at + '.' + f];
    }
  }
  return null;
}

// runoffCovers(pack) -> the cover table a commission carries, {kind: {c, k}}, from a pack load() accepted; null when
// the pack carries no runoff section
function runoffCovers(pack) {
  if (!isObj(pack) || !isObj(own(pack, 'runoff'))) return null;
  const C = own(own(pack, 'runoff'), 'covers'), out = {};
  for (const name of keys(C)) out[name] = { c: own(own(C, name), 'c'), k: own(own(C, name), 'k') };
  return out;
}

// curveCovers(pack) -> v1.5: the curve number's row for each kind that names one, {kind: {cover, group}} (cover a
// TR-55 row slug the curve-number gift reads, group the hydrologic soil group A-D), from a pack load() accepted; {}
// when the section carries no curve rows; null when the pack carries no runoff section
function curveCovers(pack) {
  if (!isObj(pack) || !isObj(own(pack, 'runoff'))) return null;
  const C = own(own(pack, 'runoff'), 'covers'), out = {};
  for (const name of keys(C)) {
    const v = own(C, name);
    if (own(v, 'cn_cover') !== ABSENT) out[name] = { cover: own(v, 'cn_cover'), group: own(v, 'cn_group') };
  }
  return out;
}

// v1.6: the optional frost section, {basis, cite, depth_in, read}: how deep the ground freezes here, the depth a footing
// has to reach. basis 'posted' (a building department's own entry, the column each one fills in on IRC Table R301.2) or
// 'stated' (a person's word, until the entry is read); cite printable, 1..200 characters; depth_in whole inches 0..240
// (departments post 42 and 48 as often as 60, and 42 inches is no whole number of feet; 0 is ground that never freezes);
// read a real date. A closed record judged in that order, after every other law. -> null, or [law, at].
const FROST_KEYS = ['basis', 'cite', 'depth_in', 'read'];
const FROST_BASES = ['posted', 'stated'];
const FROST_MAX_IN = 240;
function readFrost(F) {
  if (!isObj(F) || !keysAre(F, FROST_KEYS)) return ['frost-bad', ''];
  const basis = own(F, 'basis'), cite = own(F, 'cite'), depth = own(F, 'depth_in');
  if (typeof basis !== 'string' || !FROST_BASES.includes(basis)) return ['frost-basis-bad', 'basis'];
  if (typeof cite !== 'string' || !TEXT.test(cite)) return ['frost-cite-bad', 'cite'];
  if (!isNat(depth) || depth > FROST_MAX_IN) return ['frost-depth-bad', 'depth_in'];
  if (!isDate(own(F, 'read'))) return ['frost-read-bad', 'read'];
  return null;
}

// frostDepth(pack) -> the frost section {basis, cite, depth_in, read} of a pack load() accepted, or null when the pack
// carries none: the depth is unread, and the caller says so rather than building to a number nobody gave
function frostDepth(pack) {
  if (!isObj(pack) || !isObj(own(pack, 'frost'))) return null;
  const F = own(pack, 'frost');
  return { basis: own(F, 'basis'), cite: own(F, 'cite'), depth_in: own(F, 'depth_in'), read: own(F, 'read') };
}

// v1.7: the optional rock section, {basis, cite, dip, read, strike, toward}: which way the layers of the rock under this
// place run. basis 'published' (a map or a paper) or 'stated' (a person's word); cite printable, 1..200 characters; dip
// whole degrees 0 (flat) to 90 (upright); read a real date; strike whole degrees 0..179 east of north; toward the side the
// layers fall, one of eight compass words, and the one nearest square to the strike on either side (layers fall across
// their strike: |((bearing - strike) mod 180) - 90| <= 22.5). A closed record judged in that order, after every other law.
// -> null, or [law, at].
const ROCK_KEYS = ['basis', 'cite', 'dip', 'read', 'strike', 'toward'];
const ROCK_BASES = ['published', 'stated'];
const COMPASS = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'];
function readRock(K) {
  if (!isObj(K) || !keysAre(K, ROCK_KEYS)) return ['rock-bad', ''];
  const basis = own(K, 'basis'), cite = own(K, 'cite'), dip = own(K, 'dip'), strike = own(K, 'strike'), toward = own(K, 'toward');
  if (typeof basis !== 'string' || !ROCK_BASES.includes(basis)) return ['rock-basis-bad', 'basis'];
  if (typeof cite !== 'string' || !TEXT.test(cite)) return ['rock-cite-bad', 'cite'];
  if (!isNat(dip) || dip > 90) return ['rock-dip-bad', 'dip'];
  if (!isDate(own(K, 'read'))) return ['rock-read-bad', 'read'];
  if (!isNat(strike) || strike > 179) return ['rock-strike-bad', 'strike'];
  const at = typeof toward === 'string' ? COMPASS.indexOf(toward) : -1;
  if (at < 0 || 2 * Math.abs((at * 45 - strike + 360) % 180 - 90) > 45) return ['rock-toward-bad', 'toward'];
  return null;
}

// rockGrain(pack) -> the rock section of a pack load() accepted, or null when the pack carries none: nobody has read which
// way this place's rock runs, and the caller draws it with no grain rather than inventing one
function rockGrain(pack) {
  if (!isObj(pack) || !isObj(own(pack, 'rock'))) return null;
  const K = own(pack, 'rock'), out = {};
  for (const k of ROCK_KEYS) out[k] = own(K, k);
  return out;
}

// v1.8: the optional trees section, {cite, read, species}: when the trees that drop their leaves do what they do here. cite
// printable, 1..200 characters; read a real date; species 1..64 ids, each exactly {fallen, grown, name, open, turned}: name
// printable, 1..80 characters, and four stages of its year (half the buds open, the leaves three quarters grown, half the
// leaves turned, half of them down), each exactly {day, swing, years}: day the mean day of the year in tenths, 10..3660;
// swing how far the years stray from it, in tenths of a day, 0..1000; years how many were watched, 1..1000. Going round
// the year from the buds opening the four come in that order, no two on one day (so a place south of the equator, whose
// leaves fall after New Year, reads too). A closed record judged in that order, after every other law. -> null, or [law, at].
const TREES_KEYS = ['cite', 'read', 'species'];
const TREE_STAGES = ['open', 'grown', 'turned', 'fallen'];
const TREE_KEYS = ['fallen', 'grown', 'name', 'open', 'turned'];
const STAGE_KEYS = ['day', 'swing', 'years'];
const YEAR_TENTHS = 3650;
function readTrees(Y) {
  if (!isObj(Y) || !keysAre(Y, TREES_KEYS)) return ['trees-bad', ''];
  const cite = own(Y, 'cite'), S = own(Y, 'species');
  if (typeof cite !== 'string' || !TEXT.test(cite)) return ['trees-cite-bad', 'cite'];
  if (!isDate(own(Y, 'read'))) return ['trees-read-bad', 'read'];
  const sk = isObj(S) ? keys(S) : null;
  if (sk === null || sk.length < 1 || sk.length > 64) return ['trees-species-bad', 'species'];
  for (const id of sk) {
    const one = own(S, id), at = 'species.' + id, days = [];
    if (!ID.test(id) || !isObj(one) || !keysAre(one, TREE_KEYS)) return ['trees-one-bad', at];
    const name = own(one, 'name');
    if (typeof name !== 'string' || !TEXT.test(name) || name.length > 80) return ['trees-name-bad', at + '.name'];
    for (const k of TREE_STAGES) {
      const g = own(one, k);
      if (!isObj(g) || !keysAre(g, STAGE_KEYS)) return ['trees-stage-bad', at + '.' + k];
      const day = own(g, 'day'), swing = own(g, 'swing'), years = own(g, 'years');
      if (!isNat(day) || day < 10 || day > 3660) return ['trees-day-bad', at + '.' + k + '.day'];
      if (!isNat(swing) || swing > 1000) return ['trees-swing-bad', at + '.' + k + '.swing'];
      if (!isNat(years) || years < 1 || years > 1000) return ['trees-years-bad', at + '.' + k + '.years'];
      days.push(day);
    }
    const past = days.map((d) => (d - days[0] + YEAR_TENTHS) % YEAR_TENTHS);
    if (!(past[0] < past[1] && past[1] < past[2] && past[2] < past[3])) return ['trees-order-bad', at];
  }
  return null;
}

// treeDates(pack) -> the trees section {cite, read, species} of a pack load() accepted, or null when the pack carries none:
// nobody has read when this place's trees turn, and the caller says so rather than choosing a date
function treeDates(pack) {
  return isObj(pack) && isObj(own(pack, 'trees')) ? JSON.parse(canonical(own(pack, 'trees'))) : null;
}

// load(pack) -> {ok: true, pack, text} or {ok: false, law, at}: the first law broken, walking in a fixed order. Every
// value is read once, by descriptor, at its own law (v1.2): a getter is no value and fails that law with that law's
// path; a pack is closed at every level, so by the end every value in it has been judged plain and the copy it hands
// back is folded from those values by the plain-canonical block, never by the caller's own methods.
function load(pack) {
  if (!isObj(pack)) return no('pack-not-object');
  // v1.3: a pack may carry a siting section, read by the house's place-siting block (utility-sources D5)
  const pk = keys(pack), withSiting = pk !== null && pk.includes('siting');
  const withRunoff = pk !== null && pk.includes('runoff');    // v1.4
  const withFrost = pk !== null && pk.includes('frost');      // v1.6
  const withRock = pk !== null && pk.includes('rock');        // v1.7
  const withTrees = pk !== null && pk.includes('trees');      // v1.8
  if (!keysAre(pack, PACK_KEYS.concat(withSiting ? ['siting'] : [], withRunoff ? ['runoff'] : [], withFrost ? ['frost'] : [], withRock ? ['rock'] : [], withTrees ? ['trees'] : []).sort())) return no('pack-keys');
  const id = own(pack, 'pack');
  if (typeof id !== 'string' || !ID.test(id)) return no('pack-id-bad', 'pack');
  const version = own(pack, 'version');
  if (!isNat(version) || version < 1 || version > 9999) return no('version-bad', 'version');
  const lawRead = own(pack, 'law_read');
  if (!isDate(lawRead)) return no('law-read-bad', 'law_read');
  const lb = list(own(pack, 'latitude_band'), 2, 2);
  if (lb === null || !lb.every((x) => Number.isSafeInteger(x) && x >= -9000 && x <= 9000)
    || lb[0] >= lb[1]) return no('latitude-bad', 'latitude_band');
  const S = own(pack, 'sources');
  const sk = isObj(S) ? keys(S) : null;
  if (sk === null || sk.length < 1) return no('sources-bad', 'sources');
  const sources = new Map();
  for (const sid of sk) {
    const s = own(S, sid), at = 'sources.' + sid;
    const cite = isObj(s) ? own(s, 'cite') : ABSENT, amended = isObj(s) ? own(s, 'amended') : ABSENT;
    if (!ID.test(sid) || !isObj(s) || !keysAre(s, SOURCE_KEYS) || typeof cite !== 'string' || !TEXT.test(cite)
      || !isDate(amended)) return no('source-bad', at);
    sources.set(sid, amended);
  }
  for (const sid of sk) {      // every source's shape before any date comparison (v1.1)
    if (sources.get(sid) > lawRead) return no('source-after-read', 'sources.' + sid);
  }
  const DS = own(pack, 'districts');
  const dk = isObj(DS) ? keys(DS) : null;
  if (dk === null || dk.length < 1) return no('districts-bad', 'districts');
  for (const did of dk) {
    const d = own(DS, did), at = 'districts.' + did;
    if (!ID.test(did)) return no('district-id-bad', at);
    if (!isObj(d) || !keysAre(d, DISTRICT_KEYS)) return no('district-keys', at);
    const name = own(d, 'name'), kind = own(d, 'kind'), frontageOn = own(d, 'frontage_on'), source = own(d, 'source');
    if (typeof name !== 'string' || !TEXT.test(name) || name.length > 80) return no('district-name-bad', at + '.name');
    if (kind !== 'shoreland' && kind !== 'inland') return no('district-kind-bad', at + '.kind');
    if (frontageOn !== 'shore' && frontageOn !== 'road') return no('frontage-on-bad', at + '.frontage_on');
    if (typeof source !== 'string' || !sources.has(source)) return no('district-source-unknown', at + '.source');
    const rules = own(d, 'rules');
    if (!isObj(rules) || !keysAre(rules, RULE_KEYS.slice().sort())) return no('rules-keys', at + '.rules');
    for (const rule of RULE_KEYS) {
      const bad = checkRule(own(rules, rule), rule, at + '.rules.' + rule);
      if (bad) return bad;
    }
  }
  const b = own(pack, 'board');
  if (!isObj(b) || !keysAre(b, BOARD_KEYS) || canonical(own(b, 'undue_hardship')) !== '["A","B","C","D"]'
    || typeof own(b, 'practical_difficulty') !== 'boolean') return no('board-bad', 'board');
  if (!readShare(own(b, 'general_share'))) return no('share-bad', 'board.general_share');
  const W = own(pack, 'words');
  const wk = isObj(W) ? keys(W) : null;
  if (wk === null) return no('words-bad', 'words');
  for (const k of WORD_KEYS) if (!has(W, k)) return no('words-incomplete', 'words.' + k);
  for (const k of wk) if (!WORD_KEYS.includes(k)) return no('words-unknown', 'words.' + k);
  for (const k of wk) {          // every unknown word before any bad one (v1.1)
    const w = own(W, k);
    if (typeof w !== 'string' || !TEXT.test(w)) return no('word-bad', 'words.' + k);
  }
  if (withSiting) {   // judged last, by the one reading utility-sources stamps too
    const st = readSiting(own(pack, 'siting'));
    if (!st.ok) return no(st.reason, 'siting' + (st.at ? '.' + st.at : ''));
  }
  if (withRunoff) {   // v1.4, judged after the siting section
    const bad = readRunoff(own(pack, 'runoff'));
    if (bad) return no(bad[0], 'runoff' + (bad[1] ? '.' + bad[1] : ''));
  }
  if (withFrost) {   // v1.6, judged after the runoff section
    const bad = readFrost(own(pack, 'frost'));
    if (bad) return no(bad[0], 'frost' + (bad[1] ? '.' + bad[1] : ''));
  }
  if (withRock) {   // v1.7, judged after the frost section
    const bad = readRock(own(pack, 'rock'));
    if (bad) return no(bad[0], 'rock' + (bad[1] ? '.' + bad[1] : ''));
  }
  if (withTrees) {   // v1.8, judged after the rock section
    const bad = readTrees(own(pack, 'trees'));
    if (bad) return no(bad[0], 'trees' + (bad[1] ? '.' + bad[1] : ''));
  }
  const text = canonical(pack);
  if (text === null) return no('pack-keys');   // only a Proxy that answers differently on a second read reaches here
  return { ok: true, pack: JSON.parse(text), text };
}

// the value a rule sets for these facts: {decided: true, value} or {decided: false, needs: [facts]} when the lot's
// missing facts would change it. Exact: every completion of the missing facts is tried in first-match order.
function ruleValue(rows, facts) {
  const named = [...new Set(rows.flatMap((r) => Object.keys(r.when)))].sort();
  const missing = named.filter((k) => !has(facts, k));
  const seen = new Set();
  let value;
  for (const c of combos(missing)) {
    const r = firstRow(rows, Object.assign({}, facts, c));
    value = r.value;
    seen.add(canonical(r.value));
  }
  if (seen.size === 1) return { decided: true, value };
  // needs: only the missing facts that change the answer on their own (v1.1, read 1 finding 7): f is needed when two
  // completions that differ in f alone pick different values
  const needs = missing.filter((f) => combos(missing.filter((g) => g !== f)).some((c) => {
    const vals = new Set(FACTS[f].map((v) => canonical(firstRow(rows, Object.assign({}, facts, c, { [f]: v })).value)));
    return vals.size > 1;
  }));
  return { decided: false, needs };
}

// the lot read once, by descriptor (v1.2): a refusal word, or {facts, m} as a snapshot the findings are built from
function readLot(lot) {
  if (!isObj(lot)) return 'lot-not-object';
  const lk = keys(lot);
  if (lk === null || !lk.every((k) => LOT_KEYS.includes(k)) || !has(lot, 'facts')) return 'lot-keys';
  const m = {};
  for (const k of ['area_sqft', 'frontage_ft', 'setback_ft', 'side_ft', 'rear_ft', 'height_ft', 'cover_pct']) {
    if (!has(lot, k)) continue;
    const v = own(lot, k);
    if (!(isNat(v) && v <= 10000000000)) return 'lot-number-bad';
    m[k] = v;
  }
  if (has(m, 'cover_pct') && m.cover_pct > 100) return 'lot-number-bad';
  const F = own(lot, 'facts');
  const fk = isObj(F) ? keys(F) : null;
  if (fk === null) return 'fact-bad';
  const facts = {};
  for (const k of fk) {
    const v = own(F, k);
    if (!has(FACTS, k) || !FACTS[k].includes(v)) return 'fact-bad';
    facts[k] = v;
  }
  return { facts, m };
}

function open(pack, district, lot) {
  const L = load(pack);
  if (!L.ok) return L;
  if (typeof district !== 'string' || !has(L.pack.districts, district)) return no('district-unknown', 'district');
  const lo = readLot(lot);
  if (typeof lo === 'string') return no(lo, 'lot');
  return { ok: true, P: L.pack, D: L.pack.districts[district], lot: lo };
}

// check(pack, district, lot) -> {ok: true, district, kind, findings, verdict} or {ok: false, law, at}
// A finding: {rule, need, have, verdict, by}. verdict per rule: pass · fail · none (the law sets no number) ·
// cant-tell (the pack did not read the rule, or the lot lacks a fact or measure the answer turns on).
function check(pack, district, lot) {
  const o = open(pack, district, lot);
  if (!o.ok) return o;
  const findings = [];
  for (const [rule, cmp] of RULES) {
    const rv = ruleValue(o.D.rules[rule], o.lot.facts);
    const haveKey = LOT_MEASURE[rule];
    const have = has(o.lot.m, haveKey) ? o.lot.m[haveKey] : null;
    const f = { rule, need: null, have, verdict: 'cant-tell', by: null };
    if (!rv.decided) { f.needs = rv.needs; findings.push(f); continue; }
    if (rv.value === UNREAD) { f.unread = true; findings.push(f); continue; }
    f.need = rv.value;
    if (rv.value === null) { f.verdict = 'none'; findings.push(f); continue; }
    if (have === null) { findings.push(f); continue; }
    f.by = have - rv.value;
    f.verdict = (cmp === 'min' ? have >= rv.value : have <= rv.value) ? 'pass' : 'fail';
    findings.push(f);
  }
  const vs = findings.map((f) => f.verdict);
  const verdict = vs.includes('fail') ? 'fails' : vs.includes('cant-tell') ? 'cant-tell' : 'conforms';
  return { ok: true, district, kind: o.D.kind, findings, verdict };
}

const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));

// capacity(pack, district, lot) -> how many lots of the district's minimum the lot's area and frontage hold, which of
// the two binds, and the district's critical depth (minimum area / minimum frontage, lowest terms): deeper than that,
// frontage runs out first (the zoning pack's Derived Insight, run as arithmetic).
function capacity(pack, district, lot) {
  const o = open(pack, district, lot);
  if (!o.ok) return o;
  const a = ruleValue(o.D.rules.lot_area_sqft, o.lot.facts);
  const f = ruleValue(o.D.rules.frontage_ft, o.lot.facts);
  const known = (r) => r.decided && r.value !== UNREAD;
  if (!known(a) || !known(f)) return { ok: true, district, verdict: 'cant-tell' };
  const byArea = a.value === null || a.value === 0 ? null : has(o.lot.m, 'area_sqft') ? Math.floor(o.lot.m.area_sqft / a.value) : undefined;
  const byFront = f.value === null || f.value === 0 ? null : has(o.lot.m, 'frontage_ft') ? Math.floor(o.lot.m.frontage_ft / f.value) : undefined;
  let depth = null;
  // a zero area minimum over a positive frontage is depth 0/1; a zero or absent frontage has no depth (v1.1, read 1 #11)
  if (a.value !== null && f.value) { const g = gcd(a.value, f.value); depth = (a.value / g) + '/' + (f.value / g); }
  if (byArea === undefined || byFront === undefined) return { ok: true, district, verdict: 'cant-tell', critical_depth_ft: depth };
  let lots, binds;
  if (byArea === null && byFront === null) { lots = null; binds = 'none'; }
  else if (byArea === null) { lots = byFront; binds = 'frontage'; }
  else if (byFront === null) { lots = byArea; binds = 'area'; }
  else { lots = Math.min(byArea, byFront); binds = byArea === byFront ? 'both' : byArea < byFront ? 'area' : 'frontage'; }
  return { ok: true, district, verdict: 'counted', by_area: byArea, by_frontage: byFront, lots, binds, critical_depth_ft: depth };
}

// stamp(pack) -> {ok: true, line}: the banner, the date the pack was read against the law, and each source with the
// date it was last amended, sources in id order. Every screen that shows the pack's rules shows this line.
function stamp(pack) {
  const L = load(pack);
  if (!L.ok) return L;
  const P = L.pack;
  const src = Object.keys(P.sources).sort().map((k) => P.sources[k].cite + ' (amended ' + P.sources[k].amended + ')');
  let line = P.words.banner + ' Read ' + P.law_read + ': ' + src.join('; ') + '.';
  if (P.siting) {   // v1.3: the siting reading, its date and its sources (Call 27: the date printed)
    const ss = Object.keys(P.siting.sources).sort().map((k) => P.siting.sources[k].cite + ' (amended ' + P.siting.sources[k].amended + ')');
    line += ' Siting read ' + P.siting.law_read + ': ' + ss.join('; ') + '.';
  }
  return { ok: true, line };
}

const api = { load, check, capacity, stamp, runoffCovers, curveCovers, frostDepth, rockGrain, treeDates, canonical, isDate, readShare, FACTS, RULE_KEYS, WORD_KEYS, VERSION, EDGE };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['place-pack'] = api; }

// ---- CLI ---------------------------------------------------------------------------------------------------------
function cli() {
  const HELP = [
    'place-pack ' + VERSION,
    '  node place-pack.js load PACK.json               the pack as canonical JSON, or the first law it breaks',
    '  node place-pack.js check PACK.json CASE.json    CASE {"district", "lot"}: one finding per rule, and the verdict',
    '  node place-pack.js capacity PACK.json CASE.json lots by area and by frontage, which binds, the critical depth',
    '  node place-pack.js stamp PACK.json              the printed line: banner, date read, each source and its amendment',
    '  facts: ' + FACT_KEYS.map((k) => k + '=' + FACTS[k].join('|')).join(' · '),
    '  exit 0 ok (a lot that fails is still a verdict) · 3 refused (one JSON line on stderr) · 2 usage',
    '  ' + EDGE,
  ].join('\n');
  const argv = process.argv.slice(2);
  const cmd = argv[0];
  if (!cmd || cmd === '--help' || cmd === '-h') { process.stdout.write(HELP + '\n'); process.exitCode = cmd ? 0 : 2; return; }
  const two = cmd === 'check' || cmd === 'capacity';
  if (!['load', 'check', 'capacity', 'stamp'].includes(cmd) || !argv[1] || (two && !argv[2])) {
    process.stderr.write(HELP + '\n'); process.exitCode = 2; return;
  }
  const fs = require('fs');
  const read = (p) => { try { return { v: JSON.parse(fs.readFileSync(p, 'utf8')) }; } catch (e) { return null; } };
  const refuse = (r) => { process.stderr.write(JSON.stringify(r) + '\n'); process.exitCode = 3; };
  const p = read(argv[1]);
  if (!p) return refuse(no('pack-unreadable'));
  let r;
  if (cmd === 'load') { r = load(p.v); if (r.ok) r = { ok: true, text: r.text }; }
  else if (cmd === 'stamp') r = stamp(p.v);
  else {
    // the pack is loaded and judged before the case file is opened (the lattice-lookup read 1 f3 class, swept S20.1336)
    const pl = load(p.v);
    if (!pl.ok) return refuse(pl);
    const c = read(argv[2]);
    if (!c) return refuse(no('case-unreadable'));
    if (!isObj(c.v) || !keysAre(c.v, ['district', 'lot'])) return refuse(no('case-bad'));
    r = (cmd === 'check' ? check : capacity)(p.v, c.v.district, c.v.lot);
  }
  if (!r.ok) return refuse(r);
  process.stdout.write((cmd === 'load' ? r.text : canonical(r)) + '\n');
  process.exitCode = 0;
}
if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) cli();
})();
