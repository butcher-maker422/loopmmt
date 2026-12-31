#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// rule-body — a board's decision on an application: the door it came in by is a list of criteria, each judged pass,
// fail or can't tell against a reading of the lot and its district, with its numbers and every reason it could not
// tell; the decision is their conjunction (fail over can't tell over pass, the house's verdict-fold). A variance is
// granted only when every criterion passes; one failure denies it, and the finding says which and by how much.
//
// Six kinds of criterion, one for each way a board's condition computes (the zoning KP §9):
//   history    not self-created: no act by the applicant or a prior owner touched the waived measure (exact from a
//              complete log; the town's rezoning and the world's own doings never count)
//   share      unique, not general: the waived rule binds on fewer than the declared share of the district's lots
//   threshold  a declared model: the reading's measure stands in the criterion's relation to its number
//   stand-in   essential character, a named stand-in: the lot's measure within a band of its neighbours' median
//   fact       a yes-or-no term (in the shoreland zone; a feasible alternative) is the expected value
//   reach      the door reaches the waived measure at all
// Maine's undue hardship (30-A §4353(4)) is the door A ∧ B ∧ C ∧ D; practical difficulty (§4353(4-C)) is another, open
// only where the ordinance carries it. The ordinance is data; the gift carries no town's numbers.
//
//   node rule-body.js decide CASE.json   CASE = {"ordinance", "application", "reading"}
//   node rule-body.js --help
//
// rule-body decides a board application from an ordinance and a reading it is given; it does NOT measure a lot, keep
// the application's stages or conditions (Loop Permit does), record a decision, or claim to be the law.
//
// MIT License. No dependencies. No network, no clock, no randomness, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1';
const EDGE = 'rule-body decides a board application from an ordinance and a reading it is given; it does NOT measure a '
  + 'lot, keep the application\'s stages or conditions (Loop Permit does), record a decision, or claim to be the law.';
const KINDS = Object.freeze(['fact', 'history', 'reach', 'share', 'stand-in', 'threshold']);
const ACTORS = Object.freeze(['applicant', 'prior-owner', 'town', 'world']);
const SELF = Object.freeze(['applicant', 'prior-owner']);
const READING_KEYS = Object.freeze(['district', 'facts', 'history', 'measures', 'neighbours']);
const FIELDS = Object.freeze({   // each kind's own keys, beside id and kind, in the order they are judged
  fact: ['fact', 'expect'], history: [], reach: ['measures'], share: ['share'], 'stand-in': ['measure', 'band'],
  threshold: ['measure', 'op', 'value'] });
const LIMITS = Object.freeze({ doors: 8, criteria: 32, measures: 64, facts: 64, acts: 4096, actMeasures: 16,
  neighbours: 1024, reach: 16, lots: 2147483647, magnitude: 1125899906842624 });   // magnitude 2^50
const NAME = /^[a-z0-9-]{1,32}$/;
function no(law, at) { return { ok: false, law, at: at === undefined ? null : at }; }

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

// ---- small readers over the caller-reader ----
const isName = (v) => typeof v === 'string' && NAME.test(v);
const whole = (v, lo, hi) => Number.isSafeInteger(v) && v >= lo && v <= hi;
const value = (v) => whole(v, -LIMITS.magnitude, LIMITS.magnitude);
// a record whose own keys are within `allowed` and include `required`: the values, read once (a value behind a getter
// is kept as ABSENT, so the field's own law refuses it at its own place); else null
function some(o, allowed, required) {
  if (!isObj(o)) return null;
  const k = keys(o);
  if (k === null || !k.every((x) => allowed.includes(x)) || !required.every((x) => k.includes(x))) return null;
  const out = {};
  for (const x of k) out[x] = own(o, x);
  return out;
}
// a map of 0..max names to values passing `ok`: a Map in key order, else null
function nameMap(o, max, ok) {
  if (!isObj(o)) return null;
  const k = keys(o);
  if (k === null || k.length > max) return null;
  const out = new Map();
  for (const x of k) { const v = own(o, x); if (!isName(x) || !ok(v)) return null; out.set(x, v); }
  return out;
}
const names = (v, lo, hi) => { const a = list(v, lo, hi); return a !== null && a.every(isName) ? a : null; };

// ---- the ordinance: judged like a pack, every law in one order ----
function readCriterion(c, at) {
  const o = some(c, ['band', 'expect', 'fact', 'id', 'kind', 'measure', 'measures', 'op', 'share', 'value'], []);
  if (o === null) return no('criterion-shape', at);
  if (!isName(o.id)) return no('criterion-id', at);
  if (!KINDS.includes(o.kind)) return no('criterion-kind', at);
  const want = ['id', 'kind'].concat(FIELDS[o.kind]).sort();
  const have = Object.keys(o).sort();
  if (have.length !== want.length || !have.every((x, i) => x === want[i])) return no('criterion-shape', at);
  const out = { id: o.id, kind: o.kind };
  for (const f of FIELDS[o.kind]) {
    const v = o[f];
    let good;
    if (f === 'share') {
      const s = list(v, 2, 2);
      good = s !== null && whole(s[1], 1, LIMITS.lots) && whole(s[0], 0, s[1]);
      if (good) out.share = [s[0], s[1]];
    } else if (f === 'measure' || f === 'fact') { good = isName(v); out[f] = v; }
    else if (f === 'op') { good = CMP_OPS.includes(v); out.op = v; }
    else if (f === 'value') { good = value(v); out.value = v; }
    else if (f === 'band') { good = whole(v, 0, LIMITS.magnitude); out.band = v; }
    else if (f === 'expect') { good = typeof v === 'boolean'; out.expect = v; }
    else { const m = names(v, 1, LIMITS.reach); good = m !== null; out.measures = m; }
    if (!good) return no('criterion-field', at + '.' + f);
  }
  return { ok: true, c: out };
}

