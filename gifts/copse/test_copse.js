#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// test_copse.js — copse's battery: node test_copse.js
'use strict';
const assert = require('assert'), path = require('path'), fs = require('fs'), os = require('os'), cp = require('child_process');
const FILE = path.join(__dirname, 'copse.js'), C = require(FILE);
let n = 0; const t = (name, f) => { try { f(); n++; } catch (e) { console.log('FAIL ' + name + ': ' + e.message); process.exitCode = 1; } };
const grid = (h, w) => Array.from({ length: h * w }, (_, i) => [Math.floor(i / w), i % w]);
const K = (o) => Object.assign({ seed: 7, cells: grid(40, 40), size: 6, mix: [['a', 1], ['b', 1]] }, o);
const alike = (kinds, w) => { let same = 0, all = 0; kinds.forEach((k, i) => { if (i % w) { all++; same += kinds[i - 1] === k; } if (i >= w) { all++; same += kinds[i - w] === k; } }); return same / all; };

t('one kind for each place, in order, and only kinds that were asked for', () => { const r = C.sort(K()); assert(r.ok && r.kinds.length === 1600 && r.kinds.every((k) => k === 'a' || k === 'b') && r.strays === 0); });
t('kinds stand in groups: neighbours are alike far more often than a draw for each alone', () => { const r = C.sort(K()); assert(alike(r.kinds, 40) > 0.8, 'alike ' + alike(r.kinds, 40)); assert(Math.abs(alike(C.sort(K({ stray: 1000 })).kinds, 40) - 0.5) < 0.05); });
t('two equal kinds do not fall in a checkerboard or a stripe (FNV-1a\'s low bit is a parity)', () => {
  const r = C.sort(K({ size: 1, cells: grid(64, 64), stray: 1000 })).kinds.map((k) => k === 'a'), at = (i, j) => r[i * 64 + j];
  for (const [di, dj] of [[0, 1], [1, 0], [1, 1], [0, 2], [2, 0], [0, 8], [8, 0]]) { let same = 0, all = 0; for (let i = 0; i + di < 64; i++) for (let j = 0; j + dj < 64; j++) { all++; same += at(i, j) === at(i + di, j + dj); } assert(Math.abs(same / all - 0.5) < 0.05, [di, dj] + ' ' + same / all); }
});
t('shares are chances: five to one is near five to one over many groups', () => { const r = C.sort(K({ cells: grid(300, 300), size: 4, mix: [['a', 5], ['b', 1]] })), f = r.kinds.filter((k) => k === 'a').length / 90000; assert(Math.abs(f - 5 / 6) < 0.03, String(f)); });
t('a larger size makes fewer groups', () => assert(C.sort(K({ size: 3 })).groups > 2 * C.sort(K({ size: 9 })).groups));
t('a part asked for alone has the kinds it has in the whole', () => { const whole = C.sort(K({ stray: 120 })).kinds, part = grid(40, 40).map((p, i) => [p, i]).filter(([[r, c]]) => r >= 11 && r < 20 && c > 25); assert.deepStrictEqual(C.sort(K({ stray: 120, cells: part.map((x) => x[0]) })).kinds, part.map((x) => whole[x[1]])); });
t('stray 0 strays nobody, 1000 everybody, and 120 near 120 in a thousand', () => { assert(C.sort(K()).strays === 0); const all = C.sort(K({ stray: 1000 })); assert(all.strays === 1600 && all.groups === 0); assert(Math.abs(C.sort(K({ cells: grid(200, 200), stray: 120 })).strays / 40000 - 0.12) < 0.01); });
t('another seed, another wood; the same seed, the same', () => { assert.notDeepStrictEqual(C.sort(K()).kinds, C.sort(K({ seed: 8 })).kinds); assert.deepStrictEqual(C.sort(K()), C.sort(K())); });
t('no places, one place, the far corner, a place asked twice', () => { assert.deepStrictEqual(C.sort(K({ cells: [] })), { ok: true, kinds: [], strays: 0, groups: 0 }); assert(C.sort(K({ cells: [[65535, 65535]], size: 1 })).ok); const r = C.sort(K({ cells: [[3, 3], [3, 3]] })); assert(r.kinds[0] === r.kinds[1] && r.groups === 1); });
t('the nearest middle can stand two squares off, by rows and by columns, and is found (two places in a million, at the edge of a large square)', () => { const two = (cell) => C.sort({ seed: 1, size: 64, mix: [['a', 1], ['b', 1]], cells: [cell] }).kinds[0]; assert(two([512, 29716]) === 'a' && two([5908, 25919]) === 'b'); });
t('each broken law by its name, the first broken one first', () => {
  for (const [law, o] of [['seed', { seed: -1 }], ['seed', { seed: 4294967296 }], ['seed', { seed: 1.5 }], ['cells', { cells: [[0]] }], ['cells', { cells: [[0, 65536]] }], ['cells', { cells: 'x' }], ['size', { size: 0 }], ['size', { size: 257 }], ['mix', { mix: [] }], ['mix', { mix: [['a', 0]] }],
    ['mix', { mix: [['A', 1]] }], ['mix', { mix: [['a', 1], ['a', 2]] }], ['mix', { mix: [['a', 1048576], ['b', 1]] }], ['mix', { mix: [['a'.repeat(65), 1]] }], ['stray', { stray: 1001 }], ['stray', { stray: -1 }], ['shape', { more: 1 }]]) assert.deepStrictEqual(C.sort(K(o)), { ok: false, law, at: null }, law + ' ' + JSON.stringify(o).slice(0, 60));
  assert(C.sort(null).law === 'shape' && C.sort([]).law === 'shape' && C.sort({}).law === 'shape' && C.sort(K({ seed: -1, size: 0 })).law === 'seed');
  assert(C.sort(K({ mix: [['a', 1048576]] })).ok && C.sort(K({ mix: [['a'.repeat(64), 1]] })).ok);
});
t('the caller\'s code never runs', () => { let ran = 0; const o = K(); Object.defineProperty(o, 'size', { get() { ran++; return 6; }, enumerable: true }); assert(C.sort(o).law === 'shape' && ran === 0); });
t('the exports are frozen and the answer is canonical', () => { assert(Object.isFrozen(C) && Object.isFrozen(C.LIMITS)); assert.strictEqual(C.canonical(C.sort(K({ cells: [] }))), '{"groups":0,"kinds":[],"ok":true,"strays":0}'); });
t('the command line: an answer, a refusal, a usage line', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'copse-')), f = path.join(d, 'c.json'), run = (...a) => cp.spawnSync('node', [FILE, ...a], { encoding: 'utf8' });
  fs.writeFileSync(f, JSON.stringify(K())); let r = run('sort', f); assert(r.status === 0 && r.stdout === C.canonical(C.sort(K())) + '\n' && r.stderr === '');
  fs.writeFileSync(f, '{"seed": 1}'); r = run('sort', f); assert(r.status === 3 && r.stdout === '' && JSON.parse(r.stderr).law === 'shape'); fs.writeFileSync(f, 'x'); assert(JSON.parse(run('sort', f).stderr).law === 'unreadable');
  assert(run().status === 2 && run('sort').status === 2 && run('grow', f).status === 2); r = run('--help'); assert(r.status === 0 && r.stdout.includes(C.EDGE)); fs.rmSync(d, { recursive: true });
});
t('in a browser it joins window.ForestGifts', () => { const w = {}; new Function('window', 'module', 'require', fs.readFileSync(FILE, 'utf8').replace(/^#!.*/, ''))(w, undefined, undefined); assert(w.ForestGifts.copse.sort(K()).ok); });
t('the edge is the one the README prints', () => assert(fs.readFileSync(path.join(__dirname, 'README.md'), 'utf8').replace(/\s+/g, ' ').includes(C.EDGE)));
console.log(n + '/16' + (process.exitCode ? '' : ' ok'));
if (n !== 16) process.exitCode = 1;
