#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// node test_something-else.js: exit 0 all hold, 1 one doesn't
'use strict';
const assert = require('assert'), G = require('./something-else.js'); let bad = 0; const near = (a, b, e) => assert(Math.abs(a - b) <= (e || 1e-9), a + ' is not ' + b);
const t = (s, f) => { try { f(); console.log('ok    ' + s); } catch (e) { bad++; console.log('FAIL  ' + s + '\n      ' + String(e.message).slice(0, 300)); } };

const row = (a, b) => ({ a, b }), places = (those, seen, n) => G.pick(those, seen, n).map((p) => p.i);
t('what they’ve seen doesn’t come round again while there’s anything else', () => { assert.deepStrictEqual(places([row(0, 0), row(0, 1), row(10, 0)], [row(0, 0)], 2).sort(), [1, 2]); });
t('the picks are unlike each other too', () => { assert.deepStrictEqual(places([row(10, 10), row(10, 9.9), row(9.9, 10), row(0, 6)], [row(0, 0)], 2), [0, 3]); });
t('a number that runs to thousands doesn’t drown one that runs to one', () => { assert.strictEqual(places([row(0, 1), row(300, 0), row(1000, 0.4)], [row(0, 0)], 1)[0], 2); assert.strictEqual(places([row(0, 1), row(300, 0), row(990, 0)], [row(0, 0), row(1000, 0)], 1)[0], 0); });
t('what they’ve seen counts in how far apart things can be', () => { assert.strictEqual(G.scales([row(1, 0), row(2, 0)], [row(9, 0)]).a, 8); near(G.pick([row(1, 0), row(2, 0)], [row(9, 0)], 1)[0].off, Math.SQRT1_2); });
t('nobody’s seen anything: the first is the first, and nothing’s said about how unlike it is', () => { assert.deepStrictEqual(G.pick([row(1, 1), row(2, 2)], [], 1), [{ i: 0, off: null }]); });
t('each is shown once, and asked for more than there are, all of them', () => { assert.deepStrictEqual(places([row(1, 1), row(1, 1), row(1, 1)], [], 9), [0, 1, 2]); assert.deepStrictEqual(places([], [], 3), []); });
t('each pick is no more unlike the rest than the one before', () => { let x = 5; const R = () => (x = (x * 48271) % 2147483647) / 2147483647, l = Array.from({ length: 60 }, () => row(R(), R() * 900)), p = G.pick(l, l.slice(0, 3), 40).map((q) => q.off); assert(p.every((v, i) => !i || v <= p[i - 1] + 1e-12)); });
t('a case is refused by name', () => { for (const [c, law] of [[null, 'case'], [{ those: 1 }, 'case'], [{ those: [], seen: 3 }, 'case'], [{ those: [{ a: 1 }, { b: 1 }], n: 1 }, 'row'], [{ those: [{ a: null }], n: 1 }, 'row'], [{ those: [], n: 1.5 }, 'n'], [{ those: new Array(5001).fill({}), n: 1 }, 'too-many']]) assert.strictEqual(G.at(c).law, law); });
t('the command answers a case, says which law a bad one broke, and helps', () => {
  const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process'), f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'something-else')), 'c.json'), run = (...a) => spawnSync('node', [path.join(__dirname, 'something-else.js'), ...a], { encoding: 'utf8' });
  const good = {"those": [{"hills": 1, "water": 0}, {"hills": 1.1, "water": 0}, {"hills": 9, "water": 0.5}, {"hills": 5, "water": 1}], "seen": [{"hills": 1, "water": 0.1}], "n": 2}, want = G.at(good); delete want.ok; fs.writeFileSync(f, JSON.stringify(good)); let r = run('at', f); assert.strictEqual(r.status, 0, r.stderr); assert.deepStrictEqual(JSON.parse(r.stdout), JSON.parse(JSON.stringify(want)));
  fs.writeFileSync(f, '{"those": [{"hills": "steep"}], "n": 1}'); r = run('at', f); assert.deepStrictEqual([r.status, r.stdout, JSON.parse(r.stderr).law], [1, '', 'row']);
  fs.writeFileSync(f, '{'); assert.strictEqual(JSON.parse(run('at', f).stderr).law, 'unreadable'); assert.strictEqual(run().status, 2); assert(run('--help').stdout.includes(G.EDGE));
});
t('it joins a page without a loader, beside others made the same way', () => { const w = {}, vm = require('vm'), page = vm.createContext({ window: w }), text = require('fs').readFileSync(require('path').join(__dirname, 'something-else.js'), 'utf8').replace(/^#!.*/, ''); vm.runInContext(text, page); vm.runInContext(text, page); assert.strictEqual(typeof w.ForestGifts['something-else'].scales, typeof G.scales); });
console.log(bad ? bad + ' failed' : 'something-else: all hold'); process.exit(bad ? 1 : 0);
