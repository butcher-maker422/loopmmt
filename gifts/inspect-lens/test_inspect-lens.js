#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// test_inspect-lens — the inspect-lens gift's battery. Node's assert, child_process and vm only.
'use strict';
const assert = require('assert');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawnSync } = require('child_process');
const vm = require('vm');

const FILE = path.join(__dirname, 'inspect-lens.js');
const L = require(FILE);
let pass = 0, fail = 0;
function t(name, fn) {
  try { fn(); pass++; } catch (e) { fail++; process.stdout.write(`FAIL ${name}: ${e.message}\n`); }
}
const clone = (v) => JSON.parse(JSON.stringify(v));

// A settled lot-day from flow-route v5 (the router's trace answer), pinned here so the battery needs no router:
// two one-cell hollows that fill and spill, a fork between them, every edge cell running off.
const H1 = [[5, 5, 5, 5, 5], [5, 2, 3, 1, 5], [5, 3, 4, 3, 5], [5, 1, 3, 2, 0]];
// Pinned from plumb/lens_oracle.py (flow-route v5 settled the ground; brook_look folded the brook); see the Plumb.
const S1 = {"depth":[["0","0","0","0","0"],["0","1","0","2","0"],["0","0","0","0","0"],["0","0","0","0","0"]],"lakes":[{"at_rim":true,"cells":[[1,1]],"level":"3","stock":1},{"at_rim":true,"cells":[[1,3]],"level":"3","stock":2}],"merges":[],"out":17,"passing":[[1,1,1,1,1],[1,0,5,0,1],[1,2,1,2,1],[1,3,1,2,1]],"router":"flow-route","ticks":39,"trace":[{"amount":1,"flow":"runoff-out","from":"3,4","tick":1,"to":"edge"},{"amount":1,"flow":"pond-fill","from":"1,3","tick":2,"to":"lake@1,3"},{"amount":1,"flow":"runoff-out","from":"3,1","tick":3,"to":"edge"},{"amount":1,"flow":"pond-fill","from":"1,1","tick":4,"to":"lake@1,1"},{"amount":1,"flow":"runoff-out","from":"3,3","tick":5,"to":"edge"},{"amount":1,"flow":"route","from":"1,2","tick":6,"to":"1,3"},{"amount":1,"flow":"pond-fill","from":"1,3","tick":7,"to":"lake@1,3"},{"amount":1,"flow":"route","from":"2,1","tick":8,"to":"3,1"},{"amount":1,"flow":"runoff-out","from":"3,1","tick":9,"to":"edge"},{"amount":1,"flow":"route","from":"2,3","tick":10,"to":"1,3"},{"amount":1,"flow":"pond-fill","from":"1,3","tick":11,"to":"lake@1,3"},{"amount":1,"flow":"runoff-out","from":"3,2","tick":12,"to":"edge"},{"amount":1,"flow":"route","from":"2,2","tick":13,"to":"1,3"},{"amount":1,"flow":"pond-fill","from":"1,3","tick":14,"to":"lake@1,3"},{"amount":1,"flow":"runoff-out","from":"0,0","tick":15,"to":"edge"},{"amount":1,"flow":"runoff-out","from":"0,1","tick":16,"to":"edge"},{"amount":1,"flow":"runoff-out","from":"0,2","tick":17,"to":"edge"},{"amount":1,"flow":"runoff-out","from":"0,3","tick":18,"to":"edge"},{"amount":1,"flow":"runoff-out","from":"0,4","tick":19,"to":"edge"},{"amount":1,"flow":"runoff-out","from":"1,0","tick":20,"to":"edge"},{"amount":1,"flow":"runoff-out","from":"1,4","tick":21,"to":"edge"},{"amount":1,"flow":"runoff-out","from":"2,0","tick":22,"to":"edge"},{"amount":1,"flow":"runoff-out","from":"2,4","tick":23,"to":"edge"},{"amount":1,"flow":"runoff-out","from":"3,0","tick":24,"to":"edge"},{"amount":1,"flow":"spill","from":"lake@1,3","tick":25,"to":"1,2"},{"amount":1,"flow":"spill","from":"lake@1,3","tick":26,"to":"2,3"},{"amount":1,"flow":"route","from":"1,2","tick":27,"to":"1,1"},{"amount":1,"flow":"pond-fill","from":"1,1","tick":28,"to":"lake@1,1"},{"amount":1,"flow":"route","from":"2,3","tick":29,"to":"3,3"},{"amount":1,"flow":"runoff-out","from":"3,3","tick":30,"to":"edge"},{"amount":1,"flow":"spill","from":"lake@1,1","tick":31,"to":"1,2"},{"amount":1,"flow":"route","from":"1,2","tick":32,"to":"1,3"},{"amount":1,"flow":"pond-fill","from":"1,3","tick":33,"to":"lake@1,3"},{"amount":1,"flow":"spill","from":"lake@1,3","tick":34,"to":"1,2"},{"amount":1,"flow":"route","from":"1,2","tick":35,"to":"1,1"},{"amount":1,"flow":"pond-fill","from":"1,1","tick":36,"to":"lake@1,1"},{"amount":1,"flow":"spill","from":"lake@1,1","tick":37,"to":"2,1"},{"amount":1,"flow":"route","from":"2,1","tick":38,"to":"3,1"},{"amount":1,"flow":"runoff-out","from":"3,1","tick":39,"to":"edge"}],"version":"v5","water_in":20};
const B1 = {"cells":[{"cell":[0,0],"damp":true,"passing":1,"white":false},{"cell":[0,1],"damp":true,"passing":1,"white":false},{"cell":[0,2],"damp":true,"passing":1,"white":false},{"cell":[0,3],"damp":true,"passing":1,"white":false},{"cell":[0,4],"damp":true,"passing":1,"white":false},{"cell":[1,0],"damp":true,"passing":1,"white":false},{"cell":[1,2],"damp":true,"passing":5,"white":false},{"cell":[1,4],"damp":true,"passing":1,"white":false},{"cell":[2,0],"damp":true,"passing":1,"white":false},{"cell":[2,1],"damp":true,"passing":2,"white":true},{"cell":[2,2],"damp":true,"fork":[{"to":"north","units":1},{"to":"west","units":0},{"to":"east","units":0},{"to":"south","units":0}],"passing":1,"say":"the water divides evenly here; the odd one goes north, by rule","white":true},{"cell":[2,3],"damp":true,"passing":2,"white":false},{"cell":[2,4],"damp":true,"passing":1,"white":false},{"cell":[3,0],"damp":true,"passing":1,"white":false},{"cell":[3,1],"damp":true,"passing":3,"white":false},{"cell":[3,2],"damp":true,"passing":1,"white":false},{"cell":[3,3],"damp":true,"passing":2,"white":false},{"cell":[3,4],"damp":true,"passing":1,"white":false}],"look":"brook","rating":"plat-brook-rating@v1","step":1,"version":"v1"};
const WANT1 = "{\"cols\":5,\"day\":{\"held\":3,\"lakes\":2,\"out\":17,\"ticks\":39,\"water_in\":20},\"lakes\":[{\"at_rim\":true,\"cells\":1,\"id\":0,\"level\":\"3\",\"stock\":1},{\"at_rim\":true,\"cells\":1,\"id\":1,\"level\":\"3\",\"stock\":2}],\"lens\":\"inspect-lens\",\"pits\":[{\"filled\":3,\"lake\":0,\"pit\":[1,1],\"spilled\":[{\"amount\":1,\"to\":\"1,2\"},{\"amount\":1,\"to\":\"2,1\"}]},{\"filled\":5,\"lake\":1,\"pit\":[1,3],\"spilled\":[{\"amount\":2,\"to\":\"1,2\"},{\"amount\":1,\"to\":\"2,3\"}]}],\"ports\":[{\"amount\":1,\"cell\":[0,0],\"side\":\"edge\"},{\"amount\":1,\"cell\":[0,1],\"side\":\"edge\"},{\"amount\":1,\"cell\":[0,2],\"side\":\"edge\"},{\"amount\":1,\"cell\":[0,3],\"side\":\"edge\"},{\"amount\":1,\"cell\":[0,4],\"side\":\"edge\"},{\"amount\":1,\"cell\":[1,0],\"side\":\"edge\"},{\"amount\":1,\"cell\":[1,4],\"side\":\"edge\"},{\"amount\":1,\"cell\":[2,0],\"side\":\"edge\"},{\"amount\":1,\"cell\":[2,4],\"side\":\"edge\"},{\"amount\":1,\"cell\":[3,0],\"side\":\"edge\"},{\"amount\":3,\"cell\":[3,1],\"side\":\"edge\"},{\"amount\":1,\"cell\":[3,2],\"side\":\"edge\"},{\"amount\":2,\"cell\":[3,3],\"side\":\"edge\"},{\"amount\":1,\"cell\":[3,4],\"side\":\"edge\"}],\"rows\":4,\"says\":[{\"cell\":[2,2],\"say\":\"the water divides evenly here; the odd one goes north, by rule\"}],\"tones\":[1,2,4,8,16,32,64,128,256],\"version\":\"v1\",\"water\":[\"11111\",\"1~3~1\",\"12121\",\"12121\"]}";
const S_OUTLET = {"depth":[["0","0","0","0","0"],["0","0","0","0","0"],["0","0","0","0","0"],["0","0","0","0","0"],["0","0","0","0","0"]],"lakes":[],"merges":[],"out":50,"passing":[[2,2,2,2,2],[2,2,4,2,2],[2,4,18,4,2],[2,2,4,2,2],[2,2,2,2,2]],"router":"flow-route","ticks":41,"trace":[{"amount":2,"flow":"runoff-out","from":"2,2","tick":1,"to":"edge"},{"amount":2,"flow":"route","from":"1,2","tick":2,"to":"2,2"},{"amount":2,"flow":"runoff-out","from":"2,2","tick":3,"to":"edge"},{"amount":2,"flow":"route","from":"2,1","tick":4,"to":"2,2"},{"amount":2,"flow":"runoff-out","from":"2,2","tick":5,"to":"edge"},{"amount":2,"flow":"route","from":"2,3","tick":6,"to":"2,2"},{"amount":2,"flow":"runoff-out","from":"2,2","tick":7,"to":"edge"},{"amount":2,"flow":"route","from":"3,2","tick":8,"to":"2,2"},{"amount":2,"flow":"runoff-out","from":"2,2","tick":9,"to":"edge"},{"amount":1,"flow":"route","from":"1,1","tick":10,"to":"2,2"},{"amount":1,"flow":"runoff-out","from":"2,2","tick":11,"to":"edge"},{"amount":1,"flow":"route","from":"1,1","tick":12,"to":"2,2"},{"amount":1,"flow":"runoff-out","from":"2,2","tick":13,"to":"edge"},{"amount":1,"flow":"route","from":"1,3","tick":14,"to":"2,2"},{"amount":1,"flow":"runoff-out","from":"2,2","tick":15,"to":"edge"},{"amount":1,"flow":"route","from":"1,3","tick":16,"to":"2,2"},{"amount":1,"flow":"runoff-out","from":"2,2","tick":17,"to":"edge"},{"amount":1,"flow":"route","from":"3,1","tick":18,"to":"2,2"},{"amount":1,"flow":"runoff-out","from":"2,2","tick":19,"to":"edge"},{"amount":1,"flow":"route","from":"3,1","tick":20,"to":"2,2"},{"amount":1,"flow":"runoff-out","from":"2,2","tick":21,"to":"edge"},{"amount":1,"flow":"route","from":"3,3","tick":22,"to":"2,2"},{"amount":1,"flow":"runoff-out","from":"2,2","tick":23,"to":"edge"},{"amount":1,"flow":"route","from":"3,3","tick":24,"to":"2,2"},{"amount":1,"flow":"runoff-out","from":"2,2","tick":25,"to":"edge"},{"amount":2,"flow":"runoff-out","from":"0,0","tick":26,"to":"edge"},{"amount":2,"flow":"runoff-out","from":"0,1","tick":27,"to":"edge"},{"amount":2,"flow":"runoff-out","from":"0,2","tick":28,"to":"edge"},{"amount":2,"flow":"runoff-out","from":"0,3","tick":29,"to":"edge"},{"amount":2,"flow":"runoff-out","from":"0,4","tick":30,"to":"edge"},{"amount":2,"flow":"runoff-out","from":"1,0","tick":31,"to":"edge"},{"amount":2,"flow":"runoff-out","from":"1,4","tick":32,"to":"edge"},{"amount":2,"flow":"runoff-out","from":"2,0","tick":33,"to":"edge"},{"amount":2,"flow":"runoff-out","from":"2,4","tick":34,"to":"edge"},{"amount":2,"flow":"runoff-out","from":"3,0","tick":35,"to":"edge"},{"amount":2,"flow":"runoff-out","from":"3,4","tick":36,"to":"edge"},{"amount":2,"flow":"runoff-out","from":"4,0","tick":37,"to":"edge"},{"amount":2,"flow":"runoff-out","from":"4,1","tick":38,"to":"edge"},{"amount":2,"flow":"runoff-out","from":"4,2","tick":39,"to":"edge"},{"amount":2,"flow":"runoff-out","from":"4,3","tick":40,"to":"edge"},{"amount":2,"flow":"runoff-out","from":"4,4","tick":41,"to":"edge"}],"version":"v5","water_in":50};
const ok = (h, s, o) => { const r = L.lens(h, s, o); assert.ok(r.ok, JSON.stringify(r)); return r.lens; };
const refused = (h, s, o, reason) => {
  const r = L.lens(h, s, o);
  assert.deepStrictEqual(r, { ok: false, reason });
};

