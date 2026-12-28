#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// node test_gets-up-again.js: exit 0 all hold, 1 one doesn't
'use strict';
const assert = require('assert'), G = require('./gets-up-again.js'); let bad = 0; const near = (a, b, e) => assert(Math.abs(a - b) <= (e || 1e-9), a + ' is not ' + b);
const t = (s, f) => { try { f(); console.log('ok    ' + s); } catch (e) { bad++; console.log('FAIL  ' + s + '\n      ' + String(e.message).slice(0, 300)); } };

const run = (n, f) => Array.from({ length: n }, (_, i) => ({ x: f(i) })), wave = (i) => 100 + 10 * Math.sin(i / 3), word = (f, n = 120, wide = 10) => G.judge(run(n, wave), run(n, f), wide).x;
t('left alone it held', () => { assert.strictEqual(word(wave).word, 'held'); assert.strictEqual(word((i) => wave(i + 5)).word, 'held'); });
t('a thing that swings a lot is allowed a bit more', () => { const big = (k) => (i) => 100 + k * Math.sin(i / 3); assert.strictEqual(G.judge(run(120, big(50)), run(120, big(65)), 1).x.word, 'held'); assert.notStrictEqual(G.judge(run(120, big(50)), run(120, big(90)), 1).x.word, 'held'); });
t('knocked down, it got up, and in about how long', () => { const r = word((i) => wave(i) * Math.min(1, 0.2 + i / 40)); assert.strictEqual(r.word, 'back'); assert(r.back > 15 && r.back < 35, String(r.back)); assert(r.least < 30); });
t('settled at half', () => { const r = word((i) => wave(i) / 2); assert.strictEqual(r.word, 'elsewhere'); near(r.times, 0.5, 0.02); });
t('gone is gone', () => { assert.strictEqual(word((i) => (i < 9 ? 50 : 0)).word, 'gone'); assert.strictEqual(word((i) => (i < 60 ? wave(i) : 0)).word, 'gone'); });
t('one good stretch isn’t getting better', () => { const r = word((i) => (i < 20 ? 40 : i < 32 ? 100 : i < 50 ? 40 : wave(i))); assert.strictEqual(r.word, 'back'); assert(r.back >= 44, String(r.back)); });
t('away half the time isn’t back', () => assert.strictEqual(word((i) => (i % 40 < 20 ? 100 : 200)).word, 'elsewhere'));
t('the last stretch counts', () => { const r = G.judge(run(4, () => 10), [{ x: 10 }, { x: 10 }, { x: 10 }, { x: 50 }], 1).x; assert.strictEqual(r.word, 'elsewhere'); });
const pond = { open: (seed) => ({ fish: 50, dice: seed }), copy: (S) => ({ ...S }), counts: (S) => ({ fish: S.fish }), step(S) { S.dice = (S.dice * 48271) % 2147483647; S.fish += S.fish * 0.3 * (1 - S.fish / 100) + (S.fish > 1 ? (S.dice / 2147483647 - 0.5) * 6 : 0); if (S.fish < 1) S.fish = 0; } };
t('a pond: fish it hard once and it comes back, every year and it doesn’t', () => { const go = (done) => G.trial(pond, { seed: 9, done }).fish.word; assert.strictEqual(go((S, i) => { if (i === 0) S.fish *= 0.2; }), 'back'); assert.strictEqual(go((S) => { S.fish *= 0.85; }), 'elsewhere'); assert.strictEqual(go((S) => { S.fish *= 0.5; }), 'gone'); assert.strictEqual(go(), 'held'); });
t('a world whose chance is outside it is caught', () => { let n = 0; const loose = { ...pond, step(S) { S.fish += (n++ % 7) - 3; } }; assert.throws(() => G.trial(loose, {}), /different ways/); });
t('a case is refused by name', () => { const r = [{ x: 1 }, { x: 2 }]; for (const [c, law] of [[null, 'case'], [{ left: r, hit: [], wide: 1 }, 'runs'], [{ left: r, hit: [{ x: -1 }], wide: 1 }, 'runs'], [{ left: r, hit: [{ y: 1 }], wide: 1 }, 'names'], [{ left: r, hit: r, wide: 3 }, 'wide'], [{ left: r, hit: r }, 'wide']]) assert.strictEqual(G.at(c).law, law); });
t('the command answers a case, says which law a bad one broke, and helps', () => {
  const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process'), f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'gets-up-again')), 'c.json'), run = (...a) => spawnSync('node', [path.join(__dirname, 'gets-up-again.js'), ...a], { encoding: 'utf8' });
  const good = {"left": [{"fish": 10}, {"fish": 11}, {"fish": 10}, {"fish": 11}], "hit": [{"fish": 2}, {"fish": 0}, {"fish": 0}, {"fish": 0}], "wide": 2}, want = G.at(good); delete want.ok; fs.writeFileSync(f, JSON.stringify(good)); let r = run('at', f); assert.strictEqual(r.status, 0, r.stderr); assert.deepStrictEqual(JSON.parse(r.stdout), JSON.parse(JSON.stringify(want)));
  fs.writeFileSync(f, '{"left": [], "hit": [], "wide": 1}'); r = run('at', f); assert.deepStrictEqual([r.status, r.stdout, JSON.parse(r.stderr).law], [1, '', 'runs']);
  fs.writeFileSync(f, '{'); assert.strictEqual(JSON.parse(run('at', f).stderr).law, 'unreadable'); assert.strictEqual(run().status, 2); assert(run('--help').stdout.includes(G.EDGE));
});
t('it joins a page without a loader, beside others made the same way', () => { const w = {}, vm = require('vm'), page = vm.createContext({ window: w }), text = require('fs').readFileSync(require('path').join(__dirname, 'gets-up-again.js'), 'utf8').replace(/^#!.*/, ''); vm.runInContext(text, page); vm.runInContext(text, page); assert.strictEqual(typeof w.ForestGifts['gets-up-again'].judge, typeof G.judge); });
console.log(bad ? bad + ' failed' : 'gets-up-again: all hold'); process.exit(bad ? 1 : 0);
