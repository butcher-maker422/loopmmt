// SPDX-License-Identifier: MIT
// test_intent-layer.js — the intent-layer battery. Run: node test_intent-layer.js
'use strict';
const assert = require('assert');
const cp = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const G = require('./intent-layer.js');

let passed = 0;
const tests = [];
const t = (name, fn) => tests.push([name, fn]);

const empty = (side) => G.create(side).intent;
const ok = (I, edits) => { const r = G.apply(I, edits); assert.ok(r.ok, JSON.stringify(r)); return r.intent; };
const refuse = (r, reason, at) => { assert.strictEqual(r.ok, false, JSON.stringify(r).slice(0, 200)); assert.strictEqual(r.reason, reason); if (at !== undefined) assert.deepStrictEqual(r.at, at); };
const lot = (side, solids) => ({ v: 1, side, z: [-4, 20], ground: Array.from({ length: side }, () => new Array(side).fill(0)), solids: solids || [] });
const P = (label, rect) => ({ op: 'paint', label, rect });
const OL = (id, box) => ({ op: 'outline', id, box });

// ---- outlines ----
t('an outline is kept with its box, ids in order whatever order they were drawn', () => {
  const I = ok(empty(16), [OL('zeta', [0, 0, 0, 2, 2, 2]), OL('alpha', [4, 4, 0, 6, 6, 3])]);
  assert.deepStrictEqual(I.outlines.map((o) => o.id), ['alpha', 'zeta']); assert.deepStrictEqual(I.outlines[0].box, [4, 4, 0, 6, 6, 3]);
});
t('outlines may overlap', () => assert.strictEqual(ok(empty(8), [OL('a', [0, 0, 0, 4, 4, 4]), OL('b', [2, 2, 2, 6, 6, 6])]).outlines.length, 2));
t('erasing an outline removes only it', () => {
  const I = ok(empty(8), [OL('a', [0, 0, 0, 1, 1, 1]), OL('b', [1, 1, 0, 2, 2, 1]), { op: 'erase', id: 'a' }]);
  assert.deepStrictEqual(I.outlines, [{ id: 'b', box: [1, 1, 0, 2, 2, 1] }]);
});
t('an id already drawn is id-taken, an unknown erase id-unknown, at the edit', () => {
  const I = ok(empty(8), [OL('a', [0, 0, 0, 1, 1, 1])]);
  refuse(G.apply(I, [P('x', [0, 0, 1, 1]), OL('a', [2, 2, 0, 3, 3, 1])]), 'id-taken', 1);
  refuse(G.apply(I, [{ op: 'erase', id: 'b' }]), 'id-unknown', 0);
});
t('a box must be ordered, inside the lot and at most 256 a side', () => {
  refuse(G.apply(empty(8), [OL('a', [2, 0, 0, 2, 1, 1])]), 'box-bad', 0);
  refuse(G.apply(empty(8), [OL('a', [0, 0, 0, 9, 1, 1])]), 'box-outside', 0);
  refuse(G.apply(empty(300), [OL('a', [0, 0, 0, 257, 1, 1])]), 'box-over', 0);
  refuse(G.apply(empty(8), [OL('a', [0, 0, 0, 1, 1, 257])]), 'box-over', 0);
  refuse(G.apply(empty(8), [OL('a', [0, 0, -(1 << 20) - 1, 1, 1, 0])]), 'box-outside', 0);
});
t('a sparse box is box-bad, not a box with a hole skipped', () => { const b = [0, 0, 0, 1, 1, 1]; delete b[2]; refuse(G.apply(empty(8), [OL('a', b)]), 'box-bad', 0); });
t('at most 256 outlines: the 257th is outlines-over', () => {
  const edits = []; for (let i = 0; i < 256; i++) edits.push(OL('o' + i, [0, 0, 0, 1, 1, 1]));
  const I = ok(empty(4), edits);
  refuse(G.apply(I, [OL('extra', [0, 0, 0, 1, 1, 1])]), 'outlines-over', 0);
  assert.strictEqual(ok(I, [{ op: 'erase', id: 'o0' }, OL('extra', [0, 0, 0, 1, 1, 1])]).outlines.length, 256);
});

