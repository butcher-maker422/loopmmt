#!/usr/bin/env node
/* test_seed-terrain.js — the seed-terrain gift's battery. Every pinned number came from the oracle side
   (Python's hashlib.blake2b, and an independent Python oracle over the reference generator), never from this gift.
   Run: node test_seed-terrain.js   (exit 0 all pass, 1 any fail) */
'use strict';
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const vm = require('vm');
const { spawnSync } = require('child_process');
const T = require('./seed-terrain.js');

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); passed++; } catch (e) { failed++; process.stdout.write('FAIL ' + name + '\n  ' + e.message + '\n'); }
}
const GIFT = path.join(__dirname, 'seed-terrain.js');
const cli = (args, input) => spawnSync('node', [GIFT].concat(args), { input, encoding: 'utf8', maxBuffer: 1 << 26 });

// --- the hash: hashlib.blake2b(s, digest_size=4), big-endian ---
const B2 = { '': 309448485, abc: 1670406728, '(1, 0, 3, -1)': 2124476610 };
for (const [s, v] of Object.entries(B2)) test(`blake2b32(${JSON.stringify(s)}) == hashlib`, () => assert.strictEqual(T.blake2b32(s), v));
const LONG = { 127: 497773421, 128: 2965791715, 129: 1504737584, 256: 1997805103 };
for (const [n, v] of Object.entries(LONG)) test(`blake2b32 across the 128-byte block edge (${n} bytes)`, () => assert.strictEqual(T.blake2b32('x'.repeat(Number(n))), v));
test('pyRepr matches Python tuple repr (ints, negatives, quoted strings)', () => {
  assert.strictEqual(T.pyRepr([7, 'd', 2, -3, 0]), "(7, 'd', 2, -3, 0)");
  assert.strictEqual(T.pyRepr([1]), '(1,)');
  assert.strictEqual(T.pyRepr([]), '()');
  for (const bad of [["a'b"], ['a\\b'], ['x\ny'], [1.5], [2 ** 53]]) assert.throws(() => T.pyRepr(bad), TypeError);
});

// --- the field, pinned from the oracle (stage A where the reference reaches, stage B elsewhere) ---
const PINS = [[3, 'large', 5, 7, 445], [10, 'large', -40, -23, 290], [10, 'large', -1, -1, 618],
  [1, 'small', 0, 0, -241], [4, 'huge', -1000, 777, 9], [-42, 'medium', 3, -9, -181]];
for (const [seed, size, x, y, v] of PINS) {
  test(`heightAt(${seed}, ${size}, ${x}, ${y}) == the oracle`, () => assert.strictEqual(T.heightAt(T.field({ seed, size }).field, x, y), v));
}
test('the sea is a translation: 6 notches lower every height by 384', () => {
  assert.strictEqual(T.heightAt(T.field({ seed: 7, size: 'large', sea: 6 }).field, 10, 10), -721);
  assert.strictEqual(T.heightAt(T.field({ seed: 7, size: 'large' }).field, 10, 10), -337);
});
test('heights: rows are y, columns are x', () => {
  const F = T.field({ seed: 5, size: 'medium' }).field, g = T.heights({ seed: 5, size: 'medium' }, { x0: -3, y0: 4, side: 5 }).heights;
  for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) assert.strictEqual(g[r][c], T.heightAt(F, -3 + c, 4 + r));
});
test('two lots share their edge: the east lot\'s column 0 is the west lot\'s column 32 (one field, no seams)', () => {
  const west = T.heights({ seed: 12, size: 'large' }, { x0: 1000, y0: 640, side: 33 }).heights;
  const east = T.heights({ seed: 12, size: 'large' }, { x0: 1032, y0: 640, side: 33 }).heights;
  for (let r = 0; r < 33; r++) assert.strictEqual(west[r][32], east[r][0]);
});
test('deterministic, and no state leaks between calls', () => {
  const a = JSON.stringify(T.heights({ seed: 9, size: 'huge' }, { x0: 0, y0: 0, side: 9 }));
  T.heights({ seed: 10, size: 'small', sea: 3 }, { x0: -9, y0: 9, side: 4 });
  assert.strictEqual(JSON.stringify(T.heights({ seed: 9, size: 'huge' }, { x0: 0, y0: 0, side: 9 })), a);
});
test('the caller\'s spec and window are never mutated', () => {
  const spec = { seed: 1, size: 'large' }, w = { x0: 0, y0: 0, side: 3, units: 10 };
  const before = JSON.stringify([spec, w]);
  T.genesis(spec, w);
  assert.strictEqual(JSON.stringify([spec, w]), before);
});

