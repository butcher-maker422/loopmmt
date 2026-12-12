#!/usr/bin/env node
/* test_lattice.js — the lattice gift's battery. node test_lattice.js ; exit 0 when every test passes.
   Oracles: the plan's own numbers (a quarter acre is 32 a side, 100 acres 636), arithmetic done here by other means,
   physics of a column (what is under the ground is ground), and the contract's named refusals; never the gift
   restating itself. LATTICE_UNDER_TEST points the battery at another build (the kill sheet's mutants). */
'use strict';
const assert = require('assert');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const GIFT = process.env.LATTICE_UNDER_TEST || path.join(__dirname, 'lattice.js');
const L = require(GIFT);

let passed = 0;
const failed = [];
function test(name, fn) { try { fn(); passed++; } catch (e) { failed.push(name + ': ' + e.message); } }
function ok(res) { assert.ok(res && res.ok, JSON.stringify(res)); return res; }
function refused(res, reason) { assert.ok(res && res.ok === false, 'expected a refusal, got ' + JSON.stringify(res)); assert.strictEqual(res.reason, reason); return res; }
function make(spec) { return ok(L.create(spec)).lattice; }
function act(lat, edits) { return ok(L.apply(lat, edits)).lattice; }

/* ---------- the lot's side ---------- */
test('a quarter acre is 32 blocks a side, 1.21% over (plan v42 §3.3)', () => {
  const r = ok(L.lotSide({ area: '1/4', unit: 'acre' }));
  assert.strictEqual(r.side, 32); assert.strictEqual(r.trueAreaM2, '1024'); assert.strictEqual(r.deltaBp, 121);
});
test('100 acres is 636 a side, 0.05% under (plan v42 §3.3)', () => {
  const r = ok(L.lotSide({ area: '100', unit: 'acre' }));
  assert.strictEqual(r.side, 636); assert.strictEqual(r.deltaBp, -5);
});
test('the acre is the international foot squared times 43,560, exactly', () => {
  // (381/1250)^2 * 43560 = 381^2 * 43560 / 1250^2, reduced by hand: 145161*43560 = 6323213160; 1562500 = 1250^2
  const n = 381n * 381n * 43560n, d = 1250n * 1250n;
  const g = (a, b) => (b ? g(b, a % b) : a);
  const k = g(n, d);
  assert.strictEqual(`${n / k}/${d / k}`, L.ACRE.join('/'));
});
test('the area of a quarter acre is stated exactly', () => {
  assert.strictEqual(ok(L.lotSide({ area: '1/4', unit: 'acre' })).areaM2, '158080329/156250');
});
test('a root exactly half-way goes to the larger side', () => {
  assert.strictEqual(ok(L.lotSide({ area: '9/4', unit: 'm2' })).side, 2);        // sqrt = 1.5
  assert.strictEqual(ok(L.lotSide({ area: '1/4', unit: 'm2' })).side, 1);        // sqrt = 0.5
  assert.strictEqual(ok(L.lotSide({ area: '1681/4', unit: 'm2' })).side, 21);    // sqrt = 20.5
});
test('just under and just over a half-way square', () => {
  assert.strictEqual(ok(L.lotSide({ area: '1680/4', unit: 'm2' })).side, 20);    // 420 < 420.25
  assert.strictEqual(ok(L.lotSide({ area: '421', unit: 'm2' })).side, 21);
});
test('a perfect square is its own root, delta 0', () => {
  const r = ok(L.lotSide({ area: '1024', unit: 'm2' }));
  assert.strictEqual(r.side, 32); assert.strictEqual(r.delta, '0'); assert.strictEqual(r.deltaBp, 0);
});
test('exactness where a float rounds wrong: just under a half-way square', () => {
  // A = (4095.5)^2 - 1/2^42: exactly 4095 is nearest, but as a double A rounds onto the half-way square and Math.round says 4096
  const K = 2n ** 40n, num = (8191n ** 2n) * K - 1n, den = 4n * K;
  assert.strictEqual(Math.round(Math.sqrt(Number(num) / Number(den))), 4096);      // the float answer, wrong
  assert.strictEqual(ok(L.lotSide({ area: `${num}/${den}`, unit: 'm2' })).side, 4095);
});
test('a lot past the resource bound is refused', () => {
  refused(L.lotSide({ area: String(4097 * 4097), unit: 'm2' }), 'side-beyond-limit');
});
test("a tenant's cap refuses a larger area, in any unit", () => {
  refused(L.lotSide({ area: '101', unit: 'acre', cap: { area: '100', unit: 'acre' } }), 'area-over-cap');
  ok(L.lotSide({ area: '100', unit: 'acre', cap: { area: '100', unit: 'acre' } }));
  refused(L.lotSide({ area: '404686', unit: 'm2', cap: { area: '100', unit: 'acre' } }), 'area-over-cap'); // 100 ac = 404685.64 m2
  ok(L.lotSide({ area: '404685', unit: 'm2', cap: { area: '100', unit: 'acre' } }));
  refused(L.lotSide({ area: '1', unit: 'acre', cap: { area: 'x', unit: 'acre' } }), 'cap-malformed');
});
test('lotSide refuses bad inputs by name', () => {
  refused(L.lotSide(null), 'inputs-not-object');
  refused(L.lotSide({ area: '0', unit: 'm2' }), 'area-not-positive-rational');
  refused(L.lotSide({ area: '-1', unit: 'm2' }), 'area-not-positive-rational');
  refused(L.lotSide({ area: '1.5', unit: 'm2' }), 'area-not-positive-rational');
  refused(L.lotSide({ area: '1/0', unit: 'm2' }), 'area-not-positive-rational');
  refused(L.lotSide({ area: '1', unit: 'hectare' }), 'unit-unknown');
});

