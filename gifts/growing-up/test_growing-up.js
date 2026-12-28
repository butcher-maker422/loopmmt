#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// node test_growing-up.js: exit 0 all hold, 1 one doesn't
'use strict';
const assert = require('assert'), G = require('./growing-up.js'); let bad = 0; const near = (a, b, e) => assert(Math.abs(a - b) <= (e || 1e-9), a + ' is not ' + b);
const t = (s, f) => { try { f(); console.log('ok    ' + s); } catch (e) { bad++; console.log('FAIL  ' + s + '\n      ' + String(e.message).slice(0, 300)); } };

const J = ['eats', 'walks'], h = (eats, walks) => ({ eats, walks }), S = [{ id: 'nest', holds: h('parent', 'parent'), ends: { days: [10, 14] } }, { id: 'ground', holds: h('shared', 'self'), ends: { sign: 'flies', waits: 20 } }, { id: 'young', holds: h('self', 'self'), ends: { days: [5, 5] } }, { id: 'grown', holds: h('self', 'self') }], w = (...a) => { const r = G.where(S, ...a); return [r.stage.id, r.into, r.left, r.state]; };
t('it’s in the first stage till its days are up', () => { assert.deepStrictEqual(w(3), ['nest', 3, 9, 'growing']); assert.deepStrictEqual(w(12), ['ground', 0, null, 'waiting']); });
t('a slow one and a quick one', () => { assert.strictEqual(w(11, {}, 0)[0], 'ground'); assert.strictEqual(w(11, {}, 1)[0], 'nest'); });
t('it waits for its sign, and goes on from the day it came', () => { assert.deepStrictEqual(w(20, { ground: 25 }), ['ground', 8, null, 'waiting']); assert.deepStrictEqual(w(27, { ground: 25 }), ['young', 2, 3, 'growing']); assert.deepStrictEqual(w(31, { ground: 25 }), ['grown', 1, null, 'grown']); });
t('one that waits too long is lost, even if the sign comes after', () => { assert.strictEqual(w(33)[3], 'lost'); assert.strictEqual(w(40, { ground: 39 })[3], 'lost'); assert.strictEqual(w(32)[3], 'waiting'); });
t('a shared job is half its own', () => { assert.deepStrictEqual(S.map((s) => G.own(J, s)), [0, 1.5, 2, 2]); });
t('how long somebody’s needed', () => { assert.strictEqual(G.help(S, 'parent'), 12); assert.strictEqual(G.help(S, 'shared'), 0); assert.strictEqual(G.help(S.slice(1), 'shared'), null); assert.strictEqual(G.help(S, 'nobody'), 0); });
t('a job once taken over isn’t handed back', () => { assert.strictEqual(G.faults(J, [{ id: 'a', holds: h('self', 'x'), ends: { days: [1, 1] } }, { id: 'b', holds: h('x', 'x') }]), 'handed-back'); assert.strictEqual(G.faults(J, S), null); });
t('a list of stages that can’t be is refused by name', () => { const last = { id: 'z', holds: h('self', 'self') }; for (const [jobs, stages, law] of [[[], [last], 'jobs'], [J, [], 'stages'], [J, [last, last], 'stages'], [J, [{ id: 'a', holds: { eats: 'x' } }], 'nobody-has-it'], [J, [{ ...last, ends: { days: [1, 1] } }], 'ends'], [J, [{ id: 'a', holds: h('x', 'x') }, last], 'ends'], [J, [{ id: 'a', holds: h('x', 'x'), ends: { days: [2, 1] } }, last], 'ends']]) assert.strictEqual(G.faults(jobs, stages), law); });
t('a case is refused by name', () => { const g = { jobs: J, stages: S, day: 1 }; for (const [c, law] of [[null, 'case'], [{ ...g, day: -1 }, 'day'], [{ ...g, signs: { a: 'x' } }, 'signs'], [{ ...g, roll: 2 }, 'roll']]) assert.strictEqual(G.at(c).law, law); assert.deepStrictEqual(G.at(g).others, { parent: J }); });
t('the command answers a case, says which law a bad one broke, and helps', () => {
  const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process'), f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'growing-up')), 'c.json'), run = (...a) => spawnSync('node', [path.join(__dirname, 'growing-up.js'), ...a], { encoding: 'utf8' });
  const good = {"jobs": ["eats", "walks"], "stages": [{"id": "nest", "holds": {"eats": "parent", "walks": "parent"}, "ends": {"days": [10, 14]}}, {"id": "ground", "holds": {"eats": "shared", "walks": "self"}, "ends": {"sign": "flies", "waits": 20}}, {"id": "grown", "holds": {"eats": "self", "walks": "self"}}], "day": 15, "signs": {}}, want = G.at(good); delete want.ok; fs.writeFileSync(f, JSON.stringify(good)); let r = run('at', f); assert.strictEqual(r.status, 0, r.stderr); assert.deepStrictEqual(JSON.parse(r.stdout), JSON.parse(JSON.stringify(want)));
  fs.writeFileSync(f, '{"jobs": ["eats"], "stages": [{"id": "a", "holds": {"eats": "self"}, "ends": {"days": [1, 1]}}, {"id": "b", "holds": {"eats": "parent"}}], "day": 0}'); r = run('at', f); assert.deepStrictEqual([r.status, r.stdout, JSON.parse(r.stderr).law], [1, '', 'handed-back']);
  fs.writeFileSync(f, '{'); assert.strictEqual(JSON.parse(run('at', f).stderr).law, 'unreadable'); assert.strictEqual(run().status, 2); assert(run('--help').stdout.includes(G.EDGE));
});
t('it joins a page without a loader', () => { const w = {}; require('vm').runInNewContext(require('fs').readFileSync(require('path').join(__dirname, 'growing-up.js'), 'utf8').replace(/^#!.*/, ''), { window: w }); assert.strictEqual(typeof w.ForestGifts['growing-up'].faults, typeof G.faults); });
console.log(bad ? bad + ' failed' : 'growing-up: all hold'); process.exit(bad ? 1 : 0);
