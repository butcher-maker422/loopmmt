#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// commission-predicates — whether a lot meets the goals a commission sets for it: each goal pass, fail or can't tell,
// with the numbers it compared and every reason it could not tell, naming the reading the reason came from; then the
// commission's verdict, fail over can't-tell over pass. "Four homes on this slope; runoff may not exceed what it was."
//
// It judges, it does not measure. A commission is read against two readings of the lot, before and after, each
// carrying settled totals other engines own: the design storm's outflow (the ledger), the runoff facts (the router),
// the buildings (the lot). Three goal kinds:
//   volume  the storm's outflow, after against before, in whole stock units.
//   peak    the rational peak against pre-development at one design storm, behind the dry-site gate (The Plat, plan
//           §6 Call 26 (a)): it answers only when the time of concentration is within the storm and nothing is stored
//           on the contributing area. Then one intensity covers every contributing cell, so the peaks compare as the
//           sum of the runoff coefficient over those cells (hundredths, exact). tc is Kirpich's, decided in whole
//           numbers: both sides raised to the 200th power, since 0.77 and 0.385 are 154/200 and 77/200.
//   count   buildings of a use wholly inside a region, against a number or before's count.
// A commission with no goals asked nothing and can't tell (never pass). A goal fails only when both readings it
// needs answered.
//
//   node commission-predicates.js judge CASE.json   CASE = {"commission", "before", "after"}
//   node commission-predicates.js --help
//
// commission-predicates says whether a lot meets a commission's goals from readings it is given; it does NOT measure
// water, route rain, read heights, keep a commission's money (the journal does), or claim to be the law.
//
// MIT License. No dependencies. No network, no clock, no randomness, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1.2';
const EDGE = 'commission-predicates says whether a lot meets a commission\'s goals from readings it is given; it does '
  + 'NOT measure water, route rain, read heights, keep a commission\'s money (the journal does), or claim to be the law.';
const KINDS = Object.freeze(['count', 'peak', 'volume']);
const OPS = Object.freeze(['<=', '=', '>=']);
const REASONS = Object.freeze(['fact', 'cover', 'empty', 'storage', 'flat', 'slow']);
const READING_KEYS = Object.freeze(['buildings', 'outflow', 'runoff']);
const LIMITS = Object.freeze({ goals: 64, covers: 64, region: 409600, side: 640, path: 409600, drop: 1048576, perM: 1000,
  cells: 409600, buildings: 256, building: 65536, storm: 10080, pathCovers: 64 });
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
// a record whose own keys are within `allowed` and include `required`: the values, read once; else null. A value
// behind a getter is kept as ABSENT, so the field's own law refuses it at its own place.
function some(o, allowed, required) {
  if (!isObj(o)) return null;
  const k = keys(o);
  if (k === null || !k.every((x) => allowed.includes(x)) || !required.every((x) => k.includes(x))) return null;
  const out = {};
  for (const x of k) out[x] = own(o, x);
  return out;
}
// a list of lo..hi cells [r, c], each 0..side-1: the cells as "r,c" keys; else null
function cellList(v, lo, hi) {
  const a = list(v, lo, hi);
  if (a === null) return null;
  const out = [];
  for (const p of a) {
    const q = list(p, 2, 2);
    if (q === null || !whole(q[0], 0, LIMITS.side - 1) || !whole(q[1], 0, LIMITS.side - 1)) return null;
    out.push(q[0] + ',' + q[1]);
  }
  return out;
}

