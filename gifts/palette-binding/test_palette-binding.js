// SPDX-License-Identifier: MIT
// test_palette-binding.js — the palette-binding battery. Run: node test_palette-binding.js
'use strict';
const assert = require('assert');
const cp = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const G = require('./palette-binding.js');

let passed = 0;
const tests = [];
const t = (name, fn) => tests.push([name, fn]);

// colours as the house colour tool reads them (address and ISCC-NBS names)
const SAGE = { id: 'sage', hex: '#8a9a5b', address: 'ok1:0.658/-0.045/0.076', names: ['moderate yellow green'], bound: 'measured' };
const TAN = { id: 'tan', hex: '#d2b48c', address: 'ok1:0.786/0.017/0.062', names: ['light yellowish brown'], bound: 'measured' };
const RED = { id: 'brick', hex: '#8b3a3a', address: 'ok1:0.458/0.103/0.042', names: ['moderate red'], bound: 'measured' };
const EDGE2 = { id: 'edge', hex: '#b92152', address: 'ok1:0.518/0.184/0.028', names: ['vivid red', 'vivid purplish red'], bound: 'measured' };
const pal = (...c) => ({ v: 1, colors: c });
const P = pal(RED, EDGE2, SAGE, TAN);
const bind = (roles, called) => ({ v: 1, roles: Object.assign({ wall: 'tan', trim: 'sage', roof: 'brick', door: 'brick', base: 'edge' }, roles || {}), called: called || {} });
const refuse = (r, reason, at) => { assert.strictEqual(r.ok, false, JSON.stringify(r).slice(0, 200)); assert.strictEqual(r.reason, reason); if (at !== undefined) assert.deepStrictEqual(r.at, at); };

t('each role wears its colour, with address and honest name', () => {
  const o = G.paint(P, bind());
  assert.deepStrictEqual(o.paint.wall, { id: 'tan', hex: '#d2b48c', address: 'ok1:0.786/0.017/0.062', names: ['light yellowish brown'], honest: 'light yellowish brown', called: null });
  assert.deepStrictEqual(Object.keys(o.paint).sort(), ['base', 'door', 'roof', 'trim', 'wall']);
});
t('a boundary colour shows every block that touches it, never one picked', () => {
  assert.strictEqual(G.paint(P, bind()).paint.base.honest, 'vivid red or vivid purplish red');
});
t("the player's name sits over the honest one and never replaces it", () => {
  const o = G.paint(P, bind({}, { tan: "Grandma's Biscuit" }));
  assert.strictEqual(o.paint.wall.called, "Grandma's Biscuit"); assert.strictEqual(o.paint.wall.honest, 'light yellowish brown');
  assert.strictEqual(o.paint.trim.called, null);
});
t('two roles may share a colour', () => { const o = G.paint(P, bind()); assert.strictEqual(o.paint.roof.id, o.paint.door.id); });
t('repainting is a new binding over the same palette: only the paint changes', () => {
  const a = G.paint(P, bind()), b = G.paint(P, bind({ wall: 'sage' }));
  assert.strictEqual(b.paint.wall.id, 'sage'); assert.deepStrictEqual(a.paint.roof, b.paint.roof);
});
t('a near-neutral colour may carry many names; the bound is the 267 blocks themselves', () => {
  const many = {"id": "mist", "hex": "#01140b", "address": "ok1:0.170/-0.033/0.010", "names": ["brownish black", "dark olive brown", "dark olive", "olive black", "dark olive green", "very dark yellowish green", "very dark green", "blackish green", "very dark bluish green", "vivid purplish blue", "vivid violet", "black"], "bound": "measured"};  // a real reading by The Color
  assert.strictEqual(G.paint(pal(many), bind({ wall: 'mist', trim: 'mist', roof: 'mist', door: 'mist', base: 'mist' })).paint.wall.names.length, 12);
});
t('the name list is the 267 blocks of Circular 553, in block order', () => {
  assert.strictEqual(G.ISCC_NBS.length, 267); assert.strictEqual(new Set(G.ISCC_NBS).size, 267);
  assert.strictEqual(G.ISCC_NBS[0], 'vivid pink'); assert.strictEqual(G.ISCC_NBS[266], 'black');
});

