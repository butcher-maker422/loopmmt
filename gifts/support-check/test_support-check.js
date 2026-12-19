#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// test_support-check — the support-check gift's battery. Node's assert, child_process, fs, os, path and vm only.
'use strict';
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawnSync } = require('child_process');
const vm = require('vm');

const FILE = path.join(__dirname, 'support-check.js');
const S = require(FILE);
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); pass++; } catch (e) { fail++; process.stdout.write(`FAIL ${name}: ${e.message}\n`); } }
const clone = (v) => JSON.parse(JSON.stringify(v));
// a flat lot of side n, ground at g, band [0, 40), with the given solids (put in canonical order here)
function lot(n, g, solids, ground) {
  const G = ground || Array.from({ length: n }, () => Array(n).fill(g));
  const s = solids.slice().sort((a, b) => (a[0] * n + a[1]) - (b[0] * n + b[1]) || a[2] - b[2]);
  return { v: 1, side: n, z: [0, 40], ground: G, solids: s };
}
const ok = (L, o) => { const r = S.check(L, o); assert.strictEqual(r.ok, true, JSON.stringify(r)); return r; };
const law = (L, o) => { const r = S.check(L, o); assert.strictEqual(r.ok, false); return r.reason; };

// ---- what holds ----
t('an empty lot is supported', () => assert.deepStrictEqual(ok(lot(3, 2, [])), { ok: true, supported: true, floating: 0, runs: 0, first: null }));
t('a block on the ground holds', () => assert.strictEqual(ok(lot(3, 2, [[1, 1, 2, 3, 'a']])).supported, true));
t('a block one above the ground floats, and is named', () => {
  const r = ok(lot(3, 2, [[1, 1, 3, 4, 'a']]));
  assert.deepStrictEqual([r.supported, r.floating, r.first], [false, 1, { r: 1, c: 1, z: 3, owner: 'a' }]);
});
t('a stack holds face to face', () => assert.strictEqual(ok(lot(3, 2, [[1, 1, 2, 5, 'a'], [1, 1, 5, 9, 'b'], [1, 1, 9, 10, 'c']])).supported, true));
t('a gap in a stack: everything above it floats, the lowest named first', () => {
  const r = ok(lot(3, 2, [[1, 1, 2, 5, 'a'], [1, 1, 6, 9, 'b'], [1, 1, 9, 10, 'c']]));
  assert.deepStrictEqual([r.floating, r.first], [4, { r: 1, c: 1, z: 6, owner: 'b' }]);
});
t('a house on a pillar holds: the pillar reaches the ground, the floor reaches the pillar', () => {
  const L = lot(5, 2, [[2, 2, 2, 10, 'pillar'], [2, 1, 9, 10, 'house'], [2, 3, 9, 10, 'house'], [1, 2, 9, 10, 'house'],
    [1, 1, 9, 10, 'house'], [0, 4, 9, 10, 'house']]);
  const r = ok(L);
  assert.strictEqual(r.supported, false);                         // (0,4) touches no face of the house
  assert.deepStrictEqual([r.floating, r.first], [1, { r: 0, c: 4, z: 9, owner: 'house' }]);
  L.solids = L.solids.filter((s) => !(s[0] === 0 && s[1] === 4));
  assert.strictEqual(ok(L).supported, true);                      // (1,1) holds through (1,2) and (2,1)
  L.solids = L.solids.filter((s) => s[4] !== 'pillar');
  assert.strictEqual(ok(L).floating, 4);                          // the post cleared: the whole floor floats
});
t('a corner touch is not a load path (four neighbours, faces only)', () => {
  assert.strictEqual(ok(lot(3, 2, [[0, 0, 2, 5, 'a'], [1, 1, 4, 5, 'b']])).supported, false);
});
t('a deck bolted to a hillside holds: the hill is ground', () => {
  const G = [[2, 2, 2], [2, 2, 9], [2, 2, 2]];
  assert.strictEqual(ok(lot(3, 2, [[1, 1, 7, 8, 'deck']], G)).supported, true);   // beside the hill, below its top
  assert.strictEqual(ok(lot(3, 2, [[1, 1, 9, 10, 'deck']], G)).supported, false); // level with the top: no face
});
t('heights must overlap, not merely meet, to touch sideways', () => {
  assert.strictEqual(ok(lot(3, 2, [[1, 0, 2, 5, 'a'], [1, 1, 5, 6, 'b']])).supported, false);
  assert.strictEqual(ok(lot(3, 2, [[1, 0, 2, 6, 'a'], [1, 1, 5, 6, 'b']])).supported, true);
});
t('a beam along a row holds through every block to its one post', () => {
  const sol = [[0, 0, 2, 8, 'post']];
  for (let c = 1; c < 9; c++) sol.push([0, c, 7, 8, 'beam']);
  assert.strictEqual(ok(lot(9, 2, sol)).supported, true);
  sol.shift();
  const r = ok(lot(9, 2, sol));
  assert.deepStrictEqual([r.floating, r.first.c], [8, 1]);
});
t('a basin: a run at the band floor with no ground under it floats', () => {
  const G = [[0, 3], [3, 3]];
  assert.strictEqual(ok(lot(2, 3, [[0, 0, 0, 1, 'a']], G)).supported, true);   // beside the neighbours' ground
  const G2 = [[0, 0], [0, 0]];
  assert.strictEqual(ok(lot(2, 0, [[0, 0, 0, 1, 'a']], G2)).supported, false); // no ground anywhere
});
t('support spreads through other owners; --owner scopes what must be supported', () => {
  const L = lot(3, 2, [[1, 1, 2, 3, 'post'], [1, 1, 3, 4, 'house'], [0, 0, 7, 8, 'kite']]);
  assert.strictEqual(ok(L).supported, false);
  assert.deepStrictEqual(ok(L, { owner: 'house' }), { ok: true, supported: true, floating: 0, runs: 1, first: null });
  assert.strictEqual(ok(L, { owner: 'kite' }).floating, 1);
  assert.strictEqual(ok(L, { owner: 'nobody' }).runs, 0);
});
t('a cave roof holds through its walls; a lid on nothing floats', () => {
  const sol = [[1, 0, 2, 6, 'wall'], [1, 1, 5, 6, 'roof'], [1, 2, 2, 6, 'wall']];
  assert.strictEqual(ok(lot(3, 2, sol)).supported, true);
  assert.strictEqual(ok(lot(3, 2, [[1, 1, 5, 6, 'roof']])).supported, false);
});
t('long spirals resolve: a path that climbs, turns and comes back down', () => {
  const sol = [[0, 0, 2, 4, 'a'], [0, 1, 3, 5, 'a'], [1, 1, 4, 6, 'a'], [1, 0, 5, 7, 'a'], [2, 0, 6, 8, 'a'], [2, 1, 7, 9, 'a'], [2, 2, 8, 10, 'a']];
  assert.strictEqual(ok(lot(3, 2, sol)).supported, true);
});

