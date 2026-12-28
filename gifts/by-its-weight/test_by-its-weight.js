#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// node test_by-its-weight.js: exit 0 all hold, 1 one doesn't
'use strict';
const assert = require('assert'), G = require('./by-its-weight.js'); let bad = 0; const near = (a, b, e) => assert(Math.abs(a - b) <= (e || 1e-9), a + ' is not ' + b);
const t = (s, f) => { try { f(); console.log('ok    ' + s); } catch (e) { bad++; console.log('FAIL  ' + s + '\n      ' + String(e.message).slice(0, 300)); } };

t('a mouse’s life is short and an elephant’s is long', () => { near(G.lives(20, 'mammal'), 5.955, 0.01); near(G.lives(4e6, 'mammal'), 62.8, 0.2); });
t('the fastest runner isn’t the biggest', () => { const at = (kg) => G.goes(kg * 1000, 'run'); assert(at(100) > at(1)); assert(at(100) > at(6000)); assert(at(50) > 60 && at(50) < 100); });
t('the same weight goes fastest in the air and slowest in the water', () => { assert(G.goes(1000, 'fly') > G.goes(1000, 'run') && G.goes(1000, 'run') > G.goes(1000, 'swim')); near(G.goes(1000, 'fly'), 142.8 * (1 - Math.exp(-2.4)), 1e-9); });
t('it owns up when weight says next to nothing', () => { assert.strictEqual(G.at({ grams: 9, sort: 'bat', ways: [] }).weight_says, 0.027); });
t('a tall tale is so many times over', () => { const r = G.at({ grams: 20000, sort: 'mammal', ways: ['swim'], claims: { swim: 90, lives: 10 } }); assert(r.times.swim > 2 && r.times.swim < 4); assert(r.times.lives < 1); });
t('a claim about a way it doesn’t go is refused', () => { assert.strictEqual(G.at({ grams: 1, sort: 'bird', ways: ['fly'], claims: { run: 3 } }).law, 'claims'); });
t('every sort and every way answers with a number', () => { for (const s of Object.keys(G.LIVES)) for (const w of Object.keys(G.GOES)) for (const g of [0.001, 1, 1e3, 1e8]) assert(G.lives(g, s) > 0 && G.goes(g, w) > 0); });
t('nobody’s a sort by being born with the name', () => { assert.strictEqual(G.at({ grams: 1, sort: 'constructor', ways: [] }).law, 'sort'); assert.strictEqual(G.at({ grams: 1, sort: 'bird', ways: ['toString'] }).law, 'ways'); });
t('a case is refused by name', () => { for (const [c, law] of [[null, 'case'], [{}, 'grams'], [{ grams: 0, sort: 'bird', ways: [] }, 'grams'], [{ grams: 1, sort: 'bird' }, 'ways'], [{ grams: 1, sort: 'bird', ways: [], claims: null }, 'claims']]) assert.strictEqual(G.at(c).law, law); });
t('the command answers a case, says which law a bad one broke, and helps', () => {
  const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process'), f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'by-its-weight')), 'c.json'), run = (...a) => spawnSync('node', [path.join(__dirname, 'by-its-weight.js'), ...a], { encoding: 'utf8' });
  const good = {"grams": 20000, "sort": "mammal", "ways": ["swim"], "claims": {"swim": 90}}, want = G.at(good); delete want.ok; fs.writeFileSync(f, JSON.stringify(good)); let r = run('at', f); assert.strictEqual(r.status, 0, r.stderr); assert.deepStrictEqual(JSON.parse(r.stdout), JSON.parse(JSON.stringify(want)));
  fs.writeFileSync(f, '{"grams": 20000, "sort": "dragon", "ways": []}'); r = run('at', f); assert.deepStrictEqual([r.status, r.stdout, JSON.parse(r.stderr).law], [1, '', 'sort']);
  fs.writeFileSync(f, '{'); assert.strictEqual(JSON.parse(run('at', f).stderr).law, 'unreadable'); assert.strictEqual(run().status, 2); assert(run('--help').stdout.includes(G.EDGE));
});
t('it joins a page without a loader, beside others made the same way', () => { const w = {}, vm = require('vm'), page = vm.createContext({ window: w }), text = require('fs').readFileSync(require('path').join(__dirname, 'by-its-weight.js'), 'utf8').replace(/^#!.*/, ''); vm.runInContext(text, page); vm.runInContext(text, page); assert.strictEqual(typeof w.ForestGifts['by-its-weight'].LIVES, typeof G.LIVES); });
console.log(bad ? bad + ' failed' : 'by-its-weight: all hold'); process.exit(bad ? 1 : 0);
