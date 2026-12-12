// SPDX-License-Identifier: MIT
// test_roof-form.js — the roof-form battery. Run: node test_roof-form.js
'use strict';
const assert = require('assert');
const cp = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const G = require('./roof-form.js');

let passed = 0;
const tests = [];
const t = (name, fn) => tests.push([name, fn]);

const rect = (h, w, r0 = 0, c0 = 0) => { const s = []; for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) s.push([r0 + r, c0 + c]); return s; };
const R = (cells, form, extra) => Object.assign({ v: 1, cells, form, pitch: [1, 1] }, extra || {});
const refuse = (q, reason, at) => { const r = G.roof(q); assert.strictEqual(r.ok, false, JSON.stringify(r).slice(0, 200)); assert.strictEqual(r.reason, reason); if (at !== undefined) assert.deepStrictEqual(r.at, at); };
const L4 = rect(4, 4).filter(([r, c]) => r < 2 || c < 2);

// ---- the hip is the L-infinity distance ----
t('a 4x4 hip rises one half-block per half-block to a point of 2 in the middle', () => {
  const o = G.roof(R(rect(4, 4), 'hip'));
  assert.strictEqual(o.den, 2); assert.strictEqual(o.top, 4); assert.strictEqual(o.n[4][4], 4);
  assert.deepStrictEqual(o.n[0], [0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.deepStrictEqual(o.n[2], [0, 1, 2, 2, 2, 2, 2, 1, 0]);
  // kills: RF9 — the south eave line is on the outline, at zero, not outside it
  assert.deepStrictEqual(o.n[8], [0, 0, 0, 0, 0, 0, 0, 0, 0]);
});
t('a 4x2 hip carries a ridge one block up along its long axis', () => {
  const o = G.roof(R(rect(2, 4), 'hip'));
  assert.deepStrictEqual(o.n[2], [0, 1, 2, 2, 2, 2, 2, 1, 0]);
  assert.strictEqual(o.top, 2);
});
t("the L's reflex corner keeps its sharp diagonal: (1.5, 1.5) is half a block up, not one and a half", () => {
  const o = G.roof(R(L4, 'hip'));
  assert.strictEqual(o.n[3][3], 1); assert.strictEqual(o.n[2][2], 2); assert.strictEqual(o.n[5][3], 1);
});
t('a courtyard is a wall too: the ring around a one-cell hole falls to it', () => {
  const s = rect(5, 5).filter(([r, c]) => !(r === 2 && c === 2));
  const o = G.roof(R(s, 'hip'));
  assert.strictEqual(o.n[4][4], 0); assert.strictEqual(o.n[3][3], 1); assert.strictEqual(o.n[5][5], null);
  assert.strictEqual(o.top, 2);
});
t('every boundary point stands at zero and neighbours differ by at most the pitch', () => {
  const s = rect(6, 7).filter(([r, c]) => !(r > 3 && c > 4));
  const o = G.roof(R(s, 'hip', { pitch: [3, 2] }));
  for (let i = 0; i < o.n.length; i++) for (let j = 0; j < o.n[0].length; j++) {
    const v = o.n[i][j]; if (v === null) continue;
    for (const [di, dj] of [[0, 1], [1, 0]]) { const u = (o.n[i + di] || [])[j + dj]; if (u !== null && u !== undefined) assert.ok(Math.abs(u - v) <= 3); }
  }
  assert.strictEqual(o.n[0][3], 0); assert.strictEqual(o.n[8][10], 0);
});

// ---- exact at a rational pitch ----
t('pitch 1/2 puts the height over den 4, never a float', () => {
  const o = G.roof(R(rect(4, 4), 'hip', { pitch: [1, 2] }));
  assert.strictEqual(o.den, 4); assert.strictEqual(o.n[4][4], 4); assert.ok(o.n.flat().every((v) => v === null || Number.isInteger(v)));
});
t('pitch 3/2 on the 4x4: the peak is 3 blocks (12/4)', () => {
  const o = G.roof(R(rect(4, 4), 'hip', { pitch: [3, 2] }));
  assert.strictEqual(o.n[4][4], 12); assert.strictEqual(o.den, 4);
});

// ---- courses ----
t('courses are ceil of the centre height: a 45-degree 4x4 hip is 1 on the ring, 2 inside', () => {
  assert.deepStrictEqual(G.roof(R(rect(4, 4), 'hip')).courses, [[1, 1, 1, 1], [1, 2, 2, 1], [1, 2, 2, 1], [1, 1, 1, 1]]);
});
t('courses at pitch 1/2 on the 4x4 are one everywhere (a quarter and three quarters round up)', () => {
  assert.deepStrictEqual(G.roof(R(rect(4, 4), 'hip', { pitch: [1, 2] })).courses, [[1, 1, 1, 1], [1, 1, 1, 1], [1, 1, 1, 1], [1, 1, 1, 1]]);
});
t('a flat roof is zero everywhere and stands no courses', () => {
  const o = G.roof(R(L4, 'flat'));
  assert.strictEqual(o.top, 0); assert.ok(o.courses.flat().every((v) => v === null || v === 0));
  assert.strictEqual(o.courses[3][3], null);
});

// ---- shed ----
for (const [low, at, want] of [['n', [0, 3], 0], ['s', [0, 3], 4], ['w', [3, 0], 0], ['e', [3, 0], 6]]) {
  t('a shed low on the ' + low + ' side rises away from that wall', () => {
    const o = G.roof(R(rect(2, 3), 'shed', { low }));
    assert.strictEqual(o.low, low); assert.strictEqual(o.n[at[0]][at[1]], want);
  });
}
t('a shed roofs an L: one plane over the whole outline', () => {
  const o = G.roof(R(L4, 'shed', { low: 'n' }));
  assert.deepStrictEqual(o.n[7].slice(0, 5), [7, 7, 7, 7, 7]); assert.strictEqual(o.n[7][5], null);
});

// ---- gable ----
t('a gable on a 2x4 runs its ridge east-west by default and rises from the long walls', () => {
  const o = G.roof(R(rect(2, 4), 'gable'));
  assert.strictEqual(o.ridge, 'ew'); assert.deepStrictEqual(o.n[2], [2, 2, 2, 2, 2, 2, 2, 2, 2]); assert.deepStrictEqual(o.n[0][0], 0);
});
t('a gable on a 4x2 runs its ridge north-south by default', () => {
  assert.strictEqual(G.roof(R(rect(4, 2), 'gable')).ridge, 'ns');
});
t('a ridge given across the long axis is honoured', () => {
  const o = G.roof(R(rect(2, 4), 'gable', { ridge: 'ns' }));
  assert.strictEqual(o.ridge, 'ns'); assert.strictEqual(o.n[0][4], 4);
});
t('a square gable with no ridge says which way is needed', () => refuse(R(rect(3, 3), 'gable'), 'ridge-needed', null));
t('a square gable with a ridge roofs', () => assert.strictEqual(G.roof(R(rect(3, 3), 'gable', { ridge: 'ew' })).top, 3));
t('a gable on an L cannot roof yet, and names the first missing cell', () => refuse(R(L4, 'gable'), 'gable-needs-rectangle', [2, 2]));
t('a gable missing only its last cell is no rectangle', () => refuse(R(rect(2, 3).slice(0, 5), 'gable'), 'gable-needs-rectangle', [1, 2]));

// ---- the outline's honest failures ----
t('two blocks meeting at a corner are a pinch, named at the vertex', () => refuse(R([[0, 0], [1, 1]], 'hip'), 'pinch', [1, 1]));
t('a pinch beats every form, flat included', () => refuse(R([[5, 5], [6, 6], [5, 4]], 'flat'), 'pinch', [6, 6]));
t('a wall that doubles back to touch itself is a pinch too', () => {
  const s = rect(3, 3).filter(([r, c]) => !(r === 1 && c === 1) && !(r === 0 && c === 0)).concat([[1, 1]]).filter(([r, c]) => !(r === 1 && c === 1));
  // a ring of 3x3 missing the centre and the corner (0, 0): the hole touches the outside at vertex (1, 1)
  refuse(R(s, 'hip'), 'pinch', [1, 1]);
});
t('two separate blocks are a split, named at the first cell the flood does not reach', () => refuse(R([[0, 0], [0, 2]], 'hip'), 'split', [0, 2]));
t('mansard and gambrel are open on the lattice', () => { refuse(R(rect(2, 2), 'mansard'), 'form-open', null); refuse(R(rect(2, 2), 'gambrel'), 'form-open', null); });
t('a pinch is judged before a form is called open', () => refuse(R([[0, 0], [1, 1]], 'mansard'), 'pinch'));

// ---- reading, in order ----
t('a non-object is roof-bad', () => { refuse(null, 'roof-bad'); refuse([1], 'roof-bad'); });
t('a missing or extra key is roof-bad', () => { refuse({ v: 1, cells: [[0, 0]], form: 'hip' }, 'roof-bad'); refuse(R([[0, 0]], 'hip', { x: 1 }), 'roof-bad'); });
t('a key spelled "cells,form" is not a known key', () => refuse({ v: 1, 'cells,form': 1, form: 'hip', pitch: [1, 1], cells: [[0, 0]] }, 'roof-bad'));
t('version 2 is roof-version, and is judged before the form', () => refuse({ v: 2, cells: 1, form: 'dome', pitch: 0 }, 'roof-version'));
t('an unknown form is form-bad, judged before the pitch', () => refuse({ v: 1, cells: 1, form: 'dome', pitch: 0 }, 'form-bad'));
t('a pitch of 0, 65, 1.5 or a string is pitch-bad at its index', () => {
  refuse(R([[0, 0]], 'hip', { pitch: [0, 1] }), 'pitch-bad', 0); refuse(R([[0, 0]], 'hip', { pitch: [1, 65] }), 'pitch-bad', 1);
  refuse(R([[0, 0]], 'hip', { pitch: [1.5, 1] }), 'pitch-bad', 0); refuse(R([[0, 0]], 'hip', { pitch: ['1', 1] }), 'pitch-bad', 0);
  refuse(R([[0, 0]], 'hip', { pitch: [1] }), 'pitch-bad', null);
});
t('a sparse pitch is pitch-bad at the hole', () => { const p = [1, 1]; delete p[1]; refuse(R([[0, 0]], 'hip', { pitch: p }), 'pitch-bad', 1); });
t('a shed needs a low side; nothing else may carry one', () => {
  refuse(R([[0, 0]], 'shed'), 'low-bad'); refuse(R([[0, 0]], 'shed', { low: 'up' }), 'low-bad'); refuse(R([[0, 0]], 'hip', { low: 'n' }), 'low-bad');
});
t('a ridge only on a gable, and only ns or ew', () => { refuse(R([[0, 0]], 'hip', { ridge: 'ns' }), 'ridge-bad'); refuse(R([[0, 0]], 'gable', { ridge: 'up' }), 'ridge-bad'); });
t('cells must be a non-empty list', () => { refuse(R({}, 'hip'), 'cells-bad'); refuse(R([], 'hip'), 'empty'); });
t('a bad cell is named by its index, holes included', () => {
  refuse(R([[0, 0], [-1, 0]], 'hip'), 'cell-bad', 1); refuse(R([[0, 0], [0]], 'hip'), 'cell-bad', 1); refuse(R([[0, 1.5]], 'hip'), 'cell-bad', 0);
  const s = [[0, 0], [0, 1]]; delete s[0]; refuse(R(s, 'hip'), 'cell-bad', 0);
  const e = [0, 1]; delete e[1]; refuse(R([e], 'hip'), 'cell-bad', 0);
});
t('a cell given twice is named at its second place', () => refuse(R([[0, 0], [0, 1], [0, 0]], 'hip'), 'cell-twice', 2));
t('an outline wider than 96 cells is outline-over', () => refuse(R([[0, 0], [0, 96]], 'hip'), 'outline-over'));
t('more than 4096 cells is cells-over, before any cell is read', () => refuse(R(new Array(4097).fill(0), 'hip'), 'cells-over'));

// ---- read 1: the API reads only what it judged ----
t('read 1 F1: an inherited ridge is no ridge, and an inherited null cannot pick the formula', () => {
  // kills: RF25 — read() copied R.ridge through the prototype after judging only an own key
  refuse(Object.assign(Object.create({ ridge: 'ew' }), R([[0, 0]], 'gable')), 'ridge-needed', null);
  const o = G.roof(Object.assign(Object.create({ ridge: null }), R(rect(2, 4), 'gable')));
  assert.strictEqual(o.ridge, 'ew'); assert.deepStrictEqual(o.n[2], [2, 2, 2, 2, 2, 2, 2, 2, 2]);
  // an inherited low side is no low side either (a shed demands an own key)
  refuse(Object.assign(Object.create({ low: 'e' }), R(rect(2, 3), 'shed')), 'low-bad');
});
t('read 1 F2: cells are read by index once, into a snapshot; a caller iterator never changes the answer', () => {
  // kills: RF27 — a cell destructured through its own iterator after its indices were judged
  const c = [[0, 0]]; c[0][Symbol.iterator] = function* () { yield 0.5; yield 0; };
  assert.deepStrictEqual(G.roof(R(c, 'hip')).origin, [0, 0]);
  // kills: RF27 — the list iterated through its own iterator
  const d = [[0, 0], [0, 1]]; d[Symbol.iterator] = function* () { yield [0, 1]; };
  assert.strictEqual(G.canonical(G.roof(R(d, 'hip'))), G.canonical(G.roof(R([[0, 0], [0, 1]], 'hip'))));
});

// ---- shape of the answer ----
t('the origin is the bounding box corner and the grid is relative to it', () => {
  const o = G.roof(R(rect(2, 2, 10, 20), 'hip'));
  assert.deepStrictEqual(o.origin, [10, 20]); assert.strictEqual(o.h, 2); assert.strictEqual(o.w, 2); assert.strictEqual(o.n.length, 5);
});
t('cell order does not change the answer', () => {
  const s = rect(3, 5).filter(([r, c]) => r !== 2 || c < 3);
  assert.strictEqual(G.canonical(G.roof(R(s, 'hip'))), G.canonical(G.roof(R(s.slice().reverse(), 'hip'))));
});
t('the input is not changed', () => { const q = R(L4, 'hip'); const before = JSON.stringify(q); G.roof(q); assert.strictEqual(JSON.stringify(q), before); });

// ---- the CLI and the browser ----
function cli(doc, raw) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'roof-'));
  const f = path.join(d, 'r.json');
  fs.writeFileSync(f, raw !== undefined ? raw : JSON.stringify(doc));
  const r = cp.spawnSync('node', [path.join(__dirname, 'roof-form.js'), 'roof', f], { encoding: 'utf8' });
  fs.rmSync(d, { recursive: true });
  return r;
}
t('the reader runs no caller code: a getter at any judged place fails that place\'s own law, in the same order', () => {
  let ran = 0;
  const get = (v) => ({ get() { ran++; return v; }, enumerable: true });
  const base = () => ({ v: 1, form: 'flat', pitch: [1, 1], cells: [[0, 0], [0, 1]] });
  const at = (k, v) => { const R = base(); Object.defineProperty(R, k, get(v)); return R; };
  assert.strictEqual(G.roof(at('v', 1)).reason, 'roof-version');
  assert.strictEqual(G.roof(at('form', 'flat')).reason, 'form-bad');
  assert.strictEqual(G.roof(at('pitch', [1, 1])).reason, 'pitch-bad');
  assert.strictEqual(G.roof(at('cells', [[0, 0]])).reason, 'cells-bad');
  const p = [1, 1]; Object.defineProperty(p, '1', get(1));
  assert.strictEqual(G.roof(Object.assign(base(), { pitch: p })).reason, 'pitch-bad');
  const c = [[0, 0], [0, 1]]; Object.defineProperty(c, '1', get([0, 1]));
  assert.deepStrictEqual([G.roof(Object.assign(base(), { cells: c })).reason, G.roof(Object.assign(base(), { cells: c })).at], ['cell-bad', 1]);
  const e = [0, 1]; Object.defineProperty(e, '0', get(0));
  assert.deepStrictEqual([G.roof(Object.assign(base(), { cells: [[0, 0], e] })).reason, G.roof(Object.assign(base(), { cells: [[0, 0], e] })).at], ['cell-bad', 1]);
  const sh = { v: 1, form: 'shed', pitch: [1, 2], cells: [[0, 0]] }; Object.defineProperty(sh, 'low', get('n'));
  assert.strictEqual(G.roof(sh).reason, 'low-bad');
  const hidden = base(); Object.defineProperty(hidden, 'extra', { value: 1, enumerable: false });
  assert.strictEqual(G.roof(hidden).reason, 'roof-bad');
  const sym = base(); sym[Symbol('s')] = 1;
  assert.strictEqual(G.roof(sym).reason, 'roof-bad');
  assert.strictEqual(ran, 0);
  assert.strictEqual(G.roof(base()).ok, true);
});
t('canonical serializes a plain value without running the caller\'s code, and answers null for anything else', () => {
  let ran = 0;
  assert.strictEqual(G.canonical({ get x() { ran++; return 7; } }), null);
  const a = [1]; a.map = () => ['99'];
  assert.strictEqual(G.canonical(a), '[1]');
  assert.strictEqual(G.canonical({ get x() { throw new Error('boom'); } }), null);
  assert.strictEqual(G.canonical([1, , 3]), null);
  assert.strictEqual(G.canonical({ b: [1, 'two', null, true], a: { y: 0.5 } }), '{"a":{"y":0.5},"b":[1,"two",null,true]}');
  assert.strictEqual(ran, 0);
});
t('the CLI roofs on exit 0 with canonical JSON, the same bytes twice', () => {
  const a = cli(R(L4, 'hip')), b = cli(R(L4, 'hip'));
  assert.strictEqual(a.status, 0); assert.strictEqual(a.stdout, b.stdout); assert.strictEqual(a.stdout, G.canonical(G.roof(R(L4, 'hip'))) + '\n');
});
t("the CLI's can't-roof is exit 3 with the player's sentence", () => {
  const r = cli(R([[0, 0], [1, 1]], 'hip'));
  assert.strictEqual(r.status, 3); const e = JSON.parse(r.stderr); assert.strictEqual(e.reason, 'pinch'); assert.strictEqual(e.say, G.SAY.pinch); assert.strictEqual(r.stdout, '');
});
t('the CLI reads 1.0 as 1', () => {
  const r = cli(null, '{"v":1.0,"cells":[[0,0.0],[0,1]],"form":"hip","pitch":[1,1e0]}');
  assert.strictEqual(r.status, 0); assert.strictEqual(r.stdout, G.canonical(G.roof(R([[0, 0], [0, 1]], 'hip'))) + '\n');
});
t('the CLI refuses an unreadable file on exit 3 and bad usage on exit 2', () => {
  assert.strictEqual(cli(null, '{').status, 3);
  assert.strictEqual(cp.spawnSync('node', [path.join(__dirname, 'roof-form.js'), 'roof'], { encoding: 'utf8' }).status, 2);
  const h = cp.spawnSync('node', [path.join(__dirname, 'roof-form.js'), '--help'], { encoding: 'utf8' });
  assert.strictEqual(h.status, 0); assert.ok(h.stdout.includes(G.EDGE));
});
t('in a browser it hangs on window.ForestGifts', () => {
  const ctx = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'roof-form.js'), 'utf8'), ctx);
  assert.strictEqual(typeof ctx.window.ForestGifts['roof-form'].roof, 'function');
});