// ---- refusals ----
t('lattice-bad and lattice-version', () => {
  assert.strictEqual(law(null), 'lattice-bad'); assert.strictEqual(law({}), 'lattice-bad');
  const L = lot(2, 1, []); L.extra = 1; assert.strictEqual(law(L), 'lattice-bad');
  const M = lot(2, 1, []); M.v = 2; assert.strictEqual(law(M), 'lattice-version');
});
t('side-bad, band-bad, ground-bad', () => {
  const a = lot(2, 1, []); a.side = 0; assert.strictEqual(law(a), 'side-bad');
  const b = lot(2, 1, []); b.z = [5, 5]; assert.strictEqual(law(b), 'band-bad');
  const c = lot(2, 1, []); c.ground[1][1] = 41; assert.strictEqual(law(c), 'ground-bad');
  const d = lot(2, 1, []); d.ground.pop(); assert.strictEqual(law(d), 'ground-bad');
  const e = lot(2, 1, []); e.ground[0][0] = 1.5; assert.strictEqual(law(e), 'ground-bad');
});
t('solid-bad: outside the lot, below the ground, empty, past the band, a bad owner', () => {
  for (const s of [[2, 0, 1, 2, 'a'], [0, 0, 0, 2, 'a'], [0, 0, 3, 3, 'a'], [0, 0, 1, 41, 'a'], [0, 0, 1, 2, 'ground'],
    [0, 0, 1, 2, 'A'], [0, 0, 1, 2], [0, 0, 1.5, 2, 'a']]) {
    assert.strictEqual(law(lot(2, 1, [s])), 'solid-bad', JSON.stringify(s));
  }
});
t('solids-not-canonical: out of column order, or overlapping in a column', () => {
  const L = lot(2, 1, []); L.solids = [[1, 0, 1, 2, 'a'], [0, 0, 1, 2, 'a']]; assert.strictEqual(law(L), 'solids-not-canonical');
  const M = lot(2, 1, []); M.solids = [[0, 0, 1, 4, 'a'], [0, 0, 3, 5, 'b']]; assert.strictEqual(law(M), 'solids-not-canonical');
  const N = lot(2, 1, []); N.solids = [[0, 0, 1, 4, 'a'], [0, 0, 4, 5, 'b']]; assert.strictEqual(S.check(N).ok, true);
});
t('owner-bad', () => { assert.strictEqual(law(lot(2, 1, []), { owner: 'ground' }), 'owner-bad'); assert.strictEqual(law(lot(2, 1, []), { owner: 7 }), 'owner-bad'); });
t('the caller\'s lattice is untouched; determinism', () => {
  const L = lot(3, 2, [[1, 1, 3, 4, 'a']]), s = JSON.stringify(L);
  const a = S.canonical(S.check(L)); assert.strictEqual(JSON.stringify(L), s);
  assert.strictEqual(S.canonical(S.check(clone(L))), a);
});

