#!/usr/bin/env node
// SPDX-License-Identifier: MIT
/* test_curve-number.js — the JavaScript twin's battery: the same outside oracles as test_curve-number.py (TR-55's
   printed Table 2-1, the metric combined form, the water ledger, the known-bad tripwires, the table transcribed
   independently), checked on the twin's own BigInt rationals. Run: node test_curve-number.js (exit 0 all pass). */
'use strict';
const path = require('path');
const { execFileSync } = require('child_process');
const G = require(path.join(__dirname, 'curve-number.js'));

const results = [];
const check = (name, cond) => results.push([name, Boolean(cond)]);
const Q = (s) => G.rational(s); // [n, d]
const le = (a, b) => a[0] * b[1] <= b[0] * a[1];
const absDiff = (a, b) => { const n = a[0] * b[1] - b[0] * a[1]; return [n < 0n ? -n : n, a[1] * b[1]]; };

// 1. TR-55 Table 2-1 (210-VI-TR-55, 2nd ed., June 1986), printed to 0.01 in
const T21 = { '1,60': '0.00', '1,70': '0.00', '1,80': '0.08', '1,90': '0.32', '2,60': '0.06', '2,70': '0.24', '2,80': '0.56',
  '2,90': '1.09', '3,60': '0.33', '3,70': '0.71', '3,80': '1.25', '3,90': '1.98', '5,60': '1.30', '5,70': '2.04', '5,80': '2.89',
  '5,90': '3.88' };
for (const [k, printed] of Object.entries(T21)) {
  const [p, cn] = k.split(',').map(Number);
  const r = G.runoff(p, cn, 'in');
  check(`TR-55 Table 2-1: P ${p} in, CN ${cn} rounds to ${printed}`, r.ok && le(absDiff(Q(r.q), Q(printed)), [1n, 200n]));
}

// 2. The metric combined form, the other way round: Q = (P - 0.2S)^2 / (P + 0.8S), S = 25400/CN - 254 mm, exact
const R = (n, d = 1n) => G.rational(`${n}/${d}`);
const mulR = (a, b) => [a[0] * b[0], a[1] * b[1]];
function metricQmm(pmm, cn) {
  const s = [25400n * cn[1] - 254n * cn[0], cn[0]];
  const ia = [s[0], s[1] * 5n];
  if (le(pmm, ia)) return [0n, 1n];
  const e = [pmm[0] * ia[1] - ia[0] * pmm[1], pmm[1] * ia[1]];
  const den = [pmm[0] * s[1] * 5n + 4n * s[0] * pmm[1], pmm[1] * s[1] * 5n];
  return [e[0] * e[0] * den[1], e[1] * e[1] * den[0]];
}
const eq = (a, b) => a[0] * b[1] === b[0] * a[1];
const TO_MM = { mm: [1n, 1n], m: [1000n, 1n], in: [254n, 10n] };
let n = 0;
for (const [unit, k] of Object.entries(TO_MM)) {
  for (const d of ['0', '1/6', '1/10', '3/1000', '254/100', '7/2', '41/12', '500']) {
    for (const c of ['30', '39', '55', '61', '74', '80', '98', '100', '147/2', '1']) {
      const r = G.runoff(d, c, unit);
      n += 1;
      check(`metric oracle: P ${d} ${unit}, CN ${c}`, r.ok && eq(mulR(Q(r.q), k), metricQmm(mulR(Q(d), k), Q(c))));
    }
  }
}
check(`metric oracle covered ${n} cases`, n === 240);

// 3. The design pass's numbers and the ledger
const c = G.runoff('1/6', 74, 'm');
const b = G.runoff('1/6', 61, 'm');
check('group C at 144 units a metre floors to 13', (Q(c.q)[0] * 144n) / Q(c.q)[1] === 13n);
check('group B at 144 units a metre floors to 8, not 9', (Q(b.q)[0] * 144n) / Q(b.q)[1] === 8n);
for (const p of ['0', '1/6', '2', '99/7']) {
  for (const cn of [30, 61, 74, 98, 100]) {
    for (const unit of ['m', 'mm', 'in']) {
      const r = G.runoff(p, cn, unit);
      const sum = G.rational(r.q); const kept = G.rational(r.kept);
      check(`ledger: rain = runoff + kept (${p} ${unit}, CN ${cn})`, eq([sum[0] * kept[1] + kept[0] * sum[1], sum[1] * kept[1]], Q(r.p)));
      check(`ledger: 0 <= runoff <= rain (${p} ${unit}, CN ${cn})`, sum[0] >= 0n && le(sum, Q(r.p)));
    }
  }
}

