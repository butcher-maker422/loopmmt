#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// test_look-light.js — look-light's battery: each test's name is the behaviour it claims.
'use strict';
const assert = require('assert'), path = require('path'), cp = require('child_process'), fs = require('fs'), os = require('os');
const L = require(path.join(__dirname, 'look-light.js'));
let n = 0, bad = 0;
function t(name, fn) { n++; try { fn(); } catch (e) { bad++; console.log('FAIL ' + name + ' — ' + e.message); } }

const HEAD = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="16" height="16" shape-rendering="crispEdges">';
const pic = (polys) => HEAD + '\n<g data-cell="0,0">\n' + polys.map(([pts, f]) => '<polygon points="' + pts + '" fill="#' + f + '"/>').join('\n') + '\n</g>\n</svg>\n';
const TOP = '0,0 8,4 0,8 -8,4', LEFT = '-8,4 0,8 0,16 -8,12', RIGHT = '8,4 0,8 0,16 8,12', TALL = '-8,4 0,8 0,32 -8,28';
const fills = (r) => [...r.svg.matchAll(/fill="#([0-9a-f]{6})"/g)].map((m) => m[1]);
const lit = (polys, turn, sun) => { const r = L.light(pic(polys), { turn, sun }); assert.ok(r.ok, r.reason); return fills(r); };

