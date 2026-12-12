#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// test_roof-plan.js — the battery: regions of one top, eaves and abutments, the ell and the lean-to against a taller
// wall, the hip refused there, the meeting with the wall (the vernacular pack's DERIVED-V2 at the eave), the requests
// in blocks, every refusal by name, the reader's promises, and the CLI.
'use strict';
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawnSync } = require('child_process');
const P = require(path.join(__dirname, 'roof-plan.js'));

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; } catch (e) { fail++; process.stdout.write('FAIL ' + name + '\n  ' + (e && e.message) + '\n'); }
}
const refused = (r, reason, at) => { assert.strictEqual(r.ok, false, JSON.stringify(r)); assert.deepStrictEqual([r.reason, r.at], [reason, at]); };
const canon = (runs) => runs.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]);
const box = (rows, cols, st, r0, c0) => { const o = []; for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) o.push([(r0 || 0) + r, (c0 || 0) + c, 0, st]); return o; };
const B = (runs, use) => ({ use: use || 'residence', runs: canon(runs) });
const S = (form, extra) => Object.assign({ v: 1, form, pitch: [12, 12] }, extra || {});
// a 3x2 two-story main block with a one-story ell behind it: the ell 1 cube wide, 2 deep
const HOUSE = () => B([...box(2, 3, 2), [2, 1, 0, 1], [3, 1, 0, 1]]);