// ---- paint ----
t('paint is stored as row runs, the latest paint winning where it overlaps', () => {
  const I = ok(empty(8), [P('homes', [0, 0, 2, 4]), P('shops', [1, 2, 3, 6])]);
  assert.deepStrictEqual(I.paint, [[0, 0, 4, 'homes'], [1, 0, 2, 'homes'], [1, 2, 6, 'shops'], [2, 2, 6, 'shops']]);
});
t('touching runs of one label become one run', () => {
  assert.deepStrictEqual(ok(empty(8), [P('a', [0, 0, 1, 2]), P('a', [0, 2, 1, 5])]).paint, [[0, 0, 5, 'a']]);
});
t('painting into the middle of a run splits it in three', () => {
  assert.deepStrictEqual(ok(empty(8), [P('a', [0, 0, 1, 6]), P('b', [0, 2, 1, 4])]).paint, [[0, 0, 2, 'a'], [0, 2, 4, 'b'], [0, 4, 6, 'a']]);
});
t('repainting the middle back joins the three into one', () => {
  assert.deepStrictEqual(ok(empty(8), [P('a', [0, 0, 1, 6]), P('b', [0, 2, 1, 4]), P('a', [0, 2, 1, 4])]).paint, [[0, 0, 6, 'a']]);
});
t('unpaint clears cells and leaves the rest; unpainting bare ground is no change', () => {
  const I = ok(empty(8), [P('a', [0, 0, 2, 6]), { op: 'unpaint', rect: [0, 2, 1, 4] }]);
  assert.deepStrictEqual(I.paint, [[0, 0, 2, 'a'], [0, 4, 6, 'a'], [1, 0, 6, 'a']]);
  assert.deepStrictEqual(ok(empty(8), [{ op: 'unpaint', rect: [0, 0, 8, 8] }]).paint, []);
});
t('a rect must be ordered and inside the lot', () => {
  refuse(G.apply(empty(8), [P('a', [0, 3, 1, 3])]), 'rect-bad', 0);
  refuse(G.apply(empty(8), [P('a', [0, 0, 9, 1])]), 'rect-outside', 0);
  refuse(G.apply(empty(8), [{ op: 'unpaint', rect: [-1, 0, 1, 1] }]), 'rect-outside', 0);
});
t('a label is a name: lower case, digits, dot, dash, underscore', () => {
  refuse(G.apply(empty(8), [P('Homes', [0, 0, 1, 1])]), 'label-bad', 0);
  refuse(G.apply(empty(8), [P('', [0, 0, 1, 1])]), 'label-bad', 0);
  assert.strictEqual(ok(empty(8), [P('mill-row_2.a', [0, 0, 1, 1])]).paint[0][3], 'mill-row_2.a');
});
t('at most 32 labels: the 33rd is labels-over, at the edit that brought it', () => {
  const edits = []; for (let i = 0; i < 32; i++) edits.push(P('l' + i, [i, 0, i + 1, 1]));
  const I = ok(empty(40), edits);
  refuse(G.apply(I, [P('l0', [39, 0, 40, 1]), P('l32', [33, 0, 34, 1])]), 'labels-over', 1);
  assert.strictEqual(ok(I, [P('l32', [0, 0, 1, 1])]).paint[0][3], 'l32');   // l0 painted over: still 32 labels
});
t('more than 65,536 runs is paint-over', () => {
  const edits = []; for (let r = 0; r < 512; r++) for (let c = 0; c < 128; c++) edits.push(P(((r + c) % 2) ? 'a' : 'b', [r, c, r + 1, c + 1]));
  const half = ok(empty(512), edits.slice(0, 4096));
  let I = half; for (let k = 4096; k < edits.length; k += 4096) I = ok(I, edits.slice(k, k + 4096));
  assert.strictEqual(I.paint.length, 65536);
  refuse(G.apply(I, [P('c', [0, 200, 1, 201])]), 'paint-over', 0);
});

