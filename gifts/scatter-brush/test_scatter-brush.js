#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// test_scatter-brush.js — the battery: the per-cell draw (FNV-1a 32 against its published vectors), the talus brush
// (idempotent, monotone in density, window-consistent, avoided cells reported), the seed's erratics (count, distinct,
// avoided, the KP's one sentence), the cliff faces (strictly above the threshold, four neighbours, sorted), every
// refusal by law, the readers' promises, and the CLI.
'use strict';
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawnSync } = require('child_process');
const S = require(path.join(__dirname, 'scatter-brush.js'));

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; } catch (e) { fail++; process.stdout.write('FAIL ' + name + '\n  ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e) + '\n'); }
}
const refused = (r, law) => { assert.strictEqual(r.ok, false, JSON.stringify(r)); assert.strictEqual(r.law, law); };
const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r; };
const rect = (r0, c0, r1, c1) => { const o = []; for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) o.push([r, c]); return o; };
const key = (p) => p[0] + ',' + p[1];

// ---- the draw ----
t('fnv1a32 matches the published FNV-1a 32 vectors', () => {
  assert.strictEqual(S.fnv1a32(''), 0x811c9dc5);
  assert.strictEqual(S.fnv1a32('a'), 0xe40c292c);
  assert.strictEqual(S.fnv1a32('foobar'), 0xbf9cf968);
});
t('draw is the hash of "<salt>:<seed>:<r>:<c>"', () => {
  assert.strictEqual(S.draw('talus', 7, 3, 4), S.fnv1a32('talus:7:3:4'));
  assert.notStrictEqual(S.draw('talus', 7, 3, 4), S.draw('erratic', 7, 3, 4));
});

// ---- brush ----
const B = (o) => Object.assign({ seed: 42, side: 64, stroke: rect(10, 10, 29, 29), density: 300 }, o || {});
t('brush: a cell is rock exactly when its draw mod 1000 is under the density', () => {
  const r = ok(S.brush(B()));
  const want = rect(10, 10, 29, 29).filter(([a, b]) => S.draw('talus', 42, a, b) % 1000 < 300);
  assert.deepStrictEqual(r.rocks, want);
  assert.deepStrictEqual([r.cells, r.density, r.skipped], [400, 300, []]);
  assert.ok(r.rocks.length > 80 && r.rocks.length < 160, String(r.rocks.length));
});
t('brush is idempotent: the same stroke twice, or doubled, is the same rock', () => {
  const a = ok(S.brush(B())), b = ok(S.brush(B({ stroke: rect(10, 10, 29, 29).concat(rect(10, 10, 29, 29)) })));
  assert.deepStrictEqual(a.rocks, b.rocks);
  assert.strictEqual(b.cells, 400);
});
t('brush is monotone in density and spans none to all', () => {
  const lo = new Set(ok(S.brush(B({ density: 200 }))).rocks.map(key));
  for (const k of lo) assert.ok(new Set(ok(S.brush(B({ density: 600 }))).rocks.map(key)).has(k));
  assert.deepStrictEqual(ok(S.brush(B({ density: 0 }))).rocks, []);
  assert.strictEqual(ok(S.brush(B({ density: 1000 }))).rocks.length, 400);
});
t('brush is window-consistent: a cell answers the same in any stroke', () => {
  const big = new Set(ok(S.brush(B())).rocks.map(key));
  const small = ok(S.brush(B({ stroke: rect(15, 15, 18, 22) }))).rocks.map(key);
  for (const k of small) assert.ok(big.has(k));
  for (const [a, b] of rect(15, 15, 18, 22)) assert.strictEqual(small.includes(a + ',' + b), big.has(a + ',' + b));
});
t('brush reports avoided stroke cells as skipped, never rock', () => {
  const r = ok(S.brush(B({ density: 1000, avoid: rect(10, 10, 11, 29) })));
  assert.strictEqual(r.rocks.length, 360);
  assert.deepStrictEqual(r.skipped, rect(10, 10, 11, 29));
  const s = ok(S.brush(B({ density: 1000, avoid: [[0, 0]] })));
  assert.deepStrictEqual(s.skipped, []);
});
t('a different seed draws different rock', () => {
  assert.notDeepStrictEqual(ok(S.brush(B())).rocks, ok(S.brush(B({ seed: 43 }))).rocks);
});

// ---- erratics ----
const E = (o) => Object.assign({ seed: 42, side: 64, count: 5 }, o || {});
t('erratics: the count cells with the least draws, distinct, sorted, with the KP\'s one sentence', () => {
  const r = ok(S.erratics(E()));
  const all = rect(0, 0, 63, 63).map(([a, b]) => [S.draw('erratic', 42, a, b), a, b]).sort((x, y) => x[0] - y[0] || x[1] - y[1] || x[2] - y[2]);
  const want = all.slice(0, 5).map(([, a, b]) => [a, b]).sort((x, y) => x[0] - y[0] || x[1] - y[1]);
  assert.deepStrictEqual(r.erratics, want);
  assert.strictEqual(r.came_from, 'north-west');
  assert.strictEqual(new Set(r.erratics.map(key)).size, 5);
});
t('erratics avoid the caller\'s cells, and a lot with fewer free cells gives them all', () => {
  const first = ok(S.erratics(E())).erratics;
  const r = ok(S.erratics(E({ avoid: first })));
  for (const p of r.erratics) assert.ok(!first.map(key).includes(key(p)));
  assert.strictEqual(r.erratics.length, 5);
  const tiny = ok(S.erratics(E({ side: 2, count: 9, avoid: [[0, 0]] })));
  assert.deepStrictEqual(tiny.erratics, [[0, 1], [1, 0], [1, 1]]);
  assert.deepStrictEqual(ok(S.erratics(E({ count: 0 }))).erratics, []);
});

