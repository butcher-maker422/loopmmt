#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// node test_can-you-read-it.js: exit 0 all hold, 1 one doesn't
'use strict';
const assert = require('assert'), G = require('./can-you-read-it.js'); let bad = 0; const near = (a, b, e) => assert(Math.abs(a - b) <= (e || 1e-9), a + ' is not ' + b);
const t = (s, f) => { try { f(); console.log('ok    ' + s); } catch (e) { bad++; console.log('FAIL  ' + s + '\n      ' + String(e.message).slice(0, 300)); } };

const says = (ink, behind, size, bold) => G.at({ words: [{ ink, behind, size: size || 16, bold }] }).says[0];
t('black on white is as far apart as it gets, and nothing is 1', () => { near(G.apart([0, 0, 0], [255, 255, 255]), 21); assert.strictEqual(G.apart([9, 9, 9], [9, 9, 9]), 1); near(G.apart([0, 0, 0], [255, 255, 255]), G.apart([255, 255, 255], [0, 0, 0])); });
t('the gray everybody uses, one side of the line and the other', () => { assert.deepStrictEqual([says('#767676', ['#ffffff']), says('#777777', ['#ffffff'])], [{ apart: 4.54, needs: 4.5, ok: true }, { apart: 4.47, needs: 4.5, ok: false }]); });
t('dark colors are weighed as an eye does', () => near(G.apart([10, 10, 10], [0, 0, 0]), (10 / 255 / 12.92 + 0.05) / 0.05, 1e-9));
t('it never rounds up to a pass', () => { const s = says([118.4, 118.4, 118.4], ['#ffffff']); assert.deepStrictEqual([s.apart, s.ok], [4.51, true]); const f = says([118.9, 118.9, 118.9], ['#ffffff']); assert.deepStrictEqual([f.apart, f.ok], [4.48, false]); });
t('big words are let off some, and bold ones sooner', () => assert.deepStrictEqual([[16], [18.5], [23.9], [24], [18.65, true], [18.66, true]].map(([s, b]) => G.needs(s, b)), [4.5, 4.5, 4.5, 3, 4.5, 3]));
t('half-solid ink is half gone, and coats go on in order', () => { assert(says([0, 0, 0, 0.4], ['#ffffff']).apart < 3); assert.deepStrictEqual(G.over([[0, 0, 0, 1], [255, 255, 255, 0.5]]), [127.5, 127.5, 127.5, 1]); assert.deepStrictEqual(G.over([]), [255, 255, 255, 1]); assert(says('#ffffff', ['#000000', [255, 255, 255, 0.9]]).ok === false); });
t('a case is refused by name', () => { const w = { ink: '#000000', behind: [], size: 9 }; for (const [c, law] of [[null, 'words'], [{ words: 1 }, 'words'], [{ words: [1] }, 'word'], [{ words: [{ ...w, ink: '#000' }] }, 'color'], [{ words: [{ ...w, behind: [[1, 2]] }] }, 'color'], [{ words: [{ ...w, ink: [0, 0, 300] }] }, 'color'], [{ words: [{ ...w, size: 0 }] }, 'size']]) assert.strictEqual(G.at(c).law, law); });
t('the command answers a case, says which law a bad one broke, and helps', () => {
  const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process'), f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'can-you-read-it')), 'c.json'), run = (...a) => spawnSync('node', [path.join(__dirname, 'can-you-read-it.js'), ...a], { encoding: 'utf8' });
  const good = {"words": [{"ink": "#777777", "behind": ["#ffffff"], "size": 16}]}, want = G.at(good); delete want.ok; fs.writeFileSync(f, JSON.stringify(good)); let r = run('at', f); assert.strictEqual(r.status, 0, r.stderr); assert.deepStrictEqual(JSON.parse(r.stdout), JSON.parse(JSON.stringify(want)));
  fs.writeFileSync(f, '{"words": [{"ink": "gray", "behind": [], "size": 16}]}'); r = run('at', f); assert.deepStrictEqual([r.status, r.stdout, JSON.parse(r.stderr).law], [1, '', 'color']);
  fs.writeFileSync(f, '{'); assert.strictEqual(JSON.parse(run('at', f).stderr).law, 'unreadable'); assert.strictEqual(run().status, 2); assert(run('--help').stdout.includes(G.EDGE));
});
t('it joins a page without a loader, beside others made the same way', () => { const w = {}, vm = require('vm'), page = vm.createContext({ window: w }), text = require('fs').readFileSync(require('path').join(__dirname, 'can-you-read-it.js'), 'utf8').replace(/^#!.*/, ''); vm.runInContext(text, page); vm.runInContext(text, page); assert.strictEqual(typeof w.ForestGifts['can-you-read-it'].look, typeof G.look); });
console.log(bad ? bad + ' failed' : 'can-you-read-it: all hold'); process.exit(bad ? 1 : 0);