// ---- atomic ----
t('a refused edit leaves nothing applied: the act is all or none', () => {
  const I = ok(empty(8), [OL('a', [0, 0, 0, 1, 1, 1])]);
  const before = G.canonical(I);
  refuse(G.apply(I, [P('x', [0, 0, 8, 8]), { op: 'erase', id: 'zz' }]), 'id-unknown', 1);
  assert.strictEqual(G.canonical(I), before);
});
t('no edits is no change, byte for byte', () => {
  const I = ok(empty(8), [P('a', [0, 0, 3, 3]), OL('h', [0, 0, 0, 2, 2, 2])]);
  assert.strictEqual(G.canonical(ok(I, [])), G.canonical(I));
});

// ---- progress and census: computed, never stored ----
t('progress counts each outline\'s blocks and the solid blocks of any owner inside it', () => {
  const I = ok(empty(8), [OL('house', [2, 2, 0, 4, 4, 4]), OL('far', [6, 6, 0, 8, 8, 2])]);
  // kills: IL13 — a solid in the row just past the box (row 4) is outside it
  const L = lot(8, [[2, 2, 0, 2, 'house'], [3, 3, 1, 9, 'tree'], [4, 2, 0, 3, 'x'], [5, 5, 0, 3, 'x']]);
  assert.deepStrictEqual(G.progress(I, L).outlines, [{ id: 'far', blocks: 8, built: 0 }, { id: 'house', blocks: 16, built: 5 }]);
});
t('ground is not built: a box sunk in the ground counts nothing', () => {
  const I = ok(empty(4), [OL('pit', [0, 0, -4, 2, 2, 0])]);
  assert.strictEqual(G.progress(I, lot(4)).outlines[0].built, 0);
});
t('erasing an outline changes no other outline\'s progress and touches no block', () => {
  const I = ok(empty(8), [OL('a', [0, 0, 0, 4, 4, 4]), OL('b', [2, 2, 0, 6, 6, 4])]);
  const L = lot(8, [[2, 2, 0, 4, 'house'], [3, 3, 0, 2, 'house']]);
  const before = JSON.stringify(L);
  const p1 = G.progress(I, L).outlines.find((o) => o.id === 'b');
  const p2 = G.progress(ok(I, [{ op: 'erase', id: 'a' }]), L).outlines.find((o) => o.id === 'b');
  assert.deepStrictEqual(p1, p2); assert.strictEqual(JSON.stringify(L), before);
});
t('progress refuses a lattice of another side and a broken lattice', () => {
  refuse(G.progress(empty(8), lot(9)), 'side-mismatch');
  refuse(G.progress(empty(4), Object.assign(lot(4), { v: 2 })), 'lattice-version');
  // kills: IL17 — a band with a hole is no band (every() would skip it and every comparison with the hole is false)
  const z = [-4, 20]; delete z[0]; refuse(G.progress(empty(4), Object.assign(lot(4), { z })), 'band-bad');
  refuse(G.progress(empty(4), lot(4, [[0, 0, 2, 1, 'x']])), 'solid-bad', 0);
  refuse(G.progress(empty(4), lot(4, [[1, 0, 0, 1, 'x'], [0, 0, 0, 1, 'x']])), 'solids-not-canonical', 1);
});
t('census counts each label\'s painted columns, labels in order', () => {
  const I = ok(empty(8), [P('shops', [0, 0, 2, 3]), P('homes', [4, 0, 5, 8])]);
  assert.deepStrictEqual(G.census(I).labels, [['homes', 8], ['shops', 6]]);
});

