#!/usr/bin/env node
// SPDX-License-Identifier: MIT
/* flow-route.js — The Plat's water router, in JavaScript: the twin of flow-route.py, held to it byte for byte.

   WHY THIS EXISTS. The game runs in a browser and on a phone; the router's oracle is Python. Plan §3.14 pins "the
   JavaScript engine to them by a sealed golden corpus, holding in browser and Node". This file is that engine for the
   router: the same answers as flow-route.py v6 — settled water, the trace, the passing water, carried pointers, the
   design-storm reading — as the same canonical bytes. Where they ever differ, the Python is right and this file is
   wrong (plumb/conform_js.py says which).

   HOW. A line-for-line port of flow-route.py (read its header for the method: terrain pass, aggregated rotor network,
   canonical replay, the reading). Two things differ in kind, not in answer:
     - Cells are numbered row-major (r * cols + c), so a cell's number orders the way the Python's (row, column) tuple
       does, and (height, number) orders the way its rank tuple does.
     - Levels are exact rationals on BigInt ([numerator, denominator], reduced, denominator > 0), written the way
       Python's Fraction writes itself ("3", "7/2", "-2").
   Every place the Python sorts by str() of a depression id ("10" before "2") this file does too (byStr). Python set
   iteration order is never relied on: each set walked here is read for membership, a union or a yes/no, or sorted.

   USAGE (Node)
     node flow-route.js settle CASE.json     the settled state as canonical JSON (exit 0; 2 a malformed case)
     node flow-route.js trace CASE.json      the same with every transfer, in order
     node flow-route.js reading CASE.json    the design-storm reading (exit 0; 2 malformed)
     node flow-route.js --selftest           the built-in battery (exit 0 all pass)
   Library (browser: window.ForestGifts['flow-route']; Node: require):
     settle(heights, water, {trace, pointers, outlets, neighbours, passing, order}) -> the answer (plain JSON)
     reading(heights, storm, covers, {outlets, side_m, per_m, neighbours}) -> {cells, stored, path}   (storm: one depth
       for every cell, or a grid of them)
     depressions(heights, {outlets, neighbours}) · canonical(answer) · CaseError (thrown for a malformed case)

   THE PRINTED EDGE
     flow-route says where still water comes to rest on a grid of heights and which transfers took it there; it does
     not model how fast water moves, rain rates, soaking into the ground, evaporation or ice, and its ticks count
     transfers, not time. The JavaScript twin takes safe integers only (|x| <= 2^53 - 1, the total water too) and
     cannot tell a JSON 2.0 from 2.

   MIT License. No dependencies. No network, no randomness, no clock. */
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const PRINTED_EDGE = 'flow-route says where still water comes to rest on a grid of heights and which transfers took it '
  + 'there; it does not model how fast water moves, rain rates, soaking into the ground, evaporation or ice, and its '
  + 'ticks count transfers, not time.';
const JS_EDGE = 'The JavaScript twin takes safe integers only (|x| <= 2^53 - 1, the total water too) and cannot tell a '
  + 'JSON 2.0 from 2.';
const VERSION = 'v6';            // the router's answer version: the same behaviour as flow-route.py v6
const OFF = 'edge';
const SCALE_MAX = 1 << 20;

class CaseError extends Error { constructor(m) { super(m); this.name = 'CaseError'; } }
function fail(m) { throw new Error('flow-route self-check: ' + m); }   // the Python's AssertionError: a loud refusal

// ── exact rationals on BigInt ──────────────────────────────────────────────────────────────────────────────────────
function gcd(a, b) { if (a < 0n) a = -a; if (b < 0n) b = -b; while (b) { const t = a % b; a = b; b = t; } return a; }
function Q(n, d) { if (d === undefined) d = 1n; if (d < 0n) { n = -n; d = -d; } const g = gcd(n, d) || 1n; return [n / g, d / g]; }
function qInt(z) { return [BigInt(z), 1n]; }
function qCmpInt(q, z) { const x = q[0] - BigInt(z) * q[1]; return x < 0n ? -1 : x > 0n ? 1 : 0; }   // sign of q - z
function qEq(a, b) { return a[0] === b[0] && a[1] === b[1]; }
function qSubInt(q, z) { return Q(q[0] - BigInt(z) * q[1], q[1]); }
function qStr(q) { return q[1] === 1n ? String(q[0]) : q[0] + '/' + q[1]; }

// held_at: the storage at `level` over grounds (a rational; an int level gives an int)
function heldAt(level, grounds) {
  let num = 0n;
  for (const g of grounds) { const x = level[0] - BigInt(g) * level[1]; if (x > 0n) num += x; }
  return Q(num, level[1]);
}
// level_for: the exact level at which grounds hold stock: with the n lowest under water, (stock + their sum) / n
function levelFor(stock, grounds) {
  const hs = grounds.slice().sort((a, b) => a - b);
  let total = 0n;
  for (let n = 1; n <= hs.length; n++) {
    total += BigInt(hs[n - 1]);
    const level = Q(BigInt(stock) + total, BigInt(n));
    if (n === hs.length || qCmpInt(level, hs[n]) <= 0) return level;
  }
  return fail('no level');
}

const byStr = (a, b) => { const x = String(a), y = String(b); return x < y ? -1 : x > y ? 1 : 0; };
const byNum = (a, b) => a - b;

// a binary heap on a comparator (every key the router pushes is unique, so order is fully decided by the key)
class Heap {
  constructor(cmp) { this.a = []; this.cmp = cmp; }
  get size() { return this.a.length; }
  top() { return this.a[0]; }
  push(x) {
    const a = this.a, cmp = this.cmp; let i = a.length; a.push(x);
    while (i > 0) { const p = (i - 1) >> 1; if (cmp(a[i], a[p]) >= 0) break; [a[i], a[p]] = [a[p], a[i]]; i = p; }
  }
  pop() {
    const a = this.a, cmp = this.cmp, top = a[0], last = a.pop();
    if (a.length) {
      a[0] = last; let i = 0;
      for (;;) {
        const l = 2 * i + 1, r = l + 1; let m = i;
        if (l < a.length && cmp(a[l], a[m]) < 0) m = l;
        if (r < a.length && cmp(a[r], a[m]) < 0) m = r;
        if (m === i) break;
        [a[i], a[m]] = [a[m], a[i]]; i = m;
      }
    }
    return top;
  }
}

// ── validation (the Python's words) ────────────────────────────────────────────────────────────────────────────────
const isArr = Array.isArray;
function whole(x) { return typeof x === 'number' && Number.isInteger(x); }
function safe(x, what) { if (!Number.isSafeInteger(x)) throw new CaseError(what + ' is past JavaScript\'s safe integers (|x| <= 2^53 - 1)'); }

