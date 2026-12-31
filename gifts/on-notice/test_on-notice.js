#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// node test_on-notice.js: exit 0 all hold, 1 one doesn't
'use strict';
const assert = require('assert'), G = require('./on-notice.js'); let bad = 0; const near = (a, b, e) => assert(Math.abs(a - b) <= (e || 1e-9), a + ' is not ' + b);
const t = (s, f) => { try { f(); console.log('ok    ' + s); } catch (e) { bad++; console.log('FAIL  ' + s + '\n      ' + String(e.message).slice(0, 300)); } };

const A = (o) => Object.assign({ id: 'menu', print: 'a1', by: 'Ann', since: '2026-12-31', back: 'the attic' }, o), NOW = { menu: { print: 'a1' } }, S = (o) => G.standing(A(o), NOW, '2027-01-30', 30);
const C = (o) => Object.assign({ today: '2027-01-30', wait: 30, asked: [A()], now: NOW }, o), SIGN = (by, ...list) => ({ by, list: list.length ? list : [{ id: 'menu', print: 'a1', back: 'the attic' }] });
t('it’s ready on the last day of the wait, and not the day before', () => { assert.deepStrictEqual(S(), { id: 'menu', is: 'ready' }); assert.deepStrictEqual(S({ since: '2027-01-01' }), { id: 'menu', is: 'waiting', until: '2027-01-31' }); });
t('nobody’s written it down, so the wait hasn’t begun', () => { assert.deepStrictEqual(S({ since: null }), { id: 'menu', is: 'waiting', until: null }); });
t('changed, in use or gone takes it off', () => { assert.strictEqual(S({ print: 'a0' }).why, 'changed'); assert.strictEqual(G.standing(A(), { menu: { print: 'a1', using: 'the bar' } }, '2027-01-30', 30).why, 'in use'); assert.strictEqual(G.standing(A({ id: 'toString' }), {}, '2027-01-30', 30).why, 'gone'); });
t('nothing goes unsigned', () => { const r = G.at(C()); assert.deepStrictEqual([r.go, r.held, r.ready], [[], 'unsigned', [{ id: 'menu', print: 'a1', back: 'the attic' }]]); });
t('somebody else signs, and it goes', () => { const r = G.at(C({ signed: SIGN('Bo') })); assert.deepStrictEqual([r.go, r.held], [['menu'], null]); });
t('whoever asked can’t be who signs', () => { const r = G.at(C({ signed: SIGN('Ann') })); assert.deepStrictEqual([r.go, r.held, r.which], [[], 'own ask', ['menu']]); });
t('one thing moved since it was signed, so none of it goes', () => { const r = G.at(C({ asked: [A(), A({ id: 'sign', print: 'b2' })], now: { menu: { print: 'a1' }, sign: { print: 'b3' } }, signed: SIGN('Bo', { id: 'menu', print: 'a1', back: 'the attic' }, { id: 'sign', print: 'b2', back: 'the attic' }) })); assert.deepStrictEqual([r.go, r.held, r.which], [[], 'moved', ['sign']]); });
t('signing for part of what’s ready lets that part go', () => { const r = G.at(C({ asked: [A(), A({ id: 'sign' })], now: { menu: { print: 'a1' }, sign: { print: 'a1' } }, signed: SIGN('Bo') })); assert.deepStrictEqual([r.go, r.ready.length], [['menu'], 2]); });
t('a promise that it can be got back is part of what’s signed', () => { assert.strictEqual(G.at(C({ asked: [A({ back: null })], signed: SIGN('Bo') })).held, 'moved'); });
t('a wait goes over the end of February', () => { assert.strictEqual(G.standing(A({ since: '2028-02-28' }), NOW, '2028-02-28', 2).until, '2028-03-01'); });
t('a case is refused by name', () => { for (const [c, law] of [[null, 'case'], [C({ today: '2027-02-30' }), 'today'], [C({ wait: 0 }), 'wait'], [C({ wait: 1.5 }), 'wait'], [C({ asked: 4 }), 'asked'], [C({ asked: Array(10001).fill(0) }), 'too-many'], [C({ asked: [A({ by: ' ' })] }), 'asked'], [C({ asked: [A({ back: undefined })] }), 'asked'], [C({ asked: [A({ since: 'May' })] }), 'since'], [C({ asked: [A({ since: '2027-01-31' })] }), 'since'], [C({ asked: [A(), A()] }), 'twice'], [C({ now: { menu: {} } }), 'now'], [C({ signed: { by: 'Bo', list: [] } }), 'signed'], [C({ signed: null }), 'signed']]) assert.strictEqual(G.at(c).law, law, law); });
t('the command answers a case, says which law a bad one broke, and helps', () => {
  const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process'), f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'on-notice')), 'c.json'), run = (...a) => spawnSync('node', [path.join(__dirname, 'on-notice.js'), ...a], { encoding: 'utf8' });
  const good = {"today": "2027-01-30", "wait": 30, "asked": [{"id": "old-menu", "print": "a1", "by": "Ann", "since": "2026-12-31", "back": "the attic"}, {"id": "old-sign", "print": "b2", "by": "Ann", "since": "2027-01-20", "back": null}], "now": {"old-menu": {"print": "a1"}, "old-sign": {"print": "b2"}}, "signed": {"by": "Bo", "list": [{"id": "old-menu", "print": "a1", "back": "the attic"}]}}, want = G.at(good); delete want.ok; fs.writeFileSync(f, JSON.stringify(good)); let r = run('at', f); assert.strictEqual(r.status, 0, r.stderr); assert.deepStrictEqual(JSON.parse(r.stdout), JSON.parse(JSON.stringify(want)));
  fs.writeFileSync(f, '{"today": "2027-02-30", "wait": 30, "asked": [], "now": {}}'); r = run('at', f); assert.deepStrictEqual([r.status, r.stdout, JSON.parse(r.stderr).law], [1, '', 'today']);
  fs.writeFileSync(f, '{'); assert.strictEqual(JSON.parse(run('at', f).stderr).law, 'unreadable'); assert.strictEqual(run().status, 2); assert(run('--help').stdout.includes(G.EDGE));
});
t('it joins a page without a loader, beside others made the same way', () => { const w = {}, vm = require('vm'), page = vm.createContext({ window: w }), text = require('fs').readFileSync(require('path').join(__dirname, 'on-notice.js'), 'utf8').replace(/^#!.*/, ''); vm.runInContext(text, page); vm.runInContext(text, page); assert.strictEqual(typeof w.ForestGifts['on-notice'].standing, typeof G.standing); });
console.log(bad ? bad + ' failed' : 'on-notice: all hold'); process.exit(bad ? 1 : 0);
