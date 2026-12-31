#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// node test_still-wanted.js: exit 0 all hold, 1 one doesn't
'use strict';
const assert = require('assert'), G = require('./still-wanted.js'); let bad = 0; const near = (a, b, e) => assert(Math.abs(a - b) <= (e || 1e-9), a + ' is not ' + b);
const t = (s, f) => { try { f(); console.log('ok    ' + s); } catch (e) { bad++; console.log('FAIL  ' + s + '\n      ' + String(e.message).slice(0, 300)); } };

t('the answer they’re waiting for is wanted, once', () => { const p = G.place(), w = p.ask(); assert.strictEqual(p.waiting(), true); assert.deepStrictEqual([w(), w(), p.waiting()], [true, false, false]); });
t('a slow answer to the question before is not', () => { const p = G.place(), a = p.ask(), b = p.ask(); assert.deepStrictEqual([a(), p.waiting(), b(), a()], [false, true, true, false]); });
t('they left, and nothing they’d asked for is wanted; what they ask next is', () => { const p = G.place(), a = p.ask(); p.leave(); assert.deepStrictEqual([p.waiting(), a()], [false, false]); assert.strictEqual(p.ask()(), true); });
t('it asks you whether there’s still somewhere to put it, when the answer comes and not before', () => { const p = G.place(); let here = true, looks = 0; const w = p.ask(() => { looks++; return here; }); assert.strictEqual(looks, 0); here = false; assert.strictEqual(w(), false); assert.strictEqual(looks, 1); });
t('two places don’t mind each other', () => { const p = G.place(), q = G.place(), a = p.ask(), b = q.ask(); q.leave(); assert.deepStrictEqual([a(), b()], [true, false]); });
const soonish = () => { const s = { then(yes, no) { s.yes = yes; s.no = no; return s; } }; return s; };      // answers when it's told to
t('a promise: the late one is dropped whichever way it ends, and the wanted one says which', () => { const p = G.place(), saw = [], a = soonish(), b = soonish(), show = (v) => saw.push(v), sorry = (e) => saw.push('sorry ' + e); p.bring(a, show, sorry); p.bring(b, show, sorry); a.yes('old'); a.no('old'); assert.deepStrictEqual(saw, []); b.no('down'); assert.deepStrictEqual(saw, ['sorry down']); const c = soonish(); p.bring(c, show, sorry, () => false); c.yes('nowhere to put it'); const d = soonish(); p.bring(d, show, sorry); d.yes('new'); assert.deepStrictEqual(saw, ['sorry down', 'new']); });
t('a late failure is let go, and a wanted one with nobody to say sorry is thrown on', () => { const p = G.place(), a = soonish(), b = soonish(); p.bring(a, () => {}); p.leave(); a.no(new Error('late')); p.bring(b, () => {}); assert.throws(() => b.no(new Error('mine')), /mine/); });
t('a case is refused by name', () => { for (const [c, law] of [[null, 'case'], [{ does: 1 }, 'case'], [{ does: [['fly']] }, 'step'], [{ does: [['ask']] }, 'step'], [{ does: [['got', 'x']] }, 'step'], [{ does: [['ask', 'x'], ['ask', 'x']] }, 'twice'], [{ does: ['ask'] }, 'step']]) assert.strictEqual(G.at(c).law, law); });
t('the command answers a case, says which law a bad one broke, and helps', () => {
  const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process'), f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'still-wanted')), 'c.json'), run = (...a) => spawnSync('node', [path.join(__dirname, 'still-wanted.js'), ...a], { encoding: 'utf8' });
  const good = {"does": [["ask", "letter"], ["ask", "list"], ["got", "letter"], ["got", "list"]]}, want = G.at(good); delete want.ok; fs.writeFileSync(f, JSON.stringify(good)); let r = run('at', f); assert.strictEqual(r.status, 0, r.stderr); assert.deepStrictEqual(JSON.parse(r.stdout), JSON.parse(JSON.stringify(want)));
  fs.writeFileSync(f, '{"does": [["got", "never asked"]]}'); r = run('at', f); assert.deepStrictEqual([r.status, r.stdout, JSON.parse(r.stderr).law], [1, '', 'step']);
  fs.writeFileSync(f, '{'); assert.strictEqual(JSON.parse(run('at', f).stderr).law, 'unreadable'); assert.strictEqual(run().status, 2); assert(run('--help').stdout.includes(G.EDGE));
});
t('it joins a page without a loader, beside others made the same way', () => { const w = {}, vm = require('vm'), page = vm.createContext({ window: w }), text = require('fs').readFileSync(require('path').join(__dirname, 'still-wanted.js'), 'utf8').replace(/^#!.*/, ''); vm.runInContext(text, page); vm.runInContext(text, page); assert.strictEqual(typeof w.ForestGifts['still-wanted'].place, typeof G.place); });
console.log(bad ? bad + ' failed' : 'still-wanted: all hold'); process.exit(bad ? 1 : 0);