/* ---------- one occupancy function ---------- */
test('under the ground is ground, above it is air, until something is built', () => {
  const lat = make({ side: 3, zMin: -4, zMax: 8, ground: 2 });
  assert.strictEqual(ok(L.occupant(lat, 1, 1, -4)).owner, 'ground');
  assert.strictEqual(ok(L.occupant(lat, 1, 1, 1)).owner, 'ground');
  assert.strictEqual(ok(L.occupant(lat, 1, 1, 2)).owner, null);
  const b = act(lat, { op: 'fill', r: 1, c: 1, lo: 2, hi: 6, owner: 'house' });
  assert.strictEqual(ok(L.occupant(b, 1, 1, 2)).owner, 'house');
  assert.strictEqual(ok(L.occupant(b, 1, 1, 5)).owner, 'house');
  assert.strictEqual(ok(L.occupant(b, 1, 1, 6)).owner, null);
  assert.strictEqual(ok(L.occupant(b, 0, 1, 2)).owner, null);
});
test('a basin may be dug below the datum, and a column may hold no ground at all', () => {
  const lat = act(make({ side: 2, zMin: -5, zMax: 5 }), [{ op: 'ground', r: 0, c: 0, h: -3 }, { op: 'ground', r: 1, c: 1, h: -5 }]);
  assert.strictEqual(ok(L.occupant(lat, 0, 0, -4)).owner, 'ground');
  assert.strictEqual(ok(L.occupant(lat, 0, 0, -3)).owner, null);
  assert.strictEqual(ok(L.occupant(lat, 1, 1, -5)).owner, null);
  assert.deepStrictEqual(ok(L.column(lat, 1, 1)).runs, []);
});
test('column lists the ground first, then the solids in order', () => {
  const lat = act(make({ side: 1, zMin: 0, zMax: 20, ground: 3 }), [
    { op: 'fill', r: 0, c: 0, lo: 10, hi: 12, owner: 'barn' }, { op: 'fill', r: 0, c: 0, lo: 4, hi: 6, owner: 'house' }]);
  assert.deepStrictEqual(ok(L.column(lat, 0, 0)).runs, [[0, 3, 'ground'], [4, 6, 'house'], [10, 12, 'barn']]);
});
test('top is one above the highest filled block, or the ground', () => {
  const lat = make({ side: 2, zMin: -2, zMax: 10, ground: 1 });
  assert.strictEqual(ok(L.top(lat, 0, 0)).z, 1);
  assert.strictEqual(ok(L.top(act(lat, { op: 'fill', r: 0, c: 0, lo: 5, hi: 7, owner: 'tower' }), 0, 0)).z, 7);
});
test('readers refuse a cell outside the lot and a height outside the band', () => {
  const lat = make({ side: 2, zMin: 0, zMax: 4 });
  refused(L.occupant(lat, 2, 0, 0), 'cell-outside-lot');
  refused(L.occupant(lat, -1, 0, 0), 'cell-outside-lot');
  refused(L.occupant(lat, 0, 0, 4), 'z-outside-band');
  refused(L.occupant(lat, 0, 0, 1.5), 'z-outside-band');
  refused(L.column(lat, 0, 2), 'cell-outside-lot');
  refused(L.top(lat, 0, 2), 'cell-outside-lot');
});