// ---- covenant, CLI ----
t('the module half reads no clock, randomness, network or file', () => {
  const src = fs.readFileSync(FILE, 'utf8'); const lib = src.slice(0, src.indexOf('// ---- CLI'));
  for (const w of [/\bDate\b/, /Math\.random/, /require\(/, /process\./, /setTimeout/]) assert.ok(!w.test(lib), String(w));
});
t('the printed edge is in the header and --help', () => {
  const src = fs.readFileSync(FILE, 'utf8').replace(/\n\/\/ /g, ' ');
  assert.ok(src.includes('it does NOT judge strength, span, cantilever reach, foundations or soil'));
});
t('the browser attach', () => {
  const ctx = { window: {} }; vm.createContext(ctx); vm.runInContext(fs.readFileSync(FILE, 'utf8'), ctx);
  assert.strictEqual(typeof ctx.window.ForestGifts['support-check'].check, 'function');
});
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'support-check-'));
const W = (n, v) => { const p = path.join(tmp, n); fs.writeFileSync(p, typeof v === 'string' ? v : JSON.stringify(v)); return p; };
const run = (...a) => spawnSync(process.execPath, [FILE, ...a], { encoding: 'utf8' });
t('CLI: supported exits 0, floating exits 1 with the block named', () => {
  let r = run('check', W('a.json', lot(3, 2, [[1, 1, 2, 3, 'a']]))); assert.strictEqual(r.status, 0);
  r = run('check', W('b.json', lot(3, 2, [[1, 1, 3, 4, 'a']]))); assert.strictEqual(r.status, 1);
  assert.deepStrictEqual(JSON.parse(r.stdout).first, { owner: 'a', r: 1, c: 1, z: 3 });
  r = run('check', W('c.json', lot(3, 2, [[1, 1, 3, 4, 'a'], [0, 0, 2, 3, 'b']])), '--owner', 'b'); assert.strictEqual(r.status, 0);
});
t('CLI refusals and usage', () => {
  let r = run('check', W('u.json', '{')); assert.strictEqual(r.status, 3); assert.strictEqual(JSON.parse(r.stderr).reason, 'lattice-unreadable');
  r = run('check', W('v.json', { v: 1 })); assert.strictEqual(JSON.parse(r.stderr).reason, 'lattice-bad');
  assert.strictEqual(run().status, 2); assert.strictEqual(run('check').status, 2); assert.strictEqual(run('check', 'x', '--owner').status, 2);
  assert.strictEqual(run('check', 'x', 'y').status, 2); assert.strictEqual(run('--help').status, 0);
});
t('the reader runs no caller code: a getter at any judged place fails that place\'s own law, in the same order', () => {
  let ran = 0;
  const get = (v) => ({ get() { ran++; return v; }, enumerable: true });
  const base = () => ({ v: 1, side: 2, z: [0, 4], ground: [[1, 1], [1, 1]], solids: [[0, 0, 1, 2, 'a']] });
  const at = (o, k, v) => { Object.defineProperty(o, k, get(v)); return o; };
  const why = (r) => [r.reason, r.at];
  assert.deepStrictEqual(why(S.check(at(base(), 'v', 1))), ['lattice-version', null]);
  assert.deepStrictEqual(why(S.check(at(base(), 'side', 2))), ['side-bad', null]);
  let L = base(); at(L.z, '1', 4); assert.deepStrictEqual(why(S.check(L)), ['band-bad', null]);
  assert.deepStrictEqual(why(S.check(at(base(), 'ground', [[1, 1], [1, 1]]))), ['ground-bad', null]);
  L = base(); at(L.ground, '1', [1, 1]); assert.deepStrictEqual(why(S.check(L)), ['ground-bad', [1]]);
  L = base(); at(L.ground[1], '0', 1); assert.deepStrictEqual(why(S.check(L)), ['ground-bad', [1, 0]]);
  assert.deepStrictEqual(why(S.check(at(base(), 'solids', [[0, 0, 1, 2, 'a']]))), ['solids-bad', null]);
  L = base(); at(L.solids, '0', [0, 0, 1, 2, 'a']); assert.deepStrictEqual(why(S.check(L)), ['solid-bad', 0]);
  L = base(); at(L.solids[0], '4', 'a'); assert.deepStrictEqual(why(S.check(L)), ['solid-bad', 0]);
  const hidden = base(); Object.defineProperty(hidden, 'extra', { value: 1, enumerable: false });
  assert.deepStrictEqual(why(S.check(hidden)), ['lattice-bad', null]);
  const sym = base(); sym[Symbol('s')] = 1; assert.deepStrictEqual(why(S.check(sym)), ['lattice-bad', null]);
  assert.deepStrictEqual(why(S.check(base(), at({}, 'owner', 'a'))), ['owner-bad', null]);
  const it = [0, 0, 1, 2, 'a']; it[Symbol.iterator] = function* () { ran++; yield* [1, 1, 1, 2, 'b']; };
  const r = S.check(Object.assign(base(), { solids: [it] }));
  assert.strictEqual(r.ok, true);
  const g = base(); const R = S.check(g); g.ground[0][0] = 9;
  assert.strictEqual(R.ok, true);
  assert.strictEqual(ran, 0);
  assert.strictEqual(S.check(base(), { owner: 'a' }).ok, true);
});
t('canonical serializes a plain value without running the caller\'s code, and answers null for anything else', () => {
  let ran = 0;
  assert.strictEqual(S.canonical({ get x() { ran++; return 7; } }), null);
  const a = [1]; a.map = () => ['99'];
  assert.strictEqual(S.canonical(a), '[1]');
  assert.strictEqual(S.canonical({ get x() { throw new Error('boom'); } }), null);
  assert.strictEqual(S.canonical([1, , 3]), null);
  assert.strictEqual(S.canonical({ b: [1, 'two', null, true], a: { y: 0.5 } }), '{"a":{"y":0.5},"b":[1,"two",null,true]}');
  assert.strictEqual(ran, 0);
});
t('CLI: a 100-acre lot of 4,000 runs answers through a pipe', () => {
  const n = 636, sol = [];
  for (let i = 0; i < 4000; i++) sol.push([i % n, Math.floor(i / n) * 7, 2 + (i % 3), 6 + (i % 3), 'h']);
  const L = lot(n, 2, sol);
  const want = S.canonical(S.check(L)) + '\n';
  const p = W('big.json', L);
  const r = spawnSync('bash', ['-c', `"${process.execPath}" "${FILE}" check "${p}" | cat`], { encoding: 'utf8', maxBuffer: 1 << 26 });
  assert.strictEqual(r.stdout, want);
});

