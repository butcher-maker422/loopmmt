// SPDX-License-Identifier: MIT
// test_style-check.js — the style-check battery. Run: node test_style-check.js
'use strict';
const assert = require('assert');
const cp = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const G = require('./style-check.js');

const tests = [];
const t = (name, fn) => tests.push([name, fn]);

// colours as the house colour tool reads them (address and ISCC-NBS names)
const SAGE = { id: 'sage', hex: '#8a9a5b', address: 'ok1:0.658/-0.045/0.076', names: ['moderate yellow green'], bound: 'measured' };
const TAN = { id: 'tan', hex: '#d2b48c', address: 'ok1:0.786/0.017/0.062', names: ['light yellowish brown'], bound: 'measured' };
const RED = { id: 'brick', hex: '#8b3a3a', address: 'ok1:0.458/0.103/0.042', names: ['moderate red'], bound: 'measured' };
const EDGE2 = { id: 'edge', hex: '#b92152', address: 'ok1:0.518/0.184/0.028', names: ['vivid red', 'vivid purplish red'], bound: 'measured' };
const SLATE = { id: 'slate', hex: '#708090', address: 'ok1:0.593/-0.011/-0.029', names: ['grayish blue'], bound: 'measured' };
const copy = (x) => JSON.parse(JSON.stringify(x));
const pack = (over) => Object.assign({
  v: 1, style: 'cape',
  tiles: { residence: { '1': 'corner', '2': 'edge-run', '5': 'wall-face' }, barn: { '10': 'b10', '9': 'b9' } },
  palette: { v: 1, colors: [RED, EDGE2, SAGE, SLATE, TAN].map(copy) },
  roles: { wall: 'tan', trim: 'sage', roof: 'brick', door: 'slate', base: 'edge' },
}, over || {});
// a 2 x 2 x 2 box and its corner classes as lattice-lookup names them: 1 (a corner), 2 (an edge), 5 (a face)
const BOX = { use: 'residence', runs: [[0, 0, 0, 2], [0, 1, 0, 2], [1, 0, 0, 2], [1, 1, 0, 2]] };
const refuse = (r, reason, at) => { assert.strictEqual(r.ok, false, JSON.stringify(r).slice(0, 200)); assert.strictEqual(r.reason, reason); if (at !== undefined) assert.deepStrictEqual(r.at, at); };
const ans = (c) => ({ id: c.id, hex: c.hex, address: c.address, names: c.names.slice(), honest: c.names.join(' or ') });

// ---- the verdict ----
t('a pack loads: each use\'s classes in number order, and the style\'s paint answered role by role in full', () => {
  assert.deepStrictEqual(G.load(pack()), { ok: true, style: 'cape', uses: { barn: [9, 10], residence: [1, 2, 5] },
    paint: { base: ans(EDGE2), door: ans(SLATE), roof: ans(RED), trim: ans(SAGE), wall: ans(TAN) } });
});
t('a boundary colour shows every block it touches', () => assert.strictEqual(G.load(pack()).paint.base.honest, 'vivid red or vivid purplish red'));
t('a pack with no tiles at all loads: completeness is asked of a building, not of the pack', () => {
  assert.deepStrictEqual(G.load(pack({ tiles: {} })).uses, {});
});
t('covered: every class the box meets has a tile for its use', () => {
  assert.deepStrictEqual(G.check(pack(), BOX).coverage, { use: 'residence', complete: true, covered: 3, missing: [] });
});
t('not covered: each missing class named with the first corner that meets it', () => {
  const p = pack({ tiles: { residence: { '1': 'corner', '3': 'other' } } });
  assert.deepStrictEqual(G.check(p, BOX).coverage, { use: 'residence', complete: false, covered: 1,
    missing: [{ class: 2, first: [-1, -1, 0] }, { class: 5, first: [-1, 0, 0] }] });
});
t("tiles for another use do not cover the building's own", () => {
  // kills: SC7 — coverage read from any use's tiles
  const p = pack({ tiles: { store: { '1': 'a', '2': 'b', '5': 'c' } } });
  assert.deepStrictEqual(G.check(p, BOX).coverage.missing.map((m) => m.class), [1, 2, 5]);
});