// ---- reading an intent ----
t('create makes an empty intent; a bad side is side-bad', () => {
  assert.deepStrictEqual(empty(5), { v: 1, side: 5, outlines: [], paint: [] });
  refuse(G.create(0), 'side-bad'); refuse(G.create(4097), 'side-bad'); refuse(G.create(1.5), 'side-bad');
});
t('the intent is judged before any edit: closed keys, version, side', () => {
  refuse(G.apply({ v: 1, side: 4, outlines: [] }, []), 'intent-bad');
  refuse(G.apply(Object.assign(empty(4), { x: 1 }), []), 'intent-bad');
  refuse(G.apply(Object.assign(empty(4), { v: 2 }), 'not a list'), 'intent-version');
  // kills: IL20 — the version is judged before the side
  refuse(G.apply(Object.assign(empty(4), { v: 2, side: 0 }), []), 'intent-version');
  refuse(G.apply(Object.assign(empty(4), { side: 0 }), []), 'side-bad');
});
t('outlines out of order are not canonical; a broken outline names its index', () => {
  // kills: IL16 — the same id stored twice is not in order either
  refuse(G.apply(Object.assign(empty(4), { outlines: [{ id: 'a', box: [0, 0, 0, 1, 1, 1] }, { id: 'a', box: [1, 1, 0, 2, 2, 1] }] }), []), 'outlines-not-canonical', 1);
  refuse(G.apply(Object.assign(empty(4), { outlines: [{ id: 'b', box: [0, 0, 0, 1, 1, 1] }, { id: 'a', box: [0, 0, 0, 1, 1, 1] }] }), []), 'outlines-not-canonical', 1);
  refuse(G.apply(Object.assign(empty(4), { outlines: [{ id: 'a', box: [0, 0, 0, 5, 1, 1] }] }), []), 'outline-bad', 0);
  refuse(G.apply(Object.assign(empty(4), { outlines: [{ id: 'a', box: [0, 0, 0, 1, 1, 1], x: 1 }] }), []), 'outline-bad', 0);
});
t('paint out of order, overlapping or unmerged is not canonical', () => {
  const at = (paint) => G.apply(Object.assign(empty(8), { paint }), []);
  refuse(at([[1, 0, 1, 'a'], [0, 0, 1, 'a']]), 'paint-not-canonical', 1);
  refuse(at([[0, 0, 3, 'a'], [0, 2, 4, 'b']]), 'paint-not-canonical', 1);
  refuse(at([[0, 0, 2, 'a'], [0, 2, 4, 'a']]), 'paint-not-canonical', 1);
  assert.ok(at([[0, 0, 2, 'a'], [0, 2, 4, 'b']]).ok);
});
t('a broken run names its index', () => {
  const at = (paint) => G.apply(Object.assign(empty(8), { paint }), []);
  refuse(at([[0, 0, 0, 'a']]), 'run-bad', 0); refuse(at([[8, 0, 1, 'a']]), 'run-bad', 0); refuse(at([[0, 0, 1, 'A']]), 'run-bad', 0);
  const s = [0, 0, 1, 'a']; delete s[1]; refuse(at([s]), 'run-bad', 0);
});
t('more than 32 labels stored is labels-over', () => {
  const paint = []; for (let i = 0; i < 33; i++) paint.push([0, i, i + 1, 'l' + String(i).padStart(2, '0')]);
  refuse(G.apply(Object.assign(empty(64), { paint }), []), 'labels-over');
});
t('edits must be a list of at most 4,096; a bad edit names its index', () => {
  refuse(G.apply(empty(4), {}), 'edits-bad'); refuse(G.apply(empty(4), new Array(4097).fill(0)), 'edits-over');
  refuse(G.apply(empty(4), [P('a', [0, 0, 1, 1]), { op: 'fill', r: 0 }]), 'edit-bad', 1);
  refuse(G.apply(empty(4), [Object.assign(P('a', [0, 0, 1, 1]), { x: 1 })]), 'edit-bad', 0);
  refuse(G.apply(empty(4), [{ op: 'erase', id: 'Bad' }]), 'id-bad', 0);
  refuse(G.apply(empty(4), [{ op: 'toString', id: 'a' }]), 'edit-bad', 0);
});
t('a key spelled "box,id" or "outlines,paint" is no key, though the joined spelling matches', () => {
  // kills: IL18 — a joined key compare reads {"box,id", op} as an outline and {"outlines,paint", side, v} as an intent
  refuse(G.apply(empty(4), [{ 'box,id': 1, op: 'outline' }]), 'edit-bad', 0);
  refuse(G.apply({ 'outlines,paint': [], side: 4, v: 1 }, []), 'intent-bad');
});
t('the inputs are not changed', () => {
  const I = ok(empty(8), [P('a', [0, 0, 2, 2])]); const e = [P('b', [0, 0, 1, 1])];
  const b1 = JSON.stringify(I), b2 = JSON.stringify(e); G.apply(I, e);
  assert.strictEqual(JSON.stringify(I), b1); assert.strictEqual(JSON.stringify(e), b2);
});