/* ---------- the two grains ---------- */
test('a story is four blocks, and story numbers floor below the datum', () => {
  const s = (z) => ok(L.story(z)).story;
  assert.deepStrictEqual([0, 3, 4, 7, 8, -1, -4, -5, -8, -9].map(s), [0, 0, 1, 1, 2, -1, -1, -2, -2, -3]);
  assert.strictEqual(L.STORY, 4);
});
test('storyBox names the 4 x 4 x 4 box, below the datum included', () => {
  assert.deepStrictEqual(ok(L.storyBox(0, 0, 0)), { ok: true, r: [0, 4], c: [0, 4], z: [0, 4] });
  assert.deepStrictEqual(ok(L.storyBox(1, 2, -1)), { ok: true, r: [4, 8], c: [8, 12], z: [-4, 0] });
  refused(L.storyBox(0, 0, 0.5), 'story-not-int');
});
test('every block lies in exactly the story box its story numbers name', () => {
  for (let z = -9; z <= 9; z++) {
    const k = ok(L.story(z)).story, box = ok(L.storyBox(0, 0, k)).z;
    assert.ok(box[0] <= z && z < box[1], `z=${z}`);
  }
});

/* ---------- edits ---------- */
test('a fill into the ground is refused with the first height', () => {
  const lat = make({ side: 1, zMin: 0, zMax: 9, ground: 3 });
  const r = refused(L.apply(lat, { op: 'fill', r: 0, c: 0, lo: 2, hi: 5, owner: 'house' }), 'fill-into-ground');
  assert.strictEqual(r.z, 2); assert.strictEqual(r.index, 0);
});
test('a fill into a solid names the height and the owner it met', () => {
  const lat = act(make({ side: 1, zMin: 0, zMax: 9 }), { op: 'fill', r: 0, c: 0, lo: 4, hi: 6, owner: 'barn' });
  const r = refused(L.apply(lat, { op: 'fill', r: 0, c: 0, lo: 2, hi: 5, owner: 'house' }), 'fill-into-solid');
  assert.strictEqual(r.z, 4); assert.strictEqual(r.owner, 'barn');
});
test('raising the ground into a solid is refused; lowering it under one is allowed', () => {
  const lat = act(make({ side: 1, zMin: 0, zMax: 9, ground: 2 }), { op: 'fill', r: 0, c: 0, lo: 3, hi: 5, owner: 'deck' });
  const r = refused(L.apply(lat, { op: 'ground', r: 0, c: 0, h: 4 }), 'ground-into-solid');
  assert.strictEqual(r.z, 3); assert.strictEqual(r.owner, 'deck');
  ok(L.apply(lat, { op: 'ground', r: 0, c: 0, h: 3 }));                   // up to the solid's foot
  const low = act(lat, { op: 'ground', r: 0, c: 0, h: 0 });              // the deck now stands on air: support is not the lattice's rule
  assert.strictEqual(ok(L.occupant(low, 0, 0, 3)).owner, 'deck');
});
test('clear empties only its owner, and splits a run', () => {
  let lat = act(make({ side: 1, zMin: 0, zMax: 12 }), [
    { op: 'fill', r: 0, c: 0, lo: 0, hi: 6, owner: 'house' }, { op: 'fill', r: 0, c: 0, lo: 6, hi: 9, owner: 'roof' }]);
  lat = act(lat, { op: 'clear', r: 0, c: 0, lo: 2, hi: 8, owner: 'house' });
  assert.deepStrictEqual(ok(L.column(lat, 0, 0)).runs, [[0, 2, 'house'], [6, 9, 'roof']]);
  refused(L.apply(lat, { op: 'clear', r: 0, c: 0, lo: 2, hi: 6, owner: 'house' }), 'clear-nothing');
  refused(L.apply(lat, { op: 'clear', r: 0, c: 0, lo: 0, hi: 12, owner: 'barn' }), 'clear-nothing');
});
test('no-op edits are refused, so a caller never mistakes nothing for something', () => {
  const lat = make({ side: 1, zMin: 0, zMax: 4, ground: 1 });
  refused(L.apply(lat, { op: 'ground', r: 0, c: 0, h: 1 }), 'ground-unchanged');
});
test('edits refuse malformed input by name', () => {
  const lat = make({ side: 2, zMin: 0, zMax: 8 });
  const f = (e) => L.apply(lat, e);
  refused(f(5), 'edit-not-object');
  refused(f({ op: 'paint', r: 0, c: 0 }), 'edit-op-unknown');
  refused(f({ op: 'fill', r: '0', c: 0, lo: 0, hi: 1, owner: 'a' }), 'cell-not-int');
  refused(f({ op: 'fill', r: 0, c: 2, lo: 0, hi: 1, owner: 'a' }), 'cell-outside-lot');
  refused(f({ op: 'ground', r: 0, c: 0, h: 1.5 }), 'h-not-int');
  refused(f({ op: 'ground', r: 0, c: 0, h: 9 }), 'h-out-of-band');
  refused(f({ op: 'fill', r: 0, c: 0, lo: 0, hi: 1.5, owner: 'a' }), 'run-not-int');
  refused(f({ op: 'fill', r: 0, c: 0, lo: 3, hi: 3, owner: 'a' }), 'run-empty');
  refused(f({ op: 'fill', r: 0, c: 0, lo: 7, hi: 9, owner: 'a' }), 'run-out-of-band');
  refused(f({ op: 'fill', r: 0, c: 0, lo: 0, hi: 1, owner: 'A House' }), 'owner-malformed');
  refused(f({ op: 'fill', r: 0, c: 0, lo: 0, hi: 1, owner: '' }), 'owner-malformed');
  refused(f({ op: 'fill', r: 0, c: 0, lo: 0, hi: 1, owner: 'ground' }), 'owner-reserved');
});
test('a column holds at most RUNS_MAX solid runs', () => {
  let lat = make({ side: 1, zMin: 0, zMax: 1000 });
  const edits = [];
  for (let i = 0; i < L.RUNS_MAX; i++) edits.push({ op: 'fill', r: 0, c: 0, lo: 2 * i, hi: 2 * i + 1, owner: 'a' });
  lat = act(lat, edits);
  refused(L.apply(lat, { op: 'fill', r: 0, c: 0, lo: 900, hi: 901, owner: 'a' }), 'column-runs-beyond-limit');
  ok(L.apply(lat, { op: 'fill', r: 0, c: 0, lo: 1, hi: 2, owner: 'a' }));   // filling a gap merges two runs into one
});