// 4. The known-bad half
check('unit bug tripwire: the design storm on group C lawn runs off', c.ok && c.runs && Q(c.q)[0] > 0n);
check('P below Ia gives none', G.runoff('1/2', 60, 'in').q === '0');
check('P exactly at Ia gives none and does not run', G.runoff('2/3', 75, 'in').q === '0' && G.runoff('2/3', 75, 'in').runs === false);
check('a fractional Number depth is refused', G.runoff(1 / 6, 74, 'm').refused === 'depth');
check('a boolean depth is refused', G.runoff(true, 74, 'm').refused === 'depth');
check('an exponent is refused', G.runoff('1e3', 74, 'm').refused === 'depth');
check('a sign is refused', G.runoff('-0.5', 74, 'm').refused === 'depth');
check('a zero denominator is refused', G.runoff('1/0', 74, 'm').refused === 'depth');
check('a BigInt depth reads', G.runoff(2n, 80, 'in').ok);
check('CN 0 refused', G.runoff('1/6', 0, 'm').refused === 'cn-range');
check('CN 1/2 refused (below 1)', G.runoff('1/6', '1/2', 'm').refused === 'cn-range');
check('a negative Number depth refused', G.runoff(-1, 74, 'm').refused === 'depth');
check('a negative BigInt depth refused', G.runoff(-3n, 74, 'm').refused === 'depth');
check('CN 101 refused', G.runoff('1/6', 101, 'm').refused === 'cn-range');
check('CN 74.5 as a Number refused', G.runoff('1/6', 74.5, 'm').refused === 'cn-range');
check('unit ft refused', G.runoff('1/6', 74, 'ft').refused === 'unit');
check('unit missing refused', G.runoff('1/6', 74).refused === 'unit');
check('a prototype key is not a unit', G.runoff('1/6', 74, 'constructor').refused === 'unit');
for (const cond of ['dry', 'wet', 'frozen']) {
  const r = G.runoff('1/6', 74, 'm', cond);
  check(`condition ${cond} refused, said plainly`, r.refused === 'condition' && r.why.includes(cond));
}
check('condition toString is not a condition', G.runoff('1/6', 74, 'm', 'toString').refused === 'condition');

// 5. Exactness
check('CN 100: S 0, all runs off', G.runoff('1/6', 100, 'm').s === '0' && G.runoff('1/6', 100, 'm').q === '1/6');
check('"0.1667" reads as 1667/10000', G.runoff('0.1667', 74, 'm').p === '1667/10000');
check('S for CN 74 in metres is (1000/74 - 10) x 0.0254', eq(Q(c.s), mulR([1000n - 740n, 74n], [254n, 10000n])));

// 6. The table, transcribed independently (TR-55 2-2a and 2-2c; * = footnote 4, actual below 30)
const INDEP = `2-2a open-space-poor 68 79 86 89|2-2a open-space-fair 49 69 79 84|2-2a open-space-good 39 61 74 80|2-2a impervious 98 98 98 98|2-2a street-paved-curbs-sewers 98 98 98 98|2-2a street-paved-open-ditches 83 89 92 93|2-2a street-gravel 76 85 89 91|2-2a street-dirt 72 82 87 89|2-2a commercial 89 92 94 95|2-2a industrial 81 88 91 93|2-2a residential-1-8-acre 77 85 90 92|2-2a residential-1-4-acre 61 75 83 87|2-2a residential-1-3-acre 57 72 81 86|2-2a residential-1-2-acre 54 70 80 85|2-2a residential-1-acre 51 68 79 84|2-2a residential-2-acre 46 65 77 82|2-2a newly-graded 77 86 91 94|2-2c pasture-poor 68 79 86 89|2-2c pasture-fair 49 69 79 84|2-2c pasture-good 39 61 74 80|2-2c meadow 30 58 71 78|2-2c brush-poor 48 67 77 83|2-2c brush-fair 35 56 70 77|2-2c brush-good 30* 48 65 73|2-2c woods-grass-poor 57 73 82 86|2-2c woods-grass-fair 43 65 76 82|2-2c woods-grass-good 32 58 72 79|2-2c woods-poor 45 66 77 83|2-2c woods-fair 36 60 73 79|2-2c woods-good 30* 55 70 77|2-2c farmsteads 59 74 82 86`;
const rows = INDEP.split('|').map((l) => l.split(' '));
check('the table holds exactly the transcribed covers', JSON.stringify(G.TABLE.map((r) => r.cover).sort()) === JSON.stringify(rows.map((r) => r[1]).sort()));
for (const [tbl, cover, ...vals] of rows) {
  ['A', 'B', 'C', 'D'].forEach((g, i) => {
    const r = G.cn(cover, g);
    check(`Table ${tbl} ${cover} ${g} is ${vals[i]}`, r.ok && r.cn === Number(vals[i].replace('*', '')) && r.table === tbl && r.floor === vals[i].endsWith('*'));
  });
}
check('a dual group is refused', G.cn('meadow', 'C/D').refused === 'group');
check('the source is named', G.SOURCE.includes('210-VI-TR-55') && G.SOURCE.includes('June 1986'));

// 7. The CLI
const cli = (...a) => { try { return { code: 0, out: execFileSync('node', [path.join(__dirname, 'curve-number.js'), ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }) }; } catch (e) { return { code: e.status, out: e.stdout || '' }; } };
let r = cli('runoff', '1/6', '74', 'm');
check('CLI runoff exits 0 with the library reading', r.code === 0 && JSON.parse(r.out).q === c.q);
check('CLI refusal exits 1', cli('runoff', '1/6', '74', 'ft').code === 1);
check('CLI usage exits 2', cli('runoff', '1/6').code === 2);
check('CLI table: one line a row', cli('table').out.trim().split('\n').length === G.TABLE.length);
check('CLI selftest exits 0', cli('--selftest').code === 0);

const bad = results.filter(([, ok]) => !ok);
for (const [name] of bad) console.log('FAIL', name);
console.log(`curve-number.js battery: ${results.length - bad.length}/${results.length} pass`);
process.exitCode = bad.length ? 1 : 0;
