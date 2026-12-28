#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// node test_address-line.js: exit 0 all hold, 1 one doesn't
'use strict';
const assert = require('assert'), G = require('./address-line.js'); let bad = 0; const near = (a, b, e) => assert(Math.abs(a - b) <= (e || 1e-9), a + ' is not ' + b);
const t = (s, f) => { try { f(); console.log('ok    ' + s); } catch (e) { bad++; console.log('FAIL  ' + s + '\n      ' + String(e.message).slice(0, 300)); } };

t('a comma inside a name isn’t the end of it', () => { assert.deepStrictEqual(G.envelope('"Lee, Ann" <ann@b.example>, bo@c.example; cy@d.example'), { to: ['ann@b.example', 'bo@c.example', 'cy@d.example'], bad: [] }); });
t('somebody dressed up as somebody else is read as who they are', () => { assert.strictEqual(G.senderOf('"<boss@ally.example>" <x@evil.example>'), 'x@evil.example'); assert.strictEqual(G.senderOf('boss@ally.example <x@evil.example>'), 'x@evil.example'); assert.strictEqual(G.senderOf('"x"boss@ally.example'), ''); });
t('a line that names two people is from neither', () => { assert.strictEqual(G.senderOf('a@b.example, c@d.example'), ''); assert.strictEqual(G.senderOf('Ann@B.Example'), 'ann@b.example'); });
t('a quote mark written inside a name doesn’t end it', () => { assert.strictEqual(G.addressOf('"Ann \\"Ace\\" Lee <no@x.example>" <ann@b.example>'), 'ann@b.example'); assert.strictEqual(G.addressOf('"a\\"" <x@y.example>'), 'x@y.example'); });
t('comments are skipped, one inside another too', () => { assert.strictEqual(G.addressOf('ann@b.example (home (not <work@b.example>))'), 'ann@b.example'); assert.strictEqual(G.addressOf('ann@b.example (still open \\)'), null); });
t('half of anything is nobody', () => { for (const s of ['<ann@b.example', 'ann@b.example>', '"Ann <ann@b.example>', 'Ann <"ann@b.example">', '<"x"ann@b.example>', '<a@b.example> <c@d.example>', '<a@b.example> c', 'ann', '@b.example', 'a@b@c.example', '']) assert.strictEqual(G.addressOf(s), null, s); });
t('nobody can put a second command in an address', () => { assert.strictEqual(G.addressOf('<a@b.example\r\nRCPT TO:<c@d.example>'), null); assert.strictEqual(G.addressOf('<a b@c.example>'), null); });
t('the same person asked twice gets it once, and what had no address is handed back', () => { assert.deepStrictEqual(G.envelope('a@b.example, nobody', 'a@b.example'), { to: ['a@b.example'], bad: ['nobody'] }); });
t('a case is refused by name', () => { for (const [c, law] of [[null, 'case'], [{}, 'case'], [{ lines: 'a' }, 'case'], [{ lines: [1] }, 'line'], [{ lines: ['x'.repeat(1000001)] }, 'too-long']]) assert.strictEqual(G.at(c).law, law); });
t('the command answers a case, says which law a bad one broke, and helps', () => {
  const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process'), f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'address-line')), 'c.json'), run = (...a) => spawnSync('node', [path.join(__dirname, 'address-line.js'), ...a], { encoding: 'utf8' });
  const good = {"lines": ["\"Lee, Ann\" <ann@b.example>, bo@c.example"]}, want = G.at(good); delete want.ok; fs.writeFileSync(f, JSON.stringify(good)); let r = run('at', f); assert.strictEqual(r.status, 0, r.stderr); assert.deepStrictEqual(JSON.parse(r.stdout), JSON.parse(JSON.stringify(want)));
  fs.writeFileSync(f, '{"lines": [4]}'); r = run('at', f); assert.deepStrictEqual([r.status, r.stdout, JSON.parse(r.stderr).law], [1, '', 'line']);
  fs.writeFileSync(f, '{'); assert.strictEqual(JSON.parse(run('at', f).stderr).law, 'unreadable'); assert.strictEqual(run().status, 2); assert(run('--help').stdout.includes(G.EDGE));
});
t('it joins a page without a loader', () => { const w = {}; require('vm').runInNewContext(require('fs').readFileSync(require('path').join(__dirname, 'address-line.js'), 'utf8').replace(/^#!.*/, ''), { window: w }); assert.strictEqual(typeof w.ForestGifts['address-line'].splitList, typeof G.splitList); });
console.log(bad ? bad + ' failed' : 'address-line: all hold'); process.exit(bad ? 1 : 0);