/* ---------- an act is atomic, and nothing is changed in place ---------- */
test('an act with a refused edit changes nothing, and names the edit', () => {
  const lat = make({ side: 2, zMin: 0, zMax: 8, ground: 1 });
  const before = L.canonical(lat);
  const r = refused(L.apply(lat, [{ op: 'fill', r: 0, c: 0, lo: 1, hi: 3, owner: 'a' }, { op: 'ground', r: 1, c: 1, h: 1 }]), 'ground-unchanged');
  assert.strictEqual(r.index, 1);
  assert.strictEqual(L.canonical(lat), before);
});
test('apply returns a new lattice and leaves the old one as it was', () => {
  const lat = make({ side: 2, zMin: 0, zMax: 8, ground: 1 });
  const before = L.canonical(lat);
  const next = act(lat, [{ op: 'ground', r: 0, c: 1, h: 4 }, { op: 'fill', r: 1, c: 0, lo: 2, hi: 5, owner: 'a' }]);
  assert.strictEqual(L.canonical(lat), before);
  assert.notStrictEqual(L.canonical(next), before);
  act(next, { op: 'clear', r: 1, c: 0, lo: 2, hi: 3, owner: 'a' });
  assert.strictEqual(ok(L.column(next, 1, 0)).runs.length, 2);              // next unchanged by its successor
});
test('replay folds acts and names the act that refused', () => {
  const g = { side: 2, zMin: 0, zMax: 8 };
  const acts = [{ op: 'fill', r: 0, c: 0, lo: 0, hi: 2, owner: 'a' }, [{ op: 'fill', r: 0, c: 0, lo: 2, hi: 3, owner: 'b' }], { op: 'fill', r: 0, c: 0, lo: 1, hi: 4, owner: 'c' }];
  const r = refused(L.replay(g, acts), 'fill-into-solid');
  assert.strictEqual(r.act, 2); assert.strictEqual(r.index, 0);
  refused(L.replay({ side: 0, zMin: 0, zMax: 1 }, []), 'side-not-positive-int');
  assert.strictEqual(L.replay({ side: 0, zMin: 0, zMax: 1 }, []).act, -1);
});
test('the same acts make the same bytes, twice', () => {
  const g = { side: 3, zMin: -2, zMax: 9, ground: [[0, 1, 2], [1, -2, 3], [9, 0, 0]] };
  const acts = [[{ op: 'fill', r: 0, c: 0, lo: 0, hi: 4, owner: 'house' }], { op: 'ground', r: 1, c: 1, h: 0 }];
  assert.strictEqual(L.canonical(ok(L.replay(g, acts)).lattice), L.canonical(ok(L.replay(g, acts)).lattice));
});