// ---- Outside Read the-plat-support-check/1 (Codex, 20 Nov 2026): each finding's case, held ----
// kills: the owner checked before the lattice, so a bad lattice with a bad owner is refused as owner-bad
t('read 1 #1: every lattice law comes before the owner, so a bad lattice with a bad owner is refused for the lattice', () => {
  assert.deepStrictEqual(S.check({}, { owner: 'ground' }), { ok: false, reason: 'lattice-bad', at: null });
  const L = lot(2, 1, []); L.v = 2;
  assert.strictEqual(S.check(L, { owner: 'Bad' }).reason, 'lattice-version');
  assert.strictEqual(S.check(lot(2, 1, []), { owner: 'Bad' }).reason, 'owner-bad');
});
// kills: the closed key set compared as one joined string, so a key holding a comma passes as two keys
t('read 1 #2: a key holding a comma is not two keys, own or inherited', () => {
  assert.strictEqual(S.read({ 'ground,side': 0, solids: [], v: 1, z: [0, 3] }).reason, 'lattice-bad');
  const o = Object.create({ ground: [[0]], side: 1 });
  Object.assign(o, { 'ground,side': 0, solids: [], v: 1, z: [0, 3] });
  assert.deepStrictEqual(S.check(o), { ok: false, reason: 'lattice-bad', at: null });
});