t('a top under a sun straight overhead keeps its colour', () => assert.deepStrictEqual(lit([[TOP, 'c8c8c8']], 0, [9000, 0]), ['c8c8c8']));
t('a top at deep night is dark and cool (sky 30%, red x0.70, green x0.85)', () => assert.deepStrictEqual(lit([[TOP, 'c8c8c8']], 0, [-3000, 0]), ['2a333c']));
t('a face turned away from the sun gets sky light only (65% by day)', () => assert.deepStrictEqual(lit([[RIGHT, 'c8c8c8']], 0, [4500, 27000]), ['828282']));
t('a face looking at a 45-degree sun gets sky plus cos 45 of the rest', () => assert.deepStrictEqual(lit([[RIGHT, 'c8c8c8']], 3, [4500, 18000]), ['b3b3b3']));
t('a fill is floored, never rounded (190.62 is 190)', () => assert.deepStrictEqual(lit([[LEFT, 'c8c8c8']], 0, [3000, 18000]), ['bebebe']));
t('at turn 0 a left face looks south and a right face east', () => {
  assert.strictEqual(L.facing([[-8, 4], [0, 8], [0, 16], [-8, 12]], 0), 'S');
  assert.strictEqual(L.facing([[8, 4], [0, 8], [0, 16], [8, 12]], 0), 'E');
});
t('each turn rotates both side faces a quarter clockwise', () => {
  const left = [[-8, 4], [0, 8], [0, 16], [-8, 12]], right = [[8, 4], [0, 8], [0, 16], [8, 12]];
  assert.deepStrictEqual([0, 1, 2, 3].map((k) => L.facing(left, k)), ['S', 'E', 'N', 'W']);
  assert.deepStrictEqual([0, 1, 2, 3].map((k) => L.facing(right, k)), ['E', 'N', 'W', 'S']);
});
t('a top faces up at every turn', () => assert.deepStrictEqual([0, 1, 2, 3].map((k) => L.facing([[0, 0], [8, 4], [0, 8], [-8, 4]], k)), ['up', 'up', 'up', 'up']));
t('a taller side face is still a side face', () => assert.strictEqual(L.facing([[-8, 4], [0, 8], [0, 32], [-8, 28]], 0), 'S'));
t('a polygon that is not one of iso-sink\'s faces is refused (a skewed top or side, a triangle)', () => {
  for (const bad of ['0,0 8,4 0,9 -8,4', '0,0 8,4 0,8 -8,3', '-8,4 0,8 0,16 -8,11', '-8,4 0,8 0,12 -8,8', '0,0 8,4 0,8'])
    assert.strictEqual(L.light(pic([[bad, 'c8c8c8']]), { sun: [0, 0] }).reason, 'face-not-iso', bad);
});
t('a sun at the horizon lights nothing directly', () => assert.deepStrictEqual(lit([[RIGHT, 'c8c8c8']], 0, [0, 9000]), lit([[RIGHT, 'c8c8c8']], 0, [0, 27000])));
t('a low sun warms: blue falls more than green', () => {
  const [f] = lit([[TOP, 'c8c8c8']], 0, [300, 18000]); const r = parseInt(f.slice(0, 2), 16), g = parseInt(f.slice(2, 4), 16), b = parseInt(f.slice(4), 16);
  assert.ok(r > g && g > b, f);
});
t('after sunset the light cools: blue keeps most, red least', () => {
  const [f] = lit([[TOP, 'c8c8c8']], 0, [-600, 0]); const r = parseInt(f.slice(0, 2), 16), g = parseInt(f.slice(2, 4), 16), b = parseInt(f.slice(4), 16);
  assert.ok(b > g && g > r, f);
});
t('faces facing one way relight in one proportion (one gain per facing)', () => {
  const out = lit([[LEFT, '808080'], [TALL, '808080'], [RIGHT, '808080']], 0, [3000, 18000]);
  assert.strictEqual(out[0], out[1]);
});
t('nothing but fills changes: every other byte comes back as it went', () => {
  const p = pic([[TOP, '6f9a4f'], [LEFT, '72573b'], [RIGHT, 'b8574a']]), r = L.light(p, { turn: 2, sun: [1200, 9000] });
  assert.strictEqual(r.svg.replace(/fill="#[0-9a-f]{6}"/g, ''), p.replace(/fill="#[0-9a-f]{6}"/g, ''));
});
t('no channel goes past 255', () => assert.deepStrictEqual(lit([[TOP, 'ffffff']], 0, [9000, 0]), ['ffffff']));
t('a turn outside 0..3 is refused', () => assert.strictEqual(L.light(pic([[TOP, 'c8c8c8']]), { turn: 4, sun: [0, 0] }).reason, 'turn-not-0-to-3'));
t('a sun outside sun-table\'s range is refused', () => {
  for (const s of [[9001, 0], [0, 36000], [0, -1], [1.5, 0], [0], null]) assert.strictEqual(L.light(pic([[TOP, 'c8c8c8']]), { sun: s }).reason, 'sun-not-sun-table');
});
t('a picture carrying anything but polygons is refused', () => {
  for (const bad of ['<svg><script/></svg>\n', HEAD + '\n<text>hi</text>\n</svg>\n', pic([[TOP, 'c8c8c8']]).replace('</g>', '<image href="x"/>\n</g>'), 42])
    assert.strictEqual(L.light(bad, { sun: [0, 0] }).reason, 'picture-not-iso');
});
t('the sine table is exact at whole degrees and odd about zero', () => {
  assert.strictEqual(L.sinC(3000), 5000); assert.strictEqual(L.sinC(-3000), -5000); assert.strictEqual(L.sinC(9000), 10000);
  assert.strictEqual(L.cosC(0), 10000); assert.strictEqual(L.sinC(18000), 0); assert.strictEqual(L.sinC(27000), -10000);
});
t('a relit picture is still a picture porch can frame (the grammar is kept)', () => {
  const P = require(path.join(__dirname, '..', 'porch', 'porch.js'));
  const I = require(path.join(__dirname, '..', 'iso-sink', 'iso-sink.js'));
  const lat = { v: 1, side: 3, z: [0, 6], ground: [[1, 2, 1], [2, 3, 2], [1, 2, 1]], solids: [] };
  const raw = I.svg(JSON.stringify(lat), { turn: 0 }).svg, r = L.light(raw, { turn: 0, sun: [2000, 15000] });
  const f = P.frame(r.svg, { side: 3, z: [0, 6] }, 's');
  assert.ok(f.ok, f.reason);
});
t('the CLI relights a file and runs twice to the same bytes', () => {
  const f = path.join(os.tmpdir(), 'look-light-' + process.pid + '.svg');
  fs.writeFileSync(f, pic([[TOP, 'c8c8c8'], [LEFT, 'c8c8c8']]));
  const run = () => cp.spawnSync('node', [path.join(__dirname, 'look-light.js'), 'light', f, '--turn', '1', '--sun', '2500,10000'], { encoding: 'utf8' });
  const a = run(), b = run(); fs.unlinkSync(f);
  assert.strictEqual(a.status, 0); assert.strictEqual(a.stdout, b.stdout); assert.ok(a.stdout.startsWith('<svg '));
});
// v1.1 (D7): a face given its own normal is lit by its tilt, whatever its outline; worked by hand from LL4 at a sun 45
// degrees up in the south (sun = (0, -7071, 7071) x10000): a 45-degree south slope (0, -7071, 7071) gets direct 9,999,
// level 650 + 350 x 0.9999, gain 999,965: grey 200 -> 199 (c7); a top there gets 179 (b3); the slope facing north, sky only
const S45 = [4500, 18000], SLOPE_S = [0, -7071, 7071], SLOPE_N = [0, 7071, 7071], UP = [0, 0, 10000];
const litN = (polys, turn, sun, normals) => { const r = L.light(pic(polys), { turn, sun, normals }); assert.ok(r.ok, r.reason); return fills(r); };
t('v1.1: a 45-degree slope facing the sun is lit by its normal, brighter than a top or a wall under the same sun', () =>
  assert.deepStrictEqual(litN([[TOP, 'c8c8c8'], [TOP, 'c8c8c8'], [LEFT, 'c8c8c8'], [TOP, 'c8c8c8']], 0, S45, [SLOPE_S, null, null, SLOPE_N]), ['c7c7c7', 'b3b3b3', 'b3b3b3', '828282']));