/* ---------- conservation ---------- */
test('census counts every filled block, and edits move it by exactly their size', () => {
  let lat = make({ side: 2, zMin: -3, zMax: 10, ground: [[0, 1], [2, -3]] });
  assert.deepStrictEqual(ok(L.census(lat)), { ok: true, ground: 3 + 4 + 5 + 0, solids: {} });
  lat = act(lat, [{ op: 'fill', r: 1, c: 1, lo: 0, hi: 5, owner: 'b' }, { op: 'fill', r: 0, c: 0, lo: 2, hi: 4, owner: 'a' }]);
  assert.deepStrictEqual(ok(L.census(lat)).solids, { a: 2, b: 5 });
  lat = act(lat, { op: 'clear', r: 1, c: 1, lo: 1, hi: 3, owner: 'b' });
  assert.deepStrictEqual(ok(L.census(lat)).solids, { a: 2, b: 3 });
  lat = act(lat, { op: 'ground', r: 1, c: 1, h: -1 });
  assert.strictEqual(ok(L.census(lat)).ground, 12 + 2);
});

/* ---------- the canonical string ---------- */
test('the canonical string has fixed keys, no spaces, sorted merged runs', () => {
  let lat = make({ side: 2, zMin: 0, zMax: 9 });
  lat = act(lat, [{ op: 'fill', r: 1, c: 0, lo: 5, hi: 6, owner: 'b' }, { op: 'fill', r: 0, c: 1, lo: 0, hi: 2, owner: 'a' },
    { op: 'fill', r: 0, c: 1, lo: 2, hi: 3, owner: 'a' }, { op: 'fill', r: 0, c: 1, lo: 3, hi: 4, owner: 'b' }]);
  assert.strictEqual(L.canonical(lat), '{"v":1,"side":2,"z":[0,9],"ground":[[0,0],[0,0]],"solids":[[0,1,0,3,"a"],[0,1,3,4,"b"],[1,0,5,6,"b"]]}');
});
test('parse round-trips the canonical string, and refuses anything else', () => {
  const lat = act(make({ side: 2, zMin: 0, zMax: 9, ground: 1 }), { op: 'fill', r: 1, c: 1, lo: 2, hi: 4, owner: 'a' });
  const text = L.canonical(lat);
  assert.strictEqual(L.canonical(ok(L.parse(text)).lattice), text);
  refused(L.parse('{'), 'lattice-not-json');
  refused(L.parse(text.replace(',', ', ')), 'lattice-not-canonical');
  refused(L.parse(text.replace('"solids":[[1,1,2,4,"a"]]', '"solids":[[1,1,2,3,"a"],[1,1,3,4,"a"]]')), 'lattice-not-canonical');
  refused(L.parse(text.replace('[1,1,2,4,"a"]', '[1,1,0,4,"a"]')), 'lattice-run');           // a run inside the ground
  refused(L.parse(text.replace('[1,1,2,4,"a"]', '[1,1,2,4,"ground"]')), 'lattice-run');
  refused(L.parse(text.replace('"v":1', '"v":2')), 'lattice-version');
  refused(L.parse(text.replace('[[1,1],[1,1]]', '[[1,1],[1,10]]')), 'lattice-ground');
  refused(L.parse(text.replace('[1,1,2,4,"a"]', '[2,1,2,4,"a"]')), 'lattice-solids');
});
test('apply and census refuse a lattice they cannot trust', () => {
  refused(L.apply({}, []), 'lattice-version');
  refused(L.census(null), 'lattice-not-object');
  const lat = make({ side: 1, zMin: 0, zMax: 4 });
  refused(L.apply(Object.assign({}, lat, { ground: [[7]] }), []), 'lattice-ground');
});