function validate(heights, water) {
  if (!isArr(heights) || !heights.length) throw new CaseError('heights is a non-empty list of rows');
  const width = isArr(heights[0]) ? heights[0].length : 0;
  for (const row of heights) {
    if (!isArr(row) || !row.length || row.length !== width) throw new CaseError('heights is rectangular: non-empty rows, all one length');
    if (!row.every(whole)) throw new CaseError('every height is a whole number (not a boolean)');
  }
  if (!isArr(water) || water.length !== heights.length) throw new CaseError('water has the same shape as heights');
  for (const row of water) {
    if (!isArr(row) || row.length !== width) throw new CaseError('water has the same shape as heights');
    if (!row.every((x) => whole(x) && x >= 0)) throw new CaseError('every water amount is a whole number >= 0');
  }
  for (const row of heights) for (const x of row) safe(x, 'a height');
  let total = 0;
  for (const row of water) for (const x of row) { safe(x, 'a water amount'); total += x; safe(total, 'the total water'); }
}

function outletsOf(heights, outlets) {
  if (outlets === undefined || outlets === null) return new Set();
  if (!isArr(outlets)) throw new CaseError('outlets is a list of [row, column] cells');
  const out = new Set(), cols = heights[0].length;
  for (const c of outlets) {
    if (!(isArr(c) && c.length === 2 && c.every(whole))) throw new CaseError('each outlet is a [row, column] pair of whole numbers');
    if (!(c[0] >= 0 && c[0] < heights.length && c[1] >= 0 && c[1] < cols)) throw new CaseError('every outlet is a cell inside the grid');
    out.add(c[0] * cols + c[1]);
  }
  return out;
}

function neighboursOf(n) {
  if (n === undefined || n === null) return 4;
  if (!whole(n) || (n !== 4 && n !== 8)) throw new CaseError('neighbours is 4 or 8');
  return n;
}

// ── the terrain ────────────────────────────────────────────────────────────────────────────────────────────────────
class Land {
  constructor(heights, outlets, neighbours) {
    this.rows = heights.length; this.cols = heights[0].length; this.n = this.rows * this.cols;
    this.zs = new Array(this.n);
    for (let r = 0; r < this.rows; r++) for (let c = 0; c < this.cols; c++) this.zs[r * this.cols + c] = heights[r][c];
    this.outlets = outlets || new Set();
    this.eight = neighbours === 8;
    this.waysMemo = new Array(this.n);
    this.aroundMemo = new Array(this.n);
  }
  z(i) { return this.zs[i]; }
  r(i) { return Math.floor(i / this.cols); }
  c(i) { return i % this.cols; }
  rankCmp(a, b) { const x = this.zs[a], y = this.zs[b]; return x < y ? -1 : x > y ? 1 : a - b; }
  onEdge(i) {
    const r = this.r(i), c = this.c(i);
    return r === 0 || c === 0 || r === this.rows - 1 || c === this.cols - 1 || this.outlets.has(i);
  }
  around(i) {
    let out = this.aroundMemo[i];
    if (out) return out;
    const r = this.r(i), k = this.c(i), C = this.cols;
    out = [];
    if (this.eight) {                                    // the eight in row-major order (Plumb v5)
      for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) {
        if ((a || b) && r + a >= 0 && r + a < this.rows && k + b >= 0 && k + b < C) out.push((r + a) * C + k + b);
      }
    } else {
      if (r > 0) out.push(i - C);
      if (k > 0) out.push(i - 1);
      if (k + 1 < C) out.push(i + 1);
      if (r + 1 < this.rows) out.push(i + C);
    }
    this.aroundMemo[i] = out;
    return out;
  }
  name(i) { return this.r(i) + ',' + this.c(i); }
}

function _ways(land, c, outside) {
  const zc = land.z(c), lower = land.around(c).filter((n) => !(outside && outside.has(n)) && land.z(n) < zc);
  if (!lower.length) return [];
  let low = Infinity;
  for (const n of lower) if (land.z(n) < low) low = land.z(n);
  return lower.filter((n) => land.z(n) === low).sort((a, b) => land.rankCmp(a, b));
}
// the equally lowest strictly lower neighbours of c (not in `outside`), in rank order; with nothing outside, memoised
function ways(land, c, outside) {
  if (!outside || !outside.size) {
    let w = land.waysMemo[c];
    if (w === undefined) w = land.waysMemo[c] = _ways(land, c, null);
    return w;
  }
  return _ways(land, c, outside);
}

function sinks(land) {
  const pits = new Set();
  for (let c = 0; c < land.n; c++) if (!land.onEdge(c) && !ways(land, c).length) pits.add(c);
  const seen = new Set(), out = [];
  for (const p of [...pits].sort(byNum)) {
    if (seen.has(p)) continue;
    const group = [p], todo = [p];
    seen.add(p);
    while (todo.length) {
      const c = todo.pop();
      for (const n of land.around(c)) if (pits.has(n) && !seen.has(n)) { seen.add(n); group.push(n); todo.push(n); }
    }
    out.push(group.sort(byNum));
  }
  return [out, pits];
}

function flood(land, region, pits) {
  const heap = new Heap((a, b) => land.rankCmp(a, b)), queued = new Set(region);
  const enqueue = (c) => { for (const n of land.around(c)) if (!queued.has(n)) { queued.add(n); heap.push(n); } };
  for (const c of region) enqueue(c);
  const catchment = (b) => !land.onEdge(b) && !pits.has(b) && !ways(land, b, region).length;
  while (heap.size) {
    let b = heap.pop();
    if (catchment(b)) { region.add(b); enqueue(b); continue; }
    const h = land.z(b);
    let rim = [b];
    while (heap.size && land.z(heap.top()) === h) {      // the rest of the rim at this height
      b = heap.pop();
      if (catchment(b)) { region.add(b); enqueue(b); } else rim.push(b);
    }
    rim = rim.filter((x) => !catchment(x));               // a later catchment can have made an earlier one so
    return [h, rim.sort((x, y) => land.rankCmp(x, y))];
  }
  return fail('a depression with no way out');
}

function capOf(spillZ, grounds) { let s = 0; for (const g of grounds) if (spillZ > g) s += spillZ - g; return s; }

class Depression {
  constructor(id, region, land, pits) {
    this.id = id; this.region = region; this.stock = 0; this.passed = 0;
    let lo = Infinity; for (const c of region) if (c < lo) lo = c;
    this.name = land.name(lo);
    [this.spillZ, this.spills] = flood(land, region, pits);
    this.cap = capOf(this.spillZ, [...region].map((c) => land.z(c)));
  }
}

// tie pointers that remember which nodes a deal wrote this run (the carry needs it); keys are strings, each with a struct
class Rotor {
  constructor() { this.p = new Map(); this.touched = new Set(); this.struct = new Map(); }
  get(key) { return this.p.get(key) || 0; }
  set(key, v, struct) { this.touched.add(key); this.p.set(key, v); if (struct) this.struct.set(key, struct); }
  seed(key, v, struct) { this.p.set(key, v); this.struct.set(key, struct); }        // carried in: not touched
}

// round-robin: v units over outs from the node's pointer; the pointer advances -> [[out, units > 0]]
function deal(rotor, key, struct, outs, v) {
  const k = outs.length;
  if (k === 1) return [[outs[0], v]];
  const p = rotor.get(key);
  rotor.set(key, (p + v) % k, struct);
  const out = [];
  for (let i = 0; i < k; i++) {
    const n = Math.floor((v + k - 1 - (((i - p) % k) + k) % k) / k);
    if (n) out.push([outs[i], n]);
  }
  return out;
}

