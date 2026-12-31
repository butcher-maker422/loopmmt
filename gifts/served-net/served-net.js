#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// served-net — which buildings on a lot are served for each utility, by which sources, through which lines: a service is
// a four-connected path of line cells from a building to a source of that service (the grid's tie at the lot edge, or a
// well, a septic field, a solar array and the like on the lot). Attached buildings share one connection; a building is
// not a pipe; nothing conducts by being near.
//
// The Plat's plan §3.4: "A building is served for a service when a four-connected path (R-LT.6) runs from it to a source
// of that service … Off-grid is a choice of source, not a separate system … attached buildings share service (a row of
// townhouses is one connection), nothing else conducts by proximity, and the inspect lens shows every network, every gap
// and every source." In v1 "served" is yes or no; capacity and cost come later, or never.
//
//   node served-net.js net LOT.json     every attached-building group's sources per service, and every network
//   node served-net.js --help
//
// served-net says which buildings are served for each service, by which sources, through which lines; it does NOT draw
// lines (the line tool does), site a source or check its setbacks (utility-sources does), carry capacity or cost, or
// show the networks (the inspect lens does).
//
// MIT License. No dependencies. No network, no clock, no randomness, no file written.
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 'v1.2';
const EDGE = 'served-net says which buildings are served for each service, by which sources, through which lines; it '
  + 'does NOT draw lines (the line tool does), site a source or check its setbacks (utility-sources does), carry '
  + 'capacity or cost, or show the networks (the inspect lens does).';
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

// ---- the lot: the house's service-lot reading, stamped from its one source (D8) ---------------------------------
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

// ---- union-find over small integers ----------------------------------------------------------------------------------
function makeSets(n) { const p = new Int32Array(n); for (let i = 0; i < n; i++) p[i] = i; return p; }
function find(p, x) { while (p[x] !== x) { p[x] = p[p[x]]; x = p[x]; } return x; }
function join(p, a, b) { a = find(p, a); b = find(p, b); if (a !== b) { if (a < b) p[b] = a; else p[a] = b; } }

