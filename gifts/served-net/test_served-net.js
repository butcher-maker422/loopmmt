#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// test_served-net.js — the battery: a service as a four-connected path to a source (the Plat's §3.4, R-LT.6), attached
// buildings as one connection, a house that is not a pipe, the source on the roof, nothing by nearness, services kept
// apart, the networks and their gaps, every refusal by name and place, the reader's promises, and the CLI.
'use strict';
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawnSync } = require('child_process');
const N = require(path.join(__dirname, 'served-net.js'));

let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; } catch (e) { fail++; process.stdout.write('FAIL ' + name + '\n  ' + (e && e.message) + '\n'); }
}
const refused = (r, reason, at) => { assert.strictEqual(r.ok, false, JSON.stringify(r)); assert.deepStrictEqual([r.reason, r.at], [reason, at]); };
const L = (o) => Object.assign({ v: 1, side: 8, lines: [], sources: [], buildings: [] }, o);
const row = (r, c0, c1, s) => { const o = []; for (let c = c0; c <= c1; c++) o.push([r, c, s]); return o; };
const col = (c, r0, r1, s) => { const o = []; for (let r = r0; r <= r1; r++) o.push([r, c, s]); return o; };
const NONE = { power: [], water: [], wastewater: [], communications: [] };
const served = (over) => Object.assign({}, NONE, over);
// a house on (3, 3)-(3, 4); a power line from the west edge's tie at (3, 0) along row 3 to (3, 2)
const HOUSE = ['house', [[3, 3], [3, 4]]];