// ---- the pack's laws, in order ----
t('a pack is exactly {v, style, tiles, palette, roles}', () => {
  refuse(G.load(null), 'pack-bad'); refuse(G.load([]), 'pack-bad');
  refuse(G.load(Object.assign(pack(), { extra: 1 })), 'pack-bad');
  const p = pack(); delete p.roles; refuse(G.load(p), 'pack-bad');
});
t('the style is a name; the tiles an object; then the version', () => {
  refuse(G.load(pack({ style: 'Cape' })), 'pack-bad', 'style');
  refuse(G.load(pack({ tiles: [] })), 'pack-bad', 'tiles');
  refuse(G.load(pack({ v: 2 })), 'pack-version');
});
t('the shape is judged before the version, as lattice-lookup judges a pack', () => {
  // kills: SC5 — the version judged first
  refuse(G.load(pack({ v: 2, style: 'Cape' })), 'pack-bad', 'style');
  refuse(G.load(pack({ v: 2, tiles: 'x' })), 'pack-bad', 'tiles');
});
t("the tiles keep lattice-lookup's laws: a known use, an object, classes 1 to 20, a tile name", () => {
  refuse(G.load(pack({ tiles: { shed: {} } })), 'pack-use-bad', 'shed');
  refuse(G.load(pack({ tiles: { barn: [] } })), 'pack-bad', 'barn');
  for (const k of ['0', '21', '07', 'x']) refuse(G.load(pack({ tiles: { barn: { [k]: 't' } } })), 'pack-class-bad', ['barn', k]);
  refuse(G.load(pack({ tiles: { barn: { '5': 'Bad' } } })), 'pack-tile-bad', ['barn', '5']);
  refuse(G.load(pack({ tiles: { barn: { '5': 5 } } })), 'pack-tile-bad', ['barn', '5']);
});
t('the first broken use and class are named in key order', () => {
  refuse(G.load(pack({ tiles: { store: { '3': 'Bad' }, barn: { '12': 'Bad', '0': 't' } } })), 'pack-class-bad', ['barn', '0']);
});
t('the tiles, then the roles\' shape, then the palette: the first broken law wins', () => {
  // kills: SC6 — the palette judged before the tiles and the roles
  const badPal = { v: 2, colors: [] };
  refuse(G.load(pack({ tiles: { shed: {} }, palette: badPal })), 'pack-use-bad', 'shed');
  refuse(G.load(pack({ roles: { wall: 'tan' }, palette: badPal })), 'roles-bad');
});
t('the roles are exactly wall, trim, roof, door and base', () => {
  refuse(G.load(pack({ roles: { wall: 'tan', trim: 'sage', roof: 'brick', door: 'slate' } })), 'roles-bad');
  refuse(G.load(pack({ roles: { wall: 'tan', trim: 'sage', roof: 'brick', door: 'slate', base: 'edge', chimney: 'tan' } })), 'roles-bad');
  refuse(G.load(pack({ roles: 'tan' })), 'roles-bad');
});
t('a role bound to no palette colour is named, the first in the order base, door, roof, trim, wall', () => {
  refuse(G.load(pack({ roles: { wall: 'x1', trim: 'sage', roof: 'brick', door: 'x2', base: 'edge' } })), 'role-unbound', 'door');
  refuse(G.load(pack({ roles: { wall: 'tan', trim: 'sage', roof: 3, door: 'slate', base: 'edge' } })), 'role-unbound', 'roof');
});
t("the palette keeps palette-binding's laws", () => {
  const pal = (colors, v) => pack({ palette: { v: v === undefined ? 1 : v, colors } });
  refuse(G.load(pack({ palette: { colors: [TAN] } })), 'palette-bad');
  refuse(G.load(pal([TAN], 2)), 'palette-version');
  refuse(G.load(pal([])), 'colors-bad');
  const many = []; for (let i = 0; i < 65; i++) many.push(Object.assign(copy(TAN), { id: 'c' + String(i).padStart(2, '0') }));
  refuse(G.load(pal(many)), 'colors-bad');
  refuse(G.load(pal([Object.assign(copy(TAN), { hex: '#D2B48C' })])), 'color-bad', 0);
  refuse(G.load(pal([Object.assign(copy(TAN), { names: ['tan'] })])), 'color-bad', 0);
  refuse(G.load(pal([Object.assign(copy(TAN), { names: ['moderate red', 'moderate red'] })])), 'color-bad', 0);
  refuse(G.load(pal([TAN, SAGE].map(copy))), 'colors-not-canonical', 1);
  refuse(G.load(pal([copy(TAN), Object.assign(copy(SAGE), { id: 'tan' })])), 'colors-not-canonical', 1);   // kills: SC19, a repeated id
});
t('an unmeasured name is refused: a promise the bound cannot keep', () => {
  // kills: SC4 — an unmeasured bound accepted
  refuse(G.load(pack({ palette: { v: 1, colors: [Object.assign(copy(TAN), { bound: 'unmeasured' })] } })), 'color-bad', 0);
});

