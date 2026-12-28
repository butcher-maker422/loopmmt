#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// test_sunward.js — sunward's battery: node test_sunward.js
'use strict';
const assert = require('assert'), path = require('path'), fs = require('fs'), os = require('os'), cp = require('child_process');
const FILE = path.join(__dirname, 'sunward.js'), W = require(FILE), TOTAL = 25;
let n = 0; const t = (name, f) => { try { f(); n++; } catch (e) { console.log('FAIL ' + name + ': ' + e.message); process.exitCode = 1; } };
const UP = [0, 0, 10000, -1], S = [0, -10000, 0, -1], N = [0, 10000, 0, -1], E = [10000, 0, 0, -1], WEST = [-10000, 0, 0, -1];
const tilt = (deg, az, line) => { const a = deg * Math.PI / 180, b = az * Math.PI / 180; return [Math.sin(a) * Math.sin(b), Math.sin(a) * Math.cos(b), Math.cos(a)].map((x) => Math.round(x * 10000)).concat(line === undefined ? -1 : line); };
const sun = (faces, days, lines, grain) => { const r = W.sun({ grain: grain || 60, days, faces, lines: lines || [] }); assert(r.ok, r.law); return r.minutes; };
const WINTER = [[700, 13000], [1500, 14500], [2000, 16200], [2200, 18000], [2000, 19800], [1500, 21500], [700, 23000]], ring = (v, at) => Array.from({ length: 36 }, (_, b) => (!at || at.includes(b) ? v : 0));

