#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// test_eclipse.js — eclipse's battery: node test_eclipse.js
'use strict';
const assert = require('assert'), path = require('path'), fs = require('fs'), os = require('os'), cp = require('child_process');
const FILE = path.join(__dirname, 'eclipse.js'), E = require(FILE);
let n = 0; const t = (name, f) => { try { f(); n++; } catch (e) { console.log('FAIL ' + name + ': ' + e.message); process.exitCode = 1; } };
const box = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], see = (...shapes) => E.see({ shapes });
const is = (r, want) => assert.deepStrictEqual(r, Object.assign({ ok: true, hidden: [], part: [], flat: [], loose: [], whole: 0 }, want));

t('the coffee table behind the couch is hidden, and the couch behind the coffee table is not', () => { is(see(box(2, 2, 3, 3), box(0, 0, 9, 9)), { hidden: [0], whole: 1 }); is(see(box(0, 0, 9, 9), box(2, 2, 3, 3)), { part: [0], whole: 1 }); });
t('a shape exactly the size of its cover is hidden', () => is(see(box(1, 1, 4, 4), box(1, 1, 4, 4)), { hidden: [0], whole: 1 }));
t('two that cover it only together hide it, and a crack one wide between them does not', () => { is(see(box(2, 2, 6, 4), box(0, 0, 5, 9), box(5, 0, 5, 9)), { hidden: [0], whole: 2 }); is(see(box(2, 2, 6, 4), box(0, 0, 5, 9), box(6, 0, 5, 9)), { part: [0], whole: 2 }); });
t('slanted covers that meet on a slant hide it', () => is(see(box(1, 1, 6, 6), [[0, 0], [9, 0], [0, 9]], [[9, 0], [9, 9], [0, 9]]), { hidden: [0], whole: 2 }));
t('a sliver no pixel would catch still counts as seen', () => is(see([[0, 0], [7000, 1], [7000, 2]], [[1, 0], [7000, 0], [7000, 9], [1, 9]]), { part: [0], whole: 1 }));
t('a cover that only touches its edge covers nothing', () => is(see(box(0, 0, 4, 4), box(4, 0, 4, 4), box(0, 4, 4, 4), box(4, 4, 1, 1)), { whole: 4 }));
t('which way round a shape is wound makes no difference', () => { const r = (s) => s.slice().reverse(); is(see(r(box(2, 2, 3, 3)), box(0, 0, 9, 9)), { hidden: [0], whole: 1 }); is(see(box(2, 2, 3, 3), r(box(0, 0, 9, 9))), { hidden: [0], whole: 1 }); });
t('a hidden shape is not needed to hide another: its covers do it', () => is(see(box(3, 3, 1, 1), box(2, 2, 3, 3), box(0, 0, 9, 9)), { hidden: [0, 1], whole: 1 }));
t('no area, nothing to see: a line, a point, a line there and back', () => is(see([[0, 0], [4, 4], [8, 8]], [[1, 1], [1, 1], [1, 1]], [[0, 0], [4, 0], [0, 0]]), { flat: [0, 1, 2] }));
t('a point on a side, or said twice, leaves a plain shape plain', () => is(see(box(2, 2, 3, 3), [[0, 0], [5, 0], [9, 0], [9, 0], [9, 9], [0, 9]]), { hidden: [0], whole: 1 }));
t('a dart, a bow tie, a star and a square gone round twice cover nothing', () => {
  const tiny = box(4, 4, 1, 1), dart = [[0, 0], [9, 4], [0, 9], [1, 4]], bow = [[0, 0], [9, 9], [9, 0], [0, 9]], star = [[5, 0], [8, 9], [0, 3], [9, 3], [2, 9]], twice = box(0, 0, 9, 9).concat(box(0, 0, 9, 9));
  for (const s of [dart, bow, star, twice, [[0, 0], [9, 0], [9, 9], [9, 12], [9, 9], [0, 9]]]) is(see(tiny, s), { loose: [1], whole: 1 });
});
t('a loose shape is hidden when its whole outline is', () => { const bow = [[2, 2], [5, 5], [5, 2], [2, 5]]; is(see(bow, box(0, 0, 9, 9)), { hidden: [0], loose: [0], whole: 1 }); is(see(bow, box(3, 0, 9, 9)), { loose: [0], whole: 1 }); });
t('a thousand tiles hide a floor, and one tile lifted shows it', () => {
  const tiles = []; for (let r = 0; r < 32; r++) for (let c = 0; c < 32; c++) tiles.push(box(c * 7, r * 7, 7, 7));
  is(see(box(0, 0, 224, 224), ...tiles), { hidden: [0], whole: 1024 }); is(see(box(0, 0, 224, 224), ...tiles.slice(0, 500), ...tiles.slice(501)), { part: [0], whole: 1023 });
});
t('the far corners of the largest picture are still exact', () => {
  const S = E.LIMITS.span, far = 2147483647 - S, at = (s) => s.map(([x, y]) => [x + far, y + far]);
  is(see(at([[0, 0], [S, S - 1], [S, S]]), at([[0, 0], [S, 0], [S, S]]), at([[0, 0], [S, S], [0, S]])), { hidden: [0], whole: 2 });
  is(see(at([[0, 0], [S, S - 1], [S, S]]), at([[0, 0], [S, 0], [S, S - 1]]), at([[0, 0], [S, S], [0, S]])), { whole: 3 });
  assert.strictEqual(see(box(0, 0, S, 1), box(0, 0, 1, S)).ok, true); assert.strictEqual(see(box(0, 0, S + 1, 1)).law, 'span'); assert.strictEqual(see(box(0, 0, 1, S), box(1, 1, 1, S)).law, 'span');
  assert(48 * Math.pow(S / 2, 4) < Number.MAX_SAFE_INTEGER);
});
t('nothing painted, nothing hidden', () => is(see(), {}));
t('the list it was handed is not changed', () => { const c = { shapes: [box(2, 2, 3, 3), box(0, 0, 9, 9)] }, was = JSON.stringify(c); E.see(c); assert.strictEqual(JSON.stringify(c), was); });
t('each broken law by its name', () => {
  for (const c of [null, [], {}, { shapes: [], more: 1 }]) assert.strictEqual(E.see(c).law, 'shape');
  for (const s of ['x', [[[0, 0], [1, 1]]], [[[0, 0], [1, 1], [2]]], [[[0, 0], [1, 1], [2, 0.5]]], [[[0, 0], [1, 1], [2, 2147483648]]], [Array(65).fill([0, 0])], [[[0, 0], [1, 1], ['2', 0]]]]) assert.deepStrictEqual(E.see({ shapes: s }), { ok: false, law: 'shapes', at: null });
  assert(E.see({ shapes: [Array.from({ length: 64 }, (_, i) => [i, i * i])] }).ok);
});
t('a picture that would take too long is refused, never guessed at', () => {
  const s = [box(0, 0, 7400, 7400)]; for (let i = 0; i < 1800; i++) s.push(box(i * 4, 0, 2, 7400)); for (let i = 0; i < 1800; i++) s.push(box(0, i * 4, 7400, 2));
  const r = E.see({ shapes: s }); assert(r.ok ? r.part[0] === 0 : r.law === 'work', JSON.stringify(r).slice(0, 80));
  const comb = [[[0, 0], [7400, 0], [7400, 7400], [0, 7400]]]; for (let i = 0; i < 3700; i++) comb.push(box(0, i * 2, 7400, 2)); for (let k = 0; k < 8; k++) for (let i = 0; i < 3700; i++) comb.splice(1, 0, box(i * 2, 0, 1, 7400));
  assert.strictEqual(E.see({ shapes: comb }).law, 'work');
});
t('the caller\'s code never runs', () => { let ran = 0; const o = {}; Object.defineProperty(o, 'shapes', { get() { ran++; return []; }, enumerable: true }); assert(E.see(o).law === 'shape' && ran === 0); });
t('the exports are frozen and the answer is canonical', () => { assert(Object.isFrozen(E) && Object.isFrozen(E.LIMITS)); assert.strictEqual(E.canonical(see()), '{"flat":[],"hidden":[],"loose":[],"ok":true,"part":[],"whole":0}'); });
t('the command line: an answer, a refusal, a usage line', () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'eclipse-')), f = path.join(d, 'c.json'), run = (...a) => cp.spawnSync('node', [FILE, ...a], { encoding: 'utf8' });
  fs.writeFileSync(f, JSON.stringify({ shapes: [box(2, 2, 3, 3), box(0, 0, 9, 9)] })); let r = run('see', f); assert(r.status === 0 && JSON.parse(r.stdout).hidden[0] === 0 && r.stderr === '');
  fs.writeFileSync(f, '{"seed": 1}'); r = run('see', f); assert(r.status === 3 && r.stdout === '' && JSON.parse(r.stderr).law === 'shape'); fs.writeFileSync(f, 'x'); assert(JSON.parse(run('see', f).stderr).law === 'unreadable');
  assert(run().status === 2 && run('see').status === 2 && run('look', f).status === 2); r = run('--help'); assert(r.status === 0 && r.stdout.includes(E.EDGE)); fs.rmSync(d, { recursive: true });
});
t('in a browser it joins window.ForestGifts', () => { const w = {}; new Function('window', 'module', 'require', fs.readFileSync(FILE, 'utf8').replace(/^#!.*/, ''))(w, undefined, undefined); assert(w.ForestGifts.eclipse.see({ shapes: [] }).ok); });
t('the edge is the one the README prints', () => assert(fs.readFileSync(path.join(__dirname, 'README.md'), 'utf8').replace(/\s+/g, ' ').includes(E.EDGE)));
console.log(n + '/23' + (process.exitCode ? '' : ' ok'));
if (n !== 23) process.exitCode = 1;