function depressions(heights, opts) {
  opts = opts || {};
  const land = new Land(heights, outletsOf(heights, opts.outlets), neighboursOf(opts.neighbours));
  const [groups, pits] = sinks(land), out = {};
  for (const g of groups) {
    const d = new Depression(0, new Set(g), land, pits);
    out[d.name] = [[...d.region].sort(byNum).map((c) => [land.r(c), land.c(c)]), d.spillZ,
      d.spills.map((c) => [land.r(c), land.c(c)]), d.cap];
  }
  return out;
}

// ── the water ──────────────────────────────────────────────────────────────────────────────────────────────────────
const cellKey = (c, ws) => 'c' + c + '|' + ws.join(',');
const depKey = (id) => 'd' + id;

class Router {
  constructor(heights, keepTrace, order, outlets, neighbours) {
    this.land = new Land(heights, outlets, neighbours);
    const [groups, pits] = sinks(this.land);
    this.pits = pits;
    this.dep = new Map(); this.owner = new Map(); this.into = new Map();
    groups.forEach((g, i) => {
      const d = new Depression(i, new Set(g), this.land, pits);
      this.dep.set(i, d);
      for (const c of d.region) this.owner.set(c, i);
    });
    this.nextId = groups.length;
    this.order = order ? new Map(order.map((c, i) => [c, i])) : null;
    this.rotor = new Rotor();
    this.out = 0; this.keep = keepTrace; this.ticks = 0; this.trace = []; this.merges = [];
    this.arrivals = []; this.emitted = []; this.crossed = new Map();
    this.replaying = false; this.start = new Map(); this.plain = false; this.ticksTold = true;
    this.endsMemo = new Map(); this.nextMemo = new Map(); this.spillMemo = new Map();
  }

  name(x) { return x === OFF ? OFF : this.land.name(x); }

  replay(water) {
    const settled = new Map([...this.dep].map(([i, d]) => [i, d.stock])), out = this.out;
    for (const d of this.dep.values()) { d.stock = 0; d.passed = 0; }
    this.rotor = this.carriedIn(); this.order = null; this.out = 0; this.ticks = 0; this.trace = [];
    this.arrivals = []; this.emitted = []; this.crossed = new Map(); this.replaying = true;
    this.run(water);
    let same = this.out === out && settled.size === this.dep.size;
    for (const [i, d] of this.dep) if (settled.get(i) !== d.stock) same = false;
    if (!same) fail('the replay does not land the water where the settle did');
  }

  post(flow, frm, to, amount) {
    this.ticks += 1;
    if (this.keep) this.trace.push({ tick: this.ticks, flow, from: frm, to, amount });
  }

  live(did) { while (this.into.has(did)) did = this.into.get(did); return did; }
  full(did) { const d = this.dep.get(did); return d.stock >= d.cap; }

  ends(c, memo) {                                        // where water set down at c first comes to rest: OFF or ids
    let e = memo.get(c);
    if (e) return e;
    if (this.land.onEdge(c)) e = new Set([OFF]);
    else if (this.owner.has(c)) e = new Set([this.live(this.owner.get(c))]);
    else { e = new Set(); for (const w of ways(this.land, c)) for (const t of this.ends(w, memo)) e.add(t); }
    memo.set(c, e);
    return e;
  }

  next(d, memo) {
    const out = new Set();
    for (const s of d.spills) {
      if (this.land.onEdge(s)) out.add(OFF);
      else if (this.owner.has(s)) out.add(this.live(this.owner.get(s)));
      else for (const w of this.spillWays(d, s)) for (const t of this.ends(w, memo)) out.add(t);
    }
    return out;
  }

  spillWays(d, s) {
    const key = d.id + ',' + s;
    let w = this.spillMemo.get(key);
    if (w === undefined) { w = ways(this.land, s, d.region); this.spillMemo.set(key, w); }
    return w;
  }

  trapped(did) {
    const memo = this.endsMemo, nxt = new Map(), todo = [did], reach = new Set([did]);
    while (todo.length) {
      const x = todo.pop();
      let nx = this.nextMemo.get(x);
      if (nx === undefined) { nx = this.next(this.dep.get(x), memo); this.nextMemo.set(x, nx); }
      nxt.set(x, nx);
      for (const y of nx) {
        if (y === OFF || !this.full(y)) return null;
        if (!reach.has(y)) { reach.add(y); todo.push(y); }
      }
    }
    for (const x of reach) {                             // strongly connected: did reaches x and x reaches did
      const seen = new Set([x]), st = [x];
      while (st.length && !seen.has(did)) for (const y of nxt.get(st.pop())) if (!seen.has(y)) { seen.add(y); st.push(y); }
      if (!seen.has(did)) return null;
    }
    return reach.size > 1 ? reach : null;
  }

  merge(ids) {
    this.endsMemo = new Map(); this.nextMemo = new Map();
    const region = new Set(); let stock = 0;
    for (const i of [...ids].sort(byNum)) { for (const c of this.dep.get(i).region) region.add(c); stock += this.dep.get(i).stock; }
    const names = [...ids].map((i) => this.dep.get(i).name).sort(byStr);
    const m = new Depression(this.nextId, region, this.land, this.pits);
    m.stock = stock;
    for (const i of ids) { this.into.set(i, m.id); m.passed += this.dep.get(i).passed; this.dep.delete(i); }
    this.dep.set(m.id, m);
    this.nextId += 1;
    for (const c of m.region) this.owner.set(c, m.id);
    this.merges.push(names);
    const p = this.start.get(this.depName(m.id));
    if (p) this.rotor.set(depKey(m.id), p, { dep: m.id });
    return m.id;
  }

  // ── the carry: pointers between lot-days, by the terrain's names ──
  depName(id) {
    const d = this.dep.get(id); let low = null;
    for (const c of d.region) if (low === null || this.land.rankCmp(c, low) < 0) low = c;
    return 'lake ' + this.land.name(low) + '|' + d.spills.map((s) => this.land.name(s)).join(';');
  }
  cellName(c, ws) { return 'cell ' + this.land.name(c) + '|' + ws.map((w) => this.land.name(w)).join(';'); }
  nameOf(struct) { return struct.dep !== undefined ? this.depName(struct.dep) : this.cellName(struct.c, struct.ws); }

  carriedIn() {
    const rotor = new Rotor();
    if (!this.start.size) return rotor;
    for (const i of this.dep.keys()) { const p = this.start.get(this.depName(i)); if (p) rotor.seed(depKey(i), p, { dep: i }); }
    const C = this.land.cols;
    for (const [name, p] of this.start) {
      if (name.startsWith('cell ') && p) {
        const bar = name.indexOf('|'), head = name.slice(5, bar), tail = name.slice(bar + 1);
        const cell = (s) => { const [r, k] = s.split(',').map((x) => parseInt(x, 10)); return r * C + k; };
        const c = cell(head), ws = tail.split(';').map(cell);
        rotor.seed(cellKey(c, ws), p, { c, ws });
      }
    }
    return rotor;
  }

