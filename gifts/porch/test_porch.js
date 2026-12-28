#!/usr/bin/env node
/* test_porch.js — the porch Gift's battery. Expectations are written out by hand before the gift ran (red-first,
   S01.1135): the eye's numbers from the lot box's corners (X = (x - y) * 8, Y = (x + y) * 4 - z * 8, iso-sink's
   projection), the box filling two-thirds of the view each way; the fronts from iso-sink's turn map (the viewer at
   the lot's south-east corner, the front drawn as the near-left face). Oracle by another method: plumb/porch_oracle.py. */
'use strict';
const assert = require('assert');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const P = require('./porch.js');
const GIFT = path.join(__dirname, 'porch.js');
let n = 0, failed = 0;
function t(name, fn) { n++; try { fn(); } catch (e) { failed++; console.log('FAIL ' + name + '\n  ' + (e && e.message)); } }
const refused = (r, reason, at) => {
  assert.strictEqual(r.ok, false, JSON.stringify(r));
  assert.strictEqual(r.reason, reason, JSON.stringify(r));
  if (at !== undefined) assert.deepStrictEqual(r.at, at, JSON.stringify(r));
};
const lot = (side, z) => ({ side, z });

// a 2x2 lot, one block of ground everywhere and one stone on [0,0], drawn by hand in iso-sink's grammar at turn 0
// (a picture with no stone is the "then"; with it, the "now")
const PIC = [
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-18 -18 36 34" width="36" height="34" shape-rendering="crispEdges">',
  '<g data-cell="0,0">',
  '<polygon points="0,-16 8,-12 0,-8 -8,-12" fill="#5d6470"/>',
  '</g>',
  '<g data-cell="1,1">',
  '<polygon points="-8,4 0,8 0,16 -8,12" fill="#8c6b49"/>',
  '</g>',
  '</svg>',
].join('\n') + '\n';