// ---- v1.3: the root ----
const flat = (n, z) => Array.from({ length: n }, () => new Array(n).fill(z));
// kills: soil over the root taken as an end of the path; the root compared with the ground the wrong way round
t('a path ends on the root only where the ground is no higher than it: a slab on soil is held, and not by rock', () => {
  const L = lot(3, 4, [[1, 1, 4, 9, 'house']]);
  assert.strictEqual(S.check(L).supported, true);
  assert.deepStrictEqual(S.check(L, { root: flat(3, 2) }), { ok: true, supported: false, floating: 5, runs: 1, first: { r: 1, c: 1, z: 4, owner: 'house' } });
  L.ground[1][1] = 2; L.solids[0][2] = 2;
  assert.strictEqual(S.check(L, { root: flat(3, 2) }).supported, true);
  assert.strictEqual(S.check(L, { root: flat(3, 1) }).supported, false);
});
// kills: a neighbour's soil holding a run from the side
t('a run is held from the side by the root beside it, never by the soil over that root', () => {
  const L = lot(3, 2, [[1, 1, 7, 8, 'deck']]); L.ground[1][2] = 9;
  const R = flat(3, 0); R[1][2] = 8; assert.strictEqual(S.check(L, { root: R }).supported, true);
  R[1][2] = 7; assert.strictEqual(S.check(L, { root: R }).supported, false);
});
t('a root at or over the ground changes nothing, and one under the band holds nothing', () => {
  const L = lot(3, 2, [[1, 1, 2, 5, 'a'], [0, 0, 4, 5, 'b']]), was = S.check(L);
  assert.deepStrictEqual(S.check(L, { root: flat(3, 2) }), was);
  assert.deepStrictEqual(S.check(L, { root: flat(3, 50) }), was);
  assert.strictEqual(S.check(L, { root: flat(3, 0) }).supported, false);
  assert.strictEqual(S.check(L, { root: flat(3, -900) }).floating, 4);
});
// kills: a root misread as no root, so a broken one answers for the plain ground
t('a root that is not a whole number for every column is refused after the lattice and the owner', () => {
  const L = lot(3, 2, []), why = (o) => { const r = S.check(L, o); return [r.reason, r.at]; };
  for (const bad of [null, 5, [], flat(2, 1), {}]) assert.deepStrictEqual(why({ root: bad }), ['root-bad', null]);
  assert.deepStrictEqual(why({ root: [[0, 0, 0], [0, 0], [0, 0, 0]] }), ['root-bad', [1]]);
  assert.deepStrictEqual(why({ root: [[0, 0, 0], [0, 0, 1.5], [0, 0, 0]] }), ['root-bad', [1, 2]]);
  const high = flat(3, 0); high[0][0] = (1 << 20) + 1; assert.deepStrictEqual(why({ root: high }), ['root-bad', [0, 0]]);
  assert.deepStrictEqual(why({ owner: 'Bad', root: 5 }), ['owner-bad', null]);
  assert.strictEqual(S.check({}, { root: 5 }).reason, 'lattice-bad');
  let ran = 0; const o = {}; Object.defineProperty(o, 'root', { enumerable: true, get() { ran++; return flat(3, 0); } });
  assert.deepStrictEqual(why(o), ['root-bad', null]); assert.strictEqual(ran, 0);
  const g = flat(3, 2), copy = JSON.stringify(g); S.check(L, { root: g }); assert.strictEqual(JSON.stringify(g), copy);
});
t('CLI: --root reads a grid; a file that is not JSON is root-unreadable; a missing value is usage', () => {
  const L = W('rooted.json', lot(3, 4, [[1, 1, 4, 9, 'house']])), run = (...a) => spawnSync(process.execPath, [FILE, 'check', L, ...a], { encoding: 'utf8' });
  assert.strictEqual(run('--root', W('r2.json', flat(3, 2))).status, 1);
  assert.strictEqual(run('--root', W('r4.json', flat(3, 4)), '--owner', 'house').status, 0);
  const bad = path.join(tmp, 'bad-root.json'); fs.writeFileSync(bad, '{');
  const r = run('--root', bad); assert.strictEqual(r.status, 3); assert.strictEqual(JSON.parse(r.stderr).reason, 'root-unreadable');
  assert.strictEqual(run('--root').status, 2);
});

fs.rmSync(tmp, { recursive: true, force: true });
process.stdout.write(`test_support-check: ${pass} passed, ${fail} failed\n`);
process.exitCode = fail ? 1 : 0;
