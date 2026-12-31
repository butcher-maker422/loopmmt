#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// node test_how-grown.js: exit 0 all hold, 1 one doesn't
'use strict';
const assert = require('assert'), G = require('./how-grown.js'); let bad = 0; const near = (a, b, e) => assert(Math.abs(a - b) <= (e || 1e-9), a + ' is not ' + b);
const t = (s, f) => { try { f(); console.log('ok    ' + s); } catch (e) { bad++; console.log('FAIL  ' + s + '\n      ' + String(e.message).slice(0, 300)); } };

const W = { light: [[0, 5], [60, 100]], water: [[0, 0], [50, 100], [90, 40]] }, full = { light: 80, water: 50 };
t('a year with all it wants is a year', () => { assert.deepStrictEqual(G.counted(W, [{ n: 7, had: full }]), { counts: 7, age: 7, by: {}, unknown: 0, unmeasured: {} }); });
t('the scarcest thing decides, and more of the rest makes up for nothing', () => { const dim = G.pace(W, { light: 12, water: 50 }); near(dim.pace, 24); assert.strictEqual(dim.short, 'light'); assert.deepStrictEqual(G.pace({ light: W.light, food: [[0, 0], [1, 100]] }, { light: 12, food: 900 }), dim); });
t('too much is as bad as too little, past the far end as well', () => { near(G.pace(W, { light: 90, water: 70 }).pace, 70); near(G.pace(W, { light: 90, water: 500 }).pace, 40); });
t('what it lost is counted against what was short', () => { const r = G.counted(W, [{ n: 10, had: { light: 12, water: 50 } }, { n: 2, had: { light: 90, water: 90 } }]); near(r.counts, 2.4 + 0.8); near(r.by.light, 7.6); near(r.by.water, 1.2); near(r.counts + r.by.light + r.by.water, r.age); });
t('a tree catches up in its own time and an animal can’t: past its window nothing changes', () => { const bad = { n: 3, had: { light: 0, water: 50 } }, good = { n: 9, had: full }; near(G.counted(W, [bad, good], 4).counts, 0.15 + 1); near(G.counted(W, [bad, good]).counts, 0.15 + 9); assert.strictEqual(G.counted(W, [bad, good], 4).age, 12); });
t('what nobody measured is passed over, and said', () => { assert.deepStrictEqual(G.pace(W, { light: 80 }), { pace: 100, short: null, unmeasured: ['water'] }); const r = G.counted(W, [{ n: 4, had: { light: 80 } }, { n: 2, had: full }]); assert.deepStrictEqual([r.counts, r.unmeasured, r.unknown], [6, { water: 4 }, 0]); });
// Version 1 called this a perfect year. Somebody outside the house asked it about a tree nobody had measured anything for
t('a year with nothing measured is not a good year', () => { assert.deepStrictEqual(G.pace(W, {}), { pace: null, short: null, unmeasured: ['light', 'water'] }); const r = G.counted(W, [{ n: 4, had: {} }, { n: 2, had: full }]); assert.deepStrictEqual([r.counts, r.unknown, r.age, r.by, r.unmeasured], [2, 4, 6, {}, {}]); near(G.counted(W, [{ n: 9, had: {} }], 6).unknown, 6); });
t('all the water there is and no light is no growing', () => near(G.pace({ light: [[0, 0], [60, 100]], water: W.water }, { light: 0, water: 50 }).pace, 0));
t('nothing measured after it’s grown is no matter', () => assert.deepStrictEqual(G.counted(W, [{ n: 6, had: full }, { n: 3, had: { light: 1 } }], 6).unmeasured, {}));
t('a bad curve is named', () => { assert.deepStrictEqual(G.faults({ a: [], b: [[1, 100], [1, 50]], c: [[0, 101]], d: [[0, 10]] }), ['a has no curve', 'b goes back on itself', 'c is off the scale', 'c is never enough', 'd is never enough']); });
t('a case is refused by name', () => { for (const [c, law] of [[null, 'case'], [{ wants: W }, 'case'], [{ wants: { a: [[0, 'x']] }, years: [] }, 'wants'], [{ wants: W, years: [{ n: -1, had: {} }] }, 'years'], [{ wants: W, years: [{ n: 1, had: { light: 'x' } }] }, 'years'], [{ wants: W, years: [], window: -1 }, 'window'], [{ wants: W, years: new Array(100001).fill({ n: 1, had: {} }) }, 'too-many']]) assert.strictEqual(G.at(c).law, law); });
t('the command answers a case, says which law a bad one broke, and helps', () => {
  const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process'), f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'how-grown')), 'c.json'), run = (...a) => spawnSync('node', [path.join(__dirname, 'how-grown.js'), ...a], { encoding: 'utf8' });
  const good = {"wants": {"light": [[0, 5], [60, 100]], "water": [[0, 0], [50, 100], [90, 40]]}, "years": [{"n": 4, "had": {"light": 30, "water": 50}}]}, want = G.at(good); delete want.ok; fs.writeFileSync(f, JSON.stringify(good)); let r = run('at', f); assert.strictEqual(r.status, 0, r.stderr); assert.deepStrictEqual(JSON.parse(r.stdout), JSON.parse(JSON.stringify(want)));
  fs.writeFileSync(f, '{"wants": {"light": [[0, 5], [60, 90]]}, "years": []}'); r = run('at', f); assert.deepStrictEqual([r.status, r.stdout, JSON.parse(r.stderr).law], [1, '', 'wants']);
  fs.writeFileSync(f, '{'); assert.strictEqual(JSON.parse(run('at', f).stderr).law, 'unreadable'); assert.strictEqual(run().status, 2); assert(run('--help').stdout.includes(G.EDGE));
});
t('it joins a page without a loader, beside others made the same way', () => { const w = {}, vm = require('vm'), page = vm.createContext({ window: w }), text = require('fs').readFileSync(require('path').join(__dirname, 'how-grown.js'), 'utf8').replace(/^#!.*/, ''); vm.runInContext(text, page); vm.runInContext(text, page); assert.strictEqual(typeof w.ForestGifts['how-grown'].height, typeof G.height); });
console.log(bad ? bad + ' failed' : 'how-grown: all hold'); process.exit(bad ? 1 : 0);