t('the eye of a 4-block lot banded 0..8, front south: turn 0, the box at two-thirds, every number whole', () => {
  // box X -32..32 (16n), Y -64..32 (8n + 8*8); view 96 x 144 about the box's centre (0, -16)
  assert.deepStrictEqual(P.eye(lot(4, [0, 8]), 's'),
    { ok: true, front: 's', turn: 0, cut: null, window: [0, 0, 4], viewBox: [-48, -88, 96, 144], fill: [2, 3] });
});
t('the four fronts turn the lot so the front is the near-left face: s 0, e 1, n 2, w 3', () => {
  assert.deepStrictEqual(['s', 'e', 'n', 'w'].map((f) => P.eye(lot(4, [0, 8]), f).turn), [0, 1, 2, 3]);
});
t('a turn never moves the frame: the lot box is square, so all four fronts share one viewBox', () => {
  const v = ['n', 'e', 's', 'w'].map((f) => JSON.stringify(P.eye(lot(7, [-3, 5]), f).viewBox));
  assert.strictEqual(new Set(v).size, 1);
});
t('a banded lot below the ground: side 4, z -8..16, front north', () => {
  // box Y -128..96, centre -16, height 224; view 336 tall from -184
  assert.deepStrictEqual(P.eye(lot(4, [-8, 16]), 'n').viewBox, [-48, -184, 96, 336]);
});
t('the box is exactly two-thirds of the view each way, for many lots', () => {
  for (const side of [1, 2, 3, 16, 255, 256]) for (const z of [[0, 1], [-5, 3], [-64, 192], [10, 11]]) {
    const [vx, vy, vw, vh] = P.eye(lot(side, z), 'e').viewBox;
    const bw = 16 * side, bh = 8 * side + 8 * (z[1] - z[0]);
    assert.strictEqual(vw * 2, bw * 3); assert.strictEqual(vh * 2, bh * 3);
    assert.strictEqual(2 * vx + vw, 0);                                     // centred on the box's centre X
    assert.strictEqual(2 * vy + vh, -8 * z[1] + 8 * side - 8 * z[0]);      // and its centre Y (doubled)
  }
});
t('one lot, one eye: the eye reads only the lot\'s side and band, never what is built (then and now share it)', () => {
  const a = JSON.stringify(P.eye({ side: 12, z: [-4, 20] }, 'w'));
  const b = JSON.stringify(P.eye(JSON.parse('{"z":[-4,20],"side":12}'), 'w'));
  assert.strictEqual(a, b);
});
t('the lot\'s laws, first broken wins: not a record, side, band, then front', () => {
  refused(P.eye(null, 's'), 'lot-not-record');
  refused(P.eye([4, [0, 8]], 's'), 'lot-not-record');
  refused(P.eye({ side: 4, z: [0, 8], ground: 1 }, 's'), 'lot-not-record');
  refused(P.eye({ side: 0, z: [0, 8] }, 's'), 'lot-side');
  refused(P.eye({ side: 257, z: [0, 8] }, 's'), 'lot-side');
  refused(P.eye({ side: 2.5, z: [0, 8] }, 's'), 'lot-side');
  refused(P.eye({ side: '4', z: [0, 8] }, 's'), 'lot-side');
  refused(P.eye({ side: 4, z: [8, 8] }, 's'), 'lot-z');
  refused(P.eye({ side: 4, z: [0] }, 's'), 'lot-z');
  refused(P.eye({ side: 4, z: [0, 1048577] }, 's'), 'lot-z');
  refused(P.eye({ side: 4, z: [-1048577, 0] }, 's'), 'lot-z');
  refused(P.eye({ side: 4, z: [0, NaN] }, 's'), 'lot-z');
  refused(P.eye({ side: 0, z: [0, 0] }, 'up'), 'lot-side');
  refused(P.eye({ side: 4, z: [0, 8] }, 'south'), 'front-bad');
  refused(P.eye({ side: 4, z: [0, 8] }, 'S'), 'front-bad');
  refused(P.eye({ side: 4, z: [0, 8] }), 'front-bad');
});
t('the band\'s limits are held at the edge: +-2^20 is allowed', () => {
  assert.ok(P.eye({ side: 256, z: [-1048576, 1048576] }, 'n').ok);
});
t('the caller\'s code never runs: a getter is no value, a Proxy that throws is refused, not thrown', () => {
  let ran = false;
  const g = { z: [0, 8] }; Object.defineProperty(g, 'side', { get() { ran = true; return 4; }, enumerable: true });
  refused(P.eye(g, 's'), 'lot-not-record'); assert.strictEqual(ran, false);
  const boom = new Proxy({}, { ownKeys() { throw new Error('trap'); } });
  refused(P.eye(boom, 's'), 'lot-not-record');
  const zg = [0, 8]; Object.defineProperty(zg, '1', { get() { ran = true; return 8; } });
  refused(P.eye({ side: 4, z: zg }, 's'), 'lot-z'); assert.strictEqual(ran, false);
});
t('the frame is iso-sink\'s picture with only its header changed to the eye\'s', () => {
  const r = P.frame(PIC, lot(2, [0, 2]), 's');
  assert.strictEqual(r.ok, true, JSON.stringify(r));
  // side 2, band 0..2: view [-24, -2*2 + 0 - 20, 48, 12*(2+2)] = [-24, -24, 48, 48]
  const want = PIC.split('\n'); want[0] = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-24 -24 48 48" width="48" height="48" shape-rendering="crispEdges">';
  assert.strictEqual(r.svg, want.join('\n'));
  assert.deepStrictEqual(r.eye.viewBox, [-24, -24, 48, 48]);
});
t('then and now: two pictures of one lot frame with byte-identical headers', () => {
  const then = PIC.split('\n').filter((l, i) => i < 1 || i > 3).join('\n');   // the stone's group taken out
  const a = P.frame(then, lot(2, [0, 2]), 's'), b = P.frame(PIC, lot(2, [0, 2]), 's');
  assert.ok(a.ok && b.ok);
  assert.strictEqual(a.svg.split('\n')[0], b.svg.split('\n')[0]);
});
t('an empty picture (nothing exposed) frames to the eye with an empty body', () => {
  const empty = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 4 4" width="4" height="4" shape-rendering="crispEdges">\n</svg>\n';
  assert.strictEqual(P.frame(empty, lot(3, [0, 1]), 'n').svg,
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-36 -16 72 48" width="72" height="48" shape-rendering="crispEdges">\n</svg>\n');
});
t('the frame law: nothing but the picture grammar, so no prompt, badge, counter, modal or sound cue can ride in', () => {
  const inject = (line) => { const a = PIC.split('\n'); a.splice(3, 0, line); return a.join('\n'); };
  for (const bad of ['<text x="0" y="0">Nice!</text>', '<image href="badge.png"/>', '<script>alert(1)</script>',
    '<audio src="chime.ogg"/>', '<foreignObject><div>3 days away</div></foreignObject>', '<a href="x"><polygon points="0,0 1,0 1,1" fill="#000000"/></a>',
    '<animate attributeName="opacity"/>', '<polygon points="0,0 1,0 1,1" fill="#000000" onclick="x()"/>', '<!-- hi -->', ''])
    refused(P.frame(inject(bad), lot(2, [0, 2]), 's'), 'not-a-picture');
  refused(P.frame(PIC.slice(0, -1), lot(2, [0, 2]), 's'), 'not-a-picture');                     // no final newline
  refused(P.frame(PIC.replace('viewBox="-18 -18 36 34"', 'viewBox="-18 -18 36.5 34"'), lot(2, [0, 2]), 's'), 'not-a-picture');
  refused(P.frame(PIC.replace('0,-16 8', '0.505,-16 8'), lot(2, [0, 2]), 's'), 'not-a-picture');
  refused(P.frame(PIC.replace('0,-16 8', '0.50,-16 8'), lot(2, [0, 2]), 's'), 'not-a-picture');
  const between = P.frame(PIC.replace('0,-16 8', '0.25,-16 8'), lot(2, [0, 2]), 's'); assert.ok(between.ok && between.svg.includes('0.25,-16 8'));      // a point between two whole ones is kept as it's written
  refused(P.frame(42, lot(2, [0, 2]), 's'), 'not-a-picture');
});
t('a picture that does not fit the eye is not this lot\'s: picture-outside-eye, naming the first point', () => {
  const far = PIC.replace('0,-16 8,-12', '0,-16 25,-12');            // X 25 past the eye's right edge at 24
  refused(P.frame(far, lot(2, [0, 2]), 's'), 'picture-outside-eye', [25, -12]);
  assert.ok(P.frame(PIC.replace('0,-16 8,-12', '0,-16 24,-12'), lot(2, [0, 2]), 's').ok);   // the edge itself is in
});
t('the frame judges the lot and front before the picture', () => {
  refused(P.frame('junk', lot(0, [0, 2]), 's'), 'lot-side');
  refused(P.frame('junk', lot(2, [0, 2]), 'x'), 'front-bad');
});
t('the frame reads back as a picture: what the porch shows, the camera can shoot', () => {
  const r = P.frame(PIC, lot(2, [0, 2]), 'e');
  assert.ok(P.frame(r.svg, lot(2, [0, 2]), 'e').ok);
  assert.strictEqual(P.frame(r.svg, lot(2, [0, 2]), 'e').svg, r.svg);   // reframing is a fixed point
});
t('the exported policy is frozen', () => {
  assert.ok(Object.isFrozen(P.FRONTS) && Object.isFrozen(P.FILL) && Object.isFrozen(P.LIMITS));
  assert.deepStrictEqual(P.FRONTS, { s: 0, e: 1, n: 2, w: 3 });
  assert.deepStrictEqual(P.FILL, [2, 3]);
});
t('the CLI: eye and frame, exit 0 answered, 3 refused, 2 usage', () => {
  const run = (args, input) => spawnSync('node', [GIFT, ...args], { input: input || '', encoding: 'utf8' });
  let r = run(['eye', '--side', '4', '--z', '0,8', '--front', 's']);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.deepStrictEqual(JSON.parse(r.stdout), P.eye(lot(4, [0, 8]), 's'));
  r = run(['frame', '--side', '2', '--z', '0,2', '--front', 's'], PIC);
  assert.strictEqual(r.status, 0, r.stderr); assert.strictEqual(r.stdout, P.frame(PIC, lot(2, [0, 2]), 's').svg);
  r = run(['eye', '--side', '0', '--z', '0,8', '--front', 's']);
  assert.strictEqual(r.status, 3); assert.strictEqual(JSON.parse(r.stderr).reason, 'lot-side');
  r = run(['frame', '--side', '2', '--z', '0,2', '--front', 's'], '<svg>');
  assert.strictEqual(r.status, 3); assert.strictEqual(JSON.parse(r.stderr).reason, 'not-a-picture');
  for (const bad of [[], ['eye'], ['eye', '--side', '4'], ['eye', '--side', '4', '--z', '0,8', '--front', 's', '--x', '1'], ['look']])
    assert.strictEqual(run(bad).status, 2, JSON.stringify(bad));
  r = run(['--help']); assert.strictEqual(r.status, 0); assert.ok(r.stdout.includes('does NOT'));
  r = run(['eye', '--side', '4.0', '--z', '0,8', '--front', 's']); assert.strictEqual(r.status, 3);   // a number spelt as a fraction is no side
});
t('the CLI drains a pipe: a large frame arrives whole through a pipe', () => {
  const big = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 4 4" width="4" height="4" shape-rendering="crispEdges">'];
  for (let i = 0; i < 4000; i++) big.push('<g data-cell="0,0">', '<polygon points="0,0 1,0 1,1" fill="#123456"/>', '</g>');
  big.push('</svg>');
  const input = big.join('\n') + '\n';
  const out = execFileSync('bash', ['-c', `node "${GIFT}" frame --side 64 --z 0,8 --front s | cat`], { input, encoding: 'utf8', maxBuffer: 1 << 26 });
  assert.strictEqual(out.split('\n').length, input.split('\n').length);
  assert.ok(!/process\.exit\(/.test(require('fs').readFileSync(GIFT, 'utf8')), 'the CLI sets exitCode, never exits early');
});
t('replay: the same call gives the same bytes, a thousand times', () => {
  const a = JSON.stringify(P.frame(PIC, lot(2, [0, 2]), 'w'));
  for (let i = 0; i < 1000; i++) assert.strictEqual(JSON.stringify(P.frame(PIC, lot(2, [0, 2]), 'w')), a);
});

console.log(`${n - failed}/${n} passed`);
process.exitCode = failed ? 1 : 0;