// --- zoom: m blocks per field cell, bilinear between corners, floored ---
test('zoom 8 heights == the oracle (blend across a corner row, negative y)', () => {
  assert.deepStrictEqual(T.heights({ seed: 8, size: 'medium', zoom: 8 }, { x0: 3, y0: -5, side: 3 }).heights,
    [[8, 6, 3], [-1, -4, -6], [-11, -13, -16]]);
});
test('zoom 16 at negative origins == the oracle', () => {
  assert.deepStrictEqual(T.heights({ seed: 17, size: 'huge', zoom: 16 }, { x0: -70, y0: -33, side: 2 }).heights,
    [[307, 307], [307, 308]]);
});
test('a zoomed block on the corner grid is the field\'s cell height exactly (T8)', () => {
  const F = T.field({ seed: 21, size: 'medium' }).field, Z = T.field({ seed: 21, size: 'medium', zoom: 8 }).field;
  for (const [cx, cy] of [[0, 0], [-3, 7], [50, -50]]) assert.strictEqual(T.sampleAt(Z, 8 * cx, 8 * cy), T.heightAt(F, cx, cy));
});
test('zoom 1 is the field itself', () => {
  assert.deepStrictEqual(T.heights({ seed: 4, size: 'huge', zoom: 1 }, { x0: -2, y0: 2, side: 4 }),
    T.heights({ seed: 4, size: 'huge' }, { x0: -2, y0: 2, side: 4 }));
});
test('zoomed lots still share their edge with a neighbour', () => {
  const s = { seed: 12, size: 'medium', zoom: 8 };
  const west = T.heights(s, { x0: 1000, y0: 640, side: 33 }).heights, east = T.heights(s, { x0: 1032, y0: 640, side: 33 }).heights;
  for (let r = 0; r < 33; r++) assert.strictEqual(west[r][32], east[r][0]);
});

// --- quantize and genesis ---
test('ground floors toward minus infinity (a height of -1 is step -1, never 0)', () => {
  assert.deepStrictEqual(T.quantize([[-1, 0, 191, 192, -192, -193]], 192), [[-1, 0, 0, 1, -1, -2]]);
});
test('genesis wraps the ground as the lattice gift\'s create spec (default margins 4 below, 16 above)', () => {
  const g = T.genesis({ seed: 8, size: 'large' }, { x0: 0, y0: 0, side: 32, units: 192 }).genesis;
  const flat = [].concat(...g.ground);
  assert.strictEqual(g.side, 32);
  assert.strictEqual(g.zMin, Math.min(...flat) - 4);
  assert.strictEqual(g.zMax, Math.max(...flat) + 16);
});
test('genesis is accepted by the lattice gift, ground byte for byte', () => {
  const L = require('../lattice/lattice.js');
  const g = T.genesis({ seed: 8, size: 'large' }, { x0: 0, y0: 0, side: 32, units: 192 }).genesis;
  const lat = L.create(g);
  assert.ok(lat.ok, JSON.stringify(lat));
  assert.strictEqual(JSON.stringify(lat.lattice.ground), JSON.stringify(g.ground));
});

