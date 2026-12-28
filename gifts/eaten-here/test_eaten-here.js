#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// node test_eaten-here.js: exit 0 all hold, 1 one doesn't
'use strict';
const assert = require('assert'), G = require('./eaten-here.js'); let bad = 0; const near = (a, b, e) => assert(Math.abs(a - b) <= (e || 1e-9), a + ' is not ' + b);
const t = (s, f) => { try { f(); console.log('ok    ' + s); } catch (e) { bad++; console.log('FAIL  ' + s + '\n      ' + String(e.message).slice(0, 300)); } };

const M = (...t) => t.map((x) => ({ t: x, x: 0, y: 0, what: 'cherry' })), W = (...w) => w.map(([t, x, place]) => ({ t, x, y: 0, place })), wire = (p) => p === 'wire';
t('it lets go only where it will', () => { const d = G.ride(M(0), W([2, 5, 'air'], [3, 9, 'wire']), { hours: 1, lets: wire }); assert.deepStrictEqual(d.map((x) => [x.t, x.far]), [[3, [9]]]); });
t('nothing comes out before it’s ridden long enough', () => { assert.deepStrictEqual(G.ride(M(0), W([0.5, 5, 'wire']), { hours: 1, lets: wire }), []); });
t('a meal comes out once', () => { const m = M(0, 0.1), d = G.ride(m, W([2, 1, 'wire'], [3, 2, 'wire']), { hours: 1, lets: wire }); assert.strictEqual(d.length, 1); assert.strictEqual(d[0].of.length, 2); });
t('how far is from where it was eaten', () => { const m = [{ t: 0, x: 10, y: 10, what: 'a' }]; assert.deepStrictEqual(G.ride(m, [{ t: 2, x: 13, y: 14, place: 'wire' }], { hours: 1, lets: wire })[0].far, [5]); });
t('each rides a time of its own, and never outside the two you gave', () => { const m = M(...Array(50).fill(0)), w = W(...Array.from({ length: 300 }, (_, i) => [i / 100, i, 'wire'])), d = G.ride(m, w, { hours: [1, 1.5, 2], lets: wire }); assert(d.length > 20); assert(d[0].t >= 1 && d[d.length - 1].t <= 2.01); });
t('the shadow is in order, by number', () => { assert.deepStrictEqual(G.shadow([{ far: [10, 2] }, { far: [1] }]), [1, 2, 10]); });
t('what’s still inside is said', () => { const m = M(0, 5), d = G.ride(m, W([2, 1, 'wire']), { hours: 1, lets: wire }); assert.deepStrictEqual(G.left(m, d), [m[1]]); });
t('played twice, it’s the same, and nothing handed in is changed', () => { const m = M(0, 1, 2), w = W([4, 1, 'wire']), a = JSON.stringify([m, w]); assert.deepStrictEqual(G.ride(m, w, { hours: [1, 2, 3], lets: wire }), G.ride(m, w, { hours: [1, 2, 3], lets: wire })); assert.strictEqual(JSON.stringify([m, w]), a); });
t('a case is refused by name', () => { const g = { hours: 1, lets: [], meals: [], went: [] }; for (const [c, law] of [[null, 'case'], [{ ...g, hours: -1 }, 'hours'], [{ ...g, lets: 'a' }, 'lets'], [{ ...g, meals: [[0]] }, 'meals'], [{ ...g, went: 1 }, 'went'], [{ ...g, meals: [[2, 0, 0, 'a'], [1, 0, 0, 'a']] }, 'order'], [{ ...g, went: Array(20001).fill([0, 0, 0, 'a']) }, 'too-many']]) assert.strictEqual(G.at(c).law, law); });
t('the command answers a case, says which law a bad one broke, and helps', () => {
  const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process'), f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'eaten-here')), 'c.json'), run = (...a) => spawnSync('node', [path.join(__dirname, 'eaten-here.js'), ...a], { encoding: 'utf8' });
  const good = {"hours": 1, "lets": ["wire"], "meals": [[0, 0, 0, "cherry"], [2, 0, 0, "cherry"]], "went": [[0.5, 1, 0, "wire"], [1.5, 30, 40, "wire"], [2.5, 6, 8, "wire"]]}, want = G.at(good); delete want.ok; fs.writeFileSync(f, JSON.stringify(good)); let r = run('at', f); assert.strictEqual(r.status, 0, r.stderr); assert.deepStrictEqual(JSON.parse(r.stdout), JSON.parse(JSON.stringify(want)));
  fs.writeFileSync(f, '{"hours": [3, 2, 1], "lets": [], "meals": [], "went": []}'); r = run('at', f); assert.deepStrictEqual([r.status, r.stdout, JSON.parse(r.stderr).law], [1, '', 'hours']);
  fs.writeFileSync(f, '{'); assert.strictEqual(JSON.parse(run('at', f).stderr).law, 'unreadable'); assert.strictEqual(run().status, 2); assert(run('--help').stdout.includes(G.EDGE));
});
t('it joins a page without a loader, beside others made the same way', () => { const w = {}, vm = require('vm'), page = vm.createContext({ window: w }), text = require('fs').readFileSync(require('path').join(__dirname, 'eaten-here.js'), 'utf8').replace(/^#!.*/, ''); vm.runInContext(text, page); vm.runInContext(text, page); assert.strictEqual(typeof w.ForestGifts['eaten-here'].ride, typeof G.ride); });
console.log(bad ? bad + ' failed' : 'eaten-here: all hold'); process.exit(bad ? 1 : 0);