// ---- the reading -------------------------------------------------------------------------------------------------
t('pinned: the two-hollows lot-day reads exactly as the oracle pinned it', () => {
  assert.strictEqual(L.canonical(ok(H1, S1, { brook: B1 })), WANT1);
});
t('water layer: dry ".", standing "~", passing as a tone', () => {
  assert.deepStrictEqual(ok(H1, S1).water, ['11111', '1~3~1', '12121', '12121']);
});
t('the day: water in is held plus out, and the lake count', () => {
  assert.deepStrictEqual(ok(H1, S1).day, { water_in: 20, held: 3, out: 17, ticks: 39, lakes: 2 });
});
t('lakes: id, size, exact level, stock, at the rim', () => {
  assert.deepStrictEqual(ok(H1, S1).lakes[1], { id: 1, cells: 1, level: '3', stock: 2, at_rim: true });
});
t('pits: what each filled and where each spilled, with its lake', () => {
  const p = ok(H1, S1).pits;
  assert.deepStrictEqual(p[0], { pit: [1, 1], lake: 0, filled: 3, spilled: [{ to: '1,2', amount: 1 }, { to: '2,1', amount: 1 }] });
});
t('ports: water leaving at the edge, summed per cell, in cell order', () => {
  const p = ok(H1, S1).ports;
  assert.strictEqual(p.reduce((s, x) => s + x.amount, 0), 17);
  assert.deepStrictEqual(p[10], { cell: [3, 1], side: 'edge', amount: 3 });
});
t('says: the brook\'s fork sentence carried, only with the brook', () => {
  assert.deepStrictEqual(ok(H1, S1, { brook: B1 }).says,
    [{ cell: [2, 2], say: 'the water divides evenly here; the odd one goes north, by rule' }]);
  assert.deepStrictEqual(ok(H1, S1).says, []);
});
t('tones: a closed scale, the count of thresholds at or under the passing water', () => {
  assert.strictEqual(L.tone(1, L.DEFAULT_TONES), 1);
  assert.strictEqual(L.tone(5, L.DEFAULT_TONES), 3);
  assert.strictEqual(L.tone(256, L.DEFAULT_TONES), 9);
  assert.strictEqual(L.tone(100000, L.DEFAULT_TONES), 9);
  assert.deepStrictEqual(ok(H1, S1, { tones: [1, 3] }).water, ['11111', '1~2~1', '11111', '12111']);
});
t('an outlet inside the lot is a port named outlet', () => {
  const s = S_OUTLET;
  const h = [[3, 3, 3, 3, 3], [3, 2, 1, 2, 3], [3, 1, 0, 1, 3], [3, 2, 1, 2, 3], [3, 3, 3, 3, 3]];
  const port = ok(h, s).ports.find((p) => p.side === 'outlet');
  assert.deepStrictEqual(port, { cell: [2, 2], side: 'outlet', amount: 18 });
});
t('fractional levels and depths read exactly', () => {
  const h = [[9, 9, 9, 9], [9, 0, 1, 9], [9, 9, 9, 9]];
  const s = {
    router: 'flow-route', version: 'v5', water_in: 3, out: 0, ticks: 1, merges: [],
    lakes: [{ cells: [[1, 1], [1, 2]], stock: 3, level: '2', at_rim: false }],
    depth: [['0', '0', '0', '0'], ['0', '2', '1', '0'], ['0', '0', '0', '0']],
    passing: [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]],
    trace: [{ tick: 1, flow: 'pond-fill', from: '1,1', to: 'lake@1,1', amount: 3 }],
  };
  assert.strictEqual(ok(h, s).lakes[0].level, '2');
  const s2 = clone(s); s2.water_in = 2; s2.lakes[0].stock = 2; s2.lakes[0].level = '3/2';
  s2.depth[1][1] = '3/2'; s2.depth[1][2] = '1/2'; s2.trace[0].amount = 2;
  assert.strictEqual(ok(h, s2).lakes[0].level, '3/2');
});
t('parseRat takes only the router\'s Fraction words', () => {
  for (const good of ['0', '3', '-2', '7/2', '-7/2']) assert.ok(L.parseRat(good), good);
  for (const bad of ['3/1', '6/4', '-0', '03', '1.5', ' 3', '3/0', '', 3, null]) assert.strictEqual(L.parseRat(bad), null, String(bad));
});