// ---- the answer -------------------------------------------------------------------------------------------------------
// net(lot) -> {ok, side, groups, networks, line_network, building_group}: D1 one graph per service, D2 touching by a cell or its four neighbours, D3
// attached buildings as one group, D4 a group never joins two networks, D5 a source on a footprint serves its group,
// D6 nothing else by nearness, D7 a group's sources per service sorted.
function net(lot) {
  const L = readLot(lot);
  if (!L.ok) return L;
  const { side, lines, sources, buildings, owner } = L;
  const S = SERVICES.length;
  const around = (k) => {   // the cell and its four neighbours, on the lot
    const r = Math.floor(k / side), c = k - r * side, out = [k];
    if (r > 0) out.push(k - side);
    if (r < side - 1) out.push(k + side);
    if (c > 0) out.push(k - 1);
    if (c < side - 1) out.push(k + 1);
    return out;
  };
  // D1: one service, one graph; a line's index in `at[s]` is its cell key
  const at = [];
  for (let s = 0; s < S; s++) at.push(new Map());
  const keyOf = new Int32Array(lines.length), svc = new Int8Array(lines.length);
  for (let i = 0; i < lines.length; i++) { const k = lines[i][0] * side + lines[i][1]; keyOf[i] = k; svc[i] = lines[i][2]; at[lines[i][2]].set(k, i); }
  const P = makeSets(lines.length);
  for (let i = 0; i < lines.length; i++) {
    const k = keyOf[i], r = Math.floor(k / side), c = k - r * side, m = at[svc[i]];
    if (c < side - 1 && m.has(k + 1)) join(P, i, m.get(k + 1));          // kills: SN-east
    if (r < side - 1 && m.has(k + side)) join(P, i, m.get(k + side));    // kills: SN-south
  }
  // each network: its first (smallest) cell key, its size, its sources and groups
  const comp = new Map();   // root -> {s, first, cells, sources: Set, groups: Set}
  for (let i = 0; i < lines.length; i++) {
    const root = find(P, i);
    let n = comp.get(root);
    if (!n) { n = { s: svc[i], first: keyOf[i], cells: 0, sources: new Set(), groups: new Set() }; comp.set(root, n); }
    n.cells++;
    if (keyOf[i] < n.first) n.first = keyOf[i];
  }
  const touched = (s, k) => { const out = []; for (const q of around(k)) { const i = at[s].get(q); if (i !== undefined) out.push(comp.get(find(P, i))); } return out; };   // kills: SN-around
  // D3: attached buildings, footprints sharing a cell edge, are one group
  const G = makeSets(buildings.length);
  for (let b = 0; b < buildings.length; b++) {
    for (const k of buildings[b].cells) for (const q of around(k)) { const o = owner.get(q); if (o !== undefined && o !== b) join(G, b, o); }
  }
  const groupOf = new Map();   // root building -> group record
  for (let b = 0; b < buildings.length; b++) {
    const root = find(G, b);
    let g = groupOf.get(root);
    if (!g) { g = { members: [], first: Infinity, nets: [], direct: [] }; for (let s = 0; s < S; s++) { g.nets.push(new Set()); g.direct.push([]); } groupOf.set(root, g); }
    g.members.push(b);
    for (const k of buildings[b].cells) if (k < g.first) g.first = k;
  }
  const groups = [...groupOf.values()].sort((a, b) => a.first - b.first);
  groups.forEach((g, gi) => { g.index = gi; });
  // D2 + D4: a group touches the networks beside its cells; it never joins them
  for (const g of groups) {
    for (const b of g.members) for (const k of buildings[b].cells) {
      for (let s = 0; s < S; s++) for (const n of touched(s, k)) { n.groups.add(g.index); g.nets[s].add(n); }
    }
  }
  // D2: a source touches the networks on or beside its cell; D5: on a footprint it serves that group directly
  for (let j = 0; j < sources.length; j++) {
    const [r, c, s] = sources[j], k = r * side + c;
    for (const n of touched(s, k)) n.sources.add(j);
    const o = owner.get(k);
    if (o !== undefined) groupOf.get(find(G, o)).direct[s].push(j);   // kills: SN-direct
  }
  const sorted = (set) => [...set].sort((a, b) => a - b);
  const cell = (k) => { const r = Math.floor(k / side); return [r, k - r * side]; };
  const outGroups = groups.map((g) => {
    const served = {};
    for (let s = 0; s < S; s++) {
      const by = new Set(g.direct[s]);
      for (const n of g.nets[s]) for (const j of n.sources) by.add(j);   // D7
      served[SERVICES[s]] = sorted(by);
    }
    return { buildings: g.members.map((b) => buildings[b].id).sort(), first: cell(g.first), served };
  });
  const nets = [...comp.values()].sort((a, b) => a.s - b.s || a.first - b.first);
  nets.forEach((n, ni) => { n.index = ni; });
  const networks = nets.map((n) => ({ service: SERVICES[n.s], first: cell(n.first), cells: n.cells, sources: sorted(n.sources), groups: sorted(n.groups) }));
  // v1.1: aligned to the caller's own lists, so a lens paints every line and footprint without re-making the rule
  const lineNetwork = new Array(lines.length);
  for (let i = 0; i < lines.length; i++) lineNetwork[i] = comp.get(find(P, i)).index;   // kills: SN-line-network
  const buildingGroup = new Array(buildings.length);
  for (let b = 0; b < buildings.length; b++) buildingGroup[b] = groupOf.get(find(G, b)).index;   // kills: SN-building-group
  return { ok: true, side, groups: outGroups, networks, line_network: lineNetwork, building_group: buildingGroup };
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

const api = { net, canonical, SERVICES, KINDS, VERSION, EDGE };
Object.freeze(api);
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['served-net'] = api; }

// ---- CLI ---------------------------------------------------------------------------------------------------------
function cli() {
  const HELP = [
    'served-net ' + VERSION + ' — which buildings on a lot are served for each utility (MIT, zero dependencies)',
    '  node served-net.js net LOT.json   every building group\'s sources per service, and every network',
    '  LOT.json: {"v": 1, "side": N, "lines": [[r, c, service], ...], "sources": [[r, c, service, kind], ...],',
    '             "buildings": [[id, [[r, c], ...]], ...]}',
    '  services: ' + SERVICES.join(', ') + '; a tie stands on the lot\'s edge',
    '  exit 0 answered · 3 refused (one JSON line on stderr) · 2 usage',
    '  ' + EDGE,
  ].join('\n');
  const argv = process.argv.slice(2);
  if (!argv[0] || argv[0] === '--help' || argv[0] === '-h') {
    if (argv[0]) fullWrite(HELP + '\n', 1, 'served-net'); else process.stderr.write(HELP + '\n');
    process.exitCode = argv[0] ? 0 : 2; return;
  }
  if (argv[0] !== 'net' || argv.length !== 2) { process.stderr.write(HELP + '\n'); process.exitCode = 2; return; }
  let lot;
  try { lot = JSON.parse(require('fs').readFileSync(argv[1], 'utf8')); } catch (e) { lot = null; }
  const r = lot === null ? no('unreadable', argv[1]) : net(lot);
  if (!r.ok) { process.stderr.write(JSON.stringify(r) + '\n'); process.exitCode = 3; return; }
  process.exitCode = 0;
  fullWrite(canonical(r) + '\n', 1, 'served-net');
}
if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) cli();
})();