// ---- the palette's laws, in order ----
t('a palette is {v, colors}, version 1, one to 64 colours', () => {
  refuse(G.paint({ colors: [TAN] }, bind()), 'palette-bad'); refuse(G.paint(Object.assign(pal(TAN), { x: 1 }), bind()), 'palette-bad');
  refuse(G.paint({ v: 2, colors: 'x' }, bind()), 'palette-version');
  refuse(G.paint(pal(), bind()), 'colors-bad');
  const many = []; for (let i = 0; i < 65; i++) many.push(Object.assign({}, TAN, { id: 'c' + String(i).padStart(2, '0') }));
  refuse(G.paint(pal(...many), bind()), 'colors-bad');
});
t('a colour must carry exactly its five fields, each well formed', () => {
  refuse(G.paint(pal(Object.assign({}, TAN, { extra: 1 })), bind()), 'color-bad', 0);
  refuse(G.paint(pal(Object.assign({}, TAN, { hex: '#D2B48C' })), bind()), 'color-bad', 0);
  refuse(G.paint(pal(Object.assign({}, TAN, { hex: '#d2b48' })), bind()), 'color-bad', 0);
  refuse(G.paint(pal(Object.assign({}, TAN, { address: 'ok2:0.786/0.017/0.062' })), bind()), 'color-bad', 0);
  refuse(G.paint(pal(Object.assign({}, TAN, { id: 'Tan' })), bind()), 'color-bad', 0);
});
t('an unmeasured name is refused: a promise the bound cannot keep', () => refuse(G.paint(pal(Object.assign({}, TAN, { bound: 'unmeasured' })), bind()), 'color-bad', 0));
t('every name must be one of the 267, given once', () => {
  refuse(G.paint(pal(Object.assign({}, TAN, { names: ['tan'] })), bind()), 'color-bad', 0);
  refuse(G.paint(pal(Object.assign({}, TAN, { names: ['moderate red', 'moderate red'] })), bind()), 'color-bad', 0);
  refuse(G.paint(pal(Object.assign({}, TAN, { names: [] })), bind()), 'color-bad', 0);
  const holey = ['moderate red', 'black']; delete holey[1];
  refuse(G.paint(pal(Object.assign({}, TAN, { names: holey })), bind()), 'color-bad', 0);
});
t('colour ids are in order and never repeat', () => {
  refuse(G.paint(pal(TAN, SAGE), bind()), 'colors-not-canonical', 1);
  refuse(G.paint(pal(TAN, Object.assign({}, SAGE, { id: 'tan' })), bind()), 'colors-not-canonical', 1);
});
t('a key spelled "called,roles" is no key, though the joined spelling matches', () => {
  // PB14 (equivalent since read 1): a joined key compare can no longer pass, since record() reads each key it compares
  refuse(G.paint(P, { 'called,roles': 1, v: 1 }), 'binding-bad');
});