  carriedOut() {
    const memo = new Map(), out = {}, here = new Map(), land = this.land;
    for (let c = 0; c < land.n; c++) {
      if (!land.onEdge(c) && !this.owner.has(c)) {
        const ws = ways(land, c);
        if (ws.length > 1) here.set(this.cellName(c, ws), { key: cellKey(c, ws), ws, d: null });
      }
    }
    for (const [i, d] of this.dep) {
      if (d.stock >= d.cap) {
        if (d.spills.length > 1) here.set(this.depName(i), { key: depKey(i), d });
        for (const sp of d.spills) {
          if (!land.onEdge(sp) && !this.owner.has(sp)) {
            const ws = ways(land, sp, d.region);
            if (ws.length > 1) here.set(this.cellName(sp, ws), { key: cellKey(sp, ws), ws, d: null });
          }
        }
      }
    }
    const decides = (name) => {
      const h = here.get(name);
      if (!h) return false;
      let places;
      if (h.d) places = this.next(h.d, memo);
      else { places = new Set(); for (const w of h.ws) for (const t of this.ends(w, memo)) places.add(t); }
      return places.size > 1;
    };
    const names = new Set(this.start.keys());
    for (const k of this.rotor.touched) names.add(this.nameOf(this.rotor.struct.get(k)));
    for (const name of names) {
      const p = decides(name) ? this.rotor.get(here.get(name).key) : (this.start.get(name) || 0);
      if (p) out[name] = p;
    }
    const sorted = {};
    for (const k of Object.keys(out).sort(byStr)) sorted[k] = out[k];
    return sorted;
  }

  // the heap key of a node: cells before depressions; cells high to low in the settle, low to high in the replay
  nodeCmp() {
    const land = this.land, order = this.order, up = this.replaying || !!order;
    const key = (node) => {
      if (node.kind === 'dep') return [1, node.x, 0, 0];
      const z = land.z(node.x);
      return [0, order ? (order.get(node.x) || 0) : 0, up ? z : -z, node.x];
    };
    return (a, b) => {
      const p = a.k || (a.k = key(a)), q = b.k || (b.k = key(b));
      for (let i = 0; i < 4; i++) if (p[i] !== q[i]) return p[i] < q[i] ? -1 : 1;
      return 0;
    };
  }

  // the same pour with nobody asking where each drop set out from. A tie deals out whole units round and round from its pointer, so all of a square's water dealt at once lands where it does origin by origin: only the trace and
  // the count of transfers can tell. One number waits at a square in place of a list of every square above it, which is most of a big pour's time
  // The highest thing waiting goes first, square or lake (a lake stands at its rim), in the settle and the replay alike: so a lake has all its water before it spills, and isn't filled and spilled again for each stream that finds it. Any order
  // gives the same answer (AGENTS.md, 3 and 5); a caller's own `order` is still kept to. On 320 by 320 squares of hills that's 0.75 million turns in place of 5.3
  runPlain(water) {
    if (!this.replaying) this.rotor = this.carriedIn();
    const land = this.land, owner = this.owner, C = land.cols, n = land.n, waits = new Float64Array(n), deps = new Map(), ran = new Float64Array(n), into = new Map(), at = this.order, up = !!at, zs = land.zs;
    const first = at ? (a, b) => (at.get(a) || 0) - (at.get(b) || 0) || (up ? zs[a] - zs[b] : zs[b] - zs[a]) || a - b : up ? (a, b) => zs[a] - zs[b] || a - b : (a, b) => zs[b] - zs[a] || a - b, cells = new Heap(first), lakes = new Heap((a, b) => b[0] - a[0] || a[1] - b[1]);
    const rim = (x) => { const d = up ? null : this.dep.get(x); return d ? d.spillZ : 0; };
    const cell = (x, v) => { if (v > 0) { if (waits[x] === 0) cells.push(x); waits[x] += v; } }, dep = (x, v) => { if (v > 0) { if (!deps.has(x)) lakes.push([rim(x), x]); deps.set(x, (deps.get(x) || 0) + v); } };
    const comes = (did, x, v) => { let m = into.get(did); if (!m) into.set(did, m = new Map()); m.set(x, (m.get(x) || 0) + v); dep(did, v); };
    for (let c = 0; c < n; c++) cell(c, water[Math.floor(c / C)][c % C]);
    while (cells.size || lakes.size) {
      if (cells.size && (up || !lakes.size || zs[cells.top()] >= lakes.top()[0])) {
        const x = cells.pop(), v = waits[x]; waits[x] = 0;
        if (land.onEdge(x)) { ran[x] += v; this.out += v; }
        else if (owner.has(x)) comes(this.live(owner.get(x)), x, v);
        else { const ws = ways(land, x); ran[x] += v; if (ws.length === 1) cell(ws[0], v); else for (const [w, k] of deal(this.rotor, cellKey(x, ws), { c: x, ws }, ws, v)) cell(w, k); }
        continue;
      }
      const x = lakes.pop()[1], v = deps.get(x); deps.delete(x);
      if (!this.dep.has(x)) { dep(this.live(x), v); continue; }
      const d = this.dep.get(x); d.stock += v; if (d.stock <= d.cap) continue;
      const excess = d.stock - d.cap; d.stock = d.cap; const ring = this.trapped(x); if (ring && this.replaying) fail('water trapped on the replay through the settled network');
      if (ring) { dep(this.merge(ring), excess); continue; }
      d.passed += excess;
      for (const [s, k] of deal(this.rotor, depKey(x), { dep: x }, d.spills, excess)) {
        this.emitted.push([x, s, k]);
        if (land.onEdge(s)) { ran[s] += k; this.out += k; }
        else if (owner.has(s)) comes(this.live(owner.get(s)), s, k);
        else { const ws = this.spillWays(d, s); ran[s] += k; if (ws.length === 1) cell(ws[0], k); else for (const [w, m] of deal(this.rotor, cellKey(s, ws), { c: s, ws }, ws, k)) cell(w, m); }
      }
    }
    for (let c = 0; c < n; c++) if (ran[c]) this.crossed.set(c, ran[c]);
    for (const [did, m] of into) for (const [x, v] of m) this.arrivals.push([did, x, v]);
  }

