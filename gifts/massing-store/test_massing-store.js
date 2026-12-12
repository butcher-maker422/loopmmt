#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// test_massing-store.js — the battery: the workshop's edits (box, wing, bump-out, dormer, porch cut-in, courtyard,
// basement), every refusal by name and place, the bounds, the store, and the CLI.
'use strict';
const assert = require('assert');
const path = require('path');
const { spawnSync } = require('child_process');
const M = require(path.join(__dirname, 'massing-store.js'));

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; } catch (e) { fail++; process.stdout.write('FAIL ' + name + '\n  ' + (e && e.message) + '\n'); }
}
const B = (edits, over) => Object.assign({ v: 1, id: 'house', use: 'residence', frame: { side: 16, z: [-4, 24] }, edits }, over || {});
const box = (b) => ({ op: 'box', box: b });
const add = (b) => ({ op: 'add', box: b });
const cut = (b) => ({ op: 'cut', box: b });
const refused = (r, reason, at) => { assert.strictEqual(r.ok, false, JSON.stringify(r)); assert.deepStrictEqual([r.reason, r.at], [reason, at]); };

t('a box folds to one run a column, the order the lattice keeps', () => {
  const r = M.fold(B([box([2, 3, 0, 4, 5, 8])]));
  assert.ok(r.ok);
  assert.deepStrictEqual(r.runs, [[2, 3, 0, 8], [2, 4, 0, 8], [3, 3, 0, 8], [3, 4, 0, 8]]);
  assert.deepStrictEqual([r.cells, r.footprint, r.z], [32, [2, 3, 4, 5], [0, 8]]);
  assert.deepStrictEqual(r.frame, { side: 16, z: [-4, 24] });
});
t('a wing added beside the box joins it by a face', () => {
  const r = M.fold(B([box([0, 0, 0, 4, 4, 8]), add([4, 0, 0, 8, 2, 4])]));
  assert.deepStrictEqual([r.cells, r.footprint], [128 + 32, [0, 0, 8, 4]]);
});
t('a dormer on the roof merges into the columns below it: one run, not two touching', () => {
  const r = M.fold(B([box([0, 0, 0, 4, 4, 8]), add([1, 1, 8, 3, 2, 10])]));
  assert.deepStrictEqual(r.runs.filter(([rr, cc]) => rr === 1 && cc === 1), [[1, 1, 0, 10]]);
  assert.strictEqual(r.z[1], 10);
});
t('a porch cut-in takes a bite out of a corner', () => {
  const r = M.fold(B([box([0, 0, 0, 4, 4, 8]), cut([3, 0, 0, 4, 2, 4])]));
  assert.deepStrictEqual(r.runs.filter(([rr, cc]) => rr === 3 && cc === 0), [[3, 0, 4, 8]]);
  assert.strictEqual(r.cells, 128 - 8);
});
t('a courtyard cut through the middle leaves one piece around it', () => {
  const r = M.fold(B([box([0, 0, 0, 5, 5, 4]), cut([1, 1, 0, 4, 4, 4])]));
  assert.ok(r.ok);
  assert.strictEqual(r.cells, 100 - 36);
});
t('a cut through the middle of a column leaves two runs in that column', () => {
  const r = M.fold(B([box([0, 0, 0, 2, 1, 9]), cut([0, 0, 3, 1, 1, 5])]));
  assert.deepStrictEqual(r.runs, [[0, 0, 0, 3], [0, 0, 5, 9], [1, 0, 0, 9]]);
});
t('a basement goes below height zero', () => {
  const r = M.fold(B([box([0, 0, -4, 4, 4, 8])]));
  assert.deepStrictEqual(r.z, [-4, 8]);
});
t('a bump-out meeting the box only at an edge is a second piece: split', () => {
  refused(M.fold(B([box([0, 0, 0, 2, 2, 4]), add([2, 2, 0, 3, 3, 4])])), 'split', 1);
});
t('a bump-out meeting the box only at a height (stacked across a gap of none) is a second piece', () => {
  // the add sits on top of nothing: column (2, 0) beside the box at [4, 6) touches the box's [0, 4) only at z = 4
  refused(M.fold(B([box([0, 0, 0, 2, 2, 4]), add([2, 0, 4, 3, 1, 6])])), 'split', 1);
});
t('a cut that severs a wing is a split, named at the cut', () => {
  refused(M.fold(B([box([0, 0, 0, 1, 5, 2]), cut([0, 2, 0, 1, 3, 2])])), 'split', 1);
});
t('a cut that takes everything leaves the building empty', () => {
  refused(M.fold(B([box([0, 0, 0, 2, 2, 2]), cut([0, 0, 0, 2, 2, 2])])), 'empty', 1);
});
t('edits that change nothing are refused: an add inside, a cut outside', () => {
  refused(M.fold(B([box([0, 0, 0, 4, 4, 4]), add([1, 1, 1, 2, 2, 2])])), 'add-nothing', 1);
  refused(M.fold(B([box([0, 0, 0, 4, 4, 4]), cut([5, 5, 0, 6, 6, 1])])), 'cut-nothing', 1);
});
t('an add that is partly new lands', () => {
  assert.ok(M.fold(B([box([0, 0, 0, 4, 4, 4]), add([3, 3, 0, 5, 5, 4])])).ok);
});
t('off-site, the lowest block stands at zero or below: off-ground, named at the last edit', () => {
  refused(M.fold(B([box([0, 0, 1, 2, 2, 4])])), 'off-ground', 0);
  refused(M.fold(B([box([0, 0, 0, 2, 2, 4]), add([0, 0, 4, 2, 2, 6]), cut([0, 0, 0, 2, 2, 1])])), 'off-ground', 2);
  assert.ok(M.fold(B([box([0, 0, -1, 2, 2, 0])])).ok);
});
t('the first edit is the box, and only the first', () => {
  refused(M.fold(B([add([0, 0, 0, 1, 1, 1])])), 'first-not-box', 0);
  refused(M.fold(B([box([0, 0, 0, 1, 1, 1]), box([0, 0, 0, 2, 2, 2])])), 'box-not-first', 1);
});
t('boxes are half-open, non-empty, whole numbers, inside the frame', () => {
  refused(M.fold(B([box([0, 0, 0, 0, 1, 1])])), 'edit-bad', 0);
  refused(M.fold(B([box([0, 0, 0, 1, 1, 1.5])])), 'edit-bad', 0);
  refused(M.fold(B([box([0, 0, 0, 1, 1])])), 'edit-bad', 0);
  refused(M.fold(B([box([0, 0, 0, 17, 1, 1])])), 'box-outside', 0);
  refused(M.fold(B([box([0, 0, -5, 1, 1, 1])])), 'box-outside', 0);
  refused(M.fold(B([box([0, 0, 0, 1, 1, 25])])), 'box-outside', 0);
  assert.ok(M.fold(B([box([0, 0, -4, 16, 16, 24])])).ok);
});
t('an edit is exactly {op, box} with a known op', () => {
  refused(M.fold(B([{ op: 'box', box: [0, 0, 0, 1, 1, 1], why: 1 }])), 'edit-bad', 0);
  refused(M.fold(B([box([0, 0, 0, 1, 1, 1]), { op: 'grow', box: [0, 0, 0, 2, 2, 2] }])), 'edit-bad', 1);
});
t('the building\'s fields: closed keys, version, id, use, frame, edits', () => {
  refused(M.fold(Object.assign(B([box([0, 0, 0, 1, 1, 1])]), { roof: 'gable' })), 'building-bad', null);
  refused(M.fold(null), 'building-bad', null);
  refused(M.fold(B([box([0, 0, 0, 1, 1, 1])], { v: 2 })), 'building-version', null);
  refused(M.fold(B([box([0, 0, 0, 1, 1, 1])], { id: 'ground' })), 'id-bad', null);
  refused(M.fold(B([box([0, 0, 0, 1, 1, 1])], { id: 'House' })), 'id-bad', null);
  refused(M.fold(B([box([0, 0, 0, 1, 1, 1])], { use: 'castle' })), 'use-bad', null);
  refused(M.fold(B([], {})), 'edits-bad', null);
  refused(M.fold(B(new Array(65).fill(box([0, 0, 0, 1, 1, 1])))), 'edits-bad', null);
});
t('the frame: side 1 to 128, z from at most 0 down to -32, up to 1 to 128', () => {
  const f = (frame) => M.fold(B([box([0, 0, 0, 1, 1, 1])], { frame }));
  refused(f({ side: 0, z: [0, 4] }), 'frame-bad', 'side');
  refused(f({ side: 129, z: [0, 4] }), 'frame-bad', 'side');
  refused(f({ side: 4, z: [1, 4] }), 'frame-bad', 'z');
  refused(f({ side: 4, z: [-33, 4] }), 'frame-bad', 'z');
  refused(f({ side: 4, z: [0, 0] }), 'frame-bad', 'z');
  refused(f({ side: 4, z: [0, 129] }), 'frame-bad', 'z');
  refused(f({ side: 4, z: [0, 4], x: 1 }), 'frame-bad', null);
  assert.ok(f({ side: 128, z: [-32, 128] }).ok);
});
t('cells are bounded per building: 65,536 lands, one more is refused at the edit that crosses', () => {
  const big = { side: 128, z: [0, 128] };
  assert.strictEqual(M.fold(B([box([0, 0, 0, 64, 64, 16])], { frame: big })).cells, 65536);
  refused(M.fold(B([box([0, 0, 0, 64, 64, 16]), add([64, 0, 0, 65, 1, 1])], { frame: big })), 'cells-over', 1);
  refused(M.fold(B([box([0, 0, 0, 64, 64, 17])], { frame: big })), 'cells-over', 0);
});
t('the cell count after a cut is the cells left, so a cut can bring a big building back under', () => {
  const big = { side: 128, z: [0, 128] };
  const r = M.fold(B([box([0, 0, 0, 64, 64, 16]), cut([0, 0, 15, 64, 64, 16]), add([64, 0, 0, 65, 1, 1])], { frame: big }));
  assert.strictEqual(r.cells, 65536 - 4096 + 1);
});
const S = (buildings) => ({ v: 1, buildings });
const H = (id, b) => B([box(b || [0, 0, 0, 2, 2, 2])], { id });
t('a store folds every building and lists them by id, with the totals', () => {
  const r = M.store(S([H('shed', [0, 0, 0, 1, 1, 1]), H('barn.1')]));
  assert.deepStrictEqual(r.buildings.map((b) => b.id), ['barn.1', 'shed']);
  assert.deepStrictEqual([r.count, r.cells], [2, 9]);
  assert.deepStrictEqual(M.store(S([])), { ok: true, buildings: [], count: 0, cells: 0 });
});
t('a store names a bad building by its index, and the edit inside it', () => {
  refused(M.store(S([H('a'), B([box([0, 0, 0, 1, 1, 1]), add([0, 0, 0, 1, 1, 1])], { id: 'b' })])), 'add-nothing', [1, 1]);
  refused(M.store(S([H('a'), B([box([0, 0, 0, 1, 1, 1])], { use: 'x', id: 'b' })])), 'use-bad', [1]);
  refused(M.store(S([H('a'), H('a')])), 'id-duplicate', [1]);
});
t('a store is bounded: 64 buildings, 1,048,576 cells', () => {
  refused(M.store(S(Array.from({ length: 65 }, (_, i) => H('h' + i)))), 'store-over', null);
  assert.strictEqual(M.store(S(Array.from({ length: 64 }, (_, i) => H('h' + i)))).count, 64);
  const big = (id) => B([box([0, 0, 0, 64, 64, 16])], { id, frame: { side: 128, z: [0, 128] } });
  assert.strictEqual(M.store(S(Array.from({ length: 16 }, (_, i) => big('b' + i)))).cells, 1048576);
  refused(M.store(S(Array.from({ length: 16 }, (_, i) => big('b' + i)).concat([H('x', [0, 0, 0, 1, 1, 1])]))), 'store-cells-over', [16]);
  refused(M.store({ v: 1, buildings: [], x: 1 }), 'store-bad', null);
  refused(M.store({ v: 2, buildings: [] }), 'store-version', null);
  refused(M.store({ v: 1, buildings: {} }), 'store-bad', null);
});
t('fold is pure: the same building twice gives the same canonical answer, and the input is not changed', () => {
  const b = B([box([0, 0, 0, 4, 4, 8]), cut([1, 1, 0, 3, 3, 2])]);
  const before = JSON.stringify(b);
  assert.strictEqual(M.canonical(M.fold(b)), M.canonical(M.fold(JSON.parse(before))));
  assert.strictEqual(JSON.stringify(b), before);
});
t('the runs it gives are what the lattice gift calls solids, less the owner: disjoint, never touching, in order', () => {
  const r = M.fold(B([box([0, 0, 0, 6, 6, 6]), cut([2, 2, 2, 4, 4, 4]), add([0, 0, 6, 1, 6, 9]), cut([5, 0, 1, 6, 6, 3])]));
  for (let i = 1; i < r.runs.length; i++) {
    const [a, b] = [r.runs[i - 1], r.runs[i]];
    const ka = a[0] * 16 + a[1], kb = b[0] * 16 + b[1];
    assert.ok(ka < kb || (ka === kb && a[3] < b[2]), JSON.stringify([a, b]));
  }
});
// ---- Outside Read the-plat-massing-store/1 (Codex, 20 Nov 2026): each finding's case, held ----
const B1 = () => ({ v: 1, id: 'a', use: 'barn', frame: { side: 1, z: [0, 1] }, edits: [box([0, 0, 0, 1, 1, 1])] });
// kills: the edit's place in the list judged before its shape, so a malformed box is refused as first-not-box
t('read 1 #1: an edit\'s shape comes before its place in the list, and its place before the frame', () => {
  const b = B1(); b.edits = [add([])];
  refused(M.fold(b), 'edit-bad', 0);
  const c = B1(); c.edits.push(box([])); refused(M.fold(c), 'edit-bad', 1);
  const d = B1(); d.edits.push(box([0, 0, 0, 1, 1, 0.5])); refused(M.fold(d), 'edit-bad', 1);
  const e = B1(); e.edits = [add([0, 0, 0, 2, 2, 2])]; refused(M.fold(e), 'first-not-box', 0);
  const f = B1(); f.edits.push(box([0, 0, 0, 2, 2, 2])); refused(M.fold(f), 'box-not-first', 1);
});
// kills: the store's version judged before its shape, so a store with no building list is refused as store-version
t('read 1 #2: a store\'s shape comes before its version', () => {
  refused(M.store({ v: 2, buildings: null }), 'store-bad', null);
  refused(M.store({ v: 2, buildings: [] }), 'store-version', null);
});
// kills: a box read with a hole-skipping every(), so a sparse box folds to NaN cells
t('read 1 #3: a hole in a box is a missing number, refused, never a NaN answer', () => {
  const b = B1(); delete b.edits[0].box[5];
  refused(M.fold(b), 'edit-bad', 0);
  refused(M.store({ v: 1, buildings: [b] }), 'edit-bad', [0, 0]);
});
t('read 1 #4: a whole number spelled 1.0 or 1e0 in JSON is the same number', () => {
  const r = M.fold(JSON.parse('{"v":1.0,"id":"a","use":"barn","frame":{"side":1.0,"z":[0,1]},"edits":[{"op":"box","box":[0,0,0,1,1,1e0]}]}'));
  assert.deepStrictEqual([r.ok, r.cells], [true, 1]);
});