t('in winter the south wall gets the most, the flat ground less, the north wall none', () => { const [[s], [u], [x]] = sun([S, UP, N], [WINTER]); assert(s > 2 * u && u > 0 && x === 0); });
t('east and west share a day whose halves are the same', () => { const [[e], [w]] = sun([E, WEST], [WINTER]); assert(e === w && e > 0); });
t('an hour of the sun straight overhead comes through the air as 45 minutes', () => assert.deepStrictEqual(sun([UP], [[[9000, 0]]]), [[45]]));
t('every place agrees with sines and powers to a minute in an hour', () => {
  for (let alt = 100; alt <= 9000; alt += 137) for (let az = 0; az < 36000; az += 3777) for (const f of [UP, S, E, tilt(30, 140), tilt(75, 250)]) {
    const a = alt * Math.PI / 18000, z = az * Math.PI / 18000, dot = (f[0] * Math.cos(a) * Math.sin(z) + f[1] * Math.cos(a) * Math.cos(z) + f[2] * Math.sin(a)) / 10000;
    const want = 60 * Math.max(0, dot) * Math.pow(0.75, 1 / Math.sin(a)), got = sun([f], [[[alt, az]]])[0][0]; assert(got <= want + 0.2 && got > want - 1.2, [alt, az, f, want, got].join(' '));
  }
});
t('the sun down, or lying on the edge of the world, gives nothing', () => assert.deepStrictEqual(sun([UP, S], [[[0, 18000], [-5, 18000], [-9000, 0]]]), [[0], [0]]));
t('a face with its back to the sun gets nothing', () => assert.deepStrictEqual(sun([N, [0, 0, -10000, -1]], [[[4500, 18000]]]), [[0], [0]]));
t('minutes add up before they are cut to whole ones', () => assert.strictEqual(sun([UP], [Array(6).fill([3000, 9000])], [], 1)[0][0], Math.floor(6 * 0.5 * 0.563)));
t('the grain is minutes: sixty places a minute apart are one an hour apart', () => assert.strictEqual(sun([UP], [Array(60).fill([5000, 9000])], [], 1)[0][0], sun([UP], [[[5000, 9000]]])[0][0]));
t('shade to the south takes the winter, and shade to the north takes nothing', () => { const south = [...Array(19)].map((_, i) => i + 9), [[a], [b], [c]] = sun([UP, [0, 0, 10000, 0], [0, 0, 10000, 1]], [WINTER], [ring(5000, south), ring(5000, [34, 35, 0, 1, 2])]); assert(a > 0 && b === 0 && c === a); });
t('at the skyline it is behind, a hundredth of a degree over it is out', () => assert.deepStrictEqual(sun([[0, 0, 10000, 0]], [[[4500, 0]], [[4501, 0]]], [ring(1000)])[0].map((x) => x > 0), [false, true]));
t('the sun is judged by the nearest bearing, 355 degrees by north', () => { const at = (az) => sun([[0, 0, 10000, 0]], [[[4500, az]]], [ring(9000, [0])])[0][0] > 0; assert.deepStrictEqual([35499, 35500, 0, 499, 500].map(at), [true, false, false, false, true]); });
t('two days are two numbers, each its own', () => { const [[a, b]] = sun([UP], [WINTER, [[9000, 0]]]); assert(b === 45 && a === sun([UP], [WINTER])[0][0]); });
t('a post is seen from all round it, by how far off it stands', () => {
  const H = Array.from({ length: 5 }, (_, r) => Array.from({ length: 5 }, (_, c) => (r === 2 && c === 2 ? 24 : 0))), L = W.skyline({ heights: H, eyes: H.map((r) => r.map(() => 0)), units: 8 }).lines, at = (r, c, b) => L[r * 5 + c][b];
  assert.deepStrictEqual([at(0, 2, 18), at(1, 2, 18), at(2, 0, 9), at(4, 2, 0), at(2, 4, 27), at(0, 2, 0)], [1500, 3000, 1500, 1500, 1500, 0]); assert(L[12].every((v) => v === 0));
});
t('the bottom of a pit has the ground for its skyline, and its rim has none', () => { const g = [[0, 0, 0], [0, -8, 0], [0, 0, 0]], L = W.skyline({ heights: g, eyes: g, units: 8 }).lines; assert(L[4].every((v) => v === 1000) && L[0].every((v) => v === 0)); });
t('rows run north to south and columns west to east', () => { const L = W.skyline({ heights: [[0, 0], [0, 8]], eyes: [[0, 0], [0, 0]], units: 8 }).lines; assert(L[1][18] === 1000 && L[2][9] === 1000 && L[1][0] === 0 && L[2][27] === 0); });
t('skyline and sun together: the pine keeps the sun off the ground north of it', () => {
  const H = Array.from({ length: 9 }, (_, r) => Array.from({ length: 9 }, (_, c) => (r === 4 && c === 4 ? 60 : 0))), L = W.skyline({ heights: H, eyes: H.map((r) => r.map(() => 0)), units: 8 }).lines, m = sun(L.map((_, i) => [0, 0, 10000, i]), [WINTER], L).map((x) => x[0]);
  assert(m[3 * 9 + 4] < m[5 * 9 + 4] && m[5 * 9 + 4] === sun([UP], [WINTER])[0][0]);
});
t('no ground, no rows, no faces, no days', () => { assert.deepStrictEqual(sun([], [WINTER]), []); assert.deepStrictEqual(sun([UP], []), [[]]); assert.strictEqual(W.skyline({ heights: [], eyes: [], units: 1 }).law, 'heights'); });
t('each broken law by its name', () => {
  const c = { grain: 10, days: [], faces: [], lines: [] }, law = (more) => W.sun(Object.assign({}, c, more)).law, k = { heights: [[0]], eyes: [[0]], units: 8 }, sky = (more) => W.skyline(Object.assign({}, k, more)).law;
  for (const v of [null, [], {}, { grain: 10 }]) { assert.strictEqual(W.sun(v).law, 'shape'); assert.strictEqual(W.skyline(v).law, 'shape'); }
  assert.deepStrictEqual([law({ grain: 0 }), law({ grain: 61 }), law({ grain: '10' })], ['grain', 'grain', 'grain']);
  for (const d of [1, [1], [[[0]]], [[[9001, 0]]], [[[0, 36000]]], [[[0, -1]]], [Array(145).fill([0, 0])], Array(367).fill([])]) assert.strictEqual(law({ days: d }), 'days', JSON.stringify(d).slice(0, 40));
  for (const l of [1, [ring(0).slice(1)], [ring(-1)], [ring(1000001)], [ring(0.5)]]) assert.strictEqual(law({ lines: l }), 'lines');
  for (const f of [1, [[0, 0, 10000]], [[0, 0, 9989, -1]], [[0, 0, 10011, -1]], [[0, 0, 10000, 0]], [[0, 0, 10000, -2]], [[6000, 6000, 10000, -1]]]) assert.strictEqual(law({ faces: f }), 'faces', JSON.stringify(f));
  for (const h of [1, [[]], [[0], [0, 0]], [[1000001]], [Array(641).fill(0)], Array(641).fill([0])]) assert.strictEqual(sky({ heights: h }), 'heights'); assert.strictEqual(sky({ eyes: [[0, 0]] }), 'eyes'); assert.strictEqual(sky({ units: 0 }), 'units'); assert.strictEqual(W.skyline({ heights: [[0, 1000000]], eyes: [[0, 0]], units: 1 }).lines[0][9], W.LIMITS.rise);
  assert.deepStrictEqual(W.sun({}), { ok: false, law: 'shape', at: null });
});
t('too much to add up is refused, never guessed at', () => { const day = Array(1440).fill([4500, 0]), r = W.sun({ grain: 1, days: Array(366).fill(day), faces: Array(190).fill(UP), lines: [] }); assert.strictEqual(r.law, 'work'); });
t('the lists it was handed are not changed', () => { const c = { grain: 60, days: [WINTER], faces: [S], lines: [ring(3)] }, k = { heights: [[0, 9]], eyes: [[0, 0]], units: 8 }, was = JSON.stringify([c, k]); W.sun(c); W.skyline(k); assert.strictEqual(JSON.stringify([c, k]), was); });
t('the caller\'s code never runs', () => { let ran = 0; const o = { days: [], faces: [], lines: [] }; Object.defineProperty(o, 'grain', { get() { ran++; return 10; }, enumerable: true }); assert(W.sun(o).law === 'shape' && ran === 0); });
t('steps are the very ones the skyline walks', () => { const S = W.steps(40), n = 23, H = Array.from({ length: n }, () => Array(n).fill(0)); assert(S.ok && S.ways.length === W.BEARINGS); for (let b = 0; b < W.BEARINGS; b++) { const { dx, dy } = S.ways[b]; assert(dx[0] === 0 && dy[0] === 0); const y = 11 + dy[9], x = 11 + dx[9], G = H.map((r) => r.slice()); G[y][x] = 90; const line = W.skyline({ heights: G, eyes: H, units: 1 }).lines[11 * n + 11]; assert(line[b] >= 10000, 'bearing ' + b); } assert.strictEqual(W.steps(0).law, 'long'); assert.strictEqual(W.steps(2561).law, 'long'); });
t('the exports are frozen, the answer is canonical, the README prints the edge and its example is true', () => {
  assert(Object.isFrozen(W) && Object.isFrozen(W.LIMITS) && W.canonical(W.sun({ grain: 60, days: [WINTER], faces: [N], lines: [] })) === '{"minutes":[[0]],"ok":true}');
  const doc = fs.readFileSync(path.join(__dirname, 'README.md'), 'utf8'), ask = JSON.parse(/echo '([^']+)'/.exec(doc)[1]), say = /# (\{"minutes".*?\}) /.exec(doc)[1]; assert(doc.replace(/\s+/g, ' ').includes(W.EDGE)); assert.strictEqual(W.canonical(W.sun(ask)), say);
});
t('the command line: an answer from each verb, a refusal, a usage line', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'sunward-')), f = path.join(d, 'c.json'), run = (...a) => cp.spawnSync('node', [FILE, ...a], { encoding: 'utf8' });
  fs.writeFileSync(f, JSON.stringify({ grain: 60, days: [[[9000, 0]]], faces: [UP], lines: [] })); let r = run('sun', f); assert(r.status === 0 && r.stdout === '{"minutes":[[45]],"ok":true}\n' && r.stderr === ''); r = run('skyline', f); assert(r.status === 3 && r.stdout === '' && JSON.parse(r.stderr).law === 'shape');
  fs.writeFileSync(f, JSON.stringify({ heights: [[0, 8]], eyes: [[0, 0]], units: 8 })); r = run('skyline', f); assert(r.status === 0 && JSON.parse(r.stdout).lines[0][9] === 1000); fs.writeFileSync(f, 'x'); assert(JSON.parse(run('sun', f).stderr).law === 'unreadable');
  assert(run().status === 2 && run('sun').status === 2 && run('toString', f).status === 2); r = run('--help'); assert(r.status === 0 && r.stdout.includes(W.EDGE)); fs.rmSync(d, { recursive: true });
});
t('in a browser it joins window.ForestGifts', () => { const w = {}; new Function('window', 'module', 'require', fs.readFileSync(FILE, 'utf8').replace(/^#!.*/, ''))(w, undefined, undefined); assert(w.ForestGifts.sunward.sun({ grain: 1, days: [], faces: [], lines: [] }).ok); });
console.log(n + '/' + TOTAL + (process.exitCode ? '' : ' ok'));
if (n !== TOTAL) process.exitCode = 1;
