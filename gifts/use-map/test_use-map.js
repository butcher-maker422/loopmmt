#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// test_use-map.js — the battery: the layout formula on the vernacular cases (the full Cape, the three-part storefront,
// a bump-out read three ways by use), façades and their roles, the door laid first, overrides on cube faces and their
// orphans, the table's laws, every refusal by name, the reader's promises, and the CLI.
'use strict';
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawnSync } = require('child_process');
const M = require(path.join(__dirname, 'use-map.js'));

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; } catch (e) { fail++; process.stdout.write('FAIL ' + name + '\n  ' + (e && e.message) + '\n'); }
}
const refused = (r, reason, at) => { assert.strictEqual(r.ok, false, JSON.stringify(r)); assert.deepStrictEqual([r.reason, r.at], [reason, at]); };
const S = (front, overrides) => ({ v: 1, front, overrides: overrides || [] });
// a box of rows x cols x stories, as massing-store folds it (column order, one run a column)
const box = (use, rows, cols, stories, r0, c0) => {
  const runs = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) runs.push([(r0 || 0) + r, (c0 || 0) + c, 0, stories]);
  return { use, runs };
};
const CAPE = () => box('residence', 2, 3, 1);
const face = (r, side, z, line, from) => r.facades.find((f) => f.side === side && f.z === z && f.line === line && (from === undefined || f.from === from));
const lay = (f) => f.openings.map((o) => [o.kind, o.centre, o.width]);

