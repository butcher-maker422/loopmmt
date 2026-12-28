#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// node test_goes-over-later.js: exit 0 all hold, 1 one doesn't
'use strict';
const assert = require('assert'), G = require('./goes-over-later.js'); let bad = 0; const near = (a, b, e) => assert(Math.abs(a - b) <= (e || 1e-9), a + ' is not ' + b);
const t = (s, f) => { try { f(); console.log('ok    ' + s); } catch (e) { bad++; console.log('FAIL  ' + s + '\n      ' + String(e.message).slice(0, 300)); } };

const box = (o) => G.outbox(Object.assign({ first: 10, longest: 60, most: 100 }, o));
t('kept here, sent, and let go when they have it', () => { const b = box(); b.put('a', '1'); assert.strictEqual(b.state(), 'asking'); assert.deepStrictEqual(b.go(0), ['a']); assert.deepStrictEqual(b.owes(), ['a']); b.got(1, 'kept'); assert.deepStrictEqual([b.state(), b.owes(), b.when()], ['kept', [], null]); });
t('changed again on the way over, it’s still owed', () => { const b = box(); b.put('a', '1'); b.go(0); b.put('a', '2'); b.got(1, 'kept'); assert.deepStrictEqual([b.state(), b.owes(), b.go(1)], ['asking', ['a'], ['a']]); });
t('one load at a time', () => { const b = box(); b.put('a', '1'); b.go(0); b.put('b', '1'); assert.deepStrictEqual(b.go(5), []); assert.strictEqual(b.when(), null); b.got(6, 'kept'); assert.deepStrictEqual(b.go(6), ['b']); });
t('nobody answers: it waits, and longer each time, up to the longest', () => { const b = box(), at = []; b.put('a', '1'); let now = 0; for (let i = 0; i < 6; i++) { assert.deepStrictEqual(b.go(now - 1 < 0 ? 0 : now), ['a']); b.got(now, 'away'); at.push(b.when() - now); assert.deepStrictEqual(b.go(b.when() - 1), []); now = b.when(); } assert.deepStrictEqual(at, [10, 20, 40, 60, 60, 60]); });
t('one good answer and it’s quick again', () => { const b = box(); b.put('a', '1'); b.go(0); b.got(0, 'away'); b.go(10); b.got(10, 'away'); b.go(30); b.got(30, 'kept'); b.put('b', '1'); assert.deepStrictEqual(b.go(30), ['b']); b.got(30, 'away'); assert.strictEqual(b.when(), 40); });
t('no room over there is a long wait, and nothing’s lost', () => { const b = box(); b.put('a', '1'); b.go(0); b.got(5, 'stuck'); assert.deepStrictEqual([b.state(), b.when(), b.owes()], ['stuck', 65, ['a']]); });
t('a load has a size, and something too big for one goes by itself', () => { const b = box(); b.put('huge', '1', 500); b.put('b', '1', 60); b.put('c', '1', 40); b.put('d', '1', 1); assert.deepStrictEqual(b.go(0), ['huge']); b.got(0, 'kept'); assert.deepStrictEqual(b.go(0), ['b', 'c']); b.got(0, 'kept'); assert.deepStrictEqual(b.go(0), ['d']); });
t('nobody there at all: it stops, and still says what’s only here', () => { const b = box(); b.put('a', '1'); b.go(0); b.got(0, 'none'); b.put('b', '1'); assert.deepStrictEqual([b.go(1e9), b.state(), b.owes(), b.when()], [[], 'none', ['a', 'b'], null]); });
t('dropped, it isn’t owed', () => { const b = box(); b.put('a', '1'); b.drop('a'); assert.deepStrictEqual([b.state(), b.go(0)], ['kept', []]); b.put('a', '1'); b.go(0); b.drop('a'); b.got(0, 'kept'); assert.strictEqual(b.state(), 'kept'); });
t('an answer to nothing changes nothing', () => { const b = box(); b.got(0, 'none'); assert.strictEqual(b.state(), 'kept'); });
t('a case is refused by name', () => { const g = { first: 1, longest: 2, most: 3, does: [] }; for (const [c, law] of [[null, 'case'], [{ ...g, does: 1 }, 'case'], [{ ...g, longest: 0.5 }, 'waits'], [{ ...g, most: -1 }, 'waits'], [{ ...g, does: [['fly']] }, 'step'], [{ ...g, does: [['got', 0, 'maybe']] }, 'step'], [{ ...g, does: [['put', 'a', 'b', -1]] }, 'step']]) assert.strictEqual(G.at(c).law, law); });
t('the command answers a case, says which law a bad one broke, and helps', () => {
  const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process'), f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'goes-over-later')), 'c.json'), run = (...a) => spawnSync('node', [path.join(__dirname, 'goes-over-later.js'), ...a], { encoding: 'utf8' });
  const good = {"first": 1000, "longest": 8000, "most": 100, "does": [["put", "note", "v1", 10], ["go", 0], ["got", 5, "kept"]]}, want = G.at(good); delete want.ok; fs.writeFileSync(f, JSON.stringify(good)); let r = run('at', f); assert.strictEqual(r.status, 0, r.stderr); assert.deepStrictEqual(JSON.parse(r.stdout), JSON.parse(JSON.stringify(want)));
  fs.writeFileSync(f, '{"first": 0, "longest": 1, "most": 1, "does": []}'); r = run('at', f); assert.deepStrictEqual([r.status, r.stdout, JSON.parse(r.stderr).law], [1, '', 'waits']);
  fs.writeFileSync(f, '{'); assert.strictEqual(JSON.parse(run('at', f).stderr).law, 'unreadable'); assert.strictEqual(run().status, 2); assert(run('--help').stdout.includes(G.EDGE));
});
t('it joins a page without a loader, beside others made the same way', () => { const w = {}, vm = require('vm'), page = vm.createContext({ window: w }), text = require('fs').readFileSync(require('path').join(__dirname, 'goes-over-later.js'), 'utf8').replace(/^#!.*/, ''); vm.runInContext(text, page); vm.runInContext(text, page); assert.strictEqual(typeof w.ForestGifts['goes-over-later'].outbox, typeof G.outbox); });
console.log(bad ? bad + ' failed' : 'goes-over-later: all hold'); process.exit(bad ? 1 : 0);
