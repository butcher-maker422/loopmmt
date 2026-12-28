#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// node test_look-from.js: exit 0 all hold, 1 one doesn't
'use strict';
const assert = require('assert'), G = require('./look-from.js'); let bad = 0; const near = (a, b, e) => assert(Math.abs(a - b) <= (e || 1e-9), a + ' is not ' + b);
const t = (s, f) => { try { f(); console.log('ok    ' + s); } catch (e) { bad++; console.log('FAIL  ' + s + '\n      ' + String(e.message).slice(0, 300)); } };

const C = G.camera({ eye: [0, 0, 10], fov: 90, near: 1, far: 100, width: 200, height: 100 }), close = (a, b) => a.forEach((x, i) => near(x, b[i], 1e-9));
t('what’s straight ahead is in the middle; right is right and up is up', () => { close(C.point([0, 0, 0]), [100, 50, 10]); assert(C.point([1, 0, 0])[0] > 100); assert(C.point([0, 1, 0])[1] < 50); close(C.point([10, 10, 0]), [150, 0, 10]); });
t('twice as far is half as big', () => near(C.point([4, 0, -10])[0] - 100, (C.point([4, 0, 0])[0] - 100) / 2, 1e-9));
t('behind you is nowhere', () => { assert.strictEqual(C.point([0, 0, 20]), null); assert.strictEqual(C.point([0, 0, 9.5]), null); assert.strictEqual(C.line([0, 0, 11], [5, 0, 30]), null); });
t('a line from behind you to in front is cut where it comes into sight', () => { const [a, b] = C.line([0, 0, 20], [0, 0, 0]); near(a[2], 1, 1e-9); near(b[2], 10, 1e-9); const [p, q] = C.line([-500, 0, 0], [500, 0, 0]); near(p[0], 0, 1e-9); near(q[0], 200, 1e-9); });
t('a line that passes a corner of the picture isn’t in it', () => assert.strictEqual(C.line([-30, 0, 0], [0, 30, 0]), null));
t('a wall you’re beside keeps its corners inside the picture', () => { const r = C.shape([[2, -1, 50], [2, -1, -50], [2, 5, -50], [2, 5, 50]]); assert(r.length >= 4); for (const [x, y, d] of r) assert(x >= -1e-6 && x <= 200 + 1e-6 && y >= -1e-6 && y <= 100 + 1e-6 && d >= 1 - 1e-6); assert(r.some((p) => Math.abs(p[0] - 200) < 1e-6)); });
t('the ground goes to the far edge and no further', () => { const r = C.shape([[-900, -2, 900], [900, -2, 900], [900, -2, -900], [-900, -2, -900]]); near(Math.max(...r.map((p) => p[2])), 100, 1e-6); assert.deepStrictEqual(C.shape([[0, 0, 40], [1, 0, 40], [0, 1, 40]]), []); });
t('turn right and what was ahead goes left; look at a thing and it’s in the middle', () => { assert(G.camera({ eye: [0, 0, 10], yaw: 0.2 }).point([0, 0, 0])[0] < 400); for (const target of [[3, 9, -4], [0, -8, 10], [-7, 1, 30]]) { const p = G.camera({ eye: [0, 0, 10], target }).point(target); near(p[0], 400, 1e-6); near(p[1], 300, 1e-6); } });
t('straight up and straight down are fine', () => { for (const pitch of [Math.PI / 2, -Math.PI / 2]) { const c = G.camera({ eye: [0, 0, 0], pitch, yaw: 1 }); near(c.point([0, 5 * Math.sign(pitch), 0])[0], 400, 1e-6); } });
t('the card’s sixteen numbers say the same thing', () => { const m = C.matrix(), p = [3, -2, -7], v = [0, 1, 2, 3].map((r) => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]), s = C.point(p); near((v[0] / v[3] + 1) * 100, s[0], 1e-9); near((1 - v[1] / v[3]) * 50, s[1], 1e-9); near(v[3], s[2], 1e-9); const z = (d) => { const q = [0, 0, 10 - d], k = [2, 3].map((r) => m[8 + r] * q[2] + m[12 + r]); return k[0] / k[1]; }; near(z(1), -1, 1e-9); near(z(100), 1, 1e-9); assert.throws(() => G.camera({ eye: [0, 0, 0] }).matrix(), /how far/); });
t('a case is refused by name', () => { const g = { eye: [0, 0, 0], yaw: 0, pitch: 0, fov: 50, near: 1, far: 9, width: 10, height: 10, asks: [] }; for (const [c, law] of [[null, 'case'], [{ ...g, eye: [1, 2] }, 'eye'], [{ ...g, pitch: 2 }, 'eye'], [{ ...g, far: 1 }, 'picture'], [{ ...g, fov: 180 }, 'picture'], [{ ...g, asks: [['ring']] }, 'ask'], [{ ...g, asks: [['shape', [[0, 0, 0]]]] }, 'ask']]) assert.strictEqual(G.at(c).law, law); });
t('the command answers a case, says which law a bad one broke, and helps', () => {
  const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process'), f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'look-from')), 'c.json'), run = (...a) => spawnSync('node', [path.join(__dirname, 'look-from.js'), ...a], { encoding: 'utf8' });
  const good = {"eye": [0, 0, 10], "yaw": 0, "pitch": 0, "fov": 90, "near": 1, "far": 100, "width": 200, "height": 100, "asks": [["point", [0, 0, 0]], ["point", [0, 0, 20]]]}, want = G.at(good); delete want.ok; fs.writeFileSync(f, JSON.stringify(good)); let r = run('at', f); assert.strictEqual(r.status, 0, r.stderr); assert.deepStrictEqual(JSON.parse(r.stdout), JSON.parse(JSON.stringify(want)));
  fs.writeFileSync(f, '{"eye": [0, 0], "asks": []}'); r = run('at', f); assert.deepStrictEqual([r.status, r.stdout, JSON.parse(r.stderr).law], [1, '', 'eye']);
  fs.writeFileSync(f, '{'); assert.strictEqual(JSON.parse(run('at', f).stderr).law, 'unreadable'); assert.strictEqual(run().status, 2); assert(run('--help').stdout.includes(G.EDGE));
});
t('it joins a page without a loader, beside others made the same way', () => { const w = {}, vm = require('vm'), page = vm.createContext({ window: w }), text = require('fs').readFileSync(require('path').join(__dirname, 'look-from.js'), 'utf8').replace(/^#!.*/, ''); vm.runInContext(text, page); vm.runInContext(text, page); assert.strictEqual(typeof w.ForestGifts['look-from'].camera, typeof G.camera); });
console.log(bad ? bad + ' failed' : 'look-from: all hold'); process.exit(bad ? 1 : 0);