  run(water) {
    if (this.plain) return this.runPlain(water);
    if (!this.replaying) this.rotor = this.carriedIn();
    const pending = new Map(), heap = new Heap(this.nodeCmp());
    const land = this.land, owner = this.owner, crossed = this.crossed, C = land.cols;
    const addTo = (m, k, v) => m.set(k, (m.get(k) || 0) + v);
    const give = (kind, x, v, origin) => {
      if (v <= 0) return;
      const nk = kind === 'cell' ? x : -1 - x;
      const p = pending.get(nk);
      if (p === undefined) { heap.push({ kind, x }); pending.set(nk, new Map([[origin, v]])); }
      else addTo(p, origin, v);
    };
    const arrive = (x, o, v) => { if (o !== x) this.post('route', this.name(o), this.name(x), v); };
    for (let c = 0; c < land.n; c++) give('cell', c, water[Math.floor(c / C)][c % C], c);
    while (heap.size) {
      const node = heap.pop(), x = node.x;
      const nk = node.kind === 'cell' ? x : -1 - x, parts = pending.get(nk);
      pending.delete(nk);
      if (node.kind === 'dep' && !this.dep.has(x)) {     // merged away while it waited: its water joins the merge
        for (const [o, v] of parts) give('dep', this.live(x), v, o);
        continue;
      }
      if (node.kind === 'cell') {
        const origins = parts.size === 1 ? [...parts.keys()] : [...parts.keys()].sort((a, b) => land.rankCmp(a, b));
        for (const o of origins) {
          const v = parts.get(o);
          if (land.onEdge(x)) {
            addTo(crossed, x, v);
            arrive(x, o, v);
            this.post('runoff-out', this.name(x), OFF, v);
            this.out += v;
          } else if (owner.has(x)) {
            const did = this.live(owner.get(x));
            arrive(x, o, v);
            this.post('pond-fill', this.name(x), 'lake@' + this.dep.get(did).name, v);
            this.arrivals.push([did, x, v]);
            give('dep', did, v, x);
          } else {
            const ws = ways(land, x);
            addTo(crossed, x, v);
            if (ws.length === 1) give('cell', ws[0], v, o);
            else for (const [w, n] of deal(this.rotor, cellKey(x, ws), { c: x, ws }, ws, v)) give('cell', w, n, o);
          }
        }
        continue;
      }
      let v = 0; for (const u of parts.values()) v += u;
      const d = this.dep.get(x);
      d.stock += v;
      if (d.stock <= d.cap) continue;
      const excess = d.stock - d.cap;
      d.stock = d.cap;
      const ring = this.trapped(x);
      if (ring && this.replaying) fail('water trapped on the replay through the settled network');
      if (ring) { const m = this.merge(ring); give('dep', m, excess, 'lake ' + m); continue; }
      d.passed += excess;
      for (const [s, n] of deal(this.rotor, depKey(x), { dep: x }, d.spills, excess)) {
        this.post('spill', 'lake@' + d.name, this.name(s), n);
        this.emitted.push([x, s, n]);
        if (land.onEdge(s)) {
          addTo(crossed, s, n);
          this.post('runoff-out', this.name(s), OFF, n);
          this.out += n;
        } else if (owner.has(s)) {
          const did = this.live(owner.get(s));
          this.post('pond-fill', this.name(s), 'lake@' + this.dep.get(did).name, n);
          this.arrivals.push([did, s, n]);
          give('dep', did, n, s);
        } else {
          const ws = this.spillWays(d, s);
          addTo(crossed, s, n);
          if (ws.length === 1) give('cell', ws[0], n, s);
          else for (const [w, m] of deal(this.rotor, cellKey(s, ws), { c: s, ws }, ws, n)) give('cell', w, m, s);
        }
      }
    }
  }

  // ── the passing water: where water ran, read off the run and the settled state ──
  passing(levelAt) {
    const land = this.land, cells = new Map(), rot = new Rotor(), into = new Map();
    const addTo = (m, k, v) => m.set(k, (m.get(k) || 0) + v);
    for (const [c, v] of this.crossed) addTo(cells, c, v);
    for (const [did, x, v] of this.arrivals) {
      const live = this.live(did), d = this.dep.get(live);
      addTo(into, live, v);
      let wet = false; for (const c of d.region) if (levelAt.has(c)) { wet = true; break; }
      if (wet) {                                         // down the dry ground to the water
        const todo = [[x, v]];
        while (todo.length) {
          const [c, u] = todo.pop();
          if (levelAt.has(c)) continue;
          addTo(cells, c, u);
          let ws = ways(land, c).filter((w) => d.region.has(w));
          if (!ws.length) ws = land.around(c).filter((w) => d.region.has(w));
          for (const e of deal(rot, 'down' + c + '|' + ws.join(','), null, ws, u)) todo.push(e);
        }
      } else {                                           // across a dry flat to the exit it is dealt
        addTo(cells, x, v);
        for (const [s, n] of deal(rot, 'flat' + live, null, d.spills, v)) {
          const path = this.toward(d.region, x, s);
          for (let j = 1; j < path.length; j++) addTo(cells, path[j], n);
        }
      }
    }
    for (const [did, s, n] of this.emitted) {
      const d = this.dep.get(this.live(did));
      let wet = false; for (const c of d.region) if (levelAt.has(c)) { wet = true; break; }
      if (wet) for (const c of this.shelf(d, s, levelAt)) addTo(cells, c, n);
    }
    for (const d of this.dep.values()) if ((into.get(d.id) || 0) !== d.stock + d.passed) fail('a depression that does not balance its passing water');
    const grid = [];
    for (let r = 0; r < land.rows; r++) grid.push(new Array(land.cols).fill(0));
    for (const [c, v] of cells) if (!levelAt.has(c)) grid[land.r(c)][land.c(c)] = v;
    return grid;
  }

  toward(region, start, target) {                        // breadth-first inside region, start -> beside target
    const land = this.land, rk = (a, b) => land.rankCmp(a, b);
    const goal = new Set(); for (const c of region) if (land.around(c).includes(target)) goal.add(c);
    const prev = new Map([[start, null]]);
    let ring = [start];
    while (ring.length && !ring.some((c) => goal.has(c))) {
      const nxt = [];
      for (const c of ring) for (const n of land.around(c).slice().sort(rk)) if (region.has(n) && !prev.has(n)) { prev.set(n, c); nxt.push(n); }
      ring = nxt.sort(rk);
    }
    let end = start, found = false;
    for (const c of ring) if (goal.has(c) && (!found || rk(c, end) < 0)) { end = c; found = true; }
    const path = [];
    for (let e = end; e !== null; e = prev.get(e)) path.push(e);
    return path.reverse();
  }

  shelf(d, s, levelAt) {
    const land = this.land, own = new Set(), dry = new Set();
    for (const c of d.region) (levelAt.has(c) ? own : dry).add(c);
    if (land.around(s).some((n) => own.has(n))) return [];
    const starts = [...dry].filter((c) => land.around(c).some((n) => own.has(n))).sort((a, b) => land.rankCmp(a, b));
    let best = null;
    for (const c of starts) {
      const p = this.toward(dry, c, s);
      if (land.around(p[p.length - 1]).includes(s) && (best === null || p.length < best.length)) best = p;
    }
    if (best === null) fail('a full depression with no dry way to its spill cell');
    return best;
  }

