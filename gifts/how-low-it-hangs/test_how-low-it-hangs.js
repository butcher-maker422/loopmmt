#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// node test_how-low-it-hangs.js: exit 0 all hold, 1 one doesn't
'use strict';
const assert = require('assert'), G = require('./how-low-it-hangs.js'); let bad = 0; const near = (a, b, e) => assert(Math.abs(a - b) <= (e || 1e-9), a + ' is not ' + b);
const t = (s, f) => { try { f(); console.log('ok    ' + s); } catch (e) { bad++; console.log('FAIL  ' + s + '\n      ' + String(e.message).slice(0, 300)); } };

const span = (P) => P.slice(1).reduce((t, p, i) => t + Math.hypot(p[0] - P[i][0], p[1] - P[i][1]), 0);
t('a foot too much in eight meters hangs three feet down', () => { const g = G.hang({ across: 8, long: 8.3 }); assert(g.dip > 0.94 && g.dip < 0.97); near(g.low.at, 4); near(g.low.down, g.dip); });
t('the curve it draws is as long as the line', () => { for (const c of [{ across: 8, long: 8.3 }, { across: 5, rise: 2, long: 7 }, { across: 1, rise: -3, long: 12 }]) near(span(G.hang({ ...c, points: 4000 }).points), c.long, c.long * 1e-5); });
t('it starts at one hook and ends at the other', () => { const P = G.hang({ across: 5, rise: -2, long: 9, points: 7 }).points; assert.deepStrictEqual([P.length, P[0], P[7]], [8, [0, 0], [5, -2]]); });
t('it\'s the known curve: a loop with a = 1 from -1 to 1 is 2 sinh 1 long and cosh 1 - 1 deep', () => { const g = G.hang({ across: 2, long: 2 * Math.sinh(1) }); near(g.dip, Math.cosh(1) - 1, 1e-12); near(G.hang({ across: 2, dip: Math.cosh(1) - 1 }).long, 2 * Math.sinh(1), 1e-12); });
t('how low to how much line and back again', () => { for (const c of [{ across: 8, long: 8.0001 }, { across: 8, rise: 3, long: 9 }, { across: 0.5, rise: -1, long: 40 }]) near(G.hang({ across: c.across, rise: c.rise, dip: G.hang(c).dip }).long, c.long, c.long * 1e-9); });
t('with one hook higher the low spot moves to the lower one, and stops there', () => { const near1 = G.hang({ across: 6, rise: 2, long: 8 }); assert(near1.low.at > 0 && near1.low.at < 3 && near1.low.down > 0); assert.deepStrictEqual(G.hang({ across: 6, rise: 5, long: 7.9 }).low, { at: 0, down: 0 }); assert.deepStrictEqual(G.hang({ across: 6, rise: -5, long: 7.9 }).low, { at: 6, down: 5 }); });
t('the dip\'s under the straight line, wherever that is', () => { const g = G.hang({ across: 6, rise: 5, long: 7.9, points: 3000 }), most = Math.max(...g.points.map(([x, y]) => 5 * x / 6 - y)); near(g.dip, most, 1e-6); assert(g.dip > 0.3); });
t('turned round it\'s the same line', () => { const a = G.hang({ across: 7, rise: 2, long: 9, weight: 1 }), b = G.hang({ across: 7, rise: -2, long: 9, weight: 1 }); near(a.dip, b.dip); near(a.low.at, 7 - b.low.at); near(a.pull.near, b.pull.far); near(a.pull.far, b.pull.near); });
t('the two hooks hold it up between them, and the higher one pulls harder', () => { const c = { across: 7, rise: 2, long: 9, weight: 0.4 }, { near: n, far, level } = G.hang(c).pull; near(Math.sqrt(n * n - level * level) + Math.sqrt(far * far - level * level), 0.4 * 9, 1e-9); assert(far > n); near(far - n, 0.4 * 2, 1e-9); });
t('the straighter you pull it the harder it pulls back', () => { const pull = (dip) => G.hang({ across: 10, dip, weight: 0.1 }).pull.near; assert(pull(0.1) > 9 * pull(1)); near(pull(0.1), 0.1 * 100 / 8 / 0.1, 0.05); });
t('a line with a hair of slack comes out right', () => { const g = G.hang({ across: 100, long: 100.000001 }); near(g.dip, Math.sqrt(3 * 100 * 1e-6 / 8), 1e-6); });
t('and with next to no slack at all it still knows how much', () => { const s = 2 ** -36; near(G.hang({ across: 1, long: 1 + s }).dip, Math.sqrt(3 * s / 8), 1e-14); });
t('a well rope with both hooks close together goes nearly straight down and back', () => { const g = G.hang({ across: 0.01, long: 60 }); assert(g.low.down > 29.9 && g.low.down < 30); });
t('it says only what you asked, and yours isn\'t touched', () => { const c = { across: 3, long: 4 }, was = JSON.stringify(c); assert.deepStrictEqual(Object.keys(G.hang(c)), ['ok', 'long', 'dip', 'low']); assert.strictEqual(JSON.stringify(c), was); });
t('every law', () => { for (const [x, law] of [[null, 'case'], [{ long: 3 }, 'across'], [{ across: 0, long: 3 }, 'across'], [{ across: 2, rise: '1', long: 3 }, 'rise'], [{ across: 2 }, 'ask'], [{ across: 2, long: 3, dip: 1 }, 'ask'], [{ across: 2, dip: 0 }, 'ask'], [{ across: 3, rise: 4, long: 5 }, 'long'], [{ across: 3, long: 2 }, 'long'], [{ across: 3, long: 4, weight: 0 }, 'weight'], [{ across: 3, long: 4, points: 0 }, 'points'], [{ across: 3, long: 4, points: 1e6 }, 'points']]) assert.strictEqual(G.at(x).law, law); });
t('the command answers a case, says which law a bad one broke, and helps', () => {
  const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process'), f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'how-low-it-hangs')), 'c.json'), run = (...a) => spawnSync('node', [path.join(__dirname, 'how-low-it-hangs.js'), ...a], { encoding: 'utf8' });
  const good = {"across": 8, "long": 8.3, "weight": 0.2, "points": 4}, want = G.at(good); delete want.ok; fs.writeFileSync(f, JSON.stringify(good)); let r = run('at', f); assert.strictEqual(r.status, 0, r.stderr); assert.deepStrictEqual(JSON.parse(r.stdout), JSON.parse(JSON.stringify(want)));
  fs.writeFileSync(f, '{"across": 8, "rise": 6, "long": 10}'); r = run('at', f); assert.deepStrictEqual([r.status, r.stdout, JSON.parse(r.stderr).law], [1, '', 'long']);
  fs.writeFileSync(f, '{'); assert.strictEqual(JSON.parse(run('at', f).stderr).law, 'unreadable'); assert.strictEqual(run().status, 2); assert(run('--help').stdout.includes(G.EDGE));
});
t('it joins a page without a loader, beside others made the same way', () => { const w = {}, vm = require('vm'), page = vm.createContext({ window: w }), text = require('fs').readFileSync(require('path').join(__dirname, 'how-low-it-hangs.js'), 'utf8').replace(/^#!.*/, ''); vm.runInContext(text, page); vm.runInContext(text, page); assert.strictEqual(typeof w.ForestGifts['how-low-it-hangs'].hang, typeof G.hang); });
console.log(bad ? bad + ' failed' : 'how-low-it-hangs: all hold'); process.exit(bad ? 1 : 0);