function readOrdinance(o0) {
  const o = some(o0, ['body', 'doors', 'id', 'v'], ['body', 'doors', 'id', 'v']);
  if (o === null) return no('ordinance-shape');
  if (o.v !== 1) return no('version');
  if (!isName(o.id)) return no('id');
  if (!isName(o.body)) return no('body');
  if (!isObj(o.doors)) return no('doors');
  const dk = keys(o.doors);
  if (dk === null || dk.length < 1 || dk.length > LIMITS.doors) return no('doors');
  const doors = new Map();
  for (const name of dk) {
    if (!isName(name)) return no('doors', name);
    const cs = list(own(o.doors, name), 1, LIMITS.criteria);
    if (cs === null) return no('door-criteria', name);
    const out = [], ids = new Set();
    for (let i = 0; i < cs.length; i++) {
      const at = name + '.' + i;
      const r = readCriterion(cs[i], at);
      if (!r.ok) return r;
      if (ids.has(r.c.id)) return no('criterion-id-repeat', at);
      ids.add(r.c.id);
      out.push(r.c);
    }
    doors.set(name, out);
  }
  return { ok: true, id: o.id, body: o.body, doors };
}

function readApplication(a0, ord) {
  const a = some(a0, ['door', 'waives'], ['door', 'waives']);
  if (a === null || typeof a.door !== 'string') return no('application-shape');
  if (!ord.doors.has(a.door)) return no('door', a.door);
  if (!isName(a.waives)) return no('waives');
  return { ok: true, door: a.door, waives: a.waives };
}

// ---- the reading: known fields only, each judged ----
function readReading(r0) {
  const r = some(r0, READING_KEYS, []);
  if (r === null) return no('reading-shape');
  const out = {};
  if ('measures' in r) {
    const m = nameMap(r.measures, LIMITS.measures, value);
    if (m === null) return no('measures');
    out.measures = m;
  }
  if ('neighbours' in r) {
    const m = nameMap(r.neighbours, LIMITS.measures, (v) => { const a = list(v, 0, LIMITS.neighbours); return a !== null && a.every(value); });
    if (m === null) return no('neighbours');
    out.neighbours = new Map([...m].map(([k, v]) => [k, list(v, 0, LIMITS.neighbours)]));
  }
  if ('district' in r) {
    const d = record(r.district, ['binding', 'lots']);
    if (d === null || !whole(d.lots, 0, LIMITS.lots) || !whole(d.binding, 0, d.lots)) return no('district');
    out.district = d;
  }
  if ('history' in r) {
    const h = record(r.history, ['acts', 'complete']);
    const acts = h === null ? null : list(h.acts, 0, LIMITS.acts);
    if (acts === null || typeof h.complete !== 'boolean') return no('history');
    const read = [];
    for (const x of acts) {
      const a = record(x, ['by', 'measures']);
      const m = a === null ? null : names(a.measures, 0, LIMITS.actMeasures);
      if (m === null || !ACTORS.includes(a.by)) return no('history');
      read.push({ by: a.by, measures: m });
    }
    out.history = { complete: h.complete, acts: read };
  }
  if ('facts' in r) {
    const f = nameMap(r.facts, LIMITS.facts, (v) => typeof v === 'boolean');
    if (f === null) return no('facts');
    out.facts = f;
  }
  return { ok: true, reading: out };
}

// ---- the criteria ----
const reason = (why, what) => ({ reason: why, what: what === undefined ? null : what });