t('the full Cape: five openings at 2, 4, 6, 8 and 10 m, the door in the middle (half-blocks 4..20)', () => {
  const r = M.map(CAPE(), S('s'));
  assert.ok(r.ok);
  assert.deepStrictEqual(lay(face(r, 's', 0, 1)), [['window', 4, 2], ['window', 8, 2], ['door', 12, 2], ['window', 16, 2], ['window', 20, 2]]);
  assert.deepStrictEqual(r.door, { placed: true, side: 's', z: 0, line: 1, from: 0, centre: 12, kind: 'door' });
});
t('DERIVED-V3: two of the five openings straddle the tile seams at 8 and 16 half-blocks', () => {
  const f = face(M.map(CAPE(), S('s')), 's', 0, 1);
  const seam = (o) => [8, 16].some((x) => o.centre - o.width / 2 < x && x < o.centre + o.width / 2);
  assert.deepStrictEqual(f.openings.filter(seam).map((o) => o.centre), [8, 16]);
});
t('the three-part storefront: display, recessed door, display (Cherryfield, 1865)', () => {
  const r = M.map({ use: 'store', runs: CAPE().runs }, S('n'));
  assert.deepStrictEqual(lay(face(r, 'n', 0, 0)), [['display-window', 6, 4], ['recessed-door', 12, 4], ['display-window', 18, 4]]);
});
t('one bump-out, three uses: a bay window, a display window, a loading dock (the plan\'s own sentence)', () => {
  const runs = CAPE().runs.concat([[2, 1, 0, 1]]);
  const got = ['residence', 'store', 'factory'].map((use) => {
    const f = face(M.map({ use, runs }, S('n')), 's', 0, 2, 1);
    assert.strictEqual(f.projection, true);
    return lay(f);
  });
  assert.deepStrictEqual(got, [[['bay-window', 4, 4]], [['display-window', 4, 4]], [['loading-dock', 4, 4]]]);
});
t('a bump-out\'s return walls are not projections, and the wall behind it splits in two', () => {
  const r = M.map({ use: 'residence', runs: CAPE().runs.concat([[2, 1, 0, 1]]) }, S('n'));
  assert.strictEqual(face(r, 'e', 0, 1, 2).projection, false);
  assert.deepStrictEqual([face(r, 's', 0, 1, 0).cubes, face(r, 's', 0, 1, 2).cubes], [1, 1]);
});
t('a lone cube is not a projection (nothing behind its ends)', () => {
  const r = M.map(box('residence', 1, 1, 1), S('n'));
  assert.ok(r.facades.every((f) => !f.projection));
  assert.strictEqual(r.facades.length, 4);
});
t('roles: front, the opposite side rear, the other two side', () => {
  const r = M.map(CAPE(), S('e'));
  assert.deepStrictEqual(r.facades.map((f) => [f.side, f.role]), [['n', 'side'], ['e', 'front'], ['s', 'side'], ['w', 'rear']]);
});
t('façades come in side order n, e, s, w, then story, line and start', () => {
  const r = M.map(box('office', 1, 2, 2), S('s'));
  assert.deepStrictEqual(r.facades.map((f) => f.side + f.z), ['n0', 'n1', 'e0', 'e1', 's0', 's1', 'w0', 'w1']);
});
t('windows stack: two façades of one length get the same centres, story over story', () => {
  const r = M.map(box('residence', 2, 3, 3), S('s'));
  const up = [1, 2].map((z) => face(r, 'n', z, 0).openings.map((o) => o.centre));
  assert.deepStrictEqual(up, [[4, 8, 12, 16, 20], [4, 8, 12, 16, 20]]);
});
t('the layout formula: n is the largest with (n-1)p + w <= W - 2m; an even count is still centred', () => {
  // office, 2 cubes: W 16, m 2, w 2, p 4 -> n = 3 at 4, 8, 12; civic, 3 cubes: W 24, m 4, w 2, p 6 -> n = 3 at 6, 12, 18
  assert.deepStrictEqual(face(M.map(box('office', 1, 2, 1), S('n')), 's', 0, 0).openings.map((o) => o.centre), [4, 8, 12]);
  assert.deepStrictEqual(face(M.map(box('civic', 1, 3, 1), S('n')), 's', 0, 0).openings.map((o) => o.centre), [6, 12, 18]);
  // barn side, 4 cubes: W 32, m 4, w 2, p 8 -> n = 3 at 8, 16, 24
  assert.deepStrictEqual(face(M.map(box('barn', 1, 4, 1), S('w')), 'n', 0, 0).openings.map((o) => o.centre), [8, 16, 24]);
  // an even count is centred too: pitch 8 on 2 cubes -> n = 2 at 4 and 12, symmetric about 8
  const T = M.table(); T.uses.office.other_ground.pitch = 8;
  assert.deepStrictEqual(face(M.map(box('office', 1, 2, 1), S('n'), T), 's', 0, 0).openings.map((o) => o.centre), [4, 12]);
});
t('a façade too narrow for even one opening gets none', () => {
  // a barn's 1-cube side: W 8, m 4, room 0 < 2
  assert.deepStrictEqual(face(M.map(box('barn', 1, 1, 1), S('n')), 'e', 0, 0).openings, []);
});
t('the barn: a great door laid first drops the small windows it covers; a hay door alone above', () => {
  const r = M.map(box('barn', 2, 4, 2), S('s'));
  assert.deepStrictEqual(lay(face(r, 's', 0, 1)), [['small-window', 8, 2], ['great-door', 16, 8], ['small-window', 24, 2]]);
  assert.deepStrictEqual(lay(face(r, 's', 1, 1)), [['hay-door', 16, 4]]);
});
t('the door goes on the longest front ground façade, the first on a tie', () => {
  // an L: row 0 has 3 cubes, row 1 has 1; the front n has one façade of 3; the s side has two of 1 and 2
  const L = { use: 'residence', runs: [[0, 0, 0, 1], [0, 1, 0, 1], [0, 2, 0, 1], [1, 0, 0, 1]] };
  assert.deepStrictEqual([M.map(L, S('s')).door.line, M.map(L, S('s')).door.from], [0, 1]);
  const twin = { use: 'residence', runs: [[0, 0, 0, 1], [0, 2, 0, 1]] };
  assert.strictEqual(M.map(twin, S('n')).door.from, 0);
});
t('the door is never moved to another side: too narrow says why', () => {
  const r = M.map(box('barn', 1, 1, 1), S('n'));   // W 8, margin 4 each side, a great door of 8
  assert.deepStrictEqual(r.door, { placed: false, why: 'too-narrow', side: 'n', z: 0, line: 0, from: 0 });
  assert.ok(r.facades.every((f) => f.openings.every((o) => o.source !== 'door')));
});
t('a front ground façade always exists: the door\'s host is found for any building', () => {
  const up = { use: 'residence', runs: [[0, 0, 0, 1], [1, 0, 1, 2]] };   // two cubes touching only at an edge
  for (const front of ['n', 'e', 's', 'w']) assert.strictEqual(M.map(up, S(front)).door.z, 0);
});
t('a ground story is the building\'s lowest; a face only above it gets the upper slot', () => {
  const r = M.map({ use: 'barn', runs: [[0, 0, 0, 1], [0, 1, 0, 1], [1, 0, 0, 2], [1, 1, 0, 2]] }, S('n'));
  assert.deepStrictEqual(lay(face(r, 'n', 1, 1)), [['hay-door', 8, 4]]);   // the upper front: one hay door, centred
  assert.deepStrictEqual(lay(face(r, 'n', 0, 0)), [['great-door', 8, 8]]);
});
t('end doors: a side-hall door one margin in', () => {
  const T = M.table(); T.uses.residence.door.at = 'end';
  assert.deepStrictEqual(lay(face(M.map(CAPE(), S('s'), T), 's', 0, 1)), [['door', 3, 2], ['window', 8, 2], ['window', 12, 2], ['window', 16, 2], ['window', 20, 2]]);
});
t('every opening names its frame\'s palette role and the story-cube face its centre falls in', () => {
  const r = M.map(CAPE(), S('s'));
  const f = face(r, 's', 0, 1);
  assert.deepStrictEqual(f.openings.map((o) => o.role), ['trim', 'trim', 'door', 'trim', 'trim']);
  assert.deepStrictEqual(f.openings.map((o) => o.cube), [[1, 0], [1, 1], [1, 1], [1, 2], [1, 2]]);
  assert.deepStrictEqual(face(r, 'w', 0, 0).openings.map((o) => o.cube), [[0, 0], [1, 0], [1, 0]]);
});
t('an override blanks a face: it owns the openings centred on it, the door among them', () => {
  const r = M.map(CAPE(), S('s', [{ at: [1, 1, 0, 's'], set: 'blank' }]));
  assert.deepStrictEqual(lay(face(r, 's', 0, 1)), [['window', 4, 2], ['window', 16, 2], ['window', 20, 2]]);
  assert.deepStrictEqual(r.door, { placed: false, why: 'overridden', side: 's', z: 0, line: 1, from: 0 });
});
t('an override sets one opening centred on its face and drops what it overlaps', () => {
  const r = M.map(CAPE(), S('s', [{ at: [1, 0, 0, 's'], set: { kind: 'display-window', width: 8 } }]));
  assert.deepStrictEqual(lay(face(r, 's', 0, 1)), [['display-window', 4, 8], ['door', 12, 2], ['window', 16, 2], ['window', 20, 2]]);
  assert.strictEqual(face(r, 's', 0, 1).openings[0].source, 'override');
});
t('an override drops a wide opening it overlaps from faces away (an opening may reach four faces each side)', () => {
  const T = M.table(); T.uses.residence.door.at = 'end'; T.uses.residence.front_ground = { kind: 'display-window', layout: 'one', width: 40 };
  const b = box('residence', 1, 7, 1);   // W 56: the display window centred at 28 spans 8..48, faces 1 to 5
  const plain = face(M.map(b, S('s'), T), 's', 0, 0);
  assert.deepStrictEqual(lay(plain), [['door', 3, 2], ['display-window', 28, 40]]);
  const r = M.map(b, S('s', [{ at: [0, 1, 0, 's'], set: { kind: 'window', width: 2 } }]), T);
  assert.deepStrictEqual(lay(face(r, 's', 0, 0)), [['door', 3, 2], ['window', 12, 2]]);
});
t('an override survives a use change and a table change (G-OVERRIDE-ON-THE-COARSE)', () => {
  const O = [{ at: [1, 2, 0, 's'], set: 'blank' }];
  for (const use of ['residence', 'store', 'office', 'factory']) {
    const f = face(M.map({ use, runs: CAPE().runs }, S('s', O)), 's', 0, 1);
    assert.ok(f.openings.every((o) => o.centre < 16), use);
  }
});
t('an override on a face that is not exposed is an orphan, never silently dropped', () => {
  const r = M.map(CAPE(), S('s', [{ at: [0, 0, 0, 's'], set: 'blank' }, { at: [9, 9, 0, 'n'], set: 'blank' }]));
  assert.deepStrictEqual(r.orphans, [{ index: 0, at: [0, 0, 0, 's'] }, { index: 1, at: [9, 9, 0, 'n'] }]);
});
t('the default table is the vernacular pack read straight, and it passes its own laws', () => {
  const T = M.table();
  assert.deepStrictEqual(M.checkTable(T), { ok: true, kinds: 11, uses: 6 });
  assert.deepStrictEqual(Object.keys(T.uses), ['barn', 'civic', 'factory', 'office', 'residence', 'store']);
  assert.strictEqual(T.uses.store.bay.kind, 'display-window');
  assert.strictEqual(T.uses.factory.bay.kind, 'loading-dock');
});
t('table refusals, in order', () => {
  const T = () => M.table();
  refused(M.checkTable(null), 'table-bad', null);
  refused(M.checkTable(Object.assign(T(), { extra: 1 })), 'table-bad', null);
  refused(M.checkTable(Object.assign(T(), { v: 3 })), 'table-version', null);   // v1.2: v1 and v2 are tables; v3 is not
  refused(M.checkTable(Object.assign(T(), { v: 3, uses: 3 })), 'table-version', null);   // the version before the content
  refused(M.checkTable(Object.assign(T(), { kinds: {} })), 'table-bad', 'kinds');
  const k1 = T(); k1.kinds.Window = { role: 'trim' }; refused(M.checkTable(k1), 'kind-bad', 'Window');
  const k2 = T(); k2.kinds.window = { role: 'glass' }; refused(M.checkTable(k2), 'kind-bad', 'window');
  const u1 = T(); delete u1.uses.barn; refused(M.checkTable(u1), 'table-uses-bad', null);
  const u2 = T(); u2.uses.barn.extra = 1; refused(M.checkTable(u2), 'use-entry-bad', 'barn');
  const b1 = T(); b1.uses.civic.bay.kind = 'porthole'; refused(M.checkTable(b1), 'bay-bad', 'civic');
  const d1 = T(); d1.uses.civic.door.kind = 'window'; refused(M.checkTable(d1), 'door-bad', 'civic');   // a door must be a door
  const d2 = T(); d2.uses.civic.door.at = 'middle'; refused(M.checkTable(d2), 'door-bad', 'civic');
  const s1 = T(); s1.uses.office.front_ground.pitch = 1; refused(M.checkTable(s1), 'slot-bad', ['office', 'front_ground']);
  const s2 = T(); s2.uses.office.front_upper.width = 3; refused(M.checkTable(s2), 'slot-bad', ['office', 'front_upper']);
  const s3 = T(); s3.uses.office.other_ground = { layout: 'none', kind: 'window' }; refused(M.checkTable(s3), 'slot-bad', ['office', 'other_ground']);
  const s4 = T(); s4.uses.office.front_ground.layout = 'one'; refused(M.checkTable(s4), 'slot-bad', ['office', 'front_ground']);
  const m1 = T(); m1.uses.office.margin = -1; refused(M.checkTable(m1), 'margin-bad', 'office');
  const m2 = T(); m2.uses.office.margin = 'x'; m2.uses.office.front_ground = 0; refused(M.checkTable(m2), 'slot-bad', ['office', 'front_ground']);
});
t('pitch below width is refused (openings must never overlap); pitch equal to width is allowed (they touch)', () => {
  const a = M.table(); a.uses.store.front_ground.pitch = 2; refused(M.checkTable(a), 'slot-bad', ['store', 'front_ground']);
  const b = M.table(); b.uses.store.front_ground.pitch = 4; assert.ok(M.checkTable(b).ok);
});
t('touching openings are not overlapping: a door laid first keeps the windows it only touches', () => {
  const T = M.table(); T.uses.store.front_ground.pitch = 4;   // display windows of 4 at pitch 4: a run of glass, edge to edge
  assert.deepStrictEqual(lay(face(M.map({ use: 'store', runs: CAPE().runs }, S('n'), T), 'n', 0, 0)),
    [['display-window', 4, 4], ['display-window', 8, 4], ['recessed-door', 12, 4], ['display-window', 16, 4], ['display-window', 20, 4]]);
});
t('a none slot lays nothing, and a one slot lays one centred', () => {
  const T = M.table(); T.uses.office.other_ground = { layout: 'none' }; T.uses.office.front_ground = { kind: 'window', layout: 'one', width: 2 };
  const r = M.map(box('office', 1, 3, 1), S('s'), T);
  assert.deepStrictEqual(lay(face(r, 'n', 0, 0)), []);
  assert.deepStrictEqual(lay(face(r, 's', 0, 0)), [['door', 12, 2]]);   // the one window at 12 is under the door
});
t('building refusals by name, the table first, then the building, then the setting', () => {
  refused(M.map(null, S('n')), 'building-bad', null);
  refused(M.map({ use: 'castle', runs: [[0, 0, 0, 1]] }, S('n')), 'use-bad', null);
  refused(M.map({ use: 'barn', runs: [] }, S('n')), 'runs-bad', null);
  refused(M.map({ use: 'barn', runs: [[0, 0, 1, 1]] }, S('n')), 'run-bad', 0);
  refused(M.map({ use: 'barn', runs: [[0, 0, 0, 1], [0, 0, 0, 2]] }, S('n')), 'runs-not-canonical', 1);
  assert.ok(M.map({ use: 'barn', runs: [[0, 0, 0, 1], [0, 0, 1, 2]] }, S('n')).ok);   // touching runs in one column
  refused(M.map({ use: 'barn', runs: [[0, 0, 0, 65537]] }, S('n')), 'building-too-big', null);
  refused(M.map({ use: 'barn', runs: [[0, 0, 0, 1], [0, 4096, 0, 1]] }, S('n')), 'building-too-big', null);
  const tall = []; for (let c = 0; c < 17; c++) tall.push([0, c, 0, 4000]);   // every extent in bounds, 68,000 cubes
  refused(M.map({ use: 'barn', runs: tall }, S('n')), 'building-too-big', null);
  refused(M.map(null, S('n'), { v: 1 }), 'table-bad', null);
  refused(M.map(CAPE(), null), 'setting-bad', null);
});
t('setting refusals by name', () => {
  refused(M.map(CAPE(), { v: 2, front: 'n', overrides: [] }), 'setting-version', null);
  refused(M.map(CAPE(), { v: 1, front: 'north', overrides: [] }), 'front-bad', null);
  refused(M.map(CAPE(), { v: 1, front: 'n', overrides: {} }), 'overrides-bad', null);
  refused(M.map(CAPE(), S('n', [{ at: [0, 0, 0, 'up'], set: 'blank' }])), 'override-bad', 0);
  refused(M.map(CAPE(), S('n', [{ at: [0, 0, 0, 'n'], set: { kind: 'window', width: 10 } }])), 'override-bad', 0);
  refused(M.map(CAPE(), S('n', [{ at: [0, 0, 0, 'n'], set: { kind: 'porthole', width: 2 } }])), 'override-bad', 0);
  refused(M.map(CAPE(), S('n', [{ at: [0, 0, 0, 'n'], set: 'blank' }, { at: [0, 0, 0, 'n'], set: 'blank' }])), 'override-twice', 1);
});
t('decimal spellings of whole numbers read as the numbers they are', () => {
  const r = M.map({ use: 'residence', runs: [[0, 0, 0, 1.0], [0, 1, 0, 1], [0, 2, 0, 1]] }, S('n'));
  assert.ok(r.ok);
  assert.strictEqual(face(r, 'n', 0, 0).openings.length, 5);
});
t('purity: the same input twice gives the same answer, and the inputs are not changed', () => {
  const b = CAPE(), s = S('s', [{ at: [1, 0, 0, 's'], set: 'blank' }]), T = M.table();
  const before = JSON.stringify([b, s, T]);
  assert.strictEqual(M.canonical(M.map(b, s, T)), M.canonical(M.map(b, s, T)));
  assert.strictEqual(JSON.stringify([b, s, T]), before);
});
t('the module half reads nothing: no require, no clock, no randomness', () => {
  const src = fs.readFileSync(path.join(__dirname, 'use-map.js'), 'utf8').split('// ---- CLI')[0];
  assert.ok(!/require\(|Date\b|Math\.random|performance\./.test(src.split("'use strict';")[1]));
});
t('a value behind a getter is no value, and the getter never runs', () => {
  let n = 0;
  const b = CAPE(); Object.defineProperty(b, 'use', { enumerable: true, get: () => { n++; return 'store'; } });
  refused(M.map(b, S('n')), 'use-bad', null);
  const s = { v: 1, overrides: [] }; Object.defineProperty(s, 'front', { enumerable: true, get: () => { n++; return 'n'; } });
  refused(M.map(CAPE(), s), 'setting-bad', null);
  assert.strictEqual(n, 0);
});
t('every own key of a table is judged, enumerable or not; a symbol key is no key; a NaN length is no list', () => {
  const T = M.table(); Object.defineProperty(T.kinds, 'Hidden', { enumerable: false, value: { role: 'trim' } });
  refused(M.checkTable(T), 'kind-bad', 'Hidden');
  const T2 = M.table(); T2.kinds[Symbol('x')] = { role: 'trim' };
  refused(M.checkTable(T2), 'table-bad', 'kinds');
  const p = new Proxy([], { get: (o, k) => (k === 'length' ? NaN : o[k]), getOwnPropertyDescriptor: (o, k) => (k === 'length' ? { value: NaN, writable: true, enumerable: false, configurable: false } : Reflect.getOwnPropertyDescriptor(o, k)) });
  refused(M.map({ use: 'barn', runs: p }, S('n')), 'runs-bad', null);
  const r = Proxy.revocable({}, {}); r.revoke();
  refused(M.map(r.proxy, S('n')), 'building-bad', null);
});
t("a judged run is never read again through the caller's iterator", () => {
  const b = CAPE(); b.runs[0][Symbol.iterator] = function* () { yield 7; yield 7; yield 0; yield 3; };
  assert.deepStrictEqual(M.map(b, S('s')), M.map(CAPE(), S('s')));
});
t('CLI: table, check-table, map with and without a table, refusals, usage', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'use-map-'));
  const w = (n, v) => { const f = path.join(dir, n); fs.writeFileSync(f, typeof v === 'string' ? v : JSON.stringify(v)); return f; };
  const run = (...a) => spawnSync(process.execPath, [path.join(__dirname, 'use-map.js'), ...a], { encoding: 'utf8' });
  const b = w('b.json', CAPE()), s = w('s.json', S('s')), T = w('t.json', M.table()), bad = w('bad.json', '{');
  let r = run('table'); assert.strictEqual(r.status, 0); assert.deepStrictEqual(JSON.parse(r.stdout).table, M.table());
  r = run('check-table', T); assert.strictEqual(r.status, 0);
  r = run('map', b, s); assert.strictEqual(r.status, 0); assert.strictEqual(r.stdout, M.canonical(M.map(CAPE(), S('s'))) + '\n');
  r = run('map', b, s, T); assert.strictEqual(r.status, 0);
  r = run('map', b, s, bad); assert.strictEqual(r.status, 3); assert.strictEqual(JSON.parse(r.stderr).reason, 'unreadable');
  r = run('map', bad, s, T); assert.strictEqual(r.status, 3); assert.strictEqual(JSON.parse(r.stderr).reason, 'unreadable');
  r = run('map', w('nb.json', { use: 'castle', runs: [] }), path.join(dir, 'missing.json')); assert.strictEqual(JSON.parse(r.stderr).reason, 'use-bad');   // the building before the setting's file
  r = run('map', b); assert.strictEqual(r.status, 2);
  r = run(); assert.strictEqual(r.status, 2);
  r = run('--help'); assert.strictEqual(r.status, 0); assert.ok(r.stdout.includes('does NOT draw a tile'));
});
t('the CLI judges the table before it opens the building, and long answers are not cut', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'use-map-'));
  const T = M.table(); T.v = 9;
  fs.writeFileSync(path.join(dir, 't.json'), JSON.stringify(T));
  let r = spawnSync(process.execPath, [path.join(__dirname, 'use-map.js'), 'map', path.join(dir, 'nope.json'), path.join(dir, 'nope2.json'), path.join(dir, 't.json')], { encoding: 'utf8' });
  assert.strictEqual(JSON.parse(r.stderr).reason, 'table-version');
  fs.writeFileSync(path.join(dir, 'big.json'), JSON.stringify(box('residence', 40, 40, 3)));
  fs.writeFileSync(path.join(dir, 's.json'), JSON.stringify(S('s')));
  r = spawnSync(process.execPath, [path.join(__dirname, 'use-map.js'), 'map', path.join(dir, 'big.json'), path.join(dir, 's.json')], { encoding: 'utf8', maxBuffer: 1 << 26 });
  assert.ok(r.stdout.length > 65536);
  assert.strictEqual(r.stdout, M.canonical(M.map(box('residence', 40, 40, 3), S('s'))) + '\n');
});
t('resource bound: an override reads only its own line (4,096 overrides cost about what none do)', () => {
  // 16,384 cubes, none touching: four façades each, the most façades the bound allows
  const runs = []; for (let r = 0; r < 256; r += 2) for (let c = 0; c < 256; c += 2) runs.push([r, c, 0, 1]);
  const ov = []; for (let i = 0; i < 4096; i++) ov.push({ at: [(i >> 5) * 2, (i & 31) * 2, 0, 's'], set: 'blank' });
  const time = (o) => { const t0 = process.hrtime.bigint(); const r = M.map({ use: 'residence', runs }, S('n', o)); return [Number(process.hrtime.bigint() - t0), r]; };
  time([]);   // warm
  const [none] = time([]), [some, r] = time(ov);
  assert.ok(r.ok && r.facades.length === 65536 && r.orphans.length === 0);
  assert.ok(some < 2.5 * none, 'overrides cost ' + (some / none).toFixed(2) + ' times the map');
});
t('resource bound, the other shape: 4,096 overrides on one long wall of 4,096 openings cost about what none do (read 1 f5)', () => {
  const T = M.table();
  for (const u of Object.keys(T.uses)) Object.assign(T.uses[u], { margin: 0, front_ground: { kind: 'window', layout: 'even', pitch: 2, width: 2 }, front_upper: { layout: 'none' }, other_ground: { layout: 'none' }, other_upper: { layout: 'none' } });
  const runs = []; for (let c = 0; c < 4096; c++) runs.push([0, c, 0, 1]);
  const ov = []; for (let c = 0; c < 4096; c++) ov.push({ at: [0, c, 0, 'n'], set: c % 2 ? 'blank' : { kind: 'door', width: 8 } });
  const time = (o) => { const t0 = process.hrtime.bigint(); const r = M.map({ use: 'residence', runs }, S('n', o), T); return [Number(process.hrtime.bigint() - t0), r]; };
  time([]); time(ov); time([]); time(ov);   // warm twice
  // the least of five runs: the cost the code itself takes, with the box's load filtered out (owed
  // use-map-resource-witness-flakes-under-load: the median of three read a loaded box, S01.0233)
  const least = (o) => { let best = null; for (let i = 0; i < 5; i++) { const x = time(o); if (best === null || x[0] < best[0]) best = x; } return best; };
  const [none] = least([]), [some, r] = least(ov);
  assert.ok(r.ok && r.door.why === 'overridden');
  const wall = r.facades.find((f) => f.side === 'n');
  assert.strictEqual(wall.openings.length, 2048);   // one door of 8 on every even face; the odd faces blank
  assert.ok(some < 2.5 * none, 'overrides cost ' + (some / none).toFixed(2) + ' times the map');
});
t('canonical serializes a plain value without running the caller\'s code, and answers null for anything else (read 1 f1)', () => {
  let ran = 0;
  assert.strictEqual(M.canonical({ get x() { ran++; return 7; } }), null);
  const a = [1, { b: 2 }]; a.map = () => ['99']; Object.defineProperty(a, 'constructor', { get() { ran++; return Array; } });
  assert.strictEqual(M.canonical(a), '[1,{"b":2}]');
  assert.strictEqual(M.canonical({ get x() { throw new Error('boom'); } }), null);
  const h = { a: 1 }; Object.defineProperty(h, 'hidden', { value: 2, enumerable: false });
  assert.strictEqual(M.canonical(h), '{"a":1,"hidden":2}');   // every own key, as the reader reads
  assert.strictEqual(M.canonical([1, , 3]), null);   // a hole
  assert.strictEqual(M.canonical({ x: NaN }), null);
  assert.strictEqual(M.canonical({ [Symbol('s')]: 1 }), null);
  assert.strictEqual(M.canonical({ f() {} }), null);
  const r = Proxy.revocable({}, {}); r.revoke();
  assert.strictEqual(M.canonical(r.proxy), null);
  assert.strictEqual(ran, 0);
  assert.strictEqual(M.canonical({ b: [1, 'x', null, true], a: -0.5 }), '{"a":-0.5,"b":[1,"x",null,true]}');
});
t('the exports are frozen, and the edge says what it does not do', () => {
  assert.ok(Object.isFrozen(M));
  assert.ok(/does NOT draw a tile, choose a style, pick the front, roof a building/.test(M.EDGE));
});
// ---- v1.2: the front-face column (the vernacular pack §3), owed use-map-table-front-face (plat-default-front part 2)
const v1 = () => { const T = M.table(); T.v = 1; for (const u of Object.keys(T.uses)) delete T.uses[u].front_face; return T; };
t('v1.2: the default table is v2 and carries §3\'s front face per use, null where §3 is silent', () => {
  const T = M.table();
  assert.strictEqual(T.v, 2);
  const faces = Object.fromEntries(Object.entries(T.uses).map(([u, e]) => [u, e.front_face]));
  assert.deepStrictEqual(faces, { barn: 'gable', civic: null, factory: 'eave', office: null, residence: 'eave', store: 'gable' });
});
t('v1.2: face() answers a use\'s front face from the default table or the caller\'s', () => {
  assert.deepStrictEqual(M.face('residence'), { ok: true, use: 'residence', face: 'eave' });
  assert.deepStrictEqual(M.face('store'), { ok: true, use: 'store', face: 'gable' });
  assert.deepStrictEqual(M.face('civic'), { ok: true, use: 'civic', face: null });
  const T = M.table(); T.uses.residence.front_face = 'gable';   // a Greek Revival house table
  assert.deepStrictEqual(M.face('residence', T), { ok: true, use: 'residence', face: 'gable' });
  assert.deepStrictEqual(M.face('barn', v1()), { ok: true, use: 'barn', face: null });   // a v1 table names no face
});
t('v1.2: face() judges the table before the use', () => {
  refused(M.face('castle'), 'use-bad', null);
  refused(M.face('castle', null), 'table-bad', null);
  const T = M.table(); T.uses.barn.front_face = 'roof';
  refused(M.face('residence', T), 'front-face-bad', 'barn');
});
t('v1.2: a v1 table still passes and maps as before; the column belongs to v2 alone', () => {
  assert.deepStrictEqual(M.checkTable(v1()), { ok: true, kinds: 11, uses: 6 });
  assert.deepStrictEqual(M.map(CAPE(), S('s'), v1()), M.map(CAPE(), S('s')));
  const a = v1(); a.uses.barn.front_face = 'eave'; refused(M.checkTable(a), 'use-entry-bad', 'barn');
  const b = M.table(); delete b.uses.barn.front_face; refused(M.checkTable(b), 'use-entry-bad', 'barn');
  const c = M.table(); c.uses.store.front_face = 1; refused(M.checkTable(c), 'front-face-bad', 'store');
  const d = M.table(); d.uses.civic.front_face = 'gable'; assert.ok(M.checkTable(d).ok);
});
t('v1.2: the CLI face verb prints the canonical answer, or refuses with exit 3', () => {
  const g = spawnSync('node', [path.join(__dirname, 'use-map.js'), 'face', 'barn'], { encoding: 'utf8' });
  assert.deepStrictEqual([g.status, g.stdout], [0, '{"face":"gable","ok":true,"use":"barn"}\n']);
  const o = spawnSync('node', [path.join(__dirname, 'use-map.js'), 'face', 'castle'], { encoding: 'utf8' });
  assert.strictEqual(o.status, 3);
  assert.deepStrictEqual(JSON.parse(o.stderr), { ok: false, reason: 'use-bad', at: null });
});
t('browser attach', () => {
  const vm = require('vm');
  const ctx = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'use-map.js'), 'utf8').split('// ---- CLI')[0], ctx);
  assert.strictEqual(ctx.window.ForestGifts['use-map'].map(CAPE(), S('s')).door.centre, 12);
});

process.stdout.write('test_use-map: ' + pass + ' passed, ' + fail + ' failed\n');
process.exitCode = fail ? 1 : 0;