/* ---------- create ---------- */
test('create refuses bad genesis by name', () => {
  refused(L.create(null), 'inputs-not-object');
  refused(L.create({ side: 0, zMin: 0, zMax: 1 }), 'side-not-positive-int');
  refused(L.create({ side: 4097, zMin: 0, zMax: 1 }), 'side-beyond-limit');
  refused(L.create({ side: 1, zMin: 0.5, zMax: 1 }), 'z-not-int');
  refused(L.create({ side: 1, zMin: -(1 << 21), zMax: 1 }), 'z-beyond-limit');
  refused(L.create({ side: 1, zMin: 3, zMax: 3 }), 'z-band-empty');
  refused(L.create({ side: 1, zMin: 1, zMax: 3 }), 'ground-out-of-band');            // the default ground 0 is below the band
  refused(L.create({ side: 2, zMin: 0, zMax: 3, ground: [[0, 0]] }), 'ground-shape');
  refused(L.create({ side: 1, zMin: 0, zMax: 3, ground: [[1.5]] }), 'ground-not-int');
  refused(L.create({ side: 1, zMin: 0, zMax: 3, ground: 'flat' }), 'ground-not-int');
});
test('a 636-block lot (100 acres) builds within the bounds', () => {
  const lat = make({ side: 636, zMin: -64, zMax: 256 });
  assert.strictEqual(lat.ground.length, 636);
  assert.strictEqual(ok(L.census(lat)).ground, 636 * 636 * 64);
});

/* ---------- cells and the command line ---------- */
test('cells are the ground as [x, y, v], x the column', () => {
  const lat = make({ side: 2, zMin: 0, zMax: 9, ground: [[1, 2], [3, 4]] });
  assert.deepStrictEqual(L.cells(lat), [[0, 0, 1], [1, 0, 2], [0, 1, 3], [1, 1, 4]]);
});
function cli(args, input) {
  const p = spawnSync('node', [GIFT, ...args], { input: input || '', encoding: 'utf8' });
  return { code: p.status, out: p.stdout, err: p.stderr };
}
test('the command line folds, checks, counts and refuses with exit codes', () => {
  const script = '{"side":2,"zMin":0,"zMax":5,"ground":1}\n[{"op":"fill","r":0,"c":0,"lo":1,"hi":3,"owner":"a"}]\n';
  const f = cli(['fold'], script);
  assert.strictEqual(f.code, 0);
  assert.strictEqual(f.out, '{"v":1,"side":2,"z":[0,5],"ground":[[1,1],[1,1]],"solids":[[0,0,1,3,"a"]]}\n');
  const h = cli(['fold', '--hash'], script);
  assert.match(h.out, /^[0-9a-f]{64}\n$/);
  const c = cli(['check'], f.out);
  assert.strictEqual(c.out, 'SAME ' + h.out);
  assert.strictEqual(cli(['census'], f.out).out, '{"ok":true,"ground":4,"solids":{"a":2}}\n');
  assert.strictEqual(cli(['cells'], f.out).out.split('\n').filter(Boolean).length, 4);
  const bad = cli(['fold'], script + '{"op":"fill","r":0,"c":0,"lo":2,"hi":4,"owner":"b"}\n');
  assert.strictEqual(bad.code, 3);
  assert.deepStrictEqual(JSON.parse(bad.err), { ok: false, reason: 'fill-into-solid', z: 2, owner: 'a', index: 0, act: 1 });
  assert.strictEqual(cli(['check'], f.out.replace(':5]', ':6]')).code, 0);           // still canonical: a different lattice
  assert.strictEqual(cli(['check'], f.out.replace('"a"', ' "a"')).code, 3);
  assert.strictEqual(cli(['side', '--area', '1/4', '--unit', 'acre']).code, 0);
  assert.strictEqual(cli(['side', '--area', '101', '--unit', 'acre', '--cap', '100']).code, 3);
  assert.strictEqual(cli([]).code, 2);
  const help = cli(['--help']);
  assert.strictEqual(help.code, 0);
  assert.match(help.out, /does NOT decide where a building may stand/);
});

test('a large lattice reaches a pipe whole (no 64 KiB cut on exit)', () => {
  const big = '{"side":200,"zMin":-4,"zMax":40,"ground":3}\n';
  const p = spawnSync('bash', ['-c', `node ${JSON.stringify(GIFT)} fold | wc -c`], { input: big, encoding: 'utf8' });
  const want = L.canonical(make({ side: 200, zMin: -4, zMax: 40, ground: 3 })).length + 1;
  assert.ok(want > 65536);
  assert.strictEqual(Number(p.stdout.trim()), want);
});

console.log(`lattice battery: ${passed} passed, ${failed.length} failed`);
for (const f of failed) console.log('  FAIL ' + f);
process.exit(failed.length ? 1 : 0);
