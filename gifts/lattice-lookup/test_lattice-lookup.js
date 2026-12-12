#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// test_lattice-lookup.js — the battery: the group and its 22 classes, the carrying symmetry, a building's corners,
// a pack's completeness, every refusal by name, and the CLI.
'use strict';
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawnSync } = require('child_process');
const L = require(path.join(__dirname, 'lattice-lookup.js'));

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; } catch (e) { fail++; process.stdout.write('FAIL ' + name + '\n  ' + (e && e.message) + '\n'); }
}
const refused = (r, reason, at) => { assert.strictEqual(r.ok, false, JSON.stringify(r)); assert.deepStrictEqual([r.reason, r.at], [reason, at]); };
// apply a symmetry the way the contract states it, independently of the gift
function apply(perm, flip, P) {
  let Q = 0;
  for (let i = 0; i < 8; i++) if (P & (1 << i)) {
    const v = [i & 1, (i >> 1) & 1, i >> 2];
    const w = [0, 1, 2].map((k) => v[perm[k]] ^ flip[k]);
    Q |= 1 << (w[0] | (w[1] << 1) | (w[2] << 2));
  }
  return Q;
}

t('the cube has 48 symmetries, turns and mirrors', () => assert.strictEqual(L.GROUP_SIZE, 48));
t('the 256 corner patterns fall into 22 classes, and the orbits add to 256', () => {
  const c = L.classes();
  assert.strictEqual(c.length, 22);
  assert.strictEqual(c.reduce((a, x) => a + x.orbit, 0), 256);
  assert.deepStrictEqual([c[0].rep, c[21].rep], [0, 255]);
  assert.deepStrictEqual(c.map((x) => x.orbit), [1, 8, 12, 12, 24, 6, 8, 8, 4, 24, 24, 24, 24, 6, 24, 12, 2, 8, 12, 4, 8, 1]);
});
t('a class and its complement have the same orbit size (the filled count sums to 8)', () => {
  const c = L.classes();
  for (const x of c) {
    const comp = c.find((y) => y.rep === L.classify(255 ^ x.rep).rep);
    assert.strictEqual(comp.orbit, x.orbit);
    assert.strictEqual(comp.filled, 8 - x.filled);
  }
});
t('every pattern: the named symmetry carries it onto its class representative', () => {
  for (let P = 0; P < 256; P++) {
    const r = L.classify(P);
    assert.strictEqual(apply(r.perm, r.flip, P), r.rep, 'P=' + P);
  }
});
t('the representative is the smallest pattern in the orbit, and no pattern below it shares the class', () => {
  for (let P = 0; P < 256; P++) {
    const r = L.classify(P);
    assert.ok(r.rep <= P);
    for (let Q = 0; Q < r.rep; Q++) assert.notStrictEqual(L.classify(Q).class, r.class);
  }
});
t('the carrying symmetry is the lexicographically smallest of all that work', () => {
  const all = [];
  for (const perm of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) {
    for (let f = 0; f < 8; f++) all.push({ perm, flip: [f >> 2 & 1, f >> 1 & 1, f & 1] });
  }
  for (const P of [1, 6, 24, 105, 128, 200, 254]) {
    const r = L.classify(P);
    const ok = all.filter((g) => apply(g.perm, g.flip, P) === r.rep).map((g) => g.perm.concat(g.flip).join(','));
    ok.sort((a, b) => { const x = a.split(',').map(Number), y = b.split(',').map(Number); for (let i = 0; i < 6; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; });
    assert.strictEqual(r.perm.concat(r.flip).join(','), ok[0], 'P=' + P);
  }
});
t('one filled corner: the opposite corner reaches it only through a mirror (the centre inversion)', () => {
  const r = L.classify(128);
  assert.deepStrictEqual([r.class, r.rep, r.mirror], [1, 1, true]);
  assert.strictEqual(L.classify(1).mirror, false);
});
t('the two tetrahedra (every other corner) are one class of two', () => {
  const a = L.classify(0b01101001), b = L.classify(0b10010110);
  assert.strictEqual(a.class, b.class);
  assert.strictEqual(L.classes()[a.class].orbit, 2);
});
t('classify refuses what is not a pattern', () => {
  for (const P of [-1, 256, 1.5, '3', null, true]) refused(L.classify(P), 'pattern-bad', null);
});

const B = (runs, use) => ({ use: use || 'residence', runs });
t('one cell: its eight corners each meet one filled cell, so class 1 eight times', () => {
  const c = L.census(B([[0, 0, 0, 1]]));
  assert.deepStrictEqual(c.classes, [{ class: 1, count: 8, first: [-1, -1, -1] }]);
});
t('a 2x2x2 box: 8 corner corners, 12 edge corners, 6 face corners, and the middle is interior', () => {
  const runs = [[0, 0, 0, 2], [0, 1, 0, 2], [1, 0, 0, 2], [1, 1, 0, 2]];
  const c = L.census(B(runs));
  const by = Object.fromEntries(c.classes.map((x) => [L.classes()[x.class].filled, x.count]));
  assert.deepStrictEqual(by, { 1: 8, 2: 12, 4: 6 });
});
t('a building takes a folded massing-store answer as it comes (only use and runs are read)', () => {
  const folded = { ok: true, id: 'house', use: 'store', frame: { side: 4, z: [0, 4] }, runs: [[0, 0, 0, 1]], cells: 1, footprint: [0, 0, 1, 1], z: [0, 1] };
  assert.strictEqual(L.census(folded).use, 'store');
});
t('census corners are named by their lowest cell, in class order', () => {
  const c = L.census(B([[0, 0, 0, 2], [0, 1, 0, 1]]));
  for (let i = 1; i < c.classes.length; i++) assert.ok(c.classes[i - 1].class < c.classes[i].class);
});
t('a run gap in one column shows as faces above and below the gap', () => {
  const solid = L.census(B([[0, 0, 0, 3]])), gap = L.census(B([[0, 0, 0, 1], [0, 0, 2, 3]]));
  const ones = (c) => (c.classes.find((x) => x.class === 1) || { count: 0 }).count;
  assert.deepStrictEqual([ones(solid), ones(gap)], [8, 16]);
});
const PACK = (tiles) => ({ v: 1, style: 'cape', tiles });
const all20 = () => Object.fromEntries(Array.from({ length: 20 }, (_, i) => [String(i + 1), 'tile-' + (i + 1)]));
t('a pack with every class for the use is complete', () => {
  const r = L.check(PACK({ residence: all20() }), B([[0, 0, 0, 2], [0, 1, 0, 1]]));
  assert.deepStrictEqual([r.complete, r.missing], [true, []]);
});
t('a pack missing a class the building meets names it with its first corner; exit-1 shape', () => {
  const t20 = all20(); delete t20['1'];
  const r = L.check(PACK({ residence: t20 }), B([[0, 0, 0, 1]]));
  assert.deepStrictEqual([r.complete, r.covered, r.missing], [false, 0, [{ class: 1, first: [-1, -1, -1] }]]);
});
t('a pack is judged for the building\'s use only: tiles for another use do not count', () => {
  const r = L.check(PACK({ store: all20() }), B([[0, 0, 0, 1]], 'residence'));
  assert.strictEqual(r.complete, false);
  assert.strictEqual(L.check(PACK({ store: all20() }), B([[0, 0, 0, 1]], 'store')).complete, true);
});
t('a class the building never meets needs no tile', () => {
  const t1 = { 1: 'corner' };
  assert.strictEqual(L.check(PACK({ residence: t1 }), B([[0, 0, 0, 1]])).complete, true);
});
t('pack refusals: keys, version, style, tiles, use, class, tile', () => {
  refused(L.check({ v: 1, style: 'cape' }, B([[0, 0, 0, 1]])), 'pack-bad', null);
  refused(L.check({ v: 2, style: 'cape', tiles: {} }, B([[0, 0, 0, 1]])), 'pack-version', null);
  refused(L.check({ v: 1, style: 'Cape', tiles: {} }, B([[0, 0, 0, 1]])), 'pack-bad', 'style');
  refused(L.check({ v: 1, style: 'cape', tiles: [] }, B([[0, 0, 0, 1]])), 'pack-bad', 'tiles');
  refused(L.check(PACK({ shed: {} }), B([[0, 0, 0, 1]])), 'pack-use-bad', 'shed');
  refused(L.check(PACK({ residence: [] }), B([[0, 0, 0, 1]])), 'pack-bad', 'residence');
  for (const k of ['0', '21', '07', 'x']) refused(L.check(PACK({ residence: { [k]: 't' } }), B([[0, 0, 0, 1]])), 'pack-class-bad', ['residence', k]);
  refused(L.check(PACK({ residence: { 5: 'Bad' } }), B([[0, 0, 0, 1]])), 'pack-tile-bad', ['residence', '5']);
});
t('the pack is read before the building', () => {
  refused(L.check({ v: 2, style: 'cape', tiles: {} }, null), 'pack-version', null);
});
t('building refusals: shape, use, runs, a run, order, size', () => {
  refused(L.census(null), 'building-bad', null);
  refused(L.census({ use: 'castle', runs: [[0, 0, 0, 1]] }), 'use-bad', null);
  refused(L.census(B([])), 'runs-bad', null);
  refused(L.census(B([[0, 0, 0]])), 'run-bad', 0);
  refused(L.census(B([[0, 0, 0, 1], [0, 0, 1, 1]])), 'run-bad', 1);
  refused(L.census(B([[0, 0, 0, 1], [-1, 0, 0, 1]])), 'run-bad', 1);
  refused(L.census(B([[0, 1, 0, 1], [0, 0, 0, 1]])), 'runs-not-canonical', 1);
  refused(L.census(B([[0, 0, 0, 3], [0, 0, 2, 4]])), 'runs-not-canonical', 1);
  refused(L.census(B([[0, 0, 0, 5000]])), 'building-too-big', null);
  const holey = [[0, 0, 0, 1]]; delete holey[0][3];
  refused(L.census(B(holey)), 'run-bad', 0);
});
t('every run is judged before the size law', () => {
  refused(L.census(B([[0, 0, 0, 5000], [0, 0, 4999, 5001.5]])), 'run-bad', 1);
});
t('whole numbers spelled 1.0 are the same numbers', () => {
  const r = L.census(JSON.parse('{"use":"barn","runs":[[0.0,0,0,1e0]]}'));
  assert.strictEqual(r.classes[0].count, 8);
});
t('pure: the same building twice, the same bytes; the input untouched', () => {
  const b = B([[0, 0, 0, 2], [0, 1, 0, 1], [1, 1, 1, 3]]);
  const before = JSON.stringify(b);
  assert.strictEqual(L.canonical(L.census(b)), L.canonical(L.census(JSON.parse(before))));
  assert.strictEqual(JSON.stringify(b), before);
});
t('the module reads no clock, randomness, file or network at import', () => {
  const src = fs.readFileSync(path.join(__dirname, 'lattice-lookup.js'), 'utf8').split('// ---- CLI')[0];
  for (const w of ['Date', 'Math.random', 'readFileSync', 'require' + '(', 'fet' + 'ch(']) assert.ok(!src.includes(w), w);
});

// ---- Outside Read the-plat-lattice-lookup/1 (Codex, 20 Nov 2026): each finding's case, held ----
// kills: the placing symmetry given the wrong way round, so a representative's tile lands on the wrong pattern
t('read 1 #1: place carries the class tile back onto the pattern, for all 256', () => {
  const r10 = L.classify(10);
  assert.strictEqual(apply(r10.place.perm, r10.place.flip, r10.rep), 10);
  for (let P = 0; P < 256; P++) {
    const r = L.classify(P);
    assert.strictEqual(apply(r.place.perm, r.place.flip, r.rep), P, 'P=' + P);
  }
});
// kills: coverage read from the live object rather than the validated snapshot, so inherited or hidden tiles count
t('read 1 #2: inherited uses and hidden class keys never count as tiles', () => {
  const B1 = B([[0, 0, 0, 1]], 'barn');
  const inh = L.check({ v: 1, style: 's', tiles: Object.create({ barn: { 1: 42 } }) }, B1);
  assert.deepStrictEqual([inh.ok, inh.complete], [true, false]);
  const t1 = {}; Object.defineProperty(t1, '1', { value: 42, enumerable: false });
  // v1.2: a hidden own key is judged like any other, so a bad hidden tile refuses the pack rather than being ignored
  refused(L.check({ v: 1, style: 's', tiles: { barn: t1 } }, B1), 'pack-tile-bad', ['barn', '1']);
});
// kills: the CLI opens the building before judging the pack, so a missing building masks a bad pack
t('read 1 #3: the CLI judges the pack before it opens the building', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'lattice-lookup-r1-'));
  try {
    const p = path.join(d, 'p.json');
    fs.writeFileSync(p, JSON.stringify({ v: 2, style: 's', tiles: {} }));
    const r = cli(['check', p, path.join(d, 'missing.json')]);
    assert.deepStrictEqual([r.status, JSON.parse(r.stderr).reason], [3, 'pack-version']);
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});
// kills: the pack's version judged before its shape, so a bad style hides behind pack-version
t('read 1 #4: a pack\'s shape comes before its version', () => {
  refused(L.check({ v: 2, style: '!', tiles: {} }, B([[0, 0, 0, 1]])), 'pack-bad', 'style');
  refused(L.check({ v: 2, style: 's', tiles: [] }, B([[0, 0, 0, 1]])), 'pack-bad', 'tiles');
  refused(L.check({ v: 2, style: 's', tiles: {} }, B([[0, 0, 0, 1]])), 'pack-version', null);
});

