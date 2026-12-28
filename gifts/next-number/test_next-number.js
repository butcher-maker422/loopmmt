#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// node test_next-number.js: exit 0 all hold, 1 one doesn't
'use strict';
const assert = require('assert'), G = require('./next-number.js'); let bad = 0; const near = (a, b, e) => assert(Math.abs(a - b) <= (e || 1e-9), a + ' is not ' + b);
const t = (s, f) => { try { f(); console.log('ok    ' + s); } catch (e) { bad++; console.log('FAIL  ' + s + '\n      ' + String(e.message).slice(0, 300)); } };

const EASY = '530070000600195000098000060800060003400803001700020006060000280000419005000080079', DONE = '534678912672195348198342567859761423426853791713924856961537284287419635345286179', B = (s) => [...s].map(Number), CRUEL = '800000000003600000070090200050007000000045700000100030001000068008500010090000400';
t('every hint is right, all the way to the end', () => { const b = B(EASY); let n = 0; for (let s = G.teach(b); s.status === 'step'; s = G.teach(b)) { assert.strictEqual(s.digit, +DONE[s.cell]); b[s.cell] = s.digit; n++; } assert.strictEqual(b.join(''), DONE); assert.strictEqual(n, 51); assert.strictEqual(G.teach(b).status, 'done'); });
t('the answer comes last, and the first thing said doesn’t give it away', () => { const s = G.teach(B(EASY)), say = G.tell(s); assert(say.length >= 3); assert(!/It's a \d/.test(say[0].say)); assert(/^It's a \d/.test(say[say.length - 1].say)); });
t('a board that can’t be finished says so', () => { const b = B(EASY); b[2] = 1; b[3] = 2; b[5] = 4; b[6] = 6; b[7] = 8; b[8] = 9; assert.strictEqual(G.teach(b).status, 'broken'); });
t('when five kinds of step aren’t enough, it says it’s stuck', () => { assert.strictEqual(G.teach(B(CRUEL)).status, 'stuck'); assert.strictEqual(G.grade(B(CRUEL)).finished, false); assert.strictEqual(G.teach(B('0'.repeat(81))).status, 'stuck'); });
t('it only tells you the steps you need', () => { const b = B('000000907000420180000705026100904000050000040000507009920108000034059000507000000'), s = G.teach(b); assert.strictEqual(s.status, 'step'); for (let i = 0; i < s.path.length - 1; i++) assert(s.path[i].out.length > 0); const g = G.grade(b); assert(g.finished); });
t('a puzzle is as hard as its hardest step', () => { const g = G.grade(B(EASY)); assert(g.finished && g.solution.join('') === DONE); assert.strictEqual(g.tier, Math.max(...Object.keys(g.kinds).map((k) => G.KINDS.find((x) => x.key === k).tier))); const h = G.grade(B('000000907000420180000705026100904000050000040000507009920108000034059000507000000')); assert(h.tier >= g.tier); assert.strictEqual(h.tier, Math.max(...h.walk.map((s) => G.KINDS.find((x) => x.key === s.kind).tier))); });
t('it sees a pair, and drops a step it turned out not to need', () => { const g = G.grade(B('030008002670195040008000000000760420000050001000004850060507000087010630340080070')); assert(g.finished && g.kinds.pair >= 1); assert.strictEqual(G.teach(B('100000569492056108056109240009640801064010000218035604040500016905061402621000005')).path.length, 2); });
t('nothing handed in is changed', () => { const b = B(EASY), was = b.join(''); G.teach(b); G.grade(b); assert.strictEqual(b.join(''), was); });
t('a case is refused by name', () => { for (const [c, law] of [[null, 'case'], [{ board: EASY.slice(1), ask: 'next' }, 'board'], [{ board: EASY, ask: 'x' }, 'ask'], [{ board: '55' + '0'.repeat(79), ask: 'next' }, 'twice']]) assert.strictEqual(G.at(c).law, law); });
t('the command answers a case, says which law a bad one broke, and helps', () => {
  const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process'), f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'next-number')), 'c.json'), run = (...a) => spawnSync('node', [path.join(__dirname, 'next-number.js'), ...a], { encoding: 'utf8' });
  const good = {"board": "530070000600195000098000060800060003400803001700020006060000280000419005000080079", "ask": "next"}, want = G.at(good); delete want.ok; fs.writeFileSync(f, JSON.stringify(good)); let r = run('at', f); assert.strictEqual(r.status, 0, r.stderr); assert.deepStrictEqual(JSON.parse(r.stdout), JSON.parse(JSON.stringify(want)));
  fs.writeFileSync(f, '{"board": "55", "ask": "next"}'); r = run('at', f); assert.deepStrictEqual([r.status, r.stdout, JSON.parse(r.stderr).law], [1, '', 'board']);
  fs.writeFileSync(f, '{'); assert.strictEqual(JSON.parse(run('at', f).stderr).law, 'unreadable'); assert.strictEqual(run().status, 2); assert(run('--help').stdout.includes(G.EDGE));
});
t('it joins a page without a loader, beside others made the same way', () => { const w = {}, vm = require('vm'), page = vm.createContext({ window: w }), text = require('fs').readFileSync(require('path').join(__dirname, 'next-number.js'), 'utf8').replace(/^#!.*/, ''); vm.runInContext(text, page); vm.runInContext(text, page); assert.strictEqual(typeof w.ForestGifts['next-number'].KINDS, typeof G.KINDS); });
console.log(bad ? bad + ' failed' : 'next-number: all hold'); process.exit(bad ? 1 : 0);
