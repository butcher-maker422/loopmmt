#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// node test_between-the-counts.js: exit 0 all hold, 1 one doesn't
'use strict';
const assert = require('assert'), G = require('./between-the-counts.js'); let bad = 0; const near = (a, b, e) => assert(Math.abs(a - b) <= (e || 1e-9), a + ' is not ' + b);
const t = (s, f) => { try { f(); console.log('ok    ' + s); } catch (e) { bad++; console.log('FAIL  ' + s + '\n      ' + String(e.message).slice(0, 300)); } };

const SHEEP = [[1840, 649264], [1850, 451577], [1860, 452472], [1870, 434666], [1880, 565918]], A = (x, counts = SHEEP) => G.fill({ counts, at: [x] }).at[0], W = (counts, reach) => G.fill({ counts, reach }).when;
t('a year somebody counted is what they counted', () => { assert.deepStrictEqual(A(1850), { at: 1850, much: 451577, how: 'counted', off: 0, from: [1850] }); });
t('a year nobody did is on the line between, and it says so', () => { const g = A(1843); near(g.much, 649264 - 0.3 * (649264 - 451577), 1e-6); assert.deepStrictEqual([g.how, g.off, g.from], ['between', 3, [1840, 1850]]); assert.strictEqual(A(1848).off, 2); });
t('past either end nobody knows, and it won\'t guess', () => { assert.deepStrictEqual(A(1790), { at: 1790, much: null, how: 'before', off: 50, from: [1840] }); assert.deepStrictEqual(A(1900), { at: 1900, much: null, how: 'after', off: 20, from: [1880] }); });
t('when were there half a million? Twice: on the way down and on the way up', () => { const w = W(SHEEP, 500000); assert.strictEqual(w.length, 2); near(w[0][0], 1840 + 10 * (649264 - 500000) / (649264 - 451577), 1e-9); near(w[1][0], 1870 + 10 * (500000 - 434666) / (565918 - 434666), 1e-9); assert.strictEqual(w[0][0], w[0][1]); });
t('never is an empty list', () => { assert.deepStrictEqual(W(SHEEP, 1e6), []); });
t('a level stretch is one answer, from when to when', () => { assert.deepStrictEqual(W([[0, 5], [2, 5], [3, 5], [4, 9]], 5), [[0, 3]]); assert.deepStrictEqual(W([[0, 5], [2, 5], [3, 1], [4, 5], [6, 5]], 5), [[0, 2], [4, 6]]); });
t('a peak that only touches counts once', () => { assert.deepStrictEqual(W([[0, 1], [1, 5], [2, 1]], 5), [[1, 1]]); assert.deepStrictEqual(W([[0, 1], [1, 5], [2, 9]], 5), [[1, 1]]); assert.deepStrictEqual(W([[7, 5]], 5), [[7, 7]]); });
t('there and back again: ask when, then ask how many', () => { for (const [x] of W(SHEEP, 460000)) near(A(x).much, 460000, 1e-6); });
t('counts can come in any order, and under zero', () => { near(A(-5, [[10, 0], [-10, -40], [0, 20]]).much, -10); assert.strictEqual(A(-5, [[10, 0], [-10, -40], [0, 20]]).how, 'between'); });
t('one count is all you know, and that\'s one year', () => { assert.deepStrictEqual([4, 5, 6].map((x) => A(x, [[5, 1]]).how), ['before', 'counted', 'after']); });
t('nothing asked is nothing said, and yours isn\'t touched or sorted', () => { const c = { counts: [[2, 1], [1, 1]] }, was = JSON.stringify(c); assert.deepStrictEqual(G.fill(c), { ok: true, at: [] }); assert.strictEqual(JSON.stringify(c), was); });
t('every law', () => { for (const [x, law] of [[null, 'case'], [{ at: [1] }, 'counts'], [{ counts: [] }, 'counts'], [{ counts: [[1, 2, 3]] }, 'counts'], [{ counts: [[1, '2']] }, 'counts'], [{ counts: [[1, 2], [3, 4], [1, 2]] }, 'counts'], [{ counts: [[1, 2]], at: 1 }, 'at'], [{ counts: [[1, 2]], at: [null] }, 'at'], [{ counts: [[1, 2]], reach: '2' }, 'reach']]) assert.strictEqual(G.at(x).law, law); });
t('the command answers a case, says which law a bad one broke, and helps', () => {
  const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process'), f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'between-the-counts')), 'c.json'), run = (...a) => spawnSync('node', [path.join(__dirname, 'between-the-counts.js'), ...a], { encoding: 'utf8' });
  const good = {"counts": [[1840, 649264], [1850, 451577], [1860, 452472], [1870, 434666], [1880, 565918]], "at": [1843, 1850, 1790], "reach": 500000}, want = G.at(good); delete want.ok; fs.writeFileSync(f, JSON.stringify(good)); let r = run('at', f); assert.strictEqual(r.status, 0, r.stderr); assert.deepStrictEqual(JSON.parse(r.stdout), JSON.parse(JSON.stringify(want)));
  fs.writeFileSync(f, '{"counts": [[1840, 5], [1840, 6]], "at": [1840]}'); r = run('at', f); assert.deepStrictEqual([r.status, r.stdout, JSON.parse(r.stderr).law], [1, '', 'counts']);
  fs.writeFileSync(f, '{'); assert.strictEqual(JSON.parse(run('at', f).stderr).law, 'unreadable'); assert.strictEqual(run().status, 2); assert(run('--help').stdout.includes(G.EDGE));
});
t('it joins a page without a loader, beside others made the same way', () => { const w = {}, vm = require('vm'), page = vm.createContext({ window: w }), text = require('fs').readFileSync(require('path').join(__dirname, 'between-the-counts.js'), 'utf8').replace(/^#!.*/, ''); vm.runInContext(text, page); vm.runInContext(text, page); assert.strictEqual(typeof w.ForestGifts['between-the-counts'].fill, typeof G.fill); });
console.log(bad ? bad + ' failed' : 'between-the-counts: all hold'); process.exit(bad ? 1 : 0);