function cli(args) { return spawnSync(process.execPath, [path.join(__dirname, 'lattice-lookup.js'), ...args], { encoding: 'utf8' }); }
t('CLI: classes, classify, census, check, refusals, usage', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'lattice-lookup-'));
  try {
    const b = path.join(d, 'b.json'), p = path.join(d, 'p.json'), q = path.join(d, 'q.json');
    fs.writeFileSync(b, JSON.stringify(B([[0, 0, 0, 1]])));
    fs.writeFileSync(p, JSON.stringify(PACK({ residence: all20() })));
    fs.writeFileSync(q, JSON.stringify(PACK({ residence: { 2: 'x' } })));
    let r = cli(['classes']); assert.strictEqual(r.status, 0); assert.strictEqual(JSON.parse(r.stdout).classes.length, 22);
    r = cli(['classify', '105']); assert.strictEqual(JSON.parse(r.stdout).rep, 105);
    r = cli(['classify', '1.5']); assert.deepStrictEqual([r.status, JSON.parse(r.stderr).reason], [3, 'pattern-bad']);
    r = cli(['census', b]); assert.strictEqual(r.status, 0);
    assert.strictEqual(r.stdout, L.canonical(L.census(B([[0, 0, 0, 1]]))) + '\n');
    assert.strictEqual(cli(['check', p, b]).status, 0);
    r = cli(['check', q, b]); assert.strictEqual(r.status, 1); assert.strictEqual(JSON.parse(r.stdout).missing[0].class, 1);
    r = cli(['census', path.join(d, 'none.json')]); assert.deepStrictEqual([r.status, JSON.parse(r.stderr).reason], [3, 'unreadable']);
    assert.strictEqual(cli(['census']).status, 2);
    assert.strictEqual(cli(['grow', b]).status, 2);
    assert.strictEqual(cli([]).status, 2);
    assert.strictEqual(cli(['--help']).status, 0);
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});
// ---- v1.2: every value read once, by descriptor (palette-binding read 1's reader; style-check composes these laws) ----
const BOX2 = () => ({ use: 'residence', runs: [[0, 0, 0, 2], [0, 1, 0, 2], [1, 0, 0, 2], [1, 1, 0, 2]] });
const PK = () => ({ v: 1, style: 'cape', tiles: { residence: { 1: 'a', 2: 'b', 5: 'c' } } });
t('a value behind a getter is no value, and the getter never runs', () => {
  // kills: LL19 — a reader that runs the getter (o[k]) instead of reading the descriptor
  let n = 0; const g = (o, k, v) => Object.defineProperty(o, k, { enumerable: true, configurable: true, get: () => { n++; return v; } });
  const p1 = PK(); g(p1.tiles.residence, '1', 'a'); refused(L.check(p1, BOX2()), 'pack-tile-bad', ['residence', '1']);
  const p2 = PK(); g(p2, 'style', 'cape'); refused(L.check(p2, BOX2()), 'pack-bad', null);
  const b1 = BOX2(); g(b1, 'use', 'residence'); refused(L.census(b1), 'use-bad', null);
  const b2 = BOX2(); g(b2.runs[1], '3', 2); refused(L.census(b2), 'run-bad', 1);
  assert.strictEqual(n, 0);
});
t('every own key of a pack is judged, enumerable or not, and a symbol key is no key', () => {
  // kills: LL20 — the own keys read by Object.keys, so a hidden own use escapes judgment
  const p1 = PK(); Object.defineProperty(p1.tiles, 'shed', { value: {} }); refused(L.check(p1, BOX2()), 'pack-use-bad', 'shed');
  const p2 = PK(); p2.tiles[Symbol('s')] = {}; refused(L.check(p2, BOX2()), 'pack-bad', 'tiles');
  const p3 = PK(); Object.defineProperty(p3, 'hidden', { value: 1 }); refused(L.check(p3, BOX2()), 'pack-bad', null);
});
t('style-check read 1: a NaN length is no list; a throwing or revoked Proxy is refused, never thrown; an earlier law wins', () => {
  // kills: LL23 — a NaN length passes the bounds; LL22 — a later getter outranks an earlier broken key
  const nan = (base) => new Proxy(base, { getOwnPropertyDescriptor(o, k) { const d = Reflect.getOwnPropertyDescriptor(o, k); return k === 'length' ? Object.assign({}, d, { value: NaN }) : d; } });
  refused(L.census({ use: 'residence', runs: nan([[0, 0, 0, 1]]) }), 'runs-bad', null);
  const b = BOX2(); b.runs[0] = nan(b.runs[0]); refused(L.census(b), 'run-bad', 0);
  const r = Proxy.revocable({}, {}); r.revoke();
  refused(L.census(r.proxy), 'building-bad', null);
  refused(L.check({ v: 1, style: 'cape', tiles: new Proxy({}, { ownKeys() { throw new Error('trap'); } }) }, BOX2()), 'pack-bad', 'tiles');
  let n = 0; const t1 = { aardvark: {} }; Object.defineProperty(t1, 'store', { enumerable: true, get: () => { n++; return {}; } });
  refused(L.check({ v: 1, style: 'cape', tiles: t1 }, BOX2()), 'pack-use-bad', 'aardvark');
  const t2 = { barn: { '0': 'tile' } }; Object.defineProperty(t2.barn, '2', { enumerable: true, get: () => { n++; return 'x'; } });
  refused(L.check({ v: 1, style: 'cape', tiles: t2 }, BOX2()), 'pack-class-bad', ['barn', '0']);
  assert.strictEqual(n, 0);
  refused(L.check({ v: 1, style: 'cape', tiles: { '': {}, '𐀀': {} } }, BOX2()), 'pack-use-bad', '𐀀');
});
t("a judged run is never read again through the caller's iterator", () => {
  // kills: LL21 — a run destructured through its own iterator after its values were judged
  const b = BOX2(); b.runs[0][Symbol.iterator] = function* () { yield 9; yield 9; yield 0; yield 5; };
  assert.deepStrictEqual(L.census(b), L.census(BOX2()));
});
t('the edge says what it does not do', () => assert.ok(/does NOT draw a tile/.test(L.EDGE)));
t('canonical serializes a plain value without running the caller\'s code, and answers null for anything else', () => {
  let ran = 0;
  assert.strictEqual(L.canonical({ get x() { ran++; return 7; } }), null);
  const a = [1]; a.map = () => ['99'];
  assert.strictEqual(L.canonical(a), '[1]');
  assert.strictEqual(L.canonical({ get x() { throw new Error('boom'); } }), null);
  assert.strictEqual(L.canonical([1, , 3]), null);
  assert.strictEqual(L.canonical({ b: [1, 'two', null, true], a: { y: 0.5 } }), '{"a":{"y":0.5},"b":[1,"two",null,true]}');
  assert.strictEqual(ran, 0);
});
t('browser attach', () => {
  const vm = require('vm');
  const ctx = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'lattice-lookup.js'), 'utf8').split('// ---- CLI')[0], ctx);
  assert.strictEqual(ctx.window.ForestGifts['lattice-lookup'].classes().length, 22);
});

process.stdout.write('test_lattice-lookup: ' + pass + ' passed, ' + fail + ' failed\n');
process.exitCode = fail ? 1 : 0;