t('v1.1: a slope facing away from the sun gets sky light only', () => assert.deepStrictEqual(litN([[TOP, 'c8c8c8']], 0, S45, [SLOPE_N]), ['828282']));
t('v1.1: an outline that is none of iso-sink\'s shapes is lit when it carries a normal, and refused when it does not', () => {
  assert.deepStrictEqual(litN([['0,0 8,4 0,8', 'c8c8c8']], 0, S45, [UP]), ['b3b3b3']);
  assert.strictEqual(L.light(pic([['0,0 8,4 0,8', 'c8c8c8']]), { turn: 0, sun: S45 }).reason, 'face-not-iso');
  assert.strictEqual(L.light(pic([['0,0 8,4 0,8', 'c8c8c8']]), { turn: 0, sun: S45, normals: [null] }).reason, 'face-not-iso');
});
t('v1.1: a null normal is the v1 reading, byte for byte', () => {
  const polys = [[TOP, 'c8c8c8'], [LEFT, 'a0b0c0'], [RIGHT, '304050']];
  assert.strictEqual(L.light(pic(polys), { turn: 2, sun: [2500, 10000], normals: [null, null, null] }).svg, L.light(pic(polys), { turn: 2, sun: [2500, 10000] }).svg);
});
t('v1.1: normals that are not a list, the wrong count, or not a unit normal are refused, at their place', () => {
  assert.strictEqual(L.light(pic([[TOP, 'c8c8c8']]), { turn: 0, sun: S45, normals: 'up' }).reason, 'normals-not-list');
  assert.strictEqual(L.light(pic([[TOP, 'c8c8c8']]), { turn: 0, sun: S45, normals: [UP, UP] }).reason, 'normals-count');
  const r = L.light(pic([[TOP, 'c8c8c8'], [TOP, 'c8c8c8']]), { turn: 0, sun: S45, normals: [UP, [0, 0, 5000]] });
  assert.strictEqual(r.reason, 'normal-bad'); assert.strictEqual(r.at, 1);
  assert.strictEqual(L.light(pic([[TOP, 'c8c8c8']]), { turn: 0, sun: S45, normals: [[0, 0, 10011]] }).reason, 'normal-bad');
  assert.strictEqual(L.light(pic([[TOP, 'c8c8c8']]), { turn: 0, sun: S45, normals: [[0, 0, 10000.5]] }).reason, 'normal-bad');
});
t('v1.1: the CLI reads normals from a file and gives the library\'s bytes', () => {
  const f = path.join(os.tmpdir(), 'look-light-n-' + process.pid + '.svg'), g = f.replace('.svg', '.json');
  fs.writeFileSync(f, pic([[TOP, 'c8c8c8'], [TOP, 'c8c8c8']])); fs.writeFileSync(g, JSON.stringify([SLOPE_S, null]));
  const a = cp.spawnSync('node', [path.join(__dirname, 'look-light.js'), 'light', f, '--turn', '0', '--sun', '4500,18000', '--normals', g], { encoding: 'utf8' });
  fs.unlinkSync(f); fs.unlinkSync(g);
  assert.strictEqual(a.status, 0, a.stderr); assert.strictEqual(a.stdout, L.light(pic([[TOP, 'c8c8c8'], [TOP, 'c8c8c8']]), { turn: 0, sun: S45, normals: [SLOPE_S, null] }).svg);
});
// v1.2, D8: a face that makes its own light (a lit window) keeps its fill; it is read and refused like any face
const NIGHT = [-3000, 0], NOON = [9000, 0];
const litE = (polys, turn, sun, emissive, normals) => { const r = L.light(pic(polys), { turn, sun, emissive, normals }); assert.ok(r.ok, r.reason); return fills(r); };
t('v1.2: an emissive face keeps its fill at deep night while the face beside it goes dark and cool', () =>
  assert.deepStrictEqual(litE([[LEFT, 'e8c060'], [LEFT, 'c8c8c8']], 0, NIGHT, [true, false]), ['e8c060', '2a333c']));
t('v1.2: an emissive face keeps its fill at noon too (it is not lit, it lights)', () =>
  assert.deepStrictEqual(litE([[RIGHT, '262a2e']], 0, NOON, [true]), ['262a2e']));
