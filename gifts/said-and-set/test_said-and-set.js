#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// node test_said-and-set.js: exit 0 all hold, 1 one doesn't
'use strict';
const assert = require('assert'), G = require('./said-and-set.js'); let bad = 0; const near = (a, b, e) => assert(Math.abs(a - b) <= (e || 1e-9), a + ' is not ' + b);
const t = (s, f) => { try { f(); console.log('ok    ' + s); } catch (e) { bad++; console.log('FAIL  ' + s + '\n      ' + String(e.message).slice(0, 300)); } };

const R = { minutes: 'Ann: The limit\n   is 50, from Monday.' }, D = (o) => Object.assign({ id: 'a', in: 'minutes', says: 'the limit is 50', at: 'web.limit', is: 50 }, o);
t('what was said and set is set', () => { assert.deepStrictEqual(G.judge(D(), R, { web: { limit: 50 } }), { id: 'a', is: 'set' }); });
t('what was said and never set says what’s there instead', () => { assert.deepStrictEqual(G.judge(D(), R, { web: { limit: 200 } }), { id: 'a', is: 'not set', found: 200 }); assert.strictEqual(G.judge(D(), R, {}).found, null); });
t('the right number with nobody on record isn’t a pass', () => { assert.strictEqual(G.judge(D({ says: 'the limit is 60' }), R, { web: { limit: 50 } }).is, 'no record'); assert.strictEqual(G.judge(D({ in: 'email' }), R, { web: { limit: 50 } }).is, 'no record'); assert.strictEqual(G.judge(D({ in: 'toString' }), R, { web: { limit: 50 } }).is, 'no record'); });
t('the word 50 isn’t the number 50', () => { assert.strictEqual(G.judge(D(), R, { web: { limit: '50' } }).is, 'not set'); });
t('a name every object is born with isn’t a setting', () => { assert.strictEqual(G.judge(D({ at: '__proto__', is: {} }), R, {}).is, 'not set'); });
t('a decision about every one of them names the ones that missed it', () => { const s = { shops: { bath: { open: 9 }, bow: { open: 8 }, bree: {} } }; assert.deepStrictEqual(G.judge(D({ at: 'shops', each: 'open', is: 9 }), R, s), { id: 'a', is: 'not set', wrong: ['bow', 'bree'] }); });
t('none of them isn’t all of them', () => { assert.strictEqual(G.judge(D({ at: 'shops', each: 'open', is: 9 }), R, { shops: {} }).is, 'not set'); assert.strictEqual(G.judge(D({ at: 'shops', each: 'open', is: 9 }), R, {}).is, 'not set'); });
t('a setting with parts matches in any order', () => { assert.strictEqual(G.judge(D({ at: 'web', is: { a: 1, b: [2, { c: 3, d: 4 }] } }), R, { web: { b: [2, { d: 4, c: 3 }], a: 1 } }).is, 'set'); assert.strictEqual(G.judge(D({ at: 'web', is: [1, 2] }), R, { web: [2, 1] }).is, 'not set'); });
t('a case is refused by name', () => { for (const [c, law] of [[null, 'case'], [{}, 'record'], [{ record: { a: 1 } }, 'record'], [{ record: {} }, 'settings'], [{ record: {}, settings: {} }, 'decided'], [{ record: {}, settings: {}, decided: [{}] }, 'decided'], [{ record: {}, settings: {}, decided: Array(10001).fill(0) }, 'too-many']]) assert.strictEqual(G.at(c).law, law); });
t('the command answers a case, says which law a bad one broke, and helps', () => {
  const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process'), f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'said-and-set')), 'c.json'), run = (...a) => spawnSync('node', [path.join(__dirname, 'said-and-set.js'), ...a], { encoding: 'utf8' });
  const good = {"record": {"minutes": "Ann: the limit is 50."}, "settings": {"limit": 200}, "decided": [{"id": "limit", "in": "minutes", "says": "the limit is 50", "at": "limit", "is": 50}]}, want = G.at(good); delete want.ok; fs.writeFileSync(f, JSON.stringify(good)); let r = run('at', f); assert.strictEqual(r.status, 0, r.stderr); assert.deepStrictEqual(JSON.parse(r.stdout), JSON.parse(JSON.stringify(want)));
  fs.writeFileSync(f, '{"record": {}, "settings": {}, "decided": [{"id": "a", "in": "b", "says": " ", "at": "c", "is": 1}]}'); r = run('at', f); assert.deepStrictEqual([r.status, r.stdout, JSON.parse(r.stderr).law], [1, '', 'decided']);
  fs.writeFileSync(f, '{'); assert.strictEqual(JSON.parse(run('at', f).stderr).law, 'unreadable'); assert.strictEqual(run().status, 2); assert(run('--help').stdout.includes(G.EDGE));
});
t('it joins a page without a loader, beside others made the same way', () => { const w = {}, vm = require('vm'), page = vm.createContext({ window: w }), text = require('fs').readFileSync(require('path').join(__dirname, 'said-and-set.js'), 'utf8').replace(/^#!.*/, ''); vm.runInContext(text, page); vm.runInContext(text, page); assert.strictEqual(typeof w.ForestGifts['said-and-set'].judge, typeof G.judge); });
console.log(bad ? bad + ' failed' : 'said-and-set: all hold'); process.exit(bad ? 1 : 0);