  answer(total, passing) {
    const land = this.land, levelAt = new Map();
    for (const d of this.dep.values()) {
      if (d.stock === 0) continue;
      const grounds = [...d.region].map((c) => land.z(c));
      const level = d.stock === d.cap ? qInt(d.spillZ) : levelFor(d.stock, grounds);
      if (!qEq(heldAt(level, grounds), qInt(d.stock))) fail('a level that does not hold its stock');
      for (const c of d.region) {
        if (qCmpInt(level, land.z(c)) > 0) {
          if (levelAt.has(c)) fail('one cell under two depressions');
          levelAt.set(c, level);
        }
      }
    }
    const depth = [];
    for (let r = 0; r < land.rows; r++) depth.push(new Array(land.cols).fill('0'));
    const lakes = [], done = new Set();
    for (const start of [...levelAt.keys()].sort(byNum)) {
      if (done.has(start)) continue;
      const level = levelAt.get(start), body = [], todo = [start];
      done.add(start);
      while (todo.length) {
        const c = todo.pop();
        body.push(c);
        for (const n of land.around(c)) {
          if (levelAt.has(n) && !done.has(n)) {
            if (!qEq(levelAt.get(n), level)) fail('touching water at two levels');
            done.add(n); todo.push(n);
          }
        }
      }
      body.sort(byNum);
      const stock = heldAt(level, body.map((c) => land.z(c)));
      if (stock[1] !== 1n) fail('a lake of fractional stock');
      let rim = false;
      for (const c of body) for (const n of land.around(c)) if (!levelAt.has(n) && qCmpInt(level, land.z(n)) === 0) rim = true;
      for (const c of body) depth[land.r(c)][land.c(c)] = qStr(qSubInt(level, land.z(c)));
      lakes.push({ cells: body.map((c) => [land.r(c), land.c(c)]), stock: Number(stock[0]), level: qStr(level), at_rim: rim });
    }
    let held = 0; for (const x of lakes) held += x.stock;
    if (held + this.out !== total) fail('water was made or lost');
    if (this.keep) {
      let fill = 0, spill = 0, gone = 0;
      for (const p of this.trace) { if (p.flow === 'pond-fill') fill += p.amount; else if (p.flow === 'spill') spill += p.amount; else if (p.flow === 'runoff-out') gone += p.amount; }
      if (fill - spill !== held || gone !== this.out) fail('the trace does not balance');
    }
    const res = { router: 'flow-route', version: VERSION, water_in: total, out: this.out, lakes, depth, ticks: this.ticks };
    if (!this.ticksTold) delete res.ticks;
    if (passing) res.passing = this.passing(levelAt);
    if (this.keep) {
      res.trace = this.trace;
      res.merges = this.merges.slice().sort((a, b) => {
        for (let i = 0; i < Math.min(a.length, b.length); i++) { const c = byStr(a[i], b[i]); if (c) return c; }
        return a.length - b.length;
      });
    }
    return res;
  }
}

function settle(heights, water, opts) {
  opts = opts || {};
  validate(heights, water);
  const passing = opts.passing === undefined ? true : opts.passing;
  if (typeof passing !== 'boolean') throw new CaseError('passing is True or False, not ' + JSON.stringify(passing));
  const ticks = opts.ticks === undefined ? true : opts.ticks;      // false: the count of transfers is left out, and nobody follows each drop from where it fell
  if (typeof ticks !== 'boolean') throw new CaseError('ticks is True or False, not ' + JSON.stringify(ticks));
  const outlets = outletsOf(heights, opts.outlets), nb = neighboursOf(opts.neighbours);
  const C = heights[0].length;
  const order = opts.order ? opts.order.map((c) => c[0] * C + c[1]) : null;
  const r = new Router(heights, !!opts.trace, order, outlets, nb);
  r.plain = !ticks && !passing && !opts.trace;             // the passing water crosses a flat lake arrival by arrival, from one pointer, so it needs them in their order
  r.ticksTold = ticks;
  const pointers = opts.pointers;
  if (pointers !== undefined && pointers !== null) {
    for (const [name, p] of Object.entries(pointers)) {
      if (!whole(p) || p < 0) throw new CaseError('a carried pointer that is not one: ' + JSON.stringify(name) + ': ' + JSON.stringify(p));
      safe(p, 'a carried pointer');
    }
    r.start = new Map(Object.entries(pointers));
  }
  r.run(water);
  r.replay(water);
  let total = 0; for (const row of water) for (const x of row) total += x;
  const res = r.answer(total, passing);
  if (pointers !== undefined && pointers !== null) res.pointers = r.carriedOut();
  return res;
}

// ── the reading ────────────────────────────────────────────────────────────────────────────────────────────────────
const COVER = /^[a-z0-9-]{1,32}$/;

