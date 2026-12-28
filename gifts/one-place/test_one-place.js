#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// node test_one-place.js: exit 0 all hold, 1 one doesn't
'use strict';
const assert = require('assert'), G = require('./one-place.js'); let bad = 0; const near = (a, b, e) => assert(Math.abs(a - b) <= (e || 1e-9), a + ' is not ' + b);
const t = (s, f) => { try { f(); console.log('ok    ' + s); } catch (e) { bad++; console.log('FAIL  ' + s + '\n      ' + String(e.message).slice(0, 300)); } };

const P = G.pieces({ across: 3, down: 2, side: 4 });
t('every square of the whole is in one piece, and comes back to itself', () => { for (let r = 0; r < 8; r++) for (let c = 0; c < 12; c++) { const q = P.of(r, c); assert.deepStrictEqual(P.whole(q.k, q.r, q.c), [r, c]); } });
t('off the place is nowhere, and never the next row', () => { for (const [r, c] of [[-1, 0], [0, -1], [8, 0], [0, 12]]) assert.strictEqual(P.of(r, c), null); assert.deepStrictEqual(['n', 's', 'e', 'w'].map((w) => P.next(2, w)), [-1, 5, -1, 1]); });
t('a thing across four pieces is four parts of one thing', () => { assert.deepStrictEqual(P.reach({ r: 3, c: 3, high: 2, wide: 2 }).map((x) => [x.k, x.r, x.c, x.from]), [[0, 3, 3, [0, 0]], [1, 3, 0, [0, 1]], [3, 0, 3, [1, 0]], [4, 0, 0, [1, 1]]]); });
t('what hangs off the edge is cut off there', () => { const parts = P.reach({ r: 6, c: 10, high: 50, wide: 50 }); assert.deepStrictEqual(parts, [{ k: 5, r: 2, c: 2, high: 2, wide: 2, from: [0, 0] }]); assert.strictEqual(P.reach({ r: -5, c: 0, high: 2, wide: 2 }).length, 0); });
t('its parts add up to all of it', () => { for (let s = 0; s < 60; s++) { const T = { r: s % 5, c: (s * 7) % 9, high: 1 + (s % 3), wide: 1 + ((s * 5) % 3) }; assert.strictEqual(P.reach(T).reduce((n, x) => n + x.high * x.wide, 0), T.high * T.wide); } });
t('saves join into one, and come apart again the same', () => { const saves = { 0: [{ r: 1, c: 1, what: 'well' }], 4: [{ r: 0, c: 3, what: 'barn' }] }, all = P.join(saves); assert.deepStrictEqual(all, [{ r: 1, c: 1, what: 'well' }, { r: 4, c: 7, what: 'barn' }]); assert.deepStrictEqual(P.part(all, 4), saves[4]); assert.strictEqual(saves[4][0].r, 0); });
t('a world worked out whole has no seams in it', () => { const f = (r, c) => r * 100 + c, s = P.seams(f, (k) => (r, c) => f(...P.whole(k, r, c))); assert.deepStrictEqual(s.wrong, []); assert(s.looked >= 72); });
t('one worked out a piece at a time does, and it says where', () => { const s = P.seams((r, c) => r + c, () => (r, c) => r + c); assert(s.wrong.length > 0); assert(s.wrong.every((w) => w.k > 0)); });
t('it looks inside a piece too, and tells a hole from a nought', () => { const big = G.pieces({ across: 1, side: 9 }); assert.strictEqual(big.seams(() => 0, () => (r, c) => (r === 3 && c === 1 ? 5 : 0)).wrong.length, 1); assert(big.seams(() => 0, () => () => '').wrong.length > 0); });
t('a case is refused by name', () => { const g = { across: 1, down: 1, side: 1, asks: [] }; for (const [c, law] of [[null, 'case'], [{ ...g, asks: 1 }, 'case'], [{ ...g, side: 1.5 }, 'size'], [{ ...g, side: 2001 }, 'size'], [{ ...g, asks: [['where']] }, 'ask'], [{ ...g, asks: [['next', 1, 'n']] }, 'ask'], [{ ...g, asks: [['seams', [[1]], {}]] }, 'ask']]) assert.strictEqual(G.at(c).law, law); });
t('the command answers a case, says which law a bad one broke, and helps', () => {
  const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process'), f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'one-place')), 'c.json'), run = (...a) => spawnSync('node', [path.join(__dirname, 'one-place.js'), ...a], { encoding: 'utf8' });
  const good = {"across": 2, "down": 2, "side": 3, "asks": [["of", 4, 2], ["reach", 2, 2, 2, 2]]}, want = G.at(good); delete want.ok; fs.writeFileSync(f, JSON.stringify(good)); let r = run('at', f); assert.strictEqual(r.status, 0, r.stderr); assert.deepStrictEqual(JSON.parse(r.stdout), JSON.parse(JSON.stringify(want)));
  fs.writeFileSync(f, '{"across": 0, "down": 1, "side": 3, "asks": []}'); r = run('at', f); assert.deepStrictEqual([r.status, r.stdout, JSON.parse(r.stderr).law], [1, '', 'size']);
  fs.writeFileSync(f, '{'); assert.strictEqual(JSON.parse(run('at', f).stderr).law, 'unreadable'); assert.strictEqual(run().status, 2); assert(run('--help').stdout.includes(G.EDGE));
});
t('it joins a page without a loader, beside others made the same way', () => { const w = {}, vm = require('vm'), page = vm.createContext({ window: w }), text = require('fs').readFileSync(require('path').join(__dirname, 'one-place.js'), 'utf8').replace(/^#!.*/, ''); vm.runInContext(text, page); vm.runInContext(text, page); assert.strictEqual(typeof w.ForestGifts['one-place'].pieces, typeof G.pieces); });
console.log(bad ? bad + ' failed' : 'one-place: all hold'); process.exit(bad ? 1 : 0);