// ---- draws nothing it can't verify: every law refused by name ------------------------------------------------------
const breaks = [
  ['tones-bad (not starting at 1)', (h, s, o) => { o.tones = [2, 4]; }, 'tones-bad'],
  ['tones-bad (not ascending)', (h, s, o) => { o.tones = [1, 1]; }, 'tones-bad'],
  ['tones-bad (ten tones)', (h, s, o) => { o.tones = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]; }, 'tones-bad'],
  ['heights-not-grid (ragged)', (h) => { h[0].push(0); }, 'heights-not-grid'],
  ['heights-not-grid (a float)', (h) => { h[0][0] = 0.5; }, 'heights-not-grid'],
  // kills: a height row read with a hole-skipping every(), so a sparse row passes as a grid (massing-store read 1 F3's class)
  ['heights-not-grid (a hole in a row)', (h) => { delete h[0][0]; }, 'heights-not-grid'],
  ['settled-not-flow-route', (h, s) => { s.router = 'water-oracle'; }, 'settled-not-flow-route'],
  ['settled-without-trace', (h, s) => { delete s.trace; }, 'settled-without-trace'],
  ['settled-without-trace (out)', (h, s) => { s.out = -1; }, 'settled-without-trace'],
  ['shape-mismatch', (h, s) => { s.passing.pop(); }, 'shape-mismatch'],
  ['trace-ticks-broken (count)', (h, s) => { s.ticks += 1; }, 'trace-ticks-broken'],
  ['trace-ticks-broken (order)', (h, s) => { s.trace[0].tick = 2; s.trace[1].tick = 1; }, 'trace-ticks-broken'],
  ['trace-entry-bad (flow)', (h, s) => { s.trace[0].flow = 'teleport'; }, 'trace-entry-bad'],
  ['trace-entry-bad (amount)', (h, s) => { s.trace[0].amount = 0; }, 'trace-entry-bad'],
  ['trace-entry-bad (off the grid)', (h, s) => { s.trace[0].from = '9,9'; }, 'trace-entry-bad'],
  ['lake-bad (stock)', (h, s) => { s.lakes[0].stock += 1; }, 'lake-bad'],
  ['lake-bad (sloppy level)', (h, s) => { s.lakes[0].level = '3/1'; }, 'lake-bad'],
  ['lake-bad (level at the ground)', (h, s) => { s.lakes[0].level = '2'; }, 'lake-bad'],
  ['lake-bad (a cell at the level, not under it)', (h, s) => { s.lakes[0].cells.push([1, 2]); s.passing[1][2] = 0; }, 'lake-bad'],
  ['lake-bad (one cell under two lakes)', (h, s) => { s.lakes.push(clone(s.lakes[0])); }, 'lake-bad'],
  ['depth-disagrees (lake)', (h, s) => { s.depth[1][1] = '2'; }, 'depth-disagrees'],
  ['depth-disagrees (dry)', (h, s) => { s.depth[0][0] = '1'; }, 'depth-disagrees'],
  ['passing-bad (on a lake)', (h, s) => { s.passing[1][1] = 1; }, 'passing-bad'],
  ['passing-bad (negative)', (h, s) => { s.passing[0][0] = -1; }, 'passing-bad'],
  ['water-not-conserved', (h, s) => { s.water_in += 1; }, 'water-not-conserved'],
  ['trace-unbalanced', (h, s) => { s.trace.find((x) => x.flow === 'runoff-out').amount += 1; }, 'trace-unbalanced'],
  ['brook-disagrees (passing)', (h, s, o) => { o.brook.cells[0].passing += 1; }, 'brook-disagrees'],
  ['brook-disagrees (a cell missing)', (h, s, o) => { o.brook.cells.pop(); }, 'brook-disagrees'],
  ['brook-disagrees (a fork that does not split exactly)', (h, s, o) => {
    o.brook.cells.find((c) => c.fork).fork[0].units += 1;
  }, 'brook-disagrees'],
];
for (const [name, fn, reason] of breaks) {
  t(`refused: ${name}`, () => {
    const h = clone(H1), s = clone(S1), o = { brook: clone(B1) };
    fn(h, s, o);
    refused(h, s, o, reason);
  });
}
// ---- the Outside Read's answers (the-plat-inspect-lens/1): each was accepted by v1, each is now refused ------------
const z = (r, c, v) => Array.from({ length: r }, () => Array(c).fill(v));
const raw = (o) => Object.assign({ router: 'flow-route', version: 'v5', merges: [] }, o);
t('read 1: a lake above every dry neighbour is not at rest', () => {
  const d = z(3, 3, '0'); d[1][1] = '2';
  refused([[1, 1, 1], [1, 0, 1], [1, 1, 1]], raw({ water_in: 2, out: 0, ticks: 1,
    lakes: [{ cells: [[1, 1]], stock: 2, level: '2', at_rim: false }], depth: d, passing: z(3, 3, 0),
    trace: [{ tick: 1, flow: 'pond-fill', from: '1,1', to: 'lake@1,1', amount: 2 }] }), {}, 'lake-not-at-rest');
});
t('read 1: a lake on the grid edge, or beside another lake, is not at rest', () => {
  const d = z(3, 3, '0'); d[0][1] = '1';
  refused([[5, 0, 5], [5, 5, 5], [5, 5, 5]], raw({ water_in: 1, out: 0, ticks: 1,
    lakes: [{ cells: [[0, 1]], stock: 1, level: '1', at_rim: false }], depth: d, passing: z(3, 3, 0),
    trace: [{ tick: 1, flow: 'pond-fill', from: '0,1', to: 'lake@0,1', amount: 1 }] }), {}, 'lake-not-at-rest');
  const d2 = z(3, 4, '0'); d2[1][1] = '1'; d2[1][2] = '1';
  refused([[5, 5, 5, 5], [5, 0, 0, 5], [5, 5, 5, 5]], raw({ water_in: 2, out: 0, ticks: 2,
    lakes: [{ cells: [[1, 1]], stock: 1, level: '1', at_rim: false }, { cells: [[1, 2]], stock: 1, level: '1', at_rim: false }],
    depth: d2, passing: z(3, 4, 0), trace: [{ tick: 1, flow: 'pond-fill', from: '1,1', to: 'lake@1,1', amount: 1 },
      { tick: 2, flow: 'pond-fill', from: '1,2', to: 'lake@1,2', amount: 1 }] }), {}, 'lake-not-at-rest');
});
t('read 2: one hollow cannot hold another hollow\'s water', () => {
  const d = z(3, 5, '0'); d[1][1] = '1'; d[1][3] = '1';
  const s = raw({ water_in: 2, out: 0, ticks: 1, depth: d, passing: z(3, 5, 0),
    lakes: [{ cells: [[1, 1]], stock: 1, level: '1', at_rim: false }, { cells: [[1, 3]], stock: 1, level: '1', at_rim: false }],
    trace: [{ tick: 1, flow: 'pond-fill', from: '1,1', to: 'lake@1,1', amount: 2 }] });
  const h = [[10, 10, 10, 10, 10], [10, 0, 10, 0, 10], [10, 10, 10, 10, 10]];
  refused(h, s, {}, 'pit-unbalanced');
  const m = clone(s); m.merges = [['1,1', '1,3']];
  refused(h, m, {}, 'pit-unbalanced');              // round 3: the wall now fails the basins' sums first (it once fell to merge-impossible)
  const n = clone(s); n.merges = [null];
  refused(h, n, {}, 'merge-bad');                   // round 2: an opaque marker is not a merge
});
t('read 3: the router never spills off the lot', () => {
  const s = clone(S1); s.trace.find((x) => x.flow === 'spill').to = 'edge';
  refused(H1, s, {}, 'trace-entry-bad');
});
t('read 4: totals past 2^53 are refused, not rounded', () => {
  const M = Number.MAX_SAFE_INTEGER, d = z(3, 3, '0'); d[1][1] = '1';
  refused([[5, 5, 5], [5, 0, 5], [5, 5, 5]], raw({ water_in: 1, out: 0, ticks: 3,
    lakes: [{ cells: [[1, 1]], stock: 1, level: '1', at_rim: false }], depth: d, passing: z(3, 3, 0),
    trace: [{ tick: 1, flow: 'pond-fill', from: '1,1', to: 'lake@1,1', amount: M },
      { tick: 2, flow: 'pond-fill', from: '1,1', to: 'lake@1,1', amount: 2 },
      { tick: 3, flow: 'spill', from: 'lake@1,1', to: '1,0', amount: M }] }), {}, 'sum-past-exact');
});
t('read 5 and 6: an explicit null scale and a boolean tick are refused', () => {
  const one = raw({ water_in: 1, out: 1, ticks: 1, lakes: [], depth: [['0']], passing: [[1]],
    trace: [{ tick: 1, flow: 'runoff-out', from: '0,0', to: 'edge', amount: 1 }] });
  assert.ok(L.lens([[0]], one, {}).ok);
  refused([[0]], one, { tones: null }, 'tones-bad');
  const b = clone(one); b.trace[0].tick = true;
  refused([[0]], b, {}, 'trace-ticks-broken');
});
t('read 2.1: a hollow below its rim does not spill', () => {
  const d = z(3, 3, '0'); d[1][1] = '1';
  refused([[10, 10, 10], [10, 0, 10], [10, 10, 10]], raw({ water_in: 2, out: 1, ticks: 3,
    lakes: [{ cells: [[1, 1]], stock: 1, level: '1', at_rim: false }], depth: d, passing: (() => { const p = z(3, 3, 0); p[0][1] = 1; return p; })(),
    trace: [{ tick: 1, flow: 'pond-fill', from: '1,1', to: 'lake@1,1', amount: 2 },
      { tick: 2, flow: 'spill', from: 'lake@1,1', to: '0,1', amount: 1 },
      { tick: 3, flow: 'runoff-out', from: '0,1', to: 'edge', amount: 1 }] }), {}, 'spill-from-unfull');
});
t('read 2.2 and 2.4: no pit holds less than nothing, at the end or at any tick', () => {
  const d = z(3, 4, '0'); d[1][1] = '1'; d[1][2] = '1';
  refused([[1, 1, 1, 1], [1, 0, 0, 1], [1, 1, 1, 1]], raw({ water_in: 3, out: 1, ticks: 3,
    lakes: [{ cells: [[1, 1], [1, 2]], stock: 2, level: '1', at_rim: true }], depth: d, passing: z(3, 4, 0),
    trace: [{ tick: 1, flow: 'pond-fill', from: '1,1', to: 'lake@1,1', amount: 3 },
      { tick: 2, flow: 'spill', from: 'lake@1,2', to: '0,2', amount: 1 },
      { tick: 3, flow: 'runoff-out', from: '0,2', to: 'edge', amount: 1 }] }), {}, 'pit-unbalanced');
  const d2 = z(3, 3, '0'); d2[1][1] = '1';
  refused([[1, 1, 1], [1, 0, 1], [1, 1, 1]], raw({ water_in: 2, out: 1, ticks: 3,
    lakes: [{ cells: [[1, 1]], stock: 1, level: '1', at_rim: true }], depth: d2, passing: z(3, 3, 0),
    trace: [{ tick: 1, flow: 'spill', from: 'lake@1,1', to: '0,1', amount: 1 },
      { tick: 2, flow: 'pond-fill', from: '1,1', to: 'lake@1,1', amount: 2 },
      { tick: 3, flow: 'runoff-out', from: '0,1', to: 'edge', amount: 1 }] }), {}, 'pit-unbalanced');
});
t('read 2.1: the spill cell stands no higher than the water, and a lake that spilled is at its rim (each alone)', () => {
  const d = z(3, 3, '0'); d[1][1] = '1';
  const p = z(3, 3, 0); p[2][1] = 1;
  refused([[10, 1, 10], [10, 0, 10], [10, 10, 10]], raw({ water_in: 2, out: 1, ticks: 3,
    lakes: [{ cells: [[1, 1]], stock: 1, level: '1', at_rim: true }], depth: d, passing: p,
    trace: [{ tick: 1, flow: 'pond-fill', from: '1,1', to: 'lake@1,1', amount: 2 },
      { tick: 2, flow: 'spill', from: 'lake@1,1', to: '2,1', amount: 1 },
      { tick: 3, flow: 'runoff-out', from: '2,1', to: 'edge', amount: 1 }] }), {}, 'spill-from-unfull');
  const d2 = z(3, 4, '0'); d2[1][1] = '1';
  const p2 = z(3, 4, 0); p2[1][3] = 1;
  refused([[10, 10, 10, 10], [10, 0, 10, 0], [10, 10, 10, 10]], raw({ water_in: 2, out: 1, ticks: 3,
    lakes: [{ cells: [[1, 1]], stock: 1, level: '1', at_rim: false }], depth: d2, passing: p2,
    trace: [{ tick: 1, flow: 'pond-fill', from: '1,1', to: 'lake@1,1', amount: 2 },
      { tick: 2, flow: 'spill', from: 'lake@1,1', to: '1,3', amount: 1 },
      { tick: 3, flow: 'runoff-out', from: '1,3', to: 'edge', amount: 1 }] }), {}, 'spill-from-unfull');
});
t('read 2.3: a merge names cells on the grid, each once, and some lake holds one of them', () => {
  for (const m of [[['1,1', '9,9']], [['1,1', '1,1']], [['1,1']], ['1,1']]) {
    const s = clone(S1); s.merges = m; refused(H1, s, {}, 'merge-bad');
  }
  const s = clone(S1); s.merges = [['0,0', '0,1']];
  refused(H1, s, {}, 'merge-impossible');
});
t('read 2.5: at_rim is what the ground says', () => {
  const d = z(3, 3, '0'); d[1][1] = '1';
  const s = raw({ water_in: 1, out: 0, ticks: 1, lakes: [{ cells: [[1, 1]], stock: 1, level: '1', at_rim: true }],
    depth: d, passing: z(3, 3, 0), trace: [{ tick: 1, flow: 'pond-fill', from: '1,1', to: 'lake@1,1', amount: 1 }] });
  refused([[10, 10, 10], [10, 0, 10], [10, 10, 10]], s, {}, 'rim-disagrees');
  const f = clone(s); f.lakes[0].at_rim = false;
  refused([[10, 1, 10], [10, 0, 10], [10, 10, 10]], f, {}, 'rim-disagrees');
  assert.ok(L.lens([[10, 10, 10], [10, 0, 10], [10, 10, 10]], f, {}).ok);
});
t('read 2.7: 140,000 spill destinations do not overflow the stack', () => {
  const R = 350, C = 400, h = z(R, C, 5); h[0][0] = 0;
  const trace = [{ tick: 1, flow: 'pond-fill', from: '0,0', to: 'lake@0,0', amount: 140000 }];
  let t = 2;
  for (let r = 1; r < R && trace.length <= 140000; r++) for (let c = 0; c < C && trace.length <= 140000; c++) trace.push({ tick: t++, flow: 'spill', from: 'lake@0,0', to: `${r},${c}`, amount: 1 });
  const res = L.lens(h, raw({ water_in: 140000, out: 0, ticks: trace.length, lakes: [], depth: z(R, C, '0'), passing: z(R, C, 0), trace }), {});
  assert.strictEqual(res.ok, false);                 // refused by a law, never a RangeError
});
t('order: the tones are read before the ground, the ground before the answer', () => {
  refused([[1, 2], [3]], { router: 'x' }, { tones: [5] }, 'tones-bad');
  refused([[1, 2], [3]], { router: 'x' }, {}, 'heights-not-grid');
});
t('order: water conservation is read before the trace balance', () => {
  const s = clone(S1); s.water_in += 1; s.trace.find((x) => x.flow === 'runoff-out').amount += 1;
  refused(H1, s, {}, 'water-not-conserved');
});
t('a refusal carries nothing drawn', () => {
  const s = clone(S1); s.water_in += 1;
  assert.deepStrictEqual(Object.keys(L.lens(H1, s, {})), ['ok', 'reason']);
});

