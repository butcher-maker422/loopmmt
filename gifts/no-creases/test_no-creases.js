#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// node test_no-creases.js: exit 0 all hold, 1 one doesn't
'use strict';
const assert = require('assert'), G = require('./no-creases.js'); let bad = 0; const near = (a, b, e) => assert(Math.abs(a - b) <= (e || 1e-9), a + ' is not ' + b);
const t = (s, f) => { try { f(); console.log('ok    ' + s); } catch (e) { bad++; console.log('FAIL  ' + s + '\n      ' + String(e.message).slice(0, 300)); } };

const bump = (i, j) => (i === 0 && j === 0 ? 36 : 0), noise = (i, j) => (((i * 73856093) ^ (j * 19349663)) >>> 0) % 100;
t('the four shares always add up to the whole', () => { for (const m of [1, 2, 5, 10]) for (let k = 0; k < m; k++) assert.strictEqual(G.share(k, m).reduce((a, b) => a + b), 6 * m ** 3); });
t('level corners make level ground, and a steady slope stays one', () => { for (let r = -7; r < 7; r++) { near(G.height(() => 5, 4, r, 3), 5, 1e-12); near(G.height((i) => i * 4, 4, r, 3), r, 1e-12); } });
t('one high corner is a round hill, the same on every side', () => { const h = (r, c) => G.height(bump, 4, r, c); near(h(0, 0), 16, 1e-12); near(h(4, 0), 4, 1e-12); near(h(8, 0), 0, 1e-12); for (let k = 1; k < 8; k++) { near(h(k, 0), h(-k, 0), 1e-12); near(h(k, 1), h(1, k), 1e-12); near(h(0, k), h(0, -k), 1e-12); } });
t('the slope never jumps', () => { const m = 8, h = (r) => G.height(noise, m, r, 3); let most = 0, bends = 0; for (let r = 0; r < 80; r++) { most = Math.max(most, Math.abs(h(r + 1) - h(r))); bends = Math.max(bends, Math.abs(h(r + 1) - 2 * h(r) + h(r - 1))); } assert(most > 1); assert(bends < 2.5, bends); });
t('any two windows onto one land agree', () => { const a = G.sheet(noise, 5, { row: -8, col: -8, rows: 20, cols: 20 }), b = G.sheet(noise, 5, { row: -1, col: 2, rows: 6, cols: 6 }); for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) assert.strictEqual(b[y][x], a[y + 7][x + 10]); });
t('each corner is asked for once', () => { let n = 0; G.sheet(() => { n++; return 1; }, 10, { row: 0, col: 0, rows: 10, cols: 10 }); assert.strictEqual(n, 16); });
t('it never goes higher than the highest corner', () => { for (const row of G.sheet(noise, 3, { row: 0, col: 0, rows: 30, cols: 30 })) for (const v of row) assert(v >= 0 && v <= 99); });
t('a case is refused by name', () => { const g = { corners: [[1]], apart: 2, window: { row: 0, col: 0, rows: 1, cols: 1 } }; assert.deepStrictEqual(G.at(g).heights, [[1]]); assert.deepStrictEqual(G.at({ corners: [[0], [6]], apart: 1, window: { row: 9, col: 0, rows: 1, cols: 1 } }).heights, [[6]]); for (const [c, law] of [[null, 'case'], [{ ...g, corners: [] }, 'corners'], [{ ...g, corners: [['a']] }, 'corners'], [{ ...g, apart: 0 }, 'apart'], [{ ...g, window: { row: 0.5, col: 0, rows: 1, cols: 1 } }, 'window'], [{ ...g, window: { row: 0, col: 0, rows: 501, cols: 500 } }, 'too-big']]) assert.strictEqual(G.at(c).law, law); });
t('the command answers a case, says which law a bad one broke, and helps', () => {
  const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process'), f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'no-creases')), 'c.json'), run = (...a) => spawnSync('node', [path.join(__dirname, 'no-creases.js'), ...a], { encoding: 'utf8' });
  const good = {"corners": [[0, 0, 0, 0], [0, 36, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], "apart": 2, "window": {"row": 2, "col": 0, "rows": 1, "cols": 5}}, want = G.at(good); delete want.ok; fs.writeFileSync(f, JSON.stringify(good)); let r = run('at', f); assert.strictEqual(r.status, 0, r.stderr); assert.deepStrictEqual(JSON.parse(r.stdout), JSON.parse(JSON.stringify(want)));
  fs.writeFileSync(f, '{"corners": [[1], [1, 2]], "apart": 2, "window": {"row": 0, "col": 0, "rows": 1, "cols": 1}}'); r = run('at', f); assert.deepStrictEqual([r.status, r.stdout, JSON.parse(r.stderr).law], [1, '', 'corners']);
  fs.writeFileSync(f, '{'); assert.strictEqual(JSON.parse(run('at', f).stderr).law, 'unreadable'); assert.strictEqual(run().status, 2); assert(run('--help').stdout.includes(G.EDGE));
});
t('it joins a page without a loader, beside others made the same way', () => { const w = {}, vm = require('vm'), page = vm.createContext({ window: w }), text = require('fs').readFileSync(require('path').join(__dirname, 'no-creases.js'), 'utf8').replace(/^#!.*/, ''); vm.runInContext(text, page); vm.runInContext(text, page); assert.strictEqual(typeof w.ForestGifts['no-creases'].share, typeof G.share); });
console.log(bad ? bad + ' failed' : 'no-creases: all hold'); process.exit(bad ? 1 : 0);