// ---- swept from roof-form's read 1: judged arrays are read by index, never through a caller iterator ----
t('a stored run, an outline box or a solid with its own iterator reads as its indexed numbers', () => {
  // kills: IL25 — rowsOf destructured a judged run through its iterator
  const run = [0, 0, 2, 'a']; run[Symbol.iterator] = function* () { yield 0; yield 0; yield 9; yield 'a'; };
  const I = Object.assign(empty(8), { paint: [run] });
  assert.deepStrictEqual(ok(I, []).paint, [[0, 0, 2, 'a']]);
  // kills: IL26 — census did the same
  assert.deepStrictEqual(G.census(I).labels, [['a', 2]]);
  // kills: IL27 — progress destructured a judged box and a judged solid
  const box = [0, 0, 0, 2, 2, 2]; box[Symbol.iterator] = function* () { yield 0; yield 0; yield 0; yield 8; yield 8; yield 8; };
  const solid = [0, 0, 0, 1, 'h']; solid[Symbol.iterator] = function* () { yield 0; yield 0; yield 0; yield 9; yield 'h'; };
  const J = Object.assign(empty(8), { outlines: [{ id: 'h', box }] });
  assert.deepStrictEqual(G.progress(J, lot(8, [solid])).outlines, [{ id: 'h', blocks: 8, built: 1 }]);
  // kills: IL28 — apply destructured a judged rect
  const rect = [0, 0, 1, 2]; rect[Symbol.iterator] = function* () { yield 0; yield 0; yield 8; yield 8; };
  assert.deepStrictEqual(ok(empty(8), [{ op: 'paint', label: 'a', rect }]).paint, [[0, 0, 2, 'a']]);
});

// ---- beside the state ----
t('nothing in the API returns a lattice or a lattice edit', () => {
  const I = ok(empty(8), [OL('a', [0, 0, 0, 2, 2, 2]), P('x', [0, 0, 2, 2])]);
  const outs = [G.create(8), G.apply(I, [{ op: 'erase', id: 'a' }]), G.progress(I, lot(8)), G.census(I)];
  for (const o of outs) assert.ok(!('lattice' in o) && !('acts' in o) && !('solids' in (o.intent || o)));
  assert.deepStrictEqual(Object.keys(outs[1].intent).sort(), ['outlines', 'paint', 'side', 'v']);
});