// ---- v1.3: the eave-distance hip (owed roof-form-eave-distance-hip; the roof-framing pack's DERIVED-R3 (3)) ----
t('v1.3: a wall is no eave: a 1x2 hip walled on its east end rises to the wall instead of falling to it', () => {
  const o = G.roof(R(rect(1, 2), 'hip', { walls: [[0, 1, 'e']] }));
  assert.ok(o.ok, JSON.stringify(o));
  assert.deepStrictEqual(o.n[1], [0, 1, 1, 1, 1]);          // the plain hip reads [0, 1, 1, 1, 0]
  assert.deepStrictEqual(o.n[0], [0, 0, 0, 0, 0]);          // the wall's ends lie on eaves, so they stay at zero
  assert.deepStrictEqual(o.walls, [[0, 1, 'e']]);
});
t('v1.3: a 2x2 hip walled along its whole east side: distance along the roof to the nearest eave', () => {
  const o = G.roof(R(rect(2, 2), 'hip', { walls: [[1, 1, 'e'], [0, 1, 'e']] }));
  assert.deepStrictEqual(o.n[1], [0, 1, 1, 1, 1]);
  assert.deepStrictEqual(o.n[2], [0, 1, 2, 2, 2]);          // the plain hip reads [0, 1, 2, 1, 0]
  assert.deepStrictEqual(o.n[3], [0, 1, 1, 1, 1]);
  assert.deepStrictEqual(o.walls, [[0, 1, 'e'], [1, 1, 'e']]);   // sorted
  assert.strictEqual(o.top, 2);
});
t('v1.3: with no walls (absent or empty) the eave-distance hip is the hip, point for point', () => {
  const court = rect(5, 5).filter(([r, c]) => !(r === 2 && c === 2));
  for (const cells of [rect(4, 4), rect(3, 7), L4, court]) {
    const a = G.roof(R(cells, 'hip')), b = G.roof(R(cells, 'hip', { walls: [] }));
    assert.deepStrictEqual(b.n, a.n); assert.deepStrictEqual(b.courses, a.courses); assert.strictEqual(b.top, a.top);
  }
});
t("v1.3: a walled reflex corner reaches an eave only along the roof, never across the outside notch", () => {
  // the L's notch is outside; walling the L's inner sides makes the inner corner's neighbours far from any eave
  const o = G.roof(R(L4, 'hip', { walls: [[1, 2, 's'], [1, 3, 's'], [2, 1, 'e'], [3, 1, 'e']] }));
  assert.ok(o.ok, JSON.stringify(o));
  // the reflex corner (doubled 4, 4) is on the walls only: it must reach an eave along the roof, never diagonally
  // through the notch's cell (2, 2); its nearest eave along the roof is the walls' far ends, 4 half-steps away
  assert.strictEqual(o.n[4][4], 4);
});
t("v1.3: the walls' laws, in order: only a hip, an entry's shape, on the boundary, once, and an eave left", () => {
  refuse(R(rect(2, 4), 'gable', { walls: [[0, 0, 'n']] }), 'walls-bad');
  refuse(R(rect(2, 2), 'hip', { walls: 'e' }), 'walls-bad');
  refuse(R(rect(2, 2), 'hip', { walls: [[0, 0]] }), 'wall-bad', 0);
  refuse(R(rect(2, 2), 'hip', { walls: [[0, 0, 'n'], [0, 0, 'up']] }), 'wall-bad', 1);
  refuse(R(rect(2, 2), 'hip', { walls: [[0, 0, 'e']] }), 'wall-not-boundary', 0);        // between two cells
  refuse(R(rect(2, 2), 'hip', { walls: [[5, 5, 'n']] }), 'wall-not-boundary', 0);        // no such cell
  refuse(R(rect(2, 2), 'hip', { walls: [[0, 0, 'n'], [0, 0, 'n']] }), 'wall-twice', 1);
  const all = [[0, 0, 'n'], [0, 0, 'w'], [0, 1, 'n'], [0, 1, 'e'], [1, 0, 's'], [1, 0, 'w'], [1, 1, 's'], [1, 1, 'e']];
  refuse(R(rect(2, 2), 'hip', { walls: all }), 'no-eave');
  refuse(R(rect(2, 2), 'hip', { walls: [[0, 0, 'n']], low: 'n' }), 'low-bad');          // the older laws still first
});
t("v1.3: a caller's getter in the walls is no value and never runs", () => {
  let ran = false; const w = [0, 0, 'n']; Object.defineProperty(w, '2', { get() { ran = true; return 'n'; } });
  refuse(R(rect(2, 2), 'hip', { walls: [w] }), 'wall-bad', 0); assert.strictEqual(ran, false);
});

for (const [name, fn] of tests) {
  try { fn(); passed++; } catch (e) { console.log('FAIL', name, '\n ', e.message.split('\n')[0]); }
}
console.log(passed + '/' + tests.length + ' passed');
process.exitCode = passed === tests.length ? 0 : 1;