// ---- the building's laws ----
t("a building keeps lattice-lookup's laws, and the pack is judged first", () => {
  refuse(G.check(pack(), null), 'building-bad');
  refuse(G.check(pack(), { use: 'castle', runs: BOX.runs }), 'use-bad');
  refuse(G.check(pack(), { use: 'residence', runs: [] }), 'runs-bad');
  refuse(G.check(pack(), { use: 'residence', runs: [[0, 0, 1, 1]] }), 'run-bad', 0);
  refuse(G.check(pack(), { use: 'residence', runs: [[0, 0, 0, 1.5]] }), 'run-bad', 0);
  refuse(G.check(pack(), { use: 'residence', runs: [[0, 1, 0, 1], [0, 0, 0, 1]] }), 'runs-not-canonical', 1);
  refuse(G.check(pack(), { use: 'residence', runs: [[0, 0, 0, 2], [0, 0, 1, 3]] }), 'runs-not-canonical', 1);
  refuse(G.check(pack(), { use: 'residence', runs: [[0, 0, 0, 1], [4096, 0, 0, 1]] }), 'building-too-big');
  refuse(G.check(pack({ v: 2 }), null), 'pack-version');
});

// ---- the reader: every value read once, by descriptor ----
t('a value behind a getter is no value, and the getter never runs', () => {
  // kills: SC1 — a reader that runs the getter (o[k]) instead of reading the descriptor
  let n = 0;
  const tiles = { residence: {} }; Object.defineProperty(tiles.residence, '1', { enumerable: true, get: () => { n++; return 'corner'; } });
  refuse(G.load(pack({ tiles })), 'pack-tile-bad', ['residence', '1']);
  const p = pack(); Object.defineProperty(p, 'style', { enumerable: true, get: () => { n++; return 'cape'; } });
  refuse(G.load(p), 'pack-bad');
  const b = copy(BOX); Object.defineProperty(b, 'use', { enumerable: true, get: () => { n++; return 'residence'; } });
  refuse(G.check(pack(), b), 'use-bad');
  assert.strictEqual(n, 0);
});
t('every own key is judged, enumerable or not, and a symbol key is no key', () => {
  // kills: SC2 — the own keys read by Object.keys, so a hidden own use escapes judgment
  const t1 = copy(pack().tiles); Object.defineProperty(t1, 'shed', { value: {} }); refuse(G.load(pack({ tiles: t1 })), 'pack-use-bad', 'shed');
  const t2 = copy(pack().tiles); t2[Symbol('s')] = {}; refuse(G.load(pack({ tiles: t2 })), 'pack-bad', 'tiles');
  const p = pack(); Object.defineProperty(p, 'hidden', { value: 1 }); refuse(G.load(p), 'pack-bad');
});
t("a list's own methods are never called: a palette's names are read by index", () => {
  const c = copy(TAN); c.names.slice = () => ['invented'];
  const p = pack({ palette: { v: 1, colors: [c] }, roles: { wall: 'tan', trim: 'tan', roof: 'tan', door: 'tan', base: 'tan' } });
  assert.deepStrictEqual(G.load(p).paint.wall.names, ['light yellowish brown']);
});
// ---- read 1 (Outside Read the-plat-style-check/1) ----
const nanList = (base) => new Proxy(base, { getOwnPropertyDescriptor(o, k) { const d = Reflect.getOwnPropertyDescriptor(o, k); return k === 'length' ? Object.assign({}, d, { value: NaN }) : d; } });
t('a list whose length is not a safe whole number is no list, in every list position', () => {
  // kills: SC20 — a NaN or fractional length passes the bounds and reads as an empty list
  for (const bad of [NaN, 1.5, Infinity]) {
    const lie = (base) => new Proxy(base, { getOwnPropertyDescriptor(o, k) { const d = Reflect.getOwnPropertyDescriptor(o, k); return k === 'length' ? Object.assign({}, d, { value: bad }) : d; } });
    const c = copy(TAN); c.names = lie(['light yellowish brown']);
    refuse(G.load(pack({ palette: { v: 1, colors: [c] }, roles: { wall: 'tan', trim: 'tan', roof: 'tan', door: 'tan', base: 'tan' } })), 'color-bad', 0);
    refuse(G.load(pack({ palette: { v: 1, colors: lie([copy(TAN)]) } })), 'colors-bad');
    refuse(G.check(pack(), { use: 'residence', runs: lie(copy(BOX.runs)) }), 'runs-bad');
    const b = copy(BOX); b.runs[0] = lie(b.runs[0]); refuse(G.check(pack(), b), 'run-bad', 0);
  }
});
t('a Proxy whose trap throws, or a revoked Proxy, is no value: refused at its place, never thrown', () => {
  // kills: SC22-SC24 — a throwing trap or a revoked Proxy escapes as an exception, or a revoked Proxy counts as an object
  const boom = new Proxy({}, { ownKeys() { throw new Error('trap'); } });
  refuse(G.load(boom), 'pack-bad');
  refuse(G.load(pack({ tiles: boom })), 'pack-bad', 'tiles');
  const r = Proxy.revocable({}, {}); r.revoke();
  refuse(G.load(pack({ roles: r.proxy })), 'roles-bad');
  refuse(G.check(pack(), r.proxy), 'building-bad');
  const d = new Proxy(copy(BOX), { getOwnPropertyDescriptor() { throw new Error('trap'); } });
  refuse(G.check(pack(), d), 'use-bad');
});
t('an earlier broken law wins over a later value behind a getter, at both map levels', () => {
  // kills: SC21 — every value snapshotted before any key is judged, so a later getter outranks an earlier law
  let n = 0;
  const t1 = { aardvark: {} }; Object.defineProperty(t1, 'store', { enumerable: true, get: () => { n++; return {}; } });
  refuse(G.load(pack({ tiles: t1 })), 'pack-use-bad', 'aardvark');
  const t2 = { barn: { '0': 'tile' } }; Object.defineProperty(t2.barn, '2', { enumerable: true, get: () => { n++; return 'x'; } });
  refuse(G.load(pack({ tiles: t2 })), 'pack-class-bad', ['barn', '0']);
  const t3 = { barn: { '1': 'a' } }; Object.defineProperty(t3.barn, '2', { enumerable: true, get: () => { n++; return 'x'; } });
  refuse(G.load(pack({ tiles: t3 })), 'pack-tile-bad', ['barn', '2']);
  assert.strictEqual(n, 0);
});
t('a list with a hole is no list', () => {
  // kills: SC25 — a list read with its holes skipped
  const n = ['light yellowish brown', 'black']; delete n[1]; const c = copy(TAN); c.names = n;
  refuse(G.load(pack({ palette: { v: 1, colors: [c] }, roles: { wall: 'tan', trim: 'tan', roof: 'tan', door: 'tan', base: 'tan' } })), 'color-bad', 0);
  const b = copy(BOX); delete b.runs[1]; refuse(G.check(pack(), b), 'runs-bad');
});
t('keys are judged in UTF-16 order, so U+10000 comes before U+E000', () => {
  refuse(G.load(pack({ tiles: { '': {}, '𐀀': {} } })), 'pack-use-bad', '𐀀');
  refuse(G.load(pack({ tiles: { barn: { '': 't', '𐀀': 't' } } })), 'pack-class-bad', ['barn', '𐀀']);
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
t('the exported tables are frozen; the class table is lattice-lookup\'s 22 classes', () => {
  for (const x of [G.ROLES, G.USES, G.CLASS_OF, G.ISCC_NBS]) assert.ok(Object.isFrozen(x));
  assert.strictEqual(G.CLASS_OF.length, 256); assert.strictEqual(G.CLASS_OF[0], 0); assert.strictEqual(G.CLASS_OF[255], 21);
  assert.strictEqual(new Set(G.CLASS_OF).size, 22);
  assert.strictEqual(G.ISCC_NBS.length, 267); assert.strictEqual(G.ISCC_NBS[266], 'black');
});
t('the inputs are not changed', () => {
  const p = pack(), b = copy(BOX), s1 = JSON.stringify(p), s2 = JSON.stringify(b);
  G.check(p, b); assert.strictEqual(JSON.stringify(p), s1); assert.strictEqual(JSON.stringify(b), s2);
});

// ---- CLI and browser ----
function run(args, files) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'style-'));
  const ps = (files || []).map((f, i) => { const p = path.join(d, i + '.json'); fs.writeFileSync(p, typeof f === 'string' ? f : JSON.stringify(f)); return p; });
  const r = cp.spawnSync('node', [path.join(__dirname, 'style-check.js')].concat(args, ps), { encoding: 'utf8' });
  fs.rmSync(d, { recursive: true });
  return r;
}
t('the CLI loads on exit 0, the same bytes twice', () => {
  const a = run(['load'], [pack()]), b = run(['load'], [pack()]);
  assert.strictEqual(a.status, 0); assert.strictEqual(a.stdout, b.stdout); assert.strictEqual(a.stdout, G.canonical(G.load(pack())) + '\n');
});
t('the CLI checks: exit 0 covered, 1 a class has no tile, 3 refused', () => {
  assert.strictEqual(run(['check'], [pack(), BOX]).status, 0);
  const miss = run(['check'], [pack({ tiles: { residence: { '1': 'c' } } }), BOX]);
  assert.strictEqual(miss.status, 1); assert.deepStrictEqual(JSON.parse(miss.stdout).coverage.missing.map((m) => m.class), [2, 5]);
  const bad = run(['check'], [pack(), { use: 'castle', runs: BOX.runs }]);
  assert.strictEqual(bad.status, 3); assert.deepStrictEqual(JSON.parse(bad.stderr), { ok: false, reason: 'use-bad', at: null });
});
t('the CLI judges the pack before it opens the building, and reads 1.0 as 1', () => {
  // kills: SC8 — the CLI opens the building before judging the pack
  assert.strictEqual(JSON.parse(run(['check'], [pack({ v: 2 }), '{']).stderr).reason, 'pack-version');
  assert.strictEqual(run(['load'], [JSON.stringify(pack()).replace('"v":1,"style"', '"v":1.0,"style"')]).status, 0);
  assert.strictEqual(run(['load']).status, 2); assert.strictEqual(run(['paint'], [pack()]).status, 2);
  const h = run(['--help']); assert.strictEqual(h.status, 0); assert.ok(h.stdout.includes(G.EDGE));
});
// ---- v1.3: a pack carries its own use table (owed style-pack-carries-use-table, slice 2), judged by the use-table block
const W2 = (kind) => ({ kind, layout: 'even', pitch: 4, width: 2 });
const UT = () => {
  const e = (face, door) => ({ front_face: face, bay: { kind: 'window', width: 2 }, door: { at: door || 'centre', kind: 'door', width: 2 },
    front_ground: W2('window'), front_upper: W2('window'), margin: 2, other_ground: W2('window'), other_upper: W2('window') });
  return { v: 2, kinds: { door: { role: 'door' }, window: { role: 'trim' } },
    uses: { barn: e('gable'), civic: e(null), factory: e('eave'), office: e(null), residence: e('gable', 'end'), store: e('gable') } };
};
t('v1.3: a v2 pack carries a use table, judged, and the answer hands it on in canonical form', () => {
  const r = G.load(pack({ v: 2, use_table: UT() }));
  assert.strictEqual(r.ok, true, JSON.stringify(r).slice(0, 200));
  assert.deepStrictEqual(r.use_table, JSON.parse(JSON.stringify(UT())));
  assert.strictEqual(r.use_table.uses.residence.front_face, 'gable');   // a Greek Revival table turns the house
  assert.ok(!('use_table' in G.load(pack())));   // a v1 pack carries none and answers none
});
t('v1.3: check() carries the use table beside the coverage', () => {
  const r = G.check(pack({ v: 2, use_table: UT() }), BOX);
  assert.ok(r.ok && r.use_table.v === 2 && r.coverage.use === 'residence');
});
t('v1.3: the version and the key agree: v2 carries use_table, v1 does not', () => {
  refuse(G.load(pack({ v: 2 })), 'pack-version');
  refuse(G.load(pack({ use_table: UT() })), 'pack-version');
  refuse(G.load(pack({ v: 3, use_table: UT() })), 'pack-version');
});
t('v1.3: a bad use table is refused with the table law that broke, by name', () => {
  const T = UT(); T.uses.barn.front_face = 'roof';
  refuse(G.load(pack({ v: 2, use_table: T })), 'use-table-bad', { reason: 'front-face-bad', at: 'barn' });
  const U = UT(); delete U.uses.store;
  refuse(G.load(pack({ v: 2, use_table: U })), 'use-table-bad', { reason: 'table-uses-bad', at: null });
  refuse(G.load(pack({ v: 2, use_table: null })), 'use-table-bad', { reason: 'table-bad', at: null });
});
t('v1.3: the use table is judged last, after the tiles, the roles and the palette', () => {
  const T = UT(); T.uses.barn.front_face = 'roof';
  refuse(G.load(pack({ v: 2, use_table: T, roles: { wall: 'tan' } })), 'roles-bad');
});
t('v1.3: a getter in the use table is refused and never run', () => {
  let ran = 0;
  const T = UT(); Object.defineProperty(T.uses.barn, 'margin', { enumerable: true, get() { ran++; return 2; } });
  const r = G.load(pack({ v: 2, use_table: T }));
  assert.strictEqual(r.ok, false); assert.strictEqual(r.reason, 'use-table-bad'); assert.strictEqual(ran, 0);
});
t('in a browser it hangs on window.ForestGifts', () => {
  const ctx = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'style-check.js'), 'utf8'), ctx);
  assert.strictEqual(typeof ctx.window.ForestGifts['style-check'].load, 'function');
});

let passed = 0;
for (const [name, fn] of tests) {
  try { fn(); passed++; } catch (e) { console.log('FAIL', name, '\n ', String(e.message).split('\n')[0]); }
}
console.log(passed + '/' + tests.length + ' passed');
process.exitCode = passed === tests.length ? 0 : 1;
