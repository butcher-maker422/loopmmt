#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// node test_too-few.js: exit 0 all hold, 1 one doesn't
'use strict';
const assert = require('assert'), G = require('./too-few.js'); let bad = 0; const near = (a, b, e) => assert(Math.abs(a - b) <= (e || 1e-9), a + ' is not ' + b);
const t = (s, f) => { try { f(); console.log('ok    ' + s); } catch (e) { bad++; console.log('FAIL  ' + s + '\n      ' + String(e.message).slice(0, 300)); } };

const run = (g, L) => L.map((x) => [g, x]), upTo = (n, k = 0) => Array.from({ length: n }, (_, i) => i + 1 + k);
t('the middle of an odd lot and an even one', () => { assert.strictEqual(G.middle([9, 1, 5]).value, 5); assert.strictEqual(G.middle([4, 1, 3, 2]).value, 2.5); assert.strictEqual(G.middle([10, 9, 100]).value, 10); assert.strictEqual(G.middle([]).value, null); });
t('five can’t say how sure, and six can only just', () => { assert.strictEqual(G.middle(upTo(5)).lo, null); assert.deepStrictEqual([G.middle(upTo(6)).lo, G.middle(upTo(6)).hi], [1, 6]); });
t('the known table: twenty is the 6th to the 15th, a hundred the 40th to the 61st', () => { for (const [n, lo, hi] of [[8, 1, 8], [9, 2, 8], [20, 6, 15], [30, 10, 21], [100, 40, 61]]) assert.deepStrictEqual([G.middle(upTo(n)).lo, G.middle(upTo(n)).hi], [lo, hi], String(n)); });
t('a very long list still answers', () => { const m = G.middle(upTo(5000)); assert(m.lo > 2420 && m.lo < 2440 && m.hi === 5001 - m.lo); });
t('it holds the true middle at least 95 times in 100', () => { let seed = 7, held = 0; const roll = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; }; for (let i = 0; i < 2000; i++) { const m = G.middle(Array.from({ length: 15 }, () => roll() ** 3)); if (m.lo <= 0.125 && m.hi >= 0.125) held++; } assert(held / 2000 > 0.945, String(held)); });
t('none out of four isn’t never', () => { const s = G.share(0, 4); assert.strictEqual(s.value, 0); assert.strictEqual(s.lo, 0); near(s.hi, 0.4899, 1e-3); near(G.share(4, 4).lo, 0.5101, 1e-3); });
t('half of a hundred is forty to sixty', () => { const s = G.share(50, 100); near(s.lo, 0.4038, 1e-3); near(s.hi, 0.5962, 1e-3); });
t('a group stands apart only when it’s clear of all the rest', () => { const g = G.groups([...run('a', upTo(20)), ...run('b', upTo(20, 100)), ...run('c', upTo(20, 5))]); assert.deepStrictEqual([g.most, g.least], ['b', null]); });
t('three tries are shown, and never named', () => { const g = G.groups([...run('a', upTo(20)), ...run('b', upTo(20, 2)), ...run('odd', [900, 901, 902])]); assert.strictEqual(g.most, null); assert.strictEqual(g.rows[2].thin, true); assert.strictEqual(g.enough, true); const eight = G.groups([...run('a', upTo(20)), ...run('b', upTo(20, 2)), ...run('odd', upTo(8, 900))]); assert.strictEqual(eight.rows[2].lo, 901); assert.strictEqual(eight.most, null); });
t('one group stands apart from nobody', () => { const g = G.groups(run('a', upTo(20))); assert.deepStrictEqual([g.most, g.least, g.enough], [null, null, true]); });
t('even if you ask for less, five numbers stay thin', () => assert.strictEqual(G.groups(run('a', upTo(5)), { few: 2 }).rows[0].thin, true));
t('a case is refused by name', () => { for (const [c, law] of [[null, 'case'], [{ rows: 1 }, 'case'], [{ how: 'mean', rows: [] }, 'how'], [{ few: 0, rows: [] }, 'few'], [{ rows: [['a', 'x']] }, 'row'], [{ how: 'share', rows: [['a', 0.5]] }, 'row']]) assert.strictEqual(G.at(c).law, law); });
t('the command answers a case, says which law a bad one broke, and helps', () => {
  const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process'), f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'too-few')), 'c.json'), run = (...a) => spawnSync('node', [path.join(__dirname, 'too-few.js'), ...a], { encoding: 'utf8' });
  const good = {"how": "share", "few": 3, "rows": [["red", 1], ["red", 0], ["red", 1], ["blue", 0]]}, want = G.at(good); delete want.ok; fs.writeFileSync(f, JSON.stringify(good)); let r = run('at', f); assert.strictEqual(r.status, 0, r.stderr); assert.deepStrictEqual(JSON.parse(r.stdout), JSON.parse(JSON.stringify(want)));
  fs.writeFileSync(f, '{"how": "average", "rows": []}'); r = run('at', f); assert.deepStrictEqual([r.status, r.stdout, JSON.parse(r.stderr).law], [1, '', 'how']);
  fs.writeFileSync(f, '{'); assert.strictEqual(JSON.parse(run('at', f).stderr).law, 'unreadable'); assert.strictEqual(run().status, 2); assert(run('--help').stdout.includes(G.EDGE));
});
t('it joins a page without a loader, beside others made the same way', () => { const w = {}, vm = require('vm'), page = vm.createContext({ window: w }), text = require('fs').readFileSync(require('path').join(__dirname, 'too-few.js'), 'utf8').replace(/^#!.*/, ''); vm.runInContext(text, page); vm.runInContext(text, page); assert.strictEqual(typeof w.ForestGifts['too-few'].middle, typeof G.middle); });
console.log(bad ? bad + ' failed' : 'too-few: all hold'); process.exit(bad ? 1 : 0);