t('v1.2: all-false emissive is the v1.1 reading, byte for byte, with and without normals', () => {
  const polys = [[TOP, 'c8c8c8'], [LEFT, 'a0b0c0'], [RIGHT, '304050']];
  assert.strictEqual(L.light(pic(polys), { turn: 1, sun: [1200, 25000], emissive: [false, false, false] }).svg, L.light(pic(polys), { turn: 1, sun: [1200, 25000] }).svg);
  assert.strictEqual(L.light(pic(polys), { turn: 1, sun: S45, normals: [UP, null, null], emissive: [false, false, false] }).svg,
    L.light(pic(polys), { turn: 1, sun: S45, normals: [UP, null, null] }).svg);
});
t('v1.2: an emissive face is still read as a face: an outline that is no iso-sink shape is refused, emissive or not', () =>
  assert.strictEqual(L.light(pic([['0,0 8,4 0,8', 'e8c060']]), { turn: 0, sun: NIGHT, emissive: [true] }).reason, 'face-not-iso'));
t('v1.2: emissive that is not a list, the wrong count, or not true/false is refused, at its place', () => {
  assert.strictEqual(L.light(pic([[TOP, 'c8c8c8']]), { turn: 0, sun: NIGHT, emissive: 'yes' }).reason, 'emissive-not-list');
  assert.strictEqual(L.light(pic([[TOP, 'c8c8c8']]), { turn: 0, sun: NIGHT, emissive: [true, false] }).reason, 'emissive-count');
  const r = L.light(pic([[TOP, 'c8c8c8'], [TOP, 'c8c8c8']]), { turn: 0, sun: NIGHT, emissive: [false, 1] });
  assert.strictEqual(r.reason, 'emissive-bad'); assert.strictEqual(r.at, 1);
  assert.strictEqual(L.light(pic([[TOP, 'c8c8c8']]), { turn: 0, sun: NIGHT, emissive: [null] }).reason, 'emissive-bad');
});
t('v1.2: the CLI reads emissive from a file, beside normals, and gives the library\'s bytes', () => {
  const f = path.join(os.tmpdir(), 'look-light-e-' + process.pid + '.svg'), g = f.replace('.svg', '.n.json'), h = f.replace('.svg', '.e.json');
  const polys = [[TOP, 'c8c8c8'], [LEFT, 'e8c060']];
  fs.writeFileSync(f, pic(polys)); fs.writeFileSync(g, JSON.stringify([SLOPE_S, null])); fs.writeFileSync(h, JSON.stringify([false, true]));
  const a = cp.spawnSync('node', [path.join(__dirname, 'look-light.js'), 'light', f, '--turn', '0', '--sun', '-3000,0', '--normals', g, '--emissive', h], { encoding: 'utf8' });
  const b = cp.spawnSync('node', [path.join(__dirname, 'look-light.js'), 'light', f, '--turn', '0', '--sun', '-3000,0', '--emissive', h], { encoding: 'utf8' });
  fs.unlinkSync(f); fs.unlinkSync(g); fs.unlinkSync(h);
  assert.strictEqual(a.status, 0, a.stderr); assert.strictEqual(a.stdout, L.light(pic(polys), { turn: 0, sun: NIGHT, normals: [SLOPE_S, null], emissive: [false, true] }).svg);
  assert.strictEqual(b.status, 0, b.stderr); assert.strictEqual(b.stdout, L.light(pic(polys), { turn: 0, sun: NIGHT, emissive: [false, true] }).svg);
});
t('a face whose points lie between whole ones is lit by its normal and keeps its points; past a hundredth it is no picture', () => {
  const at = '0.25,-0.5 8.07,4 0,8.31 -8,4', r = L.light(pic([[at, 'c8c8c8']]), { turn: 0, sun: NOON, normals: [UP] });
  assert.ok(r.ok && r.svg.includes('points="' + at + '"'));
  for (const bad of ['0.255,0 8,4 0,8 -8,4', '0.50,0 8,4 0,8 -8,4', '1e1,0 8,4 0,8 -8,4', '.5,0 8,4 0,8 -8,4']) assert.strictEqual(L.light(pic([[bad, 'c8c8c8']]), { turn: 0, sun: NOON, normals: [UP] }).reason, 'picture-not-iso', bad);
});
t('the edge is printed in the source', () => assert.ok(fs.readFileSync(path.join(__dirname, 'look-light.js'), 'utf8').includes(L.EDGE.slice(0, 60))));

console.log('look-light battery: ' + (n - bad) + '/' + n);
process.exitCode = bad ? 1 : 0;