// ---- the exact time of concentration (Kirpich, the hydrology KP §5) ----
// tc = 0.0078 · k · L_ft^0.77 · S^-0.385 minutes, S = drop / L. In metres with k in tenths, L_ft = L·1250/381 and
// tc = 0.0078·k·L_ft^1.155·H_ft^-0.385; to the 200th power: (78k₁₀)^200 · 1250^154 · L^231 ≤ D^200 · 10^1000 · 381^154
// · drop^77 exactly when tc ≤ D. The constant parts are made once.
const K_LEFT = 1250n ** 154n, K_RIGHT = 10n ** 1000n * 381n ** 154n;
// the sign of tc − num/den minutes, exactly; drop must be at least 1 (a flat path has no tc)
// a fall given exactly as drop / per (D-FALL): the slope is drop / (per m), so per^77 joins the left side
function tcSign(m, drop, k10, num, den, per = 1) {
  if (!(drop >= 1)) throw new RangeError('tcSign: a flat path has no time of concentration');
  const left = (78n * BigInt(k10)) ** 200n * K_LEFT * BigInt(m) ** 231n * BigInt(den) ** 200n * BigInt(per) ** 77n;
  const right = BigInt(num) ** 200n * K_RIGHT * BigInt(drop) ** 77n;
  return left > right ? 1 : left < right ? -1 : 0;
}
function tcAbove(m, drop, k10, minutes, per = 1) { return tcSign(m, drop, k10, minutes, 1, per) > 0; }   // tc > minutes
// Kirpich in the KP's own units, a float for reading the KP's table only (never in an answer): feet and a slope
function kirpichFeet(ft, slope) { return 0.0078 * Math.pow(ft, 0.77) * Math.pow(slope, -0.385); }
// tc in minutes to one decimal, rounded half up, exactly: the n with (2n − 1)/20 ≤ tc < (2n + 1)/20. The float only
// guesses n; the integer test settles it, so the shown digit is the same on every engine.
function tcMinutes(m, drop, k10, per = 1) {
  let n = Math.max(0, Math.round(kirpichFeet(m * 1250 / 381, drop / per / m) * k10 / 10 * 10));
  while (n > 0 && tcSign(m, drop, k10, 2 * n - 1, 20, per) < 0) n--;
  while (tcSign(m, drop, k10, 2 * n + 1, 20, per) >= 0) n++;
  return Math.floor(n / 10) + '.' + (n % 10);
}

// ---- the commission: judged like a pack, every law in one order, refused with its law and place ----
function readCommission(c) {
  const o = some(c, ['covers', 'goals', 'id', 'storm_min', 'v'], ['covers', 'goals', 'id', 'storm_min', 'v']);
  if (o === null) return no('commission-shape');
  if (o.v !== 1) return no('version');
  if (!isName(o.id)) return no('id');
  if (!whole(o.storm_min, 1, LIMITS.storm)) return no('storm');
  if (!isObj(o.covers)) return no('covers');
  const ck = keys(o.covers);
  if (ck === null || ck.length > LIMITS.covers) return no('covers');
  const covers = new Map();
  for (const kind of ck) {
    if (!isName(kind)) return no('covers', kind);
    const e = record(own(o.covers, kind), ['c', 'k']);
    if (e === null || !whole(e.c, 0, 100) || !whole(e.k, 1, 100)) return no('covers', kind);
    covers.set(kind, e);
  }
  const gs = list(o.goals, 0, LIMITS.goals);
  if (gs === null) return no('goals');
  const goals = [], ids = new Set();
  for (let i = 0; i < gs.length; i++) {
    const g = some(gs[i], ['against', 'id', 'kind', 'op', 'region', 'use'], []);
    if (g === null) return no('goal-shape', i);
    if (!isName(g.id)) return no('goal-id', i);
    if (ids.has(g.id)) return no('goal-id-repeat', i);
    ids.add(g.id);
    if (!KINDS.includes(g.kind)) return no('goal-kind', i);
    const want = g.kind === 'count' ? ['against', 'id', 'kind', 'op', 'use'] : ['against', 'id', 'kind', 'op'];
    const have = Object.keys(g).filter((x) => x !== 'region').sort();
    if (have.length !== want.length || !have.every((x, j) => x === want[j]) || (g.kind !== 'count' && 'region' in g)) {
      return no('goal-shape', i);
    }
    if (!OPS.includes(g.op)) return no('goal-op', i);
    if (g.kind === 'count' ? !(g.against === 'before' || whole(g.against, 0, Number.MAX_SAFE_INTEGER)) : g.against !== 'before') {
      return no('goal-against', i);
    }
    const goal = { id: g.id, kind: g.kind, op: g.op, against: g.against };
    if (g.kind === 'count') {
      if (!isName(g.use)) return no('goal-use', i);
      goal.use = g.use;
      if ('region' in g) {
        const r = cellList(g.region, 1, LIMITS.region);
        if (r === null) return no('goal-region', i);
        goal.region = new Set(r);
      }
    }
    goals.push(goal);
  }
  return { ok: true, id: o.id, storm: o.storm_min, covers, goals };
}

