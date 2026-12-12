#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// test_commission-predicates.js — the battery: each goal kind (volume, peak, count) judged pass, fail or cant-tell with
// its numbers; the dry-site gate's six reasons, every one listed and each naming its reading; the exact Kirpich test
// against the KP's table and at its integer boundary; the commission's three-valued AND (fail > cant-tell > pass) and
// its empty case (P-079, P-080); every refusal of the commission and the readings by law and place; the readers'
// promises; and the CLI.
'use strict';
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawnSync } = require('child_process');
const G = require(path.join(__dirname, 'commission-predicates.js'));

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; } catch (e) { fail++; process.stdout.write('FAIL ' + name + '\n  ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e) + '\n'); }
}
const refused = (r, law, at) => { assert.strictEqual(r.ok, false, JSON.stringify(r)); assert.deepStrictEqual([r.law, r.at], [law, at]); };
const COVERS = { grass: { c: 25, k: 20 }, roof: { c: 90, k: 4 }, paved: { c: 90, k: 4 } };
const C = (goals, o) => Object.assign({ v: 1, id: 'four-homes', storm_min: 1440, covers: COVERS, goals }, o || {});
const VOL = { id: 'runoff-volume', kind: 'volume', op: '<=', against: 'before' };
const PEAK = { id: 'runoff-peak', kind: 'peak', op: '<=', against: 'before' };
const HOMES = { id: 'four-homes', kind: 'count', use: 'home', op: '>=', against: 4 };
const RO = (cells, stored, m, drop, covers) => ({ cells, stored, path: { m, drop, covers } });
const DRY = RO({ grass: 4096 }, 0, 127, 3, ['grass']);
const ok = (r) => { assert.ok(r.ok, JSON.stringify(r)); return r; };
const F = (r, i) => ok(r).findings[i || 0];
const B = (use, cells) => ({ use, cells });
const rect = (r0, c0, r1, c1) => { const o = []; for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) o.push([r, c]); return o; };
const why = (f) => f.why.map((w) => w.reading + ':' + w.reason + (w.what === null ? '' : ':' + w.what));

// ---- the exact Kirpich test (C7) ----
t('Kirpich in feet reproduces the KP tc table to the tenth', () => {
  const rows = [[209, 1, 100, 2.8], [417, 2, 100, 3.7], [933, 5, 100, 4.8], [1867, 5, 1000, 19.8], [4174, 5, 1000, 36.8], [4174, 1, 10, 11.6]];
  for (const [ft, sn, sd, want] of rows) assert.strictEqual(Math.round(G.kirpichFeet(ft, sn / sd) * 10) / 10, want, ft + ' ' + sn / sd);
});
t('tcAbove is the 200th-power integer test: at the boundary it flips exactly', () => {
  // L = 127 m, drop 3 m, grass (k 2.0): tc = 6.86 min
  assert.strictEqual(G.tcAbove(127, 3, 20, 6), true);
  assert.strictEqual(G.tcAbove(127, 3, 20, 7), false);
  assert.strictEqual(G.tcMinutes(127, 3, 20), '6.9');
});
t('tcAbove agrees with the float tc far from the boundary on a sweep', () => {
  for (let L = 1; L <= 2000; L += 37) for (let d = 1; d <= 40; d += 7) for (const k of [4, 10, 20]) {
    const f = Number(G.kirpichFeet(L * 1250 / 381, d / L) * k / 10);
    for (const D of [1, 10, 60, 1440]) if (Math.abs(f - D) > 1e-6 * D) assert.strictEqual(G.tcAbove(L, d, k, D), f > D, [L, d, k, D].join());
  }
});
t('tcAbove never uses a float: a drop of 0 is refused to the caller, a long path at D = 1440 is slow', () => {
  assert.throws(() => G.tcAbove(10, 0, 20, 1440));
  assert.strictEqual(G.tcAbove(409600, 1, 20, 1440), true);
});

