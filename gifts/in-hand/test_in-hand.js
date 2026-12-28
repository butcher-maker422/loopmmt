#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// node test_in-hand.js: exit 0 all hold, 1 one doesn't
'use strict';
const assert = require('assert'), G = require('./in-hand.js'); let bad = 0; const near = (a, b, e) => assert(Math.abs(a - b) <= (e || 1e-9), a + ' is not ' + b);
const t = (s, f) => { try { f(); console.log('ok    ' + s); } catch (e) { bad++; console.log('FAIL  ' + s + '\n      ' + String(e.message).slice(0, 300)); } };

const down = (x, y, id = 1) => ({ type: 'down', id, x, y, thing: 'chair' }), move = (x, y, id = 1) => ({ type: 'move', id, x, y }), up = (x, y, id = 1) => ({ type: 'up', id, x, y }), off = { type: 'off' }, turn = (by) => ({ type: 'turn', by }), did = (...events) => G.at({ events }).did;
t('a press that doesn’t go anywhere is a click', () => { assert.deepStrictEqual(did(down(0, 0), move(3, 3), up(3, 3)), [null, null, 'tap']); });
t('a press that does is a carry, however slowly it goes', () => { assert.deepStrictEqual(did(down(0, 0), move(3, 0), move(6, 0), move(7, 0), up(7, 0)), [null, null, 'lift', 'move', 'drop']); });
t('brought back to where it was, it’s still in the hand', () => { assert.deepStrictEqual(did(down(0, 0), move(9, 0), move(0, 0), up(0, 0)), [null, 'lift', 'move', 'drop']); });
t('a lost pointer takes it home, and does nothing to one that never came up', () => { assert.deepStrictEqual(did(down(0, 0), move(9, 0), off, up(9, 0)), [null, 'lift', 'home', null]); assert.deepStrictEqual(did(down(0, 0), off, off), [null, null, null]); });
t('a second finger can’t snatch it or let it go', () => { const r = G.at({ events: [down(0, 0), move(9, 0), down(50, 50, 2), move(99, 99, 2), up(99, 99, 2)] }); assert.deepStrictEqual(r.did, [null, 'lift', null, null, null]); assert.deepStrictEqual(r.state.at, [9, 0]); assert.strictEqual(r.state.id, 1); });
t('it turns only while it’s up, and all the way round either way', () => { const r = G.at({ events: [down(0, 0), turn(1), move(9, 0), turn(-1), turn(0)] }); assert.deepStrictEqual(r.did, [null, null, 'lift', 'turn', null]); assert.strictEqual(r.state.turned, 3); });
t('a hand that shakes on the line stays in its square, and leaves it once it means to', () => { assert.strictEqual(G.settle(4, 4.6, 0.15), 4); assert.strictEqual(G.settle(4, 4.7, 0.15), 5); assert.strictEqual(G.settle(null, 4.6, 0.15), 5); assert.deepStrictEqual(G.at({ square: 10, events: [down(0, 0), move(44, 0), move(46, 0), move(44, 0), move(47, 0), move(46, 0)] }).over.slice(1).map((o) => o[0]), [4, 4, 4, 5, 5]); });
t('nothing handed in is written to', () => { const s = Object.freeze(G.step(null, down(0, 0)).state); Object.freeze(s.at); Object.freeze(s.from); assert.strictEqual(G.step(s, move(9, 9)).did, 'lift'); });
t('a case is refused by name', () => { for (const [c, law] of [[null, 'case'], [{}, 'case'], [{ events: [{ type: 'up' }] }, 'event'], [{ events: [turn(0.5)] }, 'event'], [{ events: [], square: 0 }, 'feel'], [{ events: [], slop: -1 }, 'feel'], [{ events: new Array(100001).fill(off) }, 'too-many']]) assert.strictEqual(G.at(c).law, law); });
t('the command answers a case, says which law a bad one broke, and helps', () => {
  const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process'), f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'in-hand')), 'c.json'), run = (...a) => spawnSync('node', [path.join(__dirname, 'in-hand.js'), ...a], { encoding: 'utf8' });
  const good = {"events": [{"type": "down", "id": 1, "x": 10, "y": 10, "thing": "chair"}, {"type": "move", "id": 1, "x": 80, "y": 10}, {"type": "turn", "by": 1}, {"type": "up", "id": 1, "x": 82, "y": 12}], "square": 32}, want = G.at(good); delete want.ok; fs.writeFileSync(f, JSON.stringify(good)); let r = run('at', f); assert.strictEqual(r.status, 0, r.stderr); assert.deepStrictEqual(JSON.parse(r.stdout), JSON.parse(JSON.stringify(want)));
  fs.writeFileSync(f, '{"events": [{"type": "sneeze"}]}'); r = run('at', f); assert.deepStrictEqual([r.status, r.stdout, JSON.parse(r.stderr).law], [1, '', 'event']);
  fs.writeFileSync(f, '{'); assert.strictEqual(JSON.parse(run('at', f).stderr).law, 'unreadable'); assert.strictEqual(run().status, 2); assert(run('--help').stdout.includes(G.EDGE));
});
t('it joins a page without a loader, beside others made the same way', () => { const w = {}, vm = require('vm'), page = vm.createContext({ window: w }), text = require('fs').readFileSync(require('path').join(__dirname, 'in-hand.js'), 'utf8').replace(/^#!.*/, ''); vm.runInContext(text, page); vm.runInContext(text, page); assert.strictEqual(typeof w.ForestGifts['in-hand'].step, typeof G.step); });
console.log(bad ? bad + ' failed' : 'in-hand: all hold'); process.exit(bad ? 1 : 0);