// ---- the binding's laws, in order ----
t('the palette is judged before the binding', () => refuse(G.paint({ v: 2 }, null), 'palette-bad'));
t('a binding is {v, roles, called}, version 1', () => {
  refuse(G.paint(P, { v: 1, roles: {} }), 'binding-bad'); refuse(G.paint(P, Object.assign(bind(), { v: 2 })), 'binding-version');
});
t('the roles are exactly wall, trim, roof, door and base', () => {
  const b = bind(); delete b.roles.door; refuse(G.paint(P, b), 'roles-bad');
  refuse(G.paint(P, bind({ chimney: 'tan' })), 'roles-bad');
});
t('a role bound to no colour in the palette is named', () => refuse(G.paint(P, bind({ roof: 'slate' })), 'role-unbound', 'roof'));
t("a player's name is for a palette colour, one to 40 characters, no control characters", () => {
  refuse(G.paint(P, bind({}, { ghost: 'x' })), 'called-bad', 'ghost');
  refuse(G.paint(P, bind({}, { tan: '' })), 'called-bad', 'tan');
  refuse(G.paint(P, bind({}, { tan: 'x'.repeat(41) })), 'called-bad', 'tan');
  refuse(G.paint(P, bind({}, { tan: 'a\tb' })), 'called-bad', 'tan');
  assert.strictEqual(G.paint(P, bind({}, { tan: 'Rosé' })).paint.wall.called, 'Rosé');
  refuse(G.paint(P, Object.assign(bind(), { called: [] })), 'called-bad');
});
t('an inherited role or name is no role or name', () => {
  const roles = Object.assign(Object.create({ wall: 'tan' }), { trim: 'sage', roof: 'brick', door: 'brick', base: 'edge' });
  refuse(G.paint(P, { v: 1, roles, called: {} }), 'roles-bad');
  const called = Object.create({ tan: 'Inherited' });
  assert.strictEqual(G.paint(P, { v: 1, roles: bind().roles, called }).paint.wall.called, null);
});
t('a judged names list read again through its own iterator changes nothing', () => {
  const names = ['light yellowish brown']; names[Symbol.iterator] = function* () { yield 'black'; };
  assert.deepStrictEqual(G.paint(pal(Object.assign({}, TAN, { names })), bind({ trim: 'tan', roof: 'tan', door: 'tan', base: 'tan' })).paint.wall.names, ['light yellowish brown']);
});
t('the inputs are not changed', () => {
  const p = JSON.parse(JSON.stringify(P)), b = bind({}, { tan: 'x' }); const s1 = JSON.stringify(p), s2 = JSON.stringify(b);
  G.paint(p, b); assert.strictEqual(JSON.stringify(p), s1); assert.strictEqual(JSON.stringify(b), s2);
});

