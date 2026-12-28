#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// node test_still-says.js: exit 0 all hold, 1 one doesn't
'use strict';
const assert = require('assert'), G = require('./still-says.js'); let bad = 0; const near = (a, b, e) => assert(Math.abs(a - b) <= (e || 1e-9), a + ' is not ' + b);
const t = (s, f) => { try { f(); console.log('ok    ' + s); } catch (e) { bad++; console.log('FAIL  ' + s + '\n      ' + String(e.message).slice(0, 300)); } };

const one = (page, text) => G.check(page, { r: text })[0];
t('a quote that’s still there is there', () => { assert.strictEqual(one('"Pipes are 15 inches" [r]', 'All pipes are 15 inches.').is, 'there'); });
t('one that changed is gone, and says how much of it stands', () => { const q = one('"Pipes are 15 inches across" [r]', 'Pipes are 18 inches across.'); assert.deepStrictEqual([q.is, q.words, q.of], ['gone', 2, 5]); });
t('15 isn’t found inside 150', () => { assert.strictEqual(one('"no more than 15" [r]', 'no more than 150').is, 'gone'); assert.strictEqual(one('"15 or more" [r]', '115 or more; 15 or more').is, 'there'); });
t('line breaks, stars and curly quotes change nothing', () => { assert.strictEqual(one('“don’t **run**” [r]', "Don't\n > run").is, 'there'); });
t('three dots leave something out, and the pieces keep their order', () => { assert.strictEqual(one('"doors open … at nine" [r]', 'Doors open, most days, at nine.').is, 'there'); assert.strictEqual(one('"at nine ... doors open" [r]', 'Doors open, most days, at nine.').is, 'gone'); });
t('a source nobody handed in is named', () => { assert.strictEqual(G.check('"a" [b]', {})[0].is, 'no source'); assert.strictEqual(G.check('"a" [toString]', {})[0].is, 'no source'); });
t('a link isn’t a source, and words in quotes alone aren’t asked about', () => { assert.deepStrictEqual(G.quotes('"see" [here](http://a.example) and "nothing"'), []); });
t('it says which line', () => { assert.strictEqual(G.quotes('one\ntwo "three" [r]')[0].line, 2); });
t('a case is refused by name', () => { for (const [c, law] of [[null, 'case'], [{}, 'page'], [{ page: '' }, 'sources'], [{ page: '', sources: { a: 1 } }, 'sources'], [{ page: '', sources: { a: 'x'.repeat(5000001) } }, 'too-long']]) assert.strictEqual(G.at(c).law, law); });
t('the command answers a case, says which law a bad one broke, and helps', () => {
  const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process'), f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'still-says')), 'c.json'), run = (...a) => spawnSync('node', [path.join(__dirname, 'still-says.js'), ...a], { encoding: 'utf8' });
  const good = {"page": "\"Pipes are 15 inches\" [rules].", "sources": {"rules": "Pipes are 18 inches."}}, want = G.at(good); delete want.ok; fs.writeFileSync(f, JSON.stringify(good)); let r = run('at', f); assert.strictEqual(r.status, 0, r.stderr); assert.deepStrictEqual(JSON.parse(r.stdout), JSON.parse(JSON.stringify(want)));
  fs.writeFileSync(f, '{"page": 4, "sources": {}}'); r = run('at', f); assert.deepStrictEqual([r.status, r.stdout, JSON.parse(r.stderr).law], [1, '', 'page']);
  fs.writeFileSync(f, '{'); assert.strictEqual(JSON.parse(run('at', f).stderr).law, 'unreadable'); assert.strictEqual(run().status, 2); assert(run('--help').stdout.includes(G.EDGE));
});
t('it joins a page without a loader, beside others made the same way', () => { const w = {}, vm = require('vm'), page = vm.createContext({ window: w }), text = require('fs').readFileSync(require('path').join(__dirname, 'still-says.js'), 'utf8').replace(/^#!.*/, ''); vm.runInContext(text, page); vm.runInContext(text, page); assert.strictEqual(typeof w.ForestGifts['still-says'].quotes, typeof G.quotes); });
console.log(bad ? bad + ' failed' : 'still-says: all hold'); process.exit(bad ? 1 : 0);
