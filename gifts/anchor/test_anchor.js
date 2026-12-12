#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// test_anchor.js — the battery: the story-to-block map, the four facings, cut and fill, a walkout basement, an
// overhang left open, every refusal by name and cell, the law order, and the CLI.
'use strict';
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawnSync } = require('child_process');
const A = require(path.join(__dirname, 'anchor.js'));

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; } catch (e) { fail++; process.stdout.write('FAIL ' + name + '\n  ' + (e && e.message) + '\n'); }
}
const refused = (r, reason, at) => { assert.strictEqual(r.ok, false, JSON.stringify(r)); assert.deepStrictEqual([r.reason, r.at], [reason, at]); };
const lot = (n, g, solids, band) => ({
  v: 1, side: n, z: band || [-16, 40],
  ground: Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => (typeof g === 'function' ? g(r, c) : g))),
  solids: solids || [],
});
const cube = (id) => ({ id: id || 'house', runs: [[0, 0, 0, 1]] });
const at = (r, c, facing, z) => ({ r, c, facing: facing || 0, z: z === undefined ? 0 : z });
const fills = (res) => res.acts.filter((a) => a.op === 'fill');
const grounds = (res) => res.acts.filter((a) => a.op === 'ground');

t('one story cube on flat ground at its height: 16 columns of 4 blocks, no earth moved', () => {
  const r = A.place(lot(8, 0), cube(), at(2, 3));
  assert.deepStrictEqual([r.footprint, r.base, r.top, r.blocks, r.cut, r.fill], [[2, 3, 6, 7], 0, 4, 64, 0, 0]);
  assert.strictEqual(fills(r).length, 16);
  assert.deepStrictEqual(fills(r)[0], { op: 'fill', r: 2, c: 3, lo: 0, hi: 4, owner: 'house' });
  assert.deepStrictEqual(grounds(r), []);
});
t('stories stack: a run of two stories is one block run of eight', () => {
  const r = A.place(lot(8, 0), { id: 'h', runs: [[0, 0, 0, 2]] }, at(0, 0));
  assert.deepStrictEqual(fills(r)[0], { op: 'fill', r: 0, c: 0, lo: 0, hi: 8, owner: 'h' });
  assert.strictEqual(r.top, 8);
});
t('touching runs in one column land as one fill (the lattice keeps one owner\'s touching runs as one)', () => {
  const r = A.place(lot(8, 0), { id: 't', runs: [[0, 0, 0, 1], [0, 0, 1, 2]] }, at(0, 0));
  assert.deepStrictEqual(fills(r).filter((a) => a.r === 0 && a.c === 0), [{ op: 'fill', r: 0, c: 0, lo: 0, hi: 8, owner: 't' }]);
});
t('the story-0 floor sits at the placement height', () => {
  const r = A.place(lot(8, 3), cube(), at(0, 0, 0, 3));
  assert.deepStrictEqual([r.base, r.top, r.cut, r.fill], [3, 7, 0, 0]);
});
const ell = { id: 'ell', runs: [[0, 0, 0, 1], [0, 1, 0, 1], [1, 0, 0, 1]] };   // an L: two along row 0, one below
t('facing 0..3 turn the footprint clockwise (rows down, columns right)', () => {
  const cells = (f) => {
    const r = A.place(lot(12, 0), ell, at(0, 0, f));
    return [...new Set(fills(r).map((a) => (a.r >> 2) + ',' + (a.c >> 2)))].sort();
  };
  assert.deepStrictEqual(cells(0), ['0,0', '0,1', '1,0']);
  assert.deepStrictEqual(cells(1), ['0,0', '0,1', '1,1']);
  assert.deepStrictEqual(cells(2), ['0,1', '1,0', '1,1']);
  assert.deepStrictEqual(cells(3), ['0,0', '1,0', '1,1']);
});
t('turn() is the contract\'s map, and four turns are the identity', () => {
  for (const [r, c] of [[0, 0], [0, 2], [1, 1], [2, 0]]) {
    let p = [r, c], h = 3, w = 3;
    for (let k = 0; k < 4; k++) p = A.turn(1, p[0], p[1], h, w);
    assert.deepStrictEqual(p, [r, c]);
  }
  assert.deepStrictEqual(A.turn(1, 0, 0, 2, 3), [0, 1]);
  assert.deepStrictEqual(A.turn(3, 0, 0, 2, 3), [2, 0]);
});
t('ground above the base is cut down to it; the cut is counted and the earth listed', () => {
  const r = A.place(lot(8, 2), cube(), at(0, 0, 0, 0));
  assert.deepStrictEqual([r.cut, r.fill, grounds(r).length], [32, 0, 16]);
  assert.deepStrictEqual(grounds(r)[0], { op: 'ground', r: 0, c: 0, h: 0 });
  assert.deepStrictEqual(r.earth[0], [0, 0, -2]);
});
t('ground below the base is filled up to it', () => {
  const r = A.place(lot(8, -2), cube(), at(0, 0, 0, 0));
  assert.deepStrictEqual([r.cut, r.fill], [0, 32]);
  assert.deepStrictEqual(r.earth[0], [0, 0, 2]);
});
t('a walkout basement on a slope: cut uphill, filled downhill, the base level', () => {
  const slope = lot(12, (r, c) => (c < 4 ? 4 : 0));
  const r = A.place(slope, { id: 'wo', runs: [[0, 0, -1, 1], [0, 1, -1, 1]] }, at(0, 0, 0, 4));
  assert.strictEqual(r.base, 0);
  assert.deepStrictEqual([r.cut, r.fill], [64, 0]);
});
t('under an overhang the lower ground is left open; ground poking into it is cut', () => {
  // a two-story column with a one-story overhang beside it at the second story
  const B = { id: 'ov', runs: [[0, 0, 0, 2], [0, 1, 1, 2]] };
  const low = A.place(lot(12, -3), B, at(0, 0, 0, 0));
  const overhang = low.earth.filter(([, c]) => c >= 4);
  assert.deepStrictEqual(overhang, []);
  const high = A.place(lot(12, 6), B, at(0, 0, 0, 0));
  assert.ok(high.earth.filter(([, c]) => c >= 4).every(([, , dz]) => dz === 4 - 6));
});
t('outside the lot: refused at the first block cell off it', () => {
  refused(A.place(lot(6, 0), cube(), at(4, 0)), 'outside-lot', [6, 0]);
  refused(A.place(lot(6, 0), cube(), at(-1, 0)), 'outside-lot', [-1, 0]);
});
t('outside the band: base or top beyond it', () => {
  refused(A.place(lot(8, 0, [], [-2, 3]), cube(), at(0, 0)), 'outside-band', [0, 4]);
  refused(A.place(lot(8, 0, [], [-2, 10]), { id: 'b', runs: [[0, 0, -1, 0]] }, at(0, 0)), 'outside-band', [-4, 0]);
});
t('a building already on the lot is refused by its id', () => {
  refused(A.place(lot(8, 0, [[7, 7, 0, 1, 'house']]), cube(), at(0, 0)), 'owner-present', 'house');
});
t('occupied: another owner\'s block in the way, named with its cell and owner', () => {
  refused(A.place(lot(8, 0, [[1, 2, 2, 3, 'tree']]), cube(), at(0, 0)), 'occupied', { r: 1, c: 2, z: 2, owner: 'tree' });
});
t('fill blocked: a block between the ground and the base', () => {
  refused(A.place(lot(8, -4, [[1, 1, -3, -2, 'stone']]), cube(), at(0, 0)), 'fill-blocked', { r: 1, c: 1, z: -3, owner: 'stone' });
});
t('a column already holding 255 runs cannot take two more', () => {
  const solids = [];
  for (let i = 0; i < 255; i++) solids.push([0, 0, 20 + 2 * i, 21 + 2 * i, 'post']);
  refused(A.place(lot(8, 0, solids, [-16, 600]), { id: 'g', runs: [[0, 0, 0, 1], [0, 0, 2, 3]] }, at(0, 0)), 'column-full', [0, 0]);
});
t('lattice refusals, in support-check\'s order', () => {
  refused(A.place({}, cube(), at(0, 0)), 'lattice-bad', null);
  refused(A.place(Object.assign(lot(4, 0), { v: 2 }), cube(), at(0, 0)), 'lattice-version', null);
  const g = lot(4, 0); g.ground[1][2] = 99; refused(A.place(g, cube(), at(0, 0)), 'ground-bad', [1, 2]);
  refused(A.place(lot(4, 0, [[0, 0, 0, 1, 'a'], [0, 0, 0, 2, 'b']]), cube(), at(0, 0)), 'solids-not-canonical', 1);
  const k = lot(4, 0); k['ground,side'] = 0; delete k.ground; delete k.side; refused(A.place(k, cube(), at(0, 0)), 'lattice-bad', null);
});
t('building refusals: shape, id, runs, a run, order', () => {
  refused(A.place(lot(8, 0), null, at(0, 0)), 'building-bad', null);
  refused(A.place(lot(8, 0), { id: 'ground', runs: [[0, 0, 0, 1]] }, at(0, 0)), 'id-bad', null);
  refused(A.place(lot(8, 0), { id: 'h', runs: [] }, at(0, 0)), 'runs-bad', null);
  const holey = [[0, 0, 0, 1]]; delete holey[0][3];
  refused(A.place(lot(8, 0), { id: 'h', runs: holey }, at(0, 0)), 'run-bad', 0);
  refused(A.place(lot(8, 0), { id: 'h', runs: [[0, 1, 0, 1], [0, 0, 0, 1]] }, at(0, 0)), 'runs-not-canonical', 1);
});
t('placement refusals: keys, whole numbers, a facing of 0..3', () => {
  refused(A.place(lot(8, 0), cube(), { r: 0, c: 0, z: 0 }), 'placement-bad', null);
  refused(A.place(lot(8, 0), cube(), { r: 0, c: 0, facing: 0, z: 0.5 }), 'placement-bad', 'z');
  refused(A.place(lot(8, 0), cube(), at(0, 0, 4)), 'placement-bad', 'facing');
});
t('read 1 F1: every story and placement number is bounded, so every block coordinate a refusal names is exact', () => {
  // kills: AN16 — the reviewer's fixtures: past 2^53 / 4 the 4x map rounded the named cell; they are now out of the domain
  const L = lot(4, 0, [], [-16, 32]);
  refused(A.place(L, { id: 'b', runs: [[0, 0, 9007199254740990, 9007199254740991]] }, at(0, 0, 0, 1)), 'run-bad', 0);
  refused(A.place(L, { id: 'b', runs: [[0, 9007199254740991, 0, 1], [1, 0, 0, 1]] }, at(0, 1)), 'run-bad', 0);
  // kills: AN16 — the story bound is 2^20 either way, inclusive
  refused(A.place(L, { id: 'b', runs: [[0, 0, 0, (1 << 20) + 1]] }, at(0, 0)), 'run-bad', 0);
  refused(A.place(L, { id: 'b', runs: [[0, 0, -(1 << 20) - 1, 0]] }, at(0, 0)), 'run-bad', 0);
  refused(A.place(L, { id: 'b', runs: [[(1 << 20) + 1, 0, 0, 1]] }, at(0, 0)), 'run-bad', 0);
  const edge = A.place(L, { id: 'b', runs: [[0, 0, 0, 1 << 20]] }, at(0, 0));
  assert.deepStrictEqual([edge.reason, edge.at], ['outside-band', [0, 4 * (1 << 20)]]);
  // kills: AN17 — the placement bound is 2^30 either way, inclusive, per field
  refused(A.place(L, cube(), at(0, 0, 0, (2 ** 30) + 1)), 'placement-bad', 'z');
  refused(A.place(L, cube(), at(-(2 ** 30) - 1, 0)), 'placement-bad', 'r');
  const far = A.place(L, cube(), at(0, 0, 0, 2 ** 30));
  assert.deepStrictEqual([far.reason, far.at], ['outside-band', [2 ** 30, 2 ** 30 + 4]]);
});
t('the law order: lattice, then building, then placement, then the fit', () => {
  refused(A.place({}, null, null), 'lattice-bad', null);
  refused(A.place(lot(4, 0), null, null), 'building-bad', null);
  refused(A.place(lot(4, 0), cube(), null), 'placement-bad', null);
});
t('the earth list and the acts are in row, column order, ground edits before fills', () => {
  const r = A.place(lot(12, (rr, cc) => (rr + cc) % 3), { id: 'h', runs: [[0, 0, 0, 1], [0, 1, 0, 2]] }, at(1, 1, 1, 1));
  const firstFill = r.acts.findIndex((a) => a.op === 'fill');
  assert.ok(r.acts.slice(0, firstFill).every((a) => a.op === 'ground'));
  for (let i = 1; i < r.earth.length; i++) assert.ok(r.earth[i - 1][0] < r.earth[i][0] || (r.earth[i - 1][0] === r.earth[i][0] && r.earth[i - 1][1] < r.earth[i][1]));
});
t('pure: same inputs, same bytes; inputs untouched', () => {
  const L = lot(10, 1), B = { id: 'h', runs: [[0, 0, 0, 2], [1, 0, 0, 1]] }, P = at(2, 2, 3, 1);
  const before = JSON.stringify([L, B, P]);
  assert.strictEqual(A.canonical(A.place(L, B, P)), A.canonical(A.place(...JSON.parse(before))));
  assert.strictEqual(JSON.stringify([L, B, P]), before);
});
t('the module reads no clock, randomness, file or network at import', () => {
  const src = fs.readFileSync(path.join(__dirname, 'anchor.js'), 'utf8').split('// ---- CLI')[0];
  for (const w of ['Date', 'Math.random', 'readFileSync', 'require' + '(', 'fet' + 'ch(']) assert.ok(!src.includes(w), w);
});
function cli(args) { return spawnSync(process.execPath, [path.join(__dirname, 'anchor.js'), ...args], { encoding: 'utf8' }); }
t('CLI: place prints canonical JSON; refusals one line on stderr; each file judged before the next is opened', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'anchor-'));
  try {
    const l = path.join(d, 'l.json'), b = path.join(d, 'b.json'), p = path.join(d, 'p.json'), bad = path.join(d, 'bad.json');
    fs.writeFileSync(l, JSON.stringify(lot(8, 0))); fs.writeFileSync(b, JSON.stringify(cube())); fs.writeFileSync(p, JSON.stringify(at(0, 0)));
    fs.writeFileSync(bad, JSON.stringify({ v: 2 }));
    let r = cli(['place', l, b, p]);
    assert.strictEqual(r.status, 0);
    assert.strictEqual(r.stdout, A.canonical(A.place(lot(8, 0), cube(), at(0, 0))) + '\n');
    r = cli(['place', bad, path.join(d, 'none.json'), p]);
    assert.deepStrictEqual([r.status, JSON.parse(r.stderr).reason], [3, 'lattice-bad']);
    r = cli(['place', l, path.join(d, 'none.json'), p]);
    assert.deepStrictEqual([r.status, JSON.parse(r.stderr).reason], [3, 'unreadable']);
    assert.strictEqual(cli(['place', l, b]).status, 2);
    assert.strictEqual(cli([]).status, 2);
    assert.strictEqual(cli(['--help']).status, 0);
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});
// ---- v1.2: the caller-reader (owed gift-api-reads-judged-arrays-by-index, 4 of 7): judged values are snapshots ----
t('v1.2: a placement field behind a getter is refused at that field, and the getter never runs', () => {
  let ran = 0;
  const P = { r: 0, c: 0, z: 0 };
  Object.defineProperty(P, 'facing', { enumerable: true, get() { ran++; return 0; } });
  refused(A.place(lot(8, 0), cube(), P), 'placement-bad', 'facing');
  assert.strictEqual(ran, 0);
});
t('v1.2: place() reads the judged placement once: a field that would change on a second read cannot move the house', () => {
  // a Proxy whose 'r' reads 0 the first time and 4 after, by either road (get or descriptor): read twice, the house
  // would land four blocks south of where it was judged
  let reads = 0;
  const next = () => { reads++; return reads === 1 ? 0 : 4; };
  const P = new Proxy(at(0, 0, 0, 0), {
    get(o, k, rcv) { return k === 'r' ? next() : Reflect.get(o, k, rcv); },
    getOwnPropertyDescriptor(o, k) {
      const d = Reflect.getOwnPropertyDescriptor(o, k);
      return k === 'r' ? { ...d, value: next() } : d;
    },
  });
  const r = A.place(lot(8, 0), cube(), P);
  assert.ok(r.ok, JSON.stringify(r));
  assert.deepStrictEqual(r.footprint, [0, 0, 4, 4]);
});
t('v1.2: a building\'s runs are read by index, so the caller\'s own iterator never runs', () => {
  const runs = [[0, 0, 0, 1]];
  runs[Symbol.iterator] = function* () { yield [0, 1, 0, 1]; };
  const r = A.place(lot(8, 0), { id: 'house', runs }, at(0, 0));
  assert.ok(r.ok, JSON.stringify(r));
  assert.deepStrictEqual(r.footprint, [0, 0, 4, 4]);
});
t('v1.2 (guard): a hole in a building\'s runs is still refused at its index under the new reader', () => {
  const runs = [[0, 0, 0, 1], , [0, 2, 0, 1]];   // eslint-disable-line no-sparse-arrays
  refused(A.place(lot(16, 0), { id: 'house', runs }, at(0, 0)), 'run-bad', 1);
});
t('v1.2: an inherited building id is no id', () => {
  const B = Object.create({ id: 'house' });
  B.runs = [[0, 0, 0, 1]];
  refused(A.place(lot(8, 0), B, at(0, 0)), 'id-bad', null);
});
t('v1.2: a lattice\'s ground row behind a getter is refused at that row', () => {
  const L = lot(4, 0);
  Object.defineProperty(L.ground, '1', { enumerable: true, get() { return [0, 0, 0, 0]; } });
  refused(A.place(L, cube(), at(0, 0)), 'ground-bad', [1]);
});
t('v1.2: canonical() runs no caller code and answers null for what is not plain JSON', () => {
  let ran = 0;
  const o = {}; Object.defineProperty(o, 'x', { enumerable: true, get() { ran++; return 1; } });
  assert.strictEqual(A.canonical(o), null);
  assert.strictEqual(ran, 0);
  assert.strictEqual(A.canonical({ b: [1, 2], a: 'x' }), '{"a":"x","b":[1,2]}');
});
// ---- v1.3: front() — the default front, joined where the lot is known (owed plat-default-front) -------------------
const fr = (face, facing, ridge, road) => ({ face, facing, ridge, road });
const SIDES = ['n', 'e', 's', 'w'];
t('v1.3: an eave-front house with its ridge north-south fronts the road on its east or west side', () => {
  assert.deepStrictEqual(A.front(fr('eave', 0, 'ns', 'w')), { ok: true, front: 'w' });
  assert.deepStrictEqual(A.front(fr('eave', 0, 'ns', 'e')), { ok: true, front: 'e' });
});
t('v1.3: a gable-front store with its ridge north-south fronts the road on a gable end', () => {
  assert.deepStrictEqual(A.front(fr('gable', 0, 'ns', 'n')), { ok: true, front: 'n' });
  assert.deepStrictEqual(A.front(fr('gable', 0, 'ns', 's')), { ok: true, front: 's' });
});
t('v1.3: the front is the building\'s own side, turned clockwise by the facing to meet the road', () => {
  // facing 1 turns the building's east side to the lot's south
  assert.deepStrictEqual(A.front(fr('eave', 1, 'ns', 's')), { ok: true, front: 'e' });
  // facing 3: an east-west ridge's gable ends (e, w) look north and south; the road on the north takes the east end
  assert.deepStrictEqual(A.front(fr('gable', 3, 'ew', 'n')), { ok: true, front: 'e' });
  assert.deepStrictEqual(A.front(fr('eave', 2, 'ew', 'n')), { ok: true, front: 's' });
});
t('v1.3: when neither face side meets the road the answer is refused, naming the two sides the face looks to', () => {
  refused(A.front(fr('eave', 0, 'ns', 'n')), 'front-off-road', ['e', 'w']);
  refused(A.front(fr('gable', 1, 'ns', 'n')), 'front-off-road', ['e', 'w']);
});
t('v1.3: over all 64 settings exactly one of each face pair meets a road it can meet, and a quarter turn fixes the rest', () => {
  let answered = 0;
  for (const face of ['eave', 'gable']) for (const ridge of ['ns', 'ew']) for (let k = 0; k < 4; k++) for (const road of SIDES) {
    const r = A.front(fr(face, k, ridge, road));
    if (r.ok) {
      answered++;
      assert.strictEqual(SIDES[(SIDES.indexOf(r.front) + k) % 4], road, JSON.stringify([face, ridge, k, road]));
    } else {
      assert.strictEqual(r.reason, 'front-off-road');
      assert.ok(A.front(fr(face, (k + 1) % 4, ridge, road)).ok, 'a quarter turn fixes ' + JSON.stringify([face, ridge, k, road]));
    }
  }
  assert.strictEqual(answered, 32);
});
t('v1.3: the setting is a closed record read once by descriptor, its laws in key order', () => {
  refused(A.front(null), 'front-bad', null);
  refused(A.front([]), 'front-bad', null);
  refused(A.front({ face: 'eave', facing: 0, ridge: 'ns' }), 'front-bad', null);
  refused(A.front(Object.assign(fr('eave', 0, 'ns', 'w'), { extra: 1 })), 'front-bad', null);
  refused(A.front(fr('roof', 0, 'ns', 'w')), 'front-bad', 'face');
  refused(A.front(fr('eave', 4, 'ns', 'w')), 'front-bad', 'facing');
  refused(A.front(fr('eave', 1.5, 'ns', 'w')), 'front-bad', 'facing');
  refused(A.front(fr('eave', 0, 'nw', 'w')), 'front-bad', 'ridge');
  refused(A.front(fr('eave', 0, 'ns', 'up')), 'front-bad', 'road');
  refused(A.front(fr('roof', 9, 'nw', 'up')), 'front-bad', 'face');
});
t('v1.3: a getter on the setting is refused at its field and never run', () => {
  let ran = 0;
  const F = fr('eave', 0, 'ns', 'w');
  Object.defineProperty(F, 'road', { enumerable: true, get() { ran++; return 'w'; } });
  refused(A.front(F), 'front-bad', 'road');
  assert.strictEqual(ran, 0);
  const G = Object.create({ face: 'eave' }); G.facing = 0; G.ridge = 'ns'; G.road = 'w';
  refused(A.front(G), 'front-bad', null);
});
t('v1.3: the CLI front verb prints the canonical answer, or refuses with exit 3', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'anchor-front-'));
  const good = path.join(d, 'good.json'), off = path.join(d, 'off.json');
  fs.writeFileSync(good, JSON.stringify(fr('gable', 0, 'ns', 's')));
  fs.writeFileSync(off, JSON.stringify(fr('eave', 0, 'ns', 'n')));
  const g = spawnSync('node', [path.join(__dirname, 'anchor.js'), 'front', good], { encoding: 'utf8' });
  assert.deepStrictEqual([g.status, g.stdout], [0, '{"front":"s","ok":true}\n']);
  const o = spawnSync('node', [path.join(__dirname, 'anchor.js'), 'front', off], { encoding: 'utf8' });
  assert.strictEqual(o.status, 3);
  assert.deepStrictEqual(JSON.parse(o.stderr), { ok: false, reason: 'front-off-road', at: ['e', 'w'] });
  const u = spawnSync('node', [path.join(__dirname, 'anchor.js'), 'front'], { encoding: 'utf8' });
  assert.strictEqual(u.status, 2);
});
t('the edge says what it does not do', () => assert.ok(/does NOT judge what holds the building up/.test(A.EDGE)));
t('browser attach', () => {
  const vm = require('vm');
  const ctx = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'anchor.js'), 'utf8').split('// ---- CLI')[0], ctx);
  assert.strictEqual(ctx.window.ForestGifts.anchor.STORY, 4);
});

process.stdout.write('test_anchor: ' + pass + ' passed, ' + fail + ' failed\n');
process.exitCode = fail ? 1 : 0;
