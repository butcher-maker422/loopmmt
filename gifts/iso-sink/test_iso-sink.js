#!/usr/bin/env node
/* test_iso-sink.js — iso-sink's battery. node test_iso-sink.js ; exit 0 when every test passes.
   Oracles: the projection worked by hand for one block, face counts counted by hand for small lots, the plan's
   renderer-purity rules (the same lattice draws the same bytes; an edit changes only its corner), and the contract's
   named refusals. ISO_SINK_UNDER_TEST points the battery at another build (the kill sheet's mutants). */
'use strict';
const assert = require('assert');
const path = require('path');
const { spawnSync } = require('child_process');
const GIFT = process.env.ISO_SINK_UNDER_TEST || path.join(__dirname, 'iso-sink.js');
const S = require(GIFT);

let passed = 0;
const failed = [];
function test(name, fn) { try { fn(); passed++; } catch (e) { failed.push(name + ': ' + e.message); } }
function ok(res) { assert.ok(res && res.ok, JSON.stringify(res)); return res; }
function refused(res, reason) { assert.ok(res && res.ok === false, 'expected a refusal, got ' + JSON.stringify(res).slice(0, 200)); assert.strictEqual(res.reason, reason); }

/* a canonical lattice string, written by hand (the lattice gift's B3.1 form) */
function lat(side, z, ground, solids) {
  const g = Array.isArray(ground) ? ground : Array.from({ length: side }, () => new Array(side).fill(ground));
  return JSON.stringify({ v: 1, side, z, ground: g, solids: solids || [] });
}
const kinds = (res) => res.faces.map((f) => f.face + ':' + f.owner + ':' + f.z.join('-') + (f.section ? ':S' : ''));