t('a free box is one region, every edge an eave, the form as chosen', () => {
  const r = P.plan(B(box(2, 3, 1)), S('hip'));
  assert.strictEqual(r.regions.length, 1);
  const g = r.regions[0];
  assert.deepStrictEqual([g.top, g.cubes, g.first, g.abuts, g.plan], [1, 6, [0, 0], [], 'roof']);
  assert.deepStrictEqual(g.request, { v: 1, cells: g.request.cells, form: 'hip', pitch: [12, 12] });
  assert.strictEqual(g.request.cells.length, 96);   // six story cubes, sixteen blocks each
  assert.ok(!('meet' in g));
});
t('a lower ell is its own region; its edge against the main block is an abutment', () => {
  const r = P.plan(HOUSE(), S('gable'));
  assert.deepStrictEqual(r.regions.map((g) => [g.top, g.cubes, g.first, g.abuts]), [[2, 6, [0, 0], []], [1, 2, [2, 1], ['n']]]);
});
t('the ell: a gable against a wall runs its ridge into the wall', () => {
  const g = P.plan(HOUSE(), S('gable')).regions[1];
  assert.strictEqual(g.request.ridge, 'ns');
  const side = P.plan(B([...box(3, 2, 2), [1, 2, 0, 1], [1, 3, 0, 1]]), S('gable')).regions[1];   // an ell to the east
  assert.deepStrictEqual([side.abuts, side.request.ridge], [['w'], 'ew']);
});
t('the lean-to: a shed against a wall puts its high side on the wall', () => {
  const g = P.plan(HOUSE(), S('shed', { low: 'e' })).regions[1];
  assert.strictEqual(g.request.low, 's');   // the wall is north, so it falls south; the setting's low is for free regions
  assert.strictEqual(P.plan(HOUSE(), S('shed', { low: 'e' })).regions[0].request.low, 'e');
});
// v1.3 (owed roof-form-eave-distance-hip, slice 2): a hip against a wall is roofed on distance along the roof to the
// nearest eave (DERIVED-R3 (3)); the abutting cube sides go to roof-form as walls, and the meet is the same walk's
// height where the roof touches the wall
const RF = require(path.join(__dirname, '..', 'roof-form', 'roof-form.js'));
const wallPeak = (g, rf) => {   // roof-form's own numerator at the highest doubled point on the region's wall edges
  let m = -1;
  for (const [r, c, s] of g.request.walls) {
    const pts = s === 'n' ? [[2 * r, 2 * c], [2 * r, 2 * c + 1], [2 * r, 2 * c + 2]]
      : s === 's' ? [[2 * r + 2, 2 * c], [2 * r + 2, 2 * c + 1], [2 * r + 2, 2 * c + 2]]
        : s === 'w' ? [[2 * r, 2 * c], [2 * r + 1, 2 * c], [2 * r + 2, 2 * c]]
          : [[2 * r, 2 * c + 2], [2 * r + 1, 2 * c + 2], [2 * r + 2, 2 * c + 2]];
    for (const [i, j] of pts) m = Math.max(m, rf.n[i - 2 * rf.origin[0]][j - 2 * rf.origin[1]]);
  }
  return m;
};
t('a hip against a wall: the abutting cube sides are walls, roof-form roofs it, and it drains (DERIVED-R3 (3))', () => {
  const g = P.plan(HOUSE(), S('hip')).regions[1];
  assert.strictEqual(g.plan, 'roof', JSON.stringify(g));
  assert.deepStrictEqual(g.request.walls, [[0, 0, 'n'], [0, 1, 'n'], [0, 2, 'n'], [0, 3, 'n']]);   // the ell's north cube's north blocks
  assert.deepStrictEqual(Object.keys(g.request).sort(), ['cells', 'form', 'pitch', 'v', 'walls']);
  const rf = RF.roof(g.request);
  assert.ok(rf.ok, JSON.stringify(rf));
  // 4 blocks wide at 12:12: the roof stands 2 blocks at the wall's middle, under the 4-block wall above the eave
  assert.deepStrictEqual(g.meet, { top: 48, den: 24, wall: 4, says: 'under-eave' });
  assert.strictEqual(g.meet.top, wallPeak(g, rf));
});
t('a hip meets taller walls on two sides and still roofs: only every edge a wall leaves no eave', () => {
  const link = P.plan(B([[0, 0, 0, 3], [0, 1, 0, 1], [0, 2, 0, 3]], 'store'), S('hip')).regions[1];
  assert.deepStrictEqual([link.abuts, link.plan, link.request.walls.length], [['e', 'w'], 'roof', 8]);
  assert.deepStrictEqual(link.request.walls.slice(0, 3), [[0, 0, 'w'], [0, 3, 'e'], [1, 0, 'w']]);   // roof-form's order
  assert.deepStrictEqual(link.meet, { top: 48, den: 24, wall: 8, says: 'under-eave' });
  assert.strictEqual(link.meet.top, wallPeak(link, RF.roof(link.request)));
  // a one-story cube with a two-story ring around it: every edge a wall, so no walk and no meet; roof-form says why
  const well = P.plan(B([...box(3, 3, 2).filter(([r, c]) => !(r === 1 && c === 1)), [1, 1, 0, 1]]), S('hip')).regions[1];
  assert.deepStrictEqual([well.abuts, well.plan, well.request.walls.length], [['n', 'e', 's', 'w'], 'roof', 16]);
  assert.ok(!('meet' in well));
  assert.strictEqual(RF.roof(well.request).reason, 'no-eave');
});
t('the hip\'s meet is the roof where it touches the wall, not the roof\'s peak', () => {
  // a 3 x 3 one-story box with a two-story cube against the middle of its north side: the wall is 4 blocks of edge
  const g = P.plan(B([[0, 1, 0, 2], ...box(3, 3, 1, 1, 0)]), S('hip')).regions[1];
  assert.deepStrictEqual(g.request.walls, [[0, 4, 'n'], [0, 5, 'n'], [0, 6, 'n'], [0, 7, 'n']]);
  const rf = RF.roof(g.request);
  assert.deepStrictEqual([g.meet, rf.top], [{ top: 48, den: 24, wall: 4, says: 'under-eave' }, 144]);
  assert.strictEqual(g.meet.top, wallPeak(g, rf));
});
t('a free hip carries no walls and no meet (the plain hip, unchanged)', () => {
  const g = P.plan(B(box(2, 3, 1)), S('hip')).regions[0];
  assert.ok(!('walls' in g.request) && !('meet' in g));
});
t('a gable or shed meeting walls on two sides is refused; a flat roof is not', () => {
  const runs = [[0, 0, 0, 3], [0, 1, 0, 1], [0, 2, 0, 3]];   // a one-story link between two towers
  for (const form of ['gable', 'shed']) {
    const g = P.plan(B(runs, 'store'), S(form, form === 'shed' ? { low: 'n' } : {})).regions[1];
    assert.deepStrictEqual([g.abuts, g.plan, g.why], [['e', 'w'], 'cant', 'abuts-two-sides']);
  }
  assert.strictEqual(P.plan(B(runs, 'store'), S('flat')).regions[1].plan, 'roof');
});
t('same-height wings merge: a one-story L is one region and roofs as one hip', () => {
  const r = P.plan(B([...box(2, 3, 1), [2, 0, 0, 1], [3, 0, 0, 1]]), S('hip'));
  assert.deepStrictEqual(r.regions.map((g) => [g.cubes, g.abuts]), [[8, []]]);
});
t('the meeting with the wall: under the eave, at it, into the roof', () => {
  // a 1-cube-wide ell at 12:12 rises 2 blocks against a 4-block wall
  assert.deepStrictEqual(P.plan(HOUSE(), S('gable')).regions[1].meet, { top: 48, den: 24, wall: 4, says: 'under-eave' });
  // DERIVED-V2: 12:12 over two cubes rises one cube, so a 2-cube ell against a one-story-taller wall meets the eave
  const v2 = P.plan(B([...box(1, 3, 2), [1, 1, 0, 1], [1, 2, 0, 1]]), S('gable')).regions[1];
  assert.deepStrictEqual(v2.meet, { top: 96, den: 24, wall: 4, says: 'at-eave' });
  // a 2-deep lean-to at 12:12 rises 8 blocks: into the main roof (the join is not this gift's)
  assert.deepStrictEqual(P.plan(HOUSE(), S('shed', { low: 'n' })).regions[1].meet, { top: 192, den: 24, wall: 4, says: 'into-roof' });
  // a flat roof against a wall never reaches it
  assert.deepStrictEqual(P.plan(HOUSE(), S('flat')).regions[1].meet, { top: 0, den: 24, wall: 4, says: 'under-eave' });
});
t('the wall above an abutment is the run of filled cubes from the story above the eave', () => {
  const runs = [[0, 0, 0, 4], [0, 1, 0, 1]];   // the tower is three stories above the wing
  assert.strictEqual(P.plan(B(runs), S('gable')).regions[1].meet.wall, 12);
  const gap = [[0, 0, 0, 1], [0, 0, 2, 4], [0, 1, 0, 1]];   // the tall column is empty just above the wing: an eave, not a wall
  assert.deepStrictEqual(P.plan(B(gap), S('hip')).regions[1].abuts, []);
});
t('a free shed must be told its low side; a free gable takes the setting\'s ridge', () => {
  const g = P.plan(B(box(2, 2, 1), 'barn'), S('shed')).regions[0];
  assert.deepStrictEqual([g.plan, g.why], ['cant', 'low-needed']);
  assert.strictEqual(P.plan(B(box(2, 2, 1)), S('gable', { ridge: 'ns' })).regions[0].request.ridge, 'ns');
  assert.ok(!('ridge' in P.plan(B(box(2, 2, 1)), S('gable')).regions[0].request));   // roof-form's default, or its ridge-needed
});
t('a region past roof-form\'s outline limits is refused by name, before any request', () => {
  const g = P.plan(B(box(1, 25, 1)), S('hip')).regions[0];   // 100 blocks wide
  assert.deepStrictEqual([g.plan, g.why], ['cant', 'region-too-big']);
  const big = P.plan(B(box(17, 16, 1)), S('flat')).regions[0];   // 272 cubes, 4,352 blocks
  assert.strictEqual(big.why, 'region-too-big');
  assert.strictEqual(P.plan(B(box(16, 16, 1)), S('flat')).regions[0].plan, 'roof');   // 4,096 blocks: the limit itself
});
t('requests are region-local blocks, each story cube a 4 x 4 square, row-major, the region\'s corner beside them', () => {
  const g = P.plan(B([[1, 2, 0, 1], [1, 3, 0, 1]]), S('flat')).regions[0];
  assert.deepStrictEqual(g.origin, [1, 2]);
  assert.deepStrictEqual(g.request.cells.slice(0, 5), [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]]);
  assert.deepStrictEqual(g.request.cells[31], [3, 7]);
});
t('a building far from the origin gets the same request: sixteen distinct blocks a cube at any coordinate (read 1 f1)', () => {
  const near = P.plan(B([[0, 0, 0, 1]]), S('flat')).regions[0].request;
  for (const c of [2251799813685247, 2251799813685248, 9007199254740990]) {
    const g = P.plan(B([[0, c, 0, 1]]), S('flat')).regions[0];
    assert.deepStrictEqual(g.request, near);
    assert.deepStrictEqual(g.origin, [0, c]);
    assert.strictEqual(new Set(g.request.cells.map((x) => x.join())).size, 16);
  }
});
t('mansard and gambrel pass through to roof-form, which answers them open, free or against a wall (read 1 f4)', () => {
  for (const form of ['mansard', 'gambrel']) {
    assert.strictEqual(P.plan(B(box(1, 1, 1)), S(form)).regions[0].request.form, form);
    const ell = P.plan(HOUSE(), S(form)).regions[1];
    assert.deepStrictEqual([ell.plan, ell.request.form, ell.abuts], ['roof', form, ['n']]);
  }
});
t('regions come in the order of their first cube, row-major; a column\'s top is its highest cube', () => {
  const r = P.plan(B([[0, 1, 0, 2], [1, 0, 0, 1], [1, 1, 0, 1]]), S('flat'));
  assert.deepStrictEqual(r.regions.map((g) => [g.first, g.top]), [[[0, 1], 2], [[1, 0], 1]]);
  const over = P.plan(B([[0, 0, 0, 1], [0, 0, 2, 3]]), S('flat'));   // a column with a gap: its top is 3
  assert.deepStrictEqual(over.regions.map((g) => g.top), [3]);
});
t('building refusals by name, the building before the setting', () => {
  refused(P.plan(null, S('hip')), 'building-bad', null);
  refused(P.plan({ use: 'castle', runs: [[0, 0, 0, 1]] }, S('hip')), 'use-bad', null);
  refused(P.plan({ use: 'barn', runs: [] }, S('hip')), 'runs-bad', null);
  refused(P.plan({ use: 'barn', runs: [[0, 0, 1, 1]] }, S('hip')), 'run-bad', 0);
  refused(P.plan({ use: 'barn', runs: [[0, 1, 0, 1], [0, 0, 0, 1]] }, S('hip')), 'runs-not-canonical', 1);
  const tall = []; for (let c = 0; c < 17; c++) tall.push([0, c, 0, 4000]);
  refused(P.plan({ use: 'barn', runs: tall }, S('hip')), 'building-too-big', null);
  refused(P.plan({ use: 'castle', runs: [] }, null), 'use-bad', null);
});
t('setting refusals by name, in order', () => {
  const b = B(box(1, 1, 1));
  refused(P.plan(b, null), 'setting-bad', null);
  refused(P.plan(b, { v: 1, form: 'hip' }), 'setting-bad', null);
  refused(P.plan(b, { v: 1, form: 'hip', pitch: [1, 1], low: 'n', ridge: 'ns' }), 'setting-bad', null);
  for (const k of ['form,pitch,v', 'form,pitch,ridge,v', 'form,low,pitch,v']) refused(P.plan(b, { [k]: 0 }), 'setting-bad', null);   // read 1 f3
  refused(P.plan(b, { v: 2, form: 'dome', pitch: [1, 1] }), 'setting-version', null);
  refused(P.plan(b, { v: 1, form: 'dome', pitch: [1, 1] }), 'form-bad', null);
  refused(P.plan(b, { v: 1, form: 'hip', pitch: [1] }), 'pitch-bad', null);
  refused(P.plan(b, { v: 1, form: 'hip', pitch: [1, 65] }), 'pitch-bad', 1);
  refused(P.plan(b, { v: 1, form: 'hip', pitch: [0, 1] }), 'pitch-bad', 0);
  refused(P.plan(b, { v: 1, form: 'hip', pitch: [1, 1], ridge: 'ns' }), 'ridge-bad', null);
  refused(P.plan(b, { v: 1, form: 'gable', pitch: [1, 1], ridge: 'up' }), 'ridge-bad', null);
  refused(P.plan(b, { v: 1, form: 'gable', pitch: [1, 1], low: 'n' }), 'low-bad', null);
  refused(P.plan(b, { v: 1, form: 'shed', pitch: [1, 1], low: 'up' }), 'low-bad', null);
});
t('decimal spellings of whole numbers read as the numbers they are', () => {
  assert.ok(P.plan({ use: 'barn', runs: [[0, 0, 0, 1.0]] }, { v: 1.0, form: 'flat', pitch: [1.0, 2] }).ok);
});
t('purity: the same input twice gives the same answer, and the inputs are not changed', () => {
  const b = HOUSE(), s = S('gable');
  const before = JSON.stringify([b, s]);
  assert.strictEqual(P.canonical(P.plan(b, s)), P.canonical(P.plan(b, s)));
  assert.strictEqual(JSON.stringify([b, s]), before);
});
t('the module half reads nothing: no require, no clock, no randomness', () => {
  const src = fs.readFileSync(path.join(__dirname, 'roof-plan.js'), 'utf8').split('// ---- CLI')[0];
  assert.ok(!/require\(|Date\b|Math\.random|performance\./.test(src.split("'use strict';")[1]));
});
t('a value behind a getter is no value, and the getter never runs; a symbol key is no key; a NaN length is no list', () => {
  let n = 0;
  const b = HOUSE(); Object.defineProperty(b, 'use', { enumerable: true, get: () => { n++; return 'store'; } });
  refused(P.plan(b, S('hip')), 'use-bad', null);
  const s = { v: 1, pitch: [1, 1] }; Object.defineProperty(s, 'form', { enumerable: true, get: () => { n++; return 'hip'; } });
  refused(P.plan(HOUSE(), s), 'setting-bad', null);
  assert.strictEqual(n, 0);
  const s2 = S('hip'); s2[Symbol('x')] = 1;
  refused(P.plan(HOUSE(), s2), 'setting-bad', null);
  const s3 = S('hip'); Object.defineProperty(s3, 'ridge', { enumerable: false, value: 'ns' });
  refused(P.plan(HOUSE(), s3), 'ridge-bad', null);   // a hidden own key is judged like any other
  const p = new Proxy([], { getOwnPropertyDescriptor: (o, k) => (k === 'length' ? { value: NaN, writable: true, enumerable: false, configurable: false } : Reflect.getOwnPropertyDescriptor(o, k)) });
  refused(P.plan({ use: 'barn', runs: p }, S('hip')), 'runs-bad', null);
  const r = Proxy.revocable({}, {}); r.revoke();
  refused(P.plan(r.proxy, S('hip')), 'building-bad', null);
});
t("a judged run is never read again through the caller's iterator", () => {
  const b = HOUSE(); b.runs[0][Symbol.iterator] = function* () { yield 7; yield 7; yield 0; yield 3; };
  assert.deepStrictEqual(P.plan(b, S('gable')), P.plan(HOUSE(), S('gable')));
});
t('CLI: plan, refusals, usage; the building is judged before the setting\'s file is opened', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'roof-plan-'));
  const w = (n, v) => { const f = path.join(dir, n); fs.writeFileSync(f, typeof v === 'string' ? v : JSON.stringify(v)); return f; };
  const run = (...a) => spawnSync(process.execPath, [path.join(__dirname, 'roof-plan.js'), ...a], { encoding: 'utf8' });
  const b = w('b.json', HOUSE()), s = w('s.json', S('gable'));
  let r = run('plan', b, s); assert.strictEqual(r.status, 0); assert.strictEqual(r.stdout, P.canonical(P.plan(HOUSE(), S('gable'))) + '\n');
  r = run('plan', w('nb.json', { use: 'castle', runs: [] }), path.join(dir, 'missing.json')); assert.strictEqual(r.status, 3); assert.strictEqual(JSON.parse(r.stderr).reason, 'use-bad');
  r = run('plan', b, w('bad.json', '{')); assert.strictEqual(r.status, 3); assert.strictEqual(JSON.parse(r.stderr).reason, 'unreadable');
  r = run('plan', b); assert.strictEqual(r.status, 2);
  r = run(); assert.strictEqual(r.status, 2);
  r = run('--help'); assert.strictEqual(r.status, 0); assert.ok(r.stdout.includes('does NOT compute a roof'));
});
t('long answers are not cut', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'roof-plan-'));
  const three = () => B([...box(16, 16, 1), ...box(16, 16, 1, 0, 17), ...box(16, 16, 1, 0, 34)]);   // three parts, 4,096 blocks each
  fs.writeFileSync(path.join(dir, 'b.json'), JSON.stringify(three()));
  fs.writeFileSync(path.join(dir, 's.json'), JSON.stringify(S('hip')));
  const r = spawnSync(process.execPath, [path.join(__dirname, 'roof-plan.js'), 'plan', path.join(dir, 'b.json'), path.join(dir, 's.json')], { encoding: 'utf8', maxBuffer: 1 << 26 });
  assert.ok(r.stdout.length > 65536);
  assert.strictEqual(r.stdout, P.canonical(P.plan(three(), S('hip'))) + '\n');
});
t('a region of 65,536 cubes answers on a small stack: no argument spread, never a throw', () => {
  const src = "const P = require(" + JSON.stringify(path.join(__dirname, 'roof-plan.js')) + ");"
    + "const runs = []; for (let r = 0; r < 256; r++) for (let c = 0; c < 256; c++) runs.push([r, c, 0, 1]);"
    + "const x = P.plan({ use: 'barn', runs }, { v: 1, form: 'flat', pitch: [1, 1] }); process.stdout.write(x.regions[0].why);";
  const r = spawnSync(process.execPath, ['--stack-size=300', '-e', src], { encoding: 'utf8' });
  assert.strictEqual(r.stdout, 'region-too-big', r.stderr.slice(0, 200));
});
t('canonical serializes a plain value without running the caller\'s code, and answers null for anything else', () => {
  let ran = 0;
  assert.strictEqual(P.canonical({ get x() { ran++; return 7; } }), null);
  const a = [1]; a.map = () => ['99'];
  assert.strictEqual(P.canonical(a), '[1]');
  assert.strictEqual(P.canonical({ get x() { throw new Error('boom'); } }), null);
  assert.strictEqual(P.canonical([1, , 3]), null);
  assert.strictEqual(ran, 0);
});
t('a fragmented tower plans the same as its coalesced twin, and its work grows linearly with height (read 1 f2)', () => {
  const tower = (n) => { const r = []; for (let z = 0; z < n; z++) r.push([0, 0, z, z + 1]); r.push([0, 1, 0, 1]); return r; };
  const run = (runs) => P.plan({ use: 'barn', runs }, S('flat'));
  assert.strictEqual(P.canonical(run(tower(4096))), P.canonical(run([[0, 0, 0, 4096], [0, 1, 0, 1]])));
  assert.strictEqual(run(tower(4096)).regions[1].meet.wall, 4095 * 4);
  // a tower 16 times taller costs about 16 times the work (17-19 measured); the old walk, rescanning from the first run
  // per cube, cost about 100 times. Process CPU time, not the wall clock, over a 16-fold span: a doubling's 2-against-3
  // margin on the wall clock failed half its runs on a loaded machine (S01.1301: 2.7-3.8 under four busy cores)
  const cpu = () => { const u = process.cpuUsage(); return u.user + u.system; };
  const t = (runs) => { run(runs); let best = Infinity; for (let k = 0; k < 7; k++) { const t0 = cpu(); for (let q = 0; q < 5; q++) run(runs); best = Math.min(best, cpu() - t0); } return Math.max(best, 1); };
  const ratio = t(tower(4096)) / t(tower(256));
  assert.ok(ratio < 40, 'a tower 16 times taller multiplied the work by ' + ratio.toFixed(2));
});
t('the exports and sentences are frozen, and the edge says what it does not do', () => {
  assert.ok(Object.isFrozen(P) && Object.isFrozen(P.SAY));
  assert.ok(/does NOT compute a roof's heights \(roof-form does\), join a wing's roof/.test(P.EDGE));
  assert.deepStrictEqual(Object.keys(P.SAY).sort(), ['abuts-two-sides', 'low-needed', 'region-too-big']);
});
t('browser attach', () => {
  const vm = require('vm');
  const ctx = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'roof-plan.js'), 'utf8').split('// ---- CLI')[0], ctx);
  assert.strictEqual(ctx.window.ForestGifts['roof-plan'].plan(HOUSE(), S('gable')).regions.length, 2);
});

process.stdout.write('test_roof-plan: ' + pass + ' passed, ' + fail + ' failed\n');
process.exitCode = fail ? 1 : 0;
