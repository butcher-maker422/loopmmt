#!/usr/bin/env node
/* lattice.js — a dependency-free gift that holds one lot's ground and its
   solid blocks on one integer grid and answers what fills any cell.

   WHY THIS EXISTS. A building game that draws its world on one grid and
   simulates it on another pays for the seam in every algorithm that crosses
   it (StarCraft redrew Warcraft's square tiles isometric and kept the square
   engine; its pathing needed a map sixteen times finer). This gift is the one
   grid: terrain is the solid below the surface, buildings are the solid a
   player adds, and ONE occupancy function answers both. Every column holds
   sorted runs of filled heights; the ground is the column's bottom run.

   THE GRID. A lot is `side` x `side` columns, addressed (r, c) with
   0 <= r, c < side, row-major (heights[r][c], the shape a terrain heightfield
   already has). Heights are signed whole blocks on the lot's datum, inside a
   declared band [zMin, zMax]. Column (r, c)'s ground fills [zMin, h): h = zMin
   means no ground; a basin may be dug below the datum. A solid run fills
   [lo, hi) for one owner, never below the ground and never over another run.

   TWO GRAINS. The block is the native grain. A story is four blocks on every
   axis: story(z) = floor(z / 4), negatives included (z = -1 is story -1), and
   storyBox(i, j, k) is the 4 x 4 x 4 block box it names.

   THE LOT'S SIDE. A named area becomes the whole number of blocks nearest its
   square root, computed exactly on rationals (BigInt), never in floating
   point: a quarter acre (1,011.71 m2) is 32 a side, 100 acres 636. A tie
   (the root exactly n + 1/2) goes to the larger side. The acre is exactly
   316160658/78125 m2 (the international foot, 381/1250 m, squared, times
   43,560).

   ONE MOVE AT A TIME, OR A WHOLE ACT. An edit is an intent checked against
   the lattice it meets, refused by name when it does not apply:
     {"op":"ground","r":R,"c":C,"h":H}                  set a column's ground
     {"op":"fill","r":R,"c":C,"lo":L,"hi":H,"owner":O}   fill [L, H) for O
     {"op":"clear","r":R,"c":C,"lo":L,"hi":H,"owner":O}  empty O's blocks there
   apply(lattice, edits) is atomic: every edit lands, or none does and the
   refusal names the edit's index. replay(genesis, acts) folds a list of acts.
   Nothing is mutated in place: every call returns a new lattice.

   EDGE: lattice holds one lot's ground heights and solid blocks on one integer
   grid and answers what fills any cell; it does NOT decide where a building may
   stand or what holds it up (that is a placement and a support rule), does NOT
   move water, does NOT draw, and does NOT know a place, a calendar, or any unit
   but the block and the acre.

   Zero dependencies. MIT. Node or browser. The CLI's --hash uses node's own
   crypto; the module functions never hash, read a clock, or touch a file.
*/
'use strict';
(() => {      // walled off, so two Gifts on one page don't meet

const VERSION = 1;
const STORY = 4;                       // blocks per story, every axis
const SIDE_MAX = 4096;                 // resource bound on a side (the Plat's cap is 636)
const Z_LIMIT = 1 << 20;               // resource bound on |z|
const RUNS_MAX = 256;                  // resource bound on solid runs per column
const ACRE = [316160658n, 78125n];     // m2 per acre, exact
const OWNER = /^[a-z0-9][a-z0-9._-]{0,63}$/;
const RESERVED = 'ground';

function no(reason, extra) { return Object.assign({ ok: false, reason }, extra || {}); }
function isInt(x) { return Number.isSafeInteger(x); }

/* ---------- exact rationals (BigInt) ---------- */
function gcd(a, b) { a = a < 0n ? -a : a; b = b < 0n ? -b : b; while (b) { [a, b] = [b, a % b]; } return a; }
function rat(n, d) { if (d < 0n) { n = -n; d = -d; } const g = gcd(n, d) || 1n; return [n / g, d / g]; }
function parseRat(s) {
  if (typeof s !== 'string' || !/^[0-9]{1,30}(\/[1-9][0-9]{0,29})?$/.test(s)) return null;
  const [n, d] = s.split('/');
  return rat(BigInt(n), BigInt(d || '1'));
}
function ratStr(r) { return r[1] === 1n ? String(r[0]) : `${r[0]}/${r[1]}`; }
function isqrt(n) {                    // floor(sqrt(n)) for n >= 0n
  if (n < 2n) return n;
  let x = BigInt(Math.floor(Math.sqrt(Number(n)))) + 1n;
  while (x * x > n) x = (x + n / x) / 2n;
  while ((x + 1n) * (x + 1n) <= n) x += 1n;
  return x;
}

/* lotSide({area, unit}) — the whole side nearest sqrt(area), exactly.
   area: a non-negative rational string ("1/4", "100", "1011/1"); unit "acre" or "m2". */
function lotSide(spec) {
  if (!spec || typeof spec !== 'object') return no('inputs-not-object');
  const a = parseRat(spec.area);
  if (!a || a[0] === 0n) return no('area-not-positive-rational');
  let m2;
  if (spec.unit === 'acre') m2 = rat(a[0] * ACRE[0], a[1] * ACRE[1]);
  else if (spec.unit === 'm2') m2 = a;
  else return no('unit-unknown');
  if (spec.cap !== undefined) {        // the tenant's declared cap, same units: {area, unit}
    const cs = spec.cap, ca = cs && parseRat(cs.area);
    if (!ca || ca[0] === 0n || (cs.unit !== 'acre' && cs.unit !== 'm2')) return no('cap-malformed');
    const cm = cs.unit === 'acre' ? rat(ca[0] * ACRE[0], ca[1] * ACRE[1]) : ca;
    if (m2[0] * cm[1] > cm[0] * m2[1]) return no('area-over-cap');
  }
  const [p, q] = m2;                  // area = p/q m2; sqrt(p/q) = sqrt(p*q)/q
  // nearest integer n to sqrt(p/q): n = floor(sqrt(p/q) + 1/2), a tie going up.
  // with n = floor(sqrt(p/q)): sqrt(p/q) >= n + 1/2  <=>  4p >= q(2n + 1)^2, then n + 1
  let n = isqrt(p / q);                // floor(sqrt(p/q)) since floor(p/q) has the same integer root
  if (4n * p >= q * (2n * n + 1n) * (2n * n + 1n)) n += 1n;
  if (n < 1n) n = 1n;
  if (n > BigInt(SIDE_MAX)) return no('side-beyond-limit');
  const side = Number(n);
  const trueArea = [n * n, 1n];
  const delta = rat(n * n * q - p, p);  // (side^2 - A) / A
  // hundredths of a percent, rounded half away from zero, in integers
  const num = delta[0] * 10000n, den = delta[1];
  const mag = ((num < 0n ? -num : num) * 2n + den) / (2n * den);
  const deltaBp = Number(num < 0n ? -mag : mag);
  return { ok: true, side, areaM2: ratStr(m2), trueAreaM2: ratStr(trueArea), delta: ratStr(delta), deltaBp };
}

/* ---------- the lattice ---------- */
function create(spec) {
  if (!spec || typeof spec !== 'object') return no('inputs-not-object');
  const { side, zMin, zMax } = spec;
  if (!isInt(side) || side < 1) return no('side-not-positive-int');
  if (side > SIDE_MAX) return no('side-beyond-limit');
  if (!isInt(zMin) || !isInt(zMax)) return no('z-not-int');
  if (zMin < -Z_LIMIT || zMax > Z_LIMIT) return no('z-beyond-limit');
  if (!(zMin < zMax)) return no('z-band-empty');
  let ground;
  const g = spec.ground === undefined ? 0 : spec.ground;
  if (isInt(g)) {
    if (g < zMin || g > zMax) return no('ground-out-of-band', { r: 0, c: 0 });
    ground = Array.from({ length: side }, () => new Array(side).fill(g));
  } else if (Array.isArray(g)) {
    if (g.length !== side) return no('ground-shape');
    ground = [];
    for (let r = 0; r < side; r++) {
      const row = g[r];
      if (!Array.isArray(row) || row.length !== side) return no('ground-shape');
      for (let c = 0; c < side; c++) {
        if (!isInt(row[c])) return no('ground-not-int', { r, c });
        if (row[c] < zMin || row[c] > zMax) return no('ground-out-of-band', { r, c });
      }
      ground.push(row.slice());
    }
  } else return no('ground-not-int');
  return { ok: true, lattice: { v: VERSION, side, zMin, zMax, ground, solids: new Map() } };
}

function key(L, r, c) { return r * L.side + c; }
function runsOf(L, r, c) { return L.solids.get(key(L, r, c)) || []; }

function inLot(L, r, c) { return isInt(r) && isInt(c) && r >= 0 && c >= 0 && r < L.side && c < L.side; }

/* occupant(L, r, c, z) -> {ok, owner} with owner "ground", an owner id, or null */
function occupant(L, r, c, z) {
  if (!inLot(L, r, c)) return no('cell-outside-lot');
  if (!isInt(z) || z < L.zMin || z >= L.zMax) return no('z-outside-band');
  if (z < L.ground[r][c]) return { ok: true, owner: RESERVED };
  for (const [lo, hi, o] of runsOf(L, r, c)) { if (z < lo) break; if (z < hi) return { ok: true, owner: o }; }
  return { ok: true, owner: null };
}

/* column(L, r, c) -> {ok, runs: [[lo, hi, owner], ...]} ground first when present */
function column(L, r, c) {
  if (!inLot(L, r, c)) return no('cell-outside-lot');
  const out = [];
  const h = L.ground[r][c];
  if (h > L.zMin) out.push([L.zMin, h, RESERVED]);
  for (const run of runsOf(L, r, c)) out.push(run.slice());
  return { ok: true, runs: out };
}

/* top(L, r, c) -> {ok, z}: one above the highest filled block; zMin when the column is empty */
function top(L, r, c) {
  if (!inLot(L, r, c)) return no('cell-outside-lot');
  const runs = runsOf(L, r, c);
  return { ok: true, z: runs.length ? runs[runs.length - 1][1] : L.ground[r][c] };
}

function story(z) { if (!isInt(z)) return no('z-not-int'); return { ok: true, story: Math.floor(z / STORY) }; }
function storyBox(i, j, k) {
  if (!isInt(i) || !isInt(j) || !isInt(k)) return no('story-not-int');
  return { ok: true, r: [i * STORY, i * STORY + STORY], c: [j * STORY, j * STORY + STORY], z: [k * STORY, k * STORY + STORY] };
}

/* merge touching runs of one owner; runs are sorted and disjoint */
function normal(runs) {
  const out = [];
  for (const run of runs) {
    const last = out[out.length - 1];
    if (last && last[2] === run[2] && last[1] === run[0]) last[1] = run[1];
    else out.push(run.slice());
  }
  return out;
}

/* One edit against a working copy W (ground rows and solids copied on write). */
function edit1(W, e) {
  if (!e || typeof e !== 'object') return no('edit-not-object');
  const { op, r, c } = e;
  if (op !== 'ground' && op !== 'fill' && op !== 'clear') return no('edit-op-unknown');
  if (!isInt(r) || !isInt(c)) return no('cell-not-int');
  if (!inLot(W, r, c)) return no('cell-outside-lot');
  const k = key(W, r, c);
  const runs = W.solids.get(k) || [];
  if (op === 'ground') {
    const { h } = e;
    if (!isInt(h)) return no('h-not-int');
    if (h < W.zMin || h > W.zMax) return no('h-out-of-band');
    if (runs.length && h > runs[0][0]) return no('ground-into-solid', { z: runs[0][0], owner: runs[0][2] });
    if (W.ground[r][c] === h) return no('ground-unchanged');
    if (!W._rows.has(r)) { W.ground[r] = W.ground[r].slice(); W._rows.add(r); }
    W.ground[r][c] = h;
    return { ok: true };
  }
  const { lo, hi, owner } = e;
  if (!isInt(lo) || !isInt(hi)) return no('run-not-int');
  if (!(lo < hi)) return no('run-empty');
  if (lo < W.zMin || hi > W.zMax) return no('run-out-of-band');
  if (typeof owner !== 'string' || !OWNER.test(owner)) return no('owner-malformed');
  if (owner === RESERVED) return no('owner-reserved');
  if (op === 'fill') {
    if (lo < W.ground[r][c]) return no('fill-into-ground', { z: lo });
    for (const [a, b, o] of runs) if (a < hi && lo < b) return no('fill-into-solid', { z: Math.max(a, lo), owner: o });
    const next = normal([...runs, [lo, hi, owner]].sort((x, y) => x[0] - y[0]));
    if (next.length > RUNS_MAX) return no('column-runs-beyond-limit');
    W.solids.set(k, next);
    return { ok: true };
  }
  // clear: remove owner's blocks within [lo, hi); other owners' blocks are untouched
  let removed = 0;
  const next = [];
  for (const [a, b, o] of runs) {
    if (o !== owner || b <= lo || a >= hi) { next.push([a, b, o]); continue; }
    removed += Math.min(b, hi) - Math.max(a, lo);
    if (a < lo) next.push([a, lo, o]);
    if (b > hi) next.push([hi, b, o]);
  }
  if (!removed) return no('clear-nothing');
  if (next.length > RUNS_MAX) return no('column-runs-beyond-limit');
  if (next.length) W.solids.set(k, next); else W.solids.delete(k);
  return { ok: true };
}

/* apply(L, edits) — atomic: a new lattice with every edit, or the first refusal and its index */
function apply(L, edits) {
  const chk = checkLattice(L);
  if (!chk.ok) return chk;
  if (!Array.isArray(edits)) edits = [edits];
  const W = { v: L.v, side: L.side, zMin: L.zMin, zMax: L.zMax, ground: L.ground.slice(), solids: new Map(L.solids), _rows: new Set() };
  for (let i = 0; i < edits.length; i++) {
    const res = edit1(W, edits[i]);
    if (!res.ok) return Object.assign(res, { index: i });
  }
  delete W._rows;
  return { ok: true, lattice: W };
}

/* replay(genesis, acts) — create, then apply each act (an edit list) in order */
function replay(genesis, acts) {
  const made = create(genesis);
  if (!made.ok) return Object.assign(made, { act: -1 });
  if (!Array.isArray(acts)) return no('acts-not-list');
  let L = made.lattice;
  for (let a = 0; a < acts.length; a++) {
    const res = apply(L, acts[a]);
    if (!res.ok) return Object.assign(res, { act: a });
    L = res.lattice;
  }
  return { ok: true, lattice: L };
}

/* census(L) -> {ok, ground, solids: {owner: blocks}} counts of filled blocks */
function census(L) {
  const chk = checkLattice(L);
  if (!chk.ok) return chk;
  let ground = 0;
  for (const row of L.ground) for (const h of row) ground += h - L.zMin;
  const solids = {};
  for (const k of [...L.solids.keys()].sort((a, b) => a - b))
    for (const [lo, hi, o] of L.solids.get(k)) solids[o] = (solids[o] || 0) + (hi - lo);
  const owners = {};
  for (const o of Object.keys(solids).sort()) owners[o] = solids[o];
  return { ok: true, ground, solids: owners };
}

/* canonical(L) — the one string a tenant pins: key order fixed, no spaces,
   solids as [r, c, lo, hi, owner] sorted by (r, c, lo), touching same-owner runs merged */
function canonical(L) {
  const sol = [];
  for (const k of [...L.solids.keys()].sort((a, b) => a - b)) {
    const r = Math.floor(k / L.side), c = k % L.side;
    for (const [lo, hi, o] of normal(L.solids.get(k))) sol.push([r, c, lo, hi, o]);
  }
  return '{"v":' + L.v + ',"side":' + L.side + ',"z":[' + L.zMin + ',' + L.zMax + '],"ground":' +
    JSON.stringify(L.ground) + ',"solids":' + JSON.stringify(sol) + '}';
}

/* checkLattice(L) — the shape a reader may trust; every reader that mutates calls it */
function checkLattice(L) {
  if (!L || typeof L !== 'object') return no('lattice-not-object');
  if (L.v !== VERSION) return no('lattice-version');
  if (!isInt(L.side) || L.side < 1 || L.side > SIDE_MAX) return no('lattice-side');
  if (!isInt(L.zMin) || !isInt(L.zMax) || !(L.zMin < L.zMax) || L.zMin < -Z_LIMIT || L.zMax > Z_LIMIT) return no('lattice-z');
  if (!Array.isArray(L.ground) || L.ground.length !== L.side) return no('lattice-ground');
  for (let r = 0; r < L.side; r++) {
    const row = L.ground[r];
    if (!Array.isArray(row) || row.length !== L.side) return no('lattice-ground');
    for (let c = 0; c < L.side; c++) if (!isInt(row[c]) || row[c] < L.zMin || row[c] > L.zMax) return no('lattice-ground', { r, c });
  }
  if (!(L.solids instanceof Map)) return no('lattice-solids');
  for (const [k, runs] of L.solids) {
    if (!isInt(k) || k < 0 || k >= L.side * L.side || !Array.isArray(runs) || !runs.length || runs.length > RUNS_MAX) return no('lattice-solids');
    const r = Math.floor(k / L.side), c = k % L.side;
    let prev = L.ground[r][c];
    for (const run of runs) {
      if (!Array.isArray(run) || run.length !== 3) return no('lattice-run', { r, c });
      const [lo, hi, o] = run;
      if (!isInt(lo) || !isInt(hi) || lo < prev || !(lo < hi) || hi > L.zMax) return no('lattice-run', { r, c });
      if (typeof o !== 'string' || !OWNER.test(o) || o === RESERVED) return no('lattice-run', { r, c });
      prev = hi;
    }
  }
  return { ok: true };
}

/* parse(text) — a canonical string back to a lattice, refused unless it re-serializes identically */
function parse(text) {
  let d;
  try { d = JSON.parse(text); } catch (e) { return no('lattice-not-json'); }
  if (!d || typeof d !== 'object' || Array.isArray(d)) return no('lattice-not-object');
  if (!Array.isArray(d.z) || d.z.length !== 2) return no('lattice-z');
  if (!Array.isArray(d.solids)) return no('lattice-solids');
  const L = { v: d.v, side: d.side, zMin: d.z[0], zMax: d.z[1], ground: d.ground, solids: new Map() };
  if (!isInt(L.side) || L.side < 1 || L.side > SIDE_MAX) return no('lattice-side');
  for (const s of d.solids) {
    if (!Array.isArray(s) || s.length !== 5 || !inLot(L, s[0], s[1])) return no('lattice-solids');
    const k = key(L, s[0], s[1]);
    if (!L.solids.has(k)) L.solids.set(k, []);
    L.solids.get(k).push([s[2], s[3], s[4]]);
  }
  const chk = checkLattice(L);
  if (!chk.ok) return chk;
  if (canonical(L) !== text) return no('lattice-not-canonical');
  return { ok: true, lattice: L };
}

/* cells(L) — the ground as [x, y, v] triples (x = c, y = r), heatmap-sink's streaming form */
function cells(L) {
  const out = [];
  for (let r = 0; r < L.side; r++) for (let c = 0; c < L.side; c++) out.push([c, r, L.ground[r][c]]);
  return out;
}

const api = { VERSION, STORY, SIDE_MAX, Z_LIMIT, RUNS_MAX, ACRE: ACRE.map(String), lotSide, create, apply, replay,
  occupant, column, top, story, storyBox, census, canonical, parse, checkLattice, cells };

if (typeof module !== 'undefined' && module.exports) module.exports = api;
if (typeof window !== 'undefined') { window.ForestGifts = window.ForestGifts || {}; window.ForestGifts.lattice = api; }

/* ---------- CLI ---------- */
const HELP = `lattice — one lot's ground and solid blocks on one integer grid (MIT, zero dependencies)

  node lattice.js side --area 1/4 --unit acre [--cap 100 [--cap-unit acre]]
                                                     the whole side nearest the area's root (exact)
  node lattice.js fold [--hash] < acts.jsonl         line 1: genesis {side,zMin,zMax,ground};
                                                     each later line: an act (one edit or a list),
                                                     applied atomically in order; prints the canonical lattice
  node lattice.js cells < lattice.json               the ground as [x,y,v] lines (heatmap-sink's form)
  node lattice.js census < lattice.json              filled blocks: ground and per owner
  node lattice.js check < lattice.json               SAME and the sha256 if canonical, else the refusal
  node lattice.js --help

Edits: {"op":"ground","r","c","h"} · {"op":"fill","r","c","lo","hi","owner"} · {"op":"clear",...same}
Exit: 0 ok · 3 refused (the reason as one JSON line on stderr) · 2 usage.
Edge: lattice holds one lot's ground heights and solid blocks on one integer grid and answers what fills any cell; it does NOT decide where a building may stand or what holds it up (that is a placement and a support rule), does NOT move water, does NOT draw, and does NOT know a place, a calendar, or any unit but the block and the acre.`;

function main(argv) {
  const fs = require('fs');
  const say = (s) => process.stdout.write(s + '\n');
  const refuse = (res) => { process.stderr.write(JSON.stringify(res) + '\n'); return 3; };
  const cmd = argv[0];
  if (!cmd || cmd === '--help' || cmd === '-h') { say(HELP); return cmd ? 0 : 2; }
  const flag = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };
  if (cmd === 'side') {
    const spec = { area: flag('--area'), unit: flag('--unit') };
    if (flag('--cap') !== undefined) spec.cap = { area: flag('--cap'), unit: flag('--cap-unit') || spec.unit };
    const res = lotSide(spec);
    if (!res.ok) return refuse(res);
    say(JSON.stringify(res)); return 0;
  }
  const input = fs.readFileSync(0, 'utf8');
  if (cmd === 'fold') {
    const lines = input.split('\n').filter((l) => l.trim());
    if (!lines.length) return refuse(no('fold-no-genesis'));
    let genesis, acts;
    try { genesis = JSON.parse(lines[0]); acts = lines.slice(1).map((l) => JSON.parse(l)); }
    catch (e) { return refuse(no('fold-line-not-json')); }
    const res = replay(genesis, acts);
    if (!res.ok) return refuse(res);
    const text = canonical(res.lattice);
    if (argv.includes('--hash')) say(require('crypto').createHash('sha256').update(text).digest('hex'));
    else say(text);
    return 0;
  }
  const text = input.replace(/\n$/, '');
  const got = parse(text);
  if (!got.ok) return refuse(got);
  if (cmd === 'cells') { for (const t of cells(got.lattice)) say(JSON.stringify(t)); return 0; }
  if (cmd === 'census') { const res = census(got.lattice); say(JSON.stringify(res)); return 0; }
  if (cmd === 'check') { say('SAME ' + require('crypto').createHash('sha256').update(text).digest('hex')); return 0; }
  say(HELP); return 2;
}

// exitCode, never process.exit(): exit() ends node before a piped stdout drains, cutting a large lattice at 64 KiB
if (typeof require !== 'undefined' && typeof module !== 'undefined' && require.main === module) process.exitCode = main(process.argv.slice(2));
})();