// ---- purity ------------------------------------------------------------------------------------------------------
t('determinism: the same lot-day reads to the same bytes', () => {
  assert.strictEqual(L.canonical(ok(H1, S1, { brook: B1 })), L.canonical(ok(clone(H1), clone(S1), { brook: clone(B1) })));
});
t('the caller\'s objects are never touched', () => {
  const h = clone(H1), s = clone(S1), b = clone(B1), tones = [1, 2, 3];
  ok(h, s, { brook: b, tones });
  assert.deepStrictEqual([h, s, b, tones], [H1, S1, B1, [1, 2, 3]]);
});
t('the returned tones are a copy', () => {
  const tones = [1, 2]; const r = ok(H1, S1, { tones }); r.tones.push(9);
  assert.deepStrictEqual(tones, [1, 2]);
});
t('diff: the lens/renderer agreement names every disagreeing cell', () => {
  assert.deepStrictEqual(L.diff(['.1~', '22.'], ['.1~', '22.']), []);
  assert.deepStrictEqual(L.diff(['.1~', '22.'], ['.2~', '22']), [[0, 1], [1, 2]]);
  assert.deepStrictEqual(L.diff(['..'], ['..', '..']), [[1, 0], [1, 1]]);
});

// ---- the CLI -----------------------------------------------------------------------------------------------------
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lens-'));
const casePath = path.join(tmp, 'case.json');
fs.writeFileSync(casePath, JSON.stringify({ heights: H1, settled: S1, brook: B1 }));
const run = (args) => spawnSync(process.execPath, [FILE, ...args], { encoding: 'utf8' });
t('cli lens prints the canonical layers', () => {
  const r = run(['lens', casePath]);
  assert.strictEqual(r.status, 0); assert.strictEqual(r.stdout.trim(), WANT1);
});
t('cli map prints the water layer', () => {
  const r = run(['map', casePath]);
  assert.strictEqual(r.stdout, '11111\n1~3~1\n12121\n12121\n');
});
t('cli --hash is the sha256 of the canonical layers', () => {
  const want = require('crypto').createHash('sha256').update(WANT1).digest('hex');
  assert.strictEqual(run(['lens', casePath, '--hash']).stdout.trim(), want);
});
t('cli refusal: exit 3, one JSON line on stderr, nothing on stdout', () => {
  const bad = path.join(tmp, 'bad.json'); const s = clone(S1); s.water_in += 1;
  fs.writeFileSync(bad, JSON.stringify({ heights: H1, settled: s }));
  const r = run(['lens', bad]);
  assert.strictEqual(r.status, 3); assert.strictEqual(r.stdout, '');
  assert.deepStrictEqual(JSON.parse(r.stderr), { ok: false, reason: 'water-not-conserved' });
});
t('cli unreadable case: exit 3 case-unreadable', () => {
  const bad = path.join(tmp, 'junk.json'); fs.writeFileSync(bad, '{nope');
  const r = run(['lens', bad]);
  assert.strictEqual(r.status, 3); assert.deepStrictEqual(JSON.parse(r.stderr), { ok: false, reason: 'case-unreadable' });
});
t('read 7: a root that parses but is not an object is refused, never a silent exit 0', () => {
  for (const v of ['null', 'false', '0', '""', '[]']) {
    const f = path.join(tmp, 'root.json'); fs.writeFileSync(f, v);
    const r = run(['lens', f]);
    assert.strictEqual(r.status, 3, v); assert.strictEqual(r.stdout, '');
    assert.deepStrictEqual(JSON.parse(r.stderr), { ok: false, reason: 'case-not-object' });
  }
});
t('cli usage: exit 2; --help exit 0 and names the edge', () => {
  assert.strictEqual(run([]).status, 2);
  assert.strictEqual(run(['frob']).status, 2);
  const h = run(['--help']); assert.strictEqual(h.status, 0); assert.ok(h.stdout.includes(L.EDGE));
});
t('cli: a big lot passes a pipe whole (past 64 KiB)', () => {
  const N = 300, big = path.join(tmp, 'big.json');                     // a dry 300 x 300 lot: 90,000 cells of '.'
  const zeros = () => Array.from({ length: N }, () => Array(N).fill(0));
  fs.writeFileSync(big, JSON.stringify({ heights: zeros(), settled: {
    router: 'flow-route', version: 'v5', water_in: 0, out: 0, ticks: 0, merges: [], lakes: [], trace: [],
    passing: zeros(), depth: Array.from({ length: N }, () => Array(N).fill('0')) } }));
  const r = spawnSync('sh', ['-c', `"${process.execPath}" "${FILE}" lens "${big}" | cat`], { encoding: 'utf8', maxBuffer: 1 << 26 });
  assert.ok(r.stdout.length > 65536, String(r.stdout.length));
  assert.strictEqual(JSON.parse(r.stdout).water.length, N);
});