// ---- a reading: known fields only, each judged ----
function readReading(v, at) {
  const o = some(v, READING_KEYS, []);
  if (o === null) return no('reading-shape', at);
  const out = {};
  if ('outflow' in o) {
    if (!whole(o.outflow, 0, Number.MAX_SAFE_INTEGER)) return no('outflow', at);
    out.outflow = o.outflow;
  }
  if ('runoff' in o) {
    const r = record(o.runoff, ['cells', 'path', 'stored']);
    // v1.x (D-FALL, the Plat gentle-ground reading design, DR2): a path may carry its fall exactly,
    // drop_units height units at per_m to the metre, beside drop (whole metres, floored); the two must agree
    const fine = r !== null && isObj(r.path) && keys(r.path) !== null && keys(r.path).length === 5;
    const p = r === null ? null : record(r.path, fine ? ['covers', 'drop', 'drop_units', 'm', 'per_m'] : ['covers', 'drop', 'm']);
    if (p === null || !whole(r.stored, 0, Number.MAX_SAFE_INTEGER) || !whole(p.m, 1, LIMITS.path)
      || !whole(p.drop, 0, LIMITS.drop) || !isObj(r.cells)) return no('runoff', at);
    if (fine && (!whole(p.per_m, 1, LIMITS.perM) || !whole(p.drop_units, 0, LIMITS.drop * LIMITS.perM)
      || Math.floor(p.drop_units / p.per_m) !== p.drop)) return no('runoff', at);
    const pc = list(p.covers, 1, LIMITS.pathCovers);
    const ck = keys(r.cells);
    if (pc === null || !pc.every(isName) || ck === null || ck.length > LIMITS.covers) return no('runoff', at);
    const cells = new Map();
    let total = 0;
    for (const kind of ck) {
      const n = own(r.cells, kind);
      if (!isName(kind) || !whole(n, 0, LIMITS.cells)) return no('runoff', at);
      total += n;
      cells.set(kind, n);
    }
    if (total > LIMITS.cells) return no('runoff', at);
    out.runoff = { cells, total, stored: r.stored, m: p.m, drop: p.drop, pathCovers: pc,
      fallN: fine ? p.drop_units : p.drop, fallD: fine ? p.per_m : 1 };
  }
  if ('buildings' in o) {
    const bs = list(o.buildings, 0, LIMITS.buildings);
    if (bs === null) return no('buildings', at);
    out.buildings = [];
    for (const b of bs) {
      const r = record(b, ['cells', 'use']);
      const cs = r === null ? null : cellList(r.cells, 1, LIMITS.building);
      if (cs === null || !isName(r.use)) return no('buildings', at);
      out.buildings.push({ use: r.use, cells: cs });
    }
  }
  return { ok: true, reading: out };
}

// ---- the goals ----
const reason = (reading, why, what) => ({ reading, reason: why, what: what === undefined ? null : what });

// a reading's peak side: its cover sum when the covers are read, the dry-site gate's reasons, and its tc for reading
function peakSide(rd, at, com) {
  const why = [];
  if (!rd.runoff) return { sum: null, tc: null, why: [reason(at, 'fact', 'runoff')] };
  const ro = rd.runoff;
  const unread = new Set();
  let sum = 0;
  for (const [kind, n] of ro.cells) {
    if (n === 0) continue;
    const e = com.covers.get(kind);
    if (e === undefined) unread.add(kind); else sum += e.c * n;
  }
  let k10 = 0;
  for (const kind of ro.pathCovers) {
    const e = com.covers.get(kind);
    if (e === undefined) unread.add(kind); else if (e.k > k10) k10 = e.k;
  }
  const pathRead = ro.pathCovers.every((kind) => com.covers.has(kind));
  for (const kind of [...unread].sort()) why.push(reason(at, 'cover', kind));
  if (ro.total === 0) why.push(reason(at, 'empty'));
  if (ro.stored > 0) why.push(reason(at, 'storage', ro.stored));
  let tc = null;
  if (ro.fallN === 0) why.push(reason(at, 'flat'));          // D-FALL: flat is no fall at all, not under a metre
  else if (pathRead) {
    tc = tcMinutes(ro.m, ro.fallN, k10, ro.fallD);
    if (tcAbove(ro.m, ro.fallN, k10, com.storm, ro.fallD)) why.push(reason(at, 'slow', tc));
  }
  const areaRead = [...ro.cells].every(([kind, n]) => n === 0 || com.covers.has(kind));
  return { sum: areaRead ? sum : null, tc, why };
}

function countIn(rd, goal) {
  if (!rd.buildings) return null;
  let n = 0;
  for (const b of rd.buildings) if (b.use === goal.use && (!goal.region || b.cells.every((c) => goal.region.has(c)))) n++;
  return n;
}

