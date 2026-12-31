#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// node test_only-adds.js: exit 0 all hold, 1 one doesn't
'use strict';
const assert = require('assert'), G = require('./only-adds.js'); let bad = 0; const near = (a, b, e) => assert(Math.abs(a - b) <= (e || 1e-9), a + ' is not ' + b);
const t = (s, f) => { try { f(); console.log('ok    ' + s); } catch (e) { bad++; console.log('FAIL  ' + s + '\n      ' + String(e.message).slice(0, 300)); } };

const HATS = ['cap', 'crown', 'sombrero'], D = (older, newer, may) => G.compare(may ? { older, newer, may } : { older, newer });
t('adding on the end is safe, and it says what\'s new', () => { assert.deepStrictEqual(D(HATS, [...HATS, 'beanie', 'fez']), { ok: true, safe: true, moved: [], changed: [], gone: [], added: [3, 4] }); });
t('putting them in order isn\'t', () => { const g = D(HATS, ['cap', 'sombrero', 'crown']); assert.strictEqual(g.safe, false); assert.deepStrictEqual(g.moved, [{ at: 1, was: 'crown', to: [2], now: 'sombrero' }, { at: 2, was: 'sombrero', to: [1], now: 'crown' }]); });
t('taking one out of the middle moves the rest, and the one in its place is something else', () => { const g = D(HATS, ['cap', 'sombrero']); assert.deepStrictEqual([g.changed, g.moved, g.gone], [[{ at: 1, was: 'crown', now: 'sombrero' }], [{ at: 2, was: 'sombrero', to: [1], now: null }], []]); });
t('taking one off the end loses it', () => { assert.deepStrictEqual(D(HATS, ['cap', 'crown']).gone, [{ at: 2, was: 'sombrero' }]); });
t('striking one out keeps the others where they are, and the one\'s gone', () => { const g = D(HATS, ['cap', null, 'sombrero']); assert.deepStrictEqual([g.gone, g.moved, g.changed], [[{ at: 1, was: 'crown' }], [], []]); });
t('using an empty place again is a change, since something old may have that number', () => { assert.deepStrictEqual(D(['cap', null], ['cap', 'fez']).changed, [{ at: 1, was: null, now: 'fez' }]); assert.strictEqual(D(['cap', null], ['cap', null, 'fez']).safe, true); });
t('an empty place didn\'t move because there\'s another one', () => { const g = D([null, 'cap'], ['fez', 'cap', null]); assert.deepStrictEqual([g.moved, g.changed], [[], [{ at: 0, was: null, now: 'fez' }]]); });
t('in a table it\'s the code that matters, and not the order', () => { const g = D({ c: 'cap', k: 'crown' }, { k: 'crown', c: 'cap', f: 'fez' }); assert.deepStrictEqual([g.safe, g.added], [true, ['f']]); assert.deepStrictEqual(D({ c: 'cap' }, { h: 'cap' }).moved, [{ at: 'c', was: 'cap', to: ['h'], now: null }]); });
t('fields in another order are the same thing, and a list in another order isn\'t', () => { assert.strictEqual(D([{ a: 1, b: { c: 2, d: 3 } }], [{ b: { d: 3, c: 2 }, a: 1 }]).safe, true); assert.strictEqual(D([{ a: [1, 2] }], [{ a: [2, 1] }]).safe, false); });
t('what may change may, but only at the top, and nothing else', () => { const was = [{ hp: 5, label: 'Cap' }]; assert.strictEqual(D(was, [{ hp: 5, label: 'Hat' }]).safe, false); assert.strictEqual(D(was, [{ hp: 5, label: 'Hat' }], ['label']).safe, true); assert.strictEqual(D(was, [{ hp: 5 }], ['label']).safe, true); assert.strictEqual(D(was, [{ hp: 6, label: 'Cap' }], ['label']).safe, false); assert.strictEqual(D([{ x: { label: 1 } }], [{ x: { label: 2 } }], ['label']).safe, false); });
t('a 1 and a "1" are different, and so are 0 and false', () => { assert.strictEqual(D([1], ['1']).safe, false); assert.strictEqual(D([0], [false]).safe, false); });
t('nothing to nothing is safe, a code called constructor is only a code, and yours isn\'t touched', () => { assert.strictEqual(D([], []).safe, true); assert.deepStrictEqual(D({ constructor: 1 }, {}).gone, [{ at: 'constructor', was: 1 }]); const c = { older: HATS.slice(), newer: ['cap'] }, was = JSON.stringify(c); G.compare(c); assert.strictEqual(JSON.stringify(c), was); });
t('every law', () => { for (const [x, law] of [[null, 'case'], [{ newer: [] }, 'older'], [{ older: 'abc', newer: [] }, 'older'], [{ older: [] }, 'newer'], [{ older: [], newer: {} }, 'newer'], [{ older: {}, newer: [] }, 'newer'], [{ older: [], newer: [], may: 'label' }, 'may'], [{ older: [], newer: [], may: [1] }, 'may']]) assert.strictEqual(G.at(x).law, law); });
t('the command answers a case, says which law a bad one broke, and helps', () => {
  const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process'), f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'only-adds')), 'c.json'), run = (...a) => spawnSync('node', [path.join(__dirname, 'only-adds.js'), ...a], { encoding: 'utf8' });
  const good = {"older": ["cap", "crown", "sombrero"], "newer": ["cap", "sombrero", "crown", "beanie"]}, want = G.at(good); delete want.ok; fs.writeFileSync(f, JSON.stringify(good)); let r = run('at', f); assert.strictEqual(r.status, 0, r.stderr); assert.deepStrictEqual(JSON.parse(r.stdout), JSON.parse(JSON.stringify(want)));
  fs.writeFileSync(f, '{"older": ["cap"], "newer": {"0": "cap"}}'); r = run('at', f); assert.deepStrictEqual([r.status, r.stdout, JSON.parse(r.stderr).law], [1, '', 'newer']);
  fs.writeFileSync(f, '{'); assert.strictEqual(JSON.parse(run('at', f).stderr).law, 'unreadable'); assert.strictEqual(run().status, 2); assert(run('--help').stdout.includes(G.EDGE));
});
t('it joins a page without a loader, beside others made the same way', () => { const w = {}, vm = require('vm'), page = vm.createContext({ window: w }), text = require('fs').readFileSync(require('path').join(__dirname, 'only-adds.js'), 'utf8').replace(/^#!.*/, ''); vm.runInContext(text, page); vm.runInContext(text, page); assert.strictEqual(typeof w.ForestGifts['only-adds'].compare, typeof G.compare); });
console.log(bad ? bad + ' failed' : 'only-adds: all hold'); process.exit(bad ? 1 : 0);
