#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// test_murmuration.js — murmuration's battery: node test_murmuration.js
'use strict';
const assert = require('assert'), path = require('path'), fs = require('fs'), os = require('os'), cp = require('child_process');
const FILE = path.join(__dirname, 'murmuration.js'), M = require(FILE), S = M.STARLING;
let n = 0; const WANT = 16, t = (name, f) => { try { f(); n++; } catch (e) { console.log('FAIL ' + name + ': ' + e.message); process.exitCode = 1; } };
const K = (o) => { const x = o || {}; return Object.assign({ seed: 7, n: 30, steps: 60 }, x, { bird: Object.assign({}, S.bird, x.bird), home: Object.assign({}, S.home, x.home) }); };
const mid = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1];

t('three hundred starlings measure like the ones filmed over Rome, but for their width', () => {
  // Ballerini and others 2008: nearest 0.68 to 1.51 m, 5 to 19 m thick, 2.4 to 3.6 times as wide, 4 to 6.9 times as long
  const got = []; for (const seed of [3, 4]) { const f = M.open(K({ seed, n: 300, steps: 0 })); for (let i = 1; i <= 1000; i++) { f.step(); if (i >= 400 && i % 20 === 0) got.push(M.measure(f.p, f.v, 6)); } }
  const at = (f) => mid(got.map(f)), apart = at((m) => m.apart), thick = at((m) => m.thick), long = at((m) => m.long / m.thick), wide = at((m) => m.wide / m.thick);
  assert(at((m) => m.n) >= 285, 'one flock: ' + at((m) => m.n)); assert(apart > 0.68 && apart < 1.51, 'apart ' + apart); assert(thick > 5 && thick < 19, 'thick ' + thick); assert(long > 4 && long < 6.9, 'long ' + long); assert(wide > 1.4 && wide < 3.6, 'wide ' + wide);
  assert(got.every((m) => Math.hypot(m.at[0], m.at[1]) < 24), 'it stays over its roost');
});
t('take away what one bird minds and there is no flock: they go every way', () => {
  const told = (bird) => { const f = M.open(K({ n: 100, steps: 0, seed: 5, bird })), a = []; for (let i = 1; i <= 600; i++) { f.step(); if (i > 300 && i % 20 === 0) a.push(M.measure(f.p, f.v, 6)); } return mid(a.map((m) => m.one_way)); };
  const way = told({}), none = told({ in: 0, along: 0, lean: 0 }); assert(way > 0.85 && none < way - 0.3, way + ' against ' + none);
});
t('nobody ends up inside another, and nobody drops out of the sky or goes faster than a starling can', () => { const r = M.fly(K({ n: 120, steps: 400 })); for (const [, , z, a, b, c] of r.birds) { assert(Math.abs(z) < 20000, 'up ' + z); const v = Math.hypot(a, b, c); assert(v > 4000 && v < 20000, 'speed ' + v); } assert(r.flock.apart > 300); });
t('one bird alone flies on, and comes home', () => { const f = M.open(K({ n: 1, steps: 0 })); let far = 0; for (let i = 0; i < 1200; i++) { f.step(); far = Math.max(far, Math.hypot(f.p[0], f.p[1])); } assert(far > 10 && far < 40, 'far ' + far); assert.strictEqual(M.fly(K({ n: 1 })).flock.apart, null); });
t('the same case gives the same flock, however it is stepped; another seed gives another', () => {
  const a = M.fly(K({ steps: 200 })), f = M.open(K({ steps: 0 })); for (let i = 0; i < 200; i++) { f.step(); if (i % 7 === 0) M.measure(f.p, f.v, 6); }
  assert.strictEqual(f.t, 200); assert.deepStrictEqual(Array.from(f.p, (x) => Math.floor(x * 1000 + 0.5)), a.birds.flatMap((b) => b.slice(0, 3))); assert.deepStrictEqual(M.fly(K({ steps: 200 })), a); assert.notDeepStrictEqual(M.fly(K({ steps: 200, seed: 8 })).birds, a.birds);
});
t('the squares of the sky never show: a flock looked at square by square is the one looked at all by all', () => {
  // far bigger numbers of squares than birds make it look at everybody; a dense flock makes it use the squares. The oracle holds the bytes; this holds that both ways are really taken
  const src = fs.readFileSync(FILE, 'utf8').replace(/^#!.*/, ''), all = { exports: {} }; new Function('module', 'require', src.replace('> n) { for (let j = 0; j < n; j++) look(j); return m; }', '> -1) { for (let j = 0; j < n; j++) look(j); return m; }'))(all, require);
  assert(!src.includes('> -1) { for')); assert.deepStrictEqual(all.exports.fly(K({ n: 300, steps: 30 })), M.fly(K({ n: 300, steps: 30 })));
});
t('measure finds the biggest piece, its middle, its long side and the way it goes', () => {
  const p = [], v = []; for (let i = 0; i < 9; i++) { p.push(i * 2, i * 2, 1); v.push(0, 5, 0); } p.push(100, 0, 0, 101, 0, 0); v.push(1, 0, 0, 1, 0, 0);
  const m = M.measure(p, v, 3); assert(m.n === 9 && m.pieces === 2); assert.deepStrictEqual(m.at.map((x) => Math.round(x * 1e6) / 1e6), [8, 8, 1]); assert(Math.abs(m.apart - Math.sqrt(8)) < 1e-9 && Math.abs(m.one_way - 1) < 1e-9 && m.wide < 1e-6 && m.thick < 1e-6);
  assert(Math.abs(m.side[0] - Math.SQRT1_2) < 1e-9 && Math.abs(m.side[1] - Math.SQRT1_2) < 1e-9 && m.going[0] === 0 && m.going[1] === 1); assert(Math.abs(m.long - Math.sqrt(20 * (2 * 4 * 60 / 9))) < 1e-9, String(m.long));
});
t('no steps: set out over the roost, all at one speed, nobody leaning', () => { const f = M.open(K({ steps: 0 })); assert(f.t === 0 && f.p.length === 90 && f.v[0] === 10 && f.lean[0] === 1 && f.lean[1] === 0); });
t('each broken law by its name, the first broken one first', () => {
  for (const [law, c] of [['shape', null], ['shape', []], ['shape', {}], ['shape', Object.assign(K(), { more: 1 })], ['seed', K({ seed: 0 })], ['seed', K({ seed: 4294967296 })], ['seed', K({ seed: 1.5 })], ['n', K({ n: 0 })], ['n', K({ n: 1001 })], ['steps', K({ steps: -1 })], ['steps', K({ steps: 20001 })],
    ['steps', K({ n: 1000, steps: 2001 })], ['bird', K({ bird: { speed: 0.5 } })], ['bird', K({ bird: { blind: NaN } })], ['bird', K({ bird: { extra: 1 } })], ['bird', Object.assign(K(), { bird: null })], ['home', K({ home: { across: 0 } })], ['home', K({ home: { holds: Infinity } })], ['home', K({ home: { level: '1' } })]]) assert.deepStrictEqual(M.fly(c), { ok: false, law, at: null }, law);
  assert(M.fly(K({ seed: 0, n: 0 })).law === 'seed' && M.open(K({ n: 0 })).law === 'n'); assert(M.fly(K({ n: 1, steps: 0, seed: 4294967295 })).ok);
});
t('every least and most is held, for every number a bird and a home have', () => { for (const [set, name] of [[M.BIRD, 'bird'], [M.HOME, 'home']]) for (const k of Object.keys(set)) for (const [v, ok] of [[set[k][0], true], [set[k][1], true], [set[k][0] - 0.001, false], [set[k][1] + 0.001, false]]) assert.strictEqual(M.fly(K({ n: 2, steps: 1, [name]: { [k]: v } })).ok, ok, k + ' ' + v); });
t("the caller's code never runs, and the caller's case is not kept or changed", () => { let ran = 0; const c = K(); Object.defineProperty(c, 'n', { get() { ran++; return 3; }, enumerable: true }); assert(M.fly(c).law === 'shape' && ran === 0); const d = K(), was = JSON.stringify(d), f = M.open(d); d.bird.speed = 99; f.step(); assert(Math.abs(f.v[0]) < 12); d.bird.speed = 10; assert.strictEqual(JSON.stringify(d), was); });
t('the exports are frozen and the answer is canonical', () => { for (const x of [M, M.LIMITS, M.BIRD, M.HOME, S, S.bird, S.home]) assert(Object.isFrozen(x)); assert(M.canonical(M.fly(K({ n: 1, steps: 0 }))).startsWith('{"birds":[[')); assert.strictEqual(M.STEPS_A_SECOND, 20); });
t('the command line: an answer, a starling, a refusal, a usage line', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'murmuration-')), f = path.join(d, 'c.json'), run = (...a) => cp.spawnSync('node', [FILE, ...a], { encoding: 'utf8' });
  fs.writeFileSync(f, JSON.stringify(K())); let r = run('fly', f); assert(r.status === 0 && r.stdout === M.canonical(M.fly(K())) + '\n' && r.stderr === '');
  r = run('starling'); assert(r.status === 0 && M.fly(Object.assign(JSON.parse(r.stdout), { seed: 1, n: 5, steps: 5 })).ok);
  fs.writeFileSync(f, '{"seed": 1}'); r = run('fly', f); assert(r.status === 3 && r.stdout === '' && JSON.parse(r.stderr).law === 'shape'); fs.writeFileSync(f, 'x'); assert(JSON.parse(run('fly', f).stderr).law === 'unreadable');
  assert(run().status === 2 && run('fly').status === 2 && run('walk', f).status === 2); r = run('--help'); assert(r.status === 0 && r.stdout.includes(M.EDGE)); fs.rmSync(d, { recursive: true });
});
t('in a browser it joins window.ForestGifts', () => { const w = {}; new Function('window', 'module', 'require', fs.readFileSync(FILE, 'utf8').replace(/^#!.*/, ''))(w, undefined, undefined); assert(w.ForestGifts.murmuration.fly(K({ steps: 2 })).ok); });
t('the edge is the one the README prints', () => assert(fs.readFileSync(path.join(__dirname, 'README.md'), 'utf8').replace(/\s+/g, ' ').includes(M.EDGE)));
t('a second of three hundred takes much less than a second', () => { const f = M.open(K({ n: 300, steps: 0 })); for (let i = 0; i < 40; i++) f.step(); let best = Infinity; for (let k = 0; k < 3; k++) { const t0 = process.hrtime.bigint(); for (let i = 0; i < 20; i++) f.step(); best = Math.min(best, Number(process.hrtime.bigint() - t0) / 1e6); } assert(best < 500, best + ' ms'); });
console.log(n + '/' + WANT + (process.exitCode ? '' : ' ok'));
if (n !== WANT) process.exitCode = 1;
