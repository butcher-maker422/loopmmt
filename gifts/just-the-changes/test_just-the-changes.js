#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// node test_just-the-changes.js: exit 0 all hold, 1 one doesn't
'use strict';
const assert = require('assert'), G = require('./just-the-changes.js'); let bad = 0; const near = (a, b, e) => assert(Math.abs(a - b) <= (e || 1e-9), a + ' is not ' + b);
const t = (s, f) => { try { f(); console.log('ok    ' + s); } catch (e) { bad++; console.log('FAIL  ' + s + '\n      ' + String(e.message).slice(0, 300)); } };

const svg = (cells, head, tail) => '<svg viewBox="0 0 9 9">' + (head || '') + Object.entries(cells).map(([k, v]) => `<g data-cell="${k}">${v}</g>`).join('\n') + (tail || '') + '</svg>', S = (...a) => G.split(svg(...a));
t('a picture comes apart into its groups, what\'s under them and what\'s over', () => assert.deepStrictEqual(S({ a: '<path/>', b: '' }, '<rect/> ', '\n<circle/>'), { tag: '<svg viewBox="0 0 9 9">', head: '<rect/>', keys: ['a', 'b'], texts: ['<g data-cell="a"><path/></g>', '<g data-cell="b"></g>'], tail: '<circle/>' }));
t('only what reads differently is named', () => { assert.deepStrictEqual(G.differ(S({ a: '1', b: '2', c: '3' }), S({ a: '1', b: '9', c: '8' })), [1, 2]); assert.deepStrictEqual(G.differ(S({ a: '1' }), S({ a: '1' })), []); });
t('other groups, or another order, is another picture', () => { for (const [a, b] of [[{ a: '', b: '' }, { b: '', a: '' }], [{ a: '' }, { a: '', b: '' }], [{ a: '' }, { c: '' }]]) assert.strictEqual(G.differ(S(a), S(b)), null); });
t('a picture it can\'t take apart is left whole, and never cut in the wrong place', () => { for (const x of ['', '<svg></svg>', '<g data-cell="a"></g>', svg({ a: '<g><path/></g>' }), svg({ a: '<g>x</g>', b: '' }), svg({ a: '' }).replace('</g>', ''), svg({ a: '' }, '', '<path/><g data-cell="z"></g>')]) assert.strictEqual(G.split(x), null, x); });
t('a group can be named by anything', () => { const x = '<svg><g data-seat="4A"/><g data-seat="4A"></g></svg>'; assert.strictEqual(G.split(x), null); assert.deepStrictEqual(G.split('<svg><g data-seat="4A" class="on"></g></svg>', 'data-seat').keys, ['4A']); });
t('a case is refused by name', () => { for (const [c, law] of [[null, 'was'], [{ was: '' }, 'now'], [{ was: '', now: '', key: 'a b' }, 'key'], [{ was: '', now: '', key: 7 }, 'key']]) assert.strictEqual(G.at(c).law, law); });
t('the command answers a case, says which law a bad one broke, and helps', () => {
  const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process'), f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'just-the-changes')), 'c.json'), run = (...a) => spawnSync('node', [path.join(__dirname, 'just-the-changes.js'), ...a], { encoding: 'utf8' });
  const good = {"was": "<svg><g data-cell=\"a\"><path/></g></svg>", "now": "<svg><g data-cell=\"a\"><rect/></g></svg>"}, want = G.at(good); delete want.ok; fs.writeFileSync(f, JSON.stringify(good)); let r = run('at', f); assert.strictEqual(r.status, 0, r.stderr); assert.deepStrictEqual(JSON.parse(r.stdout), JSON.parse(JSON.stringify(want)));
  fs.writeFileSync(f, '{"was": 3}'); r = run('at', f); assert.deepStrictEqual([r.status, r.stdout, JSON.parse(r.stderr).law], [1, '', 'was']);
  fs.writeFileSync(f, '{'); assert.strictEqual(JSON.parse(run('at', f).stderr).law, 'unreadable'); assert.strictEqual(run().status, 2); assert(run('--help').stdout.includes(G.EDGE));
});
t('it joins a page without a loader, beside others made the same way', () => { const w = {}, vm = require('vm'), page = vm.createContext({ window: w }), text = require('fs').readFileSync(require('path').join(__dirname, 'just-the-changes.js'), 'utf8').replace(/^#!.*/, ''); vm.runInContext(text, page); vm.runInContext(text, page); assert.strictEqual(typeof w.ForestGifts['just-the-changes'].open, typeof G.open); });
console.log(bad ? bad + ' failed' : 'just-the-changes: all hold'); process.exit(bad ? 1 : 0);
