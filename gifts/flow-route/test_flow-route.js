#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// test_flow-route.js — the JavaScript expression's own battery, in Node with nothing else: the selftest, every golden
// settle/trace answer of Plumb v6 byte for byte, every reading answer of Plumb v8 on the fields the golden pins, and the refusals.
// The full proof against the live Python is plumb/conform_js.py; this battery is what the served home can run alone.
'use strict';
const fs = require('fs'), path = require('path');
const HERE = __dirname, F = require(path.join(HERE, 'flow-route.js'));
let bad = 0, n = 0;
const ok = (cond, what) => { n++; if (!cond) { bad++; console.log('FAIL ' + what); } };

ok(F.selftest(() => {}) === 0, 'the selftest passes');

const plumb = path.join(HERE, 'plumb');
if (fs.existsSync(path.join(plumb, 'golden-v6.json'))) {
  const gold = JSON.parse(fs.readFileSync(path.join(plumb, 'golden-v6.json'), 'utf8'));
  for (const name of Object.keys(gold).sort()) {
    const kase = JSON.parse(fs.readFileSync(path.join(plumb, 'corpus', name), 'utf8'));
    let got;
    try {
      got = F.canonical(F.settle(kase.heights, kase.water, { trace: true, pointers: kase.pointers, outlets: kase.outlets, neighbours: kase.neighbours }));
    } catch (e) { got = 'THREW ' + e.message; }
    ok(got === F.canonical(gold[name]), 'settle/trace ' + name + ' equals its golden');
  }
  const goldR = JSON.parse(fs.readFileSync(path.join(plumb, 'golden-reading-v8.json'), 'utf8'));
  for (const name of Object.keys(goldR).sort()) {
    const k = JSON.parse(fs.readFileSync(path.join(plumb, 'reading-corpus', name), 'utf8'));
    const got = F.reading(k.heights, k.storm, k.covers, { outlets: k.outlets, side_m: k.side_m, per_m: k.per_m });
    for (const [field, want] of Object.entries(goldR[name])) {
      if (want !== null) ok(F.canonical(got[field]) === F.canonical(want), 'reading ' + name + ' ' + field + ' equals its golden');
    }
  }
} else console.log('(no plumb here: the served home runs the selftest and the refusals only)');

const refuses = (fn, what) => { let threw = false; try { fn(); } catch (e) { threw = e instanceof F.CaseError; } ok(threw, 'refuses ' + what); };
refuses(() => F.settle([], []), 'an empty grid');
refuses(() => F.settle([[1, 2], [3]], [[0, 0], [0]]), 'a ragged grid');
refuses(() => F.settle([[1]], [[-1]]), 'negative water');
refuses(() => F.settle([[1.5]], [[0]]), 'a fractional height');
refuses(() => F.settle([[true]], [[0]]), 'a boolean height');
refuses(() => F.settle([[2 ** 53]], [[0]]), 'a height past the safe integers (the JavaScript edge)');
refuses(() => F.settle([[1, 1]], [[2 ** 52, 2 ** 52]]), 'total water past the safe integers (the JavaScript edge)');
refuses(() => F.settle([[1]], [[0]], { neighbours: 6 }), 'six neighbours');
refuses(() => F.settle([[1]], [[0]], { outlets: [[5, 5]] }), 'an outlet outside the grid');
refuses(() => F.settle([[1]], [[0]], { passing: 1 }), 'passing that is not a boolean');
refuses(() => F.settle([[1]], [[0]], { ticks: 0 }), 'ticks that is not a boolean');
{ const h = [[5, 5, 5, 5], [5, 1, 3, 5], [5, 5, 5, 5]], w = h.map((r) => r.map(() => 4)), all = F.settle(h, w), lean = F.settle(h, w, { passing: false }); ok(all.ticks > 5 && lean.ticks === all.ticks && !('ticks' in F.settle(h, w, { passing: false, ticks: false })), 'the count of transfers is told unless it is left out by name'); }
refuses(() => F.settle([[1]], [[0]], { pointers: { 'cell 0,0|0,1': -1 } }), 'a negative carried pointer');
// v8: the storm may be a grid, each cell pouring what its own ground sheds
{
  const h = [[20, 20, 20, 20, 20], [20, 15, 15, 15, 20], [20, 15, 0, 15, 4], [20, 15, 15, 15, 20], [20, 20, 20, 20, 20]], g = h.map((r) => r.map(() => 'grass'));
  const pour = [[1, 1, 1, 1, 1], [1, 2, 2, 2, 1], [1, 2, 0, 2, 1], [1, 2, 2, 2, 1], [1, 1, 1, 1, 1]], a = F.reading(h, pour, g);
  ok(a.stored === 15 && a.cells.grass === 25, 'ground that sheds more fills a hollow the even storm leaves unfilled');
  ok(F.canonical(F.reading(h, h.map((r) => r.map(() => 1)), g)) === F.canonical(F.reading(h, 1, g)), 'a grid of one depth is that storm');
  for (const bad of [[], pour.slice(1), pour.slice(1).concat([[1, 1, 1, 1]]), pour.slice(1).concat([[1, 1, 1, 1, -1]]), pour.slice(1).concat([[1, 1, 1, 1, 1.5]]), pour.slice(1).concat([[1, 1, 1, 1, true]]), '1', null])
    refuses(() => F.reading(h, bad, g), 'a storm grid of another shape or with a bad cell: ' + JSON.stringify(bad));
  refuses(() => F.reading([[1, 1]], [[2 ** 52, 2 ** 52]], [['grass', 'grass']]), 'a storm grid whose total is past the safe integers');
}
refuses(() => F.reading([[1]], 1, [['Grass']]), 'a cover name with a capital');
refuses(() => F.reading([[1]], 1, [['grass']], { neighbours: 8 }), 'eight neighbours in the reading');
refuses(() => F.reading([[1]], 1, [['grass']], { side_m: 0 }), 'a zero side_m');

console.log('flow-route.js battery: ' + (n - bad) + '/' + n);
process.exitCode = bad ? 1 : 0;