// ---- volume (C5) ----
t('volume passes when after does not exceed before, with the numbers', () => {
  const f = F(G.judge(C([VOL]), { outflow: 500 }, { outflow: 480 }));
  assert.deepStrictEqual([f.verdict, f.have, f.need, f.op], ['pass', 480, 500, '<=']);
  assert.deepStrictEqual(f.why, []);
});
t('volume fails by one unit', () => {
  const f = F(G.judge(C([VOL]), { outflow: 500 }, { outflow: 501 }));
  assert.deepStrictEqual([f.verdict, f.have, f.need], ['fail', 501, 500]);
});
t('volume with no outflow on a reading is cant-tell fact, naming the reading', () => {
  const f = F(G.judge(C([VOL]), {}, { outflow: 1 }));
  assert.deepStrictEqual([f.verdict, f.have, f.need], ['cant-tell', 1, null]);
  assert.deepStrictEqual(why(f), ['before:fact:outflow']);
});
t('operators >= and = are honoured', () => {
  assert.strictEqual(F(G.judge(C([Object.assign({}, VOL, { op: '>=' })]), { outflow: 5 }, { outflow: 4 })).verdict, 'fail');
  assert.strictEqual(F(G.judge(C([Object.assign({}, VOL, { op: '=' })]), { outflow: 5 }, { outflow: 5 })).verdict, 'pass');
  assert.strictEqual(F(G.judge(C([Object.assign({}, VOL, { op: '=' })]), { outflow: 5 }, { outflow: 6 })).verdict, 'fail');
});

// ---- peak (C6, C7, C8) ----
t('peak passes on two dry readings when the cover sum does not rise; have and need are sums in hundredths', () => {
  const f = F(G.judge(C([PEAK]), { runoff: DRY }, { runoff: RO({ grass: 4000, roof: 96 }, 0, 127, 3, ['grass']) }));
  assert.strictEqual(f.verdict, 'fail');
  assert.deepStrictEqual([f.have, f.need], [4000 * 25 + 96 * 90, 4096 * 25]);
  const g = F(G.judge(C([PEAK]), { runoff: RO({ grass: 4000, roof: 96 }, 0, 127, 3, ['grass']) }, { runoff: DRY }));
  assert.strictEqual(g.verdict, 'pass');
  assert.deepStrictEqual(g.tc, { before: '6.9', after: '6.9' });
});
t('peak with storage on the contributing area is cant-tell storage, naming the volume', () => {
  const f = F(G.judge(C([PEAK]), { runoff: DRY }, { runoff: RO({ grass: 4096 }, 57, 127, 3, ['grass']) }));
  assert.deepStrictEqual([f.verdict, f.have, f.need], ['cant-tell', 4096 * 25, 4096 * 25]);
  assert.deepStrictEqual(why(f), ['after:storage:57']);
});
t('one unit stored is storage: the gate is zero volume, not a little', () => {
  const f = F(G.judge(C([PEAK]), { runoff: DRY }, { runoff: RO({ grass: 4096 }, 1, 127, 3, ['grass']) }));
  assert.deepStrictEqual(why(f), ['after:storage:1']);
});
t('peak with a flat path is cant-tell flat and its tc is not shown', () => {
  const f = F(G.judge(C([PEAK]), { runoff: RO({ grass: 2 }, 0, 2, 0, ['grass']) }, { runoff: DRY }));
  assert.deepStrictEqual(why(f), ['before:flat']);
  assert.deepStrictEqual(f.tc, { before: null, after: '6.9' });
});
t('peak whose tc outlasts the storm is cant-tell slow, naming the minutes', () => {
  const f = F(G.judge(C([PEAK], { storm_min: 6 }), { runoff: DRY }, { runoff: DRY }));
  assert.deepStrictEqual(why(f), ['before:slow:6.9', 'after:slow:6.9']);
  assert.strictEqual(F(G.judge(C([PEAK], { storm_min: 7 }), { runoff: DRY }, { runoff: DRY })).verdict, 'pass');
});
t('an unread cover on the area or the path is cant-tell cover, each named once, sorted', () => {
  const f = F(G.judge(C([PEAK]), { runoff: RO({ grass: 10, woods: 5 }, 0, 9, 2, ['woods', 'meadow', 'woods']) }, { runoff: DRY }));
  assert.deepStrictEqual(why(f), ['before:cover:meadow', 'before:cover:woods']);
  assert.deepStrictEqual(f.tc, { before: null, after: '6.9' });
});
t('a cover with zero cells is not read; an empty contributing area is cant-tell empty (P-080)', () => {
  const f = F(G.judge(C([PEAK]), { runoff: RO({ woods: 0 }, 0, 9, 2, ['grass']) }, { runoff: DRY }));
  assert.deepStrictEqual(why(f), ['before:empty']);
});
t('every reason that holds is listed, in the declared order, before then after', () => {
  const f = F(G.judge(C([PEAK], { storm_min: 1 }), { runoff: RO({ grass: 0 }, 3, 5, 0, ['grass']) }, {}));
  assert.deepStrictEqual(why(f), ['before:empty', 'before:storage:3', 'before:flat', 'after:fact:runoff']);
});
t('the path takes the largest factor among its covers (pencil): grass on the path makes a paved lot slow sooner', () => {
  const paved = RO({ paved: 100 }, 0, 127, 3, ['paved']);
  const mixed = RO({ paved: 100 }, 0, 127, 3, ['paved', 'grass']);
  assert.strictEqual(F(G.judge(C([PEAK], { storm_min: 3 }), { runoff: paved }, { runoff: paved })).verdict, 'pass');
  assert.deepStrictEqual(why(F(G.judge(C([PEAK], { storm_min: 3 }), { runoff: mixed }, { runoff: paved }))), ['before:slow:6.9']);
});

