#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// node test_over-the-top.js: exit 0 all hold, 1 one doesn't
'use strict';
const assert = require('assert'), G = require('./over-the-top.js'); let bad = 0; const near = (a, b, e) => assert(Math.abs(a - b) <= (e || 1e-9), a + ' is not ' + b);
const t = (s, f) => { try { f(); console.log('ok    ' + s); } catch (e) { bad++; console.log('FAIL  ' + s + '\n      ' + String(e.message).slice(0, 300)); } };

const ROW = [{ wide: 1, high: 0.5 }, { wide: 0.4, high: 0.2 }, { wide: 1, high: 0.45 }], S = (more) => G.stand({ row: ROW, ...more });
t('a meter of sill with water 0.1 over it passes about 54 liters a second', () => { near(G.stand({ row: [{ wide: 1, high: 0 }], level: 0.1 }).flow, 1700 * 0.1 ** 1.5); });
t('a little water goes by the low gap, and stands as high as it has to', () => { const g = S({ flow: 30 }); near(g.level, 0.2 + (0.03 / 1.7 / 0.4) ** (2 / 3), 1e-9); assert.deepStrictEqual(g.parts.map((p) => p.share), [0, 1, 0]); assert.strictEqual(g.streams, 1); });
t('a lot goes over everything, and most still takes the gap', () => { const g = S({ flow: 400 }); assert(g.level > 0.5 && g.parts.every((p) => p.flow > 0)); assert(g.parts[1].share > g.parts[0].share && g.parts[1].share > g.parts[2].share); near(g.parts.reduce((t, p) => t + p.share, 0), 1); near(g.flow, 400, 1e-6); });
t('two gaps with a dry stone between are two streams', () => { const row = [{ wide: 0.3, high: 0 }, { wide: 0.5, high: 1 }, { wide: 0.3, high: 0.02 }, { wide: 0.3, high: 0.01 }]; assert.strictEqual(G.stand({ row, flow: 40 }).streams, 2); assert.strictEqual(G.stand({ row, level: 0.015 }).streams, 2); assert.strictEqual(G.stand({ row, level: 1.2 }).streams, 1); });
t('forward and backward are the same sum', () => { for (const flow of [0.5, 12, 90, 2500]) { const g = S({ flow }); near(S({ level: g.level }).flow, flow, 1e-6); } });
t('pull the high stones and the pool drops', () => { const less = G.stand({ row: ROW.map((p) => ({ ...p, high: 0.2 })), flow: 60 }).level; assert(less < S({ flow: 60 }).level); near(less, 0.2 + (0.06 / 1.7 / 2.4) ** (2 / 3), 1e-9); });
t('water standing below the sill doesn\'t matter, and over it, it holds the pool up', () => { const free = S({ flow: 60 }).level; assert.strictEqual(S({ flow: 60, below: 0.19 }).level, free); const held = S({ flow: 60, below: 0.4 }).level; assert(held > free && held > 0.4); });
t('drowned two thirds of the way up, a sill still passes about three quarters', () => { const g = G.stand({ row: [{ wide: 1, high: 0 }], level: 0.6, below: 0.4 }), free = 1700 * 0.6 ** 1.5; near(g.flow / free, (1 - (2 / 3) ** 1.5) ** 0.385, 1e-12); assert(g.flow / free > 0.73 && g.flow / free < 0.75); });
t('a stone that\'s dry has no water over it, and not less than none', () => { assert.deepStrictEqual(S({ level: 0.3 }).parts.map((p) => p.deep > 0), [false, true, false]); assert.deepStrictEqual(S({ level: 0.3 }).parts.map((p) => Math.min(0, p.deep)), [0, 0, 0]); });
t('it never stands lower than what it\'s falling into', () => { const g = S({ flow: 0.001, below: 0.9 }); assert(g.level >= 0.9 && g.level < 0.9001); });
t('level on both sides, nothing moves', () => { const g = S({ level: 0.6, below: 0.6 }); assert.deepStrictEqual([g.flow, g.streams], [0, 0]); near(g.parts[1].deep, 0.4); });
t('no water coming: it\'s down to the lowest gap, or level with the other side', () => { assert.deepStrictEqual([S({ flow: 0 }).level, S({ flow: 0 }).flow, S({ flow: 0, below: 0.35 }).level], [0.2, 0, 0.35]); });
t('one row after another, from the bottom of the brook up', () => { const low = G.stand({ row: [{ wide: 1, high: 0 }], flow: 80 }), high = G.stand({ row: [{ wide: 1, high: 0.05 }], flow: 80, below: low.level }); assert(low.level > 0.05 && high.level > 0.05 + (0.08 / 1.7) ** (2 / 3)); });
t('a great flood gets over too, a stone can sit under zero, and yours isn\'t touched', () => { const c = { row: [{ wide: 2, high: -3 }], flow: 5e6 }, was = JSON.stringify(c); near(G.stand(c).flow, 5e6, 1e-3); assert.strictEqual(JSON.stringify(c), was); });
t('every law', () => { for (const [x, law] of [[null, 'case'], [{ flow: 1 }, 'row'], [{ row: [], flow: 1 }, 'row'], [{ row: [{ wide: 0, high: 0 }], flow: 1 }, 'row'], [{ row: [{ wide: 1 }], flow: 1 }, 'row'], [{ row: ROW }, 'ask'], [{ row: ROW, flow: 1, level: 1 }, 'ask'], [{ row: ROW, flow: -1 }, 'ask'], [{ row: ROW, level: '1' }, 'ask'], [{ row: ROW, flow: 1, below: '0' }, 'below'], [{ row: ROW, level: 0.3, below: 0.4 }, 'below']]) assert.strictEqual(G.at(x).law, law); });
t('the command answers a case, says which law a bad one broke, and helps', () => {
  const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process'), f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'over-the-top')), 'c.json'), run = (...a) => spawnSync('node', [path.join(__dirname, 'over-the-top.js'), ...a], { encoding: 'utf8' });
  const good = {"row": [{"wide": 1, "high": 0.5}, {"wide": 0.4, "high": 0.2}, {"wide": 1, "high": 0.45}], "flow": 30}, want = G.at(good); delete want.ok; fs.writeFileSync(f, JSON.stringify(good)); let r = run('at', f); assert.strictEqual(r.status, 0, r.stderr); assert.deepStrictEqual(JSON.parse(r.stdout), JSON.parse(JSON.stringify(want)));
  fs.writeFileSync(f, '{"row": [{"wide": 1, "high": 0.5}], "flow": 30, "level": 0.6}'); r = run('at', f); assert.deepStrictEqual([r.status, r.stdout, JSON.parse(r.stderr).law], [1, '', 'ask']);
  fs.writeFileSync(f, '{'); assert.strictEqual(JSON.parse(run('at', f).stderr).law, 'unreadable'); assert.strictEqual(run().status, 2); assert(run('--help').stdout.includes(G.EDGE));
});
t('it joins a page without a loader, beside others made the same way', () => { const w = {}, vm = require('vm'), page = vm.createContext({ window: w }), text = require('fs').readFileSync(require('path').join(__dirname, 'over-the-top.js'), 'utf8').replace(/^#!.*/, ''); vm.runInContext(text, page); vm.runInContext(text, page); assert.strictEqual(typeof w.ForestGifts['over-the-top'].stand, typeof G.stand); });
console.log(bad ? bad + ' failed' : 'over-the-top: all hold'); process.exit(bad ? 1 : 0);
