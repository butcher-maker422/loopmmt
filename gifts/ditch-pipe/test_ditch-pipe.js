#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// node test_ditch-pipe.js: exit 0 all hold, 1 one doesn't
'use strict';
const assert = require('assert'), G = require('./ditch-pipe.js'); let bad = 0; const near = (a, b, e) => assert(Math.abs(a - b) <= (e || 1e-9), a + ' is not ' + b);
const t = (s, f) => { try { f(); console.log('ok    ' + s); } catch (e) { bad++; console.log('FAIL  ' + s + '\n      ' + String(e.message).slice(0, 300)); } };

const town = { none_under: 0.5, least: 15, inches: 12, sold: [12, 15, 18, 24] };
t('water comes in at the high end and goes on down', () => { assert.deepStrictEqual(G.comes([9, 8, 7, 6], [4, 10], 0.5), [4, 4, 4, 4]); assert.deepStrictEqual(G.comes([6, 7, 8, 9], [4, 10], 0.5), [10, 10, 10, 10]); });
t('it stops where it would have to climb', () => { assert.deepStrictEqual(G.comes([9, 7, 8, 9], [4, 0], 0.5), [4, 4, 0, 0]); });
t('a ditch is dug through a ripple', () => { assert.deepStrictEqual(G.comes([9, 7, 7.3, 6], [4, 0], 0.5), [4, 4, 4, 4]); });
t('it can’t creep uphill a little at a time', () => { assert.deepStrictEqual(G.comes([9, 7, 7.4, 7.8, 8.2], [4, 0], 0.5), [4, 4, 4, 0, 0]); });
t('two ends that run down meet at the bottom, and both count', () => { assert.deepStrictEqual(G.comes([9, 6, 9], [4, 3], 0.5), [4, 7, 3]); });
t('nothing comes over a hill', () => { assert.deepStrictEqual(G.comes([6, 9, 6], [4, 3], 0.5), [0, 0, 0]); });
t('a level road runs one way', () => { assert.deepStrictEqual(G.comes([5, 5, 5], [4, 3], 0.5), [4, 4, 4]); assert.deepStrictEqual(G.comes([5, 5, 5], [2, 3], 0.5), [3, 3, 3]); assert.deepStrictEqual(G.comes([5, 5, 5.1], [9, 3], 0.5), [3, 3, 3]); });
t('the pipe is the next size up that’s sold, and never under the town’s least', () => { assert.deepStrictEqual([0.2, 1, 3, 3.1, 6, 40].map((a) => G.pipe(town, a)), [0, 15, 15, 18, 18, 24]); assert.strictEqual(G.pipe({ ...town, sold: [13, 15] }, 0.6), 15); });
t('it says where the biggest one isn’t enough', () => { assert.deepStrictEqual(G.at({ heights: [2, 1], ends: [40, 0], level: 0, town }).too_small, [0, 1]); });
t('a case is refused by name', () => { const g = { heights: [2, 1], ends: [1, 1], level: 0, town }; for (const [c, law] of [[null, 'case'], [{ ...g, heights: [1, 'a'] }, 'heights'], [{ ...g, ends: [1] }, 'ends'], [{ ...g, level: -1 }, 'level'], [{ ...g, town: { ...town, sold: [15, 12] } }, 'town']]) assert.strictEqual(G.at(c).law, law); });
t('the command answers a case, says which law a bad one broke, and helps', () => {
  const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process'), f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ditch-pipe')), 'c.json'), run = (...a) => spawnSync('node', [path.join(__dirname, 'ditch-pipe.js'), ...a], { encoding: 'utf8' });
  const good = {"heights": [9, 8, 7, 6], "ends": [4, 10], "level": 0.5, "town": {"none_under": 0.5, "least": 15, "inches": 12, "sold": [12, 15, 18, 24]}}, want = G.at(good); delete want.ok; fs.writeFileSync(f, JSON.stringify(good)); let r = run('at', f); assert.strictEqual(r.status, 0, r.stderr); assert.deepStrictEqual(JSON.parse(r.stdout), JSON.parse(JSON.stringify(want)));
  fs.writeFileSync(f, '{"heights": [1], "ends": [1, 1], "level": 0, "town": {"none_under": 0, "least": 1, "inches": 0, "sold": [1]}}'); r = run('at', f); assert.deepStrictEqual([r.status, r.stdout, JSON.parse(r.stderr).law], [1, '', 'heights']);
  fs.writeFileSync(f, '{'); assert.strictEqual(JSON.parse(run('at', f).stderr).law, 'unreadable'); assert.strictEqual(run().status, 2); assert(run('--help').stdout.includes(G.EDGE));
});
t('it joins a page without a loader, beside others made the same way', () => { const w = {}, vm = require('vm'), page = vm.createContext({ window: w }), text = require('fs').readFileSync(require('path').join(__dirname, 'ditch-pipe.js'), 'utf8').replace(/^#!.*/, ''); vm.runInContext(text, page); vm.runInContext(text, page); assert.strictEqual(typeof w.ForestGifts['ditch-pipe'].comes, typeof G.comes); });
console.log(bad ? bad + ' failed' : 'ditch-pipe: all hold'); process.exit(bad ? 1 : 0);