function judgeCriterion(c, waives, rd) {
  const f = { criterion: c.id, kind: c.kind, verdict: 'cant-tell', have: null, need: null, why: [] };
  let verdict = null;   // pass or fail when the numbers decide it
  if (c.kind === 'history') {
    if (!rd.history) f.why.push(reason('fact', 'history'));
    else {
      f.need = 0;
      f.have = rd.history.acts.filter((a) => SELF.includes(a.by) && a.measures.includes(waives)).length;
      if (f.have > 0) verdict = 'fail';                       // one self-created act is enough, whatever is unknown
      else if (!rd.history.complete) f.why.push(reason('history', 'incomplete'));
      else verdict = 'pass';
    }
  } else if (c.kind === 'share') {
    f.share = c.share;
    if (!rd.district) f.why.push(reason('fact', 'district'));
    else {
      f.have = rd.district.binding; f.need = rd.district.lots;
      if (f.need === 0) f.why.push(reason('empty', 'district'));
      else verdict = rd.district.binding * c.share[1] < c.share[0] * rd.district.lots ? 'pass' : 'fail';
    }
  } else if (c.kind === 'threshold') {
    f.op = c.op; f.need = c.value;
    if (rd.measures && rd.measures.has(c.measure)) {
      f.have = rd.measures.get(c.measure);
      verdict = holds(f.have, c.op, c.value) ? 'pass' : 'fail';
    } else f.why.push(reason('fact', c.measure));
  } else if (c.kind === 'stand-in') {
    f.band = c.band; f.stand_in = true;
    if (rd.measures && rd.measures.has(c.measure)) f.have = rd.measures.get(c.measure);
    else f.why.push(reason('fact', c.measure));
    const ns = rd.neighbours ? rd.neighbours.get(c.measure) : undefined;
    let twice = null;   // twice the neighbours' median, a whole number
    if (ns === undefined) f.why.push(reason('fact', 'neighbours'));
    else if (ns.length === 0) f.why.push(reason('empty', 'neighbours'));
    else {
      const s = ns.slice().sort((x, y) => x - y), m = s.length >> 1;
      twice = s.length % 2 ? 2 * s[m] : s[m - 1] + s[m];
      f.need = twice / 2;
    }
    if (f.why.length === 0) verdict = Math.abs(2 * f.have - twice) <= 2 * c.band ? 'pass' : 'fail';
  } else if (c.kind === 'fact') {
    f.need = c.expect;
    if (rd.facts && rd.facts.has(c.fact)) { f.have = rd.facts.get(c.fact); verdict = f.have === c.expect ? 'pass' : 'fail'; }
    else f.why.push(reason('fact', c.fact));
  } else {
    f.have = waives; f.need = c.measures;
    verdict = c.measures.includes(waives) ? 'pass' : 'fail';
  }
  if (verdict !== null) f.verdict = verdict;   // a verdict is only ever set on a path that met no reason (P-079)
  return f;
}

// decide(ordinance, application, reading) -> {ok: true, ordinance, body, door, waives, verdict, criteria, findings}
//   or {ok: false, law, at}
function decide(ordinance, application, reading) {
  const ord = readOrdinance(ordinance);
  if (!ord.ok) return ord;
  const app = readApplication(application, ord);
  if (!app.ok) return app;
  const rd = readReading(reading);
  if (!rd.ok) return rd;
  const findings = ord.doors.get(app.door).map((c) => judgeCriterion(c, app.waives, rd.reading));
  return { ok: true, ordinance: ord.id, body: ord.body, door: app.door, waives: app.waives,
    verdict: foldVerdicts(findings.map((f) => f.verdict)), criteria: findings.length, findings };
}

const api = { decide, canonical, VERDICTS, CMP_OPS, KINDS, ACTORS, LIMITS, VERSION, EDGE };
Object.freeze(api);
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['rule-body'] = api; }

function cli() {
  const HELP = [
    'rule-body ' + VERSION + ' — a board\'s decision on an application, criterion by criterion (MIT, zero dependencies)',
    '  node rule-body.js decide CASE.json   CASE = {"ordinance", "application", "reading"}',
    '  ordinance: {"v": 1, "id", "body", "doors": {door: [criterion, ...]}}; a criterion is {"id", "kind", ...}:',
    '    history · share {"share": [n, d]} · threshold {"measure", "op", "value"} · stand-in {"measure", "band"} ·',
    '    fact {"fact", "expect"} · reach {"measures"}',
    '  application: {"door", "waives"}',
    '  reading: {"measures"?, "neighbours"?, "district"?: {"lots", "binding"}, "history"?: {"complete", "acts":',
    '           [{"by": ' + ACTORS.join(' | ') + ', "measures"}]}, "facts"?}',
    '  verdicts: ' + VERDICTS.join(', ') + ' (pass is Loop Permit\'s approved, fail its denied, cant-tell no decision)',
    '  exit 0 decided (a denial is still a decision) · 3 refused (one JSON line on stderr) · 2 usage',
    '  ' + EDGE,
  ].join('\n');
  const argv = process.argv.slice(2);
  if (!argv[0] || argv[0] === '--help' || argv[0] === '-h') {
    if (argv[0]) fullWrite(HELP + '\n', 1, 'rule-body'); else process.stderr.write(HELP + '\n');
    process.exitCode = argv[0] ? 0 : 2; return;
  }
  if (argv[0] !== 'decide' || argv.length !== 2) { process.stderr.write(HELP + '\n'); process.exitCode = 2; return; }
  let r;
  try {
    const c = JSON.parse(require('fs').readFileSync(argv[1], 'utf8'));
    const o = record(c, ['application', 'ordinance', 'reading']);
    r = o === null ? no('case-shape') : decide(o.ordinance, o.application, o.reading);
  } catch (e) { r = no('unreadable'); }
  if (!r.ok) { process.stderr.write(JSON.stringify(r) + '\n'); process.exitCode = 3; return; }
  process.exitCode = 0;
  fullWrite(canonical(r) + '\n', 1, 'rule-body');
}
if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) cli();
})();