// ---- cliffs ----
t('cliffs: a face where a cell stands more than the threshold above a neighbour, in n w e s order', () => {
  const h = [[0, 0, 0], [0, 5, 0], [0, 0, 4]];
  const r = ok(S.cliffs({ heights: h, threshold: 3 }));
  assert.deepStrictEqual(r.faces, [
    { at: [1, 1], toward: 'n', drop: 5 }, { at: [1, 1], toward: 'w', drop: 5 },
    { at: [1, 1], toward: 'e', drop: 5 }, { at: [1, 1], toward: 's', drop: 5 },
    { at: [2, 2], toward: 'n', drop: 4 }, { at: [2, 2], toward: 'w', drop: 4 }]);
  assert.strictEqual(r.threshold, 3);
});
t('cliffs: a step equal to the threshold is no cliff; the grid\'s edge is not a step', () => {
  assert.deepStrictEqual(ok(S.cliffs({ heights: [[3, 0]], threshold: 3 })).faces, []);
  assert.deepStrictEqual(ok(S.cliffs({ heights: [[4, 0]], threshold: 3 })).faces, [{ at: [0, 0], toward: 'e', drop: 4 }]);
  assert.deepStrictEqual(ok(S.cliffs({ heights: [[9]], threshold: 1 })).faces, []);
  assert.deepStrictEqual(ok(S.cliffs({ heights: [[-5, 0]], threshold: 3 })).faces, [{ at: [0, 1], toward: 'w', drop: 5 }]);
});

// ---- refusals ----
t('brush refusals by law', () => {
  refused(S.brush(null), 'shape');
  refused(S.brush(Object.assign(B(), { x: 1 })), 'shape');
  refused(S.brush(B({ seed: -1 })), 'seed');
  refused(S.brush(B({ seed: 2 ** 32 })), 'seed');
  refused(S.brush(B({ side: 0 })), 'side');
  refused(S.brush(B({ side: 641 })), 'side');
  refused(S.brush(B({ stroke: [[64, 0]] })), 'stroke');
  refused(S.brush(B({ stroke: [[1.5, 0]] })), 'stroke');
  refused(S.brush(B({ density: 1001 })), 'density');
  refused(S.brush(B({ avoid: [[0]] })), 'avoid');
});
t('erratics and cliffs refusals by law', () => {
  refused(S.erratics(E({ count: 65 })), 'count');
  refused(S.erratics(Object.assign(E(), { stroke: [] })), 'shape');
  refused(S.cliffs({ heights: [[0, 0], [0]], threshold: 3 }), 'heights');
  refused(S.cliffs({ heights: [], threshold: 3 }), 'heights');
  refused(S.cliffs({ heights: [[2 ** 21]], threshold: 3 }), 'heights');
  refused(S.cliffs({ heights: [[0]], threshold: 0 }), 'threshold');
});

// ---- the readers' promises, the api, the CLI ----
t('a getter is no value and never runs', () => {
  let ran = 0;
  const o = B(); Object.defineProperty(o, 'density', { enumerable: true, get() { ran++; return 5; } });
  refused(S.brush(o), 'density');
  assert.strictEqual(ran, 0);
});
t('the api is frozen; canonical refuses what is not plain', () => {
  assert.ok(Object.isFrozen(S));
  assert.strictEqual(S.canonical({ a: NaN }), null);
  assert.strictEqual(S.CAME_FROM, 'north-west');
});
t('the CLI: brush, erratics and cliffs; exit 3 refusals; exit 2 usage', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sb-'));
  const run = (a) => spawnSync(process.execPath, [path.join(__dirname, 'scatter-brush.js')].concat(a), { encoding: 'utf8' });
  const f = path.join(dir, 'c.json');
  fs.writeFileSync(f, JSON.stringify(B({ stroke: rect(0, 0, 3, 3) })));
  let r = run(['brush', f]);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.deepStrictEqual(JSON.parse(r.stdout).cells, 16);
  fs.writeFileSync(f, JSON.stringify(E()));
  assert.strictEqual(run(['erratics', f]).status, 0);
  fs.writeFileSync(f, JSON.stringify({ heights: [[0]], threshold: 0 }));
  r = run(['cliffs', f]);
  assert.strictEqual(r.status, 3);
  assert.strictEqual(JSON.parse(r.stderr.trim()).law, 'threshold');
  assert.strictEqual(run([]).status, 2);
  assert.strictEqual(run(['plant', f]).status, 2);
  r = run(['--help']);
  assert.ok(r.status === 0 && r.stdout.includes(S.EDGE));
  fs.rmSync(dir, { recursive: true });
});
t('in a browser it attaches to window.ForestGifts', () => {
  const src = fs.readFileSync(path.join(__dirname, 'scatter-brush.js'), 'utf8').replace(/^#![^\n]*\n/, '');
  const win = {};
  new Function('window', 'module', 'require', src)(win, undefined, undefined);
  assert.strictEqual(typeof win.ForestGifts['scatter-brush'].brush, 'function');
});

process.stdout.write('test_scatter-brush: ' + pass + ' passed, ' + fail + ' failed\n');
process.exitCode = fail ? 1 : 0;