function judgeGoal(goal, before, after, com) {
  const f = { goal: goal.id, kind: goal.kind, op: goal.op, verdict: 'cant-tell', have: null, need: null, why: [] };
  if (goal.kind === 'volume') {
    if ('outflow' in before) f.need = before.outflow; else f.why.push(reason('before', 'fact', 'outflow'));
    if ('outflow' in after) f.have = after.outflow; else f.why.push(reason('after', 'fact', 'outflow'));
  } else if (goal.kind === 'peak') {
    const b = peakSide(before, 'before', com), a = peakSide(after, 'after', com);
    f.have = a.sum; f.need = b.sum; f.why = b.why.concat(a.why);
    f.tc = { before: b.tc, after: a.tc };
  } else {
    f.have = countIn(after, goal);
    if (f.have === null) f.why.push(reason('after', 'fact', 'buildings'));
    if (goal.against === 'before') {
      f.need = countIn(before, goal);
      if (f.need === null) f.why.unshift(reason('before', 'fact', 'buildings'));
    } else f.need = goal.against;
  }
  if (f.why.length === 0 && f.have !== null && f.need !== null) f.verdict = holds(f.have, goal.op, f.need) ? 'pass' : 'fail';
  return f;
}

// judge(commission, before, after) -> {ok: true, id, verdict, goals, findings} or {ok: false, law, at}
function judge(commission, before, after) {
  const com = readCommission(commission);
  if (!com.ok) return com;
  const b = readReading(before, 'before');
  if (!b.ok) return b;
  const a = readReading(after, 'after');
  if (!a.ok) return a;
  const findings = com.goals.map((g) => judgeGoal(g, b.reading, a.reading, com));
  // the strong-Kleene AND with fail as false (P-079); no goals asked nothing, so it can't tell (P-080): the verdict-fold block
  const verdict = foldVerdicts(findings.map((f) => f.verdict));
  return { ok: true, id: com.id, verdict, goals: findings.length, findings };
}

const api = { judge, tcSign, tcAbove, tcMinutes, kirpichFeet, canonical, VERDICTS, KINDS, OPS, REASONS, LIMITS, VERSION, EDGE };
Object.freeze(api);
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['commission-predicates'] = api; }

function cli() {
  const HELP = [
    'commission-predicates ' + VERSION + ' — whether a lot meets a commission\'s goals (MIT, zero dependencies)',
    '  node commission-predicates.js judge CASE.json   CASE = {"commission", "before", "after"}',
    '  commission: {"v": 1, "id", "storm_min", "covers": {kind: {"c": 0..100, "k": tenths}}, "goals": [{"id", "kind",',
    '              "op": "<=" | "=" | ">=", "against": "before" | n, "use"?, "region"?: [[r, c], ...]}]}',
    '  a reading: {"outflow"?, "runoff"?: {"cells": {kind: n}, "stored", "path": {"m", "drop", "covers"}}, "buildings"?}',
    '  kinds: ' + KINDS.join(', ') + '; verdicts: ' + VERDICTS.join(', ') + '; reasons: ' + REASONS.join(', '),
    '  exit 0 answered (a commission that fails is still an answer) · 3 refused (one JSON line on stderr) · 2 usage',
    '  ' + EDGE,
  ].join('\n');
  const argv = process.argv.slice(2);
  if (!argv[0] || argv[0] === '--help' || argv[0] === '-h') {
    if (argv[0]) fullWrite(HELP + '\n', 1, 'commission-predicates'); else process.stderr.write(HELP + '\n');
    process.exitCode = argv[0] ? 0 : 2; return;
  }
  if (argv[0] !== 'judge' || argv.length !== 2) { process.stderr.write(HELP + '\n'); process.exitCode = 2; return; }
  let r;
  try {
    const c = JSON.parse(require('fs').readFileSync(argv[1], 'utf8'));
    const o = record(c, ['after', 'before', 'commission']);
    r = o === null ? no('case-shape') : judge(o.commission, o.before, o.after);
  } catch (e) { r = no('unreadable'); }
  if (!r.ok) { process.stderr.write(JSON.stringify(r) + '\n'); process.exitCode = 3; return; }
  process.exitCode = 0;
  fullWrite(canonical(r) + '\n', 1, 'commission-predicates');
}
if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) cli();
})();