// ---- count (C9) ----
t('count: homes wholly inside the region, against a number', () => {
  const region = rect(0, 0, 9, 9);
  const g = Object.assign({}, HOMES, { region });
  const after = { buildings: [B('home', rect(0, 0, 1, 1)), B('home', rect(2, 2, 3, 3)), B('home', rect(4, 4, 5, 5)),
    B('home', rect(9, 9, 10, 10)), B('barn', rect(6, 6, 7, 7))] };
  const f = F(G.judge(C([g]), {}, after));
  assert.deepStrictEqual([f.verdict, f.have, f.need], ['fail', 3, 4]);
  after.buildings.push(B('home', rect(7, 0, 7, 0)));
  assert.strictEqual(F(G.judge(C([g]), {}, after)).verdict, 'pass');
});
t('count with no region counts the whole lot; against before reads both readings', () => {
  const g = Object.assign({}, HOMES, { op: '<=', against: 'before' });
  const f = F(G.judge(C([g]), { buildings: [B('home', [[0, 0]])] }, { buildings: [B('home', [[0, 0]]), B('home', [[5, 5]])] }));
  assert.deepStrictEqual([f.verdict, f.have, f.need], ['fail', 2, 1]);
});
t('count with no buildings field is cant-tell fact; an empty list counts zero', () => {
  assert.deepStrictEqual(why(F(G.judge(C([HOMES]), {}, {}))), ['after:fact:buildings']);
  const f = F(G.judge(C([HOMES]), {}, { buildings: [] }));
  assert.deepStrictEqual([f.verdict, f.have], ['fail', 0]);
});
t('count against a number never reads the before reading', () => {
  const f = F(G.judge(C([HOMES]), { outflow: 1 }, { buildings: [] }));
  assert.deepStrictEqual(f.why, []);
});

// ---- the commission's verdict (C3) ----
t('the verdict is fail > cant-tell > pass over the goals, in any order', () => {
  const before = { outflow: 10, runoff: DRY }, after = { outflow: 11, buildings: [] };
  const goals = [VOL, PEAK, Object.assign({}, HOMES, { against: 0 })];
  assert.strictEqual(ok(G.judge(C(goals), before, after)).verdict, 'fail');
  assert.strictEqual(ok(G.judge(C(goals.slice().reverse()), before, after)).verdict, 'fail');
  assert.strictEqual(ok(G.judge(C([PEAK, Object.assign({}, HOMES, { against: 0 })]), before, after)).verdict, 'cant-tell');
  assert.strictEqual(ok(G.judge(C([Object.assign({}, HOMES, { against: 0 })]), before, after)).verdict, 'pass');
});
t('a commission with no goals is cant-tell, never pass (P-080), and says it judged none', () => {
  const r = ok(G.judge(C([]), {}, {}));
  assert.deepStrictEqual([r.verdict, r.goals, r.findings], ['cant-tell', 0, []]);
});
t('the answer carries the id, the count judged and one finding per goal in the commission order', () => {
  const r = ok(G.judge(C([HOMES, VOL]), { outflow: 1 }, { outflow: 1, buildings: [] }));
  assert.deepStrictEqual([r.id, r.goals, r.findings.map((f) => f.goal)], ['four-homes', 2, ['four-homes', 'runoff-volume']]);
});