t('a house with a line to the grid\'s tie is served by it', () => {
  const r = N.net(L({ lines: row(3, 0, 2, 'power'), sources: [[3, 0, 'power', 'tie']], buildings: [HOUSE] }));
  assert.ok(r.ok, JSON.stringify(r));
  assert.deepStrictEqual(r.groups, [{ buildings: ['house'], first: [3, 3], served: served({ power: [0] }) }]);
  assert.deepStrictEqual(r.networks, [{ service: 'power', first: [3, 0], cells: 3, sources: [0], groups: [0] }]);
  assert.strictEqual(r.side, 8);
});
t('nothing conducts by nearness: a well beside the house with no pipe serves nothing (D6)', () => {
  const r = N.net(L({ sources: [[3, 5, 'water', 'well']], buildings: [HOUSE] }));
  assert.deepStrictEqual(r.groups[0].served, NONE);
  assert.deepStrictEqual(r.networks, []);
});
t('attached buildings are one connection: the row is served through one of them (D3)', () => {
  const r = N.net(L({ lines: row(3, 0, 2, 'water'), sources: [[3, 0, 'water', 'tie']],
    buildings: [['b', [[3, 5], [3, 6]]], ['a', [[3, 3], [3, 4]]], ['far', [[6, 6]]]] }));
  assert.deepStrictEqual(r.groups.map((g) => [g.buildings, g.first, g.served.water]), [[['a', 'b'], [3, 3], [0]], [['far'], [6, 6], []]]);
  assert.deepStrictEqual(r.networks[0].groups, [0]);
});
t('a corner touch is not attached; a diagonal line cell is not joined (four-connected, R-LT.6)', () => {
  const r = N.net(L({ lines: [[0, 0, 'power'], [1, 1, 'power'], [2, 1, 'power']], sources: [[0, 0, 'power', 'tie']],
    buildings: [['a', [[3, 1]]], ['b', [[4, 2]]]] }));
  assert.deepStrictEqual(r.networks.map((n) => [n.first, n.cells, n.sources, n.groups]), [[[0, 0], 1, [0], []], [[1, 1], 2, [], [0]]]);
  assert.deepStrictEqual(r.groups.map((g) => [g.buildings, g.served.power]), [[['a'], []], [['b'], []]]);
});
t('a building is not a pipe: the line beyond a served house stays dark (D4)', () => {
  // tie (3,0) -> line to (3,2) -> house (3,3)-(3,4) -> a second line (3,5)-(3,6) -> a shed at (3,7)
  const r = N.net(L({ lines: [...row(3, 0, 2, 'power'), ...row(3, 5, 6, 'power')], sources: [[3, 0, 'power', 'tie']],
    buildings: [HOUSE, ['shed', [[3, 7]]]] }));
  assert.deepStrictEqual(r.groups.map((g) => [g.buildings, g.served.power]), [[['house'], [0]], [['shed'], []]]);
  assert.deepStrictEqual(r.networks.map((n) => [n.first, n.sources, n.groups]), [[[3, 0], [0], [0]], [[3, 5], [], [0, 1]]]);
});
t('a source on the footprint serves its group directly; beside it, only through a line (D5, D6)', () => {
  const r = N.net(L({ sources: [[3, 4, 'power', 'solar-array'], [2, 3, 'power', 'generator']], buildings: [HOUSE] }));
  assert.deepStrictEqual(r.groups[0].served, served({ power: [0] }));
  // one line cell at (2, 4): beside the generator at (2, 3) and above the house's (3, 4), so the generator now serves too
  const lined = N.net(L({ lines: [[2, 4, 'power']], sources: [[3, 4, 'power', 'solar-array'], [2, 3, 'power', 'generator']], buildings: [HOUSE] }));
  assert.deepStrictEqual(lined.groups[0].served.power, [0, 1]);
  // the line at (2, 2) touches the generator but not the house: no help
  const off = N.net(L({ lines: [[2, 2, 'power']], sources: [[2, 3, 'power', 'generator']], buildings: [HOUSE] }));
  assert.deepStrictEqual(off.groups[0].served.power, []);
});
t('services never join: a water line beside a power line carries no power (D1, DERIVED-U5)', () => {
  const r = N.net(L({ lines: [...row(3, 0, 1, 'power'), [3, 2, 'water']], sources: [[3, 0, 'power', 'tie']], buildings: [HOUSE] }));
  assert.deepStrictEqual(r.groups[0].served, NONE);
  // two services on one cell at different depths: both run
  const both = N.net(L({ lines: [...row(3, 0, 2, 'power'), ...row(3, 0, 2, 'communications')],
    sources: [[3, 0, 'power', 'tie'], [3, 0, 'communications', 'tie']], buildings: [HOUSE] }));
  assert.deepStrictEqual(both.groups[0].served, served({ power: [0], communications: [1] }));
  assert.deepStrictEqual(both.networks.map((n) => n.service), ['power', 'communications']);
});
t('a line under the footprint touches it; a source touches the line on its own cell or beside it (D2)', () => {
  const r = N.net(L({ lines: [[3, 3, 'wastewater'], [4, 3, 'wastewater'], [5, 3, 'wastewater']], sources: [[6, 3, 'wastewater', 'septic']], buildings: [HOUSE] }));
  assert.deepStrictEqual(r.groups[0].served.wastewater, [0]);
  const on = N.net(L({ lines: [[2, 3, 'water'], [1, 3, 'water']], sources: [[1, 3, 'water', 'well']], buildings: [HOUSE] }));
  assert.deepStrictEqual(on.groups[0].served.water, [0]);
});
t('every source of every touched network, sorted; a line to nowhere is a network with no source', () => {
  const r = N.net(L({ lines: [...col(2, 0, 7, 'power'), [7, 6, 'power']],
    sources: [[7, 2, 'power', 'tie'], [0, 2, 'power', 'tie'], [6, 6, 'power', 'wind-turbine']], buildings: [['h', [[4, 3]]]] }));
  assert.deepStrictEqual(r.groups[0].served.power, [0, 1]);
  assert.deepStrictEqual(r.networks.map((n) => [n.first, n.cells, n.sources]), [[[0, 2], 8, [0, 1]], [[7, 6], 1, [2]]]);
});
t('networks come service by service (power, water, wastewater, communications), then by first cell', () => {
  const r = N.net(L({ lines: [[5, 5, 'communications'], [0, 7, 'water'], [7, 0, 'power'], [0, 0, 'water']] }));
  assert.deepStrictEqual(r.networks.map((n) => [n.service, n.first]), [['power', [7, 0]], ['water', [0, 0]], ['water', [0, 7]], ['communications', [5, 5]]]);
  assert.deepStrictEqual(N.SERVICES, ['power', 'water', 'wastewater', 'communications']);
});
t('every kind belongs to its service; a tie stands on the lot\'s edge', () => {
  for (const [s, kinds] of Object.entries(N.KINDS)) for (const k of kinds) {
    const at = k === 'tie' ? [0, 4] : [4, 4];
    assert.ok(N.net(L({ sources: [[at[0], at[1], s, k]] })).ok, s + ' ' + k);
  }
  refused(N.net(L({ sources: [[4, 4, 'water', 'solar-array']] })), 'source-kind', 0);
  refused(N.net(L({ sources: [[1, 0, 'power', 'tie'], [4, 4, 'power', 'tie']] })), 'tie-off-edge', 1);
  for (const at of [[0, 3], [7, 3], [3, 0], [3, 7]]) assert.ok(N.net(L({ sources: [[at[0], at[1], 'power', 'tie']] })).ok);
});
t('every refusal by name, in order: the record, the version, the side, then each list at its index', () => {
  refused(N.net(null), 'lot-bad', null);
  refused(N.net({ v: 1, side: 8, lines: [], sources: [] }), 'lot-bad', null);
  refused(N.net(L({ v: 2 })), 'version', null);
  refused(N.net(L({ side: 0 })), 'side-bad', null);
  refused(N.net(L({ side: 4097 })), 'side-bad', null);
  refused(N.net(L({ side: 2.5 })), 'side-bad', null);
  refused(N.net(L({ lines: 'x' })), 'lines-bad', null);
  refused(N.net(L({ lines: [[0, 0, 'gas']] })), 'line-bad', 0);
  refused(N.net(L({ lines: [[0, 0, 'power'], [0, 8, 'power']] })), 'line-bad', 1);
  refused(N.net(L({ lines: [[0, 0, 'power'], [0, -1, 'power']] })), 'line-bad', 1);
  refused(N.net(L({ lines: [[0, 0, 'power'], [0, 0, 'water'], [0, 0, 'power']] })), 'line-twice', 2);
  refused(N.net(L({ sources: [[0, 0, 'power']] })), 'source-bad', 0);
  refused(N.net(L({ sources: [[0, 0, 'power', 'tie'], [0, 0, 'power', 'generator']] })), 'source-twice', 1);
  refused(N.net(L({ buildings: [['a', []]] })), 'building-bad', 0);
  refused(N.net(L({ buildings: [['', [[0, 0]]]] })), 'building-bad', 0);
  refused(N.net(L({ buildings: [['a', [[0, 0]]], ['a', [[5, 5]]]] })), 'building-twice', 1);
  refused(N.net(L({ buildings: [['a', [[0, 0], [0, 0]]]] })), 'cell-twice', 0);
  refused(N.net(L({ buildings: [['a', [[0, 0], [0, 1]]], ['b', [[0, 1]]]] })), 'buildings-overlap', 1);
  refused(N.net(L({ buildings: [['a', [[0, 8]]]] })), 'building-bad', 0);
  // v1.2 (D10): a building is one piece by its cells' shared edges, as massing-store sets every building down (its
  // split law, D2); two cells meeting only at a corner are two pieces. The overlap is judged first.
  refused(N.net(L({ buildings: [['odd', [[3, 0], [3, 4]]], ['mid', [[2, 4]]]] })), 'building-split', 0);
  refused(N.net(L({ buildings: [['a', [[1, 1]]], ['b', [[2, 2], [3, 3]]]] })), 'building-split', 1);
  refused(N.net(L({ buildings: [['a', [[0, 0], [0, 1]]], ['b', [[0, 1], [5, 5]]]] })), 'buildings-overlap', 1);
  assert.ok(N.net(L({ buildings: [['ell', [[1, 1], [1, 2], [2, 1]]]] })).ok);
  // order: the version before the side, the side before the lists, lines before sources before buildings
  refused(N.net(L({ v: 2, side: 0 })), 'version', null);
  refused(N.net(L({ side: 0, lines: 'x' })), 'side-bad', null);
  refused(N.net(L({ lines: 'x', sources: 'x' })), 'lines-bad', null);
  refused(N.net(L({ sources: 'x', buildings: 'x' })), 'sources-bad', null);
  refused(N.net(L({ buildings: 'x' })), 'buildings-bad', null);
});
t('v1.1: each input line names its network and each input building its group, aligned to the caller\'s own lists', () => {
  // the lens paints from these, never re-floods (Blueprint D9)
  const lot = L({ lines: [[5, 5, 'communications'], [3, 1, 'power'], [0, 0, 'water'], [3, 0, 'power'], [0, 1, 'water'], [3, 2, 'power']],
    sources: [[3, 0, 'power', 'tie']], buildings: [['shed', [[6, 6]]], ['b', [[3, 5]]], ['a', [[3, 3], [3, 4]]]] });
  const r = N.net(lot);
  assert.deepStrictEqual(r.networks.map((n) => [n.service, n.first, n.cells]), [['power', [3, 0], 3], ['water', [0, 0], 2], ['communications', [5, 5], 1]]);
  assert.deepStrictEqual(r.line_network, [2, 0, 1, 0, 1, 0]);
  assert.deepStrictEqual(r.groups.map((g) => g.buildings), [['a', 'b'], ['shed']]);
  assert.deepStrictEqual(r.building_group, [1, 0, 0]);
  const empty = N.net(L({}));
  assert.deepStrictEqual([empty.line_network, empty.building_group], [[], []]);
});
t('decimal spellings of whole numbers are whole numbers; any other number is not', () => {
  assert.ok(N.net(L({ side: 8.0, lines: [[1.0, 2, 'power']] })).ok);
  refused(N.net(L({ lines: [[1.5, 2, 'power']] })), 'line-bad', 0);
  refused(N.net(L({ lines: [[NaN, 2, 'power']] })), 'line-bad', 0);
});
t('the reader runs none of the caller\'s code: a getter, a symbol key, a hidden key, a revoked Proxy', () => {
  let n = 0;
  const g = L({}); Object.defineProperty(g, 'side', { enumerable: true, get: () => { n++; return 8; } });
  refused(N.net(g), 'side-bad', null);
  assert.strictEqual(n, 0);
  const s = L({}); s[Symbol('x')] = 1;
  refused(N.net(s), 'lot-bad', null);
  const h = L({}); Object.defineProperty(h, 'extra', { enumerable: false, value: 1 });
  refused(N.net(h), 'lot-bad', null);
  const p = Proxy.revocable([], {}); p.revoke();
  refused(N.net(L({ lines: p.proxy })), 'lines-bad', null);
  const arr = [[0, 0, 'power']]; Object.defineProperty(arr, 0, { get: () => { n++; return [0, 0, 'power']; } });
  refused(N.net(L({ lines: arr })), 'lines-bad', null);
  assert.strictEqual(n, 0);
});
t('the answer is the same for any order of the input lists, apart from the source indices it names', () => {
  const a = L({ lines: [...row(3, 0, 2, 'power'), ...row(5, 0, 7, 'water')], sources: [[3, 0, 'power', 'tie'], [5, 7, 'water', 'tie']],
    buildings: [HOUSE, ['b', [[4, 4]]], ['c', [[6, 1]]]] });
  const b = L({ lines: a.lines.slice().reverse(), sources: a.sources.slice(), buildings: a.buildings.slice().reverse() });
  const ra = N.net(a), rb = N.net(b);
  const rest = (r) => N.canonical({ side: r.side, groups: r.groups, networks: r.networks });
  assert.strictEqual(rest(ra), rest(rb));
  // v1.1: the aligned lists follow the caller's order, and only that
  assert.deepStrictEqual(rb.line_network, ra.line_network.slice().reverse());
  assert.deepStrictEqual(rb.building_group, ra.building_group.slice().reverse());
  assert.deepStrictEqual(N.net(a).groups.map((g) => [g.buildings, g.served.power, g.served.water]),
    [[['b', 'house'], [0], [1]], [['c'], [], [1]]]);
});
t('purity: same input, same bytes; the module reads nothing and keeps no state', () => {
  const lot = L({ lines: row(3, 0, 2, 'power'), sources: [[3, 0, 'power', 'tie']], buildings: [HOUSE] });
  assert.strictEqual(N.canonical(N.net(lot)), N.canonical(N.net(lot)));
  const src = fs.readFileSync(path.join(__dirname, 'served-net.js'), 'utf8');
  // the module half, without the house's full-write block (the CLI's writer, which alone may load fs)
  const fw = ['>', '>> gift-block full-write'].join(''), wf = ['<', '<< gift-block full-write'].join('');   // never a marker line
  const cut = (t) => { const i = t.indexOf(fw), j = t.indexOf(wf); return i < 0 || j < i ? t : t.slice(0, i) + t.slice(j); };
  const mod = cut(src.split("'use strict';")[1].split('// ---- CLI')[0]);
  assert.ok(mod.includes('function net(') && !/require\(|Date\b|Math\.random|performance\./.test(mod));
});
t('a lot at the lattice\'s own bound with a long line answers, and no line list spreads into a call', () => {
  const lines = []; for (let c = 0; c < 4096; c++) lines.push([0, c, 'power']); for (let r = 1; r < 4096; r++) lines.push([r, 4095, 'power']);
  const r = N.net({ v: 1, side: 4096, lines, sources: [[0, 0, 'power', 'tie']], buildings: [['far', [[4095, 4094]]]] });
  assert.deepStrictEqual([r.networks[0].cells, r.groups[0].served.power], [8191, [0]]);
});
t('the exports and the alphabets are frozen, and the edge says what it does not do', () => {
  assert.ok(Object.isFrozen(N) && Object.isFrozen(N.SERVICES) && Object.isFrozen(N.KINDS) && Object.values(N.KINDS).every(Object.isFrozen));
  assert.ok(/does NOT draw lines \(the line tool does\), site a source or check its setbacks/.test(N.EDGE));
  assert.strictEqual(N.VERSION, 'v1.2');
});
t('the CLI: answered on stdout, refused with one JSON line on stderr, usage on no verb', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'served-net-'));
  const f = path.join(dir, 'lot.json');
  const lot = L({ lines: row(3, 0, 2, 'power'), sources: [[3, 0, 'power', 'tie']], buildings: [HOUSE] });
  fs.writeFileSync(f, JSON.stringify(lot));
  const run = (args) => spawnSync(process.execPath, [path.join(__dirname, 'served-net.js'), ...args], { encoding: 'utf8' });
  let r = run(['net', f]);
  assert.deepStrictEqual([r.status, r.stdout], [0, N.canonical(N.net(lot)) + '\n']);
  fs.writeFileSync(f, JSON.stringify(L({ side: 0 })));
  r = run(['net', f]);
  assert.deepStrictEqual([r.status, r.stdout, JSON.parse(r.stderr).reason], [3, '', 'side-bad']);
  r = run(['net', path.join(dir, 'missing.json')]);
  assert.deepStrictEqual([r.status, JSON.parse(r.stderr).reason], [3, 'unreadable']);
  assert.strictEqual(run([]).status, 2);
  assert.strictEqual(run(['net']).status, 2);
  r = run(['--help']);
  assert.ok(r.status === 0 && r.stdout.includes(N.EDGE));
  fs.rmSync(dir, { recursive: true });
});
t('in a browser it attaches to window.ForestGifts', () => {
  const src = fs.readFileSync(path.join(__dirname, 'served-net.js'), 'utf8').replace(/^#![^\n]*\n/, '');
  const win = {};
  new Function('window', 'module', 'require', src)(win, undefined, undefined);
  assert.strictEqual(typeof win.ForestGifts['served-net'].net, 'function');
});

process.stdout.write('test_served-net: ' + pass + ' passed, ' + fail + ' failed\n');
process.exitCode = fail ? 1 : 0;