function reading(heights, storm, covers, opts) {
  opts = opts || {};
  if (opts.neighbours !== undefined && opts.neighbours !== null) throw new CaseError('the reading runs on four neighbours, as terrain does: leave neighbours out');
  const sideM = opts.side_m === undefined ? 1 : opts.side_m, perM = opts.per_m === undefined ? 1 : opts.per_m;
  for (const [name, v] of [['side_m', sideM], ['per_m', perM]]) {
    if (!whole(v) || v < 1 || v > SCALE_MAX) throw new CaseError(name + ' is a whole number from 1 to ' + SCALE_MAX);
  }
  const zeros = isArr(heights) ? heights.map((row) => (isArr(row) ? row.map(() => 0) : [])) : [];
  validate(heights, zeros);
  const rows = heights.length, cols = heights[0].length;
  if (!isArr(covers) || covers.length !== rows || !covers.every((row) => isArr(row) && row.length === cols)) throw new CaseError('covers has the same shape as heights');
  if (!covers.every((row) => row.every((x) => typeof x === 'string' && COVER.test(x)))) throw new CaseError("every cover is a name of 1 to 32 characters from a-z, 0-9 and '-'");
  const pour = isArr(storm) ? storm : heights.map((row) => row.map(() => storm));
  validate(heights, pour);                               // v8: one depth or a grid, it is water like any other
  const r = new Router(heights, false, null, outletsOf(heights, opts.outlets), 4);
  r.plain = true;                                        // the reading never says how many transfers there were
  r.run(pour.map((row) => row.slice()));
  for (;;) {                                             // exactly-full rings the settle left apart: merge them
    let ring = null;
    for (const i of [...r.dep.keys()].sort(byNum)) { if (r.full(i)) { ring = r.trapped(i); if (ring) break; } }
    if (!ring) break;
    r.merge(ring);
  }
  const land = r.land, owner = new Map();
  for (const [c, i] of r.owner) owner.set(c, r.live(i));
  const allCells = []; for (let c = 0; c < land.n; c++) allCells.push(c);
  const cover = (c) => covers[land.r(c)][land.c(c)];

  const term = new Map();                                // where water set down at each cell first comes to rest
  for (const c of allCells.slice().sort((a, b) => land.rankCmp(a, b))) {
    if (land.onEdge(c)) term.set(c, [OFF]);
    else if (owner.has(c)) term.set(c, [owner.get(c)]);
    else {
      const w = ways(land, c);
      if (!w.length) fail('an interior cell with no way down outside every depression');
      const u = new Set(); for (const x of w) for (const t of term.get(x)) u.add(t);
      term.set(c, [...u].sort(byStr));
    }
  }
  const spillTerms = (i, s) => {
    if (land.onEdge(s)) return [OFF];
    if (owner.has(s)) return [owner.get(s)];
    const out = []; for (const w of ways(land, s, r.dep.get(i).region)) for (const t of term.get(w)) out.push(t);
    return out;
  };
  const full = [...r.dep.keys()].filter((i) => r.full(i)).sort(byNum);
  const feeds = new Map();
  for (const i of full) for (const s of r.dep.get(i).spills) for (const t of spillTerms(i, s)) {
    if (!feeds.has(t)) feeds.set(t, new Set());
    feeds.get(t).add(i);
  }
  const reach = new Set(), todo = [OFF];                 // reverse search from the point over full depressions
  while (todo.length) {
    for (const i of [...(feeds.get(todo.pop()) || [])].sort(byStr)) if (!reach.has(i)) { reach.add(i); todo.push(i); }
  }
  const drains = (c) => term.get(c).some((t) => t === OFF || reach.has(t));

  const cells = {};
  for (const c of allCells) if (drains(c)) { const k = cover(c); cells[k] = (cells[k] || 0) + 1; }
  let stored = 0; for (const i of reach) stored += r.dep.get(i).stock;

  const names = [...new Set(covers.flat())].sort(byStr);
  const bit = new Map(names.map((n, j) => [n, 1n << BigInt(j)]));
  const cb = (c) => bit.get(cover(c));

  // depressions on the contributing area that spill into each other stand as one body (Tarjan)
  const into = new Map();
  for (const i of reach) {
    const u = new Set(); for (const s of r.dep.get(i).spills) for (const t of spillTerms(i, s)) if (reach.has(t)) u.add(t);
    into.set(i, [...u].sort(byStr));
  }
  const comp = new Map(), low = new Map(), idx = new Map(), stk = [], onstk = new Set();
  let counter = 0;
  for (const root of [...reach].sort(byStr)) {
    if (idx.has(root)) continue;
    const work = [[root, 0]];
    while (work.length) {
      const [v, k] = work.pop();
      if (k === 0) { idx.set(v, counter); low.set(v, counter); counter += 1; stk.push(v); onstk.add(v); }
      const iv = into.get(v);
      if (k < iv.length) {
        work.push([v, k + 1]);
        const u = iv[k];
        if (!idx.has(u)) work.push([u, 0]);
        else if (onstk.has(u)) low.set(v, Math.min(low.get(v), idx.get(u)));
        continue;
      }
      for (const u of iv) if (onstk.has(u) && idx.get(u) > idx.get(v)) low.set(v, Math.min(low.get(v), low.get(u)));
      if (low.get(v) === idx.get(v)) {
        const members = [];
        for (;;) { const u = stk.pop(); onstk.delete(u); members.push(u); if (u === v) break; }
        const key = members.slice().sort(byStr)[0];
        for (const u of members) comp.set(u, key);
      }
    }
  }
  const body = new Map();
  for (const i of reach) {
    const k = comp.get(i);
    if (!body.has(k)) body.set(k, new Set());
    for (const c of r.dep.get(i).region) body.get(k).add(c);
  }
  const inside = (k, c) => term.get(c).some((t) => reach.has(t) && comp.get(t) === k);

  for (const i of [...reach].sort(byStr)) {             // the dry cells water crosses between one body's depressions
    const k = comp.get(i), B = body.get(k);
    for (const s0 of r.dep.get(i).spills) {
      if (!spillTerms(i, s0).some((t) => reach.has(t) && comp.get(t) === k) || land.onEdge(s0)) continue;
      const st = [[s0, true]];
      while (st.length) {
        const [x, first] = st.pop();
        if (owner.has(x) || (B.has(x) && !first)) continue;
        B.add(x);
        for (const w of (first ? ways(land, x, r.dep.get(i).region) : ways(land, x))) if (!B.has(w) && inside(k, w)) st.push([w, false]);
      }
    }
  }
  const exits = new Map();
  const addExit = (k, s) => { if (!exits.has(k)) exits.set(k, new Set()); exits.get(k).add(s); };
  for (const i of reach) {
    const k = comp.get(i);
    for (const s of r.dep.get(i).spills) if (spillTerms(i, s).some((t) => t === OFF || (reach.has(t) && comp.get(t) !== k))) addExit(k, s);
    for (const x of body.get(k)) if (!owner.has(x) && ways(land, x).some((w) => drains(w) && !inside(k, w))) addExit(k, x);
  }

  const crossing = new Map();
  const cross = (k, s) => {                              // shortest route over body k to its exit s: cell -> [n, covers]
    const key = k + '|' + s;
    let got = crossing.get(key);
    if (got) return got;
    const B = body.get(k), region = (c) => c !== s && B.has(c);
    got = new Map(); const q = [];
    for (const n of land.around(s).slice().sort(byNum)) if (region(n) && !got.has(n)) { got.set(n, [1, cb(n)]); q.push(n); }
    for (let qi = 0; qi < q.length; qi++) {
      const c = q[qi], [n0, m0] = got.get(c);
      for (const n of land.around(c)) if (region(n) && !got.has(n)) { got.set(n, [n0 + 1, m0 | cb(n)]); q.push(n); }
    }
    crossing.set(key, got);
    return got;
  };
  const exitDrains = (k, s) => {
    if (land.onEdge(s)) return true;
    if (owner.has(s)) { const j = owner.get(s); return reach.has(j) && comp.get(j) !== k; }
    return ways(land, s, body.get(k)).some(drains);
  };
  const better = (a, b) => b === null || a[0] > b[0] || (a[0] === b[0] && a[1] > b[1]);

  // nodes: {t:'c', c} a cell; {t:'s', k, s} body k's exit s. Keys are strings.
  const nkey = (nd) => (nd.t === 'c' ? 'c' + nd.c : 's' + nd.k + '|' + nd.s);
  const memo = new Map();
  const succ = (nd) => {
    if (nd.t === 'c') {
      const c = nd.c;
      if (land.onEdge(c)) return [];
      if (owner.has(c)) {
        const k = comp.get(owner.get(c));
        return [...(exits.get(k) || [])].sort((a, b) => land.rankCmp(a, b)).filter((s) => exitDrains(k, s)).map((s) => ({ t: 's', k, s }));
      }
      return ways(land, c).filter(drains).map((w) => ({ t: 'c', c: w }));
    }
    const { k, s } = nd;
    if (land.onEdge(s)) return [];
    if (owner.has(s)) return [{ t: 'c', c: s }];
    return ways(land, s, body.get(k)).filter(drains).map((w) => ({ t: 'c', c: w }));
  };
  const compute = (nd) => {
    const nxt = succ(nd);
    if (nd.t === 'c') {
      const c = nd.c;
      if (!nxt.length) return [1, land.z(c), cb(c)];
      let best = null;
      if (owner.has(c)) {
        for (const sn of nxt) {
          const got = cross(sn.k, sn.s).get(c);
          if (got === undefined) continue;
          const [L, ez, m] = memo.get(nkey(sn)), cand = [got[0] + L, ez, got[1] | m];
          if (better(cand, best)) best = cand;
        }
      } else {
        for (const w of nxt) {
          const [L, ez, m] = memo.get(nkey(w)), cand = [1 + L, ez, cb(c) | m];
          if (better(cand, best)) best = cand;
        }
      }
      if (best === null) fail('a contributing cell with no route to the point');
      return best;
    }
    const s = nd.s;
    if (!nxt.length) return [1, land.z(s), cb(s)];
    if (nxt[0].t === 'c' && nxt[0].c === s) return memo.get(nkey(nxt[0]));
    let best = null;
    for (const w of nxt) {
      const [L, ez, m] = memo.get(nkey(w)), cand = [1 + L, ez, cb(s) | m];
      if (better(cand, best)) best = cand;
    }
    return best;
  };
  const value = (start) => {
    const stack = [start], on = new Set();
    while (stack.length) {
      const nd = stack[stack.length - 1], key = nkey(nd);
      if (memo.has(key)) { stack.pop(); on.delete(key); continue; }
      const missing = succ(nd).filter((x) => !memo.has(nkey(x)));
      if (missing.length) {
        if (on.has(key)) fail('a route that returns to where it was');
        on.add(key);
        for (const x of missing) { if (on.has(nkey(x))) fail('a route that returns to where it was'); stack.push(x); }
        continue;
      }
      memo.set(key, compute(nd));
      on.delete(key);
      stack.pop();
    }
    return memo.get(nkey(start));
  };

  let top = null;
  for (const c of allCells) {
    if (!drains(c)) continue;
    const [L, ez, m] = value({ t: 'c', c });
    let start = land.z(c);
    if (owner.has(c) && r.dep.get(owner.get(c)).spillZ > start) start = r.dep.get(owner.get(c)).spillZ;
    if (start < ez) fail('a route that ends above where it starts');
    const key = [L, -(start - ez)];
    if (top === null || key[0] > top.key[0] || (key[0] === top.key[0] && key[1] > top.key[1])) top = { key, L, d: start - ez, m };
  }
  const outCells = {};
  for (const k of Object.keys(cells).sort(byStr)) outCells[k] = cells[k];
  return { cells: outCells, stored, path: { m: top.L * sideM, drop: Math.floor(top.d / perM), drop_units: top.d, per_m: perM, covers: names.filter((n) => (top.m & bit.get(n)) !== 0n) } };
}