// ---- refusals: the commission (C4, C12) ----
t('a commission is refused by law and place, in order', () => {
  refused(G.judge(null, {}, {}), 'commission-shape', null);
  refused(G.judge(Object.assign(C([]), { extra: 1 }), {}, {}), 'commission-shape', null);
  refused(G.judge(C([], { v: 2 }), {}, {}), 'version', null);
  refused(G.judge(C([], { id: 'Four Homes' }), {}, {}), 'id', null);
  refused(G.judge(C([], { storm_min: 0 }), {}, {}), 'storm', null);
  refused(G.judge(C([], { storm_min: 10081 }), {}, {}), 'storm', null);
  refused(G.judge(C([], { storm_min: 1.5 }), {}, {}), 'storm', null);
});
t('the cover table: each entry {c 0..100, k 1..100} by a good name, at most 64', () => {
  refused(G.judge(C([], { covers: [] }), {}, {}), 'covers', null);
  refused(G.judge(C([], { covers: { Grass: { c: 1, k: 1 } } }), {}, {}), 'covers', 'Grass');
  refused(G.judge(C([], { covers: { grass: { c: 101, k: 1 } } }), {}, {}), 'covers', 'grass');
  refused(G.judge(C([], { covers: { grass: { c: 1, k: 0 } } }), {}, {}), 'covers', 'grass');
  refused(G.judge(C([], { covers: { grass: { c: 1 } } }), {}, {}), 'covers', 'grass');
  const many = {}; for (let i = 0; i < 65; i++) many['c' + i] = { c: 1, k: 1 };
  refused(G.judge(C([], { covers: many }), {}, {}), 'covers', null);
});
t('goals: a list of at most 64, each refused at its index', () => {
  refused(G.judge(C({}), {}, {}), 'goals', null);
  refused(G.judge(C(new Array(65).fill(VOL)), {}, {}), 'goals', null);
  refused(G.judge(C([VOL, 7]), {}, {}), 'goal-shape', 1);
  refused(G.judge(C([Object.assign({}, VOL, { id: '' })]), {}, {}), 'goal-id', 0);
  refused(G.judge(C([VOL, VOL]), {}, {}), 'goal-id-repeat', 1);
  refused(G.judge(C([Object.assign({}, VOL, { kind: 'beauty' })]), {}, {}), 'goal-kind', 0);
  refused(G.judge(C([Object.assign({}, VOL, { op: '<' })]), {}, {}), 'goal-op', 0);
  refused(G.judge(C([Object.assign({}, VOL, { against: 3 })]), {}, {}), 'goal-against', 0);
  refused(G.judge(C([Object.assign({}, VOL, { use: 'home' })]), {}, {}), 'goal-shape', 0);
});
t('a count goal: use named, against a whole number or before, a region of in-range cells', () => {
  refused(G.judge(C([Object.assign({}, HOMES, { use: 'Home!' })]), {}, {}), 'goal-use', 0);
  refused(G.judge(C([Object.assign({}, HOMES, { against: -1 })]), {}, {}), 'goal-against', 0);
  refused(G.judge(C([Object.assign({}, HOMES, { against: 'after' })]), {}, {}), 'goal-against', 0);
  refused(G.judge(C([Object.assign({}, HOMES, { region: [] })]), {}, {}), 'goal-region', 0);
  refused(G.judge(C([Object.assign({}, HOMES, { region: [[0, 640]] })]), {}, {}), 'goal-region', 0);
  refused(G.judge(C([Object.assign({}, HOMES, { region: [[0, 1.5]] })]), {}, {}), 'goal-region', 0);
  const g = Object.assign({}, HOMES); delete g.use;
  refused(G.judge(C([g]), {}, {}), 'goal-shape', 0);
});