// ---- CLI and browser ----
function run(args, files) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'intent-'));
  const paths = (files || []).map((f, i) => { const p = path.join(d, i + '.json'); fs.writeFileSync(p, typeof f === 'string' ? f : JSON.stringify(f)); return p; });
  const r = cp.spawnSync('node', [path.join(__dirname, 'intent-layer.js')].concat(args, paths), { encoding: 'utf8' });
  fs.rmSync(d, { recursive: true });
  return r;
}
t('the CLI applies and prints the new intent, ready to apply again', () => {
  const r = run(['apply'], [empty(8), [P('a', [0, 0, 2, 2])]]);
  assert.strictEqual(r.status, 0); assert.strictEqual(r.stdout, G.canonical(ok(empty(8), [P('a', [0, 0, 2, 2])])) + '\n');
  assert.ok(G.read(JSON.parse(r.stdout)).ok);
});
t('the CLI creates, counts progress and census; refuses on exit 3; usage on exit 2', () => {
  assert.strictEqual(run(['create', '6']).stdout, G.canonical(empty(6)) + '\n');
  assert.strictEqual(run(['create', '6x']).status, 3);
  const I = ok(empty(4), [OL('h', [0, 0, 0, 1, 1, 2])]);
  assert.strictEqual(run(['progress'], [I, lot(4, [[0, 0, 0, 1, 'h']])]).stdout, G.canonical(G.progress(I, lot(4, [[0, 0, 0, 1, 'h']]))) + '\n');
  assert.strictEqual(run(['census'], [ok(empty(4), [P('a', [0, 0, 1, 2])])]).stdout, '{"labels":[["a",2]],"ok":true}\n');
  const bad = run(['apply'], [empty(4), [{ op: 'erase', id: 'z' }]]);
  assert.strictEqual(bad.status, 3); assert.deepStrictEqual(JSON.parse(bad.stderr), { ok: false, reason: 'id-unknown', at: 0 });
  assert.strictEqual(run(['apply']).status, 2);
  const h = run(['--help']); assert.strictEqual(h.status, 0); assert.ok(h.stdout.includes(G.EDGE));
});
t('the CLI judges the intent before it opens the second file', () => {
  const r = run(['apply'], [Object.assign(empty(4), { v: 2 }), '{']);
  assert.deepStrictEqual(JSON.parse(r.stderr).reason, 'intent-version');
});
t('the CLI reads 1.0 as 1', () => {
  const r = run(['apply'], ['{"v":1.0,"side":4.0,"outlines":[],"paint":[]}', '[{"op":"paint","label":"a","rect":[0,0.0,1,2e0]}]']);
  assert.strictEqual(r.status, 0); assert.strictEqual(r.stdout, G.canonical(ok(empty(4), [P('a', [0, 0, 1, 2])])) + '\n');
});
t('in a browser it hangs on window.ForestGifts', () => {
  const ctx = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'intent-layer.js'), 'utf8'), ctx);
  assert.strictEqual(typeof ctx.window.ForestGifts['intent-layer'].apply, 'function');
});

