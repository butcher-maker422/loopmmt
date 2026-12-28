#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// node test_only-here.js: exit 0 all hold, 1 one doesn't
'use strict';
const assert = require('assert'), G = require('./only-here.js'); let bad = 0; const near = (a, b, e) => assert(Math.abs(a - b) <= (e || 1e-9), a + ' is not ' + b);
const t = (s, f) => { try { f(); console.log('ok    ' + s); } catch (e) { bad++; console.log('FAIL  ' + s + '\n      ' + String(e.message).slice(0, 300)); } };

const go = (was, now, o, n = 4) => G.touched(was, now, n, o), at = (was, now, o, n) => go(was, now, o, n).squares.join(' ');
t('put up, taken down and changed: one square each', () => { assert.strictEqual(at({ t: {} }, { t: { '1,2': 'oak' } }), '1,2'); assert.strictEqual(at({ t: { '1,2': 'oak' } }, {}), '1,2'); assert.strictEqual(at({ t: { '1,2': 'oak', '0,0': 'x' } }, { t: { '1,2': 'ash', '0,0': 'x' } }), '1,2'); });
t('however you write where a thing is', () => { for (const [a, b] of [[[], [[1, 2, 'x']]], [[], [{ at: [1, 2] }]], [[], [{ cell: [1, 2], k: 1 }]], [new Set(), new Set(['1,2'])], [new Map(), new Map([['1,2', 5]])], [[], ['1,2']]]) assert.strictEqual(at({ t: a }, { t: b }), '1,2'); });
t('two on one square, and one goes', () => assert.strictEqual(at({ t: [[1, 2, 'a'], [1, 2, 'b']] }, { t: [[1, 2, 'a']] }), '1,2'));
t('a grid of squares, and a grid of corners', () => { const g = (n, r, c, v) => Array.from({ length: n }, (_, y) => Array.from({ length: n }, (_, x) => (y === r && x === c ? v : 0))); assert.strictEqual(at({ h: g(4, 2, 1, 0) }, { h: g(4, 2, 1, 9) }), '2,1'); assert.strictEqual(at({ h: g(5, 2, 1, 0) }, { h: g(5, 2, 1, 9) }), '1,0 1,1 2,0 2,1'); assert.strictEqual(at({ h: g(5, 4, 4, 0) }, { h: g(5, 4, 4, 9) }), '3,3'); });
t('a river’s one thing if you say so', () => { const w = { river: [[0, 0], [1, 0], [2, 0]] }, x = { river: [[0, 0], [1, 0], [1, 1]] }; assert.strictEqual(at(w, x), '1,1 2,0'); assert.strictEqual(at(w, x, { whole: ['river'] }), '0,0 1,0 1,1 2,0'); assert.strictEqual(at(w, { river: w.river.slice() }, { whole: ['river'] }), ''); });
t('what’s on no square is named, and it goes on looking', () => { const r = go({ sky: { hour: 3, wind: 1 }, t: {} }, { sky: { hour: 4, wind: 1 }, t: { '0,1': 1 } }); assert.deepStrictEqual(r, { squares: [[0, 1]], all: ['sky.hour'] }); assert.deepStrictEqual(go({ sky: { hour: 3 } }, { sky: { hour: 4 } }, { skip: ['sky.hour'] }).all, []); });
t('the order it’s written in doesn’t matter', () => assert.deepStrictEqual(go({ a: { x: 1, y: 2 }, t: { '1,1': { p: 1, q: 2 } } }, { a: { y: 2, x: 1 }, t: { '1,1': { q: 2, p: 1 } } }), { squares: [], all: [] }));
t('off the map is nowhere', () => assert.strictEqual(at({ t: {} }, { t: { '-1,0': 1, '0,4': 1, '4,0': 1, '3,3': 1 } }), '3,3'));
t('and the ones next door', () => { assert.strictEqual(G.near([[0, 0]], 4, 1).join(' '), '0,0 0,1 1,0 1,1'); assert.strictEqual(G.near([[1, 1], [1, 2]], 4, 0).length, 2); });
t('nothing changed is nothing to do', () => { const w = { t: { '1,1': 1 }, sky: 2 }; assert.deepStrictEqual(go(w, w), { squares: [], all: [] }); assert.deepStrictEqual(go(w, JSON.parse(JSON.stringify(w))), { squares: [], all: [] }); });
t('a case is refused by name', () => { const g = { was: {}, now: {}, side: 3 }; for (const [c, law] of [[null, 'case'], [{ ...g, now: 1 }, 'case'], [{ ...g, side: 1.5 }, 'side'], [{ ...g, whole: 'river' }, 'path'], [{ ...g, reach: -1 }, 'reach']]) assert.strictEqual(G.at(c).law, law); });
t('the command answers a case, says which law a bad one broke, and helps', () => {
  const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process'), f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'only-here')), 'c.json'), run = (...a) => spawnSync('node', [path.join(__dirname, 'only-here.js'), ...a], { encoding: 'utf8' });
  const good = {"was": {"trees": {"1,1": "oak"}}, "now": {"trees": {"1,1": "oak", "2,0": "pine"}}, "side": 4, "whole": [], "skip": [], "reach": 0}, want = G.at(good); delete want.ok; fs.writeFileSync(f, JSON.stringify(good)); let r = run('at', f); assert.strictEqual(r.status, 0, r.stderr); assert.deepStrictEqual(JSON.parse(r.stdout), JSON.parse(JSON.stringify(want)));
  fs.writeFileSync(f, '{"was": {}, "now": {}, "side": 0}'); r = run('at', f); assert.deepStrictEqual([r.status, r.stdout, JSON.parse(r.stderr).law], [1, '', 'side']);
  fs.writeFileSync(f, '{'); assert.strictEqual(JSON.parse(run('at', f).stderr).law, 'unreadable'); assert.strictEqual(run().status, 2); assert(run('--help').stdout.includes(G.EDGE));
});
t('it joins a page without a loader, beside others made the same way', () => { const w = {}, vm = require('vm'), page = vm.createContext({ window: w }), text = require('fs').readFileSync(require('path').join(__dirname, 'only-here.js'), 'utf8').replace(/^#!.*/, ''); vm.runInContext(text, page); vm.runInContext(text, page); assert.strictEqual(typeof w.ForestGifts['only-here'].touched, typeof G.touched); });
console.log(bad ? bad + ' failed' : 'only-here: all hold'); process.exit(bad ? 1 : 0);