// ---- refusals: the readings (C11, C12) ----
t('a reading is a record of known fields; the commission is judged first, then before, then after', () => {
  refused(G.judge(C([VOL]), null, {}), 'reading-shape', 'before');
  refused(G.judge(C([VOL]), {}, { heights: [] }), 'reading-shape', 'after');
  refused(G.judge(C([], { v: 9 }), null, null), 'version', null);
  refused(G.judge(C([VOL]), { outflow: -1 }, null), 'outflow', 'before');
});
t('outflow and stored are safe whole numbers; runoff is {cells, stored, path} exactly', () => {
  refused(G.judge(C([]), { outflow: 2 ** 53 }, {}), 'outflow', 'before');
  refused(G.judge(C([]), { runoff: { cells: {}, stored: 0 } }, {}), 'runoff', 'before');
  refused(G.judge(C([]), {}, { runoff: RO({ grass: 1 }, -1, 1, 1, ['grass']) }), 'runoff', 'after');
  refused(G.judge(C([]), {}, { runoff: RO({ Grass: 1 }, 0, 1, 1, ['grass']) }), 'runoff', 'after');
  refused(G.judge(C([]), {}, { runoff: RO({ grass: 409601 }, 0, 1, 1, ['grass']) }), 'runoff', 'after');
  refused(G.judge(C([]), {}, { runoff: RO({ grass: 1 }, 0, 0, 1, ['grass']) }), 'runoff', 'after');
  refused(G.judge(C([]), {}, { runoff: RO({ grass: 1 }, 0, 1, 2 ** 20 + 1, ['grass']) }), 'runoff', 'after');
  refused(G.judge(C([]), {}, { runoff: RO({ grass: 1 }, 0, 1, 1, []) }), 'runoff', 'after');
});
t('the contributing area is bounded in total, not only per cover: 409,601 cells over two covers is refused', () => {
  refused(G.judge(C([]), {}, { runoff: RO({ grass: 409600, roof: 1 }, 0, 1, 1, ['grass']) }), 'runoff', 'after');
  assert.ok(G.judge(C([]), {}, { runoff: RO({ grass: 409599, roof: 1 }, 0, 1, 1, ['grass']) }).ok);
});
t('buildings: at most 256, each {use, cells} with 1..65,536 in-range cells', () => {
  refused(G.judge(C([]), {}, { buildings: {} }), 'buildings', 'after');
  refused(G.judge(C([]), {}, { buildings: [B('home', [])] }), 'buildings', 'after');
  refused(G.judge(C([]), {}, { buildings: [B('home', [[-1, 0]])] }), 'buildings', 'after');
  refused(G.judge(C([]), {}, { buildings: [{ use: 'home' }] }), 'buildings', 'after');
  refused(G.judge(C([]), {}, { buildings: new Array(257).fill(B('home', [[0, 0]])) }), 'buildings', 'after');
});

// ---- the readers' promises (C13) ----
t('a getter is no value: refused at its place, and the getter never runs', () => {
  let ran = 0;
  const after = {}; Object.defineProperty(after, 'outflow', { enumerable: true, get() { ran++; return 1; } });
  refused(G.judge(C([VOL]), { outflow: 1 }, after), 'outflow', 'after');
  assert.strictEqual(ran, 0);
});
t('a throwing Proxy is refused at its place, never thrown', () => {
  const p = new Proxy({}, { ownKeys() { throw new Error('x'); } });
  refused(G.judge(C([VOL]), p, {}), 'reading-shape', 'before');
});
t('canonical serialises an answer and returns null for what is not plain', () => {
  const r = ok(G.judge(C([VOL]), { outflow: 2 }, { outflow: 1 }));
  assert.strictEqual(JSON.parse(G.canonical(r)).verdict, 'pass');
  assert.strictEqual(G.canonical({ a: NaN }), null);
});
t('the api is frozen and carries the words', () => {
  assert.ok(Object.isFrozen(G));
  assert.deepStrictEqual(G.VERDICTS, ['pass', 'fail', 'cant-tell']);
  assert.deepStrictEqual(G.KINDS, ['count', 'peak', 'volume']);
  assert.deepStrictEqual(G.REASONS, ['fact', 'cover', 'empty', 'storage', 'flat', 'slow']);
});