t('the reader runs no caller code: a getter at any judged place fails that place\'s own law, in the same order', () => {
  let ran = 0;
  const def = (o, k, v) => { Object.defineProperty(o, k, { get() { ran++; return v; }, enumerable: true }); return o; };
  const why = (r) => { assert.strictEqual(r.ok, false, JSON.stringify(r).slice(0, 200)); return [r.reason, r.at]; };
  const I = () => ({ v: 1, side: 8, outlines: [{ id: 'a', box: [0, 0, 0, 2, 2, 2] }], paint: [[0, 0, 2, 'yard']] });
  // the intent, law by law
  assert.deepStrictEqual(why(G.read(def(I(), 'v', 1))), ['intent-version', null]);
  assert.deepStrictEqual(why(G.read(def(I(), 'side', 8))), ['side-bad', null]);
  assert.deepStrictEqual(why(G.read(def(I(), 'outlines', I().outlines))), ['outlines-bad', null]);
  let x = I(); def(x.outlines, '0', { id: 'a', box: [0, 0, 0, 2, 2, 2] }); assert.deepStrictEqual(why(G.read(x)), ['outline-bad', 0]);
  x = I(); def(x.outlines[0], 'id', 'a'); assert.deepStrictEqual(why(G.read(x)), ['outline-bad', 0]);
  x = I(); def(x.outlines[0].box, '5', 2); assert.deepStrictEqual(why(G.read(x)), ['outline-bad', 0]);
  assert.deepStrictEqual(why(G.read(def(I(), 'paint', I().paint))), ['paint-bad', null]);
  x = I(); def(x.paint, '0', [0, 0, 2, 'yard']); assert.deepStrictEqual(why(G.read(x)), ['run-bad', 0]);
  x = I(); def(x.paint[0], '3', 'yard'); assert.deepStrictEqual(why(G.read(x)), ['run-bad', 0]);
  const hid = I(); Object.defineProperty(hid, 'extra', { value: 1, enumerable: false }); assert.deepStrictEqual(why(G.read(hid)), ['intent-bad', null]);
  const sym = I(); sym[Symbol('s')] = 1; assert.deepStrictEqual(why(G.read(sym)), ['intent-bad', null]);
  // the edits, edit by edit, each field by descriptor
  assert.deepStrictEqual(why(G.apply(I(), def([], '0', P('x', [0, 0, 1, 1])))), ['edit-bad', 0]);
  assert.deepStrictEqual(why(G.apply(I(), [def({ label: 'x', rect: [0, 0, 1, 1] }, 'op', 'paint')])), ['edit-bad', 0]);
  assert.deepStrictEqual(why(G.apply(I(), [def({ op: 'paint', rect: [0, 0, 1, 1] }, 'label', 'x')])), ['label-bad', 0]);
  assert.deepStrictEqual(why(G.apply(I(), [P('x', def([0, 0, 1, 1], '3', 1))])), ['rect-bad', 0]);
  assert.deepStrictEqual(why(G.apply(I(), [def({ op: 'outline', box: [0, 0, 0, 1, 1, 1] }, 'id', 'b')])), ['id-bad', 0]);
  assert.deepStrictEqual(why(G.apply(I(), [OL('b', def([0, 0, 0, 1, 1, 1], '0', 0))])), ['box-bad', 0]);
  const eh = P('x', [0, 0, 1, 1]); Object.defineProperty(eh, 'extra', { value: 1, enumerable: false });
  assert.deepStrictEqual(why(G.apply(I(), [eh])), ['edit-bad', 0]);
  // apply, progress and census work from the snapshot they judged: the caller's own map, slice and iterator never run
  const J = I();
  J.outlines.map = () => { ran++; return []; }; J.paint.map = () => { ran++; return []; };
  J.outlines[0].box.slice = () => { ran++; return [9, 9, 9, 9, 9, 9]; };
  J.paint[Symbol.iterator] = function* () { ran++; };
  const r = G.apply(J, [OL('b', [4, 4, 0, 5, 5, 1])]);
  assert.strictEqual(r.ok, true);
  assert.deepStrictEqual(r.intent.outlines, [{ id: 'a', box: [0, 0, 0, 2, 2, 2] }, { id: 'b', box: [4, 4, 0, 5, 5, 1] }]);
  assert.deepStrictEqual(r.intent.paint, [[0, 0, 2, 'yard']]);
  const L = lot(8, [[0, 0, 0, 1, 'h']]); L.solids.map = () => { ran++; return []; };
  assert.deepStrictEqual(G.progress(J, L), { ok: true, outlines: [{ id: 'a', blocks: 8, built: 1 }] });
  assert.deepStrictEqual(why(G.progress(J, def(lot(8), 'side', 8))), ['lattice-side-bad', null]);
  const L2 = lot(8, [[0, 0, 0, 1, 'h']]); def(L2.solids[0], '3', 1); assert.deepStrictEqual(why(G.progress(J, L2)), ['solid-bad', 0]);
  const L3 = lot(8); def(L3.ground[2], '1', 0); assert.deepStrictEqual(why(G.progress(J, L3)), ['ground-bad', [2, 1]]);
  assert.deepStrictEqual(G.census(J), { ok: true, labels: [['yard', 2]] });
  assert.strictEqual(ran, 0);
});
t('canonical serializes a plain value without running the caller\'s code, and answers null for anything else', () => {
  let ran = 0;
  assert.strictEqual(G.canonical({ get x() { ran++; return 7; } }), null);
  const a = [1]; a.map = () => ['99'];
  assert.strictEqual(G.canonical(a), '[1]');
  assert.strictEqual(G.canonical({ get x() { throw new Error('boom'); } }), null);
  assert.strictEqual(G.canonical([1, , 3]), null);
  assert.strictEqual(G.canonical({ b: [1, 'two', null, true], a: { y: 0.5 } }), '{"a":{"y":0.5},"b":[1,"two",null,true]}');
  assert.strictEqual(ran, 0);
});

for (const [name, fn] of tests) {
  try { fn(); passed++; } catch (e) { console.log('FAIL', name, '\n ', e.message.split('\n')[0]); }
}
console.log(passed + '/' + tests.length + ' passed');
process.exitCode = passed === tests.length ? 0 : 1;