// ---- the covenant ------------------------------------------------------------------------------------------------
const src = fs.readFileSync(FILE, 'utf8');
const lib = src.slice(0, src.indexOf('// ---- CLI'));
t('the module half reads no clock, randomness, file, network or require', () => {
  for (const bad of ['Date', 'Math.random', 'performance', 'require(', 'process.', 'setTimeout', 'fet' + 'ch(']) {
    assert.ok(!lib.includes(bad), bad);
  }
});
t('the printed edge is in the file and the CLI never calls process.exit()', () => {
  assert.ok(src.includes(L.EDGE.split(';')[0]));
  assert.ok(!/process\.exit\(/.test(src));
});
t('the browser attach', () => {
  const ctx = { window: {} }; vm.createContext(ctx);
  vm.runInContext(src.replace(/^#!.*\n/, ''), ctx);
  assert.strictEqual(typeof ctx.window.ForestGifts['inspect-lens'].lens, 'function');
});

// ---- Outside Read the-plat-inspect-lens/3 (Codex, 20 Nov 2026): the reader's cases, inline ----
const READ3 = {"cell-spends-before-receiving":{"heights":[[3,3,0,3,3],[3,3,1,3,3],[3,3,0,3,3],[3,3,3,3,3],[3,3,3,3,3]],"settled":{"router":"flow-route","version":"v4","water_in":2,"out":1,"lakes":[{"cells":[[2,2]],"stock":1,"level":"1","at_rim":true}],"depth":[["0","0","0","0","0"],["0","0","0","0","0"],["0","0","1","0","0"],["0","0","0","0","0"],["0","0","0","0","0"]],"passing":[[0,0,1,0,0],[0,0,1,0,0],[0,0,0,0,0],[0,0,0,0,0],[0,0,0,0,0]],"ticks":4,"trace":[{"tick":1,"flow":"route","from":"1,2","to":"0,2","amount":1},{"tick":2,"flow":"runoff-out","from":"0,2","to":"edge","amount":1},{"tick":3,"flow":"pond-fill","from":"2,2","to":"lake@2,2","amount":2},{"tick":4,"flow":"spill","from":"lake@2,2","to":"1,2","amount":1}],"merges":[]}},"disconnected-lake":{"heights":[[9,9,9,9,9,9,9],[9,0,9,9,9,0,9],[9,9,9,9,9,9,9]],"settled":{"router":"flow-route","water_in":2,"out":0,"ticks":1,"lakes":[{"cells":[[1,1],[1,5]],"level":"1","stock":2,"at_rim":false}],"depth":[["0","0","0","0","0","0","0"],["0","1","0","0","0","1","0"],["0","0","0","0","0","0","0"]],"passing":[[0,0,0,0,0,0,0],[0,0,0,0,0,0,0],[0,0,0,0,0,0,0]],"trace":[{"tick":1,"flow":"pond-fill","from":"1,1","to":"lake@1,1","amount":2}],"merges":[]}},"genuine-cell-ledger-control":{"heights":[[3,3,0,3,3],[3,3,1,3,3],[3,3,0,3,3],[3,3,3,3,3],[3,3,3,3,3]],"settled":{"router":"flow-route","version":"v4","water_in":2,"out":1,"lakes":[{"cells":[[2,2]],"stock":1,"level":"1","at_rim":true}],"depth":[["0","0","0","0","0"],["0","0","0","0","0"],["0","0","1","0","0"],["0","0","0","0","0"],["0","0","0","0","0"]],"passing":[[0,0,1,0,0],[0,0,1,0,0],[0,0,0,0,0],[0,0,0,0,0],[0,0,0,0,0]],"ticks":4,"trace":[{"tick":1,"flow":"pond-fill","from":"2,2","to":"lake@2,2","amount":2},{"tick":2,"flow":"spill","from":"lake@2,2","to":"1,2","amount":1},{"tick":3,"flow":"route","from":"1,2","to":"0,2","amount":1},{"tick":4,"flow":"runoff-out","from":"0,2","to":"edge","amount":1}],"merges":[]}},"genuine-merged-control":{"heights":[[10,10,10,10,10,10,10,10,10,10],[10,10,10,10,10,10,10,10,10,10],[10,10,0,1,0,10,10,10,0,10],[10,10,10,10,10,10,10,10,10,10],[10,10,10,10,10,10,10,10,10,10]],"settled":{"router":"flow-route","version":"v4","water_in":4,"out":0,"lakes":[{"cells":[[2,2],[2,3],[2,4]],"stock":3,"level":"4/3","at_rim":false},{"cells":[[2,8]],"stock":1,"level":"1","at_rim":false}],"depth":[["0","0","0","0","0","0","0","0","0","0"],["0","0","0","0","0","0","0","0","0","0"],["0","0","4/3","1/3","4/3","0","0","0","1","0"],["0","0","0","0","0","0","0","0","0","0"],["0","0","0","0","0","0","0","0","0","0"]],"passing":[[0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0]],"ticks":2,"trace":[{"tick":1,"flow":"pond-fill","from":"2,2","to":"lake@2,2","amount":3},{"tick":2,"flow":"pond-fill","from":"2,8","to":"lake@2,8","amount":1}],"merges":[["2,2","2,4"]]}},"merge-start-above-water":{"heights":[[9,9,9,9,9],[9,9,9,9,9],[9,9,0,9,9],[9,9,9,9,9],[9,9,9,9,9]],"settled":{"router":"flow-route","water_in":1,"out":0,"ticks":1,"lakes":[{"cells":[[2,2]],"level":"1","stock":1,"at_rim":false}],"depth":[["0","0","0","0","0"],["0","0","0","0","0"],["0","0","1","0","0"],["0","0","0","0","0"],["0","0","0","0","0"]],"passing":[[0,0,0,0,0],[0,0,0,0,0],[0,0,0,0,0],[0,0,0,0,0],[0,0,0,0,0]],"trace":[{"tick":1,"flow":"pond-fill","from":"1,1","to":"lake@1,1","amount":1}],"merges":[["1,1","2,2"]]}},"mixed-neighbour-rims":{"heights":[[9,9,9,9,9,9,9,9,9],[9,1,2,1,9,1,2,1,9],[9,2,0,2,9,2,0,2,9],[9,1,2,1,9,1,2,1,9],[9,9,9,9,9,9,9,9,9]],"settled":{"router":"flow-route","water_in":2,"out":0,"ticks":2,"lakes":[{"cells":[[2,2]],"level":"1","stock":1,"at_rim":true},{"cells":[[2,6]],"level":"1","stock":1,"at_rim":false}],"depth":[["0","0","0","0","0","0","0","0","0"],["0","0","0","0","0","0","0","0","0"],["0","0","1","0","0","0","1","0","0"],["0","0","0","0","0","0","0","0","0"],["0","0","0","0","0","0","0","0","0"]],"passing":[[0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0]],"trace":[{"tick":1,"flow":"pond-fill","from":"2,2","to":"lake@2,2","amount":1},{"tick":2,"flow":"pond-fill","from":"2,6","to":"lake@2,6","amount":1}],"merges":[]}},"spill-before-full":{"heights":[[3,3,3],[3,0,3],[3,3,3]],"settled":{"router":"flow-route","water_in":4,"out":1,"ticks":4,"lakes":[{"cells":[[1,1]],"level":"3","stock":3,"at_rim":true}],"depth":[["0","0","0"],["0","3","0"],["0","0","0"]],"passing":[[0,0,0],[0,0,0],[0,0,0]],"trace":[{"tick":1,"flow":"pond-fill","from":"1,1","to":"lake@1,1","amount":1},{"tick":2,"flow":"spill","from":"lake@1,1","to":"0,1","amount":1},{"tick":3,"flow":"runoff-out","from":"0,1","to":"edge","amount":1},{"tick":4,"flow":"pond-fill","from":"1,1","to":"lake@1,1","amount":3}],"merges":[]}},"valid-merge-hidden-imbalance":{"heights":[[10,10,10,10,10,10,10,10,10,10],[10,10,10,10,10,10,10,10,10,10],[10,10,0,1,0,10,10,10,0,10],[10,10,10,10,10,10,10,10,10,10],[10,10,10,10,10,10,10,10,10,10]],"settled":{"router":"flow-route","version":"v4","water_in":4,"out":0,"lakes":[{"cells":[[2,2],[2,3],[2,4]],"stock":3,"level":"4/3","at_rim":false},{"cells":[[2,8]],"stock":1,"level":"1","at_rim":false}],"depth":[["0","0","0","0","0","0","0","0","0","0"],["0","0","0","0","0","0","0","0","0","0"],["0","0","4/3","1/3","4/3","0","0","0","1","0"],["0","0","0","0","0","0","0","0","0","0"],["0","0","0","0","0","0","0","0","0","0"]],"passing":[[0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0],[0,0,0,0,0,0,0,0,0,0]],"ticks":1,"trace":[{"tick":1,"flow":"pond-fill","from":"2,2","to":"lake@2,2","amount":4}],"merges":[["2,2","2,4"]]}}};
const r3 = (n, mut) => { const k = clone(READ3[n]); if (mut) mut(k); return L.lens(k.heights, k.settled, { tones: k.tones, brook: k.brook }); };
t('read 3: the genuine controls still read', () => {
  for (const n of ['genuine-cell-ledger-control', 'genuine-merged-control']) assert.strictEqual(r3(n).ok, true, n);
});
t('read 3 #1: a hollow that spilled before it was full', () => assert.strictEqual(r3('spill-before-full').reason, 'spill-from-unfull'));
t('read 3 #2: a merge member above the bound, whatever its place in the record', () => {
  const fix = (k) => { for (const t of k.settled.trace) if (t.flow === 'pond-fill') t.to = 'lake@2,2'; };
  assert.strictEqual(r3('merge-start-above-water', fix).reason, 'merge-impossible');
  assert.strictEqual(r3('merge-start-above-water', (k) => { fix(k); k.settled.merges[0].reverse(); }).reason, 'merge-impossible');
});
t('read 3 #3: a real merge no longer excuses a basin given another basin\'s water', () =>
  assert.strictEqual(r3('valid-merge-hidden-imbalance').reason, 'pit-unbalanced'));
t('read 3 #4: a cell spending water before it had any', () => assert.strictEqual(r3('cell-spends-before-receiving').reason, 'trace-unfunded'));
t('read 3 #5: two pools are not one lake', () => assert.strictEqual(r3('disconnected-lake').reason, 'lake-split'));
t('read 3 #6: rim flags no single neighbour mode gives', () => assert.strictEqual(r3('mixed-neighbour-rims').reason, 'neighbours-disagree'));

t('read 3: a merge across a wall is still refused when each basin balances', () => {
  const d = z(3, 5, '0'); d[1][1] = '1'; d[1][3] = '1';
  const s = raw({ water_in: 2, out: 0, ticks: 2, depth: d, passing: z(3, 5, 0),
    lakes: [{ cells: [[1, 1]], stock: 1, level: '1', at_rim: false }, { cells: [[1, 3]], stock: 1, level: '1', at_rim: false }],
    trace: [{ tick: 1, flow: 'pond-fill', from: '1,1', to: 'lake@1,1', amount: 1 }, { tick: 2, flow: 'pond-fill', from: '1,3', to: 'lake@1,3', amount: 1 }] });
  const h = [[10, 10, 10, 10, 10], [10, 0, 10, 0, 10], [10, 10, 10, 10, 10]];
  assert.strictEqual(L.lens(h, s).ok, true);
  const m = clone(s); m.merges = [['1,1', '1,3']];
  refused(h, m, {}, 'merge-impossible');
});
t('read 3: a lake joined only at a corner cannot be read under four neighbours', () => {
  const h = z(5, 5, 9); h[1][1] = 0; h[2][2] = 0; h[0][0] = 1;
  const d = z(5, 5, '0'); d[1][1] = '1'; d[2][2] = '1';
  const s = raw({ water_in: 2, out: 0, ticks: 1, depth: d, passing: z(5, 5, 0),
    lakes: [{ cells: [[1, 1], [2, 2]], stock: 2, level: '1', at_rim: false }],
    trace: [{ tick: 1, flow: 'pond-fill', from: '1,1', to: 'lake@1,1', amount: 2 }] });
  refused(h, s, {}, 'neighbours-disagree');
});
t('read 3: a cell\'s need is its deepest deficit, not its last', () => {
  const s = raw({ water_in: 1, out: 1, ticks: 3, depth: [['0', '0', '0']], passing: [[0, 0, 0]], lakes: [],
    trace: [{ tick: 1, flow: 'route', from: '0,0', to: '0,1', amount: 2 }, { tick: 2, flow: 'route', from: '0,1', to: '0,0', amount: 2 },
      { tick: 3, flow: 'runoff-out', from: '0,0', to: 'edge', amount: 1 }] });
  refused([[0, 0, 0]], s, {}, 'trace-unfunded');
});

// ---- the utilities verb (S01.1436): served-net's answer, checked law by law, then drawn per service -------------------
// The true answers come from served-net itself; each law's breach is forged from a true answer by one edit.
const NET = require(path.join(__dirname, '..', 'served-net', 'served-net.js'));
const LOT = { v: 1, side: 8,
  lines: [[3, 0, 'power'], [3, 1, 'power'], [3, 2, 'power'], [6, 1, 'water'], [6, 2, 'water'], [6, 3, 'water']],
  sources: [[3, 0, 'power', 'tie'], [1, 7, 'water', 'well'], [0, 5, 'power', 'solar-array']],
  buildings: [['house', [[3, 3], [3, 4]]], ['shed', [[4, 3]]], ['cabin', [[0, 4], [0, 5]]]] };
const truth = (lot) => { const a = NET.net(lot); assert.ok(a.ok, JSON.stringify(a)); return a; };
const A = truth(LOT);
const U = (lot, answer) => L.utilities(lot, answer);
const uok = (lot, answer) => { const r = U(lot, answer); assert.ok(r.ok, JSON.stringify(r)); return r.utilities; };
const unot = (lot, answer, reason, at) => assert.deepStrictEqual(U(lot, answer), { ok: false, reason, at: at === undefined ? null : at });

t('utilities: the fixture answer is what served-net says (the forged cases below start from it)', () => {
  assert.deepStrictEqual(A.line_network, [0, 0, 0, 1, 1, 1]);
  assert.deepStrictEqual(A.building_group, [1, 1, 0]);
  assert.deepStrictEqual(A.groups[0].served.power, [2]);
});
t('utilities: a true answer draws, one layer per service in the house order', () => {
  const u = uok(LOT, A);
  assert.strictEqual(u.lens, 'inspect-lens'); assert.strictEqual(u.verb, 'utilities'); assert.strictEqual(u.side, 8);
  assert.deepStrictEqual(Object.keys(u.services), ['power', 'water', 'wastewater', 'communications']);
});
t('utilities: every line cell with its network, lit when the network has a source', () => {
  const u = uok(LOT, A);
  assert.deepStrictEqual(u.services.power.lines[1], { line: 1, cell: [3, 1], network: 0, lit: true });
  assert.deepStrictEqual(u.services.water.lines.map((x) => x.lit), [false, false, false]);
  assert.deepStrictEqual(u.services.water.lines.map((x) => x.line), [3, 4, 5]);
});
t('utilities: a line to nowhere is a dark network', () => {
  assert.deepStrictEqual(uok(LOT, A).services.water.networks, [{ network: 1, first: [6, 1], cells: 3, lit: false }]);
  assert.deepStrictEqual(uok(LOT, A).services.power.networks, [{ network: 0, first: [3, 0], cells: 3, lit: true }]);
});
t('utilities: a source is lit on a network or on a footprint, loose when it touches nothing', () => {
  const u = uok(LOT, A);
  assert.deepStrictEqual(u.services.power.sources, [
    { source: 0, cell: [3, 0], kind: 'tie', state: 'lit' }, { source: 2, cell: [0, 5], kind: 'solar-array', state: 'lit' }]);
  assert.deepStrictEqual(u.services.water.sources, [{ source: 1, cell: [1, 7], kind: 'well', state: 'loose' }]);
});
t('utilities: every group, served or not, and served by which sources', () => {
  const u = uok(LOT, A);
  assert.deepStrictEqual(u.services.power.groups, [
    { group: 0, buildings: ['cabin'], first: [0, 4], served: true, by: [2] },
    { group: 1, buildings: ['house', 'shed'], first: [3, 3], served: true, by: [0] }]);
  assert.deepStrictEqual(u.services.water.groups.map((g) => g.served), [false, false]);
  assert.deepStrictEqual(u.services.communications, { lines: [], networks: [], sources: [], groups: u.services.communications.groups });
});
t('utilities: the drawing counts nothing wrong and suggests nothing (no field beyond the layers)', () => {
  const u = uok(LOT, A);
  assert.deepStrictEqual(Object.keys(u).sort(), ['lens', 'services', 'side', 'verb', 'version']);
  assert.deepStrictEqual(Object.keys(u.services.water).sort(), ['groups', 'lines', 'networks', 'sources']);
});
t('utilities: a lot served-net refuses is refused with served-net\'s own reason and place', () => {
  const bad = clone(LOT); bad.lines.push([9, 9, 'power']);
  assert.deepStrictEqual(U(bad, A), NET.net(bad));
  assert.deepStrictEqual(U(bad, A), { ok: false, reason: 'line-bad', at: 6 });
  const tie = clone(LOT); tie.sources[0] = [3, 3, 'power', 'tie'];
  assert.deepStrictEqual(U(tie, A), { ok: false, reason: 'tie-off-edge', at: 0 });
});
// law 1 — shape
t('utilities-shape: a refusal, a missing list, a list out of step with the lot, another side, a key too many', () => {
  unot(LOT, { ok: false, reason: 'line-bad', at: 0 }, 'utilities-shape');
  const m = clone(A); delete m.building_group; unot(LOT, m, 'utilities-shape');
  const s = clone(A); s.line_network.pop(); unot(LOT, s, 'utilities-shape');
  const d = clone(A); d.side = 9; unot(LOT, d, 'utilities-shape');
  const x = clone(A); x.networks[0].note = 'lit'; unot(LOT, x, 'utilities-shape');
  const v = clone(A); delete v.groups[0].served.water; unot(LOT, v, 'utilities-shape');
  const n = clone(A); n.line_network[0] = '0'; unot(LOT, n, 'utilities-shape');
  unot(LOT, null, 'utilities-shape'); unot(LOT, [], 'utilities-shape');
});
t('utilities-shape: the answer is read by descriptor: a getter in it never runs', () => {
  let ran = false;
  const g = clone(A); Object.defineProperty(g, 'side', { get() { ran = true; return 8; }, enumerable: true });
  unot(LOT, g, 'utilities-shape'); assert.strictEqual(ran, false);
});
// law 2 — network-of-line
t('network-of-line: a line pointing at another service\'s network, or past the list', () => {
  const a = clone(A); a.line_network[3] = 0; unot(LOT, a, 'network-of-line');
  const b = clone(A); b.line_network[0] = 2; unot(LOT, b, 'network-of-line');
});
t('network-of-line: a water line inside a power network whose size and first cell both fit (the service law alone)', () => {
  const lot = { v: 1, side: 4, lines: [[0, 0, 'power'], [0, 1, 'water']], sources: [], buildings: [] };
  const a = { ok: true, side: 4, groups: [], building_group: [], line_network: [0, 0],
    networks: [{ service: 'power', first: [0, 0], cells: 2, sources: [], groups: [] }] };
  unot(lot, a, 'network-of-line');
});
t('network-of-line: a network\'s size or first cell not its lines\', or the list out of order', () => {
  const a = clone(A); a.networks[1].cells = 4; unot(LOT, a, 'network-of-line');
  const b = clone(A); b.networks[0].first = [3, 1]; unot(LOT, b, 'network-of-line');
  const c = clone(A); c.networks.reverse(); c.line_network = [1, 1, 1, 0, 0, 0]; unot(LOT, c, 'network-of-line');
  const d = clone(A); d.networks.push({ service: 'water', first: [7, 7], cells: 0, sources: [], groups: [] });
  unot(LOT, d, 'network-of-line');
});
// law 3 — one network is one component
t('network-split: two touching lines of one service carried as two networks', () => {
  const a = clone(A);
  a.networks = [A.networks[0], { service: 'water', first: [6, 1], cells: 1, sources: [], groups: [] },
    { service: 'water', first: [6, 2], cells: 2, sources: [], groups: [] }];
  a.line_network = [0, 0, 0, 1, 2, 2];
  unot(LOT, a, 'network-split');
});
t('network-joined: two lines that do not touch carried as one network', () => {
  const lot = { v: 1, side: 8, lines: [[6, 1, 'water'], [6, 3, 'water']], sources: [], buildings: [] };
  assert.strictEqual(truth(lot).networks.length, 2);
  const a = { ok: true, side: 8, groups: [], networks: [{ service: 'water', first: [6, 1], cells: 2, sources: [], groups: [] }],
    line_network: [0, 0], building_group: [] };
  unot(lot, a, 'network-joined');
});
t('network-split: services never join, even on one cell (lines of two services are two networks)', () => {
  const lot = { v: 1, side: 4, lines: [[1, 1, 'power'], [1, 1, 'water']], sources: [], buildings: [] };
  assert.strictEqual(uok(lot, truth(lot)).services.water.lines.length, 1);
});
// law 4 — group-of-building
t('group-of-building: an index past the list, a member list or first cell not the members\', the list out of order', () => {
  const a = clone(A); a.building_group[2] = 2; unot(LOT, a, 'group-of-building');
  const b = clone(A); b.groups[1].buildings = ['house']; unot(LOT, b, 'group-of-building');
  const c = clone(A); c.groups[1].buildings = ['shed', 'house']; unot(LOT, c, 'group-of-building');
  const d = clone(A); d.groups[1].first = [4, 3]; unot(LOT, d, 'group-of-building');
  const e = clone(A); e.groups.reverse(); e.building_group = [0, 0, 1]; unot(LOT, e, 'group-of-building');
});
// law 5 — one group is one attached row
t('group-split: attached buildings carried as two connections', () => {
  const a = clone(A);
  a.groups = [A.groups[0], { buildings: ['house'], first: [3, 3], served: A.groups[1].served },
    { buildings: ['shed'], first: [4, 3], served: A.groups[1].served }];
  a.building_group = [1, 2, 0];
  unot(LOT, a, 'group-split');
});
t('group-joined: buildings that share no edge carried as one connection', () => {
  const a = clone(A);
  a.groups = [{ buildings: ['cabin', 'house', 'shed'], first: [0, 4], served: A.groups[1].served }];
  a.building_group = [0, 0, 0];
  unot(LOT, a, 'group-joined');
});
// law 6 — touch
t('touch-disagrees: a network\'s groups or sources not the ones one step from its cells', () => {
  const a = clone(A); a.networks[0].groups = []; unot(LOT, a, 'touch-disagrees');
  const b = clone(A); b.networks[1].sources = [1]; unot(LOT, b, 'touch-disagrees');
  const c = clone(A); c.networks[0].sources = [0, 2]; unot(LOT, c, 'touch-disagrees');
});
// law 7 — served
t('served-disagrees: the roof array dropped, a source added, or the list out of order', () => {
  const a = clone(A); a.groups[0].served.power = []; unot(LOT, a, 'served-disagrees');
  const b = clone(A); b.groups[1].served.water = [1]; unot(LOT, b, 'served-disagrees');
  const lot = clone(LOT); lot.lines.push([0, 3, 'power'], [1, 3, 'power'], [2, 3, 'power'], [2, 2, 'power']);
  const t2 = truth(lot); assert.deepStrictEqual(t2.groups[0].served.power, [0, 2]);
  const c = clone(t2); c.groups[0].served.power = [2, 0]; unot(lot, c, 'served-disagrees');
});
t('utilities: the laws are checked in order: the first broken one is the answer', () => {
  const a = clone(A); a.groups[0].served.power = []; a.networks[0].groups = []; a.line_network[3] = 0;
  unot(LOT, a, 'network-of-line');
  delete a.side; unot(LOT, a, 'utilities-shape');
});
t('utilities: an answer passing every law is served-net\'s answer (12 lots, every one-field forgery refused)', () => {
  // the laws pin every field: a forged answer that passes them would be a second true answer
  for (let seed = 1; seed <= 12; seed++) {
    let x = seed * 2654435761 % 4294967296;
    const rnd = (n) => { x = (x * 1103515245 + 12345) % 2147483648; return x % n; };
    const side = 6 + rnd(4), lot = { v: 1, side, lines: [], sources: [], buildings: [] };
    const used = new Set();
    for (let i = 0; i < 18; i++) { const r = rnd(side), c = rnd(side), s = NET.SERVICES[rnd(2)]; const k = `${s}${r},${c}`; if (!used.has(k)) { used.add(k); lot.lines.push([r, c, s]); } }
    const taken = new Set();
    for (let b = 0; b < 3; b++) { const r = rnd(side), c = rnd(side - 1); if (!taken.has(`${r},${c}`) && !taken.has(`${r},${c + 1}`)) { taken.add(`${r},${c}`); taken.add(`${r},${c + 1}`); lot.buildings.push([`b${b}`, [[r, c], [r, c + 1]]]); } }
    lot.sources.push([0, rnd(side), 'power', 'tie'], [rnd(side), rnd(side), 'water', 'well']);
    const T = NET.net(lot); if (!T.ok) continue;
    assert.strictEqual(U(lot, T).ok, true);
    const bump = (o, k) => { if (Array.isArray(o[k])) { o[k] = o[k].concat([0]); } else if (typeof o[k] === 'number') o[k] += 1; };
    for (const n of T.networks.keys()) for (const k of ['cells', 'sources', 'groups']) { const f = clone(T); bump(f.networks[n], k); assert.strictEqual(U(lot, f).ok, false, `net ${n} ${k}`); }
    for (const i of T.line_network.keys()) { const f = clone(T); f.line_network[i] += 1; assert.strictEqual(U(lot, f).ok, false, `line ${i}`); }
    for (const g of T.groups.keys()) for (const s of NET.SERVICES) { const f = clone(T); f.groups[g].served[s] = f.groups[g].served[s].concat([1]); assert.strictEqual(U(lot, f).ok, false, `group ${g} ${s}`); }
  }
});
t('utilities: the verb never touches the caller\'s lot or answer', () => {
  const lot = clone(LOT), a = clone(A); U(lot, a);
  assert.deepStrictEqual(lot, LOT); assert.deepStrictEqual(a, A);
});
t('utilities: the water verb is untouched (its pinned answer and version)', () => {
  assert.strictEqual(L.canonical(ok(H1, S1, { brook: B1 })), WANT1);
  assert.strictEqual(ok(H1, S1).version, 'v1');
});
t('utilities: the same lot and answer give the same drawing, byte for byte', () => {
  assert.strictEqual(L.canonical(uok(LOT, A)), L.canonical(uok(clone(LOT), clone(A))));
});
// the CLI
const ucase = path.join(tmp, 'ucase.json');
fs.writeFileSync(ucase, JSON.stringify({ lot: LOT, answer: A }));
t('cli utilities: canonical layers, --hash their sha256', () => {
  const r = spawnSync('node', [FILE, 'utilities', ucase], { encoding: 'utf8' });
  assert.strictEqual(r.status, 0, r.stderr);
  assert.strictEqual(r.stdout, L.canonical(uok(LOT, A)) + '\n');
  const h = spawnSync('node', [FILE, 'utilities', ucase, '--hash'], { encoding: 'utf8' });
  assert.strictEqual(h.stdout, require('crypto').createHash('sha256').update(L.canonical(uok(LOT, A))).digest('hex') + '\n');
});
t('cli umap: one service as text — = lit line, - dark line, B served, b unserved, * lit source, o loose source', () => {
  const p = spawnSync('node', [FILE, 'umap', ucase, 'power'], { encoding: 'utf8' });
  assert.strictEqual(p.status, 0, p.stderr);
  assert.deepStrictEqual(p.stdout.split('\n').slice(0, 5), ['....B*..', '........', '........', '*==BB...', '...B....']);
  const w = spawnSync('node', [FILE, 'umap', ucase, 'water'], { encoding: 'utf8' });
  assert.deepStrictEqual(w.stdout.split('\n'), ['....bb..', '.......o', '........', '...bb...', '...b....', '........', '.---....', '........', '']);
});
t('cli utilities: a refusal exits 3 with its law on stderr; an unknown service or a bad case is refused or usage', () => {
  const bad = path.join(tmp, 'ubad.json');
  fs.writeFileSync(bad, JSON.stringify({ lot: LOT, answer: Object.assign(clone(A), { side: 9 }) }));
  const r = spawnSync('node', [FILE, 'utilities', bad], { encoding: 'utf8' });
  assert.strictEqual(r.status, 3); assert.deepStrictEqual(JSON.parse(r.stderr), { ok: false, reason: 'utilities-shape', at: null });
  const s = spawnSync('node', [FILE, 'umap', ucase, 'gas'], { encoding: 'utf8' });
  assert.strictEqual(s.status, 2);
  const nk = path.join(tmp, 'unk.json'); fs.writeFileSync(nk, '[1]');
  const n = spawnSync('node', [FILE, 'utilities', nk], { encoding: 'utf8' });
  assert.strictEqual(n.status, 3); assert.strictEqual(JSON.parse(n.stderr).reason, 'case-not-object');
});
t('cli --help names the utilities verb and its edge', () => {
  const h = spawnSync('node', [FILE, '--help'], { encoding: 'utf8' });
  assert.ok(/utilities CASE\.json/.test(h.stdout) && /umap CASE\.json SERVICE/.test(h.stdout), h.stdout);
  assert.ok(h.stdout.includes(L.UTILITIES_EDGE));
});

// ---- the siting verb (v1.5, S01.1613): utility-sources' answer, checked law by law, then drawn ------------------------
// The true answers come from utility-sources itself; each law's breach is forged from a true answer by one edit.
const US = require(path.join(__dirname, '..', 'utility-sources', 'utility-sources.js'));
const SIT_TABLE = { law_read: '2026-11-19', sources: { s: { amended: '2023-09-23', cite: 'a rule' } }, rules: [
  { id: 'well', kind: 'septic', shape: 'distance', target: 'well', source: 's', rows: [{ when: {}, ft: 100 }] },
  { id: 'bldg', kind: 'septic', shape: 'distance', target: 'building', source: 's', rows: [{ when: { foundation: 'basement' }, ft: 20 }, { when: { foundation: 'slab' }, ft: 15 }] },
  { id: 'line', kind: 'septic', shape: 'distance', target: 'lot-line', source: 's', rows: [{ when: {}, ft: 10 }] },
  { id: 'pipe', kind: 'septic', shape: 'distance', target: 'line-water', source: 's', rows: [{ when: {}, ft: 10 }] },
  { id: 'lake', kind: 'septic', shape: 'distance', target: 'water-body-minor', source: 's', rows: [{ when: {}, ft: 50 }] },
  { id: 'open', kind: 'generator', shape: 'distance', target: 'opening', source: 's', rows: [{ when: {}, ft: 5 }] },
  { id: 'sky', kind: 'satellite-dish', shape: 'cone', target: null, source: 's', rows: [{ when: {}, deg: 20 }] },
  { id: 'peer', kind: 'well', shape: 'distance', target: 'well', source: 's', rows: [{ when: {}, ft: 10 }] }] };
const SIT_LOT = { v: 1, side: 60, lines: [[30, 33, 'water'], [30, 50, 'water']],
  sources: [[30, 30, 'wastewater', 'septic'], [30, 45, 'water', 'well'], [3, 3, 'power', 'generator'], [50, 50, 'communications', 'satellite-dish'], [0, 20, 'power', 'tie'], [30, 47, 'water', 'well']],
  buildings: [['farmhouse', [[25, 34], [26, 34], [27, 34]]], ['shed', [[3, 5]]]] };
const SIT_ANS = US.site(SIT_LOT, SIT_TABLE);
const sitForge = (fn) => { const a = JSON.parse(JSON.stringify(SIT_ANS)); fn(a); return L.siting(SIT_LOT, a); };
const sitFind = (a, j, id) => a.sources[j].findings.find((f) => f.rule === id);
t('siting: the fixture answer is what utility-sources says, with every verdict and reason', () => {
  assert.ok(SIT_ANS.ok, JSON.stringify(SIT_ANS));
  assert.deepStrictEqual(SIT_ANS.sources.map((s) => s.verdict), ['fail', 'fail', 'cant-tell', 'cant-tell', 'unread', 'fail']);
});
t('siting: a true answer draws every source with its verdict and every finding', () => {
  const r = L.siting(SIT_LOT, SIT_ANS);
  assert.ok(r.ok, JSON.stringify(r));
  const d = r.siting;
  assert.deepStrictEqual([d.lens, d.verb, d.version, d.side, d.law_read], ['inspect-lens', 'siting', 'v1', 60, '2026-11-19']);
  assert.deepStrictEqual(d.sources.map((s) => [s.source, s.cell, s.kind, s.verdict]), SIT_ANS.sources.map((s, j) => [j, s.at, s.kind, s.verdict]));
  assert.deepStrictEqual(d.sources[0].findings.map((f) => [f.rule, f.verdict]), SIT_ANS.sources[0].findings.map((f) => [f.rule, f.verdict]));
});
t('siting: every breaching target is marked by its cells, under the rule that names it', () => {
  const d = L.siting(SIT_LOT, SIT_ANS).siting;
  const well = d.sources[0].findings.find((f) => f.rule === 'well');
  assert.deepStrictEqual(well.marks, [[30, 45], [30, 47]]);
  const bldg = d.sources[0].findings.find((f) => f.rule === 'bldg');
  assert.deepStrictEqual(bldg.marks, [[25, 34], [26, 34], [27, 34]]);
  assert.deepStrictEqual(d.sources[0].findings.find((f) => f.rule === 'pipe').marks, [[30, 33]]);
});
t('siting: the drawing counts nothing wrong and suggests nothing (no field beyond the layers)', () => {
  const d = L.siting(SIT_LOT, SIT_ANS).siting;
  assert.deepStrictEqual(Object.keys(d).sort(), ['law_read', 'lens', 'side', 'sources', 'verb', 'version']);
  assert.deepStrictEqual(Object.keys(d.sources[0]).sort(), ['cell', 'findings', 'kind', 'source', 'verdict']);
  assert.deepStrictEqual(Object.keys(d.sources[0].findings[0]).sort(), ['marks', 'rule', 'shape', 'target', 'verdict', 'why']);
});
t('siting: the lot is judged by served-net\'s own laws first', () => {
  const r = L.siting(Object.assign({}, SIT_LOT, { side: 0 }), SIT_ANS);
  assert.deepStrictEqual([r.ok, r.reason, r.at], [false, 'side-bad', null]);
});
t('siting: siting-shape — not the answer\'s frame, its side, its sources, a kind or a cell moved', () => {
  const law = (fn) => sitForge(fn).reason;
  assert.strictEqual(L.siting(SIT_LOT, null).reason, 'siting-shape');
  assert.strictEqual(law((a) => { a.side = 59; }), 'siting-shape');
  assert.strictEqual(law((a) => { a.sources.pop(); }), 'siting-shape');
  assert.strictEqual(law((a) => { a.sources[1].at = [30, 44]; }), 'siting-shape');
  assert.strictEqual(law((a) => { a.sources[1].kind = 'tie'; }), 'siting-shape');
  assert.strictEqual(law((a) => { a.sources[0].findings[0].shape = 'circle'; }), 'siting-shape');
  assert.strictEqual(law((a) => { a.sources[0].findings[0].need = [930]; }), 'siting-shape');
  assert.strictEqual(law((a) => { a.sources[0].findings[0].need = [931, 930]; }), 'siting-shape');
  assert.strictEqual(law((a) => { a.sources[0].findings[0].extra = 1; }), 'siting-shape');
  assert.strictEqual(law((a) => { a.ok = false; }), 'siting-shape');
});
t('siting: verdict-disagrees — a verdict its findings do not give', () => {
  assert.strictEqual(sitForge((a) => { a.sources[0].verdict = 'cant-tell'; }).reason, 'verdict-disagrees');
  assert.strictEqual(sitForge((a) => { sitFind(a, 0, 'lake').verdict = 'pass'; }).reason, 'verdict-disagrees');
  assert.strictEqual(sitForge((a) => { a.sources[4].verdict = 'pass'; }).reason, 'verdict-disagrees');
  assert.strictEqual(sitForge((a) => { a.sources[1].findings = []; }).reason, 'verdict-disagrees');
});
t('siting: shape-disagrees — a cone, a radius or a ground rule told any other way', () => {
  assert.strictEqual(sitForge((a) => { a.sources[3].findings[0].why = ['ground']; }).reason, 'shape-disagrees');
  assert.strictEqual(sitForge((a) => { a.sources[3].findings[0].nearest = 4; }).reason, 'shape-disagrees');
});
t('siting: breach-false — a named target that is not there or not near', () => {
  assert.strictEqual(sitForge((a) => { sitFind(a, 0, 'well').by = [1, 3, 5]; }).reason, 'breach-false');
  assert.strictEqual(sitForge((a) => { sitFind(a, 0, 'well').by = [0, 1, 5]; }).reason, 'breach-false');
  assert.strictEqual(sitForge((a) => { sitFind(a, 0, 'line').by = ['r-min']; sitFind(a, 0, 'line').verdict = 'fail'; }).reason, 'breach-false');
  assert.strictEqual(sitForge((a) => { sitFind(a, 0, 'well').need = [1, 1]; }).reason, 'breach-false');
  assert.strictEqual(sitForge((a) => { sitFind(a, 0, 'bldg').need = [10, 10]; }).reason, 'breach-false');
});
t('siting: breach-missing — a target inside the threshold that the answer does not name', () => {
  assert.strictEqual(sitForge((a) => { sitFind(a, 0, 'well').by = [1]; }).reason, 'breach-missing');
  assert.strictEqual(sitForge((a) => { const f = sitFind(a, 0, 'pipe'); f.by = []; f.verdict = 'pass'; a.sources[0].verdict = 'fail'; }).reason, 'breach-missing');
});
t('siting: why-disagrees — a can\'t-tell reason present or absent against the lot', () => {
  assert.strictEqual(sitForge((a) => { sitFind(a, 0, 'lake').why = []; sitFind(a, 0, 'lake').verdict = 'pass'; }).reason, 'why-disagrees');
  assert.strictEqual(sitForge((a) => { sitFind(a, 0, 'well').why = []; }).reason, 'why-disagrees');
  assert.strictEqual(sitForge((a) => { a.sources[2].findings[0].why = []; a.sources[2].findings[0].verdict = 'pass'; a.sources[2].verdict = 'pass'; }).reason, 'why-disagrees');
  assert.strictEqual(sitForge((a) => { sitFind(a, 0, 'pipe').why = ['fact']; }).reason, 'why-disagrees');
});
t('siting: nearest-disagrees — the least gap to an on-lot target is not the one stated', () => {
  assert.strictEqual(sitForge((a) => { sitFind(a, 0, 'well').nearest = 200; }).reason, 'nearest-disagrees');
  assert.strictEqual(sitForge((a) => { sitFind(a, 0, 'lake').nearest = 0; }).reason, 'nearest-disagrees');
});
t('siting: the isolating cases — a breach exactly at need[0], an opening named, a reason swapped, indices unsorted, a tie with a finding', () => {
  assert.strictEqual(sitForge((a) => { const f = sitFind(a, 0, 'well'); f.by = [1]; f.need = [196, 196]; }).reason, 'breach-false');   // gap 196 is not under 196
  assert.strictEqual(sitForge((a) => { const f = a.sources[2].findings[0]; f.by = [1]; f.verdict = 'fail'; a.sources[2].verdict = 'fail'; }).reason, 'breach-false');
  assert.strictEqual(sitForge((a) => { sitFind(a, 0, 'lake').why = ['opening']; }).reason, 'why-disagrees');
  assert.strictEqual(sitForge((a) => { sitFind(a, 0, 'well').by = [5, 1]; }).reason, 'siting-shape');
  assert.strictEqual(sitForge((a) => { a.sources[4].findings = [JSON.parse(JSON.stringify(a.sources[3].findings[0]))]; a.sources[4].verdict = 'cant-tell'; }).reason, 'siting-shape');
});
t('siting: the work is bounded — a forged answer cannot make the lens measure past 2^24 cell pairs', () => {
  const lot = { v: 1, side: 65, lines: [], sources: [], buildings: [] };
  for (let r = 0; r < 65; r++) for (let c = 0; c < 65; c++) { lot.lines.push([r, c, 'water']); lot.sources.push([r, c, 'wastewater', 'septic']); }
  const tab = { law_read: '2026-11-19', sources: SIT_TABLE.sources, rules: [{ id: 'pipe', kind: 'septic', shape: 'distance', target: 'line-water', source: 's', rows: [{ when: {}, ft: 1 }] }] };
  const a = US.site(lot, tab);
  assert.ok(a.ok);
  assert.deepStrictEqual(L.siting(lot, a).reason, 'siting-work-bound');   // 4,225 findings x 4,225 line cells > 2^24
});
t('siting: smap — one row a line: X breaks, ? can\'t tell, o holds, u unread, ! a breaching target, b, -', () => {
  const m = L.smap(SIT_LOT, SIT_ANS);
  assert.ok(m.ok);
  assert.strictEqual(m.map.length, 60);
  assert.strictEqual(m.map[30][30], 'X');
  assert.strictEqual(m.map[30][45], 'X');
  assert.strictEqual(m.map[3][3], '?');
  assert.strictEqual(m.map[0][20], 'u');
  assert.strictEqual(m.map[26][34], '!');
  assert.strictEqual(m.map[30][33], '!');
  assert.strictEqual(m.map[30][50], '-');
  assert.strictEqual(m.map[3][5], 'b');
  assert.strictEqual(m.map[10][10], '.');
  assert.strictEqual(L.smap(SIT_LOT, Object.assign({}, SIT_ANS, { side: 1 })).reason, 'siting-shape');
  // a well the field breaks, whose own kind has no rule: it draws as the breach, not as 'u'
  const tab = { law_read: '2026-11-19', sources: SIT_TABLE.sources, rules: [SIT_TABLE.rules[0]] };
  const lot = { v: 1, side: 60, lines: [], sources: [[30, 30, 'wastewater', 'septic'], [30, 40, 'water', 'well'], [0, 9, 'water', 'well']], buildings: [] };
  const mm = L.smap(lot, US.site(lot, tab)).map;
  assert.deepStrictEqual([mm[30][30], mm[30][40], mm[0][9]], ['X', '!', 'u']);
});
t('siting: the CLI — siting and smap', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lens-siting-'));
  const f = path.join(dir, 'case.json');
  fs.writeFileSync(f, JSON.stringify({ lot: SIT_LOT, answer: SIT_ANS }));
  let r = spawnSync(process.execPath, [FILE, 'siting', f], { encoding: 'utf8' });
  assert.deepStrictEqual([r.status, r.stdout], [0, L.canonical(L.siting(SIT_LOT, SIT_ANS).siting) + '\n']);
  r = spawnSync(process.execPath, [FILE, 'smap', f], { encoding: 'utf8' });
  assert.deepStrictEqual([r.status, r.stdout], [0, L.smap(SIT_LOT, SIT_ANS).map.join('\n') + '\n']);
  fs.writeFileSync(f, JSON.stringify({ lot: SIT_LOT, answer: null }));
  r = spawnSync(process.execPath, [FILE, 'siting', f], { encoding: 'utf8' });
  assert.deepStrictEqual([r.status, JSON.parse(r.stderr).reason], [3, 'siting-shape']);
  r = spawnSync(process.execPath, [FILE, '--help'], { encoding: 'utf8' });
  assert.ok(r.stdout.includes(L.SITING_EDGE));
  fs.rmSync(dir, { recursive: true });
});

t('canonical serializes a plain value without running the caller\'s code, and answers null for anything else', () => {
  let ran = 0;
  assert.strictEqual(L.canonical({ get x() { ran++; return 7; } }), null);
  const a = [1]; a.map = () => ['99'];
  assert.strictEqual(L.canonical(a), '[1]');
  assert.strictEqual(L.canonical([1, , 3]), null);
  assert.strictEqual(L.canonical({ b: [1, 'two', null, true], a: { y: 0.5 } }), '{"a":{"y":0.5},"b":[1,"two",null,true]}');
  assert.strictEqual(ran, 0);
});

fs.rmSync(tmp, { recursive: true, force: true });
process.stdout.write(`${pass}/${pass + fail} passed\n`);
process.exitCode = fail ? 1 : 0;
