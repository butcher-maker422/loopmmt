#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// node test_smooth-ride.js: exit 0 all hold, 1 one doesn't
'use strict';
const assert = require('assert'), G = require('./smooth-ride.js'); let bad = 0; const near = (a, b, e) => assert(Math.abs(a - b) <= (e || 1e-9), a + ' is not ' + b);
const t = (s, f) => { try { f(); console.log('ok    ' + s); } catch (e) { bad++; console.log('FAIL  ' + s + '\n      ' + String(e.message).slice(0, 300)); } };

const hill = Array.from({ length: 80 }, (_, i) => 6 * Math.sin(i / 9) + ((i * 7) % 5) * 0.4), far = (a, b) => a.reduce((s, v, i) => s + (v - b[i]) ** 2, 0);
t('ground that will do is left as it lies', () => { const g = [0, 1, 2, 2.5, 2.5]; assert.deepStrictEqual(G.ride(g, { bend: 0.5, climb: 1 }).line, g); assert.notStrictEqual(G.ride(g, { bend: 1 }).line, g); });
t('it never bends or climbs past what’s allowed', () => { for (const bend of [0.05, 0.2, 1]) for (const climb of [0.5, 0.8, 3]) { const r = G.ride(hill, { bend, climb }); assert.strictEqual(r.holds, true); assert(r.sharpest <= bend + 1e-9); assert(r.steepest <= climb + 1e-9); } });
t('a stricter ride is further from the ground', () => { const a = G.ride(hill, { bend: 0.6 }), b = G.ride(hill, { bend: 0.1 }), c = G.ride(hill, { bend: 0.01 }); assert(far(a.line, hill) < far(b.line, hill) && far(b.line, hill) < far(c.line, hill)); });
t('it uses all it’s allowed', () => near(G.ride(hill, { bend: 0.1 }).sharpest, 0.1, 1e-6));
t('the ground that found it out: it used to say no line could, and one can', () => { const r = G.ride([0, 0, 3, 3], { bend: 1, climb: 1 }); assert.strictEqual(r.holds, true); r.line.forEach((v, i) => near(v, i, 1e-5)); });
t('there’s always a line: a level road keeps to anything', () => { for (const g of [[0, 9], [0, 1e6, 0], hill]) for (const bend of [1e-3, 1]) for (const climb of [1e-3, 1]) assert.strictEqual(G.ride(g, { bend, climb }).holds, true); });
t('it knows how near the best it is, and is', () => { const r = G.ride(hill, { bend: 0.1, climb: 0.3 }), mid = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k); assert(r.within > 0 && r.within < 1e-2, String(r.within)); for (const other of [hill.map(() => 1), G.ride(hill, { bend: 0.05, climb: 0.2 }).line, G.ride(hill, { bend: 0.02 }).line.map((v, i, z) => z[40] + (v - z[40]) * 0.5)]) for (const k of [0.01, 0.1, 1]) assert(far(mid(r.line, other, k), hill) > far(r.line, hill) - 80 * r.within ** 2); });
t('cut is under the ground and fill is over it', () => { const g = [0, 0, 0, 0, 9, 0, 0, 0, 0], r = G.ride(g, { bend: 0.3 }); near(r.cut, 9 - r.line[4], 1e-9); assert(r.cut > r.fill && r.fill > 0); });
t('how steep it is counts too', () => { const g = Array.from({ length: 60 }, (_, i) => 10 * Math.sin(i / 8)), r = G.ride(g, { bend: 5, climb: 0.4 }); assert(r.steepest <= 0.4 + 1e-6); assert(G.ride(g, { bend: 5 }).steepest > 1); });
t('too steep all the way up, it climbs as hard as it’s let', () => { const r = G.ride([0, 5, 9, 15, 20], { bend: 1, climb: 2 }); assert.strictEqual(r.holds, true); r.line.forEach((v, i) => near(v, 9.8 + 2 * (i - 2), 1e-5)); near(r.steepest, 2, 1e-5); });
t('what it finds is the nearest there is for its stiffness: nudge any spot and it’s worse', () => { const lam = 7, z = G.stiff(hill, lam), cost = (v) => far(v, hill) + lam * v.reduce((s, x, i) => (i > 1 ? s + (x - 2 * v[i - 1] + v[i - 2]) ** 2 : s), 0), best = cost(z); for (let i = 0; i < 80; i += 3) for (const d of [0.01, -0.01]) { const w = z.slice(); w[i] += d; assert(cost(w) > best); } });
t('two thousand steps are quick', () => { const g = Array.from({ length: 2000 }, (_, i) => 20 * Math.sin(i / 200) + ((i * 31) % 17) / 10), s = Date.now(); assert.strictEqual(G.ride(g, { bend: 0.05 }).holds, true); assert(Date.now() - s < 5000); });
t('a case is refused by name', () => { for (const [c, law] of [[null, 'case'], [{ ground: [1], bend: 1 }, 'ground'], [{ ground: [1, 'x'], bend: 1 }, 'ground'], [{ ground: [1, 2], bend: 0 }, 'most'], [{ ground: [1, 2], bend: 1, climb: -1 }, 'most']]) assert.strictEqual(G.at(c).law, law); });
t('the command answers a case, says which law a bad one broke, and helps', () => {
  const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process'), f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'smooth-ride')), 'c.json'), run = (...a) => spawnSync('node', [path.join(__dirname, 'smooth-ride.js'), ...a], { encoding: 'utf8' });
  const good = {"ground": [0, 3, 0, 3, 0], "bend": 0.5, "climb": 1}, want = G.at(good); delete want.ok; fs.writeFileSync(f, JSON.stringify(good)); let r = run('at', f); assert.strictEqual(r.status, 0, r.stderr); assert.deepStrictEqual(JSON.parse(r.stdout), JSON.parse(JSON.stringify(want)));
  fs.writeFileSync(f, '{"ground": [], "bend": 1, "climb": 1}'); r = run('at', f); assert.deepStrictEqual([r.status, r.stdout, JSON.parse(r.stderr).law], [1, '', 'ground']);
  fs.writeFileSync(f, '{'); assert.strictEqual(JSON.parse(run('at', f).stderr).law, 'unreadable'); assert.strictEqual(run().status, 2); assert(run('--help').stdout.includes(G.EDGE));
});
t('it joins a page without a loader, beside others made the same way', () => { const w = {}, vm = require('vm'), page = vm.createContext({ window: w }), text = require('fs').readFileSync(require('path').join(__dirname, 'smooth-ride.js'), 'utf8').replace(/^#!.*/, ''); vm.runInContext(text, page); vm.runInContext(text, page); assert.strictEqual(typeof w.ForestGifts['smooth-ride'].ride, typeof G.ride); });
console.log(bad ? bad + ' failed' : 'smooth-ride: all hold'); process.exit(bad ? 1 : 0);