// ── canonical JSON (Python's json.dumps(sort_keys=True, separators=(",", ":"), ensure_ascii=False)) ──────────────────
function canonical(x) {
  if (x === null || typeof x !== 'object') return JSON.stringify(x);
  if (isArr(x)) return '[' + x.map(canonical).join(',') + ']';
  return '{' + Object.keys(x).sort(byStr).map((k) => JSON.stringify(k) + ':' + canonical(x[k])).join(',') + '}';
}

const SELFTEST = [
  ['a hollow below its lip holds everything (the below-lip control)', [[9, 9, 9], [9, 0, 9], [9, 9, 9]], [[0, 0, 0], [0, 7, 0], [0, 0, 0]], 0, [[7, '7']]],
  ['at the spill exactly the excess leaves (the at-spill case)', [[9, 9, 9], [9, 0, 9], [9, 9, 9]], [[0, 0, 0], [0, 12, 0], [0, 0, 0]], 3, [[9, '9']]],
  ['rain on the edge leaves', [[1, 1], [1, 1]], [[2, 0], [0, 3]], 5, []],
  ['two hollows over a sill fill as one', [[9, 9, 9, 9, 9], [9, 0, 5, 0, 9], [9, 9, 9, 9, 9]], [[0, 0, 0, 0, 0], [0, 20, 0, 0, 0], [0, 0, 0, 0, 0]], 0, [[20, '25/3']]],
  ['a perched pond spills down into a lower one', [[9, 9, 9, 9, 9], [9, 6, 4, 0, 9], [9, 9, 9, 9, 9]], [[0, 0, 0, 0, 0], [0, 3, 0, 0, 0], [0, 0, 0, 0, 0]], 0, [[3, '3']]],
];

function selftest(log) {
  log = log || ((s) => console.log(s));
  let bad = 0;
  for (const [name, h, w, out, lakes] of SELFTEST) {
    const r = settle(h, w, { trace: true });
    const got = JSON.stringify([r.out, r.lakes.map((x) => [x.stock, x.level])]);
    const ok = got === JSON.stringify([out, lakes]) && canonical(settle(h, w)) === canonical(settle(h, w));
    log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ' — got ' + got));
    bad += ok ? 0 : 1;
  }
  log('flow-route.js selftest: ' + (SELFTEST.length - bad) + '/' + SELFTEST.length);
  return bad === 0 ? 0 : 1;
}

function main(argv) {
  const fs = require('fs');
  if (argv[0] === '--selftest') return selftest();
  if (argv.length !== 2 || !['settle', 'trace', 'reading'].includes(argv[0])) {
    const asked = argv.length === 1 && (argv[0] === '--help' || argv[0] === '-h'); (asked ? process.stdout : process.stderr).write('usage: node flow-route.js settle|trace|reading CASE.json · node flow-route.js --selftest\n');
    return asked ? 0 : 2;
  }
  try {
    let text;
    try { text = fs.readFileSync(argv[1], 'utf8'); } catch (e) { throw new CaseError(String(e.message)); }
    let kase;
    try { kase = JSON.parse(text); } catch (e) { throw new CaseError('not JSON: ' + e.message); }
    if (!kase || typeof kase !== 'object' || isArr(kase)) throw new CaseError('a case is a JSON object with heights and water');
    if (argv[0] === 'reading') {
      const extra = Object.keys(kase).filter((k) => !['heights', 'storm', 'covers', 'outlets', 'side_m', 'per_m', 'neighbours'].includes(k)).sort(byStr);
      if (extra.length) throw new CaseError('a reading case has no field ' + JSON.stringify(extra[0]));
      process.stdout.write(canonical(reading(kase.heights, kase.storm, kase.covers,
        { outlets: kase.outlets, side_m: kase.side_m, per_m: kase.per_m, neighbours: kase.neighbours })) + '\n');
      return 0;
    }
    const ptr = kase.pointers;
    if (ptr !== undefined && ptr !== null && (typeof ptr !== 'object' || isArr(ptr))) throw new CaseError('pointers is a JSON object of carried tie pointers');
    process.stdout.write(canonical(settle(kase.heights, kase.water,
      { trace: argv[0] === 'trace', pointers: ptr, outlets: kase.outlets, neighbours: kase.neighbours })) + '\n');
  } catch (e) {
    if (e instanceof CaseError) { process.stderr.write('flow-route: ' + e.message + '\n'); return 2; }
    throw e;
  }
  return 0;
}

const api = { VERSION, PRINTED_EDGE, JS_EDGE, OFF, SCALE_MAX, CaseError, settle, reading, depressions, canonical, selftest };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts['flow-route'] = api; }
// exitCode, never process.exit(): exit() ends node before a piped stdout drains (lattice D9)
if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) process.exitCode = main(process.argv.slice(2));
})();