// --- refusals by name, in the contract's order ---
const BAD = [
  ['seed-not-int', () => T.heights({ seed: 1.5, size: 'large' }, { x0: 0, y0: 0, side: 1 })],
  ['seed-not-int', () => T.heights({ seed: 2 ** 53, size: 'large' }, { x0: 0, y0: 0, side: 1 })],
  ['size-unknown', () => T.heights({ seed: 1, size: 'tiny' }, { x0: 0, y0: 0, side: 1 })],
  ['region-out-of-range', () => T.heights({ seed: 1, size: 'large', region: 0 }, { x0: 0, y0: 0, side: 1 })],
  ['sea-out-of-range', () => T.heights({ seed: 1, size: 'large', sea: -3 }, { x0: 0, y0: 0, side: 1 })],
  ['zoom-out-of-range', () => T.heights({ seed: 1, size: 'large', zoom: 0 }, { x0: 0, y0: 0, side: 1 })],
  ['zoom-out-of-range', () => T.heights({ seed: 1, size: 'large', zoom: 257 }, { x0: 0, y0: 0, side: 1 })],
  ['side-out-of-range', () => T.heights({ seed: 1, size: 'large' }, { x0: 0, y0: 0, side: 4097 })],
  ['origin-not-int', () => T.heights({ seed: 1, size: 'large' }, { x0: 0.5, y0: 0, side: 1 })],
  ['origin-out-of-range', () => T.heights({ seed: 1, size: 'large' }, { x0: 2 ** 30, y0: 0, side: 1 })],
  ['units-not-positive-int', () => T.ground({ seed: 1, size: 'large' }, { x0: 0, y0: 0, side: 1, units: 0 })],
  ['band-margin-not-natural', () => T.genesis({ seed: 1, size: 'large' }, { x0: 0, y0: 0, side: 1, units: 1, above: -1 })],
  ['z-band-empty', () => T.genesis({ seed: 1, size: 'large' }, { x0: 0, y0: 0, side: 1, units: 192, below: 0, above: 0 })],
  ['z-beyond-limit', () => T.genesis({ seed: 1, size: 'large' }, { x0: 0, y0: 0, side: 1, units: 1, below: 2 ** 21 })],
  ['units-not-positive-int', () => T.ground({ seed: 1, size: 'tiny' }, { x0: 0, y0: 0, side: 1, units: 0 })],
];
for (const [why, fn] of BAD) test(`refuses ${why}`, () => { const r = fn(); assert.strictEqual(r.ok, false); assert.strictEqual(r.reason, why); });
test('the largest window inside the bound is accepted (the bound is not off by one)', () => {
  assert.ok(T.heights({ seed: 1, size: 'large' }, { x0: 2 ** 30 - 2, y0: -(2 ** 30), side: 2 }).ok);
});

// --- the CLI ---
test('CLI: a 100-acre genesis (> 64 KiB) arrives whole through a pipe', () => {
  const p = cli(['genesis', '--seed', '13', '--size', 'large', '--x0', '0', '--y0', '0', '--side', '636', '--units', '192']);
  assert.strictEqual(p.status, 0, p.stderr);
  assert.ok(p.stdout.length > 65536, 'only ' + p.stdout.length + ' bytes');
  const g = JSON.parse(p.stdout);
  assert.strictEqual(g.ground.length, 636);
  assert.strictEqual(g.ground[635].length, 636);
});
test('CLI: a refusal exits 3 with the reason as JSON on stderr', () => {
  const p = cli(['heights', '--seed', '1', '--size', 'tiny', '--x0', '0', '--y0', '0', '--side', '2']);
  assert.strictEqual(p.status, 3);
  assert.strictEqual(JSON.parse(p.stderr).reason, 'size-unknown');
});
test('CLI: --hash prints the sha256 of exactly what would print', () => {
  const args = ['ground', '--seed', '4', '--size', 'huge', '--x0', '-5', '--y0', '5', '--side', '7', '--units', '64'];
  const text = cli(args).stdout.replace(/\n$/, '');
  const hash = cli(args.concat(['--hash'])).stdout.trim();
  assert.strictEqual(hash, require('crypto').createHash('sha256').update(text).digest('hex'));
});
test('CLI: --zoom reaches the module', () => {
  const p = cli(['heights', '--seed', '8', '--size', 'medium', '--zoom', '8', '--x0', '3', '--y0', '-5', '--side', '3']);
  assert.strictEqual(p.stdout.trim(), '[[8,6,3],[-1,-4,-6],[-11,-13,-16]]');
});
test('CLI: at prints one height', () => {
  assert.strictEqual(cli(['at', '--seed', '3', '--size', 'large', '--x', '5', '--y', '7']).stdout.trim(), '445');
});

// --- the covenant ---
const SRC = fs.readFileSync(GIFT, 'utf8');
test('the module half reads no clock, no randomness, no file, no require', () => {
  const lib = SRC.slice(SRC.indexOf("'use strict';"), SRC.indexOf('const HELP'));
  for (const bad of ['Date', 'Math.random', 'require(', 'process.', 'fs.']) assert.ok(!lib.includes(bad), bad);
});
test('the printed edge is in the shipped file', () => {
  assert.ok(SRC.includes('EDGE: seed-terrain draws a lot\'s ground heights from a seed on the shared'));
  assert.ok(SRC.includes('it does NOT route water, draw lakes, bedrock, cliffs or'));
});
test('browser: attaches to window.ForestGifts[\'seed-terrain\'] with no module system', () => {
  const sandbox = { window: {} };
  vm.runInNewContext(SRC.replace(/^#!.*\n/, ''), sandbox);
  assert.strictEqual(typeof sandbox.window.ForestGifts['seed-terrain'].heights, 'function');
});

process.stdout.write(`seed-terrain battery: ${passed} passed, ${failed} failed\n`);
process.exitCode = failed ? 1 : 0;