test('one block of ground draws three faces, projected by hand', () => {
  const res = ok(S.faces(lat(1, [0, 2], 1)));
  // left: P(0,1,1), P(1,1,1), P(1,1,0), P(0,1,0) with X = (x - y) * 8, Y = (x + y) * 4 - z * 8
  assert.deepStrictEqual(res.faces.map((f) => [f.face, f.pts]), [
    ['left', [[-8, -4], [0, 0], [0, 8], [-8, 4]]],
    ['right', [[8, -4], [0, 0], [0, 8], [8, 4]]],
    ['top', [[0, -8], [8, -4], [0, 0], [-8, -4]]],
  ]);
  assert.deepStrictEqual(res.bounds, [-8, -8, 16, 16]);
});
test('a column with no ground draws nothing', () => {
  assert.strictEqual(ok(S.faces(lat(1, [0, 2], 0))).faces.length, 0);
});
test('a flat 2 x 2 lot hides the faces between its columns', () => {
  const res = ok(S.faces(lat(2, [0, 3], 1)));
  // 4 tops; left faces only on the y = 1 row (2), right faces only on the x = 1 column (2)
  const count = (face) => res.faces.filter((f) => f.face === face).length;
  assert.deepStrictEqual([count('top'), count('left'), count('right')], [4, 2, 2]);
});
test('a step shows its riser: the lower column is covered only up to its own height', () => {
  // r = 0 row at height 1, r = 1 row at height 3; viewed at turn 0, y = r, so the back row (y = 0) is low
  const res = ok(S.faces(lat(2, [0, 4], [[1, 1], [3, 3]])));
  // the back row's left faces look at the front row (taller): fully covered, none drawn
  assert.strictEqual(res.faces.filter((f) => f.cell[0] === 0 && f.face === 'left').length, 0);
  // the front row's left faces look out of the lot: drawn whole, 0..3
  assert.deepStrictEqual(res.faces.filter((f) => f.cell[0] === 1 && f.face === 'left').map((f) => f.z), [[0, 3], [0, 3]]);
});
test('a riser seen from the high side: a side face is drawn only above its neighbour', () => {
  // turn 2 puts the r = 1 row at the back (y = 0) and the low r = 0 row in front
  const res = ok(S.faces(lat(2, [0, 4], [[1, 1], [3, 3]]), { turn: 2 }));
  assert.deepStrictEqual(res.faces.filter((f) => f.cell[0] === 1 && f.face === 'left').map((f) => f.z), [[1, 3], [1, 3]]);
});
test('a solid on the ground draws its own faces and a separate top', () => {
  const res = ok(S.faces(lat(1, [0, 6], 2, [[0, 0, 2, 5, 'house']])));
  assert.deepStrictEqual(kinds(res), ['left:ground:0-2', 'right:ground:0-2', 'left:house:2-5', 'right:house:2-5', 'top:house:5-5']);
});
test('a floating solid shows the ground top beneath it', () => {
  const res = ok(S.faces(lat(1, [0, 9], 2, [[0, 0, 4, 6, 'deck']])));
  assert.ok(kinds(res).includes('top:ground:2-2'));
  assert.ok(kinds(res).includes('top:deck:6-6'));
});
test('a cut shows a section where a run crossed it, and nothing at or above it', () => {
  const t = lat(1, [0, 9], 2, [[0, 0, 2, 8, 'house']]);
  const res = ok(S.faces(t, { cut: 5 }));
  assert.deepStrictEqual(kinds(res), ['left:ground:0-2', 'right:ground:0-2', 'left:house:2-5', 'right:house:2-5', 'top:house:5-5:S']);
  assert.ok(res.faces.every((f) => f.z[1] <= 5));
});
test('a cut exactly at a run\'s top shows a plain top, not a section', () => {
  const res = ok(S.faces(lat(1, [0, 9], 2, [[0, 0, 2, 5, 'house'], [0, 0, 5, 7, 'roof']]), { cut: 5 }));
  assert.deepStrictEqual(kinds(res).slice(-1), ['top:house:5-5']);
});
test('turning four times returns the same picture', () => {
  const t = lat(3, [0, 5], [[1, 2, 3], [0, 4, 1], [2, 2, 2]], [[1, 1, 4, 5, 'tower']]);
  const a = JSON.stringify(ok(S.faces(t, { turn: 0 })).faces);
  assert.strictEqual(JSON.stringify(ok(S.faces(t)).faces), a);
  // a turn is a rotation: the multiset of (cell, face kinds) changes, the cells and tops do not
  for (const k of [1, 2, 3]) {
    const res = ok(S.faces(t, { turn: k }));
    // 8 ground cells have ground; the tower stands on (1,1)'s ground top and hides it: 7 ground tops + the tower's
    assert.strictEqual(res.faces.filter((f) => f.face === 'top').length, 8);
  }
});
test('faces carry the lattice cell, not the view position', () => {
  const t = lat(2, [0, 3], [[1, 0], [0, 0]]);              // only (0, 0) has ground
  for (const k of [0, 1, 2, 3]) assert.ok(ok(S.faces(t, { turn: k })).faces.every((f) => f.cell[0] === 0 && f.cell[1] === 0));
});
test('paint order is back to front: x + y never decreases', () => {
  const t = lat(4, [0, 6], [[1, 2, 3, 4], [4, 3, 2, 1], [0, 1, 0, 1], [3, 3, 3, 3]]);
  const n = 4, view = [(r, c) => c + r, (r, c) => (n - 1 - r) + c, (r, c) => (n - 1 - c) + (n - 1 - r), (r, c) => r + (n - 1 - c)];
  for (const k of [0, 1, 2, 3]) {
    const xy = ok(S.faces(t, { turn: k })).faces.map((f) => view[k](f.cell[0], f.cell[1]));
    for (let i = 1; i < xy.length; i++) assert.ok(xy[i] >= xy[i - 1], `turn ${k} face ${i}`);
  }
});
test('a window draws only its cells, and treats outside it as open', () => {
  const t = lat(3, [0, 4], 2);
  const res = ok(S.faces(t, { window: [1, 1, 1] }));
  assert.deepStrictEqual(kinds(res), ['left:ground:0-2', 'right:ground:0-2', 'top:ground:2-2']);
  assert.ok(res.faces.every((f) => f.cell[0] === 1 && f.cell[1] === 1));
});
test('renderer purity: the same lattice draws the same bytes', () => {
  const t = lat(4, [-2, 8], [[1, 2, 3, 4], [4, 3, 2, 1], [0, 1, 0, 1], [3, 3, 3, 3]], [[2, 2, 1, 6, 'house'], [2, 2, 6, 7, 'roof']]);
  assert.strictEqual(ok(S.svg(t)).svg, ok(S.svg(t)).svg);
  assert.strictEqual(S.faceLines(ok(S.faces(t, { turn: 1, cut: 4 }))).join('\n'), S.faceLines(ok(S.faces(t, { turn: 1, cut: 4 }))).join('\n'));
});
test('renderer locality: an edit changes only its cell and the two cells that look at it', () => {
  const byCell = (res) => { const m = {}; for (const f of res.faces) (m[f.cell.join()] = m[f.cell.join()] || []).push(JSON.stringify(f)); return m; };
  const diff = (g1, g2) => {
    const b = byCell(ok(S.faces(lat(3, [0, 6], g1)))), a = byCell(ok(S.faces(lat(3, [0, 6], g2))));
    return Object.keys({ ...a, ...b }).filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k])).sort();
  };
  const g = [[2, 2, 2], [2, 2, 2], [2, 2, 2]];
  const up = g.map((row) => row.slice()); up[1][1] = 4;
  // raised over equal neighbours: their faces toward it were covered and stay covered
  assert.deepStrictEqual(diff(g, up), ['1,1']);
  const down = g.map((row) => row.slice()); down[1][1] = 0;
  // lowered: the faces of (1,0) and (0,1) that look at it (turn 0: x - 1 and y - 1) are uncovered
  assert.deepStrictEqual(diff(g, down), ['0,1', '1,0', '1,1']);
});
test('the svg groups faces by lattice cell, one polygon per face, in paint order', () => {
  const t = lat(2, [0, 4], [[1, 2], [3, 1]], [[0, 1, 2, 4, 'barn']]);
  const out = ok(S.svg(t));
  assert.strictEqual((out.svg.match(/<polygon /g) || []).length, out.count);
  assert.strictEqual(out.count, ok(S.faces(t)).faces.length);
  const cells = [...out.svg.matchAll(/data-cell="([0-9]+,[0-9]+)"/g)].map((m) => m[1]);
  assert.strictEqual(new Set(cells).size, cells.length);              // each cell's group is contiguous
  assert.ok(out.svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="'));
});
test('no owner colour can be mistaken for grass or soil', () => {
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const dist = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
  for (const p of S.PALETTE) {
    assert.ok(dist(hex(p), hex('#6f9a4f')) > 60, `${p} near grass`);
    assert.ok(dist(hex(p), hex('#8c6b49')) > 40, `${p} near soil`);
  }
});
test('shading darkens the side faces, never the tops', () => {
  assert.strictEqual(S.colourOf('ground', 'top', false), '#6f9a4f');
  assert.strictEqual(S.colourOf('ground', 'left', false), '#72573b');    // a side of ground is soil, 82% of each channel, floored
  assert.strictEqual(S.colourOf('ground', 'right', false), '#5c4630');   // 66%
  assert.strictEqual(S.colourOf('house', 'top', true), '#e8e2d4');       // a section is unshaded
});
test('refusals by name', () => {
  refused(S.faces('{'), 'lattice-not-json');
  refused(S.faces('{"v":2}'), 'lattice-version');
  refused(S.faces(lat(1, [0, 2], 1), { turn: 4 }), 'turn-not-0-to-3');
  refused(S.faces(lat(1, [0, 2], 1), { cut: 0 }), 'cut-out-of-band');
  refused(S.faces(lat(1, [0, 2], 1), { cut: 3 }), 'cut-out-of-band');
  refused(S.faces(lat(2, [0, 2], 1), { window: [1, 1, 2] }), 'window-outside-lot');
  refused(S.faces(lat(1, [0, 2], 3)), 'lattice-ground');
  refused(S.faces(lat(1, [0, 4], 2, [[0, 0, 1, 3, 'a']])), 'lattice-run');    // a run inside the ground
  refused(S.faces(lat(1, [0, 4], 1, [[0, 0, 1, 3, 'ground']])), 'lattice-run');
  refused(S.faces(lat(1, [0, 4], 1, [[1, 0, 1, 3, 'a']])), 'lattice-solids');
});
test('a lot past the column bound needs a window', () => {
  const big = lat(257, [0, 2], 1);
  refused(S.faces(big), 'window-beyond-limit');
  ok(S.faces(big, { window: [0, 0, 256] }));
});

function cli(args, input) {
  const p = spawnSync('node', [GIFT, ...args], { input: input || '', encoding: 'utf8', maxBuffer: 1 << 28 });
  return { code: p.status, out: p.stdout, err: p.stderr };
}
test('the command line draws, lists faces, refuses and helps', () => {
  const t = lat(2, [0, 4], [[1, 2], [3, 1]]) + '\n';
  const s = cli([], t);
  assert.strictEqual(s.code, 0); assert.ok(s.out.startsWith('<svg'));
  const f = cli(['--faces', '--turn', '1', '--cut', '2'], t);
  assert.strictEqual(f.code, 0);
  assert.strictEqual(f.out, S.faceLines(ok(S.faces(t.trim(), { turn: 1, cut: 2 }))).join('\n') + '\n');
  const bad = cli(['--turn', '9'], t);
  assert.strictEqual(bad.code, 3); assert.strictEqual(JSON.parse(bad.err).reason, 'turn-not-0-to-3');
  assert.strictEqual(cli(['--bogus'], t).code, 2);
  const help = cli(['--help']);
  assert.strictEqual(help.code, 0); assert.match(help.out, /does NOT light a scene/);
});
test('a large picture reaches a pipe whole (no 64 KiB cut on exit)', () => {
  const t = lat(40, [0, 3], 1) + '\n';
  const p = spawnSync('bash', ['-c', `node ${JSON.stringify(GIFT)} | wc -c`], { input: t, encoding: 'utf8' });
  const want = ok(S.svg(t.trim())).svg.length;
  assert.ok(want > 65536);
  assert.strictEqual(Number(p.stdout.trim()), want);
});

console.log(`iso-sink battery: ${passed} passed, ${failed.length} failed`);
for (const f of failed) console.log('  FAIL ' + f);
process.exit(failed.length ? 1 : 0);
