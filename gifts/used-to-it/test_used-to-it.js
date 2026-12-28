#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// node test_used-to-it.js: exit 0 all hold, 1 one doesn't
'use strict';
const assert = require('assert'), G = require('./used-to-it.js'); let bad = 0; const near = (a, b, e) => assert(Math.abs(a - b) <= (e || 1e-9), a + ' is not ' + b);
const t = (s, f) => { try { f(); console.log('ok    ' + s); } catch (e) { bad++; console.log('FAIL  ' + s + '\n      ' + String(e.message).slice(0, 300)); } };

const EAR = { line: 60, span: 20, fades: 10 }, run = (came, ear) => G.at({ ear: ear || EAR, came }).act, every = (n, dB, gap) => Array.from({ length: n }, (_, i) => [i * (gap || 1), dB]);
t('the first of anything at its line is worth it about four times in ten, louder more and softer less', () => { assert.deepStrictEqual(run([[0, 60]]), [405]); assert(run([[0, 80]])[0] > 900 && run([[0, 40]])[0] < 100); });
t('it gets used to a small thing that keeps coming', () => { const r = run(every(8, 55)); assert(r[0] > 250 && r[7] < r[0] * 0.7, r.join(' ')); assert(r.every((v, i) => !i || v <= r[i - 1])); });
t('and never to a big one', () => { const r = run(every(8, 75)); assert(r[7] >= r[0] && r[0] > 800, r.join(' ')); });
t('after a quiet spell it jumps again', () => { const used = every(8, 55), last = run(used)[7], soon = run(used.concat([[8, 55]]))[8], later = run(used.concat([[200, 55]]))[8]; assert(soon <= last + 5); assert.strictEqual(later, run([[0, 55]])[0]); });
t('a big one after many small ones is jumped at less than if it had come alone', () => { assert(run(every(7, 50).concat([[7, 80]]))[7] < run([[0, 80]])[0]); });
t('it keeps no more than it needs, and hands back what to bring next time', () => { let past; for (let i = 0; i < 20; i++) past = G.hear(past, [i, 55], EAR).past; assert.strictEqual(past.length, G.KEEPS); assert.deepStrictEqual(past[7], [19, 55]); });
t('what hasn’t happened yet can’t be got used to', () => { assert.strictEqual(G.hear([[5, 90], [6, 90]], [1, 55], EAR).act, run([[0, 55]])[0]); });
t('how it forgets goes by its own pace', () => { const slow = Object.assign({}, EAR, { fades: 1000 }), r = [[0, 50], [30, 50], [60, 50]]; assert(run(r, slow)[2] < run(r)[2]); });
t('a case is refused by name', () => { for (const [c, law] of [[null, 'case'], [{ ear: EAR }, 'case'], [{ ear: { line: 1, span: 1 }, came: [] }, 'ear'], [{ ear: EAR, came: [[1]] }, 'came'], [{ ear: EAR, came: [[1, 'x']] }, 'came'], [{ ear: EAR, came: [[2, 1], [1, 1]] }, 'order'], [{ ear: EAR, came: every(10001, 1) }, 'too-many']]) assert.strictEqual(G.at(c).law, law); });
t('the command answers a case, says which law a bad one broke, and helps', () => {
  const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process'), f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'used-to-it')), 'c.json'), run = (...a) => spawnSync('node', [path.join(__dirname, 'used-to-it.js'), ...a], { encoding: 'utf8' });
  const good = {"ear": {"line": 60, "span": 20, "fades": 10}, "came": [[0, 70], [1, 50], [2, 50]]}, want = G.at(good); delete want.ok; fs.writeFileSync(f, JSON.stringify(good)); let r = run('at', f); assert.strictEqual(r.status, 0, r.stderr); assert.deepStrictEqual(JSON.parse(r.stdout), JSON.parse(JSON.stringify(want)));
  fs.writeFileSync(f, '{"ear": {"line": 60, "span": 0, "fades": 10}, "came": []}'); r = run('at', f); assert.deepStrictEqual([r.status, r.stdout, JSON.parse(r.stderr).law], [1, '', 'ear']);
  fs.writeFileSync(f, '{'); assert.strictEqual(JSON.parse(run('at', f).stderr).law, 'unreadable'); assert.strictEqual(run().status, 2); assert(run('--help').stdout.includes(G.EDGE));
});
t('it joins a page without a loader', () => { const w = {}; require('vm').runInNewContext(require('fs').readFileSync(require('path').join(__dirname, 'used-to-it.js'), 'utf8').replace(/^#!.*/, ''), { window: w }); assert.strictEqual(typeof w.ForestGifts['used-to-it'].hear, typeof G.hear); });
console.log(bad ? bad + ' failed' : 'used-to-it: all hold'); process.exit(bad ? 1 : 0);