function cli(args, file, doc) {
  if (file) require('fs').writeFileSync(file, typeof doc === 'string' ? doc : JSON.stringify(doc));
  return spawnSync(process.execPath, [path.join(__dirname, 'massing-store.js'), ...args], { encoding: 'utf8' });
}
t('the reader runs no caller code: a getter at any judged place fails that place\'s own law, in the same order', () => {
  let ran = 0;
  const get = (v) => ({ get() { ran++; return v; }, enumerable: true });
  const base = () => B([box([0, 0, 0, 2, 2, 2])]);
  const at = (o, k, v) => { Object.defineProperty(o, k, get(v)); return o; };
  refused(M.fold(at(base(), 'v', 1)), 'building-version', null);
  refused(M.fold(at(base(), 'id', 'house')), 'id-bad', null);
  refused(M.fold(at(base(), 'use', 'residence')), 'use-bad', null);
  refused(M.fold(at(base(), 'frame', { side: 16, z: [-4, 24] })), 'frame-bad', null);
  let b = base(); at(b.frame, 'side', 16); refused(M.fold(b), 'frame-bad', 'side');
  b = base(); at(b.frame.z, '1', 24); refused(M.fold(b), 'frame-bad', 'z');
  refused(M.fold(at(base(), 'edits', [box([0, 0, 0, 2, 2, 2])])), 'edits-bad', null);
  b = base(); at(b.edits, '0', box([0, 0, 0, 2, 2, 2])); refused(M.fold(b), 'edit-bad', 0);
  b = base(); at(b.edits[0], 'op', 'box'); refused(M.fold(b), 'edit-bad', 0);
  b = base(); at(b.edits[0].box, '5', 2); refused(M.fold(b), 'edit-bad', 0);
  const hidden = base(); Object.defineProperty(hidden, 'extra', { value: 1, enumerable: false });
  refused(M.fold(hidden), 'building-bad', null);
  const sym = base(); sym[Symbol('s')] = 1; refused(M.fold(sym), 'building-bad', null);
  refused(M.store(at({ v: 1 }, 'buildings', [base()])), 'store-bad', null);
  const L = [base()]; at(L, '0', base()); refused(M.store({ v: 1, buildings: L }), 'building-bad', [0]);
  const it = [0, 0, 0, 2, 2, 2]; it[Symbol.iterator] = function* () { ran++; yield* [0, 0, 0, 9, 9, 9]; };
  const r = M.fold(B([{ op: 'box', box: it }]));
  assert.strictEqual(r.ok, true); assert.strictEqual(r.cells, 8);
  assert.strictEqual(ran, 0);
  assert.strictEqual(M.fold(base()).ok, true);
});
t('canonical serializes a plain value without running the caller\'s code, and answers null for anything else', () => {
  let ran = 0;
  assert.strictEqual(M.canonical({ get x() { ran++; return 7; } }), null);
  const a = [1]; a.map = () => ['99'];
  assert.strictEqual(M.canonical(a), '[1]');
  assert.strictEqual(M.canonical({ get x() { throw new Error('boom'); } }), null);
  assert.strictEqual(M.canonical([1, , 3]), null);
  assert.strictEqual(M.canonical({ b: [1, 'two', null, true], a: { y: 0.5 } }), '{"a":{"y":0.5},"b":[1,"two",null,true]}');
  assert.strictEqual(ran, 0);
});
t('CLI: fold and store print canonical JSON, exit 0; a refusal is one line on stderr, exit 3; usage exit 2', () => {
  const os = require('os');
  const f = path.join(os.tmpdir(), 'massing-store-test-' + process.pid + '.json');
  try {
    let r = cli(['fold', f], f, B([box([0, 0, 0, 1, 1, 1])]));
    assert.strictEqual(r.status, 0);
    assert.strictEqual(r.stdout, M.canonical(M.fold(B([box([0, 0, 0, 1, 1, 1])]))) + '\n');
    r = cli(['store', f], f, S([H('a')]));
    assert.strictEqual(r.status, 0);
    r = cli(['fold', f], f, B([add([0, 0, 0, 1, 1, 1])]));
    assert.deepStrictEqual([r.status, JSON.parse(r.stderr).reason], [3, 'first-not-box']);
    r = cli(['fold', f], f, '{not json');
    assert.deepStrictEqual([r.status, JSON.parse(r.stderr).reason], [3, 'unreadable']);
    assert.strictEqual(cli(['grow', f]).status, 2);
    assert.strictEqual(cli(['fold']).status, 2);
    assert.strictEqual(cli([]).status, 2);
    assert.strictEqual(cli(['--help']).status, 0);
  } finally { try { require('fs').unlinkSync(f); } catch (e) { /* gone */ } }
});
t('the edge says what it does not do', () => {
  assert.ok(/does NOT place it in a lot/.test(M.EDGE));
});

process.stdout.write('test_massing-store: ' + pass + ' passed, ' + fail + ' failed\n');
process.exitCode = fail ? 1 : 0;