// ---- the CLI ----
t('the CLI judges a case file, refuses with exit 3 and one JSON line, and prints usage with exit 2', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cp-'));
  const run = (a) => spawnSync(process.execPath, [path.join(__dirname, 'commission-predicates.js')].concat(a), { encoding: 'utf8' });
  const good = path.join(dir, 'good.json'), bad = path.join(dir, 'bad.json');
  fs.writeFileSync(good, JSON.stringify({ commission: C([VOL]), before: { outflow: 2 }, after: { outflow: 1 } }));
  fs.writeFileSync(bad, JSON.stringify({ commission: C([], { v: 3 }), before: {}, after: {} }));
  let r = run(['judge', good]);
  assert.strictEqual(r.status, 0, r.stderr);
  assert.strictEqual(JSON.parse(r.stdout).verdict, 'pass');
  r = run(['judge', bad]);
  assert.strictEqual(r.status, 3);
  assert.deepStrictEqual(JSON.parse(r.stderr.trim()), { ok: false, law: 'version', at: null });
  fs.writeFileSync(bad, '{"commission": 1}');
  assert.strictEqual(run(['judge', bad]).status, 3);
  fs.writeFileSync(bad, 'not json');
  assert.strictEqual(run(['judge', bad]).status, 3);
  assert.strictEqual(run([]).status, 2);
  assert.strictEqual(run(['judge']).status, 2);
  r = run(['--help']);
  assert.ok(r.status === 0 && r.stdout.includes(G.EDGE));
  fs.rmSync(dir, { recursive: true });
});
// D-FALL (the Plat gentle-ground reading design, DR2): a path may give its fall exactly
const ROF = (cells, stored, m, units, per, covers) => ({ cells, stored, path: { m, drop: Math.floor(units / per), drop_units: units, per_m: per, covers } });
t('D-FALL: a fall under a metre (43 units at 48 over 24 m) has a time of concentration, where drop 0 alone read flat', () => {
  const f = F(G.judge(C([PEAK]), { runoff: ROF({ grass: 576 }, 0, 24, 43, 48, ['grass']) }, { runoff: ROF({ grass: 576 }, 0, 24, 43, 48, ['grass']) }));
  assert.ok(!f.why.some((w) => w.reason === 'flat'), JSON.stringify(f.why)); assert.ok(f.tc.before !== null && f.tc.after !== null);
  const v1 = F(G.judge(C([PEAK]), { runoff: RO({ grass: 576 }, 0, 24, 0, ['grass']) }, { runoff: DRY }));
  assert.ok(v1.why.some((w) => w.reason === 'flat'));
});
t('D-FALL: a gentle fall is slower than the same route falling a whole metre (Kirpich by hand: 0.896 m against 1 m)', () => {
  const a = F(G.judge(C([PEAK]), { runoff: ROF({ grass: 576 }, 0, 24, 43, 48, ['grass']) }, { runoff: DRY })).tc.before;
  const b = F(G.judge(C([PEAK]), { runoff: ROF({ grass: 576 }, 0, 24, 48, 48, ['grass']) }, { runoff: DRY })).tc.before;
  assert.ok(Number(a) >= Number(b), a + ' vs ' + b);
  // by hand: tc = 0.0078 * 2.0 * (24 * 3.2808)^0.77 * (0.896/24)^-0.385 = 1.596 min; at 1 m, 1.530; shown to one decimal
  assert.deepStrictEqual([a, b], ['1.6', '1.5']);
});
t('D-FALL: no fall at all is flat, and a whole-metre fall in units reads exactly as the v1 drop', () => {
  const z = F(G.judge(C([PEAK]), { runoff: ROF({ grass: 2 }, 0, 2, 0, 48, ['grass']) }, { runoff: DRY }));
  assert.ok(z.why.some((w) => w.reason === 'flat' && w.reading === 'before'));
  const u = G.judge(C([PEAK]), { runoff: ROF({ paved: 100 }, 0, 127, 144, 48, ['paved']) }, { runoff: RO({ paved: 100 }, 0, 127, 3, ['paved']) });
  assert.deepStrictEqual(F(u).tc, { before: F(u).tc.after, after: F(u).tc.after });
});
t('D-FALL: a fall that disagrees with its own floored drop, or a per_m outside 1..1000, is refused at its reading', () => {
  refused(G.judge(C([]), {}, { runoff: { cells: { grass: 1 }, stored: 0, path: { m: 4, drop: 2, drop_units: 43, per_m: 48, covers: ['grass'] } } }), 'runoff', 'after');
  refused(G.judge(C([]), {}, { runoff: { cells: { grass: 1 }, stored: 0, path: { m: 4, drop: 0, drop_units: 0, per_m: 0, covers: ['grass'] } } }), 'runoff', 'after');
  refused(G.judge(C([]), {}, { runoff: { cells: { grass: 1 }, stored: 0, path: { m: 4, drop: 0, drop_units: 1, per_m: 1001, covers: ['grass'] } } }), 'runoff', 'after');
});
t('in a browser it attaches to window.ForestGifts', () => {
  const src = fs.readFileSync(path.join(__dirname, 'commission-predicates.js'), 'utf8').replace(/^#![^\n]*\n/, '');
  const win = {};
  new Function('window', 'module', 'require', src)(win, undefined, undefined);
  assert.strictEqual(typeof win.ForestGifts['commission-predicates'].judge, 'function');
});

process.stdout.write('test_commission-predicates: ' + pass + ' passed, ' + fail + ' failed\n');
process.exitCode = fail ? 1 : 0;