// ---- read 1 (Outside Read the-plat-palette-binding/1): every judged value is read once, by descriptor ----
const SLATE = { id: 'slate', hex: '#708090', address: 'ok1:0.593/-0.011/-0.029', names: ['grayish blue'], bound: 'measured' };
const P5 = pal(RED, EDGE2, SAGE, SLATE, TAN);
const B5 = () => ({ v: 1, roles: { wall: 'tan', trim: 'sage', roof: 'brick', door: 'slate', base: 'edge' }, called: { slate: 'Harbour' } });
const ans = (c, called) => ({ id: c.id, hex: c.hex, address: c.address, names: c.names.slice(), honest: c.names.join(' or '), called });
t('five roles on five colours: every role wears its own colour, answered in full', () => {
  // kills: PB19 — a lookup that paints roof and door with the base colour
  const o = G.paint(P5, B5());
  assert.deepStrictEqual(o, { ok: true, paint: {
    base: ans(EDGE2, null), door: ans(SLATE, 'Harbour'), roof: ans(RED, null), trim: ans(SAGE, null), wall: ans(TAN, null) } });
});
const getter = (o, k, v, counter) => Object.defineProperty(o, k, { enumerable: true, configurable: true, get: () => { counter.n++; return v; } });
t("a list's own methods and species are never called: its names are read by index", () => {
  // kills: PB20 — the snapshot taken with the caller's own slice
  const n1 = ['light yellowish brown']; n1.slice = () => ['invented', 'invented'];
  const o1 = G.paint(pal(Object.assign({}, TAN, { names: n1 })), bind({ trim: 'tan', roof: 'tan', door: 'tan', base: 'tan' }));
  assert.deepStrictEqual(o1.paint.wall.names, ['light yellowish brown']); assert.strictEqual(o1.paint.wall.honest, 'light yellowish brown');
  let calls = 0; const n2 = ['light yellowish brown'];
  n2.constructor = { [Symbol.species]: function (len) { calls++; return new Array(len); } };
  G.paint(pal(Object.assign({}, TAN, { names: n2 })), bind({ trim: 'tan', roof: 'tan', door: 'tan', base: 'tan' }));
  assert.strictEqual(calls, 0);
});
t('a value behind a getter is no value: refused at its place, and the getter never runs', () => {
  // kills: PB21 — a reader that runs the getter (o[k]) instead of reading the descriptor
  const c = { n: 0 }, T5 = { trim: 'tan', roof: 'tan', door: 'tan', base: 'tan' };
  const n = ['x']; getter(n, '0', 'light yellowish brown', c);
  refuse(G.paint(pal(Object.assign({}, TAN, { names: n })), bind(T5)), 'color-bad', 0);
  const h = Object.assign({}, TAN); getter(h, 'hex', '#d2b48c', c); refuse(G.paint(pal(h), bind(T5)), 'color-bad', 0);
  const a = Object.assign({}, TAN); getter(a, 'address', TAN.address, c); refuse(G.paint(pal(a), bind(T5)), 'color-bad', 0);
  const b1 = bind({}, {}); getter(b1.called, 'tan', 'x', c); refuse(G.paint(P, b1), 'called-bad', 'tan');
  const b2 = bind(); getter(b2.roles, 'base', 'edge', c); refuse(G.paint(P, b2), 'roles-bad');
  const p = pal(TAN); getter(p, 'v', 1, c); refuse(G.paint(p, bind(T5)), 'palette-bad');
  assert.strictEqual(c.n, 0);
});
t('paint answers from what was judged: the binding is not read again', () => {
  // kills: PB23 — paint reading the caller's roles after judging them
  const b = bind(); let flips = 0;
  const roles = new Proxy(b.roles, {   // after five reads, by either road, every role reads 'ghost'
    getOwnPropertyDescriptor(o, k) { flips++; const d = Reflect.getOwnPropertyDescriptor(o, k);
      return flips > 5 && d ? Object.assign({}, d, { value: 'ghost' }) : d; },
    get(o, k) { if (typeof k !== 'string') return Reflect.get(o, k); flips++; return flips > 5 ? 'ghost' : o[k]; } });
  const o = G.paint(P, { v: 1, roles, called: {} });
  assert.strictEqual(o.ok, true); assert.strictEqual(o.paint.base.id, 'edge'); assert.strictEqual(flips, 5);
});
t('every own key is judged, enumerable or not, and a symbol key is no key', () => {
  // kills: PB22 — the own keys read by Object.keys, so a hidden own name escapes judgment
  const b1 = bind(); Object.defineProperty(b1.called, 'tan', { value: 123 }); refuse(G.paint(P, b1), 'called-bad', 'tan');
  const b2 = bind(); Object.defineProperty(b2.called, 'ghost', { value: 'x' }); refuse(G.paint(P, b2), 'called-bad', 'ghost');
  const b3 = bind(); b3.called[Symbol('s')] = 'x'; refuse(G.paint(P, b3), 'called-bad');
  const p = pal(RED, EDGE2, SAGE, TAN); Object.defineProperty(p, 'hidden', { value: 1 }); refuse(G.paint(p, bind()), 'palette-bad');
  const c = Object.assign({}, TAN); Object.defineProperty(c, 'hidden', { value: 1 });
  refuse(G.paint(pal(c), bind({ trim: 'tan', roof: 'tan', door: 'tan', base: 'tan' })), 'color-bad', 0);
});
t("a player's name carries no C1 control either (U+0080 to U+009F); U+00A0 is no control", () => {
  // kills: PB18 — the C1 controls let through
  for (let u = 0x80; u <= 0x9f; u++) refuse(G.paint(P, bind({}, { tan: 'a' + String.fromCodePoint(u) + 'b' })), 'called-bad', 'tan');
  assert.strictEqual(G.paint(P, bind({}, { tan: 'a b' })).paint.wall.called, 'a b');
});
t('style-check read 1: a NaN length is no list; a throwing or revoked Proxy is refused, never thrown; an earlier law wins', () => {
  // kills: PB26 — a NaN length passes the bounds; PB25 — a later getter outranks an earlier broken key
  const nan = (base) => new Proxy(base, { getOwnPropertyDescriptor(o, k) { const d = Reflect.getOwnPropertyDescriptor(o, k); return k === 'length' ? Object.assign({}, d, { value: NaN }) : d; } });
  const T5 = { trim: 'tan', roof: 'tan', door: 'tan', base: 'tan' };
  refuse(G.paint(pal(Object.assign({}, TAN, { names: nan(['light yellowish brown']) })), bind(T5)), 'color-bad', 0);
  refuse(G.paint({ v: 1, colors: nan([TAN]) }, bind(T5)), 'colors-bad');
  const r = Proxy.revocable({}, {}); r.revoke();
  refuse(G.paint(P, r.proxy), 'binding-bad');
  refuse(G.paint(P, new Proxy(bind(), { getOwnPropertyDescriptor() { throw new Error('trap'); } })), 'binding-bad');   // kills: PB27
  refuse(G.paint(P, Object.assign(bind(), { called: new Proxy({}, { ownKeys() { throw new Error('trap'); } }) })), 'called-bad');
  let n = 0; const b = bind({}, { ghost: 'x' }); Object.defineProperty(b.called, 'tan', { enumerable: true, get: () => { n++; return 'x'; } });
  refuse(G.paint(P, b), 'called-bad', 'ghost'); assert.strictEqual(n, 0);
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
t('the exported roles and names are frozen: no caller changes the policy of a later call', () => {
  // kills: PB24 — a live exported roles array
  assert.ok(Object.isFrozen(G.ROLES)); assert.ok(Object.isFrozen(G.ISCC_NBS));
  assert.throws(() => G.ROLES.push('x'), TypeError); assert.throws(() => { G.ISCC_NBS[0] = 'invented'; }, TypeError);
  assert.strictEqual(G.paint(P, bind()).ok, true); assert.strictEqual(G.ISCC_NBS[0], 'vivid pink');
});

// ---- CLI and browser ----
function run(args, files) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'paint-'));
  const ps = (files || []).map((f, i) => { const p = path.join(d, i + '.json'); fs.writeFileSync(p, typeof f === 'string' ? f : JSON.stringify(f)); return p; });
  const r = cp.spawnSync('node', [path.join(__dirname, 'palette-binding.js')].concat(args, ps), { encoding: 'utf8' });
  fs.rmSync(d, { recursive: true });
  return r;
}
t('the CLI paints on exit 0, the same bytes twice', () => {
  const a = run(['paint'], [P, bind()]), b = run(['paint'], [P, bind()]);
  assert.strictEqual(a.status, 0); assert.strictEqual(a.stdout, b.stdout); assert.strictEqual(a.stdout, G.canonical(G.paint(P, bind())) + '\n');
});
t('the CLI refuses on exit 3, judges the palette before opening the binding, reads 1.0 as 1', () => {
  const bad = run(['paint'], [P, bind({ roof: 'slate' })]);
  assert.strictEqual(bad.status, 3); assert.deepStrictEqual(JSON.parse(bad.stderr), { ok: false, reason: 'role-unbound', at: 'roof' });
  assert.strictEqual(JSON.parse(run(['paint'], [{ v: 2 }, '{']).stderr).reason, 'palette-bad');
  assert.strictEqual(run(['paint'], [JSON.stringify(P).replace('"v":1', '"v":1.0'), bind()]).status, 0);
  assert.strictEqual(run(['paint']).status, 2);
  const h = run(['--help']); assert.strictEqual(h.status, 0); assert.ok(h.stdout.includes(G.EDGE));
});
t('in a browser it hangs on window.ForestGifts', () => {
  const ctx = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'palette-binding.js'), 'utf8'), ctx);
  assert.strictEqual(typeof ctx.window.ForestGifts['palette-binding'].paint, 'function');
});

for (const [name, fn] of tests) {
  try { fn(); passed++; } catch (e) { console.log('FAIL', name, '\n ', e.message.split('\n')[0]); }
}
console.log(passed + '/' + tests.length + ' passed');
process.exitCode = passed === tests.length ? 0 : 1;
