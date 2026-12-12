#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// test_rook-line.js — the JavaScript twin's own battery, in Node with nothing else: the selftest, every golden answer of
// Plumb v1 byte for byte, the BigInt path equal to the plain one, and the JavaScript edge refused, never rounded.
// The full proof against the live Python is plumb/conform_js.py; this battery is what the served home can run alone.
'use strict';
const fs = require('fs'), path = require('path');
// the sibling, by a static path: a computed require reads as a dynamic import in shipped bytes (the Blueprint's crossing note)
const HERE = __dirname, R = require('./rook-line.js');
let bad = 0, n = 0;
const ok = (cond, what) => { n++; if (!cond) { bad++; console.log('FAIL ' + what); } };
const J = JSON.stringify;

const out = process.stdout.write.bind(process.stdout);
process.stdout.write = () => true;
const self = R.selftest();
process.stdout.write = out;
ok(self === 0, 'the selftest passes');

const plumb = path.join(HERE, 'plumb');
if (fs.existsSync(path.join(plumb, 'golden-v1.json'))) {
  const gold = JSON.parse(fs.readFileSync(path.join(plumb, 'golden-v1.json'), 'utf8'));
  for (const name of Object.keys(gold).sort()) {
    const kase = JSON.parse(fs.readFileSync(path.join(plumb, 'corpus', name), 'utf8'));
    ok(J(R.cells(kase.from, kase.to)) === J(gold[name]), 'the golden answer for ' + name + ' comes back byte for byte');
  }
}
let same = true;
for (let r0 = -6; r0 <= 6; r0++) for (let c0 = -6; c0 <= 6; c0 += 3) for (let r1 = -6; r1 <= 6; r1 += 2) for (let c1 = -6; c1 <= 6; c1++) {
  if (J(R.cells([r0, c0], [r1, c1])) !== J(R._cellsBig([r0, c0], [r1, c1]))) same = false;
}
ok(same, 'the BigInt path answers every line exactly as the plain path does');
const E = Number.MAX_SAFE_INTEGER;
ok(J(R.cells([E, -E], [E - 2, -E + 1])) === '[[9007199254740991,-9007199254740991],[9007199254740990,-9007199254740991],[9007199254740990,-9007199254740990],[9007199254740989,-9007199254740990]]', 'the last safe cells are walked exactly (the Python\'s answer)');
let refused = 0;
for (const p of [[E + 1, 0], [2 ** 60, 0], [1.5, 0], [true, 0], ['1', 0], [1, 2, 3]]) { try { R.cells(p, [0, 0]); } catch (e) { if (e instanceof R.CellError) refused++; } }
ok(refused === 6, 'a cell past the JavaScript edge, a fraction, a boolean, a string and three numbers are refused, never rounded');
ok(R.count([0, 0], [3, -4]) === 8 && R.cells([0, 0], [3, -4]).length === 8, 'count tells the length without listing the cells');
console.log(bad ? 'test_rook-line.js: ' + bad + ' of ' + n + ' failed' : 'test_rook-line.js: ' + n + '/' + n + ' pass');
process.exitCode = bad ? 1 : 0;
